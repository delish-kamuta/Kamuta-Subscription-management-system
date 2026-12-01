import { apiClient, ensureValidTokenOrMessage } from "~/lib/api"

/** One payment: a student subscription payment or a worker wallet top-up. */
export interface PaymentItem {
  id: string
  type: "subscription" | "wallet"
  amount: number
  payment_method: "cash" | "momo" | null
  created_at: string
  client_user_id: string | null
  client_name: string | null
  reg_number: string | null
  branch_id: string | null
  branch_name: string | null
  /** User who recorded the payment; null for payments made before this was tracked */
  recorded_by: string | null
  recorded_by_name: string | null
  subscription_id: string | null
  meal_type: string | null
  total_meals: number | null
  description: string | null
}

export interface PaymentsPagination {
  current_page: number
  per_page: number
  total_items: number
  total_pages: number
  has_next: boolean
  has_prev: boolean
}

export interface PaymentsSummary {
  /** Totals for ALL payments matching the filters, not just this page */
  total_amount: number
  by_method: Partial<Record<"cash" | "momo", { count: number; amount: number }>>
}

export type PaymentsQuery = Partial<{
  search: string          // client name, reg number or exact payment ID
  branch_id: string       // admin only; cashiers are limited to their branch by the backend
  cashier_id: string      // user who recorded the payment
  payment_method: "cash" | "momo"
  type: "subscription" | "wallet"
  date_from: string       // YYYY-MM-DD, inclusive, Africa/Kigali day
  date_to: string         // YYYY-MM-DD, inclusive, Africa/Kigali day
  page: number
  limit: number           // max 100
}>

export interface PaymentsResponse {
  success: boolean
  message?: string
  data: PaymentItem[]
  pagination?: PaymentsPagination
  summary?: PaymentsSummary
}

export async function listPayments(query: PaymentsQuery = {}): Promise<PaymentsResponse> {
  const tokenError = ensureValidTokenOrMessage()
  if (tokenError) return { success: false, message: tokenError, data: [] }

  const params = new URLSearchParams()
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") params.set(k, String(v)) })
  const qs = params.toString() ? `?${params.toString()}` : ""

  try {
    const raw = await apiClient<any>(`/payments${qs}`)
    return {
      success: raw?.success ?? true,
      message: raw?.message,
      data: Array.isArray(raw?.data?.data) ? raw.data.data : [],
      pagination: raw?.data?.pagination,
      summary: raw?.data?.summary,
    }
  } catch (e: any) {
    return { success: false, message: e?.message || "Network error", data: [] }
  }
}

/** Every payment matching `query` (for export), fetched 100 at a time, 10 requests in parallel. */
export async function listAllPayments(
  query: PaymentsQuery = {},
  { maxPages = 1000, concurrency = 10 }: { maxPages?: number; concurrency?: number } = {}
): Promise<{ success: boolean; message?: string; items: PaymentItem[]; truncated: boolean }> {
  const { page: _p, limit: _l, ...base } = query
  const first = await listPayments({ ...base, page: 1, limit: 100 })
  if (!first.success) return { success: false, message: first.message, items: [], truncated: false }

  let items = first.data
  const reported = first.pagination?.total_pages ?? 1
  const pages = Math.min(reported, maxPages)
  for (let start = 2; start <= pages; start += concurrency) {
    const batch: Promise<PaymentsResponse>[] = []
    for (let p = start; p < Math.min(start + concurrency, pages + 1); p++) {
      batch.push(listPayments({ ...base, page: p, limit: 100 }))
    }
    const results = await Promise.all(batch)
    const failed = results.find((r) => !r.success)
    if (failed) return { success: false, message: failed.message || "Failed to fetch payments", items: [], truncated: false }
    for (const r of results) items = items.concat(r.data)
  }
  return { success: true, items, truncated: reported > maxPages }
}
