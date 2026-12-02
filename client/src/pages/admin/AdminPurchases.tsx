import React, { useState, useEffect, useMemo } from 'react';
import { Plus, CheckCircle, Package, Trash2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { toast } from 'sonner';

export const AdminPurchases: React.FC = () => {
  const { token } = useAuth();
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const statusTabs = ['Semua', 'Dibuat', 'Dikonfirmasi Supplier', 'Dikirim', 'Diterima', 'Ditolak'];

  const filteredPurchases = useMemo(() => {
    if (statusFilter === 'Semua') return purchases;
    return purchases.filter((po) => po.status === statusFilter);
  }, [purchases, statusFilter]);

  // New PO Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [poQty, setPoQty] = useState('50');
  const [poCostPrice, setPoCostPrice] = useState('45000');
  const [poNote, setPoNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchPurchases = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/purchases', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setPurchases(data.purchases || []);
      }
    } catch {
      toast.error('Gagal memuat pesanan pembelian');
    } finally {
      setLoading(false);
    }
  };

  const fetchDropdownData = async () => {
    try {
      const [supRes, prodRes] = await Promise.all([
        fetch('/api/admin/suppliers', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/products', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const supData = await supRes.json();
      const prodData = await prodRes.json();
      if (supData.success && supData.suppliers) {
        setSuppliers(supData.suppliers);
        if (supData.suppliers.length > 0 && !selectedSupplierId) {
          setSelectedSupplierId(String(supData.suppliers[0].id));
        }
      }
      if (prodData.success && prodData.products) {
        setProducts(prodData.products);
        if (prodData.products.length > 0 && !selectedProductId) {
          setSelectedProductId(String(prodData.products[0].id));
        }
      }
    } catch {}
  };

  useEffect(() => {
    fetchPurchases();
    fetchDropdownData();
  }, [token]);

  const handleOpenCreateModal = async () => {
    await fetchDropdownData();
    setPoNote('');
    setModalOpen(true);
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId || !selectedProductId || !poQty || !poCostPrice) {
      toast.error('Lengkapi semua data pesanan pembelian');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/admin/purchases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          supplier_id: selectedSupplierId,
          items: [
            {
              product_id: parseInt(selectedProductId, 10),
              qty: parseInt(poQty, 10),
              cost_price: parseFloat(poCostPrice),
            },
          ],
          note: poNote,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setModalOpen(false);
        setPoNote('');
        fetchPurchases();
      } else {
        toast.error(data.message || 'Gagal membuat pesanan pembelian');
      }
    } catch {
      toast.error('Gagal membuat pesanan pembelian');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReceivePurchase = async (id: number) => {
    if (!confirm('Tandai barang telah diterima? Stok produk akan otomatis bertambah.')) return;
    try {
      const res = await fetch(`/api/admin/purchases/${id}/receive`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchPurchases();
        fetchDropdownData();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error('Gagal memproses penerimaan barang');
    }
  };

  const handleDeletePurchase = async (po: any) => {
    if (!confirm(`Hapus pesanan pembelian ${po.code}?`)) return;
    try {
      const res = await fetch(`/api/admin/purchases/${po.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchPurchases();
      } else {
        toast.error(data.message || 'Gagal menghapus PO');
      }
    } catch {
      toast.error('Gagal menghapus PO');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-brand-text">
            Pembelian Stok dari Supplier (PO)
          </h1>
          <p className="text-xs text-brand-text-body/70 mt-1">
            Buat pesanan pengadaan stok body care ke supplier dan pantau proses pengiriman hingga diterima.
          </p>
        </div>
        <Button onClick={handleOpenCreateModal} icon={<Plus className="w-4 h-4" />}>
          Buat PO Baru
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {statusTabs.map((tab) => {
          const count = tab === 'Semua' ? purchases.length : purchases.filter((p) => p.status === tab).length;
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
              {tab} ({count})
            </button>
          );
        })}
      </div>

      <Card className="p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-brand-soft rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : filteredPurchases.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <Package className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
            <p className="font-serif text-lg font-bold text-brand-text">
              {statusFilter === 'Semua'
                ? 'Belum Ada Pesanan Pembelian (PO)'
                : `Tidak Ada PO dengan Status "${statusFilter}"`}
            </p>
            <p className="text-xs text-brand-text-body/70">
              {statusFilter === 'Semua'
                ? 'Buat Purchase Order ke mitra supplier untuk menambah stok produk Anda.'
                : 'Pilih tab status lain untuk melihat daftar PO lainnya.'}
            </p>
            {statusFilter === 'Semua' && (
              <Button size="sm" onClick={handleOpenCreateModal} icon={<Plus className="w-4 h-4" />}>
                Buat PO Baru
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-brand-soft text-brand-text font-bold uppercase tracking-wider">
                    <th className="p-3.5 rounded-l-2xl">Kode PO</th>
                    <th className="p-3.5">Supplier &amp; Catatan</th>
                    <th className="p-3.5">Tanggal</th>
                    <th className="p-3.5">Ekspedisi / Resi</th>
                    <th className="p-3.5">Total Biaya</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 rounded-r-2xl text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="">
                  {filteredPurchases.map((po, i) => (
                    <tr key={po.id} className={i % 2 === 0 ? 'bg-white' : 'bg-brand-soft/40'}>
                      <td className="p-3.5 font-mono font-bold text-brand-text align-top">{po.code}</td>
                      <td className="p-3.5 align-top max-w-[280px]">
                        <span className="font-semibold text-brand-text-body block">{po.supplier_name}</span>
                        {po.note && (
                          <div
                            className={`mt-1.5 px-2.5 py-1.5 rounded-xl text-[11px] leading-relaxed flex items-start gap-1.5 ${
                              po.status === 'Ditolak'
                                ? 'bg-[#FCE8E6] text-[#9B1C1C] font-medium'
                                : 'bg-brand-soft text-brand-text-body/80'
                            }`}
                          >
                            {po.status === 'Ditolak' && (
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                            )}
                            <span className="break-words">{po.note}</span>
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-brand-text-body/70 align-top">
                        {new Date(po.created_at).toLocaleDateString('id-ID')}
                      </td>
                      <td className="p-3.5 align-top">
                        {po.courier ? (
                          <div>
                            <span className="font-semibold text-brand-text-body">{po.courier}</span>
                            <span className="block font-mono text-[10px] text-[#8C6D1F] font-semibold">{po.tracking_number}</span>
                          </div>
                        ) : (
                          <span className="text-brand-text-body/40">Belum Dikirim</span>
                        )}
                      </td>
                      <td className="p-3.5 font-serif font-bold text-brand-text align-top">
                        Rp {parseFloat(po.total).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3.5 align-top">
                        <StatusBadge status={po.status} />
                      </td>
                      <td className="p-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-2 justify-end">
                          {po.status === 'Dikirim' ? (
                            <Button
                              size="sm"
                              variant="gold"
                              onClick={() => handleReceivePurchase(po.id)}
                              icon={<CheckCircle className="w-3.5 h-3.5" />}
                            >
                              Tandai Diterima
                            </Button>
                          ) : (
                            <span
                              className={`text-xs italic ${
                                po.status === 'Ditolak' ? 'text-danger font-semibold not-italic' : 'text-brand-text-body/50'
                              }`}
                            >
                              {po.status === 'Diterima'
                                ? 'Selesai'
                                : po.status === 'Ditolak'
                                ? 'Ditolak Supplier'
                                : 'Menunggu Supplier'}
                            </span>
                          )}
                          {['Dibuat', 'Ditolak'].includes(po.status) && (
                            <button
                              type="button"
                              onClick={() => handleDeletePurchase(po)}
                              aria-label={`Hapus PO ${po.code}`}
                              className="p-2 rounded-xl bg-brand-soft text-danger hover:bg-[#FCE8E6] cursor-pointer"
                              title="Hapus PO"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-3">
              {filteredPurchases.map((po) => (
                <div key={po.id} className="p-4 bg-brand-soft rounded-2xl flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs text-brand-text">{po.code}</span>
                    <StatusBadge status={po.status} />
                  </div>
                  <p className="text-xs font-semibold text-brand-text-body">{po.supplier_name}</p>
                  {po.note && (
                    <div
                      className={`px-3 py-2 rounded-xl text-[11px] leading-relaxed flex items-start gap-1.5 ${
                        po.status === 'Ditolak'
                          ? 'bg-[#FCE8E6] text-[#9B1C1C] font-medium'
                          : 'bg-white text-brand-text-body/80'
                      }`}
                    >
                      {po.status === 'Ditolak' && (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{po.note}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <span className="font-serif font-bold text-sm text-brand-text">
                      Rp {parseFloat(po.total).toLocaleString('id-ID')}
                    </span>
                    <div className="flex items-center gap-2">
                      {po.status === 'Dikirim' && (
                        <Button size="sm" variant="gold" onClick={() => handleReceivePurchase(po.id)}>
                          Tandai Diterima
                        </Button>
                      )}
                      {['Dibuat', 'Ditolak'].includes(po.status) && (
                        <button
                          type="button"
                          onClick={() => handleDeletePurchase(po)}
                          className="px-3 py-1.5 rounded-xl bg-white text-danger text-xs font-semibold cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* CREATE PO MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Pesanan Pembelian Stok (PO)"
      >
        {products.length === 0 || suppliers.length === 0 ? (
          <div className="p-6 bg-brand-soft rounded-2xl text-center text-xs text-brand-text-body space-y-2">
            <p className="font-bold text-brand-text">
              {products.length === 0
                ? 'Belum ada produk yang tersedia untuk dipesan.'
                : 'Belum ada mitra supplier terdaftar.'}
            </p>
            <p>
              Silakan tambahkan data produk dan mitra supplier terlebih dahulu sebelum membuat PO.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCreatePO} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Pilih Mitra Supplier
              </label>
              <select
                value={selectedSupplierId}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
                className="w-full min-h-[48px] bg-brand-soft text-brand-text-body rounded-input px-4 text-xs font-semibold focus:shadow-focus-coral outline-none border-none"
                required
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company_name} ({s.contact_person})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Pilih Produk yang Dipesan
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full min-h-[48px] bg-brand-soft text-brand-text-body rounded-input px-4 text-xs font-semibold focus:shadow-focus-coral outline-none border-none"
                required
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (Stok saat ini: {p.stock} pcs)</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                type="number"
                label="Jumlah Pesanan (Qty)"
                value={poQty}
                onChange={(e) => setPoQty(e.target.value)}
                required
              />
              <Input
                type="number"
                label="Harga Beli Satuan (Rp)"
                value={poCostPrice}
                onChange={(e) => setPoCostPrice(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Catatan PO untuk Supplier
              </label>
              <textarea
                rows={3}
                value={poNote}
                onChange={(e) => setPoNote(e.target.value)}
                placeholder="Contoh: Pengiriman mohon diprioritaskan minggu ini..."
                className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-xs focus:bg-white focus:shadow-focus-coral outline-none border-none"
              />
            </div>

            <Button type="submit" size="md" isLoading={isSubmitting} className="w-full">
              Kirim Pesanan Pembelian
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default AdminPurchases;
