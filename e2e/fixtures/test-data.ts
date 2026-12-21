import crypto from 'node:crypto';

export interface TestUserCredentials {
  name: string;
  email: string;
  password: string;
}

export function buildUniqueUser(prefix = 'e2e'): TestUserCredentials {
  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  return {
    name: `E2E User ${suffix}`,
    email: `${prefix}.${suffix}@example.com`,
    password: `Str0ng!${crypto.randomBytes(4).toString('hex')}`,
  };
}
