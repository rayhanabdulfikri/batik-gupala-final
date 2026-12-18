import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const featureList = [
  { text: 'Import file CSV / Excel melalui layanan server.', color: 'text-success' },
  {
    text: 'Pantau penjualan, produk, dan biaya dalam satu tempat.',
    color: 'text-warning',
  },
  { text: 'Siapkan laporan finansial untuk evaluasi usaha.', color: 'text-danger' },
];

/*
 * DUMMY-DATA: akun uji di database pengembangan (dibuat lewat koleksi Postman, folder "0. Auth").
 * Hapus daftar ini sebelum deployment.
 */
const demoAccounts = [
  { role: 'Superadmin', email: 'admin@uji.local', password: 'rahasia-uji-123' },
  { role: 'Executive', email: 'exec@uji.local', password: 'rahasia-uji-123' },
];

export default function LoginPage() {
  const { user, isLoading: isCheckingSession, login } = useAuth();
  const { t } = useLanguage();
  const { notify } = useUI();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useDocumentTitle(t('Masuk'));

  if (isCheckingSession) {
    return <LoadingIndicator />;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  const validate = () => {
    const nextErrors = {};
    // Login lewat Better Auth memakai email; spasi di awal/akhir diabaikan.
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      nextErrors.email = t('Masukkan email yang valid.');
    }
    if (password.length < 4) {
      nextErrors.password = t('Kata sandi minimal 4 karakter.');
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    setIsLoading(true);
    try {
      const account = await login(email, password);
      notify(
        'success',
        t('Selamat datang, {name}', { name: account.name.split(' ')[0] }),
      );
      navigate(location.state?.from || '/', { replace: true });
    } catch (error) {
      setErrors({ form: t(error.message) });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="row g-0 min-vh-100">
      <section className="col-lg-6 gh-login-brand d-none d-lg-flex flex-column justify-content-between">
        <div className="d-flex align-items-center gap-3">
          <img
            src="/logo-gupala.png"
            width="48"
            height="48"
            alt="Logo Batik Gupala"
            className="gh-brand-logo"
          />
          <div className="lh-sm">
            <strong className="d-block text-white gh-login-brand-name">
              Gupala Business Hub
            </strong>
            <span className="gh-text-ivory gh-text-secondary">Batik Gupala</span>
          </div>
        </div>

        <div className="gh-login-copy">
          <h1 className="gh-login-heading">
            {t('Seluruh performa penjualan batik Anda, dalam satu dasbor.')}
          </h1>
          <p className="gh-login-lead">
            {t(
              'Pantau revenue, peringkat produk, dan performa iklan tanpa rekap manual.',
            )}
          </p>
          <ul className="list-unstyled d-grid gap-3 mb-0">
            {featureList.map((feature) => (
              <li
                key={feature.text}
                className="d-flex align-items-start gap-3 text-white"
              >
                <Icon
                  name="success"
                  size={22}
                  strokeWidth={2.2}
                  className={feature.color}
                />
                <span>{t(feature.text)}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="gh-text-ivory fw-bold mb-0 gh-text-secondary">
          © 2026 Batik Gupala. All Rights Reserved.
        </p>
      </section>

      <main className="col-lg-6 gh-login-panel d-flex flex-column">
        <div className="d-flex justify-content-between align-items-center p-3 p-md-4">
          <div className="d-flex align-items-center gap-2 d-lg-none">
            <img
              src="/logo-gupala.png"
              width="40"
              height="40"
              alt="Logo Batik Gupala"
              className="gh-brand-logo"
            />
            <strong>Gupala Business Hub</strong>
          </div>
        </div>

        <div className="flex-grow-1 d-flex align-items-center justify-content-center px-3 pb-5">
          <form className="gh-login-form w-100" onSubmit={handleSubmit} noValidate>
            <h2 className="gh-login-title">{t('Selamat datang kembali')}</h2>
            <p className="text-muted-gh mb-4">
              {t('Masuk untuk membuka dasbor bisnis Anda.')}
            </p>

            {errors.form && (
              <div className="alert alert-danger" role="alert">
                {errors.form}
              </div>
            )}

            <div className="mb-3">
              <label htmlFor="login-email" className="form-label gh-label">
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                className={`form-control gh-input-lg ${errors.email ? 'is-invalid' : ''}`}
                placeholder="nama@gupalabatik.id"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              {errors.email && (
                <div className="invalid-feedback d-block">{errors.email}</div>
              )}
            </div>

            <div className="mb-3">
              <label htmlFor="login-password" className="form-label gh-label">
                {t('Kata sandi')}
              </label>
              <div className="gh-password">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`form-control gh-input-lg ${errors.password ? 'is-invalid' : ''}`}
                  placeholder={t('Masukkan kata sandi')}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="gh-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? t('Sembunyikan kata sandi') : t('Tampilkan kata sandi')
                  }
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
              {errors.password && (
                <div className="invalid-feedback d-block">{errors.password}</div>
              )}
            </div>

            <div className="d-flex justify-content-between align-items-center mb-4">
              <div className="form-check mb-0">
                <input
                  id="login-remember"
                  name="rememberMe"
                  type="checkbox"
                  className="form-check-input"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <label htmlFor="login-remember" className="form-check-label">
                  {t('Ingat saya')}
                </label>
              </div>
              <button
                type="button"
                className="btn btn-link p-0 gh-link"
                onClick={() => setShowHelp(!showHelp)}
                aria-expanded={showHelp}
              >
                {t('Lupa kata sandi?')}
              </button>
            </div>

            {showHelp && (
              <div className="alert alert-warning" role="status">
                {t('Hubungi Superadmin untuk mengatur ulang kata sandi Anda.')}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-gold btn-lg w-100"
              disabled={isLoading}
            >
              {isLoading ? t('Memproses...') : t('Masuk')}
            </button>

            <p className="text-center text-muted-gh gh-text-secondary mt-4">
              {t('Belum punya akun? Hubungi Superadmin untuk mendapatkan undangan.')}
            </p>

            {/* DUMMY-DATA: akun demo, hapus blok ini sebelum deployment */}
            <fieldset className="gh-demo-box">
              <legend className="gh-label">{t('Akun demo')}</legend>
              <div className="d-flex flex-wrap gap-2">
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                    }}
                  >
                    {t(account.role)}
                  </button>
                ))}
              </div>
            </fieldset>
          </form>
        </div>
      </main>
    </div>
  );
}
