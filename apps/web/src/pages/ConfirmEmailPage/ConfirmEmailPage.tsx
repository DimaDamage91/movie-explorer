import { useState } from 'react';
import { confirmEmailChange, confirmEmailVerification } from '../../api/auth.ts';
import type { ConfirmEmailKind } from '../../types/auth.ts';
import './ConfirmEmailPage.css';

export type { ConfirmEmailKind };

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
    <section aria-labelledby="confirm-email-heading" className="confirm-email-page">
      <button type="button" onClick={onBack} className="btn-secondary">
        Back to movies
      </button>

      <h1 id="confirm-email-heading" className="confirm-email-page__heading">
        {heading}
      </h1>
      <p className="confirm-email-page__subtitle">
        {isChange
          ? 'Click the button below to complete the email change on your account.'
          : 'Click the button below to activate your MovieNote account.'}
      </p>

      {done ? (
        <div className="confirm-email-page__stack">
          <p role="status" className="notice notice--success">
            {successMessage}
          </p>
          <button type="button" onClick={onDone} className="btn-primary">
            {isChange ? 'Back to movies' : 'Go to sign in'}
          </button>
        </div>
      ) : (
        <div className="confirm-email-page__stack">
          {error && (
            <p role="alert" className="notice notice--error">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy || !token}
            onClick={() => void handleConfirm()}
            className="btn-primary"
          >
            {busy ? 'Confirming…' : buttonLabel}
          </button>
        </div>
      )}
    </section>
  );
}
