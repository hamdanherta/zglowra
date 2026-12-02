import React, { useState, useEffect } from 'react';
import {
  MessageSquareHeart,
  Search,
  CheckCircle,
  Clock,
  Send,
  Check,
  X,
  Trash2,
  Package,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

const STATUS_TABS = [
  { key: 'pending', label: 'Menunggu Jawaban' },
  { key: 'answered', label: 'Sudah Dijawab' },
  { key: 'all', label: 'Semua Konsultasi' },
];

export const AdminConsultations: React.FC = () => {
  const { token } = useAuth();
  const [consultations, setConsultations] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Reply Modal State
  const [replyModalOpen, setReplyModalOpen] = useState(false);
  const [selectedConsult, setSelectedConsult] = useState<any>(null);
  const [replyText, setReplyText] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Photo Preview Modal
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const fetchConsultations = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/admin/consultations?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setConsultations(data.consultations || []);
      }
    } catch {
      toast.error('Gagal memuat data konsultasi kulit');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConsultations();
  }, [token, statusFilter]);

  useEffect(() => {
    fetch('/api/admin/products?is_active=1', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setProducts(d.products || []);
      })
      .catch(() => {});
  }, [token]);

  const handleOpenReply = (c: any) => {
    setSelectedConsult(c);
    setReplyText(c.admin_reply || '');
    setSelectedProductIds(
      Array.isArray(c.recommended_product_ids)
        ? c.recommended_product_ids.map((id: any) => Number(id))
        : []
    );
    setProductSearch('');
    setReplyModalOpen(true);
  };

  const toggleProductRecommendation = (productId: number) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) {
      toast.error('Jawaban dan saran perawatan wajib diisi.');
      return;
    }

    try {
      setIsSending(true);
      const res = await fetch(`/api/admin/consultations/${selectedConsult.id}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          admin_reply: replyText.trim(),
          recommended_product_ids: selectedProductIds,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Jawaban dan rekomendasi produk berhasil dikirim!');
        setReplyModalOpen(false);
        fetchConsultations();
      } else {
        toast.error(data.message || 'Gagal mengirim jawaban.');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan saat mengirim jawaban.');
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Hapus data konsultasi ini?')) return;
    try {
      const res = await fetch(`/api/admin/consultations/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchConsultations();
      }
    } catch {
      toast.error('Gagal menghapus konsultasi');
    }
  };

  const filteredProducts = products.filter((p) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      String(p.name).toLowerCase().includes(q) ||
      String(p.category_name || '').toLowerCase().includes(q) ||
      String(p.sku || '').toLowerCase().includes(q)
    );
  });

  const pendingTotal = consultations.filter((c) => c.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-bold text-brand-text">
            Konsultasi Kulit Pelanggan
          </h1>
          <p className="text-xs text-brand-text-body/70 mt-1">
            Baca keluhan kondisi kulit pelanggan, berikan saran perawatan, dan pilih produk ZGlowra yang direkomendasikan.
          </p>
        </div>
        {pendingTotal > 0 && (
          <span className="px-4 py-2 rounded-full bg-[#FEF7E0] text-[#B06000] text-xs font-bold w-fit">
            {pendingTotal} Konsultasi Menunggu Jawaban
          </span>
        )}
      </div>

      {/* Filter Bar */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:w-72">
          <input
            type="text"
            placeholder="Cari pelanggan atau jenis kulit..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchConsultations()}
            className="w-full bg-brand-soft text-brand-text-body text-xs rounded-full py-2.5 pl-10 pr-4 focus:bg-white focus:shadow-focus-coral outline-none border-none"
          />
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-text-body/50" />
        </div>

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
      </Card>

      {/* Consultations List */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <Card key={i} className="p-6 space-y-3 animate-pulse">
              <div className="h-5 bg-brand-soft rounded-xl w-1/2" />
              <div className="h-20 bg-brand-soft rounded-2xl w-full" />
              <div className="h-10 bg-brand-soft rounded-full w-1/3" />
            </Card>
          ))}
        </div>
      ) : consultations.length === 0 ? (
        <Card className="p-12 text-center space-y-2">
          <MessageSquareHeart className="w-12 h-12 text-brand-text/40 mx-auto" aria-hidden="true" />
          <h3 className="font-serif text-xl font-bold text-brand-text">
            Belum Ada Konsultasi Kulit
          </h3>
          <p className="text-xs text-brand-text-body/70">
            Konsultasi kulit yang dikirim pelanggan dari halaman Konsultasi Kulit akan muncul di sini secara otomatis.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {consultations.map((c) => {
            const isAnswered = c.status === 'answered';
            return (
              <Card key={c.id} className="p-6 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  {/* Top Info */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-brand-text">
                        {c.customer_name}
                      </h3>
                      <p className="text-[11px] text-brand-text-body/65">
                        {c.customer_email}
                        {c.customer_phone ? ` • ${c.customer_phone}` : ''}
                      </p>
                      <span className="text-[10px] text-brand-text-body/50 block mt-0.5">
                        Dikirim: {new Date(c.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>

                    {isAnswered ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E6F4EA] text-[#137333] text-[11px] font-bold shrink-0">
                        <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Sudah Dijawab
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FEF7E0] text-[#B06000] text-[11px] font-bold shrink-0">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        Menunggu Jawaban
                      </span>
                    )}
                  </div>

                  {/* Skin Type & Concerns */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-3 py-1 rounded-full bg-brand-coral-soft text-brand-text text-[11px] font-bold">
                      Jenis Kulit: {c.skin_type}
                    </span>
                    {Array.isArray(c.skin_concerns) &&
                      c.skin_concerns.map((tag: string) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-full bg-brand-soft text-brand-text-body text-[11px] font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>

                  {/* Condition Narrative */}
                  <div className="p-4 bg-brand-soft rounded-2xl text-xs text-brand-text-body space-y-2">
                    <p className="font-bold text-brand-text">Kondisi Kulit:</p>
                    <p className="leading-relaxed whitespace-pre-line">{c.skin_condition}</p>
                    {(c.goal || c.allergies || c.current_routine) && (
                      <div className="pt-1 space-y-0.5 text-[11px] text-brand-text-body/80">
                        {c.goal && (
                          <p>
                            <strong>Target:</strong> {c.goal}
                          </p>
                        )}
                        {c.allergies && (
                          <p>
                            <strong>Alergi:</strong> {c.allergies}
                          </p>
                        )}
                        {c.current_routine && (
                          <p>
                            <strong>Rutinitas Saat Ini:</strong> {c.current_routine}
                          </p>
                        )}
                      </div>
                    )}
                    {c.photo_path && (
                      <button
                        type="button"
                        onClick={() => setPhotoPreview(c.photo_path)}
                        className="mt-2 block cursor-pointer"
                      >
                        <img
                          src={c.photo_path}
                          alt={`Foto kondisi kulit ${c.customer_name}`}
                          className="h-24 rounded-xl object-cover bg-white shadow-sm hover:opacity-90 transition-opacity"
                        />
                      </button>
                    )}
                  </div>

                  {/* Existing Admin Answer Summary */}
                  {isAnswered && c.admin_reply && (
                    <div className="p-4 bg-[#E6F4EA]/50 rounded-2xl text-xs text-brand-text-body space-y-2">
                      <p className="font-bold text-[#137333]">Jawaban Admin:</p>
                      <p className="leading-relaxed whitespace-pre-line">{c.admin_reply}</p>
                      {Array.isArray(c.recommended_products) && c.recommended_products.length > 0 && (
                        <div className="pt-1">
                          <p className="text-[11px] font-bold text-brand-text mb-1.5">
                            Produk Direkomendasikan ({c.recommended_products.length}):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {c.recommended_products.map((prod: any) => (
                              <span
                                key={prod.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white text-brand-text text-[11px] font-semibold shadow-sm"
                              >
                                <Package className="w-3 h-3 text-brand-gold" aria-hidden="true" />
                                {prod.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2">
                  <Button
                    size="sm"
                    variant={isAnswered ? 'secondary' : 'primary'}
                    onClick={() => handleOpenReply(c)}
                    className="flex-1"
                    icon={<Send className="w-3.5 h-3.5" />}
                  >
                    {isAnswered ? 'Edit Jawaban & Rekomendasi' : 'Jawab & Rekomendasikan Produk'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    aria-label="Hapus konsultasi"
                    className="w-10 h-10 rounded-full bg-brand-soft hover:bg-[#FCE8E6] text-danger flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* REPLY & PRODUCT RECOMMENDATION MODAL */}
      <Modal
        isOpen={replyModalOpen}
        onClose={() => !isSending && setReplyModalOpen(false)}
        title={`Jawab Konsultasi: ${selectedConsult?.customer_name || ''}`}
        maxWidth="xl"
      >
        {selectedConsult && (
          <form onSubmit={handleSendReply} className="space-y-5">
            {/* Customer Summary Box */}
            <div className="p-4 bg-brand-soft rounded-2xl text-xs text-brand-text-body space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-brand-coral-soft text-brand-text font-bold">
                  Kulit {selectedConsult.skin_type}
                </span>
                {selectedConsult.goal && (
                  <span className="text-brand-text-body/80">
                    Target: <strong>{selectedConsult.goal}</strong>
                  </span>
                )}
              </div>
              <p className="leading-relaxed">{selectedConsult.skin_condition}</p>
              {selectedConsult.allergies && (
                <p className="text-[11px] text-danger font-semibold">
                  Catatan Alergi: {selectedConsult.allergies}
                </p>
              )}
            </div>

            {/* Admin Reply Textarea */}
            <div>
              <label
                htmlFor="admin-reply-input"
                className="block text-xs font-bold uppercase tracking-wider text-brand-text mb-2"
              >
                Jawaban &amp; Saran Perawatan untuk Pelanggan *
              </label>
              <textarea
                id="admin-reply-input"
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Tuliskan analisis singkat dan urutan pemakaian body care yang disarankan untuk kondisi kulit pelanggan..."
                className="w-full bg-brand-soft text-brand-text-body rounded-input p-3.5 text-xs sm:text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none leading-relaxed"
                required
              />
            </div>

            {/* Product Recommendations Multi-Select */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-text">
                  Pilih Produk ZGlowra yang Direkomendasikan ({selectedProductIds.length} Dipilih)
                </label>
                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    placeholder="Filter produk..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full bg-brand-soft text-brand-text-body text-xs rounded-full py-2 pl-8 pr-3 focus:bg-white focus:shadow-focus-coral outline-none border-none"
                  />
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-brand-text-body/50" />
                </div>
              </div>

              {/* Selected Chips */}
              {selectedProductIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedProductIds.map((pid) => {
                    const p = products.find((item) => item.id === pid);
                    if (!p) return null;
                    return (
                      <span
                        key={pid}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-coral-soft text-brand-text text-[11px] font-bold"
                      >
                        {p.name}
                        <button
                          type="button"
                          onClick={() => toggleProductRecommendation(pid)}
                          aria-label={`Hapus rekomendasi ${p.name}`}
                          className="hover:opacity-70 cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Scrollable Product Picker */}
              {filteredProducts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {filteredProducts.map((p) => {
                    const isChecked = selectedProductIds.includes(p.id);
                    const finalPrice =
                      p.discount_price && Number(p.discount_price) > 0
                        ? Number(p.discount_price)
                        : Number(p.price);
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => toggleProductRecommendation(p.id)}
                        className={`p-3 rounded-2xl text-left flex items-center gap-3 transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-brand-coral-soft shadow-[0_0_0_2px_rgba(221,105,91,0.5)]'
                            : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                        }`}
                      >
                        <img
                          src={p.path_thumb || '/logo.png'}
                          alt={p.name}
                          className="w-11 h-11 rounded-xl object-cover bg-white shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-brand-text line-clamp-1">{p.name}</p>
                          <p className="text-[10px] text-brand-text-body/70">
                            {p.category_name} • Rp {finalPrice.toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            isChecked ? 'bg-brand-text text-white' : 'bg-white text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 bg-brand-soft rounded-2xl text-xs text-brand-text-body/70 text-center">
                  Tidak ada produk aktif ditemukan. Anda tetap dapat mengirim jawaban saran perawatan.
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="soft"
                size="sm"
                onClick={() => setReplyModalOpen(false)}
                disabled={isSending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="md"
                isLoading={isSending}
                icon={<Send className="w-4 h-4" />}
              >
                Kirim Jawaban &amp; Notifikasi ke Pelanggan
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* PHOTO PREVIEW MODAL */}
      <Modal
        isOpen={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title="Foto Kondisi Kulit Pelanggan"
        maxWidth="lg"
      >
        {photoPreview && (
          <div className="flex justify-center">
            <img
              src={photoPreview}
              alt="Foto kondisi kulit pelanggan"
              className="max-h-[75vh] rounded-2xl object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminConsultations;
