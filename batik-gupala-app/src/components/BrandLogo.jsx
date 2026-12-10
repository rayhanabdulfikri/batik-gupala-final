export default function BrandLogo({ size = 40, variant = 'light' }) {
  return (
    <div className="d-flex align-items-center gap-3">
      <img
        src="/logo-gupala.png"
        width={size}
        height={size}
        alt="Logo Batik Gupala"
        className="gh-brand-logo"
      />
      <div className="gh-brand-text d-flex flex-column">
        <strong className={variant === 'dark' ? 'text-white' : 'text-body'}>
          GUPALA
        </strong>
        <span
          className={`gh-brand-subtitle ${variant === 'dark' ? 'gh-text-ivory' : 'text-muted-gh'}`}
        >
          BUSINESS HUB
        </span>
      </div>
    </div>
  );
}
