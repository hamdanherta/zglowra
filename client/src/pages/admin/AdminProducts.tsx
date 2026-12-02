import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  Upload,
  ChevronLeft,
  ChevronRight,
  Star,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

interface GalleryItem {
  uid: string;
  url: string;
  isExisting: boolean;
  existingId?: number;
  file?: File;
  name: string;
}

const MAX_PRODUCT_IMAGES = 6;

export const AdminProducts: React.FC = () => {
  const { token } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    category_id: '',
    sku: '',
    price: '',
    discount_price: '',
    stock: '',
    weight_gram: '250',
    description: '',
    ingredients: '',
    how_to_use: '',
    is_active: 1,
    is_featured: 0,
  });

  // Product Image Gallery & Cover Preview State
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [coverUid, setCoverUid] = useState<string | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [deletedExistingIds, setDeletedExistingIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/products?search=${encodeURIComponent(search)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setProducts(data.products || []);
      }
    } catch {
      toast.error('Gagal memuat produk');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
    fetch('/api/admin/categories', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setCategories(d.categories || []);
      });
  }, [token]);

  // Cleanup blob URLs when modal closes
  const cleanupLocalUrls = (items: GalleryItem[]) => {
    items.forEach((item) => {
      if (!item.isExisting && item.url.startsWith('blob:')) {
        URL.revokeObjectURL(item.url);
      }
    });
  };

  const handleCloseModal = () => {
    cleanupLocalUrls(galleryItems);
    setGalleryItems([]);
    setCoverUid(null);
    setCarouselIndex(0);
    setDeletedExistingIds([]);
    setModalOpen(false);
  };

  const handleOpenModal = (p: any = null) => {
    cleanupLocalUrls(galleryItems);
    setDeletedExistingIds([]);
    setCarouselIndex(0);

    if (p) {
      setEditProduct(p);
      setFormData({
        name: p.name,
        category_id: String(p.category_id),
        sku: p.sku,
        price: String(p.price),
        discount_price: p.discount_price ? String(p.discount_price) : '',
        stock: String(p.stock),
        weight_gram: String(p.weight_gram || 250),
        description: p.description || '',
        ingredients: p.ingredients || '',
        how_to_use: p.how_to_use || '',
        is_active: p.is_active,
        is_featured: p.is_featured,
      });

      const existingImgs: GalleryItem[] = Array.isArray(p.images)
        ? p.images.map((img: any, idx: number) => ({
            uid: `existing-${img.id}`,
            url: img.path_medium || img.path_thumb || img.path_original,
            isExisting: true,
            existingId: img.id,
            name: `Foto Produk ${idx + 1}`,
          }))
        : p.path_medium || p.path_thumb
          ? [
              {
                uid: 'existing-primary',
                url: p.path_medium || p.path_thumb,
                isExisting: true,
                name: 'Foto Cover',
              },
            ]
          : [];

      const primaryItem =
        Array.isArray(p.images) && p.images.find((img: any) => img.is_primary)
          ? `existing-${p.images.find((img: any) => img.is_primary).id}`
          : existingImgs[0]?.uid || null;

      setGalleryItems(existingImgs);
      setCoverUid(primaryItem);
    } else {
      setEditProduct(null);
      setFormData({
        name: '',
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        sku: `ZG-PRD-${Math.floor(100 + Math.random() * 900)}`,
        price: '',
        discount_price: '',
        stock: '50',
        weight_gram: '250',
        description: '',
        ingredients: '',
        how_to_use: '',
        is_active: 1,
        is_featured: 0,
      });
      setGalleryItems([]);
      setCoverUid(null);
    }
    setModalOpen(true);
  };

  const handleAddImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - galleryItems.length;
    if (remainingSlots <= 0) {
      toast.error(`Maksimal ${MAX_PRODUCT_IMAGES} foto produk.`);
      e.target.value = '';
      return;
    }

    const filesToAdd = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      toast.info(`Hanya ${remainingSlots} foto tambahan yang dimasukkan (maks. ${MAX_PRODUCT_IMAGES} foto).`);
    }

    const newItems: GalleryItem[] = [];
    for (const file of filesToAdd) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`File "${file.name}" melebihi batas 10 MB.`);
        continue;
      }
      newItems.push({
        uid: `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        url: URL.createObjectURL(file),
        isExisting: false,
        file,
        name: file.name,
      });
    }

    if (newItems.length > 0) {
      setGalleryItems((prev) => {
        const updated = [...prev, ...newItems];
        if (!coverUid) {
          setCoverUid(updated[0].uid);
        }
        return updated;
      });
    }

    e.target.value = '';
  };

  const handleRemoveImage = (uid: string) => {
    setGalleryItems((prev) => {
      const target = prev.find((item) => item.uid === uid);
      if (target) {
        if (target.isExisting && target.existingId) {
          setDeletedExistingIds((d) => [...d, target.existingId!]);
        } else if (target.url.startsWith('blob:')) {
          URL.revokeObjectURL(target.url);
        }
      }
      const next = prev.filter((item) => item.uid !== uid);

      if (coverUid === uid) {
        setCoverUid(next[0]?.uid || null);
      }
      setCarouselIndex((curr) => {
        if (next.length === 0) return 0;
        return Math.min(curr, next.length - 1);
      });
      return next;
    });
  };

  const handleSetCover = (uid: string) => {
    setCoverUid(uid);
    toast.success('Foto Cover Utama diperbarui.');
  };

  const handlePrevSlide = () => {
    setCarouselIndex((prev) => (prev <= 0 ? galleryItems.length - 1 : prev - 1));
  };

  const handleNextSlide = () => {
    setCarouselIndex((prev) => (prev >= galleryItems.length - 1 ? 0 : prev + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.category_id || !formData.price || !formData.sku) {
      toast.error('Lengkapi semua kolom wajib');
      return;
    }

    try {
      setIsSubmitting(true);
      const data = new FormData();
      Object.entries(formData).forEach(([k, v]) => {
        data.append(k, String(v));
      });

      const newFiles = galleryItems.filter((item) => !item.isExisting && item.file);
      newFiles.forEach((item) => {
        data.append('images', item.file!);
      });

      if (!editProduct) {
        const coverIdx = newFiles.findIndex((item) => item.uid === coverUid);
        data.append('cover_index', String(coverIdx >= 0 ? coverIdx : 0));
      } else {
        if (deletedExistingIds.length > 0) {
          data.append('deleted_image_ids', JSON.stringify(deletedExistingIds));
        }
        const coverItem = galleryItems.find((item) => item.uid === coverUid);
        if (coverItem) {
          if (coverItem.isExisting && coverItem.existingId) {
            data.append('primary_image_id', String(coverItem.existingId));
          } else if (!coverItem.isExisting) {
            const newIdx = newFiles.findIndex((item) => item.uid === coverItem.uid);
            if (newIdx >= 0) {
              data.append('cover_new_index', String(newIdx));
            }
          }
        }
      }

      const url = editProduct ? `/api/admin/products/${editProduct.id}` : '/api/admin/products';
      const method = editProduct ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: data,
      });

      const resData = await res.json();
      if (resData.success) {
        toast.success(resData.message);
        handleCloseModal();
        fetchProducts();
      } else {
        toast.error(resData.message);
      }
    } catch {
      toast.error('Gagal menyimpan produk');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Apakah Anda yakin ingin menghapus/menonaktifkan produk ini?')) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchProducts();
      }
    } catch {
      toast.error('Gagal menghapus produk');
    }
  };

  const coverItem = galleryItems.find((item) => item.uid === coverUid) || galleryItems[0] || null;
  const activeSlide = galleryItems[carouselIndex] || galleryItems[0] || null;
  const selectedCategoryName =
    categories.find((c) => String(c.id) === String(formData.category_id))?.name || 'Body Care';
  const previewPrice = formData.price ? Number(formData.price) : 0;
  const previewDiscount = formData.discount_price ? Number(formData.discount_price) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-brand-text">Kelola Data Produk</h1>
          <p className="text-xs text-brand-text-body/70 mt-1">
            Tambah, perbarui, atur harga diskon, dan kelola stok produk body care.
          </p>
        </div>
        <Button onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
          Tambah Produk Baru
        </Button>
      </div>

      {/* Search box */}
      <Card className="p-4">
        <div className="relative max-w-md">
          <input
            type="text"
            placeholder="Cari nama produk atau SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchProducts()}
            className="w-full bg-brand-soft text-brand-text-body text-xs rounded-full py-3 pl-10 pr-4 focus:bg-white focus:shadow-focus-coral outline-none border-none"
          />
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-text-body/50" />
        </div>
      </Card>

      {/* Products Table (Desktop) */}
      <Card className="p-6">
        {loading ? (
          <div className="py-12 text-center text-xs text-brand-text-body/70">
            Memuat daftar produk...
          </div>
        ) : products.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <ImageIcon className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
            <p className="font-serif text-lg font-bold text-brand-text">Belum Ada Produk</p>
            <p className="text-xs text-brand-text-body/70">
              Mulai tambahkan produk body care pertama Anda beserta foto cover dan galeri.
            </p>
            <Button size="sm" onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
              Tambah Produk Baru
            </Button>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-brand-soft text-brand-text font-bold uppercase tracking-wider">
                    <th className="p-3.5 rounded-l-2xl">Foto</th>
                    <th className="p-3.5">Nama Produk</th>
                    <th className="p-3.5">Kategori</th>
                    <th className="p-3.5">Harga Normal</th>
                    <th className="p-3.5">Harga Diskon</th>
                    <th className="p-3.5">Stok</th>
                    <th className="p-3.5">Terjual</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 rounded-r-2xl text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="">
                  {products.map((p, i) => (
                    <tr key={p.id} className={i % 2 === 0 ? 'bg-white' : 'bg-brand-soft/40'}>
                      <td className="p-3.5">
                        <img
                          src={p.path_thumb || '/logo.png'}
                          alt={p.name}
                          className="w-12 h-12 rounded-xl object-cover bg-brand-soft"
                        />
                      </td>
                      <td className="p-3.5 font-bold text-brand-text max-w-xs truncate">{p.name}</td>
                      <td className="p-3.5 text-brand-text-body/70">{p.category_name}</td>
                      <td className="p-3.5 font-serif font-bold text-brand-text">
                        Rp {parseFloat(p.price).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3.5 font-serif font-bold text-success">
                        {p.discount_price ? `Rp ${parseFloat(p.discount_price).toLocaleString('id-ID')}` : '-'}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            p.stock <= 10 ? 'bg-[#FCE8E6] text-danger' : 'bg-brand-soft text-brand-text-body'
                          }`}
                        >
                          {p.stock} pcs
                        </span>
                      </td>
                      <td className="p-3.5 text-brand-text-body/80">{p.sold_count} pcs</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            p.is_active ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-brand-soft text-brand-text-body/40'
                          }`}
                        >
                          {p.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="p-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleOpenModal(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-2 bg-brand-soft text-brand-text rounded-xl hover:bg-brand-coral-soft cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          aria-label={`Hapus ${p.name}`}
                          className="p-2 bg-brand-soft text-danger rounded-xl hover:bg-[#FCE8E6] cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="lg:hidden space-y-4">
              {products.map((p) => (
                <div key={p.id} className="p-4 bg-brand-soft rounded-2xl flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <img src={p.path_thumb || '/logo.png'} alt={p.name} className="w-14 h-14 rounded-xl object-cover bg-white" />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-sm text-brand-text truncate">{p.name}</h4>
                      <p className="text-xs text-brand-text-body/60">{p.category_name} &bull; Stok: {p.stock} pcs</p>
                      <p className="font-serif font-bold text-sm text-brand-text mt-0.5">
                        Rp {parseFloat(p.price).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button size="sm" variant="secondary" onClick={() => handleOpenModal(p)}>
                      Edit
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="px-3 py-1.5 text-[11px] text-danger font-semibold bg-white rounded-full cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* ADD / EDIT PRODUCT MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={handleCloseModal}
        title={editProduct ? 'Edit Data Produk' : 'Tambah Produk Baru'}
        maxWidth="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nama Produk"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Kategori Produk
              </label>
              <select
                value={formData.category_id}
                onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                className="w-full min-h-[52px] bg-brand-soft text-brand-text-body rounded-input px-4 text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none"
                required
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input
              label="SKU Kode"
              value={formData.sku}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
              required
            />
            <Input
              type="number"
              label="Harga Normal (Rp)"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              required
            />
            <Input
              type="number"
              label="Harga Diskon (Rp)"
              placeholder="Opsional"
              value={formData.discount_price}
              onChange={(e) => setFormData({ ...formData, discount_price: e.target.value })}
            />
            <Input
              type="number"
              label="Stok Barang"
              value={formData.stock}
              onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
              Deskripsi Lengkap Produk
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Kandungan / Komposisi
              </label>
              <textarea
                rows={2}
                value={formData.ingredients}
                onChange={(e) => setFormData({ ...formData, ingredients: e.target.value })}
                className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Cara Pemakaian
              </label>
              <textarea
                rows={2}
                value={formData.how_to_use}
                onChange={(e) => setFormData({ ...formData, how_to_use: e.target.value })}
                className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-sm focus:bg-white focus:shadow-focus-coral outline-none border-none"
              />
            </div>
          </div>

          {/* UPLOAD IMAGES + COVER & GALLERY CAROUSEL PREVIEW */}
          <div className="p-4 sm:p-5 bg-brand-soft rounded-[24px] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label
                  htmlFor="product-images-input"
                  className="block text-xs font-bold uppercase tracking-wider text-brand-text"
                >
                  Foto Produk (Cover &amp; Galeri Carousel)
                </label>
                <p className="text-[11px] text-brand-text-body/70 mt-0.5">
                  Unggah hingga {MAX_PRODUCT_IMAGES} foto (JPG/PNG/WebP). Pilih salah satu sebagai Cover Utama.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={galleryItems.length >= MAX_PRODUCT_IMAGES}
                icon={<Upload className="w-3.5 h-3.5" />}
              >
                Tambah Foto ({galleryItems.length}/{MAX_PRODUCT_IMAGES})
              </Button>
              <input
                ref={fileInputRef}
                id="product-images-input"
                type="file"
                multiple
                accept="image/png, image/jpeg, image/jpg, image/webp"
                onChange={handleAddImages}
                className="hidden"
              />
            </div>

            {galleryItems.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2">
                {/* 1. PREVIEW COVER UTAMA (Tampilan Kartu Katalog) */}
                <div className="md:col-span-5 bg-white rounded-2xl p-4 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-brand-text">
                        Preview Cover Katalog
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-brand-coral-soft text-brand-text">
                        Cover Utama
                      </span>
                    </div>

                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-brand-soft">
                      {coverItem && (
                        <img
                          src={coverItem.url}
                          alt="Preview Cover Produk"
                          className="w-full h-full object-cover"
                        />
                      )}
                      {previewDiscount > 0 && previewPrice > previewDiscount && (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-brand-text text-white text-[10px] font-bold shadow-sm">
                          Hemat {Math.round(((previewPrice - previewDiscount) / previewPrice) * 100)}%
                        </span>
                      )}
                    </div>

                    {/* Mini Product Card Info Preview */}
                    <div className="mt-3 space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-gold">
                        {selectedCategoryName}
                      </span>
                      <p className="font-serif font-bold text-sm text-brand-text line-clamp-1">
                        {formData.name || 'Nama Produk Anda'}
                      </p>
                      <div className="flex items-baseline gap-2">
                        <span className="font-serif font-bold text-sm text-brand-text">
                          Rp {(previewDiscount > 0 ? previewDiscount : previewPrice).toLocaleString('id-ID')}
                        </span>
                        {previewDiscount > 0 && previewPrice > previewDiscount && (
                          <span className="text-[11px] text-brand-text-body/50 line-through">
                            Rp {previewPrice.toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. PREVIEW GALERI CAROUSEL (Tampilan Detail Produk) */}
                <div className="md:col-span-7 bg-white rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-text">
                      Preview Galeri Carousel
                    </span>
                    <span className="text-[11px] font-mono font-bold text-brand-text-body/70">
                      Slide {carouselIndex + 1} / {galleryItems.length}
                    </span>
                  </div>

                  {/* Active Carousel Stage */}
                  {activeSlide && (
                    <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-brand-soft flex items-center justify-center">
                      <img
                        src={activeSlide.url}
                        alt={`Slide ${carouselIndex + 1} - ${activeSlide.name}`}
                        className="w-full h-full object-contain bg-white"
                      />

                      {/* Prev / Next Arrows */}
                      {galleryItems.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={handlePrevSlide}
                            aria-label="Foto sebelumnya"
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 text-brand-text shadow-md hover:bg-brand-coral-soft flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={handleNextSlide}
                            aria-label="Foto berikutnya"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 text-brand-text shadow-md hover:bg-brand-coral-soft flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      {/* Top-right Controls on Current Slide */}
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        {activeSlide.uid === coverUid ? (
                          <span className="px-2.5 py-1 rounded-full bg-brand-text text-white text-[10px] font-bold flex items-center gap-1 shadow-sm">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetCover(activeSlide.uid)}
                            className="px-2.5 py-1 rounded-full bg-white/95 hover:bg-brand-coral-soft text-brand-text text-[10px] font-bold flex items-center gap-1 shadow-sm transition-colors cursor-pointer"
                          >
                            <Star className="w-3 h-3" aria-hidden="true" />
                            Jadikan Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(activeSlide.uid)}
                          aria-label="Hapus foto ini"
                          className="w-7 h-7 rounded-full bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center shadow-sm hover:opacity-90 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Carousel Thumbnail Strip */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {galleryItems.map((item, idx) => {
                      const isCurrent = idx === carouselIndex;
                      const isCov = item.uid === coverUid;
                      return (
                        <button
                          type="button"
                          key={item.uid}
                          onClick={() => setCarouselIndex(idx)}
                          className={`relative w-14 h-14 rounded-xl overflow-hidden shrink-0 transition-all cursor-pointer ${
                            isCurrent
                              ? 'shadow-[0_0_0_2.5px_#DD695B] scale-[1.03]'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={item.url}
                            alt={`Thumbnail ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          {isCov && (
                            <span className="absolute bottom-0 inset-x-0 bg-brand-text/90 text-white text-[8px] font-bold text-center py-0.5">
                              Cover
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {galleryItems.length < MAX_PRODUCT_IMAGES && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="Tambah foto lainnya"
                        className="w-14 h-14 rounded-xl bg-brand-soft hover:bg-brand-coral-soft text-brand-text flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Plus className="w-5 h-5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 rounded-2xl bg-white hover:bg-brand-coral-soft/25 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer shadow-sm"
              >
                <div className="w-12 h-12 rounded-full bg-brand-soft text-brand-text flex items-center justify-center">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-xs font-bold text-brand-text">
                  Klik untuk Pilih Foto Produk (Bisa Pilih Beberapa Foto Sekaligus)
                </p>
                <p className="text-[11px] text-brand-text-body/60">
                  Preview Cover Katalog dan Galeri Carousel akan langsung tampil di sini
                </p>
              </button>
            )}
          </div>

          <div className="flex items-center gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-bold text-brand-text-body cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_active === 1}
                onChange={(e) => setFormData({ ...formData, is_active: e.target.checked ? 1 : 0 })}
                className="accent-brand-text"
              />
              Produk Aktif Ditampilkan
            </label>

            <label className="flex items-center gap-2 text-xs font-bold text-brand-text-body cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_featured === 1}
                onChange={(e) => setFormData({ ...formData, is_featured: e.target.checked ? 1 : 0 })}
                className="accent-brand-text"
              />
              Tampilkan di Beranda (Featured)
            </label>
          </div>

          <Button type="submit" size="md" isLoading={isSubmitting} className="w-full mt-4">
            Simpan Data Produk
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminProducts;
