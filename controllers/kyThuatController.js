const baoHanhModel = require('../models/baoHanhModel');
const khoModel = require('../models/khoModel');
const phieuSuaModel = require('../models/phieuSuaModel');

const kyThuatController = {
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

    async handleRespondAssignment(req, res) {
        try {
            const { id } = req.params;
            const { action, ly_do_tu_choi } = req.body;
            const techId = req.session.user.id;

            await baoHanhModel.respondAssignment(id, techId, action, ly_do_tu_choi);
            const msg = action === 'CHAP_NHAN' 
                ? 'Đã nhận máy thành công. Bắt đầu kiểm tra chẩn đoán lỗi!' 
                : 'Đã từ chối nhận phiếu và chuyển lại cho Lễ tân điều phối.';
            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent(msg));
        } catch (error) {
            console.error('Lỗi phản hồi nhận máy:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async handleSubmitQuote(req, res) {
        try {
            const { id } = req.params;
            const techId = req.session.user.id;
            const { ket_luan_kiem_tra, linh_kien_ids, so_luongs, don_gia_lks, don_gia_congs, ten_dich_vu_khacs, gia_khacs } = req.body;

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
                        items.push({
                            is_custom: true,
                            ten_dich_vu_khac: (customNames[i] || '').trim(),
                            gia_khac: Number(customPrices[i] || 0),
                            so_luong: Number(sls[i] || 1)
                        });
                    } else if (ids[i]) {
                        items.push({
                            is_custom: false,
                            linh_kien_id: Number(ids[i]),
                            so_luong: Number(sls[i] || 1),
                            don_gia_linh_kien: Number(lkPrices[i] || 0),
                            don_gia_tien_cong: Number(congPrices[i] || 0)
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

            await baoHanhModel.submitQuote(id, techId, {
                ket_luan_kiem_tra: ket_luan_kiem_tra.trim(),
                items
            });

            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent('Đã gửi kết quả chẩn đoán & báo giá về Lễ tân. Máy đã được trả lại danh sách chờ khách duyệt (giảm 1 máy giữ).'));
        } catch (error) {
            console.error('Lỗi gửi báo giá:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async handleCompleteTicket(req, res) {
        try {
            const { id } = req.params;
            const techId = req.session.user.id;
            const { action, serial_assignments } = req.body; // action: 'SUA_XONG' hoặc 'DONG_GOI_XONG'

            if (action === 'DONG_GOI_XONG') {
                await baoHanhModel.completePacking(id, techId);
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

            await baoHanhModel.completeRepair(id, techId, serialMap);
            res.redirect('/ky-thuat/dashboard?success=' + encodeURIComponent('Đã hoàn tất sửa chữa, trừ kho thực tế và chuyển máy sang quầy lễ tân trả khách.'));
        } catch (error) {
            console.error('Lỗi hoàn tất phiếu:', error);
            res.redirect('/ky-thuat/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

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

            await baoHanhModel.resolveRMA(id, techId, {
                la_loi_nsx,
                ket_luan: ket_luan_kiem_tra.trim(),
                linh_kien_id: Number(linh_kien_id),
                serial_id: serial_id ? Number(serial_id) : null,
                ly_do_tu_choi: ly_do_tu_choi_bao_hanh ? ly_do_tu_choi_bao_hanh.trim() : '',
                anh_bang_chung,
                gia_lk: don_gia_lk,
                tien_cong: don_gia_cong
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

    async apiGetAvailableSerials(req, res) {
        try {
            const { linh_kien_id } = req.params;
            const serials = await khoModel.getAvailableSerials(linh_kien_id);
            res.json({ success: true, serials });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    }
};

module.exports = kyThuatController;
