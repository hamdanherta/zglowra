import React, { useState, useEffect, useMemo } from 'react';
import { Truck, CheckCircle, XCircle, AlertCircle, FileText, Package } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { toast } from 'sonner';

const STATUS_TABS = [
  'Semua',
  'Dibuat',
  'Dikonfirmasi Supplier',
  'Dikirim',
  'Diterima',
  'Ditolak',
] as const;

const REJECT_PRESETS = [
  'Stok bahan baku di pabrik sedang habis',
  'Kapasitas produksi minggu ini sudah penuh',
  'Harga beli tidak sesuai kesepakatan terbaru',
  'Kuantitas pesanan melebihi batas pasokan saat ini',
];

export const SupplierPurchases: React.FC = () => {
  const { token } = useAuth();
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  // Detail Modal
  const [selectedPO, setSelectedPO] = useState<any>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState<number | null>(null);

  // Reject Modal
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectTargetPO, setRejectTargetPO] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Ship Modal
  const [shipModalOpen, setShipModalOpen] = useState(false);
  const [courier, setCourier] = useState('JNE Trucking');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [isShipping, setIsShipping] = useState(false);

  const fetchPurchases = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/supplier/purchases', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setPurchases(data.purchases || []);
      } else {
        toast.error(data.message || 'Gagal memuat pesanan pembelian');
      }
    } catch {
      toast.error('Gagal memuat pesanan pembelian');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPurchases();
  }, [token]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: purchases.length };
    for (const st of STATUS_TABS) {
      if (st !== 'Semua') {
        counts[st] = purchases.filter((p) => p.status === st).length;
      }
    }
    return counts;
  }, [purchases]);

  const filteredPurchases = useMemo(() => {
    if (statusFilter === 'Semua') return purchases;
    return purchases.filter((p) => p.status === statusFilter);
  }, [purchases, statusFilter]);

  const handleOpenDetail = async (id: number) => {
    try {
      const res = await fetch(`/api/supplier/purchases/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.purchase) {
        setSelectedPO(data.purchase);
        setDetailModalOpen(true);
      } else {
        toast.error(data.message || 'Gagal memuat detail PO');
      }
    } catch {
      toast.error('Gagal memuat detail PO');
    }
  };

  const handleConfirmPO = async (id: number) => {
    try {
      setIsConfirming(id);
      const res = await fetch(`/api/supplier/purchases/${id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          note: 'Pesanan pasokan telah disetujui pabrik dan sedang disiapkan.',
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setDetailModalOpen(false);
        fetchPurchases();
      } else {
        toast.error(data.message || 'Gagal mengonfirmasi pesanan');
      }
    } catch {
      toast.error('Gagal mengonfirmasi pesanan');
    } finally {
      setIsConfirming(null);
    }
  };

  const handleOpenRejectModal = (po: any) => {
    setRejectTargetPO(po);
    setRejectReason('');
    setRejectError('');
    setRejectModalOpen(true);
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Alasan penolakan pesanan wajib diisi agar Admin mengetahui kendalanya.');
      return;
    }

    try {
      setIsRejecting(true);
      setRejectError('');
      const res = await fetch(`/api/supplier/purchases/${rejectTargetPO.id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ note: trimmed }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setRejectModalOpen(false);
        setDetailModalOpen(false);
        setRejectTargetPO(null);
        setRejectReason('');
        fetchPurchases();
      } else {
        setRejectError(data.message || 'Gagal menolak pesanan');
        toast.error(data.message || 'Gagal menolak pesanan');
      }
    } catch {
      setRejectError('Terjadi kesalahan jaringan saat menolak pesanan.');
      toast.error('Gagal menolak pesanan');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleOpenShip = (po: any) => {
    setSelectedPO(po);
    setCourier('JNE Trucking');
    setTrackingNumber(`TRK-${Date.now().toString().slice(-6)}`);
    setShipModalOpen(true);
  };

  const handleShipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courier.trim() || !trackingNumber.trim()) {
      toast.error('Kurir dan nomor resi wajib diisi');
      return;
    }

    try {
      setIsShipping(true);
      const res = await fetch(`/api/supplier/purchases/${selectedPO.id}/ship`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          courier: courier.trim(),
          trackingNumber: trackingNumber.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setShipModalOpen(false);
        fetchPurchases();
      } else {
        toast.error(data.message || 'Gagal mencatat pengiriman');
      }
    } catch {
      toast.error('Gagal mencatat pengiriman');
    } finally {
      setIsShipping(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-brand-text tracking-tight">
          Pesanan Pembelian dari Toko (PO)
        </h1>
        <p className="text-xs text-brand-text-body/70 mt-1">
          Terima atau tolak pesanan pasokan dari ZGlowra, sertakan alasan bila menolak, dan catat pengiriman ke gudang toko.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-brand-text text-white shadow-sm'
                  : 'bg-white text-brand-text-body hover:bg-brand-soft'
              }`}
            >
              {tab} ({statusCounts[tab] || 0})
            </button>
          );
        })}
      </div>

      <Card className="p-6">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-brand-soft rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : filteredPurchases.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Package className="w-10 h-10 text-brand-text/30 mx-auto" aria-hidden="true" />
            <p className="font-serif text-lg font-bold text-brand-text">
              {statusFilter === 'Semua'
                ? 'Belum Ada Pesanan Pembelian'
                : `Tidak Ada PO dengan Status "${statusFilter}"`}
            </p>
            <p className="text-xs text-brand-text-body/60">
              {statusFilter === 'Semua'
                ? 'Belum ada pesanan pembelian yang ditujukan ke perusahaan Anda.'
                : 'Pilih tab status lain untuk melihat daftar pesanan pembelian lainnya.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPurchases.map((po) => (
              <div
                key={po.id}
                className="p-5 bg-brand-soft rounded-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 transition-all"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-sm text-brand-text">{po.code}</span>
                    <StatusBadge status={po.status} />
                  </div>
                  <p className="text-xs text-brand-text-body">
                    Dipesan oleh Admin: <strong>{po.admin_name}</strong> &bull; {new Date(po.created_at).toLocaleDateString('id-ID')}
                  </p>
                  {po.tracking_number && (
                    <p className="text-xs font-mono text-[#8C6D1F] font-semibold">
                      Resi: {po.courier} - {po.tracking_number}
                    </p>
                  )}
                  {po.note && (
                    <div
                      className={`mt-2 px-3.5 py-2.5 rounded-xl text-xs flex items-start gap-2 ${
                        po.status === 'Ditolak'
                          ? 'bg-[#FCE8E6] text-[#9B1C1C]'
                          : 'bg-white/80 text-brand-text-body'
                      }`}
                    >
                      {po.status === 'Ditolak' ? (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <FileText className="w-4 h-4 shrink-0 mt-0.5 text-brand-text/60" aria-hidden="true" />
                      )}
                      <span className="leading-relaxed break-words">{po.note}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-end lg:self-center shrink-0">
                  <span className="font-serif font-bold text-base text-brand-text mr-1">
                    Rp {parseFloat(po.total).toLocaleString('id-ID')}
                  </span>

                  <Button size="sm" variant="secondary" onClick={() => handleOpenDetail(po.id)}>
                    Detail PO
                  </Button>

                  {po.status === 'Dibuat' && (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={isConfirming === po.id}
                        onClick={() => handleConfirmPO(po.id)}
                        icon={<CheckCircle className="w-3.5 h-3.5" />}
                      >
                        Terima PO
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleOpenRejectModal(po)}
                        icon={<XCircle className="w-3.5 h-3.5" />}
                      >
                        Tolak PO
                      </Button>
                    </>
                  )}

                  {po.status === 'Dikonfirmasi Supplier' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleOpenShip(po)}
                      icon={<Truck className="w-3.5 h-3.5" />}
                    >
                      Input Pengiriman
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Detail Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={`Detail PO: ${selectedPO?.code || ''}`}
        maxWidth="lg"
      >
        {selectedPO && (
          <div className="space-y-6">
            <div className="flex items-center justify-between text-xs bg-brand-soft p-4 rounded-xl">
              <span className="font-semibold text-brand-text-body">Status PO:</span>
              <StatusBadge status={selectedPO.status} />
            </div>

            {selectedPO.note && (
              <div
                className={`p-4 rounded-xl text-xs space-y-1 ${
                  selectedPO.status === 'Ditolak'
                    ? 'bg-[#FCE8E6] text-[#9B1C1C]'
                    : 'bg-brand-soft text-brand-text-body'
                }`}
              >
                <p className="font-bold uppercase tracking-wider text-[11px]">
                  {selectedPO.status === 'Ditolak' ? 'Catatan & Alasan Penolakan' : 'Catatan Pesanan'}
                </p>
                <p className="leading-relaxed">{selectedPO.note}</p>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-text mb-3">
                Daftar Produk yang Diminta
              </h4>
              <div className="space-y-3">
                {selectedPO.items?.map((item: any) => (
                  <div key={item.id} className="p-3 bg-brand-soft rounded-xl flex items-center justify-between text-xs gap-4">
                    <div>
                      <p className="font-bold text-brand-text">{item.product_name}</p>
                      <p className="text-[11px] text-brand-text-body/60">SKU: {item.product_sku}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-brand-text-body">
                        {item.qty} pcs @ Rp {parseFloat(item.cost_price).toLocaleString('id-ID')}
                      </p>
                      <p className="font-serif font-bold text-brand-text">
                        Rp {parseFloat(item.subtotal).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-baseline pt-2 text-sm font-bold text-brand-text-body">
              <span>Total Nilai Pesanan:</span>
              <span className="font-serif text-xl font-bold text-brand-text">
                Rp {parseFloat(selectedPO.total).toLocaleString('id-ID')}
              </span>
            </div>

            {/* Actions if still Dibuat */}
            {selectedPO.status === 'Dibuat' && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Button
                  size="md"
                  variant="primary"
                  className="flex-1"
                  isLoading={isConfirming === selectedPO.id}
                  onClick={() => handleConfirmPO(selectedPO.id)}
                  icon={<CheckCircle className="w-4 h-4" />}
                >
                  Konfirmasi &amp; Siapkan Barang
                </Button>
                <Button
                  size="md"
                  variant="danger"
                  className="flex-1"
                  onClick={() => handleOpenRejectModal(selectedPO)}
                  icon={<XCircle className="w-4 h-4" />}
                >
                  Tolak Pesanan Ini
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reject PO Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => {
          if (!isRejecting) setRejectModalOpen(false);
        }}
        title={`Tolak Pesanan: ${rejectTargetPO?.code || ''}`}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div className="p-3.5 bg-[#FCE8E6]/70 rounded-xl text-xs text-[#9B1C1C] leading-relaxed">
            Penolakan PO akan langsung diteruskan ke Admin ZGlowra beserta alasan yang Anda tuliskan.
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
              Pilih Alasan Cepat
            </p>
            <div className="flex flex-wrap gap-2">
              {REJECT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setRejectReason(preset);
                    setRejectError('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                    rejectReason === preset
                      ? 'bg-brand-text text-white'
                      : 'bg-brand-soft text-brand-text-body hover:bg-brand-coral-soft'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="reject-po-reason"
              className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2"
            >
              Alasan Penolakan PO
            </label>
            <textarea
              id="reject-po-reason"
              rows={4}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (rejectError) setRejectError('');
              }}
              placeholder="Tuliskan alasan penolakan secara jelas, misalnya kendala bahan baku atau estimasi restock..."
              className="w-full bg-brand-soft text-brand-text-body rounded-input p-3.5 text-xs focus:bg-white focus:shadow-focus-coral outline-none border-none"
            />
            {rejectError && (
              <p className="text-xs text-danger font-semibold mt-1.5 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {rejectError}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="flex-1"
              onClick={() => setRejectModalOpen(false)}
              disabled={isRejecting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="md"
              className="flex-1"
              isLoading={isRejecting}
              icon={<XCircle className="w-4 h-4" />}
            >
              Konfirmasi Tolak PO
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ship Modal */}
      <Modal
        isOpen={shipModalOpen}
        onClose={() => setShipModalOpen(false)}
        title="Input Pengiriman Barang ke Toko"
      >
        <form onSubmit={handleShipSubmit} className="space-y-4">
          <Input
            label="Nama Jasa Pengiriman / Ekspedisi"
            placeholder="Contoh: JNE Trucking / Mobil Box Pabrik"
            value={courier}
            onChange={(e) => setCourier(e.target.value)}
            required
          />
          <Input
            label="Nomor Resi / Surat Jalan"
            placeholder="Contoh: SJ-2026-0012"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            required
          />
          <Button type="submit" size="md" isLoading={isShipping} className="w-full">
            Kirimkan Barang Sekarang
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default SupplierPurchases;
