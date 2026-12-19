import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  changePassword,
  deleteAccount,
  updateAvatar,
  updateEmail,
  updateProfile,
  type AuthUser,
} from './auth.ts';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const DANGER_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-200 transition duration-200 hover:bg-red-500/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const FIELD_CLASS = `w-full rounded-lg border border-line bg-graphite-deep/70 px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none ${FOCUS_RING}`;
const LABEL_CLASS = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase';
const SECTION_CLASS = 'rounded-2xl border border-line/70 bg-card p-5 shadow-card sm:p-6';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

function initials(user: AuthUser): string {
  const first = user.firstName.trim().charAt(0).toUpperCase();
  const last = user.lastName.trim().charAt(0).toUpperCase();
  return `${first}${last}` || 'U';
}

async function readAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Avatar image is too large. Please use an image up to 2 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

  // Normalize large photos into a small square avatar to keep storage bounded.
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not load the selected image.'));
    img.onload = () => resolve(img);
    img.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;

  const scale = Math.max(size / image.width, size / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const x = (size - width) / 2;
  const y = (size - height) / 2;
  context.fillStyle = '#1C1C1C';
  context.fillRect(0, 0, size, size);
  context.drawImage(image, x, y, width, height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function Notice({ kind, message }: { kind: 'error' | 'success'; message: string }) {
  const classes =
    kind === 'error'
      ? 'border-red-500/30 bg-red-500/5 text-red-200'
      : 'border-accent/30 bg-accent/10 text-accent';
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${classes}`}>
      {message}
    </p>
  );
}

export default function MyAccountPage({
  user,
  onBack,
  onUserChange,
  onAccountDeleted,
}: {
  user: AuthUser;
  onBack: () => void;
  onUserChange: (user: AuthUser) => void;
  onAccountDeleted: () => void;
}) {
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [email, setEmail] = useState(user.email);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSaved, setEmailSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSaved, setAvatarSaved] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError(null);
    setProfileSaved(false);
    try {
      const updated = await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      onUserChange(updated);
      setProfileSaved(true);
    } catch (error) {
      setProfileError(errorMessage(error, 'Could not update your profile.'));
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    setEmailSaved(false);
    try {
      const updated = await updateEmail({ email: email.trim() });
      onUserChange(updated);
      setEmailSaved(true);
    } catch (error) {
      setEmailError(errorMessage(error, 'Could not update your email.'));
    } finally {
      setEmailBusy(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
    } catch (error) {
      setPasswordError(errorMessage(error, 'Could not change your password.'));
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarSaved(false);
    try {
      const avatarDataUrl = await readAvatarFile(file);
      const updated = await updateAvatar(avatarDataUrl);
      onUserChange(updated);
      setAvatarSaved(true);
    } catch (error) {
      setAvatarError(errorMessage(error, 'Could not update your avatar.'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarSaved(false);
    try {
      const updated = await updateAvatar(null);
      onUserChange(updated);
      setAvatarSaved(true);
    } catch (error) {
      setAvatarError(errorMessage(error, 'Could not remove your avatar.'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      onAccountDeleted();
    } catch (error) {
      setDeleteError(errorMessage(error, 'Could not delete your account.'));
      setDeleteBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M15 10H5M9 6l-4 4 4 4" />
        </svg>
        Back to movies
      </button>

      <div className="mt-6 flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line/70 bg-raised text-base font-semibold text-ink">
          {user.avatarDataUrl ? (
            <img src={user.avatarDataUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden="true">{initials(user)}</span>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">My Account</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {user.firstName} {user.lastName}
          </h1>
          <p className="mt-1 text-sm text-muted">Manage your personal details, email, password and photo.</p>
        </div>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="profile-photo-heading" className={SECTION_CLASS}>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Profile & Avatar</p>
          <h2 id="profile-photo-heading" className="mt-2 text-lg font-semibold text-ink">Profile photo</h2>
          <p className="mt-1 text-sm text-muted">Upload a personal photo. It will be saved in your account.</p>

          <div className="mt-5 flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line/70 bg-graphite-deep text-xl font-semibold text-ink">
              {user.avatarDataUrl ? (
                <img src={user.avatarDataUrl} alt="Current profile photo" className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden="true">{initials(user)}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload profile photo"
                className="hidden"
                onChange={(event) => void handleAvatarChange(event)}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarBusy}
                className={SECONDARY_BUTTON}
              >
                {avatarBusy ? 'Saving…' : user.avatarDataUrl ? 'Replace photo' : 'Upload photo'}
              </button>
              {user.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => void handleRemoveAvatar()}
                  disabled={avatarBusy}
                  className={SECONDARY_BUTTON}
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {avatarError && <Notice kind="error" message={avatarError} />}
            {avatarSaved && <Notice kind="success" message="Profile photo saved." />}
          </div>
        </section>

        <section aria-labelledby="personal-account-heading" className={SECTION_CLASS}>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Personal Account</p>
          <h2 id="personal-account-heading" className="mt-2 text-lg font-semibold text-ink">Name</h2>
          <p className="mt-1 text-sm text-muted">Update the first and last name on your account.</p>

          <form onSubmit={handleProfileSubmit} className="mt-5 flex flex-col gap-4">
            <label className={LABEL_CLASS}>
              First Name
              <input
                type="text"
                name="firstName"
                autoComplete="given-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                className={FIELD_CLASS}
                required
              />
            </label>
            <label className={LABEL_CLASS}>
              Last Name
              <input
                type="text"
                name="lastName"
                autoComplete="family-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                className={FIELD_CLASS}
                required
              />
            </label>
            {profileError && <Notice kind="error" message={profileError} />}
            {profileSaved && <Notice kind="success" message="Name saved." />}
            <div>
              <button type="submit" disabled={profileBusy} className={PRIMARY_BUTTON}>
                {profileBusy ? 'Saving…' : 'Save name'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby="email-heading" className={SECTION_CLASS}>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Email Address</p>
          <h2 id="email-heading" className="mt-2 text-lg font-semibold text-ink">Email</h2>
          <p className="mt-1 text-sm text-muted">Change the email address you use to sign in.</p>

          <form onSubmit={handleEmailSubmit} className="mt-5 flex flex-col gap-4">
            <label className={LABEL_CLASS}>
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD_CLASS}
                required
              />
            </label>
            {emailError && <Notice kind="error" message={emailError} />}
            {emailSaved && <Notice kind="success" message="Email saved." />}
            <div>
              <button type="submit" disabled={emailBusy} className={PRIMARY_BUTTON}>
                {emailBusy ? 'Saving…' : 'Save email'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby="password-heading" className={SECTION_CLASS}>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Change Password</p>
          <h2 id="password-heading" className="mt-2 text-lg font-semibold text-ink">Password</h2>
          <p className="mt-1 text-sm text-muted">Use your current password to set a new one.</p>

          <form onSubmit={handlePasswordSubmit} className="mt-5 flex flex-col gap-4">
            <label className={LABEL_CLASS}>
              Current password
              <input
                type="password"
                name="currentPassword"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className={FIELD_CLASS}
                required
              />
            </label>
            <label className={LABEL_CLASS}>
              New password
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                className={FIELD_CLASS}
                required
              />
            </label>
            <label className={LABEL_CLASS}>
              Confirm new password
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                className={FIELD_CLASS}
                required
              />
            </label>
            {passwordError && <Notice kind="error" message={passwordError} />}
            {passwordSaved && <Notice kind="success" message="Password changed." />}
            <div>
              <button type="submit" disabled={passwordBusy} className={PRIMARY_BUTTON}>
                {passwordBusy ? 'Saving…' : 'Change password'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section aria-labelledby="delete-account-heading" className={`${SECTION_CLASS} mt-5 border-red-500/20`}>
        <p className="text-xs font-semibold tracking-[0.2em] text-red-300 uppercase">Delete Account</p>
        <h2 id="delete-account-heading" className="mt-2 text-lg font-semibold text-ink">Delete account</h2>
        <p className="mt-1 text-sm text-muted">
          This permanently deletes your account and your saved library. This action cannot be undone.
        </p>
        {deleteArmed && !deleteBusy && (
          <p role="status" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
            Are you sure? Click "Delete account permanently" again to confirm.
          </p>
        )}
        {deleteError && <div className="mt-4"><Notice kind="error" message={deleteError} /></div>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleDeleteAccount()}
            disabled={deleteBusy}
            className={DANGER_BUTTON}
          >
            {deleteBusy ? 'Deleting…' : deleteArmed ? 'Delete account permanently' : 'Delete account'}
          </button>
          {deleteArmed && !deleteBusy && (
            <button type="button" onClick={() => setDeleteArmed(false)} className={SECONDARY_BUTTON}>
              Cancel
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
