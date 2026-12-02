import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Ticket } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

const EMPTY_VOUCHER = {
  code: '',
  type: 'percent',
  value: '10',
  min_purchase: '50000',
  quota: '100',
};

export const AdminVouchers: React.FC = () => {
  const { token } = useAuth();
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editVoucher, setEditVoucher] = useState<any>(null);
  const [formData, setFormData] = useState(EMPTY_VOUCHER);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchVouchers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/vouchers', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setVouchers(data.vouchers || []);
    } catch {
      toast.error('Gagal memuat kupon');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVouchers();
  }, [token]);

  const handleOpenModal = (v: any = null) => {
    if (v) {
      setEditVoucher(v);
      setFormData({
        code: v.code || '',
        type: v.type || 'percent',
        value: String(parseFloat(v.value || 0)),
        min_purchase: String(parseFloat(v.min_purchase || 0)),
        quota: String(v.quota ?? 100),
      });
    } else {
      setEditVoucher(null);
      setFormData(EMPTY_VOUCHER);
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      const url = editVoucher ? `/api/admin/vouchers/${editVoucher.id}` : '/api/admin/vouchers';
      const method = editVoucher ? 'PUT' : 'POST';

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
        setEditVoucher(null);
        setFormData(EMPTY_VOUCHER);
        fetchVouchers();
      } else {
        toast.error(data.message || 'Gagal menyimpan voucher');
      }
    } catch {
      toast.error('Gagal menyimpan voucher');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Hapus kode voucher ini?')) return;
    try {
      const res = await fetch(`/api/admin/vouchers/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Voucher dihapus');
        fetchVouchers();
      } else {
        toast.error(data.message || 'Gagal menghapus voucher');
      }
    } catch {
      toast.error('Gagal menghapus voucher');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-brand-text">Kupon &amp; Voucher Diskon</h1>
          <p className="text-xs text-brand-text-body/70 mt-1">Buat kode promo belanja untuk pelanggan setia.</p>
        </div>
        <Button onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
          Buat Kupon Baru
        </Button>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-xs text-brand-text-body/70">
          Memuat daftar kupon diskon...
        </Card>
      ) : vouchers.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <Ticket className="w-10 h-10 text-brand-text/40 mx-auto" aria-hidden="true" />
          <p className="font-serif text-lg font-bold text-brand-text">Belum Ada Kupon Diskon</p>
          <p className="text-xs text-brand-text-body/70">Buat kode kupon promo pertama Anda untuk menarik lebih banyak pesanan.</p>
          <Button size="sm" onClick={() => handleOpenModal()} icon={<Plus className="w-4 h-4" />}>
            Buat Kupon Baru
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {vouchers.map((v) => (
            <Card key={v.id} className="p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <span className="font-mono text-base font-bold text-brand-text bg-brand-coral-soft px-3 py-1 rounded-full">
                    {v.code}
                  </span>
                  <span className="text-xs font-semibold text-brand-gold">
                    {v.type === 'percent' ? `${parseFloat(v.value)}% OFF` : `Potongan Rp ${parseFloat(v.value).toLocaleString('id-ID')}`}
                  </span>
                </div>
                <p className="text-xs text-brand-text-body">
                  Min. Belanja: <strong>Rp {parseFloat(v.min_purchase).toLocaleString('id-ID')}</strong>
                </p>
                <p className="text-xs text-brand-text-body mt-1">
                  Sisa Kuota: <strong>{v.quota} kali pakai</strong>
                </p>
              </div>
              <div className="pt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenModal(v)}
                  aria-label={`Edit kupon ${v.code}`}
                  className="px-3 py-1.5 text-brand-text bg-brand-soft hover:bg-brand-coral-soft rounded-xl text-xs flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v.id)}
                  aria-label={`Hapus kupon ${v.code}`}
                  className="px-3 py-1.5 text-danger bg-brand-soft hover:bg-[#FCE8E6] rounded-xl text-xs flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Hapus
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editVoucher ? `Edit Voucher: ${editVoucher.code}` : 'Buat Voucher Diskon Baru'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Kode Kupon"
            placeholder="Contoh: CANTIK10"
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
            required
          />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-brand-text-body mb-2">
                Tipe Diskon
              </label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full min-h-[52px] bg-brand-soft text-brand-text-body rounded-input px-4 text-xs font-semibold focus:shadow-focus-coral outline-none border-none"
              >
                <option value="percent">Persentase (%)</option>
                <option value="fixed">Nominal Tetap (Rp)</option>
              </select>
            </div>
            <Input
              type="number"
              label="Nilai Potongan"
              value={formData.value}
              onChange={(e) => setFormData({ ...formData, value: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              type="number"
              label="Minimal Belanja (Rp)"
              value={formData.min_purchase}
              onChange={(e) => setFormData({ ...formData, min_purchase: e.target.value })}
              required
            />
            <Input
              type="number"
              label="Jumlah Kuota"
              value={formData.quota}
              onChange={(e) => setFormData({ ...formData, quota: e.target.value })}
              required
            />
          </div>
          <Button type="submit" size="md" isLoading={isSubmitting} className="w-full">
            {editVoucher ? 'Simpan Perubahan Voucher' : 'Simpan Voucher'}
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminVouchers;
