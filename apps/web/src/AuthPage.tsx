import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  AuthError,
  requestPasswordReset,
  resendVerificationEmail,
  type RegistrationInput,
} from './auth.ts';
import { emailRules, FIELD_ERROR_CLASS, nameRules, passwordRules } from './validation.ts';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-graphite';
const PRIMARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-graphite-deep transition duration-200 hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition duration-200 hover:border-accent/60 hover:bg-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export type AuthMode = 'signin' | 'signup' | 'forgot';

interface AuthPageProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onBack: () => void;
  onSubmit: (values: RegistrationInput) => Promise<string | void>;
}

interface AuthFormValues {
  firstName?: string;
  lastName?: string;
  email: string;
  password?: string;
}

const FIELD_CLASS = `w-full rounded-lg border border-line bg-graphite-deep/70 px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none ${FOCUS_RING}`;
const LABEL_CLASS = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase';

export default function AuthPage({ mode, onModeChange, onBack, onSubmit }: AuthPageProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<AuthFormValues>({
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldUnregister: true,
    defaultValues: { firstName: '', lastName: '', email: '', password: '' },
  });

  const isSignUp = mode === 'signup';
  const isForgot = mode === 'forgot';
  const currentEmail = watch('email') ?? '';

  function clearMessages() {
    setError(null);
    setNotice(null);
    setPendingEmail(null);
    setVerificationRequired(false);
    setResendNotice(null);
    setResendError(null);
  }

  async function handleResend(targetEmail: string) {
    setResendBusy(true);
    setResendError(null);
    setResendNotice(null);
    try {
      const message = await resendVerificationEmail(targetEmail.trim());
      setResendNotice(message);
    } catch (resendFailure) {
      setResendError(
        resendFailure instanceof Error ? resendFailure.message : 'Could not resend the email.',
      );
    } finally {
      setResendBusy(false);
    }
  }

  async function handleFormSubmit(values: AuthFormValues) {
    setBusy(true);
    clearMessages();

    try {
      if (isForgot) {
        const message = await requestPasswordReset(values.email.trim());
        setNotice(message);
        return;
      }

      const submitted: RegistrationInput = {
        firstName: (values.firstName ?? '').trim(),
        lastName: (values.lastName ?? '').trim(),
        email: values.email.trim(),
        password: values.password ?? '',
      };
      const result = await onSubmit(submitted);
      if (typeof result === 'string') {
        setPendingEmail(submitted.email);
        setNotice(result);
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Something went wrong',
      );
      setVerificationRequired(
        submitError instanceof AuthError && submitError.code === 'EMAIL_NOT_VERIFIED',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="auth-heading"
      className="mx-auto mt-6 max-w-md rounded-2xl border border-line/70 bg-card p-6 shadow-card sm:p-8"
    >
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

      <h1 id="auth-heading" className="mt-6 text-2xl font-bold tracking-tight text-ink">
        {pendingEmail
          ? 'Check your email'
          : isSignUp
            ? 'Create your account'
            : isForgot
              ? 'Reset your password'
              : 'Sign in to MovieNote'}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {pendingEmail
          ? 'We sent a confirmation link to your email address. Confirm it before signing in.'
          : isSignUp
            ? 'Save your Watchlist, Watched list and viewing history to your account.'
            : isForgot
              ? 'Enter your email address and we’ll send you a password reset link.'
              : 'Welcome back. Your library is waiting for you.'}
      </p>

      {pendingEmail ? (
        <div className="mt-6 flex flex-col gap-4">
          {notice && (
            <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
              {notice}
            </p>
          )}
          <p className="text-sm text-muted">
            Didn&apos;t receive the email? Check your spam folder or send another confirmation link to{' '}
            <span className="font-medium text-ink">{pendingEmail}</span>.
          </p>
          {resendError && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
              {resendError}
            </p>
          )}
          {resendNotice && (
            <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
              {resendNotice}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={resendBusy}
              onClick={() => void handleResend(pendingEmail)}
              className={PRIMARY_BUTTON}
            >
              {resendBusy ? 'Sending…' : 'Resend email'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearMessages();
                onModeChange('signin');
              }}
              className={SECONDARY_BUTTON}
            >
              Sign in
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="mt-6 flex flex-col gap-4">
          {isSignUp && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className={LABEL_CLASS}>
                <label htmlFor="auth-first-name">First Name</label>
                <input
                  id="auth-first-name"
                  type="text"
                  autoComplete="given-name"
                  aria-invalid={errors.firstName ? true : undefined}
                  aria-describedby={errors.firstName ? 'auth-first-name-error' : undefined}
                  {...register('firstName', nameRules('First Name'))}
                  className={FIELD_CLASS}
                />
                {errors.firstName && (
                  <p id="auth-first-name-error" role="alert" className={FIELD_ERROR_CLASS}>
                    {errors.firstName.message}
                  </p>
                )}
              </div>
              <div className={LABEL_CLASS}>
                <label htmlFor="auth-last-name">Last Name</label>
                <input
                  id="auth-last-name"
                  type="text"
                  autoComplete="family-name"
                  aria-invalid={errors.lastName ? true : undefined}
                  aria-describedby={errors.lastName ? 'auth-last-name-error' : undefined}
                  {...register('lastName', nameRules('Last Name'))}
                  className={FIELD_CLASS}
                />
                {errors.lastName && (
                  <p id="auth-last-name-error" role="alert" className={FIELD_ERROR_CLASS}>
                    {errors.lastName.message}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className={LABEL_CLASS}>
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'auth-email-error' : undefined}
              {...register('email', emailRules())}
              className={FIELD_CLASS}
            />
            {errors.email && (
              <p id="auth-email-error" role="alert" className={FIELD_ERROR_CLASS}>
                {errors.email.message}
              </p>
            )}
          </div>

          {!isForgot && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="auth-password" className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Password
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      onModeChange('forgot');
                    }}
                    className={`text-xs font-semibold text-accent hover:text-accent-hover ${FOCUS_RING}`}
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? 'auth-password-error' : undefined}
                {...register('password', passwordRules())}
                className={FIELD_CLASS}
              />
              {errors.password && (
                <p id="auth-password-error" role="alert" className={FIELD_ERROR_CLASS}>
                  {errors.password.message}
                </p>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          )}
          {verificationRequired && currentEmail.trim() !== '' && (
            <button
              type="button"
              disabled={resendBusy}
              onClick={() => void handleResend(currentEmail)}
              className={SECONDARY_BUTTON}
            >
              {resendBusy ? 'Sending…' : 'Resend email'}
            </button>
          )}
          {resendError && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">
              {resendError}
            </p>
          )}
          {resendNotice && (
            <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
              {resendNotice}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
              {notice}
            </p>
          )}

          <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Please wait…' : isSignUp ? 'Create account' : isForgot ? 'Send reset link' : 'Sign in'}
          </button>
        </form>
      )}

      {!pendingEmail && (
        <p className="mt-5 text-sm text-muted">
          {isSignUp ? 'Already have an account?' : isForgot ? 'Remembered your password?' : 'New to MovieNote?'}{' '}
          <button
            type="button"
            onClick={() => {
              clearMessages();
              onModeChange(isSignUp ? 'signin' : isForgot ? 'signin' : 'signup');
            }}
            className={`font-semibold text-accent hover:text-accent-hover ${FOCUS_RING}`}
          >
            {isSignUp ? 'Sign in' : isForgot ? 'Back to sign in' : 'Sign up'}
          </button>
        </p>
      )}
    </section>
  );
}
