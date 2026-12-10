import { initials } from '../utils/format.js';

// Menampilkan foto profil bila ada, jika tidak memakai inisial nama.
export default function Avatar({ user, size = 36 }) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (user.avatar) {
    return (
      <img
        src={user.avatar}
        alt={`Foto profil ${user.name}`}
        width={size}
        height={size}
        className="gh-avatar"
        style={style}
      />
    );
  }
  return (
    <span className="gh-avatar" style={style} aria-hidden="true">
      {initials(user.name)}
    </span>
  );
}
