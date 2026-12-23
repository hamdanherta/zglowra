import crypto from 'crypto';
import midtransClient from 'midtrans-client';
import pool from '../database/db.js';
import orderService from './order.service.js';

const SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/snap.js';
const PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/snap.js';

const CHANNEL_MAP = {
  qris: { label: 'QRIS Instan', bankName: 'QRIS', type: 'qris' },
  bca_va: { label: 'Virtual Account BCA', bankName: 'BCA', type: 'va' },
  bri_va: { label: 'Virtual Account BRI', bankName: 'BRI', type: 'va' },
  bni_va: { label: 'Virtual Account BNI', bankName: 'BNI', type: 'va' },
  mandiri_va: { label: 'Mandiri Bill Payment', bankName: 'Mandiri', type: 'echannel' },
};

function isPlaceholderKey(val) {
  if (!val) return true;
  const trimmed = String(val).trim();
  if (!trimmed) return true;
  return trimmed.includes('GANTI_DENGAN') || trimmed.includes('YOUR_');
}

function formatPaymentChannel(payload = {}) {
  const type = String(payload.payment_type || '').toLowerCase();
  if (type === 'bank_transfer') {
    const vaBank = payload.va_numbers?.[0]?.bank || (payload.permata_va_number ? 'permata' : '');
    return vaBank ? `Virtual Account ${String(vaBank).toUpperCase()}` : 'Virtual Account';
  }
  if (type === 'echannel') return 'Mandiri Bill Payment';
  if (type === 'qris') return 'QRIS Instan';
  if (type === 'gopay') return 'GoPay';
  if (type === 'shopeepay') return 'ShopeePay';
  if (type === 'credit_card') return 'Kartu Kredit/Debit';
  if (type === 'cstore') {
    const store = payload.store ? String(payload.store).toUpperCase() : 'Minimarket';
    return store;
  }
  return 'Pembayaran Otomatis';
}

function parseGatewayExpiry(expiryStr, fallbackMs) {
  if (expiryStr) {
    // Midtrans returns "YYYY-MM-DD HH:mm:ss" in WIB (+07:00)
    const iso = String(expiryStr).trim().replace(' ', 'T') + '+07:00';
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date(Date.now() + fallbackMs);
}

class MidtransService {
  getSettings() {
    const isProduction = String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
    const serverKey = String(process.env.MIDTRANS_SERVER_KEY || '').trim();
    const clientKey = String(process.env.MIDTRANS_CLIENT_KEY || '').trim();
    const configured = !isPlaceholderKey(serverKey) && !isPlaceholderKey(clientKey);

    return {
      isProduction,
      serverKey,
      clientKey,
      configured,
      snapUrl: isProduction ? PRODUCTION_SNAP_URL : SANDBOX_SNAP_URL,
    };
  }

  getPublicConfig() {
    const { configured, isProduction, clientKey, snapUrl } = this.getSettings();
    return {
      configured,
      isProduction,
      clientKey: configured ? clientKey : '',
      snapUrl,
    };
  }

  getGatewayStatus() {
    const { configured } = this.getSettings();
    return {
      available: configured,
      channels: [
        { code: 'qris', label: 'QRIS Instan', subtitle: 'Scan QR dari semua e-wallet & m-banking' },
        { code: 'bca_va', label: 'Virtual Account BCA', subtitle: 'Transfer otomatis via m-BCA / KlikBCA' },
        { code: 'bri_va', label: 'Virtual Account BRI', subtitle: 'Transfer otomatis via BRImo / ATM BRI' },
        { code: 'bni_va', label: 'Virtual Account BNI', subtitle: 'Transfer otomatis via wondr / BNI Mobile' },
        { code: 'mandiri_va', label: 'Mandiri Bill', subtitle: 'Bayar otomatis via Livin by Mandiri' },
      ],
    };
  }

  getSnapClient() {
    const { isProduction, serverKey, clientKey, configured } = this.getSettings();
    if (!configured) {
      throw new Error('Layanan pembayaran otomatis belum aktif. Silakan gunakan metode pembayaran manual.');
    }
    return new midtransClient.Snap({
      isProduction,
      serverKey,
      clientKey,
    });
  }

  getCoreClient() {
    const { isProduction, serverKey, clientKey, configured } = this.getSettings();
    if (!configured) {
      throw new Error('Layanan pembayaran otomatis belum aktif. Silakan gunakan metode pembayaran manual.');
    }
    return new midtransClient.CoreApi({
      isProduction,
      serverKey,
      clientKey,
    });
  }

  verifySignature({ order_id, status_code, gross_amount, signature_key }) {
    const { serverKey, configured } = this.getSettings();
    if (!configured || !signature_key) return false;
    const raw = `${order_id}${status_code}${gross_amount}${serverKey}`;
    const expected = crypto.createHash('sha512').update(raw).digest('hex');
    return expected === signature_key;
  }

  buildCommonPayload({ order, user, addressSnapshot, items = [] }) {
    const grossAmount = Math.max(1, Math.round(Number(order.total)));
    const itemDetails = [];

    for (const item of items) {
      const unitPrice = Math.round(Number(item.price_snapshot));
      const qty = parseInt(item.qty, 10) || 1;
      itemDetails.push({
        id: `PROD-${item.product_id}`,
        price: unitPrice,
        quantity: qty,
        name: String(item.name_snapshot || 'Produk ZGlowra').slice(0, 50),
      });
    }

    const shipCost = Math.round(Number(order.shipping_cost || 0));
    if (shipCost > 0) {
      itemDetails.push({
        id: 'SHIPPING',
        price: shipCost,
        quantity: 1,
        name: `Ongkir ${String(order.courier || 'Kurir')}`.slice(0, 50),
      });
    }

    const discount = Math.round(Number(order.discount || 0));
    if (discount > 0) {
      itemDetails.push({
        id: 'DISCOUNT',
        price: -discount,
        quantity: 1,
        name: 'Diskon Voucher',
      });
    }

    const itemSum = itemDetails.reduce((acc, it) => acc + it.price * it.quantity, 0);

    const payload = {
      transaction_details: {
        order_id: order.code,
        gross_amount: grossAmount,
      },
      customer_details: {
        first_name: String(addressSnapshot?.penerima || user?.name || 'Pelanggan ZGlowra').slice(0, 50),
        email: user?.email || 'customer@zglowra.local',
        phone: String(addressSnapshot?.telepon || user?.phone || ''),
        shipping_address: addressSnapshot
          ? {
              first_name: String(addressSnapshot.penerima || '').slice(0, 50),
              phone: String(addressSnapshot.telepon || ''),
              address: String(addressSnapshot.alamat_lengkap || '').slice(0, 200),
              city: String(addressSnapshot.kota || '').slice(0, 50),
              postal_code: String(addressSnapshot.kode_pos || '').slice(0, 10),
              country_code: 'IDN',
            }
          : undefined,
      },
    };

    if (itemDetails.length > 0 && itemSum === grossAmount) {
      payload.item_details = itemDetails;
    }

    return payload;
  }

  /**
   * Charge via Core API so the frontend can display a 100% white-label ZGlowra modal
   */
  async chargeCoreTransaction({ order, user, addressSnapshot, items = [], channel = 'qris' }) {
    const core = this.getCoreClient();
    const normalizedChannel = CHANNEL_MAP[channel] ? channel : 'qris';
    const meta = CHANNEL_MAP[normalizedChannel];
    const basePayload = this.buildCommonPayload({ order, user, addressSnapshot, items });

    const { isProduction } = this.getSettings();
    let chargePayload;
    if (normalizedChannel === 'qris') {
      const qrisAcquirer =
        String(process.env.MIDTRANS_QRIS_ACQUIRER || '').trim() ||
        (isProduction ? 'gopay' : 'airpay shopee');
      chargePayload = {
        ...basePayload,
        payment_type: 'qris',
        qris: {
          acquirer: qrisAcquirer,
        },
        custom_expiry: {
          expiry_duration: 15,
          unit: 'minute',
        },
      };
    } else if (normalizedChannel === 'mandiri_va') {
      chargePayload = {
        ...basePayload,
        payment_type: 'echannel',
        echannel: {
          bill_info1: 'Pembayaran:',
          bill_info2: 'ZGlowra',
        },
        custom_expiry: {
          expiry_duration: 24,
          unit: 'hour',
        },
      };
    } else {
      const bankCode = normalizedChannel.replace('_va', '');
      chargePayload = {
        ...basePayload,
        payment_type: 'bank_transfer',
        bank_transfer: {
          bank: bankCode,
        },
        custom_expiry: {
          expiry_duration: 24,
          unit: 'hour',
        },
      };
    }

    const response = await core.charge(chargePayload);
    const qrAction = response.actions?.find(
      (a) => a.name === 'generate-qr-code' || a.name === 'generate-qr-code-v2'
    );
    const vaObj = response.va_numbers?.[0] || null;
    const expiryDate = parseGatewayExpiry(
      response.expiry_time,
      normalizedChannel === 'qris' ? 15 * 60 * 1000 : 24 * 60 * 60 * 1000
    );

    const instruction = {
      channel: normalizedChannel,
      channel_label: meta.label,
      type: meta.type,
      bank_name: meta.bankName,
      amount: Math.round(Number(order.total)),
      qr_url: qrAction?.url || null,
      qr_string: response.qr_string || null,
      va_number: vaObj?.va_number || response.permata_va_number || null,
      biller_code: response.biller_code || null,
      bill_key: response.bill_key || null,
      expiry_time: expiryDate.toISOString(),
      reference_id: response.transaction_id || null,
    };

    return {
      channel: normalizedChannel,
      channel_label: meta.label,
      transaction_id: response.transaction_id || null,
      payment_type: response.payment_type || normalizedChannel,
      transaction_status: response.transaction_status || 'pending',
      expired_at: expiryDate,
      instruction,
    };
  }

  /**
   * Apply gateway transaction status (from webhook notification or status API sync)
   */
  async applyMidtransStatus(payload) {
    const orderCode = payload?.order_id;
    const txStatus = String(payload?.transaction_status || '').toLowerCase();
    const fraudStatus = String(payload?.fraud_status || '').toLowerCase();
    const txId = payload?.transaction_id || null;
    const paymentType = payload?.payment_type || null;
    const bankLabel = formatPaymentChannel(payload);

    if (!orderCode) {
      throw new Error('Kode pesanan tidak ditemukan pada notifikasi pembayaran.');
    }

    const connection = await pool.getConnection();
    let shouldCancelOrderId = null;
    let cancelReason = '';

    try {
      await connection.beginTransaction();

      const [orders] = await connection.query(
        'SELECT id, code, status, total, payment_method FROM orders WHERE code = ? FOR UPDATE',
        [orderCode]
      );

      if (orders.length === 0) {
        await connection.rollback();
        return { found: false, orderCode, transaction_status: txStatus };
      }

      const order = orders[0];
      const [existingPayments] = await connection.query(
        'SELECT id, status, bank FROM payments WHERE order_id = ?',
        [order.id]
      );

      const resolvedBankLabel =
        bankLabel !== 'Pembayaran Otomatis'
          ? bankLabel
          : (existingPayments[0]?.bank || order.payment_method || 'Pembayaran Otomatis');

      const isPaid =
        txStatus === 'settlement' ||
        (txStatus === 'capture' && (!fraudStatus || fraudStatus === 'accept'));
      const isPending =
        txStatus === 'pending' ||
        (txStatus === 'capture' && fraudStatus === 'challenge');
      const isFailed = ['deny', 'cancel', 'expire', 'failure'].includes(txStatus);

      const upsertPayment = async (payStatus, rejectedReason = null, markVerified = false) => {
        if (existingPayments.length > 0) {
          await connection.query(
            `UPDATE payments
             SET bank = ?, amount = ?, status = ?, rejected_reason = ?,
                 midtrans_transaction_id = COALESCE(?, midtrans_transaction_id),
                 midtrans_payment_type = COALESCE(?, midtrans_payment_type),
                 midtrans_transaction_status = ?,
                 verified_at = ${markVerified ? 'COALESCE(verified_at, NOW())' : 'verified_at'},
                 updated_at = NOW()
             WHERE order_id = ?`,
            [resolvedBankLabel, order.total, payStatus, rejectedReason, txId, paymentType, txStatus || null, order.id]
          );
        } else {
          await connection.query(
            `INSERT INTO payments (
               order_id, bank, amount, proof_path,
               midtrans_transaction_id, midtrans_payment_type, midtrans_transaction_status,
               status, rejected_reason, verified_at
             ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ${markVerified ? 'NOW()' : 'NULL'})`,
            [order.id, resolvedBankLabel, order.total, txId, paymentType, txStatus || null, payStatus, rejectedReason]
          );
        }
      };

      if (isPaid) {
        await upsertPayment('approved', null, true);

        if (['Menunggu Pembayaran', 'Menunggu Verifikasi', 'Pembayaran Ditolak'].includes(order.status)) {
          await connection.query(
            `UPDATE orders
             SET status = 'Diproses', payment_method = ?, paid_at = COALESCE(paid_at, NOW())
             WHERE id = ?`,
            [resolvedBankLabel, order.id]
          );

          await connection.query(
            `INSERT INTO order_status_logs (order_id, status, note, user_id)
             VALUES (?, 'Diproses', ?, NULL)`,
            [
              order.id,
              `Pembayaran otomatis terkonfirmasi melalui ${resolvedBankLabel} (Ref: ${txId || '-'}). Pesanan sedang disiapkan.`,
            ]
          );
        }
      } else if (isPending) {
        await upsertPayment('pending', null, false);
      } else if (isFailed) {
        const statusText = txStatus === 'expire' ? 'kedaluwarsa' : txStatus === 'cancel' ? 'dibatalkan' : 'ditolak';
        await upsertPayment('rejected', `Pembayaran otomatis ${statusText}.`, false);

        if (!['Dibatalkan', 'Selesai', 'Diproses', 'Dikirim'].includes(order.status)) {
          shouldCancelOrderId = order.id;
          cancelReason = `Pembayaran otomatis ${statusText}. Stok produk telah dikembalikan otomatis.`;
        }
      }

      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }

    if (shouldCancelOrderId) {
      await orderService.cancelOrder(shouldCancelOrderId, cancelReason, null);
    }

    return {
      found: true,
      orderCode,
      transaction_status: txStatus,
      payment_type: paymentType,
      bank: bankLabel,
    };
  }

  /**
   * Poll transaction status directly from payment gateway
   */
  async syncOrderStatus(orderCode) {
    const core = this.getCoreClient();
    let statusResponse;
    try {
      statusResponse = await core.transaction.status(orderCode);
    } catch (err) {
      const apiCode = err?.httpStatusCode || err?.ApiResponse?.status_code;
      if (String(apiCode) === '404') {
        return {
          found: true,
          orderCode,
          transaction_status: 'not_started',
          message: 'Menunggu pembayaran diselesaikan.',
        };
      }
      throw new Error('Gagal memeriksa status pembayaran saat ini. Silakan coba beberapa saat lagi.');
    }

    const result = await this.applyMidtransStatus(statusResponse);
    return {
      ...result,
      raw_status: statusResponse.transaction_status,
    };
  }
}

export const midtransService = new MidtransService();
export default midtransService;
