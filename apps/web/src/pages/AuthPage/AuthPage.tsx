import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AuthError, requestPasswordReset, resendVerificationEmail } from '../../api/auth.ts';
import type { AuthMode, RegistrationInput } from '../../types/auth.ts';
import { emailRules, nameRules, passwordRules } from '../../utils/validation.ts';
import './AuthPage.css';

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
    <section aria-labelledby="auth-heading" className="auth-page">
      <button type="button" onClick={onBack} className="btn-secondary auth-page__back">
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="auth-page__back-icon"
        >
          <path d="M15 10H5M9 6l-4 4 4 4" />
        </svg>
        Back to movies
      </button>

      <h1 id="auth-heading" className="auth-page__heading">
        {pendingEmail
          ? 'Check your email'
          : isSignUp
            ? 'Create your account'
            : isForgot
              ? 'Reset your password'
              : 'Sign in to MovieNote'}
      </h1>
      <p className="auth-page__subtitle">
        {pendingEmail
          ? 'We sent a confirmation link to your email address. Confirm it before signing in.'
          : isSignUp
            ? 'Save your Watchlist, Watched list and viewing history to your account.'
            : isForgot
              ? 'Enter your email address and we’ll send you a password reset link.'
              : 'Welcome back. Your library is waiting for you.'}
      </p>

      {pendingEmail ? (
        <div className="auth-page__stack">
          {notice && (
            <p role="status" className="notice notice--success">
              {notice}
            </p>
          )}
          <p className="auth-page__hint">
            Didn&apos;t receive the email? Check your spam folder or send another confirmation link
            to{' '}
            <span className="auth-page__email">{pendingEmail}</span>.
          </p>
          {resendError && (
            <p role="alert" className="notice notice--error">
              {resendError}
            </p>
          )}
          {resendNotice && (
            <p role="status" className="notice notice--success">
              {resendNotice}
            </p>
          )}
          <div className="auth-page__actions">
            <button
              type="button"
              disabled={resendBusy}
              onClick={() => void handleResend(pendingEmail)}
              className="btn-primary"
            >
              {resendBusy ? 'Sending…' : 'Resend email'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearMessages();
                onModeChange('signin');
              }}
              className="btn-secondary"
            >
              Sign in
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="auth-page__form">
          {isSignUp && (
            <div className="form-grid">
              <div className="field-label">
                <label htmlFor="auth-first-name">First Name</label>
                <input
                  id="auth-first-name"
                  type="text"
                  autoComplete="given-name"
                  aria-invalid={errors.firstName ? true : undefined}
                  aria-describedby={errors.firstName ? 'auth-first-name-error' : undefined}
                  {...register('firstName', nameRules('First Name'))}
                  className="field"
                />
                {errors.firstName && (
                  <p id="auth-first-name-error" role="alert" className="field-error">
                    {errors.firstName.message}
                  </p>
                )}
              </div>
              <div className="field-label">
                <label htmlFor="auth-last-name">Last Name</label>
                <input
                  id="auth-last-name"
                  type="text"
                  autoComplete="family-name"
                  aria-invalid={errors.lastName ? true : undefined}
                  aria-describedby={errors.lastName ? 'auth-last-name-error' : undefined}
                  {...register('lastName', nameRules('Last Name'))}
                  className="field"
                />
                {errors.lastName && (
                  <p id="auth-last-name-error" role="alert" className="field-error">
                    {errors.lastName.message}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="field-label">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'auth-email-error' : undefined}
              {...register('email', emailRules())}
              className="field"
            />
            {errors.email && (
              <p id="auth-email-error" role="alert" className="field-error">
                {errors.email.message}
              </p>
            )}
          </div>

          {!isForgot && (
            <div className="auth-page__password-field">
              <div className="auth-page__password-head">
                <label htmlFor="auth-password" className="auth-page__password-label">
                  Password
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      onModeChange('forgot');
                    }}
                    className="link-action auth-page__forgot-link"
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
                className="field"
              />
              {errors.password && (
                <p id="auth-password-error" role="alert" className="field-error">
                  {errors.password.message}
                </p>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="notice notice--error">
              {error}
            </p>
          )}
          {verificationRequired && currentEmail.trim() !== '' && (
            <button
              type="button"
              disabled={resendBusy}
              onClick={() => void handleResend(currentEmail)}
              className="btn-secondary"
            >
              {resendBusy ? 'Sending…' : 'Resend email'}
            </button>
          )}
          {resendError && (
            <p role="alert" className="notice notice--error">
              {resendError}
            </p>
          )}
          {resendNotice && (
            <p role="status" className="notice notice--success">
              {resendNotice}
            </p>
          )}
          {notice && (
            <p role="status" className="notice notice--success">
              {notice}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? 'Please wait…' : isSignUp ? 'Create account' : isForgot ? 'Send reset link' : 'Sign in'}
          </button>
        </form>
      )}

      {!pendingEmail && (
        <p className="auth-page__switch">
          {isSignUp ? 'Already have an account?' : isForgot ? 'Remembered your password?' : 'New to MovieNote?'}{' '}
          <button
            type="button"
            onClick={() => {
              clearMessages();
              onModeChange(isSignUp ? 'signin' : isForgot ? 'signin' : 'signup');
            }}
            className="link-action"
          >
            {isSignUp ? 'Sign in' : isForgot ? 'Back to sign in' : 'Sign up'}
          </button>
        </p>
      )}
    </section>
  );
}
