import crypto from 'crypto';
import midtransClient from 'midtrans-client';
import pool from '../database/db.js';
import orderService from './order.service.js';

const SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/snap.js';
const PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/snap.js';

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
    return vaBank ? `Midtrans (VA ${String(vaBank).toUpperCase()})` : 'Midtrans (Virtual Account)';
  }
  if (type === 'echannel') return 'Midtrans (Mandiri Bill)';
  if (type === 'qris') return 'Midtrans (QRIS)';
  if (type === 'gopay') return 'Midtrans (GoPay)';
  if (type === 'shopeepay') return 'Midtrans (ShopeePay)';
  if (type === 'credit_card') return 'Midtrans (Kartu Kredit/Debit)';
  if (type === 'cstore') {
    const store = payload.store ? String(payload.store).toUpperCase() : 'Minimarket';
    return `Midtrans (${store})`;
  }
  if (type) return `Midtrans (${type.replace(/_/g, ' ').toUpperCase()})`;
  return 'Midtrans';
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

  getSnapClient() {
    const { isProduction, serverKey, clientKey, configured } = this.getSettings();
    if (!configured) {
      throw new Error(
        'Midtrans belum dikonfigurasi. Isi MIDTRANS_SERVER_KEY dan MIDTRANS_CLIENT_KEY di server/.env lalu restart server.'
      );
    }
    return new midtransClient.Snap({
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

  async createSnapTransaction({ order, user, addressSnapshot, items = [] }) {
    const snap = this.getSnapClient();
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

    const parameter = {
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
      expiry: {
        unit: 'hours',
        duration: 24,
      },
    };

    if (itemDetails.length > 0 && itemSum === grossAmount) {
      parameter.item_details = itemDetails;
    }

    const transaction = await snap.createTransaction(parameter);
    return {
      token: transaction.token,
      redirect_url: transaction.redirect_url,
    };
  }

  /**
   * Apply Midtrans transaction status (from webhook notification or status API sync)
   */
  async applyMidtransStatus(payload) {
    const orderCode = payload?.order_id;
    const txStatus = String(payload?.transaction_status || '').toLowerCase();
    const fraudStatus = String(payload?.fraud_status || '').toLowerCase();
    const txId = payload?.transaction_id || null;
    const paymentType = payload?.payment_type || null;
    const bankLabel = formatPaymentChannel(payload);

    if (!orderCode) {
      throw new Error('order_id tidak ditemukan pada notifikasi Midtrans.');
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
        'SELECT id, status FROM payments WHERE order_id = ?',
        [order.id]
      );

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
            [bankLabel, order.total, payStatus, rejectedReason, txId, paymentType, txStatus || null, order.id]
          );
        } else {
          await connection.query(
            `INSERT INTO payments (
               order_id, bank, amount, proof_path,
               midtrans_transaction_id, midtrans_payment_type, midtrans_transaction_status,
               status, rejected_reason, verified_at
             ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ${markVerified ? 'NOW()' : 'NULL'})`,
            [order.id, bankLabel, order.total, txId, paymentType, txStatus || null, payStatus, rejectedReason]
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
            [bankLabel, order.id]
          );

          await connection.query(
            `INSERT INTO order_status_logs (order_id, status, note, user_id)
             VALUES (?, 'Diproses', ?, NULL)`,
            [
              order.id,
              `Pembayaran otomatis terkonfirmasi oleh ${bankLabel} (ID Transaksi: ${txId || '-'}). Pesanan sedang disiapkan.`,
            ]
          );
        }
      } else if (isPending) {
        await upsertPayment('pending', null, false);
        if (order.status === 'Menunggu Pembayaran') {
          await connection.query(
            'UPDATE orders SET payment_method = ? WHERE id = ?',
            [bankLabel, order.id]
          );
        }
      } else if (isFailed) {
        const statusText = txStatus === 'expire' ? 'kedaluwarsa' : txStatus === 'cancel' ? 'dibatalkan' : 'ditolak';
        await upsertPayment('rejected', `Pembayaran Midtrans ${statusText} (${txStatus}).`, false);

        if (!['Dibatalkan', 'Selesai', 'Diproses', 'Dikirim'].includes(order.status)) {
          shouldCancelOrderId = order.id;
          cancelReason = `Pembayaran Midtrans ${statusText} (${txStatus}). Stok produk telah dikembalikan otomatis.`;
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
   * Poll Midtrans Status API directly (very helpful for localhost testing without ngrok)
   */
  async syncOrderStatus(orderCode) {
    const snap = this.getSnapClient();
    let statusResponse;
    try {
      statusResponse = await snap.transaction.status(orderCode);
    } catch (err) {
      const apiCode = err?.httpStatusCode || err?.ApiResponse?.status_code;
      if (String(apiCode) === '404') {
        return {
          found: true,
          orderCode,
          transaction_status: 'not_started',
          message: 'Pelanggan belum memilih metode pembayaran di popup Midtrans.',
        };
      }
      throw new Error(err?.ApiResponse?.status_message || err?.message || 'Gagal memeriksa status transaksi Midtrans.');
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

