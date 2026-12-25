import { createClient } from "@supabase/supabase-js";

/**
 * Privileged server-only Supabase client. NEVER import from a Client Component.
 * Used exclusively after verifying the caller's JWT and RBAC permissions.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Configuration Supabase serveur manquante (SUPABASE_SERVICE_ROLE_KEY).");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
