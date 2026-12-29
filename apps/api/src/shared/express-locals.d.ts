import type { AuthUser } from '../contracts/auth.ts';

declare global {
  namespace Express {
    interface Locals {
      user?: AuthUser;
    }
  }
}

export {};
