export type StaffRole = "admin" | "credit_agent" | "finance_manager" | "support_agent";
export type CompanyRole = "owner" | "manager" | "accountant" | "authorized_employee";

export const STAFF_ROLES: StaffRole[] = ["admin", "credit_agent", "finance_manager", "support_agent"];

export const COMPANY_ROLE_PERMISSIONS: Record<CompanyRole, string[]> = {
  owner: ["company.read", "company.manage", "company.members", "company.kyc.submit", "company.financials", "company.apply", "company.dispute"],
  manager: ["company.read", "company.manage", "company.members", "company.kyc.submit", "company.financials", "company.apply", "company.dispute"],
  accountant: ["company.read", "company.financials", "company.apply"],
  authorized_employee: ["company.read", "company.apply"],
};

export function isStaffRole(role: string): role is StaffRole {
  return (STAFF_ROLES as string[]).includes(role);
}

export function companyCan(role: CompanyRole | string | null | undefined, permission: string): boolean {
  if (!role) return false;
  const perms = COMPANY_ROLE_PERMISSIONS[role as CompanyRole];
  if (!perms) return false;
  return perms.includes(permission);
}

export function hasAnyRole(roles: string[] | undefined | null, allowed: string[]): boolean {
  if (!roles) return false;
  return roles.some((r) => allowed.includes(r));
}

export function canAccessAdmin(roles: string[] | undefined | null): boolean {
  return hasAnyRole(roles, STAFF_ROLES);
}
