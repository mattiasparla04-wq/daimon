import 'dotenv/config';

const config = Object.freeze({
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
  },
  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_KEY,
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  voyage: {
    apiKey: process.env.VOYAGE_API_KEY,
  },
  perception: {
    apiKey: process.env.PERCEPTION_API_KEY,
  },
  braveSearch: {
    apiKey: process.env.BRAVE_SEARCH_API_KEY,
  },
  budget: {
    dailyUsd: parseFloat(process.env.BUDGET_DAILY_USD) || 7,
    monthlyUsd: parseFloat(process.env.BUDGET_MONTHLY_USD) || 25,
  },
  server: {
    port: parseInt(process.env.SERVER_PORT, 10) || 3000,
    wsPort: parseInt(process.env.WS_PORT, 10) || 8080,
  },
  idle: {
    cycleMinMs: parseInt(process.env.IDLE_CYCLE_MIN_MS, 10) || 30000,
    cycleMaxMs: parseInt(process.env.IDLE_CYCLE_MAX_MS, 10) || 90000,
  },
  nodeEnv: process.env.NODE_ENV || 'development',
});

export default config;
