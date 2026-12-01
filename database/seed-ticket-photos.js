require('dotenv').config();
const db = require('../config/db');

async function seedTicketPhotos() {
    const [tickets] = await db.query('SELECT id, ma_phieu, ten_thiet_bi, mo_ta_loi_ban_dau, anh_tiep_nhan, anh_bang_chung_loi FROM phieu_sua_chua ORDER BY id');

    let updated = 0;
    for (const t of tickets) {
        const name = (t.ten_thiet_bi || '').toLowerCase();
        const desc = (t.mo_ta_loi_ban_dau || '').toLowerCase();

        // Chọn bộ 3 ảnh chụp ngoại quan thực tế tương ứng với từng dòng thiết bị & lỗi
        let photo1 = '/images/tickets/intake-iphone-front.jpg';
        let photo2 = '/images/tickets/intake-phone-back.jpg';
        let photo3 = '/images/services/thay-man-hinh.jpg';

        if (name.includes('samsung') || name.includes('fold')) {
            photo1 = '/images/services/thay-man-hinh.jpg';
            photo2 = '/images/tickets/intake-phone-back.jpg';
            photo3 = desc.includes('pin') ? '/images/services/thay-pin.jpg' : '/images/banners/cleanroom-lab.jpg';
        } else if (name.includes('macbook') || name.includes('laptop') || name.includes('asus') || name.includes('hp') || name.includes('lenovo')) {
            photo1 = '/images/banners/cleanroom-lab.jpg';
            photo2 = desc.includes('vệ sinh') || desc.includes('keo') ? '/images/services/ve-sinh-may.jpg' : '/images/services/nang-cap.jpg';
            photo3 = desc.includes('ổ cứng') || desc.includes('ssd') ? '/images/services/cuu-du-lieu.jpg' : '/images/services/sua-mainboard.jpg';
        } else if (name.includes('ipad')) {
            photo1 = '/images/services/ep-kinh.jpg';
            photo2 = '/images/tickets/intake-phone-back.jpg';
            photo3 = '/images/banners/cleanroom-lab.jpg';
        } else {
            // iPhone
            photo1 = '/images/tickets/intake-iphone-front.jpg';
            photo2 = '/images/tickets/intake-phone-back.jpg';
            if (desc.includes('camera')) {
                photo3 = '/images/services/camera.jpg';
            } else if (desc.includes('pin')) {
                photo3 = '/images/services/thay-pin.jpg';
            } else if (desc.includes('kính') || desc.includes('ép')) {
                photo3 = '/images/services/ep-kinh.jpg';
            } else if (desc.includes('nguồn') || desc.includes('sóng') || desc.includes('main') || desc.includes('faceid')) {
                photo3 = '/images/services/sua-mainboard.jpg';
            } else {
                photo3 = '/images/services/thay-man-hinh.jpg';
            }
        }

        const gallery = [photo1, photo2, photo3].join(',');

        let evidence = t.anh_bang_chung_loi;
        if (t.ma_phieu === 'BH2026-002' || (evidence && evidence.startsWith('/uploads/bh002'))) {
            evidence = '/images/services/sua-mainboard.jpg';
        }

        await db.query(
            'UPDATE phieu_sua_chua SET anh_tiep_nhan = ?, anh_bang_chung_loi = ? WHERE id = ?',
            [gallery, evidence, t.id]
        );
        updated++;
    }

    console.log(`Updated realistic 3-photo intake galleries for ${updated} tickets!`);
    process.exit(0);
}

seedTicketPhotos().catch(err => {
    console.error('Seed ticket photos error:', err);
    process.exit(1);
});
