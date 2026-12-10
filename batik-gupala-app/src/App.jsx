import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import LoadingIndicator from './components/LoadingIndicator.jsx';
import LoginPage from './pages/LoginPage.jsx';

const AppLayout = lazy(() => import('./components/AppLayout.jsx'));
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const ReceivablesPage = lazy(() => import('./pages/ReceivablesPage.jsx'));
const WithdrawalsPage = lazy(() => import('./pages/WithdrawalsPage.jsx'));
const ImportDataPage = lazy(() => import('./pages/ImportDataPage.jsx'));
const ImportHistoryPage = lazy(() => import('./pages/ImportHistoryPage.jsx'));
const DataQualityPage = lazy(() => import('./pages/DataQualityPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const PageNotFound = lazy(() => import('./pages/PageNotFound.jsx'));

export default function App() {
  return (
    <Suspense fallback={<LoadingIndicator />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="receivables" element={<ReceivablesPage />} />
          <Route path="withdrawals" element={<WithdrawalsPage />} />
          <Route path="data/import" element={<ImportDataPage />} />
          <Route path="data/history" element={<ImportHistoryPage />} />
          <Route path="data/quality" element={<DataQualityPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="*" element={<PageNotFound />} />
        </Route>
        <Route path="/masuk" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
