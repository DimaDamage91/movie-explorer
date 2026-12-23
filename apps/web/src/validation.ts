// Mirrors EMAIL_PATTERN in apps/api/src/auth/service.ts.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TextFieldRules {
  validate: (value: unknown) => true | string;
}

export const FIELD_ERROR_CLASS = 'text-xs font-medium normal-case text-red-300';

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

// Mirrors readName in apps/api/src/auth/service.ts.
export function nameRules(field: 'First Name' | 'Last Name'): TextFieldRules {
  return {
    validate: (value: unknown) => {
      if (typeof value !== 'string') return `${field} is required`;
      const trimmed = value.trim();
      if (trimmed === '' || trimmed.length > 80) {
        return `${field} must be between 1 and 80 characters`;
      }
      return true;
    },
  };
}

// Mirrors readEmail in apps/api/src/auth/service.ts.
export function emailRules(): TextFieldRules {
  return {
    validate: (value: unknown) => {
      if (typeof value !== 'string') return 'Email is required';
      const email = value.trim().toLowerCase();
      if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return 'Enter a valid email address';
      }
      return true;
    },
  };
}

// Mirrors readPassword in apps/api/src/auth/service.ts.
export function passwordRules(field = 'Password'): TextFieldRules {
  return {
    validate: (value: unknown) => {
      if (typeof value !== 'string') return `${field} is required`;
      if (value.length < 8 || value.length > 128) {
        return `${field} must be between 8 and 128 characters`;
      }
      // bcrypt only uses the first 72 bytes; reject longer values explicitly.
      if (utf8ByteLength(value) > 72) {
        return `${field} must not exceed 72 bytes`;
      }
      return true;
    },
  };
}
