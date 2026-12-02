import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Send,
  CheckCircle,
  Clock,
  ShoppingBag,
  Upload,
  X,
  MessageSquareHeart,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { toast } from 'sonner';

const SKIN_TYPES = [
  { value: 'Normal', desc: 'Seimbang, tidak terlalu kering atau berminyak' },
  { value: 'Kering', desc: 'Terasa tertarik, bersisik, butuh hidrasi ekstra' },
  { value: 'Berminyak', desc: 'Cepat berkilap, rentan pori tersumbat' },
  { value: 'Kombinasi', desc: 'Sebagian area kering, sebagian berminyak' },
  { value: 'Sensitif', desc: 'Mudah kemerahan, perih, atau iritasi' },
];

const SKIN_CONCERN_OPTIONS = [
  'Kulit Kusam',
  'Warna Kulit Belang',
  'Kering & Bersisik',
  'Bekas Luka / Noda Gelap',
  'Tekstur Kasar',
  'Sensitif / Mudah Merah',
  'Kurang Elastis',
];

export const ConsultationPage: React.FC = () => {
  const { user, token } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  // Form state
  const [skinType, setSkinType] = useState('Normal');
  const [selectedConcerns, setSelectedConcerns] = useState<string[]>([]);
  const [goal, setGoal] = useState('');
  const [skinCondition, setSkinCondition] = useState('');
  const [allergies, setAllergies] = useState('');
  const [currentRoutine, setCurrentRoutine] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // History state
  const [consultations, setConsultations] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingProdId, setAddingProdId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchConsultations = async () => {
    if (!token) {
      setLoadingHistory(false);
      return;
    }
    try {
      setLoadingHistory(true);
      setErrorMsg(null);
      const res = await fetch('/api/customer/consultations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setConsultations(data.consultations || []);
      } else {
        setErrorMsg(data.message || 'Gagal memuat riwayat konsultasi.');
      }
    } catch {
      setErrorMsg('Gagal terhubung ke server. Coba muat ulang halaman.');
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchConsultations();
  }, [token]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const toggleConcern = (concern: string) => {
    setSelectedConcerns((prev) =>
      prev.includes(concern) ? prev.filter((c) => c !== concern) : [...prev, concern]
    );
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 10 MB.');
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleRemovePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      navigate('/masuk?redirect=/konsultasi');
      return;
    }
    if (!skinCondition.trim()) {
      toast.error('Mohon ceritakan kondisi kulit Anda terlebih dahulu.');
      return;
    }

    try {
      setIsSubmitting(true);
      const fd = new FormData();
      fd.append('skin_type', skinType);
      fd.append('skin_concerns', JSON.stringify(selectedConcerns));
      fd.append('skin_condition', skinCondition.trim());
      if (goal.trim()) fd.append('goal', goal.trim());
      if (allergies.trim()) fd.append('allergies', allergies.trim());
      if (currentRoutine.trim()) fd.append('current_routine', currentRoutine.trim());
      if (photoFile) fd.append('photo', photoFile);

      const res = await fetch('/api/customer/consultations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Konsultasi kulit berhasil dikirim!');
        setSkinCondition('');
        setGoal('');
        setAllergies('');
        setCurrentRoutine('');
        setSelectedConcerns([]);
        handleRemovePhoto();
        fetchConsultations();
      } else {
        toast.error(data.message || 'Gagal mengirim konsultasi.');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan saat mengirim konsultasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddRecommendedProduct = async (product: any) => {
    try {
      setAddingProdId(product.id);
      await addToCart(product, 1);
    } finally {
      setAddingProdId(null);
    }
  };

  const handleAddAllRecommended = async (products: any[]) => {
    const available = products.filter((p) => p.stock > 0 && p.is_active);
    if (available.length === 0) {
      toast.error('Produk rekomendasi sedang habis stok.');
      return;
    }
    let addedCount = 0;
    for (const p of available) {
      const ok = await addToCart(p, 1);
      if (ok) addedCount++;
    }
    if (addedCount > 0 && available.length > 1) {
      toast.success(`${addedCount} produk rekomendasi berhasil ditambahkan ke keranjang!`);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      {/* Header */}
      <div className="mb-10 max-w-2xl">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-gold">
          Layanan Konsultasi Body Care ZGlowra
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-text tracking-tight mt-1">
          Konsultasi Kondisi Kulit
        </h1>
        <p className="text-sm text-brand-text-body/80 mt-2 leading-relaxed">
          Ceritakan jenis dan keluhan kulit tubuh Anda. Tim Admin ZGlowra akan menganalisis langsung dan memberikan saran perawatan serta rekomendasi produk yang paling sesuai.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: FORM KONSULTASI */}
        <div className="lg:col-span-5">
          <Card className="p-6 sm:p-7">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-brand-coral-soft text-brand-text flex items-center justify-center shrink-0">
                <MessageSquareHeart className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-bold text-brand-text">
                  Formulir Konsultasi Baru
                </h2>
                <p className="text-[11px] text-brand-text-body/70">
                  Gratis untuk seluruh pelanggan terdaftar ZGlowra
                </p>
              </div>
            </div>

            {!user ? (
              <div className="p-6 bg-brand-soft rounded-2xl text-center space-y-4">
                <p className="text-sm font-semibold text-brand-text">
                  Masuk ke Akun Anda untuk Berkonsultasi
                </p>
                <p className="text-xs text-brand-text-body/75 leading-relaxed">
                  Setelah masuk, Anda dapat mengirim keluhan kulit dan menerima notifikasi otomatis ketika Admin membalas beserta rekomendasi produk.
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                  <Button size="sm" onClick={() => navigate('/masuk?redirect=/konsultasi')}>
                    Masuk Akun
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate('/daftar?redirect=/konsultasi')}
                  >
                    Daftar Baru
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* 1. Jenis Kulit */}
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2.5">
                    1. Pilih Jenis Kulit Tubuh Anda *
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SKIN_TYPES.map((st) => {
                      const active = skinType === st.value;
                      return (
                        <button
                          type="button"
                          key={st.value}
                          onClick={() => setSkinType(st.value)}
                          className={`text-left p-3 rounded-2xl transition-all cursor-pointer ${
                            active
                              ? 'bg-brand-coral-soft shadow-[0_0_0_2.5px_rgba(221,105,91,0.45)]'
                              : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                          }`}
                        >
                          <p className="text-xs font-bold text-brand-text">{st.value}</p>
                          <p className="text-[10px] text-brand-text-body/70 mt-0.5 leading-snug">
                            {st.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Keluhan Utama */}
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2">
                    2. Keluhan Kulit yang Dialami (Bisa Pilih Lebih dari Satu)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_CONCERN_OPTIONS.map((c) => {
                      const isPicked = selectedConcerns.includes(c);
                      return (
                        <button
                          type="button"
                          key={c}
                          onClick={() => toggleConcern(c)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                            isPicked
                              ? 'bg-brand-text text-white shadow-button'
                              : 'bg-brand-soft text-brand-text-body hover:bg-brand-coral-soft'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Ceritakan Kondisi Kulit */}
                <div>
                  <label
                    htmlFor="skin-condition-input"
                    className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2"
                  >
                    3. Ceritakan Kondisi Kulit Anda *
                  </label>
                  <textarea
                    id="skin-condition-input"
                    rows={4}
                    placeholder="Contoh: Kulit lengan dan kaki saya sering terpapar matahari sehingga tampak belang dan agak kering setelah mandi..."
                    value={skinCondition}
                    onChange={(e) => setSkinCondition(e.target.value)}
                    className="w-full bg-brand-soft text-brand-text-body rounded-input p-3.5 text-xs sm:text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none leading-relaxed"
                    required
                  />
                </div>

                {/* 4. Target Hasil */}
                <Input
                  label="4. Target / Hasil yang Diinginkan (Opsional)"
                  placeholder="Contoh: Kulit lebih cerah merata dan lembap seharian"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                />

                {/* 5. Alergi & Rutinitas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    label="Riwayat Alergi (Opsional)"
                    placeholder="Contoh: Sensitif parfum kuat"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                  />
                  <Input
                    label="Produk Dipakai Saat Ini (Opsional)"
                    placeholder="Contoh: Sabun cair biasa"
                    value={currentRoutine}
                    onChange={(e) => setCurrentRoutine(e.target.value)}
                  />
                </div>

                {/* 6. Foto Kondisi Kulit (Opsional) */}
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2">
                    Foto Kondisi Kulit (Opsional)
                  </span>
                  {photoPreview ? (
                    <div className="p-3 bg-brand-soft rounded-2xl flex items-center gap-3">
                      <img
                        src={photoPreview}
                        alt="Pratinjau foto kondisi kulit"
                        width={56}
                        height={56}
                        className="w-14 h-14 rounded-xl object-cover bg-white shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-brand-text truncate">{photoFile?.name}</p>
                        <p className="text-[10px] text-brand-text-body/60">Siap dilampirkan ke Admin</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        aria-label="Hapus foto konsultasi"
                        className="w-8 h-8 rounded-xl bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full p-3.5 rounded-2xl bg-brand-soft hover:bg-brand-coral-soft/50 text-brand-text text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        Lampirkan Foto Area Kulit (Maks. 10 MB)
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                    </>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={isSubmitting}
                  className="w-full"
                  icon={<Send className="w-4 h-4" />}
                >
                  Kirim Konsultasi Kulit
                </Button>
              </form>
            )}
          </Card>
        </div>

        {/* RIGHT COLUMN: RIWAYAT & JAWABAN ADMIN */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-bold text-brand-text">
              Riwayat &amp; Jawaban Konsultasi Saya
            </h2>
            {user && consultations.length > 0 && (
              <span className="text-xs font-bold text-brand-text-body/70">
                {consultations.length} Konsultasi
              </span>
            )}
          </div>

          {!user ? (
            <Card className="p-10 text-center space-y-2">
              <Clock className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
              <p className="font-serif text-lg font-bold text-brand-text">
                Riwayat Konsultasi Tersimpan di Akun Anda
              </p>
              <p className="text-xs text-brand-text-body/70">
                Silakan masuk terlebih dahulu untuk melihat riwayat konsultasi dan rekomendasi produk dari Admin.
              </p>
            </Card>
          ) : loadingHistory ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <Card key={i} className="p-6 space-y-3 animate-pulse">
                  <div className="h-4 bg-brand-soft rounded-xl w-1/3" />
                  <div className="h-16 bg-brand-soft rounded-2xl w-full" />
                  <div className="h-4 bg-brand-soft rounded-xl w-1/2" />
                </Card>
              ))}
            </div>
          ) : errorMsg ? (
            <Card className="p-6 bg-[#FCE8E6] text-[#C5221F] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-xs font-semibold">
                <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={fetchConsultations}>
                Coba Lagi
              </Button>
            </Card>
          ) : consultations.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <MessageSquareHeart className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
              <h3 className="font-serif text-lg font-bold text-brand-text">
                Belum Ada Konsultasi Kulit
              </h3>
              <p className="text-xs text-brand-text-body/70 max-w-md mx-auto">
                Isi formulir di samping untuk menceritakan kondisi kulit tubuh Anda. Admin ZGlowra akan membalas beserta rekomendasi produk body care yang cocok.
              </p>
            </Card>
          ) : (
            <div className="space-y-5">
              {consultations.map((c) => {
                const isAnswered = c.status === 'answered';
                return (
                  <Card key={c.id} className="p-6 space-y-4">
                    {/* Top Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-brand-coral-soft text-brand-text text-[11px] font-bold">
                          Kulit {c.skin_type}
                        </span>
                        <span className="text-[11px] text-brand-text-body/60">
                          {new Date(c.created_at).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {isAnswered ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F4EA] text-[#137333] text-[11px] font-bold">
                          <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Sudah Dijawab Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF7E0] text-[#B06000] text-[11px] font-bold">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Menunggu Jawaban Admin
                        </span>
                      )}
                    </div>

                    {/* Concerns */}
                    {Array.isArray(c.skin_concerns) && c.skin_concerns.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {c.skin_concerns.map((tag: string) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand-text-body text-[11px] font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Customer Description */}
                    <div className="p-4 bg-brand-soft/80 rounded-2xl space-y-2 text-xs text-brand-text-body">
                      <p className="font-bold text-brand-text">Cerita Kondisi Kulit Anda:</p>
                      <p className="leading-relaxed whitespace-pre-line">{c.skin_condition}</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[11px] text-brand-text-body/75">
                        {c.goal && (
                          <span>
                            <strong>Target:</strong> {c.goal}
                          </span>
                        )}
                        {c.allergies && (
                          <span>
                            <strong>Alergi:</strong> {c.allergies}
                          </span>
                        )}
                        {c.current_routine && (
                          <span>
                            <strong>Rutinitas:</strong> {c.current_routine}
                          </span>
                        )}
                      </div>
                      {c.photo_path && (
                        <div className="pt-2">
                          <img
                            src={c.photo_path}
                            alt="Foto kondisi kulit"
                            className="max-h-36 rounded-xl object-cover bg-white shadow-sm"
                          />
                        </div>
                      )}
                    </div>

                    {/* Admin Reply & Recommended Products */}
                    {isAnswered && c.admin_reply && (
                      <div className="p-5 bg-[#FFF8F7] rounded-2xl shadow-inner space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-brand-text flex items-center gap-1.5">
                            <CheckCircle className="w-4 h-4 text-[#137333]" aria-hidden="true" />
                            Jawaban &amp; Saran dari {c.replied_by_name || 'Admin ZGlowra'}
                          </p>
                          {c.replied_at && (
                            <span className="text-[10px] text-brand-text-body/60">
                              {new Date(c.replied_at).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-brand-text-body leading-relaxed whitespace-pre-line bg-white p-4 rounded-2xl shadow-sm">
                          {c.admin_reply}
                        </p>

                        {/* Recommended Products */}
                        {Array.isArray(c.recommended_products) && c.recommended_products.length > 0 && (
                          <div className="space-y-3 pt-1">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-brand-text">
                                Produk yang Direkomendasikan ({c.recommended_products.length})
                              </span>
                              {c.recommended_products.length > 1 && (
                                <Button
                                  size="sm"
                                  onClick={() => handleAddAllRecommended(c.recommended_products)}
                                  icon={<ShoppingBag className="w-3.5 h-3.5" />}
                                >
                                  Masukkan Semua ke Keranjang
                                </Button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {c.recommended_products.map((prod: any) => {
                                const finalPrice =
                                  prod.discount_price && Number(prod.discount_price) > 0
                                    ? Number(prod.discount_price)
                                    : Number(prod.price);
                                return (
                                  <div
                                    key={prod.id}
                                    className="bg-white rounded-2xl p-3 shadow-sm flex flex-col justify-between gap-3"
                                  >
                                    <div className="flex items-center gap-3">
                                      <img
                                        src={prod.path_thumb || prod.path_medium || '/logo.png'}
                                        alt={prod.name}
                                        width={56}
                                        height={56}
                                        className="w-14 h-14 rounded-xl object-cover bg-brand-soft shrink-0"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <span className="text-[10px] font-bold uppercase text-brand-gold block">
                                          {prod.category_name}
                                        </span>
                                        <Link
                                          to={`/produk/${prod.slug}`}
                                          className="text-xs font-bold text-brand-text hover:underline line-clamp-2"
                                        >
                                          {prod.name}
                                        </Link>
                                        <p className="font-serif text-sm font-bold text-brand-text mt-0.5">
                                          Rp {finalPrice.toLocaleString('id-ID')}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        disabled={prod.stock <= 0 || !prod.is_active}
                                        isLoading={addingProdId === prod.id}
                                        onClick={() => handleAddRecommendedProduct(prod)}
                                        className="flex-1"
                                        icon={<ShoppingBag className="w-3.5 h-3.5" />}
                                      >
                                        {prod.stock > 0 ? 'Tambah Keranjang' : 'Stok Habis'}
                                      </Button>
                                      <Link
                                        to={`/produk/${prod.slug}`}
                                        aria-label={`Lihat detail ${prod.name}`}
                                        className="w-10 h-10 rounded-full bg-brand-soft hover:bg-brand-coral-soft text-brand-text flex items-center justify-center shrink-0 transition-colors"
                                      >
                                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                                      </Link>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConsultationPage;
