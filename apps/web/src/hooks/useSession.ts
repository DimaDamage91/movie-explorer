import { useEffect, useState } from 'react';
import { fetchCurrentUser, loginUser, logoutUser, registerUser } from '../api/auth.ts';
import { fetchLibrary } from '../api/library.ts';
import type { AuthMode, AuthUser, ConfirmEmailKind, RegistrationInput } from '../types/auth.ts';
import type { WatchlistEntry, WatchedEntry } from '../types/library.ts';
import { errorMessage } from '../utils/format.ts';

type AuthStatus = 'checking' | 'guest' | 'authenticated';

function pathname(): string {
  return typeof window === 'undefined' ? '/' : window.location.pathname;
}

function tokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('token');
}

function initialConfirmEmailKind(): ConfirmEmailKind | null {
  const path = pathname();
  if (path === '/verify-email') return 'verification';
  if (path === '/confirm-email-change') return 'change';
  return null;
}

// Restores the HttpOnly-cookie session on load and owns the signed-in user's
// library data along with the auth-related views.
export function useSession() {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authPage, setAuthPage] = useState<AuthMode | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [passwordResetOpen, setPasswordResetOpen] = useState(
    () => pathname() === '/reset-password',
  );
  const [confirmEmailKind, setConfirmEmailKind] = useState<ConfirmEmailKind | null>(
    initialConfirmEmailKind,
  );
  const [linkToken] = useState<string | null>(tokenFromUrl);
  const [watchlistEntries, setWatchlistEntries] = useState<WatchlistEntry[]>([]);
  const [watchedEntries, setWatchedEntries] = useState<WatchedEntry[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [authRequiredMessage, setAuthRequiredMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchCurrentUser(controller.signal)
      .then(async (user) => {
        if (controller.signal.aborted) return;
        if (user === null) {
          setAuthUser(null);
          setAuthStatus('guest');
          return;
        }

        setAuthUser(user);
        setAuthStatus('authenticated');

        try {
          const data = await fetchLibrary(controller.signal);
          if (controller.signal.aborted) return;
          setWatchlistEntries(data.watchlist);
          setWatchedEntries(data.watched);
        } catch {
          if (!controller.signal.aborted) {
            setLibraryError('Could not load your saved library');
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      });

    return () => controller.abort();
  }, []);

  function clearMessages() {
    setLibraryError(null);
    setAuthRequiredMessage(null);
  }

  function openAuth(mode: AuthMode) {
    clearMessages();
    setAccountOpen(false);
    setPasswordResetOpen(false);
    setConfirmEmailKind(null);
    setAuthPage(mode);
  }

  function openAccount() {
    clearMessages();
    setAuthPage(null);
    setAccountOpen(true);
  }

  function handleAccountDeleted() {
    setAuthUser(null);
    setAuthStatus('guest');
    setWatchlistEntries([]);
    setWatchedEntries([]);
    clearMessages();
    setAccountOpen(false);
    setAuthPage(null);
  }

  async function submitAuth(values: RegistrationInput): Promise<string | void> {
    clearMessages();

    if (authPage === 'signup') {
      return registerUser(values);
    }

    const user = await loginUser({ email: values.email, password: values.password });
    setAuthUser(user);
    setAuthStatus('authenticated');

    try {
      const data = await fetchLibrary();
      setWatchlistEntries(data.watchlist);
      setWatchedEntries(data.watched);
    } catch (error: unknown) {
      setWatchlistEntries([]);
      setWatchedEntries([]);
      setLibraryError(errorMessage(error, 'Could not load your saved library'));
    }

    setAuthPage(null);
  }

  async function logout() {
    try {
      await logoutUser();
    } catch {
      // The local signed-out state is still correct if the request fails.
    }
    setAuthUser(null);
    setAuthStatus('guest');
    setWatchlistEntries([]);
    setWatchedEntries([]);
    clearMessages();
    setAccountOpen(false);
    setAuthPage(null);
  }

  function resetUrlToRoot() {
    if (pathname() !== '/') {
      window.history.replaceState({}, '', '/');
    }
  }

  function goHome() {
    setAccountOpen(false);
    setPasswordResetOpen(false);
    setConfirmEmailKind(null);
    resetUrlToRoot();
  }

  function openPasswordResetFromLink() {
    setPasswordResetOpen(false);
    resetUrlToRoot();
    setAuthPage('signin');
  }

  async function confirmEmailDone() {
    const kind = confirmEmailKind;
    setConfirmEmailKind(null);
    resetUrlToRoot();
    if (kind === 'verification') {
      setAuthPage('signin');
      return;
    }
    try {
      const updated = await fetchCurrentUser();
      if (updated) setAuthUser(updated);
    } catch {
      // Keep the current view if the profile refresh fails.
    }
  }

  return {
    authStatus,
    authUser,
    setAuthUser,
    authPage,
    setAuthPage,
    accountOpen,
    setAccountOpen,
    passwordResetOpen,
    confirmEmailKind,
    linkToken,
    watchlistEntries,
    setWatchlistEntries,
    watchedEntries,
    setWatchedEntries,
    libraryError,
    setLibraryError,
    authRequiredMessage,
    setAuthRequiredMessage,
    clearMessages,
    openAuth,
    openAccount,
    handleAccountDeleted,
    submitAuth,
    logout,
    goHome,
    openPasswordResetFromLink,
    confirmEmailDone,
  };
}
