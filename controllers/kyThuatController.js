// ============================================================================
// CONTROLLER: kyThuatController.js
// Nhiệm vụ: Điều phối toàn bộ nghiệp vụ của phân hệ Kỹ thuật viên (KY_THUAT):
//   1. Hiển thị Bàn làm việc Kỹ thuật (danh sách máy đang phụ trách, tải X/max, danh mục linh kiện)
//   2. Phản hồi nhận máy mới (Chấp nhận kiểm tra hoặc Từ chối kèm lý do)
//   3. Gửi kết quả chẩn đoán & báo giá (hỗ trợ cả linh kiện kho và dịch vụ "OTHER" tự nhập)
//   4. Hoàn tất sửa chữa (gắn mã Serial, trừ kho thực tế) hoặc hoàn tất đóng gói trả máy
//   5. Kết luận thẩm định Bảo hành RMA (Lỗi NSX 0đ vs Lỗi người dùng tính phí kèm ảnh bằng chứng)
//   6. API lấy danh sách mã Serial còn TRONG_KHO theo linh kiện
// ============================================================================

const baoHanhModel = require('../models/baoHanhModel');   // Model xử lý nghiệp vụ bàn làm việc thợ & bảo hành RMA
const khoModel = require('../models/khoModel');           // Model lấy danh mục linh kiện & mã Serial khả dụng
const phieuSuaModel = require('../models/phieuSuaModel'); // Model phiếu sửa chữa

const kyThuatController = {

    // ------------------------------------------------------------------------
    // 1. HIỂN THỊ BÀN LÀM VIỆC KỸ THUẬT VIÊN (GET /ky-thuat/dashboard)
    // Tải song song: danh sách phiếu của thợ, số máy đang giữ X/max, và danh sách linh kiện kho
    // ------------------------------------------------------------------------
    async renderDashboard(req, res) {
        try {
            const techId = req.session.user.id;
            const [tickets, loadInfo, partsList] = await Promise.all([
                baoHanhModel.getTechTickets(techId),
                baoHanhModel.getTechCurrentCount(techId),
                khoModel.getAllItems('', '', false)
            ]);

            res.render('ky-thuat/dashboard', {
                title: 'Bàn làm việc Kỹ thuật viên',
                tickets,
                loadInfo,
                partsList,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi dashboard kỹ thuật:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 2. PHẢN HỒI NHẬN MÁY MỚI ĐƯỢC GIAO (POST /ky-thuat/phieu/:id/phan-hoi-nhan)
    // action = 'CHAP_NHAN' -> DANG_KIEM_TRA | action = 'TU_CHOI' -> THO_TU_CHOI_CHO_GIAO_LAI
    // ------------------------------------------------------------------------
    async handleRespondAssignment(req, res) {
        try {
            const { id } = req.params;
            const { action, ly_do_tu_choi } = req.body;
            const techId = req.session.user.id;

            await baoHanhModel.respondAssignment(Number(id), techId, action, ly_do_tu_choi);
            const msg = action === 'CHAP_NHAN' 
                ? 'Đã nhận máy thành công. Bắt đầu kiểm tra chẩn đoán lỗi!' 
                : 'Đã từ chối nhận phiếu và chuyển lại cho Lễ tân điều phối.';
            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent(msg));
        } catch (error) {
            console.error('Lỗi phản hồi nhận máy:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 3. GỬI KẾT QUẢ CHẨN ĐOÁN & BÁO GIÁ (POST /ky-thuat/phieu/:id/gui-bao-gia)
    // Gom các dòng mảng từ form (linh kiện kho hoặc mục 'OTHER' tự nhập tên + giá) rồi lưu DB
    // ------------------------------------------------------------------------
    async handleSubmitQuote(req, res) {
        try {
            const { id } = req.params;
            const techId = req.session.user.id;
            const { ket_luan_kiem_tra, linh_kien_ids, so_luongs, don_gia_lks, don_gia_congs, ten_dich_vu_khacs, gia_khacs } = req.body;

            // Chuẩn hóa các trường mảng từ form (nếu chỉ có 1 dòng thì Express gửi dạng string -> ép về mảng)
            const items = [];
            if (linh_kien_ids) {
                const ids = Array.isArray(linh_kien_ids) ? linh_kien_ids : [linh_kien_ids];
                const sls = Array.isArray(so_luongs) ? so_luongs : [so_luongs];
                const lkPrices = Array.isArray(don_gia_lks) ? don_gia_lks : [don_gia_lks];
                const congPrices = Array.isArray(don_gia_congs) ? don_gia_congs : [don_gia_congs];
                const customNames = Array.isArray(ten_dich_vu_khacs) ? ten_dich_vu_khacs : (ten_dich_vu_khacs !== undefined ? [ten_dich_vu_khacs] : []);
                const customPrices = Array.isArray(gia_khacs) ? gia_khacs : (gia_khacs !== undefined ? [gia_khacs] : []);

                for (let i = 0; i < ids.length; i++) {
                    if (ids[i] === 'OTHER') {
                        // Nhánh dịch vụ "Khác" không dùng linh kiện kho (thợ tự nhập mô tả lỗi và chi phí)
                        items.push({
                            is_custom: true,
                            ten_dich_vu_khac: (customNames[i] || '').trim(),
                            gia_khac: Math.max(0, Number(customPrices[i]) || 0),
                            so_luong: Math.max(1, Number(sls[i]) || 1)
                        });
                    } else if (ids[i]) {
                        // Nhánh linh kiện / dịch vụ chuẩn có sẵn trong bảng linh_kien_dich_vu
                        items.push({
                            is_custom: false,
                            linh_kien_id: Number(ids[i]),
                            so_luong: Math.max(1, Number(sls[i]) || 1),
                            don_gia_linh_kien: Math.max(0, Number(lkPrices[i]) || 0),
                            don_gia_tien_cong: Math.max(0, Number(congPrices[i]) || 0)
                        });
                    }
                }
            }

            if (!ket_luan_kiem_tra || !ket_luan_kiem_tra.trim()) {
                return res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent('Vui lòng nhập kết luận chẩn đoán kỹ thuật'));
            }

            if (items.length === 0) {
                return res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent('Vui lòng chọn ít nhất 1 linh kiện hoặc dịch vụ để gửi báo giá'));
            }

            await baoHanhModel.submitQuote(Number(id), techId, {
                ket_luan_kiem_tra: ket_luan_kiem_tra.trim(),
                items
            });

            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent('Đã gửi kết quả chẩn đoán & báo giá về Lễ tân. Máy đã được trả lại danh sách chờ khách duyệt (giảm 1 máy giữ).'));
        } catch (error) {
            console.error('Lỗi gửi báo giá:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 4. HOÀN TẤT SỬA CHỮA HOẶC ĐÓNG GÓI TRẢ MÁY (POST /ky-thuat/phieu/:id/hoan-tat)
    // - action = 'DONG_GOI_XONG': máy khách từ chối -> chuyển DA_DONG_GOI_CHO_TRA
    // - mặc định: gắn mã Serial đã chọn, trừ kho thực tế -> chuyển HOAN_TAT_CHO_TRA
    // ------------------------------------------------------------------------
    async handleCompleteTicket(req, res) {
        try {
            const { id } = req.params;
            const techId = req.session.user.id;
            const { action, serial_assignments } = req.body; // action: 'SUA_XONG' hoặc 'DONG_GOI_XONG'

            if (action === 'DONG_GOI_XONG') {
                await baoHanhModel.completePacking(Number(id), techId);
                return res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent('Đã hoàn tất đóng gói máy nguyên trạng trả khách (giải phóng 1 máy).'));
            }

            // Hoàn tất sửa chữa: gắn mã Serial linh kiện nếu có
            let serialMap = {};
            if (serial_assignments) {
                // Có thể gửi dạng JSON hoặc dạng các trường input
                try {
                    serialMap = typeof serial_assignments === 'string' ? JSON.parse(serial_assignments) : serial_assignments;
                } catch (e) {
                    serialMap = req.body.serials || {};
                }
            } else if (req.body.serials) {
                serialMap = req.body.serials;
            }

            await baoHanhModel.completeRepair(Number(id), techId, serialMap);
            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent('Đã hoàn tất sửa chữa, trừ kho thực tế và chuyển máy sang quầy lễ tân trả khách.'));
        } catch (error) {
            console.error('Lỗi hoàn tất phiếu:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 5. KẾT LUẬN THẨM ĐỊNH BẢO HÀNH RMA (POST /ky-thuat/bao-hanh/:id/ket-luan)
    // - LOI_NSX       : Bảo hành 0đ, xuất mới linh kiện, kế thừa hạn BH gốc
    // - LOI_NGUOI_DUNG: Lưu lý do + ảnh bằng chứng, chuyển sang báo giá tính phí
    // ------------------------------------------------------------------------
    async handleRMAConclusion(req, res) {
        try {
            const { id } = req.params;
            const techId = req.session.user.id;
            const {
                ket_luan_kiem_tra, ket_luan_loai, linh_kien_id, serial_id,
                ly_do_tu_choi_bao_hanh, don_gia_lk, don_gia_cong
            } = req.body;

            const la_loi_nsx = ket_luan_loai === 'LOI_NSX';

            let anh_bang_chung = '';
            if (req.file) {
                anh_bang_chung = `/uploads/${req.file.filename}`;
            }

            if (!ket_luan_kiem_tra || !ket_luan_kiem_tra.trim()) {
                throw new Error('Vui lòng nhập kết luận kiểm tra kỹ thuật!');
            }
            if (!linh_kien_id) {
                throw new Error('Vui lòng chọn linh kiện / dịch vụ tương ứng!');
            }

            await baoHanhModel.resolveRMA(Number(id), techId, {
                la_loi_nsx,
                ket_luan: ket_luan_kiem_tra.trim(),
                linh_kien_id: Number(linh_kien_id),
                serial_id: serial_id ? Number(serial_id) : null,
                ly_do_tu_choi: ly_do_tu_choi_bao_hanh ? ly_do_tu_choi_bao_hanh.trim() : '',
                anh_bang_chung,
                gia_lk: don_gia_lk !== '' && don_gia_lk !== undefined ? (Number(don_gia_lk) || 0) : 0,
                tien_cong: don_gia_cong !== '' && don_gia_cong !== undefined ? (Number(don_gia_cong) || 0) : 0
            });

            const msg = la_loi_nsx 
                ? 'Đã xác nhận Bảo hành 0đ hợp lệ. Xuất linh kiện mới và hoàn tất chờ trả khách!' 
                : 'Đã từ chối bảo hành do lỗi người dùng. Đã chuyển sang báo giá tính phí đẩy về Lễ tân.';
            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent(msg));
        } catch (error) {
            console.error('Lỗi kết luận RMA:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 6. API LẤY MÃ SERIAL CÒN TRONG KHO THEO LINH KIỆN (GET /ky-thuat/api/serials/:linh_kien_id)
    // Phục vụ modal "Gắn mã Serial kho" trên bàn làm việc kỹ thuật viên
    // ------------------------------------------------------------------------
    async apiGetAvailableSerials(req, res) {
        try {
            const { linh_kien_id } = req.params;
            const serials = await khoModel.getAvailableSerials(Number(linh_kien_id));
            res.json({ success: true, serials });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    }
};

// Xuất kyThuatController cho file routes/kyThuatRoutes.js
module.exports = kyThuatController;
