// ============================================================================
// CONTROLLER: leTanController.js
// Nhiệm vụ: Điều phối toàn bộ nghiệp vụ của phân hệ Lễ tân (và Quản lý):
//   1. Dashboard Lễ tân (tất cả phiếu đang xử lý, cảnh báo quá 24h, chờ trả máy, lịch hẹn)
//   2. Lập phiếu tiếp nhận máy mới (hỗ trợ điền sẵn từ lịch hẹn, upload tối đa 5 ảnh)
//   3. Xuất giao diện In biên nhận / Phiếu tiếp nhận 1 tờ A4 kèm mã QR tra cứu
//   4. Xác nhận / Hủy lịch hẹn khách đặt online
//   5. Giao lại thợ khi bị từ chối, giao sửa chữa (giữ chỗ kho), xác nhận/từ chối báo giá hộ khách
//   6. Thu tiền, bàn giao máy & kích hoạt bảo hành điện tử
//   7. Tra cứu hạn bảo hành phiếu cũ & tiếp nhận phiếu thẩm định Bảo hành (RMA)
// ============================================================================

const qrcode = require('qrcode');                         // Thư viện tạo mã QR (xuất dạng Base64 Data URL để nhúng vào HTML in)
const phieuSuaModel = require('../models/phieuSuaModel'); // Model quản lý phiếu sửa chữa, lịch hẹn & tải kỹ thuật viên
const baoHanhModel = require('../models/baoHanhModel');   // Model tra cứu bảo hành & tạo phiếu RMA
const taiKhoanModel = require('../models/taiKhoanModel'); // Model tài khoản nhân sự
const khoModel = require('../models/khoModel');           // Model kho linh kiện

const leTanController = {

    // ------------------------------------------------------------------------
    // 1. HIỂN THỊ BÀN LÀM VIỆC LỄ TÂN (GET /le-tan/dashboard)
    // Quy đổi tab sang điều kiện lọc SQL, chạy song song 4 truy vấn và đếm badge thống kê
    // ------------------------------------------------------------------------
    async renderDashboard(req, res) {
        try {
            const { tab = 'tat-ca', search = '', appt_search = '', status = '' } = req.query;

            let filterStatus = status;
            if (tab === 'canh-bao-24h') {
                filterStatus = 'CANH_BAO_24H';
            } else if (tab === 'cho-giao-sua') {
                filterStatus = 'DA_DUYET_CHO_GIAO';
            } else if (tab === 'cho-tra-may') {
                filterStatus = 'CHO_TRA_MAY';
            }

            const needSeparateFilter = Boolean(filterStatus || search);
            const [activeTickets, filteredTickets, appointments, technicians] = await Promise.all([
                phieuSuaModel.getAllTickets({ limit: 500, includeCompleted: false }),
                needSeparateFilter
                    ? phieuSuaModel.getAllTickets({ status: filterStatus, search })
                    : Promise.resolve(null),
                phieuSuaModel.getAllAppointments({ search: appt_search }),
                phieuSuaModel.getTechniciansWorkload()
            ]);

            const tickets = needSeparateFilter ? filteredTickets : activeTickets;

            const counts = {
                tatCa: activeTickets.length,
                choThoNhan: activeTickets.filter(t => t.trang_thai === 'CHO_THO_NHAN').length,
                dangKiemTra: activeTickets.filter(t => t.trang_thai === 'DANG_KIEM_TRA').length,
                canhBao24h: activeTickets.filter(t => t.trang_thai === 'CHO_KHACH_DUYET' && !t.thoi_diem_khach_duyet && t.so_gio_cho_duyet !== null && Number(t.so_gio_cho_duyet) >= 24).length,
                choKhachDuyet: activeTickets.filter(t => t.trang_thai === 'CHO_KHACH_DUYET' && !t.thoi_diem_khach_duyet).length,
                daDuyetChoGiao: activeTickets.filter(t => t.trang_thai === 'CHO_KHACH_DUYET' && Boolean(t.thoi_diem_khach_duyet)).length,
                dangSuaChua: activeTickets.filter(t => t.trang_thai === 'DANG_SUA_CHUA').length,
                choTraMay: activeTickets.filter(t => ['HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA'].includes(t.trang_thai)).length,
                lichHenCho: appointments.filter(a => a.trang_thai === 'CHO_XAC_NHAN').length
            };

            res.render('le-tan/dashboard', {
                title: 'Bàn làm việc Lễ tân',
                tab,
                tickets,
                appointments,
                counts,
                technicians,
                search: search || '',
                apptSearch: appt_search || '',
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi dashboard lễ tân:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 2. HIỂN THỊ FORM LẬP PHIẾU NHẬN MÁY MỚI (GET /le-tan/tao-phieu)
    // Nếu có ?lich_hen_id=... trên URL thì tự lấy thông tin lịch hẹn để điền sẵn vào form
    // ------------------------------------------------------------------------
    async renderCreateTicket(req, res) {
        try {
            const { lich_hen_id } = req.query;
            let appointmentData = null;

            if (lich_hen_id) {
                const [rows] = await require('../config/db').query('SELECT * FROM lich_hen WHERE id = ?', [Number(lich_hen_id)]);
                if (rows.length > 0) appointmentData = rows[0];
            }

            const technicians = await phieuSuaModel.getTechniciansWorkload();

            res.render('le-tan/tao-phieu', {
                title: 'Lập phiếu Tiếp nhận Thiết bị Mới',
                technicians,
                appointment: appointmentData,
                user: req.session.user,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi trang tạo phiếu:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 3. XỬ LÝ TẠO PHIẾU NHẬN MÁY MỚI (POST /le-tan/tao-phieu)
    // Ghép đường dẫn ảnh ngoại quan đã upload -> Tạo phiếu -> Chuyển thẳng sang trang in A4
    // ------------------------------------------------------------------------
    async handleCreateTicket(req, res) {
        try {
            const {
                ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh,
                phu_kien_kem_theo, tinh_trang_ngoai_quan, sao_luu_du_lieu,
                mo_ta_loi_ban_dau, hen_tra_du_kien, nhan_vien_kiem_tra_id,
                lich_hen_id
            } = req.body;

            // Xử lý ảnh ngoại quan upload
            let anh_tiep_nhan = '';
            if (req.files && req.files.length > 0) {
                anh_tiep_nhan = req.files.map(f => `/uploads/${f.filename}`).join(',');
            }

            const result = await phieuSuaModel.createTicket({
                ten_khach: ten_khach.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                ten_thiet_bi: ten_thiet_bi.trim(),
                imei_thiet_bi: imei_thiet_bi ? imei_thiet_bi.trim() : null,
                mat_khau_man_hinh: mat_khau_man_hinh ? mat_khau_man_hinh.trim() : null,
                phu_kien_kem_theo: phu_kien_kem_theo ? phu_kien_kem_theo.trim() : null,
                tinh_trang_ngoai_quan: tinh_trang_ngoai_quan ? tinh_trang_ngoai_quan.trim() : null,
                sao_luu_du_lieu: sao_luu_du_lieu || 'RUI_RO',
                mo_ta_loi_ban_dau: mo_ta_loi_ban_dau.trim(),
                anh_tiep_nhan,
                hen_tra_du_kien,
                nhan_vien_tiep_nhan_id: req.session.user.id,
                nhan_vien_kiem_tra_id: Number(nhan_vien_kiem_tra_id),
                lich_hen_id: lich_hen_id ? Number(lich_hen_id) : null
            });

            // Chuyển hướng ngay tới màn hình in biên nhận
            res.redirect(`/le-tan/in-phieu/${result.id}?created=1`);
        } catch (error) {
            console.error('Lỗi tạo phiếu:', error);
            const technicians = await phieuSuaModel.getTechniciansWorkload();
            let appointmentData = null;
            if (req.body.lich_hen_id) {
                const [rows] = await require('../config/db').query('SELECT * FROM lich_hen WHERE id = ?', [Number(req.body.lich_hen_id)]);
                if (rows.length > 0) appointmentData = rows[0];
            }
            res.render('le-tan/tao-phieu', {
                title: 'Lập phiếu Tiếp nhận Thiết bị Mới',
                technicians,
                appointment: appointmentData,
                formData: req.body,
                error: error.message,
                user: req.session.user
            });
        }
    },

    // ------------------------------------------------------------------------
    // 4. HIỂN THỊ GIAO DIỆN IN BIÊN NHẬN / PHIẾU TIẾP NHẬN A4 (GET /le-tan/in-phieu/:id)
    // Sinh mã QR trỏ trực tiếp tới đường dẫn /tra-cuu/:maPhieu cho khách quét bằng điện thoại
    // ------------------------------------------------------------------------
    async renderPrintReceipt(req, res) {
        try {
            const { id } = req.params;
            const ticket = await phieuSuaModel.getTicketById(Number(id));
            if (!ticket) return res.status(404).send('Không tìm thấy phiếu');

            // Tạo mã QR URL trỏ đến trang tra cứu của khách
            const domain = req.protocol + '://' + req.get('host');
            const traCuuUrl = `${domain}/tra-cuu/${ticket.ma_phieu}`;
            const qrCodeDataUrl = await qrcode.toDataURL(traCuuUrl, {
                width: 200,
                margin: 1,
                color: {
                    dark: '#000000',
                    light: '#ffffff'
                }
            });

            res.render('le-tan/in-phieu', {
                title: `Biên nhận sửa chữa ${ticket.ma_phieu}`,
                ticket,
                qrCodeDataUrl,
                traCuuUrl,
                created: req.query.created === '1',
                user: req.session.user
            });
        } catch (error) {
            console.error('Lỗi in biên nhận:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 5. XÁC NHẬN HOẶC HỦY LỊCH HẸN ONLINE (POST /le-tan/lich-hen/:id/xac-nhan)
    // Nhận action = 'DA_XAC_NHAN' hoặc 'DA_HUY' từ bảng lịch hẹn trực tuyến
    // ------------------------------------------------------------------------
    async handleAppointmentAction(req, res) {
        try {
            const { id } = req.params;
            const { action } = req.body; // 'DA_XAC_NHAN' hoặc 'DA_HUY'
            if (!['DA_XAC_NHAN', 'DA_HUY'].includes(action)) {
                throw new Error('Trạng thái cập nhật lịch hẹn không hợp lệ');
            }
            await phieuSuaModel.updateAppointmentStatus(Number(id), action);
            const msg = action === 'DA_XAC_NHAN' ? 'Đã xác nhận lịch hẹn thành công' : 'Đã hủy lịch hẹn';
            res.redirect('/le-tan/dashboard?tab=lich-hen&success=' + encodeURIComponent(msg));
        } catch (error) {
            console.error('Lỗi cập nhật lịch hẹn:', error);
            res.redirect('/le-tan/dashboard?tab=lich-hen&error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 6. GIAO LẠI PHIẾU CHO KỸ THUẬT VIÊN KHÁC (POST /le-tan/phieu/:id/giao-lai)
    // Dùng khi phiếu đang ở trạng thái THO_TU_CHOI_CHO_GIAO_LAI
    // ------------------------------------------------------------------------
    async handleReassignTech(req, res) {
        try {
            const { id } = req.params;
            const { tho_id } = req.body;
            await phieuSuaModel.giaoLaiThoKiemTra(Number(id), Number(tho_id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã điều phối lại phiếu cho kỹ thuật viên mới thành công'));
        } catch (error) {
            console.error('Lỗi giao lại kỹ thuật viên:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 7. API LẤY CHI TIẾT PHIẾU & CÁC HẠNG MỤC BÁO GIÁ (GET /le-tan/api/phieu/:id)
    // Phục vụ modal gọi xác nhận báo giá quá 24h hộ khách (hiển thị checkbox từng hạng mục)
    // ------------------------------------------------------------------------
    async apiGetTicketDetails(req, res) {
        try {
            const { id } = req.params;
            const ticket = await phieuSuaModel.getTicketById(Number(id));
            if (!ticket) return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu' });
            res.json({ success: true, ticket });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    // ------------------------------------------------------------------------
    // 8. GIAO PHIẾU SỬA CHỮA CHO KỸ THUẬT VIÊN (POST /le-tan/phieu/:id/giao-sua)
    // Giữ chỗ linh kiện trong kho và chuyển phiếu sang DANG_SUA_CHUA
    // ------------------------------------------------------------------------
    async handleAssignRepair(req, res) {
        try {
            const { id } = req.params;
            const { tho_id } = req.body;
            await phieuSuaModel.giaoSuaChua(Number(id), Number(tho_id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã giao phiếu cho kỹ thuật viên tiến hành sửa chữa và giữ chỗ linh kiện trong kho'));
        } catch (error) {
            console.error('Lỗi giao sửa chữa:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 9. THU TIỀN, BÀN GIAO MÁY & KÍCH HOẠT BẢO HÀNH (POST /le-tan/phieu/:id/ban-giao)
    // Chuyển phiếu sang DA_BAN_GIAO và tự tính ngày hết hạn bảo hành cho từng linh kiện
    // ------------------------------------------------------------------------
    async handleDeliveryAndPayment(req, res) {
        try {
            const { id } = req.params;
            await phieuSuaModel.banGiaoThuTien(Number(id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã xác nhận thu tiền, bàn giao máy và kích hoạt bảo hành điện tử thành công!'));
        } catch (error) {
            console.error('Lỗi bàn giao thu tiền:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 10. XÁC NHẬN DUYỆT BÁO GIÁ HỘ KHÁCH QUA ĐIỆN THOẠI (POST /le-tan/phieu/:id/xac-nhan-sua-ho)
    // Dùng khi lễ tân gọi điện xác nhận các hạng mục khách đồng ý (đặc biệt phiếu quá 24h)
    // ------------------------------------------------------------------------
    async handleConfirmQuoteForCustomer(req, res) {
        try {
            const { id } = req.params;
            const { selected_items } = req.body;
            let items = [];
            if (selected_items) {
                items = Array.isArray(selected_items) ? selected_items : [selected_items];
            }
            await phieuSuaModel.xacNhanSuaHoKhach(Number(id), items);
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã xác nhận sửa hộ khách hàng thành công. Bạn có thể giao sửa chữa ngay!'));
        } catch (error) {
            console.error('Lỗi xác nhận sửa hộ:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 11. GHI NHẬN KHÁCH TỪ CHỐI SỬA & CHUYỂN ĐÓNG GÓI (POST /le-tan/phieu/:id/chuyen-dong-goi)
    // Chuyển phiếu sang KHACH_TU_CHOI_CHO_DONG_GOI để thợ lắp lại nguyên trạng trả khách
    // ------------------------------------------------------------------------
    async handleRejectQuoteForCustomer(req, res) {
        try {
            const { id } = req.params;
            await phieuSuaModel.chuyenDongGoiTraKhach(Number(id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã ghi nhận khách từ chối sửa. Phiếu đã chuyển sang thợ đóng gói trả máy'));
        } catch (error) {
            console.error('Lỗi chuyển đóng gói:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    // ------------------------------------------------------------------------
    // 12. API TRA CỨU HẠN BẢO HÀNH PHIẾU CŨ (GET /le-tan/api/tra-cuu-bao-hanh?ma_phieu=...)
    // Dùng trong modal Tiếp nhận Bảo hành (RMA) để kiểm tra linh kiện còn hạn hay đã hết hạn
    // ------------------------------------------------------------------------
    async apiCheckWarranty(req, res) {
        try {
            const { ma_phieu } = req.query;
            if (!ma_phieu) return res.json({ success: false, message: 'Vui lòng cung cấp mã phiếu' });
            const ticket = await baoHanhModel.checkWarrantyByTicketCode(ma_phieu);
            if (!ticket) return res.json({ success: false, message: 'Không tìm thấy phiếu sửa chữa gốc' });
            res.json({ success: true, ticket });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    // ------------------------------------------------------------------------
    // 13. TẠO PHIẾU KIỂM TRA BẢO HÀNH RMA (POST /le-tan/bao-hanh/tao-phieu)
    // Liên kết với phieu_goc_id, lưu ảnh hiện trạng, giao thợ thẩm định rồi chuyển sang in phiếu
    // ------------------------------------------------------------------------
    async handleCreateRMATicket(req, res) {
        try {
            const {
                phieu_goc_id, ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi,
                mat_khau_man_hinh, phu_kien_kem_theo, mo_ta_loi_ban_dau, hen_tra_du_kien,
                nhan_vien_kiem_tra_id, linh_kien_id
            } = req.body;

            let anh_tiep_nhan = '';
            if (req.files && req.files.length > 0) {
                anh_tiep_nhan = req.files.map(f => `/uploads/${f.filename}`).join(',');
            }

            const result = await baoHanhModel.createRMATicket({
                phieu_goc_id: phieu_goc_id ? Number(phieu_goc_id) : null,
                ten_khach: ten_khach ? ten_khach.trim() : '',
                so_dien_thoai: so_dien_thoai ? so_dien_thoai.trim() : '',
                ten_thiet_bi: ten_thiet_bi ? ten_thiet_bi.trim() : '',
                imei_thiet_bi: imei_thiet_bi || null,
                mat_khau_man_hinh: mat_khau_man_hinh || null,
                phu_kien_kem_theo: phu_kien_kem_theo || null,
                mo_ta_loi_ban_dau: mo_ta_loi_ban_dau ? mo_ta_loi_ban_dau.trim() : '',
                anh_tiep_nhan,
                hen_tra_du_kien,
                nhan_vien_tiep_nhan_id: req.session.user.id,
                nhan_vien_kiem_tra_id: Number(nhan_vien_kiem_tra_id)
            });

            res.redirect(`/le-tan/in-phieu/${result.id}?created=1`);
        } catch (error) {
            console.error('Lỗi tạo phiếu bảo hành RMA:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    }
};

// Xuất leTanController cho file routes/leTanRoutes.js
module.exports = leTanController;
