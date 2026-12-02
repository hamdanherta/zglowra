import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Copy,
  Upload,
  Clock,
  CheckCircle,
  QrCode,
  Download,
  Maximize2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import { toast } from 'sonner';

const QRIS_CHANNELS = [
  'QRIS Umum',
  'GoPay',
  'DANA',
  'OVO',
  'ShopeePay',
  'Mobile Banking',
];

const formatRemaining = (totalSeconds: number) => {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const PaymentInstructionPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { token } = useAuth();
  const navigate = useNavigate();

  const [order, setOrder] = useState<any>(null);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [selectedBank, setSelectedBank] = useState('QRIS');
  const [qrisChannel, setQrisChannel] = useState('QRIS Umum');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);

  useEffect(() => {
    if (!token) {
      navigate('/masuk');
      return;
    }

    // Load order
    fetch(`/api/customer/orders/${code}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.order) {
          setOrder(d.order);
          const method = String(d.order.payment_method || '');
          if (method.toUpperCase().includes('QRIS')) {
            setSelectedBank('QRIS');
          } else if (method.includes('Mandiri')) {
            setSelectedBank('Mandiri');
          } else if (method.includes('BRI')) {
            setSelectedBank('BRI');
          } else if (method.includes('BCA')) {
            setSelectedBank('BCA');
          }

          if (d.order.expired_at) {
            const diff = Math.floor((new Date(d.order.expired_at).getTime() - Date.now()) / 1000);
            setSecondsLeft(Math.max(0, diff));
          }
        } else {
          toast.error('Pesanan tidak ditemukan');
          navigate('/akun/pesanan');
        }
      })
      .finally(() => setLoading(false));

    // Load store bank accounts
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.settings?.bank_accounts) {
          setBankAccounts(d.settings.bank_accounts);
        }
      });
  }, [code, token, navigate]);

  // Countdown timer synced with order.expired_at
  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleCopy = (text: string, label = 'Nomor rekening') => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} berhasil disalin!`);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Ukuran file maksimal 10MB.');
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setProofFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleUploadPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile) {
      toast.error('Silakan pilih foto bukti pembayaran Anda.');
      return;
    }

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('proof', proofFile);
      const paymentLabel =
        selectedBank === 'QRIS'
          ? qrisChannel === 'QRIS Umum'
            ? 'QRIS'
            : `QRIS - ${qrisChannel}`
          : selectedBank;
      formData.append('bank', paymentLabel);
      formData.append('amount', String(order.total));

      const res = await fetch(`/api/customer/orders/${order.code}/payment`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Bukti pembayaran berhasil diunggah!');
        navigate(`/akun/pesanan/${order.code}`);
      } else {
        toast.error(data.message || 'Gagal mengunggah bukti');
      }
    } catch {
      toast.error('Terjadi kesalahan jaringan.');
    } finally {
      setIsUploading(false);
    }
  };

  if (loading || !order) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-20 text-center">
        <p className="text-brand-text-body font-medium">Memuat instruksi pembayaran...</p>
      </div>
    );
  }

  const defaultBanks = bankAccounts.length > 0 ? bankAccounts : [
    { bank: 'BCA', number: '8210987654', holder: 'PT ZFREE GLOW NUSANTARA' },
    { bank: 'Mandiri', number: '1370098765432', holder: 'PT ZFREE GLOW NUSANTARA' },
    { bank: 'BRI', number: '034101009876530', holder: 'PT ZFREE GLOW NUSANTARA' },
  ];

  const isQris = selectedBank === 'QRIS';
  const isExpired = secondsLeft !== null && secondsLeft <= 0 && order.status === 'Menunggu Pembayaran';
  const currentBank = defaultBanks.find((b) => b.bank === selectedBank) || defaultBanks[0];

  return (
    <div className="max-w-[860px] mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-full bg-brand-coral-soft text-brand-text flex items-center justify-center mx-auto mb-4">
          {isQris ? <QrCode className="w-8 h-8" aria-hidden="true" /> : <Clock className="w-8 h-8" aria-hidden="true" />}
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-text tracking-tight">
          {isQris ? 'Instruksi Pembayaran QRIS' : 'Instruksi Pembayaran Transfer'}
        </h1>
        <p className="text-sm text-brand-text-body mt-2">
          Pesanan <strong>{order.code}</strong> berhasil dibuat. Selesaikan pembayaran sebelum batas waktu berakhir.
        </p>

        {/* Live Countdown Badge */}
        {secondsLeft !== null && (
          <div
            className={`inline-flex items-center gap-2.5 mt-4 px-5 py-2.5 rounded-full text-xs font-bold ${
              isExpired
                ? 'bg-[#FCE8E6] text-[#C5221F]'
                : secondsLeft <= 120
                  ? 'bg-[#FEF7E0] text-[#B06000]'
                  : 'bg-brand-soft text-brand-text'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>{isExpired ? 'Batas Waktu Pembayaran Berakhir' : 'Sisa Waktu Pembayaran:'}</span>
            {!isExpired && (
              <span className="font-mono text-sm tracking-wider">{formatRemaining(secondsLeft)}</span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-6">
        {/* Total Box */}
        <Card className="p-6 text-center bg-brand-soft">
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-text-body/70">
            Total yang Harus Dibayar
          </span>
          <div className="font-serif text-3xl sm:text-4xl font-bold text-brand-text mt-1">
            Rp {parseFloat(order.total).toLocaleString('id-ID')}
          </div>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleCopy(String(Math.round(parseFloat(order.total))), 'Nominal tagihan')}
              icon={<Copy className="w-3.5 h-3.5" />}
            >
              Salin Nominal
            </Button>
          </div>
          <p className="text-xs text-brand-gold font-bold mt-2">
            Mohon bayar sesuai nominal persis hingga digit terakhir
          </p>
        </Card>

        {/* Payment Method Tabs: QRIS + Bank Transfer */}
        <Card className="p-6">
          <h2 className="font-serif text-xl font-bold text-brand-text mb-4">
            Pilih Metode Pembayaran
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
            <button
              type="button"
              onClick={() => setSelectedBank('QRIS')}
              className={`py-3 px-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                isQris
                  ? 'bg-brand-text text-white shadow-button'
                  : 'bg-brand-soft text-brand-text-body hover:bg-brand-coral-soft'
              }`}
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              QRIS
            </button>
            {defaultBanks.map((b) => (
              <button
                type="button"
                key={b.bank}
                onClick={() => setSelectedBank(b.bank)}
                className={`py-3 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                  selectedBank === b.bank
                    ? 'bg-brand-text text-white shadow-button'
                    : 'bg-brand-soft text-brand-text-body hover:bg-brand-coral-soft'
                }`}
              >
                {b.bank}
              </button>
            ))}
          </div>

          {isQris ? (
            <div className="p-5 bg-brand-soft rounded-2xl grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 bg-white p-3 rounded-2xl shadow-sm text-center">
                <img
                  src="/qris-zfree-glow.jpg"
                  alt="QRIS Zfree_glow Pakaian NMID ID1026649876616"
                  width={240}
                  height={330}
                  className="w-full max-w-[220px] mx-auto rounded-xl object-contain"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQrisZoomOpen(true)}
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Perbesar
                  </button>
                  <a
                    href="/qris-zfree-glow.jpg"
                    download="QRIS-Zfree-Glow.jpg"
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Unduh
                  </a>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-4">
                <div className="bg-white p-4 rounded-2xl shadow-sm space-y-1.5 text-xs">
                  <p className="text-brand-text-body/70">
                    Merchant: <strong className="text-brand-text">Zfree_glow, Pakaian</strong>
                  </p>
                  <p className="text-brand-text-body/70">
                    NMID: <strong className="font-mono text-brand-text-body">ID1026649876616</strong>
                  </p>
                  <p className="text-brand-text-body/70">
                    Mendukung: <strong>GoPay, DANA, OVO, ShopeePay, BCA, Mandiri, BRI, BNI, dll.</strong>
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-brand-text-body mb-2">
                    Aplikasi Pembayaran QRIS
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
              </div>
            </div>
          ) : (
            <div className="p-5 bg-brand-soft rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-brand-text-body/60 font-semibold uppercase">Nomor Rekening {currentBank.bank}</p>
                <p className="font-mono text-2xl font-bold text-brand-text tracking-wider mt-0.5">
                  {currentBank.number}
                </p>
                <p className="text-xs text-brand-text-body font-medium mt-1">
                  Atas Nama: <strong>{currentBank.holder}</strong>
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleCopy(currentBank.number)}
                icon={<Copy className="w-4 h-4" />}
              >
                Salin Nomor
              </Button>
            </div>
          )}
        </Card>

        {/* Upload Proof Form */}
        <Card className="p-6">
          <h2 className="font-serif text-xl font-bold text-brand-text mb-2">
            {isQris ? 'Unggah Bukti Pembayaran QRIS' : 'Unggah Bukti Transfer'}
          </h2>
          <p className="text-xs text-brand-text-body/70 mb-6">
            Format file: JPG, PNG, atau WebP (Maksimal 10 MB). Data pembayaran akan langsung masuk ke antrean verifikasi Admin.
          </p>

          {isExpired ? (
            <div className="p-5 rounded-2xl bg-[#FCE8E6] text-[#C5221F] flex items-center gap-3 text-xs font-semibold">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Batas waktu pembayaran untuk pesanan ini telah habis. Silakan buat pesanan baru.</span>
            </div>
          ) : (
            <form onSubmit={handleUploadPayment} className="space-y-6">
              {/* Dropzone */}
              <div className="relative bg-brand-soft hover:bg-brand-coral-soft/50 shadow-inner rounded-[28px] p-6 text-center transition-colors flex flex-col items-center justify-center cursor-pointer">
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />

                {previewUrl ? (
                  <div className="flex flex-col items-center gap-3">
                    <img
                      src={previewUrl}
                      alt="Preview Bukti Pembayaran"
                      className="max-h-56 rounded-2xl object-contain shadow-sm"
                    />
                    <span className="text-xs font-bold text-brand-text">
                      Klik untuk mengganti foto bukti
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-14 h-14 rounded-full bg-brand-soft text-brand-text flex items-center justify-center">
                      <Upload className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-bold text-brand-text mt-1">
                      {isQris
                        ? 'Pilih atau Seret Screenshot Bukti QRIS ke Sini'
                        : 'Pilih atau Seret Foto Bukti Transfer ke Sini'}
                    </p>
                    <p className="text-xs text-brand-text-body/60">
                      Mendukung kamera HP langsung atau galeri foto
                    </p>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                isLoading={isUploading}
                disabled={!proofFile}
                className="w-full"
                icon={<CheckCircle className="w-5 h-5" />}
              >
                Kirim Bukti Pembayaran ke Admin
              </Button>
            </form>
          )}

          <div className="mt-6 text-center">
            <Link
              to={`/akun/pesanan/${order.code}`}
              className="text-xs font-semibold text-brand-text hover:underline"
            >
              Nanti Saja / Lihat Status Pesanan Saya &rarr;
            </Link>
          </div>
        </Card>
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
    </div>
  );
};

export default PaymentInstructionPage;
