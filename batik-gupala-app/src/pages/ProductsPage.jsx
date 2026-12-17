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
import { DEFAULT_CATEGORIES } from '../utils/constants.js';
import { normalizeSellerSku } from '../utils/normalizers.js';
import { groupLines } from '../utils/metrics.js';
import { formatNumber, formatPercent, formatRupiah } from '../utils/format.js';

const buildProductFilterFields = (categories) => [
  {
    key: 'types',
    label: 'Jenis produk',
    type: 'checkbox',
    options: categories.map((category) => ({
      value: category.label,
      label: category.label,
    })),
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
  const { products, orders, saveProduct, deleteProduct, productCategories, saveCategory } =
    useData();
  const categories =
    Array.isArray(productCategories) && productCategories.length
      ? productCategories
      : DEFAULT_CATEGORIES;
  const productFilterFields = useMemo(
    () => buildProductFilterFields(categories),
    [categories],
  );
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(() => emptyFilterValue(productFilterFields));
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [catForm, setCatForm] = useState(null);
  const [catErrors, setCatErrors] = useState({});
  const canEditHpp = can('product.hpp');
  const canEditProduct = can('product.edit');

  // HPP diinput manual per produk.
  const effectiveHpp = (product) => Number(product.hpp) || 0;

  // Harga jual = SKU Unit Original Price − SKU Seller Discount (per unit),
  // diambil dari transaksi terbaru tiap SKU. Data lama di produk jadi cadangan.
  const priceByProduct = useMemo(() => {
    const latest = {};
    orders.forEach((line) => {
      const qty = Number(line.qty) || 0;
      const unitPrice = Number(line.unitPrice) || 0;
      // Abaikan baris hadiah/ gratis agar harga jual tidak menjadi 0.
      if (!line.sellerSku || qty <= 0 || unitPrice <= 0) {
        return;
      }
      const sellerDiscount = Number(line.sellerDiscount) || 0;
      const price = Math.round(unitPrice - sellerDiscount / qty);
      if (!latest[line.sellerSku] || line.date >= latest[line.sellerSku].date) {
        latest[line.sellerSku] = { date: line.date, price };
      }
    });
    return Object.fromEntries(
      Object.entries(latest).map(([key, value]) => [key, value.price]),
    );
  }, [orders]);

  const effectivePrice = (product) =>
    priceByProduct[product.key] ?? (Number(product.price) || 0);

  const soldByProduct = useMemo(
    () =>
      Object.fromEntries(
        groupLines(orders, (line) => line.sellerSku).map((item) => [
          item.name,
          item.units,
        ]),
      ),
    [orders],
  );

  const rows = products
    .filter((product) => product.name.toLowerCase().includes(query.toLowerCase()))
    .filter(
      (product) => filters.types.length === 0 || filters.types.includes(product.type),
    )
    .filter((product) => {
      if (filters.hppStatus === 'filled') {
        return effectiveHpp(product) > 0;
      }
      if (filters.hppStatus === 'missing') {
        return !effectiveHpp(product);
      }
      return true;
    })
    .filter((product) => inRange(effectivePrice(product), filters.price))
    .filter((product) => inRange(effectiveHpp(product), filters.hpp))
    .sort((a, b) => (soldByProduct[b.key] || 0) - (soldByProduct[a.key] || 0));

  const filledCount = products.filter((product) => effectiveHpp(product) > 0).length;
  const margins = products
    .filter((product) => effectiveHpp(product) > 0 && effectivePrice(product) > 0)
    .map(
      (product) =>
        (effectivePrice(product) - effectiveHpp(product)) / effectivePrice(product),
    );
  const averageMargin =
    margins.length > 0
      ? margins.reduce((sum, value) => sum + value, 0) / margins.length
      : null;

  const openForm = (product) => {
    setErrors({});
    setForm({
      ...product,
      previousKey: product.key,
      sellerSku: product.sellerSku || product.key,
      price: effectivePrice(product),
    });
  };

  const validateForm = () => {
    const nextErrors = {};
    const sku = normalizeSellerSku(form.sellerSku);
    if (!sku) {
      nextErrors.sellerSku = t('SKU Seller wajib diisi.');
    } else if (
      products.some((product) => product.key === sku && product.key !== form.previousKey)
    ) {
      nextErrors.sellerSku = t('SKU Seller sudah dipakai produk lain.');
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
    saveProduct({
      ...form,
      sellerSku: normalizeSellerSku(form.sellerSku),
      price: Number(form.price),
      hpp: Number(form.hpp || 0),
      active: form.active ?? true,
    });
    notify('success', t('Produk diperbarui'));
    setForm(null);
  };

  const openCategoryForm = () => {
    setCatErrors({});
    setCatForm({ code: '', label: '' });
  };

  const submitCategory = () => {
    const code = String(catForm.code || '').trim().toUpperCase();
    const label = String(catForm.label || '').trim();
    const nextErrors = {};
    if (!/^[A-Z0-9]{2,8}$/.test(code)) {
      nextErrors.code = t('Kode 2–8 huruf/angka, contoh: TAS.');
    } else if (categories.some((item) => item.code === code)) {
      nextErrors.code = t('Kode kategori sudah dipakai.');
    }
    if (!label) {
      nextErrors.label = t('Nama kategori wajib diisi.');
    }
    setCatErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    saveCategory({ code, label });
    notify('success', t('Kategori ditambahkan'));
    setCatForm(null);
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
      key: 'skuId',
      header: t('SKU ID'),
      hideOnMobile: true,
      render: (product) =>
        product.skuId ? <code>{product.skuId}</code> : '-',
    },
    {
      key: 'name',
      header: t('SKU Seller'),
      render: (product) => <strong>{product.sellerSku || product.name}</strong>,
    },
    {
      key: 'typeCode',
      header: t('Kategori'),
      render: (product) => (
        <span>
          <strong>{product.typeCode || '-'}</strong>
          <span className="d-block gh-text-secondary text-muted-gh">
            {product.type}
          </span>
        </span>
      ),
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
      render: (product) => formatRupiah(effectivePrice(product)),
    },
    {
      key: 'hpp',
      header: 'HPP',
      align: 'end',
      render: (product) =>
        effectiveHpp(product) ? (
          <span>
            {formatRupiah(effectiveHpp(product))}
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
        effectiveHpp(product) && effectivePrice(product)
          ? formatPercent(
              (effectivePrice(product) - effectiveHpp(product)) / effectivePrice(product),
            )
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
      render: (product) =>
        canEditProduct ? (
          <div className="d-flex justify-content-end gap-1">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => openForm(product)}
              aria-label={t('Ubah {name}', { name: product.name })}
            >
              <Icon name="edit" size={16} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => handleDelete(product)}
              aria-label={t('Hapus {name}', { name: product.name })}
            >
              <Icon name="delete" size={16} />
            </button>
          </div>
        ) : (
          <span className="text-muted-gh">–</span>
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
          canEditProduct ? (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={openCategoryForm}
            >
              <Icon name="plus" size={16} /> {t('Tambah kategori')}
            </button>
          ) : undefined
        }
      >
        <TableToolbar
          searchId="product-search"
          searchName="productSearch"
          searchLabel={t('Cari SKU Seller')}
          searchPlaceholder={t('Cari SKU Seller')}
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
        title={t('Ubah produk')}
        subtitle={t('HPP diinput manual per produk dan dipakai untuk menghitung laba kotor.')}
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
            <p className="fw-semibold">{form.name}</p>
            <p className="gh-text-secondary text-muted-gh small">
              {t('SKU ID (dari platform, tidak dapat diubah):')}{' '}
              <code>{form.skuId || '-'}</code>
            </p>
            <FormField
              label={t('SKU Seller (ditentukan penjual)')}
              name="sellerSku"
              value={form.sellerSku}
              error={errors.sellerSku}
              hint={t('Kode KMJ/HEM/KAIN pada SKU Seller menentukan kategori produk.')}
              onChange={(event) => setForm({ ...form, sellerSku: event.target.value })}
            />
            <FormField
              as="select"
              label={t('Kategori')}
              name="typeCode"
              value={form.typeCode || ''}
              onChange={(event) => setForm({ ...form, typeCode: event.target.value })}
            >
              {categories.map((category) => (
                <option key={category.code} value={category.code}>
                  {`${category.code} · ${category.label}`}
                </option>
              ))}
            </FormField>
            <FormField
              type="number"
              min="0"
              label={t('Harga jual (Rp)')}
              name="price"
              value={form.price}
              error={errors.price}
              hint={t('Harga jual = SKU Unit Original Price − SKU Seller Discount.')}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
            />
            <FormField
              type="number"
              min="0"
              label={t('HPP per produk (Rp)')}
              name="hpp"
              value={form.hpp ?? ''}
              error={errors.hpp}
              disabled={!canEditHpp}
              hint={t(
                'HPP diinput manual per produk. Di laporan, HPP dijumlahkan per kategori KMJ/HEM/KAIN.',
              )}
              onChange={(event) => setForm({ ...form, hpp: event.target.value })}
            />
            <p className="gh-text-secondary text-muted-gh small">
              {t(
                'SKU ID dan Order ID berasal dari file pesanan dan tidak dapat diubah dari sini.',
              )}
            </p>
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

      <ModalDialog
        open={Boolean(catForm)}
        onClose={() => setCatForm(null)}
        title={t('Tambah kategori produk')}
        subtitle={t('Kategori baru dapat dipakai untuk mengelompokkan produk dan HPP.')}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setCatForm(null)}
            >
              {t('Batal')}
            </button>
            <button type="button" className="btn btn-gold" onClick={submitCategory}>
              {t('Simpan kategori')}
            </button>
          </>
        }
      >
        {catForm && (
          <>
            <FormField
              label={t('Kode kategori (2–8 huruf/angka)')}
              name="categoryCode"
              value={catForm.code}
              error={catErrors.code}
              placeholder="TAS"
              hint={t('Kode ini dipakai pada SKU Seller, misalnya TAS-...')}
              onChange={(event) =>
                setCatForm({ ...catForm, code: event.target.value.toUpperCase() })
              }
            />
            <FormField
              label={t('Nama kategori')}
              name="categoryLabel"
              value={catForm.label}
              error={catErrors.label}
              placeholder={t('Tas')}
              onChange={(event) => setCatForm({ ...catForm, label: event.target.value })}
            />
            <p className="gh-text-secondary text-muted-gh small mb-0">
              {t('Kategori tersedia saat ini:')}{' '}
              {categories.map((item) => `${item.code} · ${item.label}`).join(', ')}
            </p>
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
