import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { confirmPasswordReset } from '../../api/auth.ts';
import { passwordRules } from '../../utils/validation.ts';
import './ResetPasswordPage.css';

interface ResetPasswordValues {
  newPassword: string;
  confirmPassword: string;
}

export default function ResetPasswordPage({
  token,
  onBack,
  onDone,
}: {
  token: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'This reset link is missing or invalid.',
  );
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    trigger,
    getValues,
    formState: { errors, isSubmitted },
  } = useForm<ResetPasswordValues>({
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  // Changing the new password re-checks the confirmation, including when it
  // previously matched or had just been submitted.
  function recheckConfirmation() {
    if (getValues('confirmPassword') !== '' || isSubmitted) {
      void trigger('confirmPassword');
    }
  }

  async function handleReset(values: ResetPasswordValues) {
    if (!token) {
      setError('This reset link is missing or invalid.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset({ token, newPassword: values.newPassword });
      setDone(true);
      reset({ newPassword: '', confirmPassword: '' });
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
    <section aria-labelledby="reset-password-heading" className="reset-password-page">
      <button type="button" onClick={onBack} className="btn-secondary">
        Back to movies
      </button>

      <h1 id="reset-password-heading" className="reset-password-page__heading">
        Choose a new password
      </h1>
      <p className="reset-password-page__subtitle">
        Enter your new password below. This reset link can be used only once.
      </p>

      {done ? (
        <div className="reset-password-page__stack">
          <p role="status" className="notice notice--success">
            Your password has been reset. You can now sign in with your new password.
          </p>
          <button type="button" onClick={onDone} className="btn-primary">
            Go to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(handleReset)} noValidate className="reset-password-page__form">
          <div className="field-label">
            <label htmlFor="reset-new-password">New Password</label>
            <input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby={errors.newPassword ? 'reset-new-password-error' : undefined}
              {...register('newPassword', {
                ...passwordRules('New password'),
                onChange: recheckConfirmation,
              })}
              className="field"
              disabled={!token}
            />
            {errors.newPassword && (
              <p id="reset-new-password-error" role="alert" className="field-error">
                {errors.newPassword.message}
              </p>
            )}
          </div>
          <div className="field-label">
            <label htmlFor="reset-confirm-password">Confirm New Password</label>
            <input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? 'reset-confirm-password-error' : undefined}
              {...register('confirmPassword', {
                required: 'Confirm New Password is required',
                validate: {
                  matches: (value) =>
                    value === getValues('newPassword') ||
                    'New password and confirmation do not match.',
                },
              })}
              className="field"
              disabled={!token}
            />
            {errors.confirmPassword && (
              <p id="reset-confirm-password-error" role="alert" className="field-error">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="notice notice--error">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy || !token} className="btn-primary">
            {busy ? 'Resetting…' : 'Reset password'}
          </button>
        </form>
      )}
    </section>
  );
}
