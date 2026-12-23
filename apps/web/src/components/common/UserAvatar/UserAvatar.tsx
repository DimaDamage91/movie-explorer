import type { AuthUser } from '../../../types/auth.ts';
import './UserAvatar.css';

export default function UserAvatar({ user }: { user: AuthUser }) {
  const initials =
    `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase() || 'U';

  return (
    <span aria-hidden="true" className="user-avatar">
      {user.avatarDataUrl ? (
        <img src={user.avatarDataUrl} alt="" className="user-avatar__image" />
      ) : (
        initials
      )}
    </span>
  );
}
