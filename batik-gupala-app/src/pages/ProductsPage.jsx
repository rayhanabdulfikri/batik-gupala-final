import { useMemo, useState } from 'react';
import DataTable from '../components/DataTable.jsx';
import MultiFilter, { emptyFilterValue } from '../components/MultiFilter.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { PRODUCT_TYPES } from '../utils/constants.js';
import { groupLines } from '../utils/metrics.js';
import { formatNumber, formatPercent, formatRupiah } from '../utils/format.js';

const emptyProduct = { name: '', motif: '', type: 'Kemeja', price: '', hpp: '' };

const productFilterFields = [
  {
    key: 'types',
    label: 'Jenis produk',
    type: 'checkbox',
    options: Object.values(PRODUCT_TYPES).map((type) => ({ value: type, label: type })),
  },
  {
    key: 'hppStatus',
    label: 'Status HPP',
    type: 'select',
    options: [
      { value: 'all', label: 'Semua produk' },
      { value: 'filled', label: 'HPP terisi' },
      { value: 'missing', label: 'HPP belum diisi' },
    ],
  },
  { key: 'price', label: 'Harga jual', type: 'range', unit: 'Rp' },
  { key: 'hpp', label: 'HPP', type: 'range', unit: 'Rp' },
];

const inRange = (value, range) =>
  (range.min === '' || value >= Number(range.min)) &&
  (range.max === '' || value <= Number(range.max));

function ProductsContent() {
  const { t } = useLanguage();
  const { can } = useAuth();
  const { notify, confirm } = useUI();
  const { products, orders, saveProduct, deleteProduct } = useData();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(() => emptyFilterValue(productFilterFields));
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const canEditHpp = can('product.hpp');

  const soldByProduct = useMemo(
    () =>
      Object.fromEntries(
        groupLines(orders, (line) => line.productKey).map((item) => [
          item.name,
          item.units,
        ]),
      ),
    [orders],
  );

  const rows = products
    .filter((product) => product.name.toLowerCase().includes(query.toLowerCase()))
    .filter((product) => filters.types.length === 0 || filters.types.includes(product.type))
    .filter((product) => {
      if (filters.hppStatus === 'filled') {
        return product.hpp > 0;
      }
      if (filters.hppStatus === 'missing') {
        return !product.hpp;
      }
      return true;
    })
    .filter((product) => inRange(product.price, filters.price))
    .filter((product) => inRange(product.hpp || 0, filters.hpp))
    .sort((a, b) => (soldByProduct[b.key] || 0) - (soldByProduct[a.key] || 0));

  const filledCount = products.filter((product) => product.hpp > 0).length;
  const margins = products
    .filter((product) => product.hpp > 0 && product.price > 0)
    .map((product) => (product.price - product.hpp) / product.price);
  const averageMargin =
    margins.length > 0
      ? margins.reduce((sum, value) => sum + value, 0) / margins.length
      : null;

  const openForm = (product) => {
    setErrors({});
    setForm(product ? { ...product } : { ...emptyProduct });
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!form.key && !form.motif.trim()) {
      nextErrors.motif = t('Nama motif wajib diisi.');
    }
    if (!(Number(form.price) > 0)) {
      nextErrors.price = t('Harga jual harus lebih dari 0.');
    }
    if (canEditHpp && (form.hpp === '' || !(Number(form.hpp) >= 0))) {
      nextErrors.hpp = t('Isi HPP (angka 0 atau lebih).');
    }
    return nextErrors;
  };

  const submitForm = () => {
    const nextErrors = validateForm();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    const typeCode = Object.entries(PRODUCT_TYPES).find(
      ([, label]) => label === form.type,
    )[0];
    const key = form.key || `${typeCode}|${form.motif.trim()}`;
    if (!form.key && products.some((product) => product.key === key)) {
      setErrors({ motif: t('Produk dengan motif dan jenis ini sudah ada.') });
      return;
    }
    saveProduct({
      ...form,
      key,
      name: form.key ? form.name : `${form.motif.trim()} · ${form.type}`,
      price: Number(form.price),
      hpp: Number(form.hpp || 0),
      active: form.active ?? true,
    });
    notify('success', form.key ? t('Produk diperbarui') : t('Produk ditambahkan'));
    setForm(null);
  };

  const handleDelete = async (product) => {
    const isConfirmed = await confirm({
      title: t('Hapus produk?'),
      message: t('"{name}" dihapus dari katalog. Riwayat transaksi tidak berubah.', {
        name: product.name,
      }),
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (isConfirmed) {
      deleteProduct(product.key);
      notify('success', t('Produk dihapus'));
    }
  };

  const columns = [
    {
      key: 'name',
      header: t('Produk'),
      render: (product) => <strong>{product.name}</strong>,
    },
    {
      key: 'sold',
      header: t('Terjual'),
      align: 'end',
      hideOnMobile: true,
      render: (product) => `${formatNumber(soldByProduct[product.key] || 0)} pcs`,
    },
    {
      key: 'price',
      header: t('Harga jual'),
      align: 'end',
      render: (product) => formatRupiah(product.price),
    },
    {
      key: 'hpp',
      header: 'HPP',
      align: 'end',
      render: (product) =>
        product.hpp ? (
          <span>
            {formatRupiah(product.hpp)}
            {product.hppDummy && (
              <span className="d-block gh-text-secondary text-muted-gh">
                {t('Simulasi')}
              </span>
            )}
          </span>
        ) : (
          <StatusBadge tone="warning">{t('Belum diisi')}</StatusBadge>
        ),
    },
    {
      key: 'margin',
      header: 'Margin',
      align: 'end',
      hideOnMobile: true,
      render: (product) =>
        product.hpp && product.price
          ? formatPercent((product.price - product.hpp) / product.price)
          : '-',
    },
    {
      key: 'status',
      header: t('Status'),
      hideOnMobile: true,
      render: (product) => (
        <StatusBadge tone={product.active ? 'success' : 'neutral'}>
          {product.active ? 'Aktif' : 'Nonaktif'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: <span className="visually-hidden">{t('Aksi')}</span>,
      align: 'end',
      render: (product) => (
        <div className="d-flex justify-content-end gap-1">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => openForm(product)}
            aria-label={t('Ubah {name}', { name: product.name })}
          >
            <Icon name="edit" size={16} />
          </button>
          {canEditHpp && (
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => handleDelete(product)}
              aria-label={t('Hapus {name}', { name: product.name })}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <StatCard
            label={t('Produk aktif')}
            value={formatNumber(products.filter((item) => item.active).length)}
            hint={t('{count} produk dalam katalog', { count: products.length })}
          />
        </div>
        <div className="col-md-4">
          <StatCard
            label={t('HPP terisi')}
            value={`${filledCount} / ${products.length}`}
            hint={
              filledCount < products.length
                ? t('Lengkapi HPP agar margin akurat')
                : t('Semua HPP lengkap')
            }
            tone={filledCount < products.length ? 'warn' : ''}
          />
        </div>
        <div className="col-md-4">
          <StatCard
            label={t('Rata-rata margin kotor')}
            value={
              averageMargin === null ? t('Belum tersedia') : formatPercent(averageMargin)
            }
            hint={t('Harga jual dikurangi HPP')}
          />
        </div>
      </div>

      <SectionCard
        id="catalog"
        flush
        title={t('Katalog produk')}
        subtitle={t('{count} data ditampilkan', { count: rows.length })}
        action={
          <button
            type="button"
            className="btn btn-gold btn-sm gh-icon-text"
            onClick={() => openForm(null)}
          >
            <Icon name="plus" size={16} /> {t('Tambah produk')}
          </button>
        }
      >
        <TableToolbar
          searchId="product-search"
          searchName="productSearch"
          searchLabel={t('Cari produk')}
          searchPlaceholder={t('Cari produk')}
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <MultiFilter
            fields={productFilterFields}
            value={filters}
            onApply={setFilters}
          />
        </TableToolbar>
        <DataTable
          caption={t('Katalog produk dan HPP')}
          columns={columns}
          rows={rows}
          rowKey="key"
          pageSize={8}
          emptyTitle={t('Produk tidak ditemukan')}
        />
      </SectionCard>

      <ModalDialog
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.key ? t('Ubah produk & HPP') : t('Tambah produk')}
        subtitle={t('HPP dipakai untuk menghitung laba kotor dan margin.')}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setForm(null)}
            >
              {t('Batal')}
            </button>
            <button type="button" className="btn btn-gold" onClick={submitForm}>
              {t('Simpan')}
            </button>
          </>
        }
      >
        {form && (
          <>
            {form.key ? (
              <p className="fw-semibold">{form.name}</p>
            ) : (
              <>
                <FormField
                  label={t('Motif')}
                  name="motif"
                  value={form.motif}
                  error={errors.motif}
                  onChange={(event) => setForm({ ...form, motif: event.target.value })}
                  placeholder="Parang Godongan"
                />
                <FormField
                  as="select"
                  label={t('Jenis')}
                  name="type"
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                >
                  {Object.values(PRODUCT_TYPES).map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </FormField>
              </>
            )}
            <div className="row">
              <div className="col-6">
                <FormField
                  type="number"
                  min="0"
                  label={t('Harga jual (Rp)')}
                  name="price"
                  value={form.price}
                  error={errors.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                />
              </div>
              <div className="col-6">
                <FormField
                  type="number"
                  min="0"
                  label={t('HPP per unit (Rp)')}
                  name="hpp"
                  value={form.hpp}
                  error={errors.hpp}
                  disabled={!canEditHpp}
                  onChange={(event) => setForm({ ...form, hpp: event.target.value })}
                />
              </div>
            </div>
            <div className="form-check form-switch">
              <input
                id="product-active"
                name="active"
                type="checkbox"
                role="switch"
                className="form-check-input"
                checked={form.active ?? true}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
              <label htmlFor="product-active" className="form-check-label">
                {t('Produk aktif')}
              </label>
            </div>
          </>
        )}
      </ModalDialog>
    </>
  );
}

export default function ProductsPage() {
  const { t } = useLanguage();
  useDocumentTitle(t('Produk'));
  return (
    <>
      <PageHeader
        title={t('Produk')}
        description={t('Kelola katalog dan harga pokok penjualan produk Batik Gupala.')}
      />
      <NoDataGuard>
        <ProductsContent />
      </NoDataGuard>
    </>
  );
}
