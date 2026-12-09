import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, LogIn, User, ShieldCheck, Truck, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { toast } from 'sonner';

interface DemoAccount {
  id: 'customer' | 'admin' | 'supplier';
  roleLabel: string;
  name: string;
  email: string;
  password: string;
  description: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'customer',
    roleLabel: 'Pelanggan',
    name: 'Zahra Putri',
    email: 'pelanggan@zglowra.com',
    password: 'password123',
    description: 'Belanja, checkout, dan konsultasi kulit',
  },
  {
    id: 'admin',
    roleLabel: 'Admin',
    name: 'Administrator ZGlowra',
    email: 'admin@zglowra.com',
    password: 'password123',
    description: 'Kelola produk, pesanan, verifikasi, dan PO',
  },
  {
    id: 'supplier',
    roleLabel: 'Supplier',
    name: 'Budi Santoso',
    email: 'supplier1@zglowra.com',
    password: 'password123',
    description: 'Konfirmasi PO, stok pasok, dan pengiriman',
  },
];

const getPostLoginPath = (role: string, queryRedirect: string): string => {
  if (role === 'admin') {
    return queryRedirect.startsWith('/admin') ? queryRedirect : '/admin';
  }
  if (role === 'supplier') {
    return queryRedirect.startsWith('/supplier') ? queryRedirect : '/supplier';
  }
  const isSafeCustomerRedirect =
    queryRedirect.startsWith('/') &&
    !queryRedirect.startsWith('//') &&
    !queryRedirect.startsWith('/admin') &&
    !queryRedirect.startsWith('/supplier') &&
    !queryRedirect.startsWith('/masuk') &&
    !queryRedirect.startsWith('/daftar');
  return isSafeCustomerRedirect ? queryRedirect : '/';
};

export const LoginPage: React.FC = () => {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const queryRedirect = new URLSearchParams(location.search).get('redirect') || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white rounded-card shadow-card p-8 space-y-4 animate-pulse">
          <div className="h-6 w-40 bg-brand-soft rounded-lg" />
          <div className="h-4 w-64 bg-brand-soft rounded-lg" />
          <div className="h-11 w-full bg-brand-soft rounded-xl" />
          <div className="h-11 w-full bg-brand-soft rounded-xl" />
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to={getPostLoginPath(user.role, queryRedirect)} replace />;
  }

  const performLogin = async (loginEmail: string, loginPassword: string, demoId?: string) => {
    if (!loginEmail || !loginPassword) {
      toast.error('Email dan kata sandi wajib diisi');
      return;
    }

    try {
      setIsLoading(true);
      if (demoId) setActiveDemoId(demoId);

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();

      if (data.success && data.token && data.user) {
        login(data.user, data.token);
        toast.success(data.message || 'Berhasil masuk!');
        navigate(getPostLoginPath(data.user.role, queryRedirect), { replace: true });
      } else {
        toast.error(data.message || 'Email atau kata sandi salah');
      }
    } catch {
      toast.error('Gagal terhubung ke server');
    } finally {
      setIsLoading(false);
      setActiveDemoId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleDemoQuickLogin = async (account: DemoAccount) => {
    if (isLoading) return;
    setEmail(account.email);
    setPassword(account.password);
    await performLogin(account.email, account.password, account.id);
  };

  const renderDemoIcon = (id: DemoAccount['id']) => {
    if (id === 'admin') return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    if (id === 'supplier') return <Truck className="w-4 h-4" aria-hidden="true" />;
    return <User className="w-4 h-4" aria-hidden="true" />;
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-4xl bg-white rounded-card shadow-card-hover overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Mobile Brand + Hero Visual Header */}
        <div className="flex lg:hidden items-center justify-between gap-4 bg-gradient-to-br from-brand-coral-soft to-brand-soft px-6 py-5">
          <div className="min-w-0">
            <Link to="/" className="inline-flex items-center gap-2 mb-2">
              <img src="/logo.png" alt="Logo ZGlowra" width={32} height={32} className="w-8 h-8 rounded-xl" />
              <span className="font-serif text-lg font-bold text-brand-text">
                <span className="text-brand-gold">Z</span>Glowra
              </span>
            </Link>
            <p className="font-serif text-base font-bold text-brand-text leading-snug tracking-tight">
              Kemewahan Perawatan Kulit Alami
            </p>
            <p className="text-[11px] text-brand-text-body/80 mt-1">
              Terdaftar Resmi BPOM RI.
            </p>
          </div>
          <img
            src="/hero-welcome.webp"
            alt="Koleksi Perawatan Kulit Zfree Glow"
            width={849}
            height={1024}
            loading="eager"
            decoding="async"
            className="w-24 sm:w-28 h-auto object-contain shrink-0 select-none drop-shadow-[0_10px_18px_rgba(176,75,78,0.18)]"
          />
        </div>

        {/* Left Visual Column (Desktop) */}
        <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-brand-coral-soft to-brand-soft p-9 flex-col justify-between text-left">
          <Link to="/" className="flex items-center gap-3">
            <img src="/logo.png" alt="Logo ZGlowra" width={40} height={40} className="w-10 h-10 rounded-xl" />
            <span className="font-serif text-2xl font-bold text-brand-text">
              <span className="text-brand-gold">Z</span>Glowra
            </span>
          </Link>

          <div className="flex justify-center my-4">
            <img
              src="/hero-welcome.webp"
              alt="Koleksi Perawatan Kulit Zfree Glow"
              width={849}
              height={1024}
              loading="eager"
              decoding="async"
              className="w-full max-w-[215px] h-auto object-contain select-none drop-shadow-[0_14px_24px_rgba(176,75,78,0.18)]"
            />
          </div>

          <div>
            <h2 className="font-serif text-2xl font-bold text-brand-text leading-snug tracking-tight">
              Kemewahan Perawatan Kulit Alami
            </h2>
            <div className="w-12 h-1 bg-brand-gold rounded-full my-2.5" />
            <p className="text-xs text-brand-text-body leading-relaxed">
              Masuk ke akun Anda untuk mengelola pesanan, melihat status pengiriman, serta menikmati konsultasi kulit resmi dari Zfree Glow.
            </p>
          </div>

          <p className="text-[11px] text-brand-text-body/70 mt-4">
            &copy; 2026 ZGlowra. Terdaftar Resmi BPOM RI.
          </p>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="mb-6">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-text tracking-tight">
              Masuk ke Akun Anda
            </h1>
            <p className="text-xs text-brand-text-body/80 mt-1">
              Masukkan email dan kata sandi, atau pilih langsung akun demo di bawah.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              type="email"
              label="Alamat Email"
              placeholder="nama@email.com"
              icon={<Mail className="w-4 h-4" />}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              required
            />

            <Input
              type="password"
              label="Kata Sandi"
              placeholder="••••••••"
              icon={<Lock className="w-4 h-4" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              required
            />

            <Button
              type="submit"
              size="lg"
              isLoading={isLoading && !activeDemoId}
              disabled={isLoading}
              className="w-full mt-2"
              icon={<LogIn className="w-5 h-5" />}
            >
              Masuk Sekarang
            </Button>
          </form>

          {/* Quick Demo Account Selector */}
          <div className="mt-6 pt-5 border-t border-brand-coral-soft/60">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-text">
                Pilih Cepat Akun Demo
              </p>
              <span className="text-[11px] text-brand-text-body/75">
                Klik untuk langsung masuk
              </span>
            </div>

            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map((account) => {
                const isThisLoading = activeDemoId === account.id;
                return (
                  <button
                    key={account.id}
                    type="button"
                    data-testid={`demo-login-${account.id}`}
                    onClick={() => handleDemoQuickLogin(account)}
                    disabled={isLoading}
                    className="w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl bg-brand-soft/80 border border-brand-coral-soft/80 hover:bg-brand-coral-soft/75 hover:border-brand-text/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-white text-brand-text shadow-sm flex items-center justify-center shrink-0">
                        {isThisLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          renderDemoIcon(account.id)
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-brand-text">
                            {account.roleLabel}
                          </span>
                          <span className="text-[11px] text-brand-text-body/80 truncate">
                            ({account.email})
                          </span>
                        </div>
                        <p className="text-[11px] text-brand-text-body/75 truncate">
                          {account.description}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 text-[11px] font-bold px-3 py-1.5 rounded-xl bg-white text-brand-text border border-brand-coral-soft">
                      {isThisLoading ? 'Masuk...' : 'Masuk'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-brand-text-body">
            Belum memiliki akun ZGlowra?{' '}
            <Link to="/daftar" className="font-bold text-brand-text hover:underline">
              Daftar Sekarang &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
