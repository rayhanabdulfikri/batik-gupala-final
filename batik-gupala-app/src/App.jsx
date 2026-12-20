import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import LoadingIndicator from './components/LoadingIndicator.jsx';
import LoginPage from './pages/LoginPage.jsx';

const AppLayout = lazy(() => import('./components/AppLayout.jsx'));
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const FundsPage = lazy(() => import('./pages/FundsPage.jsx'));
const ImportDataPage = lazy(() => import('./pages/ImportDataPage.jsx'));
const ImportHistoryPage = lazy(() => import('./pages/ImportHistoryPage.jsx'));
const DataQualityPage = lazy(() => import('./pages/DataQualityPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const ActivityPage = lazy(() => import('./pages/ActivityPage.jsx'));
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
          <Route path="reports" element={<ReportsPage />} />
          <Route path="funds" element={<FundsPage />} />
          <Route path="expenses" element={<Navigate to="/reports" replace />} />
          <Route
            path="receivables"
            element={<Navigate to="/funds?tab=receivables" replace />}
          />
          <Route
            path="withdrawals"
            element={<Navigate to="/funds?tab=withdrawals" replace />}
          />
          <Route path="data/import" element={<ImportDataPage />} />
          <Route path="data/history" element={<ImportHistoryPage />} />
          <Route path="data/quality" element={<DataQualityPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="*" element={<PageNotFound />} />
        </Route>
        <Route path="/masuk" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
