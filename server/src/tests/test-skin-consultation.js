import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../database/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_URL = 'http://localhost:5000';

async function runConsultationTest() {
  console.log('======================================================================');
  console.log('   UJI END-TO-END KONSULTASI KULIT -> ADMIN -> REKOMENDASI -> NOTIF   ');
  console.log('======================================================================\n');

  const createdProductIds = [];
  let createdConsultationId = null;
  let uploadedPhotoPath = null;

  try {
    // 1. Login Admin & Buat 2 Produk Uji untuk Direkomendasikan
    console.log('[1/6] Login Admin & membuat 2 produk uji untuk rekomendasi...');
    const adminLogin = await (
      await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@zglowra.com', password: 'password123' }),
      })
    ).json();
    if (!adminLogin.success) throw new Error('Login Admin gagal');
    const adminToken = adminLogin.token;

    const sampleProducts = [
      { name: 'Zfree Glow Gluta-Kojic Body Lotion 250ml', cat: '1', sku: `ZG-CONS-1-${Date.now().toString().slice(-3)}`, price: '89000', discount: '79000' },
      { name: 'Zfree Glow Sakura Brightening Body Scrub 200gr', cat: '2', sku: `ZG-CONS-2-${Date.now().toString().slice(-3)}`, price: '85000', discount: '' },
    ];

    for (const sp of sampleProducts) {
      const fd = new FormData();
      fd.append('name', sp.name);
      fd.append('category_id', sp.cat);
      fd.append('sku', sp.sku);
      fd.append('price', sp.price);
      if (sp.discount) fd.append('discount_price', sp.discount);
      fd.append('stock', '30');
      fd.append('weight_gram', '250');
      fd.append('description', 'Produk uji untuk rekomendasi konsultasi kulit');
      fd.append('is_active', '1');
      const res = await (
        await fetch(`${BASE_URL}/api/admin/products`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
          body: fd,
        })
      ).json();
      if (!res.success) throw new Error(`Gagal buat produk uji: ${JSON.stringify(res)}`);
      createdProductIds.push(res.productId);
    }
    console.log(`  -> 2 Produk uji dibuat: IDs [${createdProductIds.join(', ')}]`);

    // 2. Login Pelanggan & Kirim Konsultasi Kulit (dengan foto)
    console.log('[2/6] Pelanggan login & mengirim konsultasi kulit...');
    const custLogin = await (
      await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'pelanggan@zglowra.com', password: 'password123' }),
      })
    ).json();
    if (!custLogin.success) throw new Error('Login Pelanggan gagal');
    const custToken = custLogin.token;

    const dummySkinPhoto = await sharp({
      create: { width: 400, height: 400, channels: 3, background: { r: 245, g: 220, b: 210 } },
    })
      .png()
      .toBuffer();

    const consultForm = new FormData();
    consultForm.append('skin_type', 'Kering');
    consultForm.append('skin_concerns', JSON.stringify(['Kulit Kusam', 'Warna Kulit Belang', 'Kering & Bersisik']));
    consultForm.append('skin_condition', 'Kulit tangan dan kaki sering kering bersisik serta terlihat belang karena aktivitas di luar ruangan.');
    consultForm.append('goal', 'Kulit lebih lembap, halus, dan cerah merata');
    consultForm.append('allergies', 'Tidak ada alergi bahan aktif');
    consultForm.append('current_routine', 'Sabun mandi biasa tanpa body lotion');
    consultForm.append('photo', new Blob([dummySkinPhoto], { type: 'image/png' }), 'kondisi-kulit.png');

    const submitRes = await (
      await fetch(`${BASE_URL}/api/customer/consultations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${custToken}` },
        body: consultForm,
      })
    ).json();
    if (!submitRes.success || !submitRes.consultation) {
      throw new Error(`Gagal kirim konsultasi: ${JSON.stringify(submitRes)}`);
    }
    createdConsultationId = submitRes.consultation.id;
    uploadedPhotoPath = submitRes.consultation.photo_path;
    console.log(`  -> Konsultasi #${createdConsultationId} berhasil dikirim (status=${submitRes.consultation.status}, photo=${uploadedPhotoPath})`);

    // 3. Cek Dashboard Admin (Muncul di Stat & Recent Consultations)
    console.log('[3/6] Memverifikasi konsultasi muncul di Dashboard Admin...');
    const dashRes = await (
      await fetch(`${BASE_URL}/api/admin/dashboard`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).json();
    if (!dashRes.success || dashRes.stats.pendingConsultationsCount < 1) {
      throw new Error(`pendingConsultationsCount tidak bertambah di Dashboard Admin: ${JSON.stringify(dashRes.stats)}`);
    }
    const foundRecent = dashRes.recentConsultations?.find((c) => c.id === createdConsultationId);
    if (!foundRecent) {
      throw new Error('Konsultasi baru tidak muncul di recentConsultations Dashboard Admin!');
    }
    console.log(`  -> Dashboard Admin OK (pendingConsultationsCount=${dashRes.stats.pendingConsultationsCount})`);

    // 4. Admin Jawab & Rekomendasikan 2 Produk
    console.log('[4/6] Admin membalas konsultasi & merekomendasikan 2 produk...');
    const replyRes = await (
      await fetch(`${BASE_URL}/api/admin/consultations/${createdConsultationId}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          admin_reply: 'Untuk kulit kering dan belang, gunakan Body Scrub 2x seminggu untuk mengangkat sel kulit mati, lalu rutin oleskan Gluta-Kojic Body Lotion setiap pagi dan malam setelah mandi.',
          recommended_product_ids: createdProductIds,
        }),
      })
    ).json();
    if (!replyRes.success || replyRes.consultation?.status !== 'answered') {
      throw new Error(`Admin gagal menjawab konsultasi: ${JSON.stringify(replyRes)}`);
    }
    console.log(`  -> Admin berhasil membalas dengan ${replyRes.consultation.recommended_products.length} produk rekomendasi!`);

    // 5. Cek Notifikasi Pelanggan
    console.log('[5/6] Memverifikasi notifikasi otomatis masuk ke Pelanggan...');
    const notifRes = await (
      await fetch(`${BASE_URL}/api/customer/notifications`, {
        headers: { Authorization: `Bearer ${custToken}` },
      })
    ).json();
    if (!notifRes.success || notifRes.unreadCount < 1) {
      throw new Error(`Notifikasi tidak masuk ke pelanggan: ${JSON.stringify(notifRes)}`);
    }
    const consultNotif = notifRes.notifications.find(
      (n) => n.type === 'consultation_reply' && n.is_read === 0
    );
    if (!consultNotif) {
      throw new Error('Notifikasi bertipe consultation_reply tidak ditemukan!');
    }
    console.log(`  -> Notifikasi Pelanggan OK: "${consultNotif.title}" -> "${consultNotif.message}" (link=${consultNotif.link})`);

    // Tandai dibaca
    const readRes = await (
      await fetch(`${BASE_URL}/api/customer/notifications/${consultNotif.id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${custToken}` },
      })
    ).json();
    if (!readRes.success) throw new Error('Gagal menandai notifikasi dibaca');

    // 6. Cek Halaman Riwayat Konsultasi Pelanggan (Jawaban + Produk Rekomendasi)
    console.log('[6/6] Memverifikasi jawaban & produk rekomendasi tampil di sisi Pelanggan...');
    const custConsultRes = await (
      await fetch(`${BASE_URL}/api/customer/consultations`, {
        headers: { Authorization: `Bearer ${custToken}` },
      })
    ).json();
    const myConsult = custConsultRes.consultations?.find((c) => c.id === createdConsultationId);
    if (!myConsult || myConsult.status !== 'answered' || myConsult.recommended_products.length !== 2) {
      throw new Error(`Data jawaban di sisi pelanggan tidak lengkap: ${JSON.stringify(myConsult)}`);
    }
    console.log(`  -> Sisi Pelanggan OK: status=${myConsult.status}, rekomendasi=${myConsult.recommended_products.map((p) => p.name).join(' + ')}`);

    console.log('\n======================================================================');
    console.log('  SEMUA 6 TAHAP PENGUJIAN KONSULTASI KULIT -> ADMIN -> NOTIF LULUS!   ');
    console.log('======================================================================');
  } finally {
    console.log('\n[CLEANUP] Membersihkan data uji konsultasi...');
    if (createdConsultationId) {
      await pool.query('DELETE FROM skin_consultations WHERE id = ?', [createdConsultationId]);
    }
    await pool.query("DELETE FROM notifications WHERE type IN ('consultation', 'consultation_reply')");
    for (const pid of createdProductIds) {
      await pool.query('DELETE FROM stock_movements WHERE product_id = ?', [pid]);
      await pool.query('DELETE FROM product_images WHERE product_id = ?', [pid]);
      await pool.query('DELETE FROM products WHERE id = ?', [pid]);
    }
    if (uploadedPhotoPath) {
      const uploadsMisc = path.resolve(__dirname, '../../uploads/misc');
      const base = path.basename(uploadedPhotoPath).replace(/-med\.webp$|-orig\.webp$|-thumb\.webp$/, '');
      for (const suffix of ['-orig.webp', '-med.webp', '-thumb.webp']) {
        const full = path.join(uploadsMisc, `${base}${suffix}`);
        if (fs.existsSync(full)) fs.unlinkSync(full);
      }
    }
    console.log('[CLEANUP] Database & storage kembali bersih!');
  }
}

runConsultationTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[GAGAL PENGUJIAN]:', err.message);
    process.exit(1);
  });
