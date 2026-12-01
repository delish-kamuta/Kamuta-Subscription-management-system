import { apiClient, ensureValidTokenOrMessage } from "~/lib/api"

export interface MealLogItem {
  id: string
  client_type: "student" | "worker" | "irregular_client" | string
  meal_type: "Regular" | "VIP" | "VVIP" | string
  deduction_source: "subscription" | "prepaid" | "credit" | "paid_ticket" | string
  branch_id?: string
  client_user_id?: string
  scanned_by?: string
  scanner?: { id: string; full_name: string }
  scannedBy?: { id: string; full_name: string }
  clientUser?: { id: string; full_name: string; role: string }
  branch?: { id: string; name: string; campus?: string }
  created_at: string
}

export interface MealLogsPagination {
  current_page: number
  per_page: number
  total_items: number
  total_pages: number
  has_next: boolean
  has_prev: boolean
}

export interface MealLogsResponse {
  success: boolean
  message?: string
  data?: MealLogItem[]
  pagination?: MealLogsPagination
}

export type MealLogsQuery = Partial<{
  client_type: string
  meal_type: string
  deduction_source: string
  branch_id: string
  client_user_id: string
  scanned_by: string
  page: number
  limit: number
  search: string     // client name, reg number, log ID or client user ID
  // YYYY-MM-DD, inclusive, Africa/Kigali days
  date_from: string
  date_to: string
  meal_time: string  // "Lunch" | "Supper"
}>

export async function listMealLogs(query: MealLogsQuery = {}): Promise<MealLogsResponse> {
  const tokenError = ensureValidTokenOrMessage()
  if (tokenError) return { success: false, message: tokenError }
  const params = new URLSearchParams()
  Object.entries(query).forEach(([k, v]) => { if (v) params.set(k, String(v)) })
  const queryString = params.toString() ? `?${params.toString()}` : ''
  
  try {
    const raw = await apiClient<any>(`/meal-logs${queryString}`)

    // The API wraps items in a double-nested shape: { data: { data: [...], pagination: {...} } }
    const items: MealLogItem[] =
      Array.isArray(raw?.data?.data) ? raw.data.data
      : Array.isArray(raw?.data)     ? raw.data
      : []

    const pagination: MealLogsPagination | undefined =
      raw?.data?.pagination ?? raw?.pagination ?? undefined

    return { success: raw?.success ?? true, message: raw?.message, data: items, pagination }
  } catch (e: any) {
    return { success: false, message: e?.message || "Network error" }
  }
}

export interface AllMealLogsResult {
  success: boolean
  message?: string
  items: MealLogItem[]
  totalItems: number
  /** true when the safety cap stopped us before every page was fetched */
  truncated: boolean
}

/**
 * Fetch every page matching `query` (page/limit are ignored), with bounded
 * concurrency so large result sets don't exhaust browser connections.
 */
export async function listAllMealLogs(
  query: MealLogsQuery = {},
  opts: { pageSize?: number; maxPages?: number; concurrency?: number } = {}
): Promise<AllMealLogsResult> {
  const { pageSize = 100, maxPages = 200, concurrency = 10 } = opts
  const { page: _p, limit: _l, ...base } = query

  const first = await listMealLogs({ ...base, page: 1, limit: pageSize })
  if (!first.success) {
    return { success: false, message: first.message, items: [], totalItems: 0, truncated: false }
  }

  let items: MealLogItem[] = first.data ?? []
  const reportedPages = first.pagination?.total_pages ?? 1
  const pages = Math.min(reportedPages, maxPages)

  for (let start = 2; start <= pages; start += concurrency) {
    const end = Math.min(start + concurrency, pages + 1)
    const batch: Promise<MealLogsResponse>[] = []
    for (let p = start; p < end; p++) batch.push(listMealLogs({ ...base, page: p, limit: pageSize }))
    const results = await Promise.all(batch)
    const failed = results.find((r) => !r.success)
    if (failed) {
      return { success: false, message: failed.message || "Failed to fetch meal logs", items: [], totalItems: 0, truncated: false }
    }
    for (const r of results) items = items.concat(r.data ?? [])
  }

  return {
    success: true,
    items,
    totalItems: first.pagination?.total_items ?? items.length,
    truncated: reportedPages > maxPages,
  }
}

export interface MealLogsStatsResponse {
  success: boolean;
  data?: {
    totalMeals: number;
    dailyLogsData: { date: string; day: string; count: number }[]; // Updated to match new backend response
    lunchVsSupperData: { Lunch: number; Supper: number }; // Changed array -> object
    branchStats: Record<string, { Regular: number; VIP: number; VVIP: number }>;
    topScanners: { scanned_by: string; full_name: string; count: number }[]; // Expanded
    // Adding optional fields in case they are restored later or computed on frontend
    thisMonthMeals?: number;
    lastMonthMeals?: number;
  };
  message?: string;
}

export async function getMealLogsStats(
  timeFilter: string = "Week",
  selectedPeriodDate?: string
): Promise<MealLogsStatsResponse> {
  const tokenError = ensureValidTokenOrMessage()
  if (tokenError) return { success: false, message: tokenError }
  
  try {
    const params = new URLSearchParams();
    params.set("timeFilter", timeFilter);
    if (selectedPeriodDate) {
      params.set("selectedPeriodDate", selectedPeriodDate);
    }
    
    const data = await apiClient<any>(`/meal-logs/stats?${params.toString()}`)
    return data as MealLogsStatsResponse
  } catch (e: any) {
    return { success: false, message: e?.message || "Failed to fetch stats" }
  }
}
