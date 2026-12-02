import assert from 'node:assert/strict';
import pool from '../database/db.js';

const BASE = 'http://localhost:5000/api';

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email, password) {
  const { status, data } = await api('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(status, 200, `Login failed for ${email}: ${JSON.stringify(data)}`);
  assert.equal(data.success, true);
  return data.token;
}

async function main() {
  console.log('=== Supplier Portal & PO E2E API Test ===');
  const adminToken = await login('admin@zglowra.com', 'password123');
  const supplier1Token = await login('supplier1@zglowra.com', 'password123');
  const supplier2Token = await login('supplier2@zglowra.com', 'password123');

  // 1. Fetch active product & supplier1 id
  const prodRes = await api('/admin/products', { token: adminToken });
  assert.equal(prodRes.status, 200);
  const product = prodRes.data.products[0];
  assert.ok(product, 'Must have at least 1 active product');
  const initialStock = product.stock;

  const supListRes = await api('/admin/suppliers', { token: adminToken });
  assert.equal(supListRes.status, 200);
  const supplier1 = supListRes.data.suppliers.find((s) => s.email === 'supplier1@zglowra.com');
  assert.ok(supplier1, 'Supplier 1 must exist');

  console.log(`Target product: #${product.id} ${product.name} (stock=${initialStock}), Supplier: #${supplier1.id} ${supplier1.company_name}`);

  // 2. Supplier Dashboard check (includes rejected_count)
  const dashRes = await api('/supplier/dashboard', { token: supplier1Token });
  assert.equal(dashRes.status, 200);
  assert.ok('rejected_count' in dashRes.data.stats, 'Dashboard stats must include rejected_count');
  console.log('[PASS] GET /supplier/dashboard includes rejected_count');

  // 3. Supplier Products list & upsert
  const spListRes = await api('/supplier/products', { token: supplier1Token });
  assert.equal(spListRes.status, 200);
  assert.ok(spListRes.data.products.length >= 1, 'Supplier must see all active store products');
  const spItem = spListRes.data.products.find((p) => p.product_id === product.id);
  assert.ok(spItem, 'Active product must be returned in /supplier/products');

  const spPutRes = await api(`/supplier/products/${product.id}`, {
    method: 'PUT',
    token: supplier1Token,
    body: { cost_price: 44000, available_stock: 250, is_available: 1 },
  });
  assert.equal(spPutRes.status, 200);
  assert.equal(spPutRes.data.success, true);

  const spVerifyRes = await api('/supplier/products', { token: supplier1Token });
  const spUpdated = spVerifyRes.data.products.find((p) => p.product_id === product.id);
  assert.equal(parseFloat(spUpdated.cost_price), 44000);
  assert.equal(spUpdated.available_stock, 250);
  assert.equal(spUpdated.is_available, 1);
  assert.equal(spUpdated.is_configured, 1);
  console.log('[PASS] GET & PUT /supplier/products upsert works');

  // 4. Supplier Profile validation & update + restore
  const profGet = await api('/supplier/profile', { token: supplier1Token });
  assert.equal(profGet.status, 200);
  const origProf = profGet.data.supplier;

  const profInvalid = await api('/supplier/profile', {
    method: 'PUT',
    token: supplier1Token,
    body: { company_name: '   ', contact_person: '', phone: '0812', address: 'Test' },
  });
  assert.equal(profInvalid.status, 400, 'Empty company/contact must return 400');

  const profUpdate = await api('/supplier/profile', {
    method: 'PUT',
    token: supplier1Token,
    body: {
      company_name: origProf.company_name,
      contact_person: origProf.contact_person,
      phone: origProf.phone,
      address: origProf.address,
    },
  });
  assert.equal(profUpdate.status, 200);
  console.log('[PASS] GET & PUT /supplier/profile validation and update works');

  // 5. Admin creates PO #A (Confirm -> Ship -> Receive) & PO #B (Reject)
  const poARes = await api('/admin/purchases', {
    method: 'POST',
    token: adminToken,
    body: {
      supplier_id: supplier1.id,
      items: [{ product_id: product.id, qty: 10, cost_price: 44000 }],
      note: 'PO Test Terima & Kirim',
    },
  });
  assert.equal(poARes.status, 201, `Create PO A failed: ${JSON.stringify(poARes.data)}`);
  const poAId = poARes.data.purchase.id;

  const poBRes = await api('/admin/purchases', {
    method: 'POST',
    token: adminToken,
    body: {
      supplier_id: supplier1.id,
      items: [{ product_id: product.id, qty: 15, cost_price: 44000 }],
      note: 'PO Test Penolakan',
    },
  });
  assert.equal(poBRes.status, 201, `Create PO B failed: ${JSON.stringify(poBRes.data)}`);
  const poBId = poBRes.data.purchase.id;
  console.log(`[PASS] Admin created PO #A (id=${poAId}) and PO #B (id=${poBId})`);

  try {
    // 6. Cross-supplier authorization boundary check
    const crossConfirm = await api(`/supplier/purchases/${poAId}/confirm`, {
      method: 'POST',
      token: supplier2Token,
      body: { note: 'Unauthorized attempt' },
    });
    assert.equal(crossConfirm.status, 400, 'Supplier 2 must not confirm Supplier 1 PO');
    console.log('[PASS] Cross-supplier authorization blocked');

    // 7. Reject PO #B with empty reason -> MUST fail 400
    const rejectEmpty1 = await api(`/supplier/purchases/${poBId}/reject`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: '' },
    });
    assert.equal(rejectEmpty1.status, 400, 'Reject without reason must return 400');

    const rejectEmpty2 = await api(`/supplier/purchases/${poBId}/reject`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: '    ' },
    });
    assert.equal(rejectEmpty2.status, 400, 'Reject with whitespace-only reason must return 400');
    console.log('[PASS] Reject PO enforces mandatory non-empty reason (400)');

    // 8. Reject PO #B with valid reason -> 200
    const rejectReason = 'Stok bahan baku botol kemasan sedang habis di pabrik, estimasi restock 5 hari kerja';
    const rejectOk = await api(`/supplier/purchases/${poBId}/reject`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: rejectReason },
    });
    assert.equal(rejectOk.status, 200, `Reject PO B failed: ${JSON.stringify(rejectOk.data)}`);

    // Verify rejection reason appears in Supplier list, Supplier detail, and Admin list
    const supPOs = await api('/supplier/purchases', { token: supplier1Token });
    const supPOB = supPOs.data.purchases.find((p) => p.id === poBId);
    assert.equal(supPOB.status, 'Ditolak');
    assert.ok(supPOB.note.includes(rejectReason), 'Supplier PO list must contain rejection reason');

    const supPOBDetail = await api(`/supplier/purchases/${poBId}`, { token: supplier1Token });
    assert.equal(supPOBDetail.status, 200);
    assert.equal(supPOBDetail.data.purchase.status, 'Ditolak');
    assert.ok(supPOBDetail.data.purchase.note.includes(rejectReason));

    const adminPOs = await api('/admin/purchases', { token: adminToken });
    const adminPOB = adminPOs.data.purchases.find((p) => p.id === poBId);
    assert.equal(adminPOB.status, 'Ditolak');
    assert.ok(adminPOB.note.includes(rejectReason), 'Admin PO list must display supplier rejection reason');
    console.log('[PASS] Rejected PO & exact reason synced to Supplier and Admin views');

    // 9. State transition guards on rejected PO #B
    const confirmRejected = await api(`/supplier/purchases/${poBId}/confirm`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: 'Should fail' },
    });
    assert.equal(confirmRejected.status, 400, 'Cannot confirm an already rejected PO');

    const receiveRejected = await api(`/admin/purchases/${poBId}/receive`, {
      method: 'PUT',
      token: adminToken,
    });
    assert.equal(receiveRejected.status, 400, 'Admin cannot receive a rejected PO');
    console.log('[PASS] Rejected PO cannot be confirmed or received');

    // 10. Accept -> Ship -> Receive PO #A
    const shipBeforeConfirm = await api(`/supplier/purchases/${poAId}/ship`, {
      method: 'POST',
      token: supplier1Token,
      body: { courier: 'JNE Trucking', trackingNumber: 'SJ-EARLY' },
    });
    assert.equal(shipBeforeConfirm.status, 400, 'Cannot ship before confirming PO');

    const confirmOk = await api(`/supplier/purchases/${poAId}/confirm`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: 'Pesanan siap diproduksi dan dikemas.' },
    });
    assert.equal(confirmOk.status, 200);

    const rejectAfterConfirm = await api(`/supplier/purchases/${poAId}/reject`, {
      method: 'POST',
      token: supplier1Token,
      body: { note: 'Terlambat menolak' },
    });
    assert.equal(rejectAfterConfirm.status, 400, 'Cannot reject an already confirmed PO');

    const shipEmpty = await api(`/supplier/purchases/${poAId}/ship`, {
      method: 'POST',
      token: supplier1Token,
      body: { courier: '', trackingNumber: '' },
    });
    assert.equal(shipEmpty.status, 400, 'Cannot ship with empty courier/tracking');

    const shipOk = await api(`/supplier/purchases/${poAId}/ship`, {
      method: 'POST',
      token: supplier1Token,
      body: { courier: 'JNE Trucking', trackingNumber: 'SJ-TEST-2026' },
    });
    assert.equal(shipOk.status, 200);

    const receiveOk = await api(`/admin/purchases/${poAId}/receive`, {
      method: 'PUT',
      token: adminToken,
    });
    assert.equal(receiveOk.status, 200);

    const doubleReceive = await api(`/admin/purchases/${poAId}/receive`, {
      method: 'PUT',
      token: adminToken,
    });
    assert.equal(doubleReceive.status, 400, 'Cannot double receive PO');

    const prodAfterRes = await api('/admin/products', { token: adminToken });
    const prodAfter = prodAfterRes.data.products.find((p) => p.id === product.id);
    assert.equal(prodAfter.stock, initialStock + 10, `Expected stock ${initialStock + 10}, got ${prodAfter.stock}`);
    console.log(`[PASS] Full Accept -> Ship -> Admin Receive flow incremented stock (${initialStock} -> ${prodAfter.stock})`);
  } finally {
    // Cleanup temporary test POs & restore initial stock cleanly
    await pool.query('DELETE FROM stock_movements WHERE reference_type = ? AND reference_id IN (?, ?)', ['purchase', poAId, poBId]);
    await pool.query('UPDATE products SET stock = ? WHERE id = ?', [initialStock, product.id]);
    await pool.query('DELETE FROM purchases WHERE id IN (?, ?)', [poAId, poBId]);
    await pool.end();
    console.log('[CLEANUP] Temporary API test POs removed and product stock restored');
  }

  console.log('=== ALL SUPPLIER PO API TESTS PASSED 100% ===');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

