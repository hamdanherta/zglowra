import React, { useState, useEffect } from 'react';
import { Plus, Factory, Edit2, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

const EMPTY_FORM = {
  company_name: '',
  contact_person: '',
  email: '',
  phone: '',
  address: '',
  password: 'password123',
};

export const AdminSuppliers: React.FC = () => {
  const { token } = useAuth();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editSupplier, setEditSupplier] = useState<any>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchSuppliers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/suppliers', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setSuppliers(data.suppliers || []);
    } catch {
      toast.error('Gagal memuat data supplier');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, [token]);

  const handleOpenModal = (supplier: any = null) => {
    if (supplier) {
      setEditSupplier(supplier);
      setFormData({
        company_name: supplier.company_name || '',
        contact_person: supplier.contact_person || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        address: supplier.address || '',
        password: '',
      });
    } else {
      setEditSupplier(null);
      setFormData(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      const url = editSupplier ? `/api/admin/suppliers/${editSupplier.id}` : '/api/admin/suppliers';
      const method = editSupplier ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setModalOpen(false);
        setEditSupplier(null);
        setFormData(EMPTY_FORM);
        fetchSuppliers();
      } else {
        toast.error(data.message || 'Gagal menyimpan data supplier');
      }
    } catch {
      toast.error('Gagal menyimpan data supplier');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (s: any) => {
    if (!confirm(`Hapus mitra supplier "${s.company_name}"?`)) return;
    try {
      const res = await fetch(`/api/admin/suppliers/${s.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        fetchSuppliers();
      } else {
        toast.error(data.message || 'Gagal menghapus supplier');
      }
    } catch {
      toast.error('Gagal menghapus supplier');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-brand-text">Mitra Supplier Resmi</h1>
          <p className="text-xs text-brand-text-body/70 mt-1">Daftar pabrik dan pemasok bahan baku body care.</p>
        </div>
        <Button onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
          Daftarkan Supplier Baru
        </Button>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-xs text-brand-text-body/70">
          Memuat data mitra supplier...
        </Card>
      ) : suppliers.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <Factory className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
          <p className="font-serif text-lg font-bold text-brand-text">Belum Ada Mitra Supplier</p>
          <p className="text-xs text-brand-text-body/70">Daftarkan mitra supplier untuk mulai membuat pesanan stok (PO).</p>
          <Button size="sm" onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
            Daftarkan Supplier Baru
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {suppliers.map((s) => (
            <Card key={s.id} className="p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-brand-soft text-brand-gold flex items-center justify-center shrink-0">
                      <Factory className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-brand-text text-base">{s.company_name}</h3>
                      <p className="text-xs text-brand-text-body/70">Kontak: {s.contact_person}</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 bg-[#E6F4EA] text-[#137333] text-xs font-bold rounded-full shrink-0">
                    Aktif
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-brand-text-body bg-brand-soft p-4 rounded-2xl">
                  <p>Email Login: <strong>{s.email}</strong></p>
                  <p>Nomor Telepon: <strong>{s.phone}</strong></p>
                  <p className="line-clamp-2">Alamat: {s.address}</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenModal(s)}
                  aria-label={`Edit ${s.company_name}`}
                  className="px-3 py-2 rounded-xl bg-brand-soft text-brand-text hover:bg-brand-coral-soft text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(s)}
                  aria-label={`Hapus ${s.company_name}`}
                  className="px-3 py-2 rounded-xl bg-brand-soft text-danger hover:bg-[#FCE8E6] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Hapus
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editSupplier ? 'Edit Data Mitra Supplier' : 'Daftarkan Mitra Supplier Baru'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Nama Perusahaan / PT"
            placeholder="Contoh: PT Natural Solusindo"
            value={formData.company_name}
            onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
            required
          />
          <Input
            label="Nama Penanggung Jawab (Kontak)"
            placeholder="Contoh: Budi Santoso"
            value={formData.contact_person}
            onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              type="email"
              label="Email Akun Login"
              placeholder="supplier@email.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
            <Input
              type="tel"
              label="Nomor Telepon"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              required
            />
          </div>
          <Input
            type="password"
            label={editSupplier ? 'Kata Sandi Baru (Kosongkan jika tidak diubah)' : 'Kata Sandi Login Supplier'}
            placeholder={editSupplier ? 'Biarkan kosong jika tetap' : 'Minimal 6 karakter'}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required={!editSupplier}
          />
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
              Alamat Pabrik / Gudang
            </label>
            <textarea
              rows={3}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full bg-brand-soft text-brand-text-body rounded-input p-3 text-xs focus:bg-white focus:shadow-focus-coral outline-none border-none"
              required
            />
          </div>
          <Button type="submit" size="md" isLoading={isSubmitting} className="w-full">
            {editSupplier ? 'Simpan Perubahan Supplier' : 'Daftarkan Supplier'}
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminSuppliers;
