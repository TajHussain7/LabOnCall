import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.DATABASE_URL ?? '',
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabasePublicBucket: process.env.SUPABASE_PUBLIC_BUCKET ?? 'laboncall-public',
  supabasePrivateBucket: process.env.SUPABASE_PRIVATE_BUCKET ?? 'laboncall-private',
  authSecret: process.env.AUTH_SECRET ?? 'dev-only-secret-change-in-production-32chars',
  corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ipHashSalt: process.env.IP_HASH_SALT ?? 'laboncall-dev-salt',
  turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY ?? '',
  sessionIdleMinutes: Number(process.env.SESSION_IDLE_MINUTES ?? 30),
};
