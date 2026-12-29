export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  avatarDataUrl: string | null;
}

export interface AuthResponse {
  user: AuthUser;
}

export interface RegistrationResponse {
  user: AuthUser;
  message: string;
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

export interface ProfileUpdateInput {
  firstName?: string;
  lastName?: string;
}

export interface AvatarUpdateInput {
  avatarDataUrl: string | null;
}

export interface EmailVerificationConfirmInput {
  token: string;
}

export interface EmailVerificationResendInput {
  email: string;
}

export interface EmailChangeRequestInput {
  email: string;
  password: string;
}

export interface EmailChangeConfirmInput {
  token: string;
}

export interface PasswordResetRequestInput {
  email: string;
}

export interface PasswordResetConfirmInput {
  token: string;
  password: string;
  confirmPassword: string;
}
