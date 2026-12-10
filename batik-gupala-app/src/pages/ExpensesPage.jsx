import { useMemo, useState } from 'react';
import DataTable from '../components/DataTable.jsx';
import MultiFilter from '../components/MultiFilter.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Donut } from '../components/Charts.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { EXPENSE_CATEGORIES } from '../utils/constants.js';
import { filterByRange } from '../utils/metrics.js';
import { formatDate, formatPercent, formatRupiah } from '../utils/format.js';

function ExpensesContent() {
  const { t } = useLanguage();
  const { notify, confirm } = useUI();
  const { expenses, range, bounds, budget, setBudget, saveExpense, deleteExpense } =
    useData();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [budgetDraft, setBudgetDraft] = useState(null);
  const [filters, setFilters] = useState({
    categories: [],
    amount: { min: '', max: '' },
  });

  const periodExpenses = useMemo(
    () =>
      filterByRange(expenses, range.from, range.to, 'date', range.days).sort((a, b) =>
        b.date.localeCompare(a.date),
      ),
    [expenses, range],
  );
  const rows = periodExpenses.filter(
    (item) =>
      (filters.categories.length === 0 || filters.categories.includes(item.category)) &&
      (filters.amount.min === '' || item.amount >= Number(filters.amount.min)) &&
      (filters.amount.max === '' || item.amount <= Number(filters.amount.max)),
  );
  const total = periodExpenses.reduce((sum, item) => sum + item.amount, 0);
  const usedRatio = budget ? total / budget : null;

  const totalsByCategory = {};
  periodExpenses.forEach((item) => {
    totalsByCategory[item.category] =
      (totalsByCategory[item.category] || 0) + item.amount;
  });
  const chartData = Object.entries(totalsByCategory).map(([name, value]) => ({
    name: t(name),
    value,
  }));

  const expenseFilterFields = [
    {
      key: 'categories',
      label: 'Kategori pengeluaran',
      type: 'checkbox',
      options: EXPENSE_CATEGORIES.map((category) => ({ value: category, label: category })),
    },
    { key: 'amount', label: 'Nominal', type: 'range', unit: 'Rp' },
  ];

  const openForm = (expense) => {
    setErrors({});
    setForm(
      expense
        ? { ...expense }
        : {
            date: bounds.max,
            category: EXPENSE_CATEGORIES[0],
            description: '',
            amount: '',
          },
    );
  };

  const submitForm = () => {
    const nextErrors = {};
    if (!form.date) {
      nextErrors.date = t('Pilih tanggal.');
    }
    if (!form.description.trim()) {
      nextErrors.description = t('Keterangan wajib diisi.');
    }
    if (!(Number(form.amount) > 0)) {
      nextErrors.amount = t('Jumlah harus lebih dari 0.');
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    saveExpense({ ...form, amount: Number(form.amount) });
    notify('success', form.id ? t('Pengeluaran diperbarui') : t('Pengeluaran dicatat'));
    setForm(null);
  };

  const handleDelete = async (expense) => {
    const isConfirmed = await confirm({
      title: t('Hapus pengeluaran?'),
      message: `${expense.description} (${formatRupiah(expense.amount)})`,
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (isConfirmed) {
      deleteExpense(expense.id);
      notify('success', t('Pengeluaran dihapus'));
    }
  };

  const saveBudgetDraft = () => {
    if (!(Number(budgetDraft) > 0)) {
      notify('danger', t('Anggaran tidak valid'), t('Isi angka lebih dari 0.'));
      return;
    }
    setBudget(Number(budgetDraft));
    setBudgetDraft(null);
    notify('success', t('Anggaran diperbarui'));
  };

  const columns = [
    { key: 'date', header: t('Tanggal'), render: (item) => formatDate(item.date) },
    {
      key: 'category',
      header: t('Kategori'),
      render: (item) => <StatusBadge tone="gold">{item.category}</StatusBadge>,
    },
    { key: 'description', header: t('Keterangan'), hideOnMobile: true },
    {
      key: 'amount',
      header: t('Jumlah'),
      align: 'end',
      render: (item) => <strong>{formatRupiah(item.amount)}</strong>,
    },
    {
      key: 'actions',
      header: <span className="visually-hidden">{t('Aksi')}</span>,
      align: 'end',
      render: (item) => (
        <div className="d-flex justify-content-end gap-1">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => openForm(item)}
            aria-label={t('Ubah {name}', { name: item.description })}
          >
            <Icon name="edit" size={16} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={() => handleDelete(item)}
            aria-label={t('Hapus {name}', { name: item.description })}
          >
            <Icon name="delete" size={16} />
          </button>
        </div>
      ),
    },
  ];

  const usedHint =
    usedRatio === null
      ? ''
      : t('{percent} anggaran terpakai', { percent: formatPercent(usedRatio) });

  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-4">
          <StatCard
            label={t('Total pengeluaran')}
            value={formatRupiah(total)}
            hint={t('Pada periode terpilih')}
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-4">
          <StatCard
            label={t('Anggaran bulanan')}
            value={formatRupiah(budget)}
            hint={
              <button
                type="button"
                className="btn btn-link p-0 gh-link"
                onClick={() => setBudgetDraft(budget)}
              >
                {t('Ubah anggaran')}
              </button>
            }
          />
        </div>
        <div className="col-12 col-sm-6 col-lg-4">
          <StatCard
            label={t('Sisa anggaran')}
            value={formatRupiah(Math.max(budget - total, 0))}
            hint={usedHint}
            tone={usedRatio > 1 ? 'warn' : ''}
          />
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-8">
          <SectionCard
            id="expense-book"
            flush
            title={t('Buku pengeluaran')}
            subtitle={t('{count} data ditampilkan', { count: rows.length })}
            action={
              <button
                type="button"
                className="btn btn-gold btn-sm gh-icon-text"
                onClick={() => openForm(null)}
              >
                <Icon name="plus" size={16} /> {t('Catat pengeluaran')}
              </button>
            }
          >
            <div className="px-3 px-md-4 pb-3">
              <MultiFilter
                fields={expenseFilterFields}
                value={filters}
                onApply={setFilters}
              />
            </div>
            <DataTable
              caption={t('Buku pengeluaran toko')}
              columns={columns}
              rows={rows}
              pageSize={8}
              emptyTitle={t('Belum ada pengeluaran')}
              emptyText={t('Catat biaya operasional agar laba bersih akurat.')}
            />
          </SectionCard>
        </div>
        <div className="col-lg-4">
          <SectionCard
            id="expense-share"
            className="h-100"
            title={t('Porsi kategori')}
            subtitle={t('Dari total pengeluaran periode')}
          >
            <Donut data={chartData} label={t('Proporsi pengeluaran per kategori')} />
          </SectionCard>
        </div>
      </div>

      <ModalDialog
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? t('Ubah pengeluaran') : t('Catat pengeluaran')}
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
            <div className="row">
              <div className="col-6">
                <FormField
                  type="date"
                  label={t('Tanggal')}
                  name="date"
                  value={form.date}
                  error={errors.date}
                  onChange={(event) => setForm({ ...form, date: event.target.value })}
                />
              </div>
              <div className="col-6">
                <FormField
                  as="select"
                  label={t('Kategori')}
                  name="category"
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                >
                  {EXPENSE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {t(category)}
                    </option>
                  ))}
                </FormField>
              </div>
            </div>
            <FormField
              label={t('Keterangan')}
              name="description"
              value={form.description}
              error={errors.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
            <FormField
              type="number"
              min="0"
              label={t('Jumlah (Rp)')}
              name="amount"
              value={form.amount}
              error={errors.amount}
              onChange={(event) => setForm({ ...form, amount: event.target.value })}
            />
          </>
        )}
      </ModalDialog>

      <ModalDialog
        open={budgetDraft !== null}
        size="sm"
        onClose={() => setBudgetDraft(null)}
        title={t('Ubah anggaran bulanan')}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setBudgetDraft(null)}
            >
              {t('Batal')}
            </button>
            <button type="button" className="btn btn-gold" onClick={saveBudgetDraft}>
              {t('Simpan')}
            </button>
          </>
        }
      >
        <FormField
          type="number"
          min="0"
          label={t('Anggaran (Rp)')}
          name="budget"
          value={budgetDraft ?? ''}
          onChange={(event) => setBudgetDraft(event.target.value)}
        />
      </ModalDialog>
    </>
  );
}

export default function ExpensesPage() {
  const { t } = useLanguage();
  useDocumentTitle(t('Pengeluaran'));
  return (
    <>
      <PageHeader
        title={t('Pengeluaran')}
        description={t('Catat biaya operasional dan kendalikan pengeluaran toko.')}
      />
      <NoDataGuard>
        <ExpensesContent />
      </NoDataGuard>
    </>
  );
}
