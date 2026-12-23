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
  Landmark,
  MessageCircle,
  Wallet,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import AutoPaymentModal, { type AutoPaymentInstruction } from '../components/payment/AutoPaymentModal';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { toast } from 'sonner';

const PAYMENT_MODAL_DURATION_SECONDS = 15 * 60; // 15 menit
const SHOW_MANUAL_PAYMENT_METHODS = false;

const DEFAULT_BRI_ACCOUNT = {
  bank: 'BRI',
  number: '5635 0101 5586 502',
  holder: 'Zahratul Afra',
};

const AUTO_PAYMENT_CHANNELS = [
  { code: 'qris', label: 'QRIS Instan', desc: 'Scan QR semua e-wallet & m-banking' },
  { code: 'bca_va', label: 'VA BCA', desc: 'Virtual Account BCA' },
  { code: 'bri_va', label: 'VA BRI', desc: 'Virtual Account BRI' },
  { code: 'bni_va', label: 'VA BNI', desc: 'Virtual Account BNI' },
  { code: 'mandiri_va', label: 'Mandiri Bill', desc: 'Livin by Mandiri' },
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
  const [bankAccount, setBankAccount] = useState(DEFAULT_BRI_ACCOUNT);
  const [storeWhatsapp, setStoreWhatsapp] = useState('628139746331');
  const [paymentMethod, setPaymentMethod] = useState('Otomatis');
  const [selectedAutoChannel, setSelectedAutoChannel] = useState('qris');
  const [autoGatewayAvailable, setAutoGatewayAvailable] = useState<boolean>(true);
  const [autoPaymentModalOpen, setAutoPaymentModalOpen] = useState(false);
  const [autoOrderCode, setAutoOrderCode] = useState('');
  const [autoInstruction, setAutoInstruction] = useState<AutoPaymentInstruction | null>(null);
  const [orderNote, setOrderNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Payment Modal State (QRIS Modal or Bank BRI Modal — only shown AFTER customer clicks Lanjut Pembayaran)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [modalTimeLeft, setModalTimeLeft] = useState<number>(PAYMENT_MODAL_DURATION_SECONDS);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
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

    // Load settings (couriers, bank account, WhatsApp)
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.settings) {
          if (d.settings.couriers) {
            setCouriers(d.settings.couriers);
            setSelectedCourier(d.settings.couriers[0]);
          }
          if (Array.isArray(d.settings.bank_accounts) && d.settings.bank_accounts.length > 0) {
            const bri = d.settings.bank_accounts.find((b: any) => String(b.bank).toUpperCase() === 'BRI');
            setBankAccount(bri || d.settings.bank_accounts[0]);
          }
          if (d.settings.store_whatsapp) {
            setStoreWhatsapp(String(d.settings.store_whatsapp));
          }
        }
      });

    // Check automatic payment availability
    fetch('/api/payments/gateway/status')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.gateway) {
          setAutoGatewayAvailable(Boolean(d.gateway.available));
        }
      })
      .catch(() => setAutoGatewayAvailable(false));
  }, [token, navigate, user]);

  // Countdown timer ONLY ticks while Payment Modal is open
  useEffect(() => {
    if (!paymentModalOpen) return;
    if (modalTimeLeft <= 0) return;

    const interval = setInterval(() => {
      setModalTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [paymentModalOpen, modalTimeLeft]);

  // Clean up preview blob URL
  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  const handleProceedPayment = async () => {
    if (!selectedAddressId) {
      toast.error('Silakan pilih atau tambahkan alamat pengiriman terlebih dahulu.');
      return;
    }
    const activeAddress = addresses.find((a) => a.id === selectedAddressId);
    if (!activeAddress) {
      toast.error('Alamat tidak valid.');
      return;
    }

    if (paymentMethod === 'Otomatis') {
      await handleAutoCheckout(activeAddress);
      return;
    }

    setModalTimeLeft(PAYMENT_MODAL_DURATION_SECONDS);
    setPaymentModalOpen(true);
  };

  const handleAutoCheckout = async (activeAddress: any) => {
    if (!autoGatewayAvailable) {
      toast.error('Pembayaran otomatis sedang tidak tersedia. Silakan pilih metode pembayaran manual.');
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
          voucherCode: appliedVoucher?.code || null,
          paymentMethod: 'Otomatis',
          paymentChannel: selectedAutoChannel,
          note: orderNote || null,
        }),
      });

      const data = await res.json();
      if (!data.success || !data.order || !data.payment_instruction) {
        toast.error(data.message || 'Gagal membuat kode pembayaran otomatis.');
        return;
      }

      setAutoOrderCode(data.order.code);
      setAutoInstruction(data.payment_instruction);
      setAutoPaymentModalOpen(true);
      await clearCart();
      toast.success('Kode pembayaran siap! Selesaikan pembayaran sebelum batas waktu berakhir.');
    } catch (err: any) {
      toast.error(err?.message || 'Gagal membuat kode pembayaran.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshTimer = () => {
    setModalTimeLeft(PAYMENT_MODAL_DURATION_SECONDS);
    toast.success('Timer pembayaran diperbarui (15 menit).');
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Ukuran file bukti pembayaran maksimal 10 MB.');
        return;
      }
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofFile(file);
      setProofPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleRemoveProof = () => {
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofFile(null);
    setProofPreviewUrl(null);
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} berhasil disalin!`);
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
  const isAutoSelected = paymentMethod === 'Otomatis';
  const selectedAutoChannelObj = AUTO_PAYMENT_CHANNELS.find((ch) => ch.code === selectedAutoChannel) || AUTO_PAYMENT_CHANNELS[0];
  const isQrisSelected = paymentMethod === 'QRIS';
  const isTimerExpired = paymentModalOpen && modalTimeLeft <= 0;
  const isTimerWarning = paymentModalOpen && modalTimeLeft > 0 && modalTimeLeft <= 120;
  const progressPercent = Math.round((modalTimeLeft / PAYMENT_MODAL_DURATION_SECONDS) * 100);

  const handleConfirmCheckout = async () => {
    const activeAddress = addresses.find((a) => a.id === selectedAddressId);
    if (!activeAddress) {
      toast.error('Alamat pengiriman tidak valid.');
      return;
    }

    if (isTimerExpired) {
      toast.error('Waktu sesi pembayaran telah habis. Klik "Perbarui Timer" terlebih dahulu.');
      return;
    }

    if (!proofFile) {
      toast.error('Unggah bukti pembayaran terlebih dahulu sebelum membuat pesanan.');
      return;
    }

    try {
      setIsSubmitting(true);
      const bankLabel = isQrisSelected ? 'QRIS' : bankAccount.bank || 'BRI';
      const formData = new FormData();
      formData.append('proof', proofFile);
      formData.append('items', JSON.stringify(cart.map((i) => ({ product_id: i.product_id, qty: i.qty }))));
      formData.append(
        'addressSnapshot',
        JSON.stringify({
          penerima: activeAddress.penerima,
          telepon: activeAddress.telepon,
          provinsi: activeAddress.provinsi,
          kota: activeAddress.kota,
          kecamatan: activeAddress.kecamatan,
          kode_pos: activeAddress.kode_pos,
          alamat_lengkap: activeAddress.alamat_lengkap,
        })
      );
      formData.append('courier', selectedCourier ? `${selectedCourier.name} (${selectedCourier.etd})` : 'J&T Express');
      formData.append('shippingCost', String(shippingCost));
      if (appliedVoucher?.code) formData.append('voucherCode', appliedVoucher.code);
      formData.append('paymentMethod', paymentMethod);
      formData.append('bank', bankLabel);
      if (orderNote) formData.append('note', orderNote);

      const res = await fetch('/api/customer/orders', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (data.success && data.order) {
        setPaymentModalOpen(false);
        await clearCart();
        toast.success(data.message || 'Pesanan & bukti pembayaran berhasil dikirim ke Admin!');
        navigate(`/akun/pesanan/${data.order.code}`);
      } else {
        toast.error(data.message || 'Gagal membuat pesanan');
      }
    } catch (err: any) {
      toast.error(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cart.length === 0 && !autoPaymentModalOpen) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-20 text-center">
        <h2 className="font-serif text-2xl font-bold text-brand-text mb-4">Keranjang Kosong</h2>
        <Button onClick={() => navigate('/produk')}>Kembali ke Katalog</Button>
      </div>
    );
  }

  const cleanWa = storeWhatsapp.replace(/[^0-9]/g, '').replace(/^0/, '62') || '628139746331';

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

          {/* 3. Pilih Metode Pembayaran (Clean selector only — modal opens upon Lanjut Pembayaran) */}
          <Card className="p-6">
            <h2 className="font-serif text-xl font-bold text-brand-text flex items-center gap-2 mb-4">
              <CreditCard className="w-5 h-5 text-brand-gold" aria-hidden="true" />
              Pilih Metode Pembayaran
            </h2>

            <div className="space-y-3">
              {/* Automatic Instant Payment Option (White-Label ZGlowra Modal) */}
              <div
                className={`rounded-2xl transition-all ${
                  isAutoSelected
                    ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                    : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                }`}
              >
                <label className="flex items-center justify-between p-4 cursor-pointer">
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="Otomatis"
                      checked={isAutoSelected}
                      onChange={(e) => {
                        setPaymentMethod(e.target.value);
                        handleRemoveProof();
                      }}
                      className="accent-brand-text cursor-pointer"
                    />
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-white text-brand-text flex items-center justify-center shadow-sm shrink-0">
                        <Wallet className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="text-sm font-bold text-brand-text-body block">
                          Pembayaran Otomatis (Verifikasi Instan)
                        </span>
                        <span className="text-[11px] text-brand-text-body/70">
                          QRIS Instan &amp; Virtual Account (BCA, BRI, BNI, Mandiri) tanpa unggah bukti
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold bg-white text-brand-text px-3 py-1 rounded-full shrink-0 shadow-sm">
                    Instan
                  </span>
                </label>

                {isAutoSelected && (
                  <div className="px-4 pb-4 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brand-text-body/70 mb-2">
                      Pilih Channel Pembayaran
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {AUTO_PAYMENT_CHANNELS.map((ch) => {
                        const active = selectedAutoChannel === ch.code;
                        return (
                          <button
                            type="button"
                            key={ch.code}
                            onClick={() => setSelectedAutoChannel(ch.code)}
                            className={`text-left px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer min-h-[44px] focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-1 ${
                              active
                                ? 'bg-brand-text text-white shadow-button font-bold'
                                : 'bg-white text-brand-text-body hover:bg-brand-soft font-semibold shadow-sm'
                            }`}
                          >
                            <span className="block leading-tight">{ch.label}</span>
                            <span
                              className={`block text-[10px] mt-0.5 leading-tight ${
                                active ? 'text-white/85 font-normal' : 'text-brand-text-body/60 font-normal'
                              }`}
                            >
                              {ch.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* QRIS Manual & Transfer Bank BRI (sementara disembunyikan) */}
              {SHOW_MANUAL_PAYMENT_METHODS && (
                <>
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
                        onChange={(e) => {
                          setPaymentMethod(e.target.value);
                          handleRemoveProof();
                        }}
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
                            Scan QRIS melalui aplikasi pembayaran &amp; mobile banking
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold bg-white text-brand-text px-3 py-1 rounded-full shrink-0 shadow-sm">
                      QRIS
                    </span>
                  </label>

                  {/* Transfer Bank BRI Option */}
                  <label
                    className={`flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all ${
                      paymentMethod === 'Transfer Bank BRI'
                        ? 'bg-brand-coral-soft shadow-[0_0_0_3px_rgba(221,105,91,0.4)]'
                        : 'bg-brand-soft hover:bg-[#fedbd7]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="Transfer Bank BRI"
                        checked={paymentMethod === 'Transfer Bank BRI'}
                        onChange={(e) => {
                          setPaymentMethod(e.target.value);
                          handleRemoveProof();
                        }}
                        className="accent-brand-text cursor-pointer"
                      />
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-white text-[#00529C] flex items-center justify-center shadow-sm shrink-0">
                          <Landmark className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                          <span className="text-sm font-bold text-brand-text-body block">
                            Transfer Bank BRI
                          </span>
                          <span className="text-[11px] text-brand-text-body/70">
                            Transfer ke rekening resmi BRI a.n. {bankAccount.holder}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold bg-white text-[#00529C] px-3 py-1 rounded-full shrink-0 shadow-sm">
                      BRI
                    </span>
                  </label>
                </>
              )}
            </div>

            {isAutoSelected && !autoGatewayAvailable ? (
              <div className="mt-4 p-3.5 bg-[#FEF7E0] text-[#B06000] rounded-xl text-xs font-medium leading-relaxed">
                Layanan pembayaran otomatis sedang tidak aktif saat ini. Silakan pilih metode QRIS Manual atau Transfer Bank BRI.
              </div>
            ) : (
              <div className="mt-4 p-3 bg-brand-soft rounded-xl text-xs text-brand-text-body/75 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-gold shrink-0" aria-hidden="true" />
                <span>
                  {isAutoSelected ? (
                    <>
                      Kode <strong>{selectedAutoChannelObj.label}</strong> akan langsung muncul setelah Anda menekan{' '}
                      <strong>Bayar Sekarang</strong> dan diverifikasi otomatis tanpa unggah bukti.
                    </>
                  ) : (
                    <>
                      Kode QRIS atau nomor rekening beserta timer pembayaran akan ditampilkan setelah Anda menekan tombol{' '}
                      <strong>Lanjut Pembayaran</strong>.
                    </>
                  )}
                </span>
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
                  {isAutoSelected ? selectedAutoChannelObj.label : paymentMethod}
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

            <Button
              onClick={handleProceedPayment}
              size="lg"
              isLoading={isSubmitting}
              className="w-full mt-6"
              icon={<ArrowRight className="w-4 h-4" />}
            >
              {isAutoSelected ? 'Bayar Sekarang' : 'Lanjut Pembayaran'}
            </Button>
          </Card>
        </div>
      </div>

      {/* WHITE-LABEL AUTOMATIC PAYMENT MODAL (ZGlowra Design System) */}
      <AutoPaymentModal
        isOpen={autoPaymentModalOpen}
        onClose={() => {
          setAutoPaymentModalOpen(false);
          if (autoOrderCode) navigate(`/akun/pesanan/${autoOrderCode}`);
        }}
        orderCode={autoOrderCode}
        instruction={autoInstruction}
        token={token}
        onViewOrder={() => {
          setAutoPaymentModalOpen(false);
          if (autoOrderCode) navigate(`/akun/pesanan/${autoOrderCode}`);
        }}
      />

      {/* PAYMENT MODAL (QRIS MODAL OR BANK BRI TRANSFER MODAL WITH COUNTDOWN TIMER) */}
      <Modal
        isOpen={paymentModalOpen}
        onClose={() => !isSubmitting && setPaymentModalOpen(false)}
        title={isQrisSelected ? 'Pembayaran QRIS Zfree_glow' : 'Pembayaran Transfer Bank BRI'}
        maxWidth="lg"
      >
        <div className="space-y-5">
          {/* Timer Banner inside Modal */}
          <div
            className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isTimerExpired
                ? 'bg-[#FCE8E6] text-[#C5221F]'
                : isTimerWarning
                  ? 'bg-[#FEF7E0] text-[#B06000]'
                  : 'bg-brand-soft text-brand-text'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
                <Clock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider">
                  {isTimerExpired ? 'Waktu Pembayaran Habis' : 'Batas Waktu Pembayaran'}
                </p>
                <p className="text-[11px] opacity-80">
                  {isTimerExpired
                    ? 'Klik Perbarui Timer untuk melanjutkan checkout.'
                    : 'Selesaikan pembayaran sebelum waktu berakhir.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 justify-between sm:justify-end">
              <span
                className="font-mono text-2xl font-bold tracking-wider"
                aria-live="polite"
                data-testid="payment-modal-timer"
              >
                {formatCountdown(modalTimeLeft)}
              </span>
              {isTimerExpired && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleRefreshTimer}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Perbarui Timer
                </Button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-1.5 bg-brand-soft rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-1000 ${
                isTimerExpired
                  ? 'bg-[#C5221F]'
                  : isTimerWarning
                    ? 'bg-[#B06000]'
                    : 'bg-brand-text'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Payment Details: QRIS vs BRI */}
          {isQrisSelected ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* QRIS Image */}
              <div className="md:col-span-5 bg-brand-soft rounded-2xl p-3 text-center">
                <div className="bg-white rounded-xl p-2 shadow-sm">
                  <img
                    src="/qris-zfree-glow.jpg"
                    alt="QRIS Zfree_glow Pakaian NMID ID1026649876616"
                    width={240}
                    height={330}
                    className={`w-full max-w-[220px] mx-auto rounded-lg object-contain ${
                      isTimerExpired ? 'opacity-40 grayscale' : ''
                    }`}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQrisZoomOpen(true)}
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-brand-coral-soft text-brand-text text-[11px] font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Perbesar
                  </button>
                  <a
                    href="/qris-zfree-glow.jpg"
                    download="QRIS-Zfree-Glow.jpg"
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-brand-coral-soft text-brand-text text-[11px] font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Unduh
                  </a>
                </div>
              </div>

              {/* QRIS Info */}
              <div className="md:col-span-7 space-y-4">
                <div className="bg-brand-soft rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-brand-text-body/70">Merchant</span>
                    <strong className="text-brand-text">Zfree_glow, Pakaian</strong>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-brand-text-body/70">NMID</span>
                    <strong className="font-mono text-brand-text-body">ID1026649876616</strong>
                  </div>
                  <div className="pt-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                        Total Bayar
                      </span>
                      <span className="font-serif text-xl font-bold text-brand-text">
                        Rp {finalTotal.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCopyText(String(Math.round(finalTotal)), 'Nominal tagihan')}
                      icon={<Copy className="w-3.5 h-3.5" />}
                    >
                      Salin Nominal
                    </Button>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-brand-soft/70 text-[11px] text-brand-text-body/80 leading-relaxed">
                  Scan kode QRIS di samping menggunakan aplikasi pembayaran atau mobile banking berlogo QRIS, lalu unggah bukti bayar di bawah ini agar langsung diverifikasi Admin.
                </div>
              </div>
            </div>
          ) : (
            /* Bank BRI Transfer Detail Card inside Modal */
            <div className="p-5 bg-brand-soft rounded-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00529C] bg-[#E8F1FA] px-2.5 py-0.5 rounded-full">
                    <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                    Bank {bankAccount.bank}
                  </span>
                  <p className="font-mono text-xl sm:text-2xl font-bold text-brand-text tracking-wider pt-1">
                    {bankAccount.number}
                  </p>
                  <p className="text-xs text-brand-text-body">
                    Atas Nama: <strong className="text-brand-text">{bankAccount.holder}</strong>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    handleCopyText(bankAccount.number.replace(/\s+/g, ''), 'Nomor rekening BRI')
                  }
                  icon={<Copy className="w-3.5 h-3.5" />}
                >
                  Salin No. Rek
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl shadow-sm">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                    Nominal Transfer Persis
                  </span>
                  <span className="font-serif text-2xl font-bold text-brand-text">
                    Rp {finalTotal.toLocaleString('id-ID')}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleCopyText(String(Math.round(finalTotal)), 'Nominal transfer')}
                  icon={<Copy className="w-3.5 h-3.5" />}
                >
                  Salin Nominal
                </Button>
              </div>
            </div>
          )}

          {/* Upload Bukti Pembayaran inside Modal */}
          <div>
            <label
              htmlFor="modal-payment-proof"
              className="block text-[11px] font-bold uppercase tracking-wider text-brand-text-body mb-2"
            >
              Unggah Bukti Pembayaran <span className="text-[#C5221F]">*</span>{' '}
              <span className="normal-case font-semibold text-brand-text">(Wajib sebelum buat pesanan)</span>
            </label>

            {proofPreviewUrl ? (
              <div className="bg-brand-soft rounded-2xl p-3 flex items-center gap-4">
                <img
                  src={proofPreviewUrl}
                  alt="Pratinjau Bukti Pembayaran"
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-white shadow-sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-brand-text flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-[#137333] shrink-0" aria-hidden="true" />
                    Bukti Pembayaran Siap Dikirim
                  </p>
                  <p className="text-[11px] text-brand-text-body/70 truncate mt-0.5">
                    {proofFile?.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveProof}
                  aria-label="Hapus bukti pembayaran"
                  className="w-9 h-9 rounded-xl bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="relative bg-brand-soft hover:bg-brand-coral-soft/40 border border-dashed border-brand-text/30 rounded-2xl p-4 text-center transition-colors cursor-pointer">
                <input
                  id="modal-payment-proof"
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleProofFileChange}
                  disabled={isTimerExpired}
                  className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white text-brand-text flex items-center justify-center shrink-0 shadow-sm">
                    <Upload className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-bold text-brand-text">
                      {isQrisSelected
                        ? 'Pilih Screenshot Bukti Bayar QRIS'
                        : 'Pilih Foto / Screenshot Bukti Transfer BRI'}
                    </p>
                    <p className="text-[11px] text-brand-text-body/70">
                      JPG, PNG, atau WebP (maks. 10 MB). Wajib diunggah terlebih dahulu agar pesanan dapat dibuat.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!proofFile && !isTimerExpired && (
            <p
              data-testid="payment-proof-required-hint"
              className="text-[11px] font-semibold text-[#B06000] bg-[#FEF7E0] px-3.5 py-2.5 rounded-xl"
            >
              Silakan selesaikan pembayaran dan unggah bukti pembayaran terlebih dahulu agar tombol buat pesanan aktif.
            </p>
          )}

          {/* Modal Action Footer */}
          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            <Button
              type="button"
              variant="soft"
              size="md"
              onClick={() => setPaymentModalOpen(false)}
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              Ubah Metode
            </Button>
            <Button
              type="button"
              size="md"
              data-testid="confirm-checkout-btn"
              onClick={handleConfirmCheckout}
              isLoading={isSubmitting}
              disabled={isTimerExpired || !proofFile}
              className="w-full sm:flex-1"
              icon={<CheckCircle className="w-4 h-4" />}
            >
              {proofFile
                ? isQrisSelected
                  ? 'Konfirmasi QRIS & Buat Pesanan'
                  : 'Konfirmasi Transfer & Buat Pesanan'
                : 'Unggah Bukti Bayar untuk Buat Pesanan'}
            </Button>
          </div>

          <div className="text-center pt-1">
            <a
              href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                `Halo ZGlowra, saya ingin konfirmasi pembayaran pesanan senilai Rp ${finalTotal.toLocaleString('id-ID')}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-text-body/75 hover:text-brand-text transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" aria-hidden="true" />
              Butuh bantuan? Hubungi WhatsApp 08139746331
            </a>
          </div>
        </div>
      </Modal>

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
