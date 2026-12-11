export interface Config {
  databaseUrl: string;
  redisUrl?: string;
  port: number;
  clientOrigin: string;
  production: boolean;
  /** relax rate limits in tests */
  testing: boolean;
  /** the built game (apps/client/dist), served on the same address as the API when set */
  staticDir?: string;
}

export function loadConfig(env = process.env): Config {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
  return {
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL || undefined,
    port: Number(env.PORT ?? 3000),
    clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    production: env.NODE_ENV === 'production',
    testing: env.NODE_ENV === 'test',
    staticDir: env.STATIC_DIR || undefined,
  };
}
