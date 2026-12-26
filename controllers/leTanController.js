const qrcode = require('qrcode');
const phieuSuaModel = require('../models/phieuSuaModel');
const baoHanhModel = require('../models/baoHanhModel');
const taiKhoanModel = require('../models/taiKhoanModel');
const khoModel = require('../models/khoModel');

const leTanController = {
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
                canhBao24h: activeTickets.filter(t => t.trang_thai === 'CHO_KHACH_DUYET' && !t.thoi_diem_khach_duyet && t.so_gio_cho_duyet >= 24).length,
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

    async renderCreateTicket(req, res) {
        try {
            const { lich_hen_id } = req.query;
            let appointmentData = null;

            if (lich_hen_id) {
                const [rows] = await require('../config/db').query('SELECT * FROM lich_hen WHERE id = ?', [lich_hen_id]);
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
                const [rows] = await require('../config/db').query('SELECT * FROM lich_hen WHERE id = ?', [req.body.lich_hen_id]);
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

    async renderPrintReceipt(req, res) {
        try {
            const { id } = req.params;
            const ticket = await phieuSuaModel.getTicketById(id);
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

    async handleAppointmentAction(req, res) {
        try {
            const { id } = req.params;
            const { action } = req.body; // 'DA_XAC_NHAN' hoặc 'DA_HUY'
            if (!['DA_XAC_NHAN', 'DA_HUY'].includes(action)) {
                throw new Error('Trạng thái cập nhật lịch hẹn không hợp lệ');
            }
            await phieuSuaModel.updateAppointmentStatus(id, action);
            const msg = action === 'DA_XAC_NHAN' ? 'Đã xác nhận lịch hẹn thành công' : 'Đã hủy lịch hẹn';
            res.redirect('/le-tan/dashboard?tab=lich-hen&success=' + encodeURIComponent(msg));
        } catch (error) {
            console.error('Lỗi cập nhật lịch hẹn:', error);
            res.redirect('/le-tan/dashboard?tab=lich-hen&error=' + encodeURIComponent(error.message));
        }
    },

    async handleReassignTech(req, res) {
        try {
            const { id } = req.params;
            const { tho_id } = req.body;
            await phieuSuaModel.giaoLaiThoKiemTra(id, Number(tho_id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã điều phối lại phiếu cho kỹ thuật viên mới thành công'));
        } catch (error) {
            console.error('Lỗi giao lại kỹ thuật viên:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async apiGetTicketDetails(req, res) {
        try {
            const { id } = req.params;
            const ticket = await phieuSuaModel.getTicketById(id);
            if (!ticket) return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu' });
            res.json({ success: true, ticket });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    async handleAssignRepair(req, res) {
        try {
            const { id } = req.params;
            const { tho_id } = req.body;
            await phieuSuaModel.giaoSuaChua(id, Number(tho_id));
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã giao phiếu cho kỹ thuật viên tiến hành sửa chữa và giữ chỗ linh kiện trong kho'));
        } catch (error) {
            console.error('Lỗi giao sửa chữa:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async handleDeliveryAndPayment(req, res) {
        try {
            const { id } = req.params;
            await phieuSuaModel.banGiaoThuTien(id);
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã xác nhận thu tiền, bàn giao máy và kích hoạt bảo hành điện tử thành công!'));
        } catch (error) {
            console.error('Lỗi bàn giao thu tiền:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async handleConfirmQuoteForCustomer(req, res) {
        try {
            const { id } = req.params;
            const { selected_items } = req.body;
            let items = [];
            if (selected_items) {
                items = Array.isArray(selected_items) ? selected_items : [selected_items];
            }
            await phieuSuaModel.xacNhanSuaHoKhach(id, items);
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã xác nhận sửa hộ khách hàng thành công. Bạn có thể giao sửa chữa ngay!'));
        } catch (error) {
            console.error('Lỗi xác nhận sửa hộ:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

    async handleRejectQuoteForCustomer(req, res) {
        try {
            const { id } = req.params;
            await phieuSuaModel.chuyenDongGoiTraKhach(id);
            res.redirect('/le-tan/dashboard?success=' + encodeURIComponent('Đã ghi nhận khách từ chối sửa. Phiếu đã chuyển sang thợ đóng gói trả máy'));
        } catch (error) {
            console.error('Lỗi chuyển đóng gói:', error);
            res.redirect('/le-tan/dashboard?error=' + encodeURIComponent(error.message));
        }
    },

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

module.exports = leTanController;
