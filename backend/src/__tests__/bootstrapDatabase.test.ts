import { parseDatabaseUrl } from '../shared/database/bootstrapDatabase';

describe('parseDatabaseUrl', () => {
  it('should extract host, port, credentials, and database name cleanly', () => {
    const parsed = parseDatabaseUrl(
      'postgresql://app_user:secret%21@db.internal:5433/timetowork?schema=public',
    );

    expect(parsed).toEqual({
      host: 'db.internal',
      port: 5433,
      user: 'app_user',
      password: 'secret!',
      database: 'timetowork',
      sslMode: null,
    });
  });

  it('should reject invalid database identifier names to prevent SQL injection', () => {
    expect(() =>
      parseDatabaseUrl('postgresql://postgres:senhas@localhost:5432/timetowork;DROP%20TABLE'),
    ).toThrow('Invalid PostgreSQL database name');
  });
});
