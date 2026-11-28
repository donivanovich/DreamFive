import { describe, expect, it } from 'vitest';

import {
  confirmPasswordResetSchema,
  inviteByTagSchema,
  requestForgotPasswordSchema,
  validatePasswordResetSchema,
} from './index.js';

describe('inviteByTagSchema', () => {
  it('accepts #XXXXXX and 6 bare digits normalized to #XXXXXX', () => {
    expect(inviteByTagSchema.parse({ tag: '#731000' })).toEqual({ tag: '#731000' });
    expect(inviteByTagSchema.parse({ tag: '000001' })).toEqual({ tag: '#000001' });
    expect(inviteByTagSchema.parse({ tag: '  #482100  ' })).toEqual({ tag: '#482100' });
  });

  it('rejects legacy #D5-XXXX tags, aliases, and non-6-digit values', () => {
    expect(() => inviteByTagSchema.parse({ tag: '#D5-7310' })).toThrow();
    expect(() => inviteByTagSchema.parse({ tag: 'MariaSoler' })).toThrow();
    expect(() => inviteByTagSchema.parse({ tag: '#12345' })).toThrow();
    expect(() => inviteByTagSchema.parse({ tag: '#1234567' })).toThrow();
    expect(() => inviteByTagSchema.parse({ tag: '#12A456' })).toThrow();
  });
});

describe('password reset schemas', () => {
  it('normalizes email and validates 256-bit reset token + password length', () => {
    expect(requestForgotPasswordSchema.parse({ email: '  User@Example.COM ' })).toEqual({
      email: 'user@example.com',
    });

    const sampleToken = 'a'.repeat(64);
    expect(validatePasswordResetSchema.parse({ token: `  ${sampleToken}  ` })).toEqual({
      token: sampleToken,
    });

    expect(
      confirmPasswordResetSchema.parse({
        token: sampleToken,
        newPassword: 'StrongPassword!2026',
      }),
    ).toEqual({
      token: sampleToken,
      newPassword: 'StrongPassword!2026',
    });

    expect(() => validatePasswordResetSchema.parse({ token: 'short-token' })).toThrow();
    expect(() =>
      confirmPasswordResetSchema.parse({
        token: sampleToken,
        newPassword: 'short',
      }),
    ).toThrow();
  });
});
