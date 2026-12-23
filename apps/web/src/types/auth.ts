export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  avatarDataUrl: string | null;
}

export interface RegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export type AuthMode = 'signin' | 'signup' | 'forgot';
export type ConfirmEmailKind = 'verification' | 'change';
