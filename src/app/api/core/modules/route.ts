import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODULE_REGISTRY } from "@/lib/core/modules";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const { data: settings } = await admin.from("system_settings").select("key,value").in("key", ["feature_flags", "module_policy"]).limit(5);
  const map = new Map<string, unknown>();
  for (const row of settings ?? []) map.set((row as { key: string }).key, (row as { value: unknown }).value);
  const flags = (map.get("feature_flags") as Record<string, boolean> | undefined) ?? {};
  const modules = MODULE_REGISTRY.map((m) => {
    const flagKey = `FEATURE_${m.code.toUpperCase()}_ENABLED`;
    const enabledByFlag = flags[flagKey];
    const status = m.status === "sandbox"
      ? (enabledByFlag === false ? "unavailable" : "sandbox")
      : (enabledByFlag === false ? "unavailable" : m.status);
    return { ...m, status, enabledByFlag: enabledByFlag ?? null };
  });
  return NextResponse.json({ modules });
}
