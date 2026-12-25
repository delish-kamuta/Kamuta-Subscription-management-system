import { API_BASE_URL, apiClient, ensureValidTokenOrMessage, getToken } from "~/lib/api"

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

export interface PaymentsExportResult {
  success: boolean
  message?: string
  /** HTTP status when the server refused the export (401, 404, ...) */
  status?: number
}

/** "payments_huye-campus.xlsx" from a Content-Disposition header, without any folder part */
function fileNameFrom(disposition: string | null): string {
  const header = disposition || ""
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i)
  let name = ""
  if (encoded) {
    try { name = decodeURIComponent(encoded[1]) } catch { name = "" }
  }
  if (!name) name = header.match(/filename="?([^";]+)"?/i)?.[1] || ""
  name = name.replace(/[\\/:*?"<>|]/g, "").trim()
  return name || "payments.xlsx"
}

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before freeing the file
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Download the payments matching `query` as an Excel file built by the backend
 * (admins only). Paging is ignored: the file holds every matching payment.
 */
export async function downloadPaymentsExcel(query: PaymentsQuery = {}): Promise<PaymentsExportResult> {
  const tokenError = ensureValidTokenOrMessage()
  if (tokenError) return { success: false, message: tokenError, status: 401 }

  const { page: _p, limit: _l, ...filters } = query
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") params.set(k, String(v)) })
  const qs = params.toString() ? `?${params.toString()}` : ""

  try {
    // Raw token, no "Bearer ": the same header apiClient sends
    const res = await fetch(`${API_BASE_URL}/payments/export${qs}`, {
      headers: { Authorization: getToken() || "" },
    })
    if (!res.ok) {
      // Errors come back as JSON, not as a file
      const body = await res.json().catch(() => null)
      return { success: false, status: res.status, message: body?.message || `Export failed (${res.status})` }
    }
    saveFile(await res.blob(), fileNameFrom(res.headers.get("Content-Disposition")))
    return { success: true }
  } catch (e: any) {
    return { success: false, message: e?.message || "Network error" }
  }
}
