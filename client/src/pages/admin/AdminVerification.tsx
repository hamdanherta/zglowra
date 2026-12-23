import React, { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Eye, QrCode, CreditCard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

const STATUS_TABS = [
  { key: 'pending', label: 'Menunggu Verifikasi' },
  { key: 'approved', label: 'Disetujui' },
  { key: 'rejected', label: 'Ditolak' },
  { key: 'all', label: 'Semua Pembayaran' },
];

const METHOD_FILTERS = [
  { key: 'all', label: 'Semua Metode' },
  { key: 'Otomatis', label: 'Otomatis' },
  { key: 'QRIS', label: 'QRIS Manual' },
  { key: 'Transfer', label: 'Transfer Bank' },
];

export const AdminVerification: React.FC = () => {
  const { token } = useAuth();
  const [payments, setPayments] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [methodFilter, setMethodFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Reject Modal
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedPay, setSelectedPay] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Image Preview Modal
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState('');

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
      if (methodFilter && methodFilter !== 'all') params.set('method', methodFilter);

      const res = await fetch(`/api/admin/payments?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setPayments(data.payments || []);
      }
    } catch {
      toast.error('Gagal memuat data pembayaran');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, [token, statusFilter, methodFilter]);

  const handleApprove = async (orderId: number) => {
    if (!confirm('Apakah bukti pembayaran valid dan ingin disetujui?')) return;
    try {
      setIsProcessing(true);
      const res = await fetch(`/api/admin/payments/${orderId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchPayments();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error('Gagal menyetujui pembayaran');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenReject = (pay: any) => {
    setSelectedPay(pay);
    setRejectReason('Nominal pembayaran tidak sesuai / mutasi belum masuk');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      toast.error('Alasan penolakan wajib diisi');
      return;
    }

    try {
      setIsProcessing(true);
      const res = await fetch(`/api/admin/payments/${selectedPay.order_id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setRejectModalOpen(false);
        fetchPayments();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error('Gagal menolak pembayaran');
    } finally {
      setIsProcessing(false);
    }
  };

  const renderStatusPill = (status: string) => {
    if (status === 'approved') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#E6F4EA] text-[#137333]">
          Disetujui
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FCE8E6] text-[#C5221F]">
          Ditolak
        </span>
      );
    }
    return (
      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FEF7E0] text-[#B06000]">
        Menunggu Verifikasi
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-brand-text">
          Verifikasi &amp; Data Pembayaran
        </h1>
        <p className="text-xs text-brand-text-body/70 mt-1">
          Periksa bukti pembayaran QRIS dan transfer bank pelanggan sebelum pesanan diproses.
        </p>
      </div>

      {/* Filter Tabs */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          {STATUS_TABS.map((tab) => (
            <button
              type="button"
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-brand-text text-white shadow-button'
                  : 'bg-brand-soft text-brand-text-body hover:bg-brand-coral-soft'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {METHOD_FILTERS.map((mf) => (
            <button
              type="button"
              key={mf.key}
              onClick={() => setMethodFilter(mf.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                methodFilter === mf.key
                  ? 'bg-brand-coral-soft text-brand-text shadow-sm'
                  : 'bg-brand-soft text-brand-text-body/70 hover:text-brand-text'
              }`}
            >
              {mf.label}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-6 space-y-4 animate-pulse">
              <div className="h-5 bg-brand-soft rounded-xl w-1/2" />
              <div className="aspect-video bg-brand-soft rounded-2xl" />
              <div className="h-4 bg-brand-soft rounded-xl w-3/4" />
              <div className="h-4 bg-brand-soft rounded-xl w-2/3" />
            </Card>
          ))}
        </div>
      ) : payments.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {payments.map((p) => {
            const isQris = String(p.bank || p.payment_method || '').toUpperCase().includes('QRIS');
            return (
              <Card key={p.id} className="p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono font-bold text-sm text-brand-text">
                      {p.order_code}
                    </span>
                    {renderStatusPill(p.status)}
                  </div>

                  {/* Method Badge */}
                  <div className="mb-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                        isQris
                          ? 'bg-brand-coral-soft text-brand-text'
                          : 'bg-brand-soft text-brand-text-body'
                      }`}
                    >
                      {isQris ? (
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {p.bank}
                    </span>
                  </div>

                  {/* Proof Image or Midtrans Gateway Box */}
                  {p.proof_path ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewImg(p.proof_path);
                        setImageModalOpen(true);
                      }}
                      className="relative w-full aspect-video rounded-2xl bg-brand-soft overflow-hidden mb-4 cursor-pointer group flex items-center justify-center"
                    >
                      <img
                        src={p.proof_path}
                        alt={`Bukti Pembayaran ${p.order_code}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-brand-text-body/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-bold gap-1.5">
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        Lihat Bukti Utuh
                      </div>
                    </button>
                  ) : (
                    <div className="w-full rounded-2xl bg-brand-soft p-4 mb-4 space-y-1 text-xs text-brand-text-body">
                      <p className="font-bold text-brand-text">Pembayaran Verifikasi Otomatis</p>
                      <p>
                        Status Pembayaran:{' '}
                        <strong className="uppercase text-brand-text">
                          {p.status === 'approved' ? 'Terverifikasi' : p.status === 'rejected' ? 'Gagal / Kedaluwarsa' : 'Menunggu'}
                        </strong>
                      </p>
                      <p className="font-mono text-[11px] break-all">
                        Ref: {p.midtrans_transaction_id || '-'}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-brand-text-body">
                    <p>
                      Pelanggan: <strong className="text-brand-text">{p.customer_name}</strong>
                    </p>
                    <p>
                      Metode / Channel: <strong>{p.bank}</strong>
                    </p>
                    <p>
                      Nominal Bukti: <strong>Rp {parseFloat(p.amount).toLocaleString('id-ID')}</strong>
                    </p>
                    <p>
                      Total Tagihan Pesanan:{' '}
                      <strong className="font-serif text-sm text-brand-text">
                        Rp {parseFloat(p.order_total).toLocaleString('id-ID')}
                      </strong>
                    </p>
                    {p.rejected_reason && (
                      <p className="p-2.5 rounded-xl bg-[#FCE8E6] text-[#C5221F] font-medium mt-2">
                        Alasan Ditolak: {p.rejected_reason}
                      </p>
                    )}
                    <p className="text-[10px] text-brand-text-body/60 pt-1">
                      Diunggah: {new Date(p.created_at).toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>

                {/* Action buttons only when pending */}
                {p.status === 'pending' && (
                  <div className="flex items-center gap-3 pt-6">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleApprove(p.order_id)}
                      disabled={isProcessing}
                      className="flex-1"
                      icon={<CheckCircle className="w-4 h-4" />}
                    >
                      Setujui
                    </Button>

                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleOpenReject(p)}
                      disabled={isProcessing}
                      className="flex-1"
                      icon={<XCircle className="w-4 h-4" />}
                    >
                      Tolak
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="p-12 text-center">
          <CheckCircle className="w-12 h-12 text-success mx-auto mb-3" aria-hidden="true" />
          <h3 className="font-serif text-xl font-bold text-brand-text">
            {statusFilter === 'pending'
              ? 'Semua Pembayaran Telah Terverifikasi'
              : 'Belum Ada Data Pembayaran'}
          </h3>
          <p className="text-xs text-brand-text-body mt-1">
            {statusFilter === 'pending'
              ? 'Tidak ada antrean bukti pembayaran QRIS atau transfer bank saat ini.'
              : 'Belum ditemukan data pembayaran yang sesuai dengan filter yang dipilih.'}
          </p>
        </Card>
      )}

      {/* Image Preview Modal */}
      <Modal
        isOpen={imageModalOpen}
        onClose={() => setImageModalOpen(false)}
        title="Pratinjau Bukti Pembayaran"
        maxWidth="lg"
      >
        <div className="flex items-center justify-center p-2">
          <img
            src={previewImg}
            alt="Bukti Pembayaran Penuh"
            className="max-h-[75vh] rounded-2xl object-contain"
          />
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Tolak Bukti Pembayaran"
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <p className="text-xs text-brand-text-body">
            Silakan tuliskan alasan penolakan agar pelanggan dapat mengunggah bukti pembayaran yang valid.
          </p>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full bg-brand-soft text-brand-text-body p-3 rounded-input text-xs focus:bg-white focus:shadow-focus-coral outline-none border-none"
            placeholder="Contoh: Nominal pembayaran kurang, atau gambar bukti buram..."
            required
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="soft" size="sm" onClick={() => setRejectModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" size="sm" isLoading={isProcessing}>
              Konfirmasi Tolak
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminVerification;
