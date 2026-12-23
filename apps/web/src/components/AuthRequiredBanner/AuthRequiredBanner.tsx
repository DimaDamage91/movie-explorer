import './AuthRequiredBanner.css';

type AuthRequiredBannerProps = {
  message: string;
  onSignIn: () => void;
  onSignUp: () => void;
};

export default function AuthRequiredBanner({
  message,
  onSignIn,
  onSignUp,
}: AuthRequiredBannerProps) {
  return (
    <div role="alert" className="auth-banner">
      <p>{message}</p>
      <div className="auth-banner__actions">
        <button type="button" onClick={onSignIn} className="btn-secondary">
          Sign in
        </button>
        <button type="button" onClick={onSignUp} className="btn-primary">
          Sign up
        </button>
      </div>
    </div>
  );
}
