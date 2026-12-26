import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { MODULE_REGISTRY, assertNoP2P, getModule } from "../src/lib/core/modules.ts";
import { t, normalizeLang, getCatalog } from "../src/lib/core/i18n.ts";
import { formatHTG, formatUSDFromHTG, formatMoney, HTG_PER_USD_DEFAULT } from "../src/lib/core/currency.ts";
import { companyCan, isStaffRole, canAccessAdmin } from "../src/lib/core/permissions.ts";
import { listAdapterDescriptors, getPaymentAdapter, getTelecomAdapter } from "../src/lib/core/adapters.ts";

test("registre 5 modules et P2P exclu", () => {
  const codes = MODULE_REGISTRY.map((m) => m.code).sort();
  assert.deepEqual(codes, ["business", "microcredit", "score", "telecom", "wallet"]);
  assert.equal(getModule("p2p" as never), undefined);
  assert.throws(() => assertNoP2P("p2p"));
  assert.throws(() => assertNoP2P("marketplace"));
});

test("i18n FR/HT/EN disponible", () => {
  assert.equal(normalizeLang("ht"), "ht");
  assert.equal(normalizeLang("en"), "en");
  assert.equal(normalizeLang("fr"), "fr");
  assert.equal(normalizeLang("Kreyol"), "ht");
  for (const lang of ["fr", "ht", "en"] as const) {
    const cat = getCatalog(lang);
    assert.ok(Object.keys(cat).length > 5);
    assert.equal(typeof t("nav.dashboard", lang), "string");
    assert.notEqual(t("nav.dashboard", lang), "nav.dashboard");
  }
});

test("devise HTG source de vérité, USD indicatif affichage seulement", () => {
  assert.equal(formatHTG(1500), "1 500 HTG".replace(/\u202f/g, " ") || formatHTG(1500));
  assert.ok(formatHTG(1500).includes("HTG"));
  const usd = formatUSDFromHTG(1320, 132);
  assert.ok(usd.includes("USD"));
  assert.ok(usd.startsWith("10"));
  assert.ok(formatMoney(1000, "USD", HTG_PER_USD_DEFAULT).includes("indicatif"));
  assert.ok(formatMoney(1000, "HTG").includes("HTG"));
});

test("RBAC matrice staff + rôles entreprise", () => {
  assert.equal(isStaffRole("admin"), true);
  assert.equal(isStaffRole("client"), false);
  assert.equal(canAccessAdmin(["credit_agent"]), true);
  assert.equal(canAccessAdmin(["client"]), false);
  assert.equal(companyCan("owner", "company.manage"), true);
  assert.equal(companyCan("accountant", "company.manage"), false);
  assert.equal(companyCan("authorized_employee", "company.apply"), true);
  assert.equal(companyCan("authorized_employee", "company.kyc.submit"), false);
});

test("adaptateurs bloqués/sandbox uniquement", async () => {
  const desc = listAdapterDescriptors();
  assert.ok(desc.some((d) => d.code === "moncash" && d.status === "unavailable"));
  assert.ok(desc.some((d) => d.code === "digicel" && d.status === "unavailable"));
  assert.throws(() => getPaymentAdapter("moncash"));
  assert.throws(() => getTelecomAdapter("digicel"));
  const p = getPaymentAdapter("sandbox");
  const r = await p.charge({ amount: 100, idempotencyKey: "k", reference: "r" });
  assert.equal(r.status, "sandbox_only");
  const t = getTelecomAdapter("sandbox_telco");
  const tr = await t.requestTopUp({ phone: "+50934123456", amount: 100, idempotencyKey: "k2" });
  assert.equal(tr.status, "sandbox_accepted");
});

test("migrations Phase 4: RLS activée, pas de FORCE RLS, grants présents", () => {
  const files = [
    "supabase/migrations/20261226000100_core_hardening.sql",
    "supabase/migrations/20261226000200_business.sql",
    "supabase/migrations/20261226000300_wallet_telecom_score.sql",
    "supabase/migrations/20261226000400_seed_modules.sql",
    "supabase/migrations/20261226000500_module_grants.sql",
  ].map((p) => fs.readFileSync(p, "utf8"));
  const all = files.join("\n");
  assert.ok(all.includes("enable row level security"));
  assert.equal(all.toLowerCase().includes("force row level security"), false);
  assert.ok(all.includes("core_check_rate_limit"));
  assert.ok(all.includes("core_telecom_order"));
  assert.ok(all.includes("core_recompute_score"));
  assert.ok(all.includes("grant select on public.core_modules"));
  assert.ok(all.includes("create table if not exists public.score_levels"));
});

test("rollback contient les signatures clés", () => {
  const rb = fs.readFileSync("supabase/rollback/20261226_rollback.sql", "utf8");
  assert.ok(rb.includes("drop function if exists public.core_telecom_order(text, text, text, text)"));
  assert.ok(rb.includes("drop function if exists public.core_submit_company_kyc(uuid, text, text, text, text, text)"));
  assert.ok(rb.includes("drop function if exists public.core_upsert_company_financials(uuid, integer, integer, integer, integer, integer, text)"));
  assert.ok(rb.includes("drop table if exists public.companies cascade"));
});
