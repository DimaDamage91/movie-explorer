import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { confirmPasswordReset } from './api/auth.ts';
import { FIELD_ERROR_CLASS } from './constants/styles.ts';
import { passwordRules } from './utils/validation.ts';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const FIELD_CLASS = `w-full rounded-lg border border-line bg-graphite-deep/70 px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none ${FOCUS_RING}`;
const LABEL_CLASS = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase';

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
        <form onSubmit={handleSubmit(handleReset)} noValidate className="mt-6 flex flex-col gap-4">
          <div className={LABEL_CLASS}>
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
              className={FIELD_CLASS}
              disabled={!token}
            />
            {errors.newPassword && (
              <p id="reset-new-password-error" role="alert" className={FIELD_ERROR_CLASS}>
                {errors.newPassword.message}
              </p>
            )}
          </div>
          <div className={LABEL_CLASS}>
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
              className={FIELD_CLASS}
              disabled={!token}
            />
            {errors.confirmPassword && (
              <p id="reset-confirm-password-error" role="alert" className={FIELD_ERROR_CLASS}>
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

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
