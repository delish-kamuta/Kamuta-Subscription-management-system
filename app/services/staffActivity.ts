import { apiClient, ensureValidTokenOrMessage } from "~/lib/api"

/**
 * Staff activity log: everything admins and cashiers do.
 * The three GET endpoints are super admin only (others get 403).
 */

export type StaffRole = "admin" | "cashier" | "scanner" | "super_admin" | string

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
  "MEAL_SCANNED", "MEAL_SCAN_REJECTED",
  "BUFFET_SHIFT_STARTED", "BUFFET_ENTRY_ADDED", "BUFFET_SHIFT_CLOSED",
] as const

/** Actions most open to abuse: highlighted in the UI. */
const RISKY_ACTIONS = new Set([
  "SUBSCRIPTION_MEALS_OVERRIDDEN", "SUBSCRIPTION_DELETED", "ORDER_DELETED",
  "USER_DELETED", "USER_PASSWORD_RESET_BY_ADMIN", "LOGIN_FAILED",
  "MEAL_SCAN_REJECTED",
])

/** A closed buffet shift whose plates don't add up. */
export const hasBuffetGap = (e: ActivityEntry | null) =>
  e?.action === "BUFFET_SHIFT_CLOSED" && Number(entryData(e)?.gap_plates) > 0

/** A risky action, or a raw request that was refused (someone tried something not allowed). */
export const isRisky = (e: ActivityEntry) =>
  RISKY_ACTIONS.has(e.action) || e.payload?.status === 403 || hasBuffetGap(e)

/** Where a scanned meal was paid from (`data.source`). */
const SOURCE_LABELS: Record<string, string> = {
  subscription: "Subscription",
  worker_wallet: "Worker wallet",
  prepaid: "Prepaid",
  credit: "Credit",
  paid_ticket: "Paid ticket",
  digital_token: "Digital token",
  printed_ticket: "Printed ticket",
  otp: "QR code (OTP)",
}
export const sourceLabel = (source: unknown) =>
  typeof source === "string" && source ? SOURCE_LABELS[source] ?? source.replace(/_/g, " ") : null

const ACTION_LABELS: Record<string, string> = {
  MEAL_SCAN_REJECTED: "Scan rejected",
  QR_OTP_GENERATED: "QR code generated",
}

/** "SUBSCRIPTION_UPDATED" -> "Subscription updated"; raw HTTP actions are left as they are. */
export const actionLabel = (action: string) => {
  if (!action) return "—"
  if (action.startsWith("HTTP ")) return action
  if (ACTION_LABELS[action]) return ACTION_LABELS[action]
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
        : role === "scanner"
          ? "bg-amber-100 text-amber-800"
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

// ---------- Old entries ----------
// Entries written before the super admin update put their context straight on
// the payload (e.g. QR_OTP_GENERATED: { user_id, user_name, qr_length }) with no
// description/entity/data. These helpers read both shapes.

const STANDARD_PAYLOAD_KEYS = new Set([
  "description", "entity", "entity_id", "actor_role", "actor_name",
  "method", "path", "ip", "user_agent", "status", "changes", "data",
])

/** Extra context of an entry: `payload.data`, or the loose fields of an old entry. */
export const entryData = (e: ActivityEntry | null): Record<string, unknown> | null => {
  const p = e?.payload
  if (!p || typeof p !== "object") return null
  if (p.data && typeof p.data === "object" && Object.keys(p.data).length) return p.data
  const loose = Object.fromEntries(Object.entries(p).filter(([k]) => !STANDARD_PAYLOAD_KEYS.has(k)))
  return Object.keys(loose).length ? loose : null
}

/** The person the action was about (student/worker), when the entry names one. */
export const entrySubjectName = (e: ActivityEntry | null): string | null => {
  const d = entryData(e)
  const name = d?.user_name ?? d?.client_name ?? d?.student_name ?? d?.full_name
  return typeof name === "string" && name.trim() ? name : null
}

/** The readable sentence for an entry, built from old-style fields when there is no description. */
export const entryDescription = (e: ActivityEntry): string => {
  if (e.payload?.description) return e.payload.description
  const name = entrySubjectName(e)
  if (name && e.action === "QR_OTP_GENERATED") return `Generated a meal QR code for ${name}`
  return name ? `${actionLabel(e.action)}: ${name}` : actionLabel(e.action)
}

/** The record the entry is about, for "View the full history". Old entries only carry user_id. */
export const entryTarget = (e: ActivityEntry | null): { entity: string; id: string } | null => {
  const p = e?.payload
  if (p?.entity && p?.entity_id) return { entity: String(p.entity), id: String(p.entity_id) }
  const userId = entryData(e)?.user_id
  return userId ? { entity: "user", id: String(userId) } : null
}

/** "user_name" -> "User name"; a few keys get friendlier names. */
const DATA_LABELS: Record<string, string> = {
  user_name: "Student / worker",
  user_id: "Student / worker ID",
  qr_length: "QR code length",
  client_name: "Client",
  meal_type: "Meal type",
  meal_types: "Meal types",
  source: "Paid from",
  remaining_meals: "Meals left",
  remaining_balance: "Balance left (RWF)",
  student_type: "Student type",
  reason: "Reason",
  scans_count: "Scans",
  gap_plates: "Plate gap",
  gap_rwf: "Gap (RWF)",
  kind: "Entry type",
  quantity: "Quantity",
  error: "Error",
}
export const dataLabel = (key: string) => {
  if (DATA_LABELS[key]) return DATA_LABELS[key]
  const s = key.replace(/_/g, " ")
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Show a changes/data value; money may arrive as a string like "15000.00". */
export const showValue = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—"
  if (typeof v === "object") return JSON.stringify(v)
  return String(v)
}
