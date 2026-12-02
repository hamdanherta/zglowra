import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  MapPin,
  Truck,
  CreditCard,
  ShieldCheck,
  ArrowRight,
  Plus,
  QrCode,
  Clock,
  Upload,
  Copy,
  Download,
  Maximize2,
  RefreshCw,
  X,
  CheckCircle,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { toast } from 'sonner';

const QRIS_SESSION_DURATION_SECONDS = 15 * 60; // 15 menit
const QRIS_CHANNELS = [
  'QRIS Umum',
  'GoPay',
  'DANA',
  'OVO',
  'ShopeePay',
  'Mobile Banking',
];

const formatCountdown = (totalSeconds: number) => {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const CheckoutPage: React.FC = () => {
  const { cart, subtotal, clearCart } = useCart();
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const appliedVoucher = location.state?.appliedVoucher || null;

  const [addresses, setAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [couriers, setCouriers] = useState<any[]>([]);
  const [selectedCourier, setSelectedCourier] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [orderNote, setOrderNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // QRIS Pre-Checkout Timer & Proof State
  const [qrisTimeLeft, setQrisTimeLeft] = useState<number>(QRIS_SESSION_DURATION_SECONDS);
  const [qrisChannel, setQrisChannel] = useState<string>('QRIS Umum');
  const [qrisProofFile, setQrisProofFile] = useState<File | null>(null);
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState<string | null>(null);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);

  // Address Modal
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [newAddress, setNewAddress] = useState({
    label: 'Rumah',
    penerima: user?.name || '',
    telepon: user?.phone || '',
    provinsi: 'DKI Jakarta',
    kota: 'Jakarta Selatan',
    kecamatan: '',
    kode_pos: '',
    alamat_lengkap: '',
    is_default: 1,
  });

  useEffect(() => {
    if (!token) {
      navigate('/masuk?redirect=/checkout');
      return;
    }

    // Load addresses
    fetch('/api/customer/addresses', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.addresses) {
          setAddresses(d.addresses);
          const def = d.addresses.find((a: any) => a.is_default) || d.addresses[0];
          if (def) setSelectedAddressId(def.id);
        }
      });

    // Load settings for courier list
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.settings?.couriers) {
          setCouriers(d.settings.couriers);
          setSelectedCourier(d.settings.couriers[0]);
        }
      });
  }, [token, navigate, user]);

  // Countdown timer active while QRIS is selected before checkout
  useEffect(() => {
    if (paymentMethod !== 'QRIS') return;
    if (qrisTimeLeft <= 0) return;

    const interval = setInterval(() => {
      setQrisTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [paymentMethod, qrisTimeLeft]);

  // Clean up object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (qrisPreviewUrl) {
        URL.revokeObjectURL(qrisPreviewUrl);
      }
    };
  }, [qrisPreviewUrl]);

  const handleSelectPaymentMethod = (method: string) => {
    setPaymentMethod(method);
    if (method === 'QRIS' && qrisTimeLeft <= 0) {
      setQrisTimeLeft(QRIS_SESSION_DURATION_SECONDS);
    }
  };

  const handleRefreshQrisTimer = () => {
    setQrisTimeLeft(QRIS_SESSION_DURATION_SECONDS);
    toast.success('Sesi pembayaran QRIS diperbarui (15 menit).');
  };

  const handleQrisFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Ukuran file bukti pembayaran maksimal 10 MB.');
        return;
      }
      if (qrisPreviewUrl) URL.revokeObjectURL(qrisPreviewUrl);
      setQrisProofFile(file);
      setQrisPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleRemoveQrisProof = () => {
    if (qrisPreviewUrl) URL.revokeObjectURL(qrisPreviewUrl);
    setQrisProofFile(null);
    setQrisPreviewUrl(null);
  };

  const handleCopyAmount = (amount: number) => {
    navigator.clipboard.writeText(String(Math.round(amount)));
    toast.success('Nominal tagihan berhasil disalin!');
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/customer/addresses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newAddress),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Alamat berhasil ditambahkan!');
        setAddressModalOpen(false);
        const refRes = await fetch('/api/customer/addresses', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const refData = await refRes.json();
        if (refData.success) {
          setAddresses(refData.addresses);
          setSelectedAddressId(data.addressId || refData.addresses[0]?.id);
        }
      } else {
        toast.error(data.message || 'Gagal menambahkan alamat');
      }
    } catch {
      toast.error('Gagal menambahkan alamat');
    }
  };

  const discountAmount = appliedVoucher ? parseFloat(appliedVoucher.discount) : 0;
  const shippingCost = selectedCourier ? parseFloat(selectedCourier.cost) : 15000;
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingCost);
  const isQrisSelected = paymentMethod === 'QRIS';
  const isQrisExpired = isQrisSelected && qrisTimeLeft <= 0;
  const qrisProgressPercent = Math.round((qrisTimeLeft / QRIS_SESSION_DURATION_SECONDS) * 100);
  const isQrisWarning = isQrisSelected && qrisTimeLeft > 0 && qrisTimeLeft <= 120;

  const handleCreateOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Silakan pilih atau tambahkan alamat pengiriman terlebih dahulu.');
      return;
    }

    const activeAddress = addresses.find((a) => a.id === selectedAddressId);
    if (!activeAddress) {
      toast.error('Alamat tidak valid.');
      return;
    }

    if (isQrisExpired) {
      toast.error('Waktu sesi QRIS telah habis. Klik "Perbarui Timer QRIS" terlebih dahulu.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/customer/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cart.map((i) => ({ product_id: i.product_id, qty: i.qty })),
          addressSnapshot: {
            penerima: activeAddress.penerima,
            telepon: activeAddress.telepon,
            provinsi: activeAddress.provinsi,
            kota: activeAddress.kota,
            kecamatan: activeAddress.kecamatan,
            kode_pos: activeAddress.kode_pos,
            alamat_lengkap: activeAddress.alamat_lengkap,
          },
          courier: selectedCourier ? `${selectedCourier.name} (${selectedCourier.etd})` : 'J&T Express',
          shippingCost,
          voucherCode: appliedVoucher ? appliedVoucher.code : null,
          paymentMethod,
          note: orderNote || null,
        }),
      });

      const data = await res.json();
      if (data.success && data.order) {
        // Jika pelanggan membayar via QRIS dan sudah mengunggah bukti sebelum checkout, langsung kirim ke Admin!
        if (isQrisSelected && qrisProofFile) {
          const payForm = new FormData();
          payForm.append('proof', qrisProofFile);
          payForm.append('bank', qrisChannel === 'QRIS Umum' ? 'QRIS' : `QRIS - ${qrisChannel}`);
          payForm.append('amount', String(data.order.total));

          const payRes = await fetch(`/api/customer/orders/${data.order.code}/payment`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: payForm,
          });
          const payData = await payRes.json();

          await clearCart();
          if (payData.success) {
            toast.success('Pesanan dan bukti pembayaran QRIS berhasil dikirim ke Admin!');
            navigate(`/akun/pesanan/${data.order.code}`);
          } else {
            toast.error(payData.message || 'Pesanan dibuat, silakan unggah ulang bukti QRIS.');
            navigate(`/pesanan/${data.order.code}/pembayaran`);
          }
          return;
        }

        toast.success('Pesanan berhasil dibuat!');
        await clearCart();
        navigate(`/pesanan/${data.order.code}/pembayaran`);
      } else {
        toast.error(data.message || 'Gagal membuat pesanan');
      }
    } catch (err: any) {
      toast.error(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-20 text-center">
        <h2 className="font-serif text-2xl font-bold text-brand-text mb-4">Keranjang Kosong</h2>
        <Button onClick={() => navigate('/produk')}>Kembali ke Katalog</Button>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div className="mb-8">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-text tracking-tight">
          Checkout Pesanan
        </h1>
        <div className="w-12 h-1 bg-brand-gold rounded-full mt-2" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Column: Details */}
        <div className="lg:col-span-8 flex flex-col gap-8">
          {/* 1. Alamat Pengiriman */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-xl font-bold text-brand-text flex items-center gap-2">
                <MapPin className="w-5 h-5 text-brand-gold" aria-hidden="true" />
                Alamat Pengiriman
              </h2>
              <button
                type="button"
                onClick={() => setAddressModalOpen(true)}
                className="text-xs font-bold text-brand-text hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Alamat Baru
              </button>
            </div>

            {addresses.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {addresses.map((addr) => {
                  const isSelected = selectedAddressId === addr.id;
                  return (
                    <button
                      type="button"
                      key={addr.id}
                      onClick={() => setSelectedAddressId(addr.id)}
                      className={`text-left p-4 rounded-2xl cursor-pointer transition-all focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2 ${
                        isSelected
                          ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                          : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-brand-text uppercase">{addr.label}</span>
                        {addr.is_default ? (
                          <span className="text-[10px] font-bold bg-white text-brand-gold px-2 py-0.5 rounded-full">
                            Utama
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm font-bold text-brand-text-body">{addr.penerima}</p>
                      <p className="text-xs text-brand-text-body/70">{addr.telepon}</p>
                      <p className="text-xs text-brand-text-body mt-2 line-clamp-2">{addr.alamat_lengkap}</p>
                      <p className="text-xs text-brand-text-body/60 mt-0.5">
                        {addr.kota}, {addr.provinsi} {addr.kode_pos}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-6 bg-brand-soft rounded-2xl">
                <p className="text-sm text-brand-text-body mb-3">Belum ada alamat pengiriman yang tersimpan.</p>
                <Button size="sm" onClick={() => setAddressModalOpen(true)}>
                  Tambah Alamat Sekarang
                </Button>
              </div>
            )}
          </Card>

          {/* 2. Pilihan Kurir Pengiriman */}
          <Card className="p-6">
            <h2 className="font-serif text-xl font-bold text-brand-text flex items-center gap-2 mb-4">
              <Truck className="w-5 h-5 text-brand-gold" aria-hidden="true" />
              Pilihan Jasa Kurir Pengiriman
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {couriers.map((c) => {
                const isSelected = selectedCourier?.code === c.code;
                return (
                  <button
                    type="button"
                    key={c.code}
                    onClick={() => setSelectedCourier(c)}
                    className={`p-4 rounded-2xl cursor-pointer transition-all flex items-center justify-between text-left focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2 ${
                      isSelected
                        ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                        : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-sm text-brand-text">{c.name}</p>
                      <p className="text-xs text-brand-text-body/60 mt-0.5">Estimasi {c.etd}</p>
                    </div>
                    <span className="font-serif font-bold text-sm text-brand-text-body">
                      Rp {c.cost.toLocaleString('id-ID')}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 3. Metode Pembayaran (QRIS + Transfer Bank) */}
          <Card className="p-6">
            <h2 className="font-serif text-xl font-bold text-brand-text flex items-center gap-2 mb-4">
              <CreditCard className="w-5 h-5 text-brand-gold" aria-hidden="true" />
              Metode Pembayaran
            </h2>

            <div className="space-y-3">
              {/* QRIS Option */}
              <label
                className={`flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all ${
                  isQrisSelected
                    ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                    : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="QRIS"
                    checked={isQrisSelected}
                    onChange={(e) => handleSelectPaymentMethod(e.target.value)}
                    className="accent-brand-text cursor-pointer"
                  />
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white text-brand-text flex items-center justify-center shadow-sm shrink-0">
                      <QrCode className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-brand-text-body block">
                        QRIS (Zfree_glow)
                      </span>
                      <span className="text-[11px] text-brand-text-body/70">
                        Scan via GoPay, DANA, OVO, ShopeePay &amp; Mobile Banking
                      </span>
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold bg-white text-brand-text px-3 py-1 rounded-full shrink-0 shadow-sm">
                  Scan QRIS
                </span>
              </label>

              {/* Transfer Bank Options */}
              {['Transfer Bank BCA', 'Transfer Bank Mandiri', 'Transfer Bank BRI'].map((bank) => (
                <label
                  key={bank}
                  className={`flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all ${
                    paymentMethod === bank
                      ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                      : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={bank}
                      checked={paymentMethod === bank}
                      onChange={(e) => handleSelectPaymentMethod(e.target.value)}
                      className="accent-brand-text cursor-pointer"
                    />
                    <span className="text-sm font-bold text-brand-text-body">{bank}</span>
                  </div>
                  <span className="text-xs font-semibold text-brand-gold">Verifikasi Manual</span>
                </label>
              ))}
            </div>

            {/* QRIS PRE-CHECKOUT PANEL WITH COUNTDOWN TIMER */}
            {isQrisSelected ? (
              <div className="mt-6 p-5 sm:p-6 rounded-[28px] bg-brand-soft space-y-5">
                {/* Timer Bar Header */}
                <div
                  className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isQrisExpired
                      ? 'bg-[#FCE8E6] text-[#C5221F]'
                      : isQrisWarning
                        ? 'bg-[#FEF7E0] text-[#B06000]'
                        : 'bg-white text-brand-text shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isQrisExpired
                          ? 'bg-white/80 text-[#C5221F]'
                          : isQrisWarning
                            ? 'bg-white/80 text-[#B06000]'
                            : 'bg-brand-coral-soft text-brand-text'
                      }`}
                    >
                      <Clock className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider">
                        {isQrisExpired ? 'Sesi Pembayaran QRIS Berakhir' : 'Batas Waktu Pembayaran QRIS'}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {isQrisExpired
                          ? 'Perbarui timer QRIS sebelum menekan tombol Checkout.'
                          : 'Scan kode QRIS di bawah dan selesaikan bayar sebelum checkout.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 justify-between sm:justify-end">
                    <span
                      className="font-mono text-2xl font-bold tracking-wider"
                      aria-live="polite"
                      data-testid="qris-checkout-timer"
                    >
                      {formatCountdown(qrisTimeLeft)}
                    </span>
                    {isQrisExpired && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleRefreshQrisTimer}
                        icon={<RefreshCw className="w-3.5 h-3.5" />}
                      >
                        Perbarui Timer
                      </Button>
                    )}
                  </div>
                </div>

                {/* Timer Progress Bar */}
                <div className="w-full h-1.5 bg-white rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ${
                      isQrisExpired
                        ? 'bg-[#C5221F]'
                        : isQrisWarning
                          ? 'bg-[#B06000]'
                          : 'bg-brand-text'
                    }`}
                    style={{ width: `${qrisProgressPercent}%` }}
                  />
                </div>

                {/* QRIS Image + Details & Proof Upload */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Left: QRIS Image */}
                  <div className="md:col-span-5 bg-white rounded-2xl p-4 shadow-sm text-center">
                    <img
                      src="/qris-zfree-glow.jpg"
                      alt="QRIS Zfree_glow Pakaian NMID ID1026649876616"
                      width={260}
                      height={360}
                      className={`w-full max-w-[240px] mx-auto rounded-xl object-contain ${
                        isQrisExpired ? 'opacity-40 grayscale' : ''
                      }`}
                    />
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQrisZoomOpen(true)}
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Perbesar
                      </button>
                      <a
                        href="/qris-zfree-glow.jpg"
                        download="QRIS-Zfree-Glow.jpg"
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Unduh
                      </a>
                    </div>
                  </div>

                  {/* Right: Nominal + Channel + Upload Proof */}
                  <div className="md:col-span-7 space-y-4">
                    <div className="bg-white rounded-2xl p-4 shadow-sm space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-brand-text-body/70">Merchant QRIS</span>
                        <strong className="text-brand-text">Zfree_glow, Pakaian</strong>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-brand-text-body/70">NMID</span>
                        <strong className="font-mono text-brand-text-body">ID1026649876616</strong>
                      </div>
                      <div className="pt-2 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                            Nominal Pembayaran
                          </span>
                          <span className="font-serif text-xl font-bold text-brand-text">
                            Rp {finalTotal.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAmount(finalTotal)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Salin Nominal
                        </button>
                      </div>
                    </div>

                    {/* Optional E-Wallet / App Channel Selector */}
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2">
                        Aplikasi Pembayaran yang Digunakan
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {QRIS_CHANNELS.map((ch) => (
                          <button
                            type="button"
                            key={ch}
                            onClick={() => setQrisChannel(ch)}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                              qrisChannel === ch
                                ? 'bg-brand-text text-white shadow-button'
                                : 'bg-white text-brand-text-body hover:bg-brand-coral-soft'
                            }`}
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Upload QRIS Payment Proof before Checkout */}
                    <div>
                      <label
                        htmlFor="qris-proof-input"
                        className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2"
                      >
                        Unggah Bukti Bayar QRIS (Langsung Masuk Verifikasi Admin)
                      </label>

                      {qrisPreviewUrl ? (
                        <div className="bg-white rounded-2xl p-3 shadow-sm flex items-center gap-4">
                          <img
                            src={qrisPreviewUrl}
                            alt="Pratinjau Bukti Pembayaran QRIS"
                            width={64}
                            height={64}
                            className="w-16 h-16 rounded-xl object-cover shrink-0 bg-brand-soft"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-brand-text flex items-center gap-1.5">
                              <CheckCircle className="w-4 h-4 text-[#137333] shrink-0" aria-hidden="true" />
                              Bukti QRIS Siap Dikirim
                            </p>
                            <p className="text-[11px] text-brand-text-body/70 truncate mt-0.5">
                              {qrisProofFile?.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveQrisProof}
                            aria-label="Hapus bukti pembayaran QRIS"
                            className="w-9 h-9 rounded-xl bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative bg-white hover:bg-brand-coral-soft/30 rounded-2xl p-4 text-center transition-colors shadow-sm cursor-pointer">
                          <input
                            id="qris-proof-input"
                            type="file"
                            accept="image/png, image/jpeg, image/jpg, image/webp"
                            onChange={handleQrisFileChange}
                            disabled={isQrisExpired}
                            className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                          />
                          <div className="flex items-center justify-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-brand-soft text-brand-text flex items-center justify-center shrink-0">
                              <Upload className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="text-left">
                              <p className="text-xs font-bold text-brand-text">
                                Pilih Screenshot Bukti Bayar QRIS
                              </p>
                              <p className="text-[11px] text-brand-text-body/60">
                                JPG, PNG, atau WebP (maks. 10 MB). Bisa juga diunggah setelah buat pesanan.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 p-3 bg-brand-soft rounded-xl text-xs text-brand-text-body/70 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-gold shrink-0" aria-hidden="true" />
                <span>Instruksi nomor rekening transfer akan ditampilkan setelah Anda menekan tombol Buat Pesanan.</span>
              </div>
            )}
          </Card>

          {/* 4. Catatan Pesanan */}
          <Card className="p-6">
            <label
              htmlFor="checkout-order-note"
              className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2"
            >
              Catatan Pesanan (Opsional)
            </label>
            <input
              id="checkout-order-note"
              type="text"
              placeholder="Contoh: Mohon dikemas dengan bubble wrap ekstra..."
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              className="w-full min-h-[48px] bg-brand-soft text-brand-text-body text-sm rounded-input px-4 focus:bg-white focus:shadow-focus-coral outline-none border-none"
            />
          </Card>
        </div>

        {/* Right Column: Order Summary */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card className="p-6 sticky top-28">
            <h2 className="font-serif text-xl font-bold text-brand-text mb-4">
              Ringkasan Pembayaran
            </h2>

            {/* Items Brief */}
            <div className="space-y-3 mb-6 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.product_id} className="flex items-center justify-between text-xs gap-3">
                  <span className="text-brand-text-body line-clamp-1 flex-1">
                    {item.name} <strong className="text-brand-text">x{item.qty}</strong>
                  </span>
                  <span className="font-semibold text-brand-text shrink-0">
                    Rp {item.total_price.toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>

            {/* Calculations */}
            <div className="space-y-2.5 text-xs text-brand-text-body pt-3">
              <div className="flex justify-between">
                <span>Subtotal Produk</span>
                <span className="font-semibold text-brand-text">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span>Ongkos Kirim ({selectedCourier?.name || 'Kurir'})</span>
                <span className="font-semibold">Rp {shippingCost.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span>Metode Bayar</span>
                <span className="font-bold text-brand-text">
                  {isQrisSelected ? (qrisChannel === 'QRIS Umum' ? 'QRIS' : `QRIS (${qrisChannel})`) : paymentMethod}
                </span>
              </div>
              {appliedVoucher && (
                <div className="flex justify-between text-success">
                  <span>Diskon Kupon ({appliedVoucher.code})</span>
                  <span className="font-bold">- Rp {discountAmount.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="pt-3 flex justify-between items-baseline">
                <span className="text-sm font-bold text-brand-text-body">Total Tagihan</span>
                <span className="font-serif text-2xl font-bold text-brand-text">
                  Rp {finalTotal.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {/* Compact Live QRIS Countdown inside sticky summary */}
            {isQrisSelected && (
              <div
                className={`mt-5 p-3 rounded-2xl flex items-center justify-between text-xs ${
                  isQrisExpired
                    ? 'bg-[#FCE8E6] text-[#C5221F]'
                    : isQrisWarning
                      ? 'bg-[#FEF7E0] text-[#B06000]'
                      : 'bg-brand-soft text-brand-text'
                }`}
              >
                <span className="font-semibold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {isQrisExpired ? 'Sesi QRIS Habis' : 'Sisa Waktu QRIS'}
                </span>
                <span className="font-mono font-bold text-sm">{formatCountdown(qrisTimeLeft)}</span>
              </div>
            )}

            <Button
              onClick={handleCreateOrder}
              isLoading={isSubmitting}
              disabled={isQrisExpired}
              size="lg"
              className="w-full mt-5"
              icon={<ArrowRight className="w-5 h-5" />}
            >
              {isQrisSelected
                ? qrisProofFile
                  ? 'Konfirmasi QRIS & Checkout'
                  : 'Buat Pesanan & Bayar QRIS'
                : 'Buat Pesanan Sekarang'}
            </Button>

            {isQrisExpired && (
              <button
                type="button"
                onClick={handleRefreshQrisTimer}
                className="w-full mt-2.5 py-2.5 rounded-full bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Perbarui Timer QRIS (15 Menit)
              </button>
            )}
          </Card>
        </div>
      </div>

      {/* QRIS ZOOM MODAL */}
      <Modal
        isOpen={qrisZoomOpen}
        onClose={() => setQrisZoomOpen(false)}
        title="QRIS Resmi Zfree_glow"
        maxWidth="md"
      >
        <div className="text-center space-y-4">
          <img
            src="/qris-zfree-glow.jpg"
            alt="QRIS Zfree_glow Pakaian NMID ID1026649876616"
            width={400}
            height={540}
            className="w-full max-h-[65vh] object-contain rounded-2xl mx-auto"
          />
          <div className="p-3 bg-brand-soft rounded-2xl text-xs text-brand-text-body">
            <p className="font-bold text-brand-text">Total Tagihan: Rp {finalTotal.toLocaleString('id-ID')}</p>
            <p className="mt-0.5">NMID: ID1026649876616</p>
          </div>
          <a
            href="/qris-zfree-glow.jpg"
            download="QRIS-Zfree-Glow.jpg"
            className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-5 py-3 rounded-full bg-brand-text text-white text-xs font-bold shadow-button hover:opacity-95 transition-opacity"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Unduh Gambar QRIS
          </a>
        </div>
      </Modal>

      {/* NEW ADDRESS MODAL */}
      <Modal
        isOpen={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
        title="Tambah Alamat Pengiriman"
      >
        <form onSubmit={handleCreateAddress} className="space-y-4">
          <Input
            label="Label Alamat"
            placeholder="Contoh: Rumah, Kantor, Kos"
            value={newAddress.label}
            onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nama Penerima"
              value={newAddress.penerima}
              onChange={(e) => setNewAddress({ ...newAddress, penerima: e.target.value })}
              required
            />
            <Input
              label="Nomor Telepon"
              value={newAddress.telepon}
              onChange={(e) => setNewAddress({ ...newAddress, telepon: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Provinsi"
              value={newAddress.provinsi}
              onChange={(e) => setNewAddress({ ...newAddress, provinsi: e.target.value })}
              required
            />
            <Input
              label="Kota / Kabupaten"
              value={newAddress.kota}
              onChange={(e) => setNewAddress({ ...newAddress, kota: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Kecamatan"
              value={newAddress.kecamatan}
              onChange={(e) => setNewAddress({ ...newAddress, kecamatan: e.target.value })}
              required
            />
            <Input
              label="Kode Pos"
              value={newAddress.kode_pos}
              onChange={(e) => setNewAddress({ ...newAddress, kode_pos: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
              Alamat Lengkap &amp; Patokan
            </label>
            <textarea
              rows={3}
              value={newAddress.alamat_lengkap}
              onChange={(e) => setNewAddress({ ...newAddress, alamat_lengkap: e.target.value })}
              className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none"
              required
            />
          </div>
          <Button type="submit" size="md" className="w-full">
            Simpan Alamat
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default CheckoutPage;
