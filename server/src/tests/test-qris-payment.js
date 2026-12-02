import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../database/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_URL = 'http://localhost:5000';

async function runQrisEndToEndTest() {
  console.log('===================================================================');
  console.log('   UJI END-TO-END PEMBAYARAN QRIS ZFREE_GLOW -> ADMIN PANEL        ');
  console.log('===================================================================\n');

  let testProductId = null;
  const createdOrderIds = [];
  const uploadedProofFiles = [];

  try {
    // 0. Pastikan asset QRIS ada di client/public
    const qrisAssetPath = path.resolve(__dirname, '../../../client/public/qris-zfree-glow.jpg');
    if (!fs.existsSync(qrisAssetPath)) {
      throw new Error(`File QRIS tidak ditemukan di ${qrisAssetPath}`);
    }
    console.log(`[0/7] Verifikasi asset QRIS: OK (${fs.statSync(qrisAssetPath).size} bytes)`);

    // 1. Login Admin
    console.log('[1/7] Login Admin (admin@zglowra.com)...');
    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@zglowra.com', password: 'password123' }),
    });
    const adminLoginData = await adminLoginRes.json();
    if (!adminLoginData.success || !adminLoginData.token) {
      throw new Error(`Login Admin gagal: ${JSON.stringify(adminLoginData)}`);
    }
    const adminToken = adminLoginData.token;
    console.log('  -> Admin login OK');

    // 2. Buat produk uji sementara agar bisa di-checkout pelanggan
    console.log('[2/7] Membuat produk uji sementara untuk checkout QRIS...');
    const prodForm = new FormData();
    prodForm.append('name', 'Produk Uji QRIS Body Lotion 250ml');
    prodForm.append('category_id', '1');
    prodForm.append('sku', `ZG-QRIS-TEST-${Date.now().toString().slice(-4)}`);
    prodForm.append('price', '100000');
    prodForm.append('discount_price', '85000');
    prodForm.append('stock', '20');
    prodForm.append('weight_gram', '250');
    prodForm.append('description', 'Produk sementara untuk pengujian alur QRIS');
    prodForm.append('is_active', '1');

    const createProdRes = await fetch(`${BASE_URL}/api/admin/products`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: prodForm,
    });
    const createProdData = await createProdRes.json();
    if (!createProdData.success || !createProdData.productId) {
      throw new Error(`Gagal membuat produk uji: ${JSON.stringify(createProdData)}`);
    }
    testProductId = createProdData.productId;
    console.log(`  -> Produk uji dibuat dengan ID #${testProductId}`);

    // 3. Login Pelanggan
    console.log('[3/7] Login Pelanggan (pelanggan@zglowra.com)...');
    const custLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pelanggan@zglowra.com', password: 'password123' }),
    });
    const custLoginData = await custLoginRes.json();
    if (!custLoginData.success || !custLoginData.token) {
      throw new Error(`Login Pelanggan gagal: ${JSON.stringify(custLoginData)}`);
    }
    const custToken = custLoginData.token;
    console.log('  -> Pelanggan login OK');

    // Buat dummy screenshot bukti pembayaran QRIS
    const dummyProofBuffer = await sharp({
      create: {
        width: 500,
        height: 700,
        channels: 3,
        background: { r: 245, g: 245, b: 245 },
      },
    })
      .png()
      .toBuffer();

    // 4. SKENARIO A: Checkout QRIS + Langsung Unggah Bukti QRIS (seperti dari CheckoutPage)
    console.log('[4/7] Skenario A: Checkout QRIS + Unggah Bukti Pembayaran QRIS (GoPay)...');
    const orderResA = await fetch(`${BASE_URL}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        items: [{ product_id: testProductId, qty: 2 }],
        addressSnapshot: {
          penerima: 'Zahra Putri',
          telepon: '081298765432',
          provinsi: 'DKI Jakarta',
          kota: 'Jakarta Selatan',
          kecamatan: 'Cilandak',
          kode_pos: '12430',
          alamat_lengkap: 'Jl. Terogong Raya No. 45B',
        },
        courier: 'J&T Express (2-3 Hari)',
        shippingCost: 14000,
        paymentMethod: 'QRIS',
        note: 'Uji pembayaran QRIS',
      }),
    });
    const orderDataA = await orderResA.json();
    if (!orderDataA.success || !orderDataA.order) {
      throw new Error(`Gagal buat pesanan QRIS: ${JSON.stringify(orderDataA)}`);
    }
    const orderA = orderDataA.order;
    createdOrderIds.push(orderA.id);

    // Validasi timer expired_at ~15 menit untuk QRIS
    const diffMinutes = (new Date(orderA.expired_at).getTime() - Date.now()) / 60000;
    if (diffMinutes < 13 || diffMinutes > 16) {
      throw new Error(`Timer expired_at QRIS tidak sesuai 15 menit (terdeteksi ${diffMinutes.toFixed(2)} menit)`);
    }
    if (orderA.payment_method !== 'QRIS') {
      throw new Error(`payment_method seharusnya QRIS, dapat: ${orderA.payment_method}`);
    }
    console.log(`  -> Pesanan ${orderA.code} dibuat | Total: Rp ${orderA.total.toLocaleString('id-ID')} | Expired ~${diffMinutes.toFixed(1)} menit`);

    // Unggah bukti QRIS
    const payFormA = new FormData();
    payFormA.append('proof', new Blob([dummyProofBuffer], { type: 'image/png' }), 'bukti-qris-gopay.png');
    payFormA.append('bank', 'QRIS - GoPay');
    payFormA.append('amount', String(orderA.total));

    const payResA = await fetch(`${BASE_URL}/api/customer/orders/${orderA.code}/payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
      body: payFormA,
    });
    const payDataA = await payResA.json();
    if (!payDataA.success) {
      throw new Error(`Gagal unggah bukti QRIS: ${JSON.stringify(payDataA)}`);
    }
    console.log('  -> Bukti QRIS berhasil diunggah!');

    // 5. Verifikasi Data Pembayaran QRIS MASUK ke SEMUA Endpoint Admin!
    console.log('[5/7] Memverifikasi data pembayaran QRIS masuk ke Admin Panel...');

    // 5a. Admin Dashboard
    const dashRes = await fetch(`${BASE_URL}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const dashData = await dashRes.json();
    if (!dashData.success || dashData.stats.pendingPaymentsCount < 1) {
      throw new Error(`Dashboard Admin tidak menampilkan pendingPaymentsCount >= 1: ${JSON.stringify(dashData.stats)}`);
    }
    const recentMatch = dashData.recentOrders.find((o) => o.code === orderA.code);
    if (!recentMatch || recentMatch.payment_method !== 'QRIS') {
      throw new Error('Recent Orders di Admin Dashboard tidak menampilkan metode QRIS!');
    }
    console.log(`  -> Admin Dashboard: OK (pendingPaymentsCount=${dashData.stats.pendingPaymentsCount}, payment_method=${recentMatch.payment_method})`);

    // 5b. Admin Verifikasi Pembayaran (GET /api/admin/payments/pending & GET /api/admin/payments?method=QRIS)
    const pendingRes = await fetch(`${BASE_URL}/api/admin/payments/pending`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const pendingData = await pendingRes.json();
    const pendingPay = pendingData.payments?.find((p) => p.order_code === orderA.code);
    if (!pendingPay) {
      throw new Error('Pembayaran QRIS tidak ditemukan di GET /api/admin/payments/pending!');
    }
    if (pendingPay.bank !== 'QRIS - GoPay' || Number(pendingPay.amount) !== Number(orderA.total)) {
      throw new Error(`Data pembayaran di Admin tidak cocok: ${JSON.stringify(pendingPay)}`);
    }
    uploadedProofFiles.push(pendingPay.proof_path);
    console.log(`  -> Admin Antrean Verifikasi (/payments/pending): OK (bank="${pendingPay.bank}", amount=${pendingPay.amount}, proof="${pendingPay.proof_path}")`);

    const qrisFilterRes = await fetch(`${BASE_URL}/api/admin/payments?status=pending&method=QRIS`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const qrisFilterData = await qrisFilterRes.json();
    const filteredMatch = qrisFilterData.payments?.find((p) => p.order_code === orderA.code);
    if (!filteredMatch) {
      throw new Error('Filter QRIS di GET /api/admin/payments?method=QRIS tidak menemukan pesanan!');
    }
    console.log('  -> Admin Filter Pembayaran QRIS (/payments?status=pending&method=QRIS): OK');

    // 5c. Admin Kelola Pesanan (GET /api/admin/orders & GET /api/admin/orders/:id)
    const adminOrdersRes = await fetch(`${BASE_URL}/api/admin/orders?search=${orderA.code}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminOrdersData = await adminOrdersRes.json();
    const adminOrd = adminOrdersData.orders?.find((o) => o.code === orderA.code);
    if (!adminOrd || adminOrd.payment_bank !== 'QRIS - GoPay' || adminOrd.payment_status !== 'pending') {
      throw new Error(`Admin Orders list tidak menampilkan data pembayaran QRIS lengkap: ${JSON.stringify(adminOrd)}`);
    }

    const adminOrderDetailRes = await fetch(`${BASE_URL}/api/admin/orders/${orderA.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminOrderDetailData = await adminOrderDetailRes.json();
    if (!adminOrderDetailData.order?.payment || adminOrderDetailData.order.payment.bank !== 'QRIS - GoPay') {
      throw new Error('Admin Order Detail tidak menampilkan objek payment QRIS!');
    }
    console.log('  -> Admin Kelola Pesanan (/orders & /orders/:id): OK');

    // 6. Admin Setujui Pembayaran QRIS -> Verifikasi Status & Laporan
    console.log('[6/7] Admin menyetujui pembayaran QRIS (POST /api/admin/payments/:orderId/approve)...');
    const approveRes = await fetch(`${BASE_URL}/api/admin/payments/${orderA.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const approveData = await approveRes.json();
    if (!approveData.success) {
      throw new Error(`Admin gagal menyetujui pembayaran: ${JSON.stringify(approveData)}`);
    }

    // Verifikasi masuk tab Disetujui di Admin Payments & status pesanan Diproses
    const approvedListRes = await fetch(`${BASE_URL}/api/admin/payments?status=approved&method=QRIS`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const approvedListData = await approvedListRes.json();
    const approvedMatch = approvedListData.payments?.find((p) => p.order_code === orderA.code);
    if (!approvedMatch || approvedMatch.status !== 'approved' || approvedMatch.order_status !== 'Diproses') {
      throw new Error(`Status setelah approve tidak sesuai: ${JSON.stringify(approvedMatch)}`);
    }

    // Cek laporan penjualan
    const salesReportRes = await fetch(`${BASE_URL}/api/admin/reports/sales`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const salesReportData = await salesReportRes.json();
    const reportMatch = salesReportData.orders?.find((o) => o.code === orderA.code);
    if (!reportMatch || reportMatch.payment_method !== 'QRIS') {
      throw new Error('Pesanan QRIS tidak tercatat dengan benar di Laporan Penjualan Admin!');
    }
    console.log('  -> Approve Admin & Laporan Penjualan: OK (Status=Diproses, Payment=approved, Method=QRIS)');

    // 7. SKENARIO B: Admin Tolak QRIS -> Pelanggan Unggah Ulang QRIS -> Masuk Admin Lagi
    console.log('[7/7] Skenario B: Uji Penolakan & Unggah Ulang Bukti QRIS...');
    const orderResB = await fetch(`${BASE_URL}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        items: [{ product_id: testProductId, qty: 1 }],
        addressSnapshot: {
          penerima: 'Zahra Putri',
          telepon: '081298765432',
          provinsi: 'DKI Jakarta',
          kota: 'Jakarta Selatan',
          kecamatan: 'Cilandak',
          kode_pos: '12430',
          alamat_lengkap: 'Jl. Terogong Raya No. 45B',
        },
        courier: 'JNE Regular (2-3 Hari)',
        shippingCost: 15000,
        paymentMethod: 'QRIS',
      }),
    });
    const orderDataB = await orderResB.json();
    const orderB = orderDataB.order;
    createdOrderIds.push(orderB.id);

    const payFormB1 = new FormData();
    payFormB1.append('proof', new Blob([dummyProofBuffer], { type: 'image/png' }), 'qris-buram.png');
    payFormB1.append('bank', 'QRIS');
    payFormB1.append('amount', String(orderB.total));
    await fetch(`${BASE_URL}/api/customer/orders/${orderB.code}/payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
      body: payFormB1,
    });

    // Admin Reject
    const rejectRes = await fetch(`${BASE_URL}/api/admin/payments/${orderB.id}/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'Screenshot bukti QRIS terpotong' }),
    });
    const rejectData = await rejectRes.json();
    if (!rejectData.success) throw new Error('Gagal reject pembayaran QRIS');

    // Customer Re-upload via DANA
    const payFormB2 = new FormData();
    payFormB2.append('proof', new Blob([dummyProofBuffer], { type: 'image/png' }), 'qris-dana-jelas.png');
    payFormB2.append('bank', 'QRIS - DANA');
    payFormB2.append('amount', String(orderB.total));
    const reuploadRes = await fetch(`${BASE_URL}/api/customer/orders/${orderB.code}/payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
      body: payFormB2,
    });
    const reuploadData = await reuploadRes.json();
    if (!reuploadData.success) throw new Error('Gagal unggah ulang bukti QRIS setelah ditolak');

    const [payRowsB] = await pool.query('SELECT * FROM payments WHERE order_id = ?', [orderB.id]);
    if (payRowsB[0]?.bank !== 'QRIS - DANA' || payRowsB[0]?.status !== 'pending') {
      throw new Error(`Status unggah ulang tidak valid: ${JSON.stringify(payRowsB[0])}`);
    }
    uploadedProofFiles.push(payRowsB[0].proof_path);
    console.log('  -> Skenario Tolak & Unggah Ulang QRIS: OK');

    console.log('\n===================================================================');
    console.log('  SEMUA 7 TAHAP PENGUJIAN PEMBAYARAN QRIS -> ADMIN LULUS 100%!     ');
    console.log('===================================================================');
  } finally {
    // Cleanup seluruh data uji coba agar database tetap bersih!
    console.log('\n[CLEANUP] Membersihkan data uji coba dari database & storage...');
    for (const oid of createdOrderIds) {
      const [payRows] = await pool.query('SELECT proof_path FROM payments WHERE order_id = ?', [oid]);
      for (const pr of payRows) {
        if (pr.proof_path) uploadedProofFiles.push(pr.proof_path);
      }
      await pool.query('DELETE FROM order_status_logs WHERE order_id = ?', [oid]);
      await pool.query('DELETE FROM payments WHERE order_id = ?', [oid]);
      await pool.query('DELETE FROM order_items WHERE order_id = ?', [oid]);
      await pool.query('DELETE FROM stock_movements WHERE reference_type = "order" AND reference_id = ?', [oid]);
      await pool.query('DELETE FROM orders WHERE id = ?', [oid]);
    }
    if (testProductId) {
      await pool.query('DELETE FROM stock_movements WHERE product_id = ?', [testProductId]);
      await pool.query('DELETE FROM product_images WHERE product_id = ?', [testProductId]);
      await pool.query('DELETE FROM products WHERE id = ?', [testProductId]);
    }

    // Hapus file bukti uji di server/uploads/payments
    const uploadsRoot = path.resolve(__dirname, '../../uploads/payments');
    if (fs.existsSync(uploadsRoot)) {
      for (const p of uploadedProofFiles) {
        const base = path.basename(p).replace(/-med\.webp$|-orig\.webp$|-thumb\.webp$/, '');
        for (const suffix of ['-orig.webp', '-med.webp', '-thumb.webp']) {
          const full = path.join(uploadsRoot, `${base}${suffix}`);
          if (fs.existsSync(full)) fs.unlinkSync(full);
        }
      }
    }
    console.log('[CLEANUP] Database dan folder uploads kembali bersih!');
  }
}

runQrisEndToEndTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[GAGAL PENGUJIAN]:', err.message);
    process.exit(1);
  });
