import { useRef, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import {
  deleteAccount,
  requestEmailChange,
  requestPasswordReset,
  updateAvatar,
  updateProfile,
} from '../../api/auth.ts';
import type { AuthUser } from '../../types/auth.ts';
import { errorMessage, initials } from '../../utils/format.ts';
import { emailRules, nameRules, passwordRules } from '../../utils/validation.ts';
import './MyAccountPage.css';

interface NameFormValues {
  firstName: string;
  lastName: string;
}

interface EmailFormValues {
  email: string;
  password: string;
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
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={kind === 'error' ? 'notice notice--error' : 'notice notice--success'}
    >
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
  const {
    register: registerName,
    handleSubmit: handleNameSubmit,
    formState: { errors: nameErrors },
  } = useForm<NameFormValues>({
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { firstName: user.firstName, lastName: user.lastName },
  });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const {
    register: registerEmail,
    handleSubmit: handleEmailFormSubmit,
    resetField: resetEmailPassword,
    formState: { errors: emailErrors },
  } = useForm<EmailFormValues>({
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { email: user.email, password: '' },
  });
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSaved, setEmailSaved] = useState<string | null>(null);

  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSaved, setAvatarSaved] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);

  async function handleProfileSubmit(values: NameFormValues) {
    setProfileBusy(true);
    setProfileError(null);
    setProfileSaved(false);
    try {
      const updated = await updateProfile({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
      });
      onUserChange(updated);
      setProfileSaved(true);
    } catch (error) {
      setProfileError(errorMessage(error, 'Could not update your profile.'));
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleEmailSubmit(values: EmailFormValues) {
    setEmailBusy(true);
    setEmailError(null);
    setEmailSaved(null);
    try {
      const message = await requestEmailChange({
        email: values.email.trim(),
        password: values.password,
      });
      setEmailSaved(message);
      resetEmailPassword('password');
    } catch (error) {
      setEmailError(errorMessage(error, 'Could not request an email change.'));
    } finally {
      setEmailBusy(false);
    }
  }

  async function handlePasswordReset() {
    setResetBusy(true);
    setResetError(null);
    setResetMessage(null);
    try {
      const message = await requestPasswordReset(user.email);
      setResetMessage(message);
    } catch (error) {
      setResetError(errorMessage(error, 'Could not send a password reset email.'));
    } finally {
      setResetBusy(false);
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
    <div className="my-account-page">
      <button type="button" onClick={onBack} className="btn-secondary my-account-page__back">
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="my-account-page__back-icon"
        >
          <path d="M15 10H5M9 6l-4 4 4 4" />
        </svg>
        Back to movies
      </button>

      <div className="my-account-page__header">
        <div className="my-account-page__avatar">
          {user.avatarDataUrl ? (
            <img src={user.avatarDataUrl} alt="" className="my-account-page__avatar-image" />
          ) : (
            <span aria-hidden="true">{initials(user)}</span>
          )}
        </div>
        <div>
          <p className="eyebrow eyebrow--accent">My Account</p>
          <h1 className="my-account-page__name">
            {user.firstName} {user.lastName}
          </h1>
          <p className="my-account-page__subtitle">
            Manage your personal details, email, password and photo.
          </p>
        </div>
      </div>

      <div className="my-account-page__sections">
        <section aria-labelledby="profile-photo-heading" className="section-card">
          <p className="eyebrow eyebrow--muted">Profile &amp; Avatar</p>
          <h2 id="profile-photo-heading" className="my-account-page__section-title">
            Profile photo
          </h2>
          <p className="my-account-page__subtitle">
            Upload a personal photo. It will be saved in your account.
          </p>

          <div className="my-account-page__photo-row">
            <div className="my-account-page__photo">
              {user.avatarDataUrl ? (
                <img
                  src={user.avatarDataUrl}
                  alt="Current profile photo"
                  className="my-account-page__photo-image"
                />
              ) : (
                <span aria-hidden="true">{initials(user)}</span>
              )}
            </div>
            <div className="my-account-page__photo-actions">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload profile photo"
                className="my-account-page__file-input"
                onChange={(event) => void handleAvatarChange(event)}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarBusy}
                className="btn-secondary"
              >
                {avatarBusy ? 'Saving…' : user.avatarDataUrl ? 'Replace photo' : 'Upload photo'}
              </button>
              {user.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => void handleRemoveAvatar()}
                  disabled={avatarBusy}
                  className="btn-secondary"
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <div className="my-account-page__notices">
            {avatarError && <Notice kind="error" message={avatarError} />}
            {avatarSaved && <Notice kind="success" message="Profile photo saved." />}
          </div>
        </section>

        <section aria-labelledby="personal-account-heading" className="section-card">
          <p className="eyebrow eyebrow--muted">Personal Account</p>
          <h2 id="personal-account-heading" className="my-account-page__section-title">
            Name
          </h2>
          <p className="my-account-page__subtitle">
            Update the first and last name on your account.
          </p>

          <form onSubmit={handleNameSubmit(handleProfileSubmit)} noValidate className="my-account-page__form">
            <div className="field-label">
              <label htmlFor="account-first-name">First Name</label>
              <input
                id="account-first-name"
                type="text"
                autoComplete="given-name"
                aria-invalid={nameErrors.firstName ? true : undefined}
                aria-describedby={nameErrors.firstName ? 'account-first-name-error' : undefined}
                {...registerName('firstName', nameRules('First Name'))}
                className="field"
              />
              {nameErrors.firstName && (
                <p id="account-first-name-error" role="alert" className="field-error">
                  {nameErrors.firstName.message}
                </p>
              )}
            </div>
            <div className="field-label">
              <label htmlFor="account-last-name">Last Name</label>
              <input
                id="account-last-name"
                type="text"
                autoComplete="family-name"
                aria-invalid={nameErrors.lastName ? true : undefined}
                aria-describedby={nameErrors.lastName ? 'account-last-name-error' : undefined}
                {...registerName('lastName', nameRules('Last Name'))}
                className="field"
              />
              {nameErrors.lastName && (
                <p id="account-last-name-error" role="alert" className="field-error">
                  {nameErrors.lastName.message}
                </p>
              )}
            </div>
            {profileError && <Notice kind="error" message={profileError} />}
            {profileSaved && <Notice kind="success" message="Name saved." />}
            <div>
              <button type="submit" disabled={profileBusy} className="btn-primary">
                {profileBusy ? 'Saving…' : 'Save name'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby="email-heading" className="section-card">
          <p className="eyebrow eyebrow--muted">Email Address</p>
          <h2 id="email-heading" className="my-account-page__section-title">
            Email
          </h2>
          <p className="my-account-page__subtitle">
            Enter your new email address and current password. Your current address stays active
            until you confirm the link sent to the new one.
          </p>

          <form onSubmit={handleEmailFormSubmit(handleEmailSubmit)} noValidate className="my-account-page__form">
            <div className="field-label">
              <label htmlFor="account-new-email">New Email</label>
              <input
                id="account-new-email"
                type="email"
                autoComplete="email"
                aria-invalid={emailErrors.email ? true : undefined}
                aria-describedby={emailErrors.email ? 'account-new-email-error' : undefined}
                {...registerEmail('email', emailRules())}
                className="field"
              />
              {emailErrors.email && (
                <p id="account-new-email-error" role="alert" className="field-error">
                  {emailErrors.email.message}
                </p>
              )}
            </div>
            <div className="field-label">
              <label htmlFor="account-current-password">Current password</label>
              <input
                id="account-current-password"
                type="password"
                autoComplete="current-password"
                aria-invalid={emailErrors.password ? true : undefined}
                aria-describedby={emailErrors.password ? 'account-current-password-error' : undefined}
                {...registerEmail('password', passwordRules('Current password'))}
                className="field"
              />
              {emailErrors.password && (
                <p id="account-current-password-error" role="alert" className="field-error">
                  {emailErrors.password.message}
                </p>
              )}
            </div>
            {emailError && <Notice kind="error" message={emailError} />}
            {emailSaved && <Notice kind="success" message={emailSaved} />}
            <div>
              <button type="submit" disabled={emailBusy} className="btn-primary">
                {emailBusy ? 'Sending…' : 'Send confirmation link'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby="password-heading" className="section-card">
          <p className="eyebrow eyebrow--muted">Reset Password</p>
          <h2 id="password-heading" className="my-account-page__section-title">
            Password
          </h2>
          <p className="my-account-page__subtitle">
            We&apos;ll send a secure password reset link to{' '}
            <span className="my-account-page__email">{user.email}</span>.
          </p>

          <div className="my-account-page__stack">
            {resetError && <Notice kind="error" message={resetError} />}
            {resetMessage && <Notice kind="success" message={resetMessage} />}
            <div>
              <button
                type="button"
                onClick={() => void handlePasswordReset()}
                disabled={resetBusy}
                className="btn-primary"
              >
                {resetBusy ? 'Sending…' : 'Reset Password'}
              </button>
            </div>
          </div>
        </section>
      </div>

      <section
        aria-labelledby="delete-account-heading"
        className="section-card my-account-page__delete-section"
      >
        <p className="eyebrow eyebrow--danger">Delete Account</p>
        <h2 id="delete-account-heading" className="my-account-page__section-title">
          Delete account
        </h2>
        <p className="my-account-page__subtitle">
          This permanently deletes your account and your saved library. This action cannot be undone.
        </p>
        {deleteArmed && !deleteBusy && (
          <p role="status" className="notice notice--error my-account-page__confirm-notice">
            Are you sure? Click &quot;Delete account permanently&quot; again to confirm.
          </p>
        )}
        {deleteError && (
          <div className="my-account-page__error-wrap">
            <Notice kind="error" message={deleteError} />
          </div>
        )}
        <div className="my-account-page__actions">
          <button
            type="button"
            onClick={() => void handleDeleteAccount()}
            disabled={deleteBusy}
            className="btn-danger"
          >
            {deleteBusy ? 'Deleting…' : deleteArmed ? 'Delete account permanently' : 'Delete account'}
          </button>
          {deleteArmed && !deleteBusy && (
            <button type="button" onClick={() => setDeleteArmed(false)} className="btn-secondary">
              Cancel
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
