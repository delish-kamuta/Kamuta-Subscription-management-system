export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  ADMIN = "ADMIN",
  CASHIER = "CASHIER",
  WAITSTAFF = "WAITSTAFF",
  STUDENT = "STUDENT",
  WORKER = "WORKER",
}

export enum CustomerType {
  STUDENT = "STUDENT",
  CAMPUS_WORKER = "CAMPUS_WORKER",
}

export interface Student {
  id?: string;
  reg_number?: string;
  student_type?: string;
}

// Maps backend role strings to frontend UserRole enum
export function mapApiRoleToUserRole(role?: string | null): UserRole {
  const r = String(role || '').toLowerCase();
  switch (r) {
    case 'super_admin':
    case 'superadmin':
    case 'super-admin':
      return UserRole.SUPER_ADMIN;
    case 'admin':
      return UserRole.ADMIN;
    case 'cashier':
      return UserRole.CASHIER;
    case 'scanner':
    case 'waitstaff':
    case 'waiter':
    case 'staff':
      return UserRole.WAITSTAFF;
    case 'student':
    case 'client': // map legacy 'client' to student
      return UserRole.STUDENT;
    case 'worker':
    case 'campus_worker':
    case 'campus-worker':
      return UserRole.WORKER;
    default:
      return UserRole.STUDENT;
  }
}

// Maps backend customer type strings to frontend CustomerType enum
export function mapApiCustomerType(customerType?: string | null): CustomerType | null {
  const ct = String(customerType || '').toLowerCase();
  switch (ct) {
    case 'student':
      return CustomerType.STUDENT;
    case 'worker':
    case 'campus_worker':
    case 'campus-worker':
      return CustomerType.CAMPUS_WORKER;
    default:
      return null;
  }
}

/**
 * True for admin AND super admin. A super admin can do everything an admin can,
 * so use this instead of `role === UserRole.ADMIN` everywhere.
 * Accepts the frontend enum or a raw backend role string ("admin", "super_admin").
 */
export function isAdmin(role?: UserRole | string | null): boolean {
  if (!role) return false;
  const r = String(role).toLowerCase();
  return r === "admin" || r === "super_admin";
}

/** Only the super admin (Activity Log, managing super admin users). */
export function isSuperAdmin(role?: UserRole | string | null): boolean {
  return String(role || "").toLowerCase() === "super_admin";
}

/** Roles a cashier may assign or edit (the backend enforces the same rule). */
export const CASHIER_MANAGEABLE_ROLES = ["student", "scanner", "worker"] as const;

export interface UserPermissions {
  edit: boolean;
  remove: boolean;
  resetPassword: boolean;
}

/**
 * What the logged-in user (viewer) may do to another user (target), mirroring
 * the backend rules so the UI never offers an action the API would refuse:
 * - super admin: everything;
 * - admin: everything, except on a super admin user;
 * - cashier: edit students, scanners and workers in their own branch, and
 *   their own name/phone/password; never delete or reset passwords;
 * - everyone else: nothing.
 */
export function getUserPermissions(
  viewer: { id?: string | null; role?: UserRole | string | null; branch_id?: string | null } | null | undefined,
  target: { id?: string | null; role?: string | null; branch_id?: string | null }
): UserPermissions {
  const none = { edit: false, remove: false, resetPassword: false };
  if (!viewer?.role) return none;
  const targetRole = String(target.role || "").toLowerCase();
  const isSelf = Boolean(viewer.id) && String(viewer.id) === String(target.id);

  if (isSuperAdmin(viewer.role)) return { edit: true, remove: true, resetPassword: true };
  if (isAdmin(viewer.role)) {
    return targetRole === "super_admin" ? none : { edit: true, remove: true, resetPassword: true };
  }
  if (String(viewer.role).toLowerCase() === "cashier") {
    const sameBranch = Boolean(viewer.branch_id) && String(viewer.branch_id) === String(target.branch_id);
    const manageable = (CASHIER_MANAGEABLE_ROLES as readonly string[]).includes(targetRole);
    return { edit: isSelf || (manageable && sameBranch), remove: false, resetPassword: false };
  }
  return none;
}
