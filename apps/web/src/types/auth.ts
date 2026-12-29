export type {
  AuthResponse,
  AuthUser,
  LoginInput,
  RegistrationInput,
  RegistrationResponse,
} from '../../../api/src/contracts/auth.ts';

export type { MessageResponse } from '../../../api/src/contracts/common.ts';

export type AuthMode = 'signin' | 'signup' | 'forgot';
export type ConfirmEmailKind = 'verification' | 'change';
