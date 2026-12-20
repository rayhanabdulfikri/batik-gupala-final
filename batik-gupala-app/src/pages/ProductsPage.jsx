import { useMemo, useState } from 'react';
import DataTable from '../components/DataTable.jsx';
import MultiFilter, { emptyFilterValue } from '../components/MultiFilter.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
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
import useApiQuery from '../hooks/useApiQuery.js';
import useDebounce from '../hooks/useDebounce.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { productsApi } from '../services/api.js';
import { normalizeSellerSku } from '../utils/normalizers.js';
import { formatNumber, formatPercent, formatRupiah } from '../utils/format.js';

// Batas maksimal GET /api/products per permintaan; tabel membagi halamannya di browser.
const FETCH_LIMIT = 500;

const buildProductFilterFields = (categories) => [
  {
    key: 'types',
    label: 'Jenis produk',
    type: 'checkbox',
    options: categories.map((category) => ({
      value: category.code,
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

// Kategori bawaan dipakai laporan keuangan, tidak dapat dihapus.
const BUILTIN_CATEGORY_CODES = ['KMJ', 'HEM', 'KAIN'];

const HPP_STATUS_QUERY = { filled: 'terisi', missing: 'kosong' };

// Field API -> field formulir, untuk menampilkan galat validasi server di tempatnya.
const FORM_FIELD_BY_API = {
  sellerSku: 'sellerSku',
  kodeKategori: 'typeCode',
  hargaJual: 'price',
  hpp: 'hpp',
};

const rangeQuery = (range) => ({
  min: range?.min === '' || range?.min === undefined ? undefined : range.min,
  max: range?.max === '' || range?.max === undefined ? undefined : range.max,
});

// Produk dari API -> baris tabel.
const toRow = (item) => ({
  key: item.sellerSku,
  sellerSku: item.sellerSku,
  skuIds: item.idSku || [],
  typeCode: item.kodeKategori,
  type: item.kategori,
  price: Number(item.hargaJual) || 0,
  priceSource: item.sumberHarga,
  catalogPrice: item.hargaJualKatalog,
  hpp: item.hpp === null || item.hpp === undefined ? null : Number(item.hpp),
  hppDummy: item.hppDummy,
  margin: item.margin === null || item.margin === undefined ? null : Number(item.margin),
  sold: Number(item.terjual) || 0,
  active: item.aktif,
});

function ProductsContent() {
  const { t } = useLanguage();
  const { can, isSuperadmin } = useAuth();
  const { notify, confirm } = useUI();
  // Katalog lokal tetap diperbarui agar laporan yang masih menghitung di browser memakai HPP terbaru.
  const {
    products: localProducts,
    saveProduct: saveLocalProduct,
    deleteProduct: deleteLocalProduct,
    saveCategory: saveLocalCategory,
    deleteCategory: deleteLocalCategory,
  } = useData();
  const [query, setQuery] = useState('');
  const keyword = useDebounce(query, 300).trim();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [catForm, setCatForm] = useState(null);
  const [catErrors, setCatErrors] = useState({});
  const [catManager, setCatManager] = useState(false);
  const [deletingCode, setDeletingCode] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const canEditHpp = can('product.hpp');
  const canEditProduct = can('product.edit');
  const canDeleteCategory = isSuperadmin;

  // GET /api/product-categories
  const categoryQuery = useApiQuery(() => productsApi.listCategories(), []);
  const categories = useMemo(
    () =>
      (categoryQuery.data || []).map((item) => ({
        code: item.kode,
        label: item.label,
        count: item.jumlahProduk,
      })),
    [categoryQuery.data],
  );
  const productFilterFields = useMemo(
    () => buildProductFilterFields(categories),
    [categories],
  );
  const [filters, setFilters] = useState(() => emptyFilterValue(productFilterFields));

  // GET /api/products/ringkasan: kartu statistik dihitung dari seluruh katalog.
  const summary = useApiQuery(() => productsApi.getSummary(), []);

  // GET /api/products: pencarian, filter, dan urutan (terlaris dulu) dikerjakan server.
  const price = rangeQuery(filters.price);
  const hpp = rangeQuery(filters.hpp);
  const typesKey = (filters.types || []).join(',');
  const list = useApiQuery(
    () =>
      productsApi.listProducts({
        q: keyword || undefined,
        kategori: typesKey || undefined,
        statusHpp: HPP_STATUS_QUERY[filters.hppStatus],
        hargaMin: price.min,
        hargaMax: price.max,
        hppMin: hpp.min,
        hppMax: hpp.max,
        limit: FETCH_LIMIT,
      }),
    [keyword, typesKey, filters.hppStatus, price.min, price.max, hpp.min, hpp.max],
  );
  const rows = useMemo(() => (list.data || []).map(toRow), [list.data]);
  const total = list.meta?.total ?? rows.length;

  const reloadAll = () => {
    list.reload();
    summary.reload();
    categoryQuery.reload();
  };

  if (summary.data && summary.data.totalProduk === 0) {
    return <NoDataGuard hasData={false} />;
  }

  const totalProducts = summary.data?.totalProduk ?? 0;
  const filledCount = summary.data?.hppTerisi ?? 0;
  const averageMargin =
    summary.data?.rataRataMargin === null || summary.data?.rataRataMargin === undefined
      ? null
      : Number(summary.data.rataRataMargin);

  const openForm = (product) => {
    setErrors({});
    setForm({
      original: product,
      sellerSku: product.sellerSku,
      typeCode: product.typeCode || '',
      price: product.price,
      hpp: product.hpp ?? '',
      active: product.active ?? true,
    });
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!normalizeSellerSku(form.sellerSku)) {
      nextErrors.sellerSku = t('SKU Seller wajib diisi.');
    }
    if (!(Number(form.price) > 0)) {
      nextErrors.price = t('Harga jual harus lebih dari 0.');
    }
    if (canEditHpp && (form.hpp === '' || !(Number(form.hpp) >= 0))) {
      nextErrors.hpp = t('Isi HPP (angka 0 atau lebih).');
    }
    return nextErrors;
  };

  // Hanya field yang berubah yang dikirim ke PATCH /api/products/:sellerSku.
  const buildChanges = () => {
    const { original } = form;
    const changes = {};
    const sellerSku = normalizeSellerSku(form.sellerSku);
    if (sellerSku !== original.sellerSku) {
      changes.sellerSku = sellerSku;
    }
    if (form.typeCode && form.typeCode !== original.typeCode) {
      changes.kodeKategori = form.typeCode;
    }
    if (Number(form.price) !== original.price) {
      changes.hargaJual = Number(form.price);
    }
    if (canEditHpp && Number(form.hpp) !== original.hpp) {
      changes.hpp = Number(form.hpp);
    }
    if (Boolean(form.active) !== Boolean(original.active)) {
      changes.aktif = Boolean(form.active);
    }
    return changes;
  };

  const syncLocalProduct = (previousKey, updated) => {
    const local = localProducts.find((item) => item.key === previousKey);
    if (!local) {
      return;
    }
    saveLocalProduct({
      ...local,
      previousKey,
      sellerSku: updated.sellerSku,
      typeCode: updated.kodeKategori,
      price: Number(updated.hargaJualKatalog ?? updated.hargaJual) || 0,
      hpp: Number(updated.hpp) || 0,
      active: updated.aktif,
    });
  };

  const submitForm = async () => {
    const nextErrors = validateForm();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    const changes = buildChanges();
    if (Object.keys(changes).length === 0) {
      setForm(null);
      return;
    }
    const previousKey = form.original.sellerSku;
    setIsSaving(true);
    try {
      const response = await productsApi.updateProduct(previousKey, changes);
      syncLocalProduct(previousKey, response.data);
      notify('success', t('Produk diperbarui'));
      setForm(null);
      reloadAll();
    } catch (error) {
      const fieldErrors = {};
      if (error.code === 'PRODUCT_EXISTS') {
        fieldErrors.sellerSku = t('SKU Seller sudah dipakai produk lain.');
      } else if (error.code === 'CATEGORY_NOT_FOUND') {
        fieldErrors.typeCode = t('Kategori belum terdaftar.');
      } else {
        (error.errors || []).forEach((item) => {
          const field = FORM_FIELD_BY_API[item.field];
          if (field && !fieldErrors[field]) {
            fieldErrors[field] = t(item.message);
          }
        });
      }
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      } else {
        notify('danger', t('Produk gagal disimpan'), t(error.message));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const openCategoryForm = () => {
    setCatErrors({});
    setCatForm({ code: '', label: '' });
  };

  const submitCategory = async () => {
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
    setIsSaving(true);
    try {
      const response = await productsApi.createCategory(code, label);
      saveLocalCategory({ code: response.data.kode, label: response.data.label });
      notify('success', t('Kategori ditambahkan'));
      setCatForm(null);
      categoryQuery.reload();
    } catch (error) {
      if (error.code === 'CATEGORY_EXISTS') {
        setCatErrors({ code: t('Kode kategori sudah dipakai.') });
      } else {
        notify('danger', t('Kategori gagal ditambahkan'), t(error.message));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCategory = async (category) => {
    const isConfirmed = await confirm({
      title: t('Hapus kategori?'),
      message: t(
        'Kategori "{name}" ({code}) dihapus dari daftar. Produk dan riwayat transaksi tidak berubah.',
        { name: category.label, code: category.code },
      ),
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (!isConfirmed) {
      return;
    }
    setDeletingCode(category.code);
    try {
      await productsApi.deleteCategory(category.code);
      deleteLocalCategory(category.code);
      notify('success', t('Kategori dihapus'));
      categoryQuery.reload();
    } catch (error) {
      notify('danger', t('Kategori gagal dihapus'), t(error.message));
      if (error.status === 404) {
        categoryQuery.reload();
      }
    } finally {
      setDeletingCode('');
    }
  };

  const handleDelete = async (product) => {
    const isConfirmed = await confirm({
      title: t('Hapus produk?'),
      message: t(
        '"{name}" dihapus dari katalog. Riwayat transaksi tidak berubah; produk muncul lagi bila SKU Seller ini ada di impor pesanan berikutnya.',
        { name: product.sellerSku },
      ),
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (!isConfirmed) {
      return;
    }
    try {
      await productsApi.deleteProduct(product.sellerSku);
      deleteLocalProduct(product.sellerSku);
      notify('success', t('Produk dihapus'));
      reloadAll();
    } catch (error) {
      notify('danger', t('Produk gagal dihapus'), t(error.message));
      if (error.status === 404) {
        reloadAll();
      }
    }
  };

  const columns = [
    {
      key: 'skuId',
      header: t('SKU ID'),
      hideOnMobile: true,
      render: (product) =>
        product.skuIds.length ? (
          <span>
            <code>{product.skuIds[0]}</code>
            {product.skuIds.length > 1 && (
              <span className="d-block gh-text-secondary text-muted-gh">
                {t('+{count} SKU ID lain', { count: product.skuIds.length - 1 })}
              </span>
            )}
          </span>
        ) : (
          '-'
        ),
    },
    {
      key: 'name',
      header: t('SKU Seller'),
      render: (product) => <strong>{product.sellerSku}</strong>,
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
      render: (product) => `${formatNumber(product.sold)} pcs`,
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
        product.hpp > 0 ? (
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
        product.margin === null ? '-' : formatPercent(product.margin),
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
              aria-label={t('Ubah {name}', { name: product.sellerSku })}
            >
              <Icon name="edit" size={16} />
            </button>
            {isSuperadmin && (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => handleDelete(product)}
                aria-label={t('Hapus {name}', { name: product.sellerSku })}
              >
                <Icon name="delete" size={16} />
              </button>
            )}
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
            value={summary.data ? formatNumber(summary.data.produkAktif) : '–'}
            hint={t('{count} produk dalam katalog', {
              count: formatNumber(totalProducts),
            })}
          />
        </div>
        <div className="col-md-4">
          <StatCard
            label={t('HPP terisi')}
            value={summary.data ? `${filledCount} / ${totalProducts}` : '–'}
            hint={
              filledCount < totalProducts
                ? t('Lengkapi HPP agar margin akurat')
                : t('Semua HPP lengkap')
            }
            tone={filledCount < totalProducts ? 'warn' : ''}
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
        subtitle={t('{count} data ditampilkan', { count: formatNumber(total) })}
        action={
          isSuperadmin ? (
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setCatManager(true)}
              >
                <Icon name="edit" size={16} /> {t('Kelola kategori')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={openCategoryForm}
              >
                <Icon name="plus" size={16} /> {t('Tambah kategori')}
              </button>
            </div>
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
        {list.error && (
          <div className="gh-result gh-result-fail m-3" role="alert">
            <Icon name="alert" size={20} />
            <div>
              <strong className="d-block">
                {t('Katalog produk tidak dapat dimuat')}
              </strong>
              <span>{t(list.error.message)}</span>
            </div>
          </div>
        )}
        {total > rows.length && (
          <p className="gh-text-micro text-muted-gh px-3 mb-0">
            {t(
              'Menampilkan {shown} dari {total} produk terlaris. Gunakan pencarian atau filter.',
              { shown: formatNumber(rows.length), total: formatNumber(total) },
            )}
          </p>
        )}
        {list.isLoading && !list.data && <LoadingIndicator />}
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
            <button
              type="button"
              className="btn btn-gold"
              onClick={submitForm}
              disabled={isSaving}
            >
              {isSaving ? t('Menyimpan...') : t('Simpan')}
            </button>
          </>
        }
      >
        {form && (
          <>
            <p className="fw-semibold">{form.original.sellerSku}</p>
            <p className="gh-text-secondary text-muted-gh small">
              {t('SKU ID (dari platform, tidak dapat diubah):')}{' '}
              {form.original.skuIds.length
                ? form.original.skuIds.map((id, index) => (
                    <span key={id}>
                      {index > 0 && ', '}
                      <code>{id}</code>
                    </span>
                  ))
                : '-'}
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
              error={errors.typeCode}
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
              hint={
                form.original.priceSource === 'transaksi'
                  ? t(
                      'Harga di tabel diambil dari transaksi terbaru (SKU Unit Original Price − SKU Seller Discount). Nilai yang disimpan di sini dipakai bila belum ada transaksi.',
                    )
                  : t('Harga jual = SKU Unit Original Price − SKU Seller Discount.')
              }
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
            <button
              type="button"
              className="btn btn-gold"
              onClick={submitCategory}
              disabled={isSaving}
            >
              {isSaving ? t('Menyimpan...') : t('Simpan kategori')}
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

      <ModalDialog
        open={catManager}
        onClose={() => setCatManager(false)}
        title={t('Kelola kategori produk')}
        subtitle={t(
          'Kategori bawaan KMJ/HEM/KAIN dan kategori yang masih dipakai produk tidak dapat dihapus.',
        )}
        footer={
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setCatManager(false)}
          >
            {t('Tutup')}
          </button>
        }
      >
        {categoryQuery.isLoading && !categories.length ? (
          <LoadingIndicator />
        ) : (
          <ul className="list-unstyled d-grid gap-2 mb-0">
            {categories.map((category) => {
              const builtin = BUILTIN_CATEGORY_CODES.includes(category.code);
              const used = Number(category.count) > 0;
              const alasan = builtin
                ? t('Kategori bawaan')
                : used
                  ? t('{count} produk masih memakai', { count: category.count })
                  : '';
              return (
                <li
                  key={category.code}
                  className="d-flex align-items-center justify-content-between gap-3 border rounded-3 px-3 py-2"
                >
                  <div>
                    <strong>{category.code}</strong> · {category.label}
                    {alasan && (
                      <span className="d-block small gh-text-secondary text-muted-gh">
                        {alasan}
                      </span>
                    )}
                  </div>
                  {canDeleteCategory && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      disabled={builtin || used || deletingCode === category.code}
                      title={
                        builtin || used
                          ? alasan
                          : t('Hapus {name}', { name: category.code })
                      }
                      aria-label={t('Hapus {name}', { name: category.code })}
                      onClick={() => handleDeleteCategory(category)}
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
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
      <ProductsContent />
    </>
  );
}
