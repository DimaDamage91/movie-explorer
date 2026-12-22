import { useState } from 'react';
import { confirmEmailChange, confirmEmailVerification } from './auth.ts';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export type ConfirmEmailKind = 'verification' | 'change';

export default function ConfirmEmailPage({
  kind,
  token,
  onBack,
  onDone,
}: {
  kind: ConfirmEmailKind;
  token: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'This confirmation link is missing or invalid.',
  );
  const [done, setDone] = useState(false);

  const isChange = kind === 'change';
  const heading = isChange ? 'Confirm your new email' : 'Confirm your email';
  const buttonLabel = isChange ? 'Confirm new email' : 'Confirm email';
  const successMessage = isChange
    ? 'Your email address has been updated. You can continue using your account.'
    : 'Your email is confirmed. You can now sign in to MovieNote.';

  async function handleConfirm() {
    if (!token) {
      setError('This confirmation link is missing or invalid.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isChange) {
        await confirmEmailChange(token);
      } else {
        await confirmEmailVerification(token);
      }
      setDone(true);
    } catch (confirmError) {
      setError(
        confirmError instanceof Error && confirmError.message !== ''
          ? confirmError.message
          : 'Could not confirm this link.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="confirm-email-heading"
      className="mx-auto mt-6 max-w-md rounded-2xl border border-line/70 bg-card p-6 shadow-card sm:p-8"
    >
      <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
        Back to movies
      </button>

      <h1 id="confirm-email-heading" className="mt-6 text-2xl font-bold tracking-tight text-ink">
        {heading}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {isChange
          ? 'Click the button below to complete the email change on your account.'
          : 'Click the button below to activate your MovieNote account.'}
      </p>

      {done ? (
        <div className="mt-6 flex flex-col gap-4">
          <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
            {successMessage}
          </p>
          <button type="button" onClick={onDone} className={PRIMARY_BUTTON}>
            {isChange ? 'Back to movies' : 'Go to sign in'}
          </button>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy || !token}
            onClick={() => void handleConfirm()}
            className={PRIMARY_BUTTON}
          >
            {busy ? 'Confirming…' : buttonLabel}
          </button>
        </div>
      )}
    </section>
  );
}
