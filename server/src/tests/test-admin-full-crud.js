import sharp from 'sharp';
import pool from '../database/db.js';

const BASE_URL = 'http://localhost:5000';

async function runFullAdminAudit() {
  console.log('=========================================================================');
  console.log('  UJI LENGKAP ADMIN: PRODUK, PO, KUPON, KATEGORI, SUPPLIER (100% E2E)    ');
  console.log('=========================================================================\n');

  // Login Admin
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@zglowra.com', password: 'password123' }),
  });
  const loginData = await loginRes.json();
  if (!loginData.success || !loginData.token) {
    throw new Error(`Login Admin gagal: ${JSON.stringify(loginData)}`);
  }
  const token = loginData.token;
  const authHeaders = { Authorization: `Bearer ${token}` };
  const jsonHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  console.log('[0] Login Admin: OK\n');

  // ==================== 1. KATEGORI (TAMBAH, EDIT, DUPLIKAT, HAPUS) ====================
  console.log('[1/5] Menguji KATEGORI (Tambah, Edit, Validasi Duplikat, Hapus)...');
  const catCreateRes = await fetch(`${BASE_URL}/api/admin/categories`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ name: 'Body Serum Uji', description: 'Serum tubuh pencerah uji coba' }),
  });
  const catCreate = await catCreateRes.json();
  if (!catCreate.success || !catCreate.categoryId) {
    throw new Error(`Gagal tambah kategori: ${JSON.stringify(catCreate)}`);
  }
  const catId = catCreate.categoryId;

  // Uji duplikat kategori (harus 400, bukan 500)
  const catDupRes = await fetch(`${BASE_URL}/api/admin/categories`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ name: 'Body Serum Uji', description: 'Duplikat' }),
  });
  if (catDupRes.status !== 400) {
    throw new Error(`Duplikat kategori seharusnya 400, dapat HTTP ${catDupRes.status}`);
  }

  // Edit kategori
  const catEditRes = await fetch(`${BASE_URL}/api/admin/categories/${catId}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify({ name: 'Body Serum Premium Uji', description: 'Deskripsi kategori diperbarui' }),
  });
  const catEdit = await catEditRes.json();
  if (!catEdit.success) throw new Error(`Gagal edit kategori: ${JSON.stringify(catEdit)}`);

  // Hapus kategori
  const catDelRes = await fetch(`${BASE_URL}/api/admin/categories/${catId}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const catDel = await catDelRes.json();
  if (!catDel.success) throw new Error(`Gagal hapus kategori: ${JSON.stringify(catDel)}`);
  console.log('  -> [PASS] Kategori: Tambah, Duplikat (400), Edit, Hapus = 100% NORMAL!\n');

  // ==================== 2. SUPPLIER (TAMBAH, EDIT, DUPLIKAT, HAPUS) ====================
  console.log('[2/5] Menguji SUPPLIER (Tambah, Edit, Validasi Duplikat Email, Hapus)...');
  const testSupEmail = `supplier.uji.${Date.now()}@zglowra.com`;
  const supCreateRes = await fetch(`${BASE_URL}/api/admin/suppliers`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      company_name: 'PT Kosmetika Nusantara Uji',
      contact_person: 'Rina Marlina',
      email: testSupEmail,
      phone: '08139746331',
      address: 'Jl. Industri Raya No. 12, Bekasi',
      password: 'password123',
    }),
  });
  const supCreate = await supCreateRes.json();
  if (!supCreate.success || !supCreate.supplierId) {
    throw new Error(`Gagal tambah supplier: ${JSON.stringify(supCreate)}`);
  }
  const supId = supCreate.supplierId;

  // Uji duplikat email supplier (harus 400)
  const supDupRes = await fetch(`${BASE_URL}/api/admin/suppliers`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      company_name: 'PT Duplikat',
      contact_person: 'Duplikat',
      email: testSupEmail,
      phone: '0812000000',
      address: 'Alamat',
      password: 'password123',
    }),
  });
  if (supDupRes.status !== 400) {
    throw new Error(`Duplikat email supplier seharusnya 400, dapat HTTP ${supDupRes.status}`);
  }

  // Edit supplier
  const supEditRes = await fetch(`${BASE_URL}/api/admin/suppliers/${supId}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify({
      company_name: 'PT Kosmetika Nusantara Tbk',
      contact_person: 'Rina Marlina Update',
      email: testSupEmail,
      phone: '08139746331',
      address: 'Kawasan Industri Jababeka Blok B2',
      password: '',
    }),
  });
  const supEdit = await supEditRes.json();
  if (!supEdit.success) throw new Error(`Gagal edit supplier: ${JSON.stringify(supEdit)}`);

  // Hapus supplier
  const supDelRes = await fetch(`${BASE_URL}/api/admin/suppliers/${supId}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const supDel = await supDelRes.json();
  if (!supDel.success) throw new Error(`Gagal hapus supplier: ${JSON.stringify(supDel)}`);
  console.log('  -> [PASS] Supplier: Tambah, Duplikat Email (400), Edit, Hapus = 100% NORMAL!\n');

  // ==================== 3. KUPON / VOUCHER (TAMBAH, EDIT, VALIDASI, HAPUS) ====================
  console.log('[3/5] Menguji KUPON / VOUCHER (Tambah, Edit, Duplikat, Validasi Publik, Hapus)...');
  const testCode = `GLOWUJI${Date.now().toString().slice(-3)}`;
  const vCreateRes = await fetch(`${BASE_URL}/api/admin/vouchers`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      code: testCode,
      type: 'percent',
      value: '15',
      min_purchase: '50000',
      quota: '50',
    }),
  });
  const vCreate = await vCreateRes.json();
  if (!vCreate.success || !vCreate.voucherId) {
    throw new Error(`Gagal tambah kupon: ${JSON.stringify(vCreate)}`);
  }
  const voucherId = vCreate.voucherId;

  // Uji duplikat kode kupon (harus 400)
  const vDupRes = await fetch(`${BASE_URL}/api/admin/vouchers`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ code: testCode, type: 'percent', value: '10', min_purchase: '50000', quota: '10' }),
  });
  if (vDupRes.status !== 400) {
    throw new Error(`Duplikat kode voucher seharusnya 400, dapat HTTP ${vDupRes.status}`);
  }

  // Edit kupon
  const vEditRes = await fetch(`${BASE_URL}/api/admin/vouchers/${voucherId}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify({
      code: testCode,
      type: 'fixed',
      value: '20000',
      min_purchase: '75000',
      quota: '30',
    }),
  });
  const vEdit = await vEditRes.json();
  if (!vEdit.success) throw new Error(`Gagal edit kupon: ${JSON.stringify(vEdit)}`);

  // Uji validasi kupon dari sisi publik
  const vCheckRes = await fetch(`${BASE_URL}/api/vouchers/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: testCode, subtotal: 100000 }),
  });
  const vCheck = await vCheckRes.json();
  if (!vCheck.success || Number(vCheck.voucher?.discount) !== 20000) {
    throw new Error(`Validasi kupon publik tidak cocok: ${JSON.stringify(vCheck)}`);
  }

  // Hapus kupon
  const vDelRes = await fetch(`${BASE_URL}/api/admin/vouchers/${voucherId}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const vDel = await vDelRes.json();
  if (!vDel.success) throw new Error(`Gagal hapus kupon: ${JSON.stringify(vDel)}`);
  console.log('  -> [PASS] Kupon/Voucher: Tambah, Duplikat (400), Edit, Cek Publik, Hapus = 100% NORMAL!\n');

  // ==================== 4. KELOLA PRODUK (TAMBAH 2, EDIT, HAPUS 1, SISAKAN 1) ====================
  console.log('[4/5] Menguji KELOLA PRODUK (Tambah 2 produk + foto WebP, Edit, Hapus 1, Sisakan 1)...');

  // Bersihkan produk lama jika ada agar hasil akhir tepat 1 produk bersih
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  await pool.query('TRUNCATE TABLE purchase_items');
  await pool.query('TRUNCATE TABLE purchases');
  await pool.query('TRUNCATE TABLE stock_movements');
  await pool.query('TRUNCATE TABLE product_images');
  await pool.query('TRUNCATE TABLE products');
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  const imgBuf1 = await sharp({
    create: { width: 600, height: 600, channels: 3, background: { r: 221, g: 105, b: 91 } },
  }).png().toBuffer();
  const imgBuf2 = await sharp({
    create: { width: 600, height: 600, channels: 3, background: { r: 245, g: 224, b: 220 } },
  }).png().toBuffer();

  // Produk #1 (YANG AKAN DISISAKAN!)
  const p1Form = new FormData();
  p1Form.append('name', 'Zfree Glow Gluta-Kojic Brightening Body Lotion 250ml');
  p1Form.append('category_id', '1');
  p1Form.append('sku', 'ZG-BL-001');
  p1Form.append('price', '89000');
  p1Form.append('discount_price', '79000');
  p1Form.append('stock', '40');
  p1Form.append('weight_gram', '280');
  p1Form.append('description', 'Body lotion pencerah dengan Glutathione, Niacinamide, dan Kojic Acid yang cepat meresap untuk kulit lembut bercahaya.');
  p1Form.append('ingredients', 'Aqua, Niacinamide, Glutathione, Kojic Acid, Shea Butter, Vitamin E');
  p1Form.append('how_to_use', 'Usapkan merata ke seluruh tubuh setiap pagi dan malam setelah mandi.');
  p1Form.append('is_active', '1');
  p1Form.append('is_featured', '1');
  p1Form.append('cover_index', '0');
  p1Form.append('images', new Blob([imgBuf1], { type: 'image/png' }), 'lotion-cover.png');
  p1Form.append('images', new Blob([imgBuf2], { type: 'image/png' }), 'lotion-gallery.png');

  const p1Res = await fetch(`${BASE_URL}/api/admin/products`, {
    method: 'POST',
    headers: authHeaders,
    body: p1Form,
  });
  const p1Data = await p1Res.json();
  if (!p1Data.success || !p1Data.productId) {
    throw new Error(`Gagal tambah produk #1: ${JSON.stringify(p1Data)}`);
  }
  const keptProductId = p1Data.productId;
  console.log(`  -> Produk #1 (disisakan) dibuat: ID #${keptProductId}`);

  // Uji duplikat SKU (harus 400)
  const pDupForm = new FormData();
  pDupForm.append('name', 'Produk Duplikat SKU');
  pDupForm.append('category_id', '1');
  pDupForm.append('sku', 'ZG-BL-001');
  pDupForm.append('price', '50000');
  pDupForm.append('stock', '10');
  const pDupRes = await fetch(`${BASE_URL}/api/admin/products`, {
    method: 'POST',
    headers: authHeaders,
    body: pDupForm,
  });
  if (pDupRes.status !== 400) {
    throw new Error(`Duplikat SKU seharusnya 400, dapat HTTP ${pDupRes.status}`);
  }

  // Produk #2 (untuk diuji Edit & Hapus)
  const p2Form = new FormData();
  p2Form.append('name', 'Zfree Glow Uji Scrub 200gr');
  p2Form.append('category_id', '2');
  p2Form.append('sku', 'ZG-BS-TMP');
  p2Form.append('price', '75000');
  p2Form.append('stock', '25');
  p2Form.append('weight_gram', '220');
  p2Form.append('description', 'Produk sementara untuk uji edit dan hapus.');
  p2Form.append('is_active', '1');
  p2Form.append('images', new Blob([imgBuf2], { type: 'image/png' }), 'scrub-temp.png');

  const p2Res = await fetch(`${BASE_URL}/api/admin/products`, {
    method: 'POST',
    headers: authHeaders,
    body: p2Form,
  });
  const p2Data = await p2Res.json();
  if (!p2Data.success || !p2Data.productId) {
    throw new Error(`Gagal tambah produk #2: ${JSON.stringify(p2Data)}`);
  }
  const tempProductId = p2Data.productId;

  // Edit Produk #2
  const p2EditForm = new FormData();
  p2EditForm.append('category_id', '2');
  p2EditForm.append('name', 'Zfree Glow Uji Scrub 250gr (Edited)');
  p2EditForm.append('sku', 'ZG-BS-TMP');
  p2EditForm.append('price', '82000');
  p2EditForm.append('discount_price', '74000');
  p2EditForm.append('stock', '35');
  p2EditForm.append('weight_gram', '250');
  p2EditForm.append('description', 'Deskripsi sudah diedit.');
  p2EditForm.append('ingredients', 'Walnut, Sakura');
  p2EditForm.append('how_to_use', 'Gosok lembut saat mandi');
  p2EditForm.append('is_active', '1');
  p2EditForm.append('is_featured', '0');

  const p2EditRes = await fetch(`${BASE_URL}/api/admin/products/${tempProductId}`, {
    method: 'PUT',
    headers: authHeaders,
    body: p2EditForm,
  });
  const p2EditData = await p2EditRes.json();
  if (!p2EditData.success) throw new Error(`Gagal edit produk #2: ${JSON.stringify(p2EditData)}`);

  // Hapus Produk #2 (soft delete)
  const p2DelRes = await fetch(`${BASE_URL}/api/admin/products/${tempProductId}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  const p2DelData = await p2DelRes.json();
  if (!p2DelData.success) throw new Error(`Gagal hapus produk #2: ${JSON.stringify(p2DelData)}`);

  // Pastikan tinggal 1 produk aktif di Admin & Katalog Publik
  const adminProdsRes = await (await fetch(`${BASE_URL}/api/admin/products`, { headers: authHeaders })).json();
  const publicProdsRes = await (await fetch(`${BASE_URL}/api/products`)).json();
  if (adminProdsRes.products.length !== 1 || publicProdsRes.data.length !== 1) {
    throw new Error(
      `Jumlah produk aktif seharusnya 1! Admin=${adminProdsRes.products.length}, Public=${publicProdsRes.data.length}`
    );
  }
  console.log(`  -> [PASS] Produk: Tambah, Duplikat SKU (400), Edit, Hapus, & Sisa tepat 1 produk aktif (${adminProdsRes.products[0].name})!\n`);

  // ==================== 5. DATA PO (BUAT PO, KONFIRMASI/KIRIM SUPPLIER, TERIMA STOK, HAPUS PO DRAFT) ====================
  console.log('[5/5] Menguji DATA PO (Buat PO -> Kirim Supplier -> Terima Admin + Stok Bertambah & Hapus PO Draft)...');
  const supList = await (await fetch(`${BASE_URL}/api/admin/suppliers`, { headers: authHeaders })).json();
  if (!supList.suppliers || supList.suppliers.length === 0) {
    throw new Error('Tidak ada supplier aktif untuk uji PO!');
  }
  const firstSupplier = supList.suppliers[0];

  // Buat PO #1
  const po1Res = await fetch(`${BASE_URL}/api/admin/purchases`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      supplier_id: firstSupplier.id,
      items: [{ product_id: keptProductId, qty: 15, cost_price: 45000 }],
      note: 'Restock rutin batch pertama',
    }),
  });
  const po1Data = await po1Res.json();
  if (!po1Data.success || !po1Data.purchase) {
    throw new Error(`Gagal buat PO #1: ${JSON.stringify(po1Data)}`);
  }
  const po1Id = po1Data.purchase.id;

  // Login Supplier #1 untuk konfirmasi & kirim PO #1
  const supLogin = await (
    await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: firstSupplier.email, password: 'password123' }),
    })
  ).json();
  if (!supLogin.success) throw new Error(`Login supplier ${firstSupplier.email} gagal`);

  const supConfirmRes = await (
    await fetch(`${BASE_URL}/api/supplier/purchases/${po1Id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supLogin.token}` },
      body: JSON.stringify({ note: 'Stok siap kirim' }),
    })
  ).json();
  if (!supConfirmRes.success) throw new Error(`Supplier gagal konfirmasi PO: ${JSON.stringify(supConfirmRes)}`);

  const supShipRes = await (
    await fetch(`${BASE_URL}/api/supplier/purchases/${po1Id}/ship`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supLogin.token}` },
      body: JSON.stringify({ courier: 'JNE Cargo', tracking_number: 'JNE-PO-889900' }),
    })
  ).json();
  if (!supShipRes.success) throw new Error(`Supplier gagal kirim PO: ${JSON.stringify(supShipRes)}`);

  // Admin Tandai Diterima -> Stok produk #1 harus naik dari 40 menjadi 55!
  const poReceiveRes = await (
    await fetch(`${BASE_URL}/api/admin/purchases/${po1Id}/receive`, {
      method: 'PUT',
      headers: authHeaders,
    })
  ).json();
  if (!poReceiveRes.success) throw new Error(`Admin gagal terima PO: ${JSON.stringify(poReceiveRes)}`);

  const [[prodAfterPo]] = await pool.query('SELECT stock FROM products WHERE id = ?', [keptProductId]);
  if (Number(prodAfterPo.stock) !== 55) {
    throw new Error(`Stok setelah terima PO seharusnya 55, dapat ${prodAfterPo.stock}`);
  }

  // Buat PO #2 (Draft) -> Hapus PO #2
  const po2Res = await (
    await fetch(`${BASE_URL}/api/admin/purchases`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        supplier_id: firstSupplier.id,
        items: [{ product_id: keptProductId, qty: 10, cost_price: 45000 }],
        note: 'PO draft uji hapus',
      }),
    })
  ).json();
  if (!po2Res.success) throw new Error(`Gagal buat PO #2: ${JSON.stringify(po2Res)}`);

  const po2DelRes = await (
    await fetch(`${BASE_URL}/api/admin/purchases/${po2Res.purchase.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    })
  ).json();
  if (!po2DelRes.success) throw new Error(`Gagal hapus PO #2: ${JSON.stringify(po2DelRes)}`);

  console.log(`  -> [PASS] Data PO: Buat PO -> Konfirmasi & Kirim Supplier -> Terima Admin (Stok 40 -> 55) -> Hapus PO Draft = 100% NORMAL!\n`);

  console.log('=========================================================================');
  console.log('  HASIL AKHIR: SEMUA 5 MODUL ADMIN LULUS 100% & TERSISA 1 PRODUK AKTIF!  ');
  console.log('=========================================================================');
  process.exit(0);
}

runFullAdminAudit().catch((err) => {
  console.error('\n[GAGAL UJI ADMIN]:', err.message);
  process.exit(1);
});
