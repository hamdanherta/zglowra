import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Copy,
  CheckCircle,
  QrCode,
  Landmark,
  Maximize2,
  Download,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { toast } from 'sonner';

export interface AutoPaymentInstruction {
  channel: string;
  channel_label: string;
  type: 'qris' | 'va' | 'echannel';
  bank_name: string;
  amount: number;
  qr_url?: string | null;
  qr_string?: string | null;
  va_number?: string | null;
  biller_code?: string | null;
  bill_key?: string | null;
  expiry_time?: string | null;
  reference_id?: string | null;
}

interface AutoPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderCode: string;
  instruction: AutoPaymentInstruction | null;
  token: string | null;
  onPaidSuccess?: () => void;
  onViewOrder?: () => void;
}

const formatCountdown = (totalSeconds: number) => {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const AutoPaymentModal: React.FC<AutoPaymentModalProps> = ({
  isOpen,
  onClose,
  orderCode,
  instruction,
  token,
  onPaidSuccess,
  onViewOrder,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [initialDuration, setInitialDuration] = useState<number>(15 * 60);
  const [isChecking, setIsChecking] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  // Sync countdown when modal opens or instruction changes
  useEffect(() => {
    if (!isOpen || !instruction) return;
    setIsPaid(false);
    setIsCancelled(false);

    const defaultDur = instruction.type === 'qris' ? 15 * 60 : 24 * 60 * 60;
    setInitialDuration(defaultDur);

    if (instruction.expiry_time) {
      const diff = Math.floor((new Date(instruction.expiry_time).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, diff));
    } else {
      setSecondsLeft(defaultDur);
    }
  }, [isOpen, instruction]);

  // Countdown tick
  useEffect(() => {
    if (!isOpen || isPaid || isCancelled || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, isPaid, isCancelled, secondsLeft]);

  const checkPaymentStatus = useCallback(
    async (silent = false) => {
      if (!orderCode || !token || isPaid) return;
      try {
        if (!silent) setIsChecking(true);
        const res = await fetch(`/api/customer/orders/${orderCode}/payment/sync`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) {
          if (data.order_status === 'Diproses' || data.order_status === 'Dikirim' || data.order_status === 'Selesai') {
            setIsPaid(true);
            toast.success('Pembayaran berhasil terkonfirmasi! Pesanan Anda segera disiapkan.');
            onPaidSuccess?.();
          } else if (data.order_status === 'Dibatalkan') {
            setIsCancelled(true);
            if (!silent) toast.error(data.message || 'Batas waktu pembayaran telah berakhir.');
          } else if (!silent) {
            toast.info(data.message || 'Menunggu pembayaran masuk. Silakan selesaikan pembayaran.');
          }
        } else if (!silent) {
          toast.error(data.message || 'Gagal memeriksa status pembayaran.');
        }
      } catch {
        if (!silent) toast.error('Gagal memeriksa status pembayaran.');
      } finally {
        if (!silent) setIsChecking(false);
      }
    },
    [orderCode, token, isPaid, onPaidSuccess]
  );

  // Quiet background polling every 6 seconds while modal is open
  useEffect(() => {
    if (!isOpen || isPaid || isCancelled || !orderCode || !token) return;
    const poll = setInterval(() => {
      checkPaymentStatus(true);
    }, 6000);
    return () => clearInterval(poll);
  }, [isOpen, isPaid, isCancelled, orderCode, token, checkPaymentStatus]);

  if (!instruction) return null;

  const isExpired = !isPaid && (isCancelled || secondsLeft <= 0);
  const isWarning = !isPaid && !isExpired && secondsLeft <= 120;
  const progressPercent = isPaid
    ? 100
    : Math.min(100, Math.max(0, Math.round((secondsLeft / Math.max(1, initialDuration)) * 100)));

  const handleCopy = (value: string, label: string) => {
    navigator.clipboard.writeText(value);
    toast.success(`${label} berhasil disalin!`);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={isPaid ? 'Pembayaran Berhasil' : instruction.channel_label}
        maxWidth="lg"
      >
        <div className="space-y-5">
          {isPaid ? (
            <div className="p-6 rounded-2xl bg-[#E6F4EA] text-[#137333] text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-white text-[#137333] flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle className="w-8 h-8" aria-hidden="true" />
              </div>
              <h4 className="font-serif text-2xl font-bold tracking-tight">
                Pembayaran Diterima
              </h4>
              <p className="text-xs leading-relaxed max-w-md mx-auto">
                Pesanan <strong className="font-mono">{orderCode}</strong> senilai{' '}
                <strong>Rp {Number(instruction.amount).toLocaleString('id-ID')}</strong> telah terkonfirmasi otomatis melalui{' '}
                <strong>{instruction.channel_label}</strong> dan langsung diproses oleh tim ZGlowra.
              </p>
              <div className="pt-2">
                <Button
                  type="button"
                  size="md"
                  onClick={onViewOrder || onClose}
                  icon={<ArrowRight className="w-4 h-4" />}
                >
                  Lihat Detail Pesanan
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Countdown Banner */}
              <div
                className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isExpired
                    ? 'bg-[#FCE8E6] text-[#C5221F]'
                    : isWarning
                      ? 'bg-[#FEF7E0] text-[#B06000]'
                      : 'bg-brand-soft text-brand-text'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
                    {isExpired ? (
                      <AlertCircle className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Clock className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider">
                      {isExpired ? 'Batas Waktu Berakhir' : 'Selesaikan Pembayaran Dalam'}
                    </p>
                    <p className="text-[11px] opacity-80">
                      Kode Pesanan: <strong className="font-mono">{orderCode}</strong>
                    </p>
                  </div>
                </div>
                <span className="font-mono text-2xl font-bold tracking-wider" aria-live="polite">
                  {formatCountdown(secondsLeft)}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-1.5 bg-brand-soft rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    isExpired ? 'bg-[#C5221F]' : isWarning ? 'bg-[#B06000]' : 'bg-brand-text'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Channel Specific Details */}
              {instruction.type === 'qris' && instruction.qr_url ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {/* Dynamic QR Card */}
                  <div className="md:col-span-5 bg-brand-soft rounded-2xl p-3.5 text-center">
                    <div className="bg-white rounded-2xl p-3 shadow-sm">
                      <img
                        src={instruction.qr_url}
                        alt={`Kode QRIS Pesanan ${orderCode}`}
                        width={240}
                        height={240}
                        className={`w-full max-w-[220px] aspect-square mx-auto rounded-xl object-contain ${
                          isExpired ? 'opacity-40 grayscale' : ''
                        }`}
                      />
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setZoomOpen(true)}
                        className="flex-1 min-h-[40px] px-2.5 py-2 rounded-xl bg-white hover:bg-brand-coral-soft text-brand-text text-[11px] font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Perbesar
                      </button>
                      <a
                        href={instruction.qr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={`QRIS-${orderCode}.png`}
                        className="flex-1 min-h-[40px] px-2.5 py-2 rounded-xl bg-white hover:bg-brand-coral-soft text-brand-text text-[11px] font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Unduh QR
                      </a>
                    </div>
                  </div>

                  {/* Nominal + Steps */}
                  <div className="md:col-span-7 space-y-4">
                    <div className="bg-brand-soft rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                            Total Tagihan
                          </span>
                          <span className="font-serif text-2xl font-bold text-brand-text">
                            Rp {Number(instruction.amount).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCopy(String(Math.round(instruction.amount)), 'Nominal tagihan')}
                          icon={<Copy className="w-3.5 h-3.5" />}
                        >
                          Salin
                        </Button>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-brand-coral-soft">
                        <span className="text-brand-text-body/70">Merchant</span>
                        <strong className="text-brand-text">ZGlowra Official</strong>
                      </div>
                    </div>

                    <div className="bg-brand-soft/70 rounded-2xl p-4 space-y-2 text-xs text-brand-text-body">
                      <p className="font-bold text-brand-text flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-brand-gold" aria-hidden="true" />
                        Cara Membayar dengan QRIS
                      </p>
                      <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed text-brand-text-body/85">
                        <li>Buka aplikasi e-wallet atau mobile banking yang mendukung QRIS.</li>
                        <li>Scan kode QR di samping atau unggah gambar QR yang telah diunduh.</li>
                        <li>Periksa nominal pembayaran lalu konfirmasi, status pesanan akan terverifikasi otomatis.</li>
                      </ol>
                    </div>
                  </div>
                </div>
              ) : instruction.type === 'echannel' ? (
                /* Mandiri Bill Payment */
                <div className="p-5 bg-brand-soft rounded-2xl space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-text bg-white px-3 py-1 rounded-full shadow-sm">
                      <Landmark className="w-3.5 h-3.5 text-brand-gold" aria-hidden="true" />
                      {instruction.channel_label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white p-4 rounded-2xl shadow-sm flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                          Kode Perusahaan
                        </span>
                        <p className="font-mono text-xl font-bold text-brand-text tracking-wider mt-0.5">
                          {instruction.biller_code || '-'}
                        </p>
                      </div>
                      {instruction.biller_code && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCopy(instruction.biller_code!, 'Kode perusahaan')}
                          icon={<Copy className="w-3.5 h-3.5" />}
                        >
                          Salin
                        </Button>
                      )}
                    </div>

                    <div className="bg-white p-4 rounded-2xl shadow-sm flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                          Kode Bayar
                        </span>
                        <p className="font-mono text-xl font-bold text-brand-text tracking-wider mt-0.5">
                          {instruction.bill_key || '-'}
                        </p>
                      </div>
                      {instruction.bill_key && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCopy(instruction.bill_key!, 'Kode bayar')}
                          icon={<Copy className="w-3.5 h-3.5" />}
                        >
                          Salin
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                        Total Tagihan
                      </span>
                      <span className="font-serif text-2xl font-bold text-brand-text">
                        Rp {Number(instruction.amount).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCopy(String(Math.round(instruction.amount)), 'Nominal tagihan')}
                      icon={<Copy className="w-3.5 h-3.5" />}
                    >
                      Salin Nominal
                    </Button>
                  </div>

                  <p className="text-[11px] text-brand-text-body/80 leading-relaxed">
                    Buka aplikasi Livin&apos; by Mandiri, pilih menu Bayar / Multipayment, masukkan Kode Perusahaan dan Kode Bayar di atas, lalu konfirmasi pembayaran.
                  </p>
                </div>
              ) : (
                /* Virtual Account BCA / BRI / BNI */
                <div className="p-5 bg-brand-soft rounded-2xl space-y-4">
                  <div className="bg-white p-4 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-text bg-brand-coral-soft px-2.5 py-0.5 rounded-full">
                        <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                        {instruction.channel_label}
                      </span>
                      <p className="font-mono text-xl sm:text-2xl font-bold text-brand-text tracking-wider pt-1 break-all">
                        {instruction.va_number || '-'}
                      </p>
                      <p className="text-xs text-brand-text-body/75">
                        Penerima: <strong className="text-brand-text">ZGlowra Official</strong>
                      </p>
                    </div>
                    {instruction.va_number && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopy(instruction.va_number!, `Nomor ${instruction.channel_label}`)}
                        icon={<Copy className="w-3.5 h-3.5" />}
                      >
                        Salin No. VA
                      </Button>
                    )}
                  </div>

                  <div className="bg-white p-4 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text-body/60 block">
                        Total Tagihan
                      </span>
                      <span className="font-serif text-2xl font-bold text-brand-text">
                        Rp {Number(instruction.amount).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCopy(String(Math.round(instruction.amount)), 'Nominal tagihan')}
                      icon={<Copy className="w-3.5 h-3.5" />}
                    >
                      Salin Nominal
                    </Button>
                  </div>

                  <p className="text-[11px] text-brand-text-body/80 leading-relaxed">
                    Transfer melalui mobile banking atau ATM {instruction.bank_name} ke nomor Virtual Account di atas. Pembayaran akan diverifikasi otomatis tanpa perlu mengunggah bukti transfer.
                  </p>
                </div>
              )}

              {/* Automatic verification hint */}
              <div className="p-3 rounded-xl bg-brand-soft text-[11px] text-brand-text-body/80 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-gold shrink-0" aria-hidden="true" />
                <span>
                  Status pembayaran dicek otomatis setiap beberapa detik. Anda juga dapat menekan tombol di bawah setelah selesai membayar.
                </span>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="soft"
                  size="md"
                  onClick={onViewOrder || onClose}
                  className="w-full sm:w-auto"
                >
                  Lihat Detail Pesanan
                </Button>
                <Button
                  type="button"
                  size="md"
                  isLoading={isChecking}
                  disabled={isExpired}
                  onClick={() => checkPaymentStatus(false)}
                  className="w-full sm:flex-1"
                  icon={<RefreshCw className="w-4 h-4" />}
                >
                  Saya Sudah Bayar (Cek Status)
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* QRIS Zoom Modal */}
      {instruction.qr_url && (
        <Modal
          isOpen={zoomOpen}
          onClose={() => setZoomOpen(false)}
          title="Kode QRIS Pembayaran"
          maxWidth="md"
        >
          <div className="text-center space-y-4">
            <img
              src={instruction.qr_url}
              alt={`Perbesar Kode QRIS Pesanan ${orderCode}`}
              width={360}
              height={360}
              className="w-full max-w-[340px] aspect-square object-contain rounded-2xl mx-auto bg-white p-2 shadow-sm"
            />
            <div className="p-3 bg-brand-soft rounded-2xl text-xs text-brand-text-body">
              <p className="font-bold text-brand-text">
                Total Tagihan: Rp {Number(instruction.amount).toLocaleString('id-ID')}
              </p>
              <p className="font-mono text-[11px] mt-0.5">{orderCode}</p>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};

export default AutoPaymentModal;
