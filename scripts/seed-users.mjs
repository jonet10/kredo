/**
 * Seed sandbox test accounts in Supabase Auth.
 * Reads .env.local (never commits secrets). Run: node scripts/seed-users.mjs
 * TEST ACCOUNTS ONLY — delete before any real deployment.
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error("Missing Supabase env in .env.local");
const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

const password = process.env.KREDO_TEST_PASSWORD || "KredoTest!2026";
const accounts = [
  { email: "admin@kredo.ht", fullName: "Administrateur KREDO", roles: ["admin"] },
  { email: "agent@kredo.ht", fullName: "Agent de crédit (test)", roles: ["credit_agent"] },
  { email: "finance@kredo.ht", fullName: "Gestionnaire financier (test)", roles: ["finance_manager"] },
  { email: "client@kredo.ht", fullName: "Jean Client (test)", roles: ["client"], approveKyc: true },
  { email: "client2@kredo.ht", fullName: "Marie Client (test)", roles: ["client"] },
];

for (const acc of accounts) {
  let { data, error } = await admin.auth.admin.createUser({
    email: acc.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: acc.fullName, language: "fr" },
  });
  if (error && error.message.includes("already registered")) {
    const list = await admin.auth.admin.listUsers({ perPage: 1000 });
    const existing = list.data.users.find((u) => u.email === acc.email);
    if (!existing) throw error;
    data = { user: existing };
  } else if (error) {
    throw error;
  }
  const userId = data.user.id;

  const { data: roleRows } = await admin.from("user_roles").select("id, name").in("name", acc.roles);
  for (const r of roleRows ?? []) {
    await admin.from("user_role_assignments").upsert(
      { user_id: userId, role_id: r.id, assigned_by: null },
      { onConflict: "user_id,role_id" }
    );
  }
  if (acc.approveKyc) {
    const existingKyc = await admin.from("identity_verifications").select("id").eq("user_id", userId).limit(1);
    if ((existingKyc.data ?? []).length > 0) continue;
    await admin.from("identity_verifications").insert({
      user_id: userId,
      status: "approved",
      document_type: "national_id",
      document_number: "TEST-KYC-001",
      submitted_at: new Date().toISOString(),
      reviewed_at: new Date().toISOString(),
      metadata: { sandbox: true },
    });
  }
  console.log(`OK ${acc.email} (${acc.roles.join(",")})`);
}
