import { describe, expect, it } from 'vitest';

import {
  confirmForgotPasswordSchema,
  inviteByTagSchema,
  requestForgotPasswordSchema,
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

describe('forgot password schemas', () => {
  it('normalizes email and validates 6-digit recovery code + password length', () => {
    expect(requestForgotPasswordSchema.parse({ email: '  User@Example.COM ' })).toEqual({
      email: 'user@example.com',
    });

    expect(
      confirmForgotPasswordSchema.parse({
        email: 'User@Example.COM',
        code: '048291',
        newPassword: 'StrongPassword!2026',
      }),
    ).toEqual({
      email: 'user@example.com',
      code: '048291',
      newPassword: 'StrongPassword!2026',
    });

    expect(() =>
      confirmForgotPasswordSchema.parse({
        email: 'user@example.com',
        code: '12345',
        newPassword: 'StrongPassword!2026',
      }),
    ).toThrow();

    expect(() =>
      confirmForgotPasswordSchema.parse({
        email: 'user@example.com',
        code: '123456',
        newPassword: 'short',
      }),
    ).toThrow();
  });
});
