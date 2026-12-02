import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingBag,
  Heart,
  User,
  Search,
  Menu,
  X,
  LogOut,
  Package,
  Bell,
  MessageSquareHeart,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { toast } from 'sonner';

export const Navbar: React.FC = () => {
  const { user, token, logout, isAdmin, isSupplier } = useAuth();
  const { cartCount } = useCart();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<any>(null);
  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const initialNotifLoadedRef = useRef(false);

  const navigate = useNavigate();
  const location = useLocation();

  const fetchNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetch('/api/customer/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        const list = data.notifications || [];
        setNotifications(list);
        setUnreadCount(data.unreadCount || 0);

        // Trigger toast automatically when a brand-new unread consultation reply arrives
        if (initialNotifLoadedRef.current) {
          for (const n of list) {
            if (!n.is_read && !seenNotifIdsRef.current.has(n.id)) {
              seenNotifIdsRef.current.add(n.id);
              toast.success(n.title, {
                description: n.message,
                action: n.link
                  ? {
                      label: 'Lihat',
                      onClick: () => navigate(n.link),
                    }
                  : undefined,
              });
            }
          }
        } else {
          list.forEach((n: any) => seenNotifIdsRef.current.add(n.id));
          initialNotifLoadedRef.current = true;
        }
      }
    } catch {
      // Silent fallback on background polling
    }
  }, [token, navigate]);

  useEffect(() => {
    initialNotifLoadedRef.current = false;
    seenNotifIdsRef.current = new Set();
    fetchNotifications();
  }, [token, fetchNotifications]);

  // Poll notifications every 15 seconds while logged in
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [token, fetchNotifications]);

  // Refresh notifications when navigating between pages
  useEffect(() => {
    if (token) fetchNotifications();
  }, [location.pathname, token, fetchNotifications]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileDropdownOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  // Close dropdown and drawer when route changes
  useEffect(() => {
    setProfileDropdownOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleMouseEnterProfile = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setProfileDropdownOpen(true);
  };

  const handleMouseLeaveProfile = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setProfileDropdownOpen(false);
    }, 250);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/produk?cari=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleClickNotification = async (notif: any) => {
    if (!notif.is_read && token) {
      try {
        await fetch(`/api/customer/notifications/${notif.id}/read`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: 1 } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {}
    }
    setNotifOpen(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    try {
      await fetch('/api/customer/notifications/read-all', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {}
  };

  const navLinks = [
    { label: 'Beranda', path: '/' },
    { label: 'Katalog Produk', path: '/produk' },
    { label: 'Konsultasi Kulit', path: '/konsultasi' },
    { label: 'Tentang Kami', path: '/tentang' },
    { label: 'Kontak', path: '/kontak' },
  ];

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 bg-white ${
        isScrolled ? 'shadow-card' : ''
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo Brand */}
          <Link to="/" className="flex items-center gap-2 sm:gap-3 select-none group shrink-0">
            <img
              src="/logo.png"
              alt="Logo ZGlowra"
              className="h-10 w-10 sm:h-12 sm:w-12 object-contain rounded-2xl transition-transform group-hover:scale-105"
            />
            <div className="flex flex-col">
              <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-brand-text">
                <span className="text-brand-gold">Z</span>Glowra
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold tracking-widest text-brand-gold uppercase -mt-1">
                Zfree Glow
              </span>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-7">
            {navLinks.map((link) => {
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`text-sm font-semibold transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'text-brand-text font-bold'
                      : 'text-brand-text-body hover:text-brand-text'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Search Box Desktop */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden xl:flex items-center relative w-56"
          >
            <input
              type="text"
              placeholder="Cari body lotion, scrub..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-brand-soft text-brand-text-body placeholder:text-brand-text-body/50 text-xs rounded-full py-2.5 pl-4 pr-10 focus:bg-white focus:shadow-focus-coral outline-none border-none transition-all"
            />
            <button
              type="submit"
              aria-label="Cari produk"
              className="absolute right-3 text-brand-text-body/60 hover:text-brand-text cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          {/* Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Notification Bell (Logged-in users) */}
            {user && (
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setProfileDropdownOpen(false);
                  }}
                  aria-label="Notifikasi saya"
                  aria-expanded={notifOpen}
                  data-testid="navbar-notif-button"
                  className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-brand-soft hover:bg-brand-coral-soft flex items-center justify-center text-brand-text-body hover:text-brand-text transition-colors cursor-pointer"
                  title="Notifikasi"
                >
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span
                      data-testid="navbar-notif-badge"
                      className="absolute -top-1 -right-1 bg-brand-text text-white text-[10px] font-bold h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center shadow-button"
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white rounded-card shadow-card-hover p-4 z-50">
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-serif font-bold text-base text-brand-text">
                        Notifikasi
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-[11px] font-bold text-brand-text hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Tandai Semua Dibaca
                        </button>
                      )}
                    </div>

                    {notifications.length > 0 ? (
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {notifications.map((n) => (
                          <button
                            type="button"
                            key={n.id}
                            onClick={() => handleClickNotification(n)}
                            className={`w-full text-left p-3 rounded-2xl transition-colors cursor-pointer ${
                              n.is_read
                                ? 'bg-brand-soft/50 hover:bg-brand-soft'
                                : 'bg-brand-coral-soft/60 hover:bg-brand-coral-soft'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-brand-text leading-snug">
                                {n.title}
                              </p>
                              {!n.is_read && (
                                <span className="w-2 h-2 rounded-full bg-brand-text shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-[11px] text-brand-text-body/80 mt-1 leading-relaxed">
                              {n.message}
                            </p>
                            <span className="text-[10px] text-brand-text-body/50 block mt-1">
                              {new Date(n.created_at).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-brand-text-body/60">
                        Belum ada notifikasi baru.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Wishlist (desktop/tablet; also in mobile menu) */}
            <Link
              to="/akun/wishlist"
              className="hidden sm:flex w-10 h-10 rounded-full bg-brand-soft hover:bg-brand-coral-soft items-center justify-center text-brand-text-body hover:text-brand-text transition-colors"
              title="Wishlist Saya"
              aria-label="Wishlist Saya"
            >
              <Heart className="w-5 h-5" aria-hidden="true" />
            </Link>

            {/* Cart Icon */}
            <Link
              to="/keranjang"
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-brand-soft hover:bg-brand-coral-soft flex items-center justify-center text-brand-text-body hover:text-brand-text transition-colors"
              title="Keranjang Belanja"
              aria-label="Keranjang Belanja"
            >
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand-text text-white text-[11px] font-bold h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center shadow-button">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* User Profile / Portal Link */}
            {user ? (
              <div
                ref={profileRef}
                className="relative"
                onMouseEnter={handleMouseEnterProfile}
                onMouseLeave={handleMouseLeaveProfile}
              >
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 p-1 sm:pl-2 sm:pr-3 sm:py-1.5 rounded-full bg-brand-soft hover:bg-brand-coral-soft transition-colors cursor-pointer"
                  aria-expanded={profileDropdownOpen}
                >
                  <div className="w-7 h-7 rounded-full bg-brand-text text-white flex items-center justify-center text-xs font-bold">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="hidden sm:inline text-xs font-semibold text-brand-text-body max-w-[100px] truncate">
                    {user.name.split(' ')[0]}
                  </span>
                </button>

                {/* Dropdown Menu Wrapper with 0-gap bridge */}
                <div
                  className={`absolute right-0 top-full pt-2 w-56 z-50 transition-all duration-200 ${
                    profileDropdownOpen
                      ? 'opacity-100 translate-y-0 pointer-events-auto'
                      : 'opacity-0 -translate-y-1 pointer-events-none'
                  }`}
                  onMouseEnter={handleMouseEnterProfile}
                  onMouseLeave={handleMouseLeaveProfile}
                >
                  <div className="bg-white rounded-card shadow-card-hover p-3">
                    <div className="px-3 py-2">
                      <p className="text-xs font-bold text-brand-text truncate">{user.name}</p>
                      <p className="text-[11px] text-brand-text-body/70 truncate">{user.email}</p>
                      <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-coral-soft text-brand-text uppercase">
                        {user.role}
                      </span>
                    </div>

                    <div className="my-1.5 h-px bg-brand-soft" />

                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text rounded-xl"
                      >
                        <Package className="w-4 h-4 text-brand-gold" />
                        Dashboard Admin
                      </Link>
                    )}

                    {isSupplier && (
                      <Link
                        to="/supplier"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text rounded-xl"
                      >
                        <Package className="w-4 h-4 text-brand-gold" />
                        Portal Supplier
                      </Link>
                    )}

                    <Link
                      to="/konsultasi"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text rounded-xl"
                    >
                      <MessageSquareHeart className="w-4 h-4 text-brand-text" />
                      Konsultasi Kulit
                    </Link>

                    <Link
                      to="/akun/pesanan"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text rounded-xl"
                    >
                      <Package className="w-4 h-4" />
                      Pesanan Saya
                    </Link>

                    <Link
                      to="/akun/profil"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text rounded-xl"
                    >
                      <User className="w-4 h-4" />
                      Profil Akun
                    </Link>

                    <div className="my-1.5 h-px bg-brand-soft" />

                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-danger hover:bg-brand-coral-soft rounded-xl transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Keluar (Logout)
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                to="/masuk"
                className="hidden sm:inline-flex items-center justify-center px-6 py-2.5 text-xs font-semibold text-white bg-brand-text rounded-full shadow-button hover:opacity-95 transition-all"
              >
                Masuk / Daftar
              </Link>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              aria-label="Menu navigasi"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-brand-soft flex items-center justify-center text-brand-text-body cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white px-6 pt-2 pb-6 shadow-card transition-all">
          <form onSubmit={handleSearchSubmit} className="mb-4">
            <input
              type="text"
              placeholder="Cari produk body care..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-brand-soft text-brand-text-body text-sm rounded-full py-3 px-5 focus:bg-white focus:shadow-focus-coral outline-none border-none"
            />
          </form>

          <nav className="flex flex-col gap-3">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className="px-4 py-2.5 rounded-2xl text-sm font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text"
              >
                {link.label}
              </Link>
            ))}

            <Link
              to="/akun/wishlist"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-2.5 rounded-2xl text-sm font-semibold text-brand-text-body hover:bg-brand-soft hover:text-brand-text"
            >
              Wishlist Saya
            </Link>

            {!user && (
              <Link
                to="/masuk"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 text-center py-3 bg-brand-text text-white rounded-full text-xs font-semibold shadow-button"
              >
                Masuk / Daftar Akun
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
