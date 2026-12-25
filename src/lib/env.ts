import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().default("KREDO"),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_DEMO_MODE: z.string().optional(),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
});

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function isDemoMode(): boolean {
  if (publicEnv.NEXT_PUBLIC_DEMO_MODE === "false") return false;
  if (publicEnv.NEXT_PUBLIC_DEMO_MODE === "true") return true;
  // Default to demo when Supabase is not configured to keep the MVP runnable.
  return !isSupabaseConfigured();
}

export function getServerEnv() {
  const schema = z.object({
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    FEATURE_DISBURSEMENTS_REAL: z.string().optional(),
    FEATURE_REPAYMENTS_REAL: z.string().optional(),
  });
  return schema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    FEATURE_DISBURSEMENTS_REAL: process.env.FEATURE_DISBURSEMENTS_REAL,
    FEATURE_REPAYMENTS_REAL: process.env.FEATURE_REPAYMENTS_REAL,
  });
}
