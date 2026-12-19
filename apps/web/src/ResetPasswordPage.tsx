import { useState, type FormEvent } from 'react';
import { confirmPasswordReset } from './auth.ts';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const FIELD_CLASS = `w-full rounded-lg border border-line bg-graphite-deep/70 px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none ${FOCUS_RING}`;
const LABEL_CLASS = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase';

export default function ResetPasswordPage({
  token,
  onBack,
  onDone,
}: {
  token: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'This reset link is missing or invalid.',
  );
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setError('This reset link is missing or invalid.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset({ token, newPassword });
      setDone(true);
      setNewPassword('');
      setConfirmPassword('');
    } catch (submitError) {
      setError(
        submitError instanceof Error && submitError.message !== ''
          ? submitError.message
          : 'Could not reset your password.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="reset-password-heading"
      className="mx-auto mt-6 max-w-md rounded-2xl border border-line/70 bg-card p-6 shadow-card sm:p-8"
    >
      <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
        Back to movies
      </button>

      <h1 id="reset-password-heading" className="mt-6 text-2xl font-bold tracking-tight text-ink">
        Choose a new password
      </h1>
      <p className="mt-2 text-sm text-muted">
        Enter your new password below. This reset link can be used only once.
      </p>

      {done ? (
        <div className="mt-6 flex flex-col gap-4">
          <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
            Your password has been reset. You can now sign in with your new password.
          </p>
          <button type="button" onClick={onDone} className={PRIMARY_BUTTON}>
            Go to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className={LABEL_CLASS}>
            New Password
            <input
              type="password"
              name="newPassword"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={8}
              className={FIELD_CLASS}
              required
              disabled={!token}
            />
          </label>
          <label className={LABEL_CLASS}>
            Confirm New Password
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              className={FIELD_CLASS}
              required
              disabled={!token}
            />
          </label>

          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy || !token} className={PRIMARY_BUTTON}>
            {busy ? 'Resetting…' : 'Reset password'}
          </button>
        </form>
      )}
    </section>
  );
}
