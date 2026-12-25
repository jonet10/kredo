import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

export interface AuthContext {
  userId: string;
  email: string | null;
  roles: string[];
  permissions: string[];
}

function extractCode(value: unknown): string | null {
  if (Array.isArray(value)) return extractCode(value[0]);
  if (value && typeof value === "object" && "code" in value && typeof value.code === "string") {
    return value.code;
  }
  if (value && typeof value === "object" && "name" in value && typeof value.name === "string") {
    return value.name;
  }
  return null;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const admin = createAdminClient();
  const { data: assignments } = await admin
    .from("user_role_assignments")
    .select("role_id, user_roles(name)")
    .eq("user_id", user.id);

  const roleIds = (assignments ?? []).map((a) => a.role_id);
  const roles = (assignments ?? [])
    .map((a) => extractCode(a.user_roles))
    .filter((x): x is string => x !== null);

  const permissions = new Set<string>();
  if (roleIds.length > 0) {
    const { data: permRows } = await admin
      .from("role_permissions")
      .select("permissions(code)")
      .in("role_id", roleIds);
    for (const row of permRows ?? []) {
      const code = extractCode(row.permissions);
      if (code) permissions.add(code);
    }
  }

  return { userId: user.id, email: user.email ?? null, roles, permissions: [...permissions] };
}

export function unauthorized() {
  return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
}

export function forbidden(permission?: string) {
  return NextResponse.json(
    { error: permission ? `Permission insuffisante: ${permission}` : "Accès interdit." },
    { status: 403 }
  );
}

export function hasPermission(ctx: AuthContext, code: string): boolean {
  return ctx.roles.includes("admin") || ctx.permissions.includes(code);
}

export function isStaff(ctx: AuthContext): boolean {
  return ctx.roles.some((r) => ["admin", "credit_agent", "finance_manager"].includes(r));
}
