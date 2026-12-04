import { apiClient, ensureValidTokenOrMessage } from "~/lib/api"

/**
 * Staff activity log: everything admins and cashiers do.
 * The three GET endpoints are super admin only (others get 403).
 */

export type StaffRole = "admin" | "cashier" | "super_admin" | string

export interface ActivityPayload {
  description?: string | null   // readable sentence — the main text to show
  entity?: string | null        // "subscription", "user", "order", …
  entity_id?: string | null
  actor_role?: StaffRole | null // role at the time of the action
  actor_name?: string | null
  method?: string
  path?: string
  ip?: string
  user_agent?: string
  status?: number               // HTTP status, raw-request entries only
  changes?: Record<string, { from: unknown; to: unknown }>
  data?: Record<string, unknown>
  [key: string]: unknown        // old entries may have a different shape
}

export interface ActivityEntry {
  id: string
  action: string                // "SUBSCRIPTION_UPDATED" or "HTTP PUT /api/users/:id"
  created_at: string            // ISO, UTC
  actor_id: string | null
  branch_id: string | null
  actor: { id: string; full_name: string; phone?: string; role: StaffRole } | null
  branch: { id: string; name: string; campus?: string } | null
  payload: ActivityPayload | null
}

export interface ActivityPagination {
  current_page: number
  per_page: number
  total_items: number
  total_pages: number
  has_next: boolean
  has_prev: boolean
}

export interface ActivitySummary {
  total: number
  events: number
  http_requests: number
  by_actor: { actor_id: string; full_name: string; role: StaffRole; count: number }[]
  by_action: { action: string; count: number }[]
}

export interface ActivityFilters {
  page?: number
  limit?: number
  role?: string                 // "admin,cashier" (backend default), "super_admin", …
  actor_id?: string
  branch_id?: string
  type?: "event" | "http"
  action?: string
  entity?: string
  entity_id?: string
  search?: string
  start_date?: string           // YYYY-MM-DD, Kigali day, inclusive
  end_date?: string
}

const toQuery = (filters: ActivityFilters) => {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v))
  })
  const qs = params.toString()
  return qs ? `?${qs}` : ""
}

const requireToken = () => {
  const tokenError = ensureValidTokenOrMessage()
  if (tokenError) throw { message: tokenError, status: 401 }
}

/** Throws { message, status } on error (403 for non-super-admins). */
export async function listActivity(filters: ActivityFilters) {
  requireToken()
  const res = await apiClient<any>(`/staff-activity${toQuery(filters)}`)
  return {
    items: (Array.isArray(res?.data?.data) ? res.data.data : []) as ActivityEntry[],
    pagination: res?.data?.pagination as ActivityPagination | undefined,
  }
}

export async function getActivity(id: string) {
  requireToken()
  const res = await apiClient<any>(`/staff-activity/${encodeURIComponent(id)}`)
  return res?.data as ActivityEntry
}

export async function getActivitySummary(filters: ActivityFilters) {
  requireToken()
  const { page: _p, limit: _l, ...rest } = filters
  const res = await apiClient<any>(`/staff-activity/summary${toQuery(rest)}`)
  return res?.data as ActivitySummary
}

// ---------- Display helpers ----------

/** Business-event actions, for the Action filter (guide section 6). */
export const ACTIVITY_ACTIONS = [
  "LOGIN_SUCCESS", "LOGIN_FAILED",
  "SUBSCRIPTION_CREATED", "SUBSCRIPTION_TOPPED_UP", "SUBSCRIPTION_PAYMENT_ADDED",
  "SUBSCRIPTION_MEAL_TYPE_CHANGED", "SUBSCRIPTION_MEALS_OVERRIDDEN", "SUBSCRIPTION_UPDATED",
  "SUBSCRIPTION_CANCELLED", "SUBSCRIPTION_DELETED",
  "STUDENT_UPDATED",
  "USER_CREATED", "USER_UPDATED", "USER_DELETED", "USER_PASSWORD_RESET_BY_ADMIN", "USER_PROMOTED_TO_SUPER_ADMIN",
  "WALLET_PAYMENT_ADDED", "WALLET_MEAL_DEDUCTED",
  "ORDER_CREATED", "ORDER_UPDATED", "ORDER_MARKED_PAID", "ORDER_DELETED",
  "SHOP_SESSION_OPENED", "SHOP_SESSION_CLOSED", "SHOP_SESSION_REOPENED",
  "QR_OTP_GENERATED", "PRINTED_TICKET_GENERATED", "FEEDBACK_SUBMITTED",
] as const

/** Actions most open to abuse: highlighted in the UI. */
const RISKY_ACTIONS = new Set([
  "SUBSCRIPTION_MEALS_OVERRIDDEN", "SUBSCRIPTION_DELETED", "ORDER_DELETED",
  "USER_DELETED", "USER_PASSWORD_RESET_BY_ADMIN", "LOGIN_FAILED",
])

/** A risky action, or a raw request that was refused (someone tried something not allowed). */
export const isRisky = (e: ActivityEntry) =>
  RISKY_ACTIONS.has(e.action) || e.payload?.status === 403

/** "SUBSCRIPTION_UPDATED" -> "Subscription updated"; raw HTTP actions are left as they are. */
export const actionLabel = (action: string) => {
  if (!action) return "—"
  if (action.startsWith("HTTP ")) return action
  const words = action.toLowerCase().split("_")
  return words.map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ")
}

export const roleLabel = (role?: string | null) =>
  role === "super_admin" ? "Super admin" : role ? role.charAt(0).toUpperCase() + role.slice(1) : "—"

export const roleBadgeClass = (role?: string | null) =>
  role === "super_admin"
    ? "bg-purple-100 text-purple-800"
    : role === "admin"
      ? "bg-blue-100 text-blue-800"
      : role === "cashier"
        ? "bg-green-100 text-green-800"
        : "bg-gray-100 text-gray-700"

/** "4 Dec 2026, 10:42" in Kigali time. */
export const formatKigali = (iso: string, withSeconds = false) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Kigali",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
  })

/** Show a changes/data value; money may arrive as a string like "15000.00". */
export const showValue = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—"
  if (typeof v === "object") return JSON.stringify(v)
  return String(v)
}
