import { Header } from "../../../components/Header";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Search, Calendar, Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { UserRole } from "~/types/auth";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import { Skeleton as UiSkeleton } from "~/components/ui/skeleton";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { exportToCsv } from "~\/lib\/utils";
import { useAppSelector, useAppDispatch } from "~/store/hooks";
import { fetchUsersThunk } from "~/store/usersSlice";
import { fetchBranchesThunk } from "~/store/branchesSlice";
import { fetchMealLogsThunk } from "~/store/mealLogsSlice";
import { listAllMealLogs, type MealLogItem, type MealLogsQuery } from "~/services/mealLogs";
import { MealLogsStats } from "~/components/meal-logs/MealLogsStats";

const MealsLogs = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [branchFilter, setBranchFilter] = useState<string>("");
  const [clientTypeFilter, setClientTypeFilter] = useState<string>("");
  const [mealTypeFilter, setMealTypeFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [mealTimeFilter, setMealTimeFilter] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [exporting, setExporting] = useState(false);
  const itemsPerPage = 20;
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const mealLogsState = useAppSelector((state) => state.mealLogs);
  const mealLogs = Array.isArray(mealLogsState.items) ? mealLogsState.items : [];
  const mealLogsLoading = mealLogsState.loading;
  const mealLogsError = mealLogsState.error;
  const branches = useAppSelector((state) => state.branches.items);
  const branchesLoaded = useAppSelector((state) => state.branches.loaded);
  const users = useAppSelector((state) => state.users.items);
  const usersLoaded = useAppSelector((state) => state.users.loaded);

  // Debounce search input (~300ms); a new search starts again from page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchTerm) setCurrentPage(1);
        return searchTerm;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Change a filter and go back to page 1 in the same render, so we never
  // fetch "new filter + old page" (the source of the stale-page race).
  const withPageReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setCurrentPage(1);
  };

  const resolveBranchName = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach(b => map.set(String(b.id), String(b.name || '')));
    return (id?: string | number | null) => {
      const key = id != null ? String(id) : '';
      return map.get(key) || '';
    };
  }, [branches]);

  const resolveUserName = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach(u => map.set(String(u.id), String(u.full_name || '')));
    return (id?: string | number | null) => {
      const key = id != null ? String(id) : '';
      return map.get(key) || '';
    };
  }, [users]);
    
    const userName = user?.name || "Guest";
    const userRole = user?.role || UserRole.CASHIER;
    const isCashier = userRole === UserRole.CASHIER;

  const userId = user?.id != null ? String(user.id) : "";
  const userBranchId = user?.branch_id != null ? String(user.branch_id) : "";

  // All filters are applied by the backend (database), with server-side pagination.
  const query: MealLogsQuery = useMemo(() => {
    const base: MealLogsQuery = {};
    if (clientTypeFilter) base.client_type = clientTypeFilter;
    if (mealTypeFilter)   base.meal_type = mealTypeFilter;
    if (sourceFilter)     base.deduction_source = sourceFilter;
    if (mealTimeFilter)   base.meal_time = mealTimeFilter;
    if (startDate)        base.date_from = startDate;
    if (endDate)          base.date_to = endDate;
    const term = debouncedSearch.trim();
    if (term)             base.search = term;

    if (userRole === UserRole.ADMIN) {
      if (branchFilter) base.branch_id = branchFilter;
    } else if (userRole === UserRole.CASHIER) {
      if (userBranchId) base.branch_id = userBranchId;
    } else if (userRole === UserRole.WAITSTAFF) {
      base.scanned_by = userId;
    } else {
      base.client_user_id = userId;
    }
    return base;
  }, [clientTypeFilter, mealTypeFilter, sourceFilter, mealTimeFilter, startDate, endDate,
      debouncedSearch, branchFilter, userRole, userId, userBranchId]);

  useEffect(() => {
    if (!user) return; // wait for auth so role scoping is never skipped
    const request = dispatch(fetchMealLogsThunk({ ...query, page: currentPage, limit: itemsPerPage }));
    // Cancel the in-flight request if filters/page change before it returns,
    // so a slow, stale response can never overwrite the newer one.
    return () => request.abort();
  }, [dispatch, query, currentPage, itemsPerPage, user]);

  useEffect(() => {
    if (!usersLoaded) dispatch(fetchUsersThunk());
    if (!branchesLoaded) dispatch(fetchBranchesThunk());
  }, [dispatch, usersLoaded, branchesLoaded]);

  const totalItems = mealLogsState.totalItems || 0;
  const totalPages = Math.max(1, mealLogsState.totalPages || 1);
  const visibleLogs = mealLogs;

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      // 100 rows per request, up to 1,000 requests (100k rows)
      const res = await listAllMealLogs(query, { maxPages: 1000 });
      if (!res.success) throw new Error(res.message || "Failed to fetch export data");
      const allRows: MealLogItem[] = res.items;
      if (res.truncated) alert(`Export limited to the most recent ${allRows.length.toLocaleString()} logs. Narrow the filters to export older logs.`);

      const headers = [
        "Client ID", "Client Name", "Client Type", "Meal Type", "Source",
        "Date", "Time", "Scanned By", "Branch",
      ];
      const rows = allRows.map((item) => [
        item.client_user_id || '',
        resolveUserName(item.client_user_id),
        item.client_type,
        item.meal_type,
        item.deduction_source,
        new Date(item.created_at).toLocaleDateString(),
        new Date(item.created_at).toLocaleTimeString(),
        resolveUserName(item.scanned_by) || item.scanned_by || '',
        resolveBranchName(item.branch_id) || item.branch_id || '',
      ]);
      exportToCsv(headers, rows, "meals_logs");
    } catch (e: any) {
      alert(`Export failed: ${e?.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="dashboard wrapper">
      <Header
        title="Meal Logs"
        description="Track activity, trends, and popular destinations in real time"
        action={
          <SidebarTrigger className="rounded-md p-1 border border-transparent md:border-slate-200" />
        }
      />

      {mealLogsError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-4" role="alert">
          <strong className="font-bold">Error loading logs:</strong>
          <span className="block sm:inline"> {mealLogsError}</span>
        </div>
      )}

      {/* Stats Section */}
      <MealLogsStats 
        resolveUserName={resolveUserName} 
        resolveBranchName={resolveBranchName} 
        branches={branches}
      />

      {/* Meals Logs Table Section */}
      <section className="mt-6 bg-white rounded-lg shadow-sm">
        {/* Search and Filters */}
        <div className="p-4 md:p-6 border-b border-gray-200">
          {/* Search Bar */}
          <div className="mb-4">
            <div className="w-full relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input
                type="text"
                placeholder="Search by client name, client ID or log ID"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 border-gray-300"
              />
            </div>
          </div>

          {/* Filters Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {/* Branch Filter (Admin only) */}
            {userRole === UserRole.ADMIN && (
              <div>
                <label className="text-xs text-gray-500 block mb-1">Branch</label>
                <select
                  value={branchFilter}
                  onChange={(e) => withPageReset(setBranchFilter)(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white"
                >
                  <option value="">All</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>{b.name || b.id}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Client Type Filter */}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Client Type</label>
              <select
                value={clientTypeFilter}
                onChange={(e) => withPageReset(setClientTypeFilter)(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="">All</option>
                <option value="student">Student</option>
                <option value="worker">Worker</option>
                <option value="irregular_client">Irregular Client</option>
              </select>
            </div>

            {/* Meal Type Filter */}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Meal Type</label>
              <select
                value={mealTypeFilter}
                onChange={(e) => withPageReset(setMealTypeFilter)(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="">All</option>
                <option value="Regular">Regular</option>
                <option value="VIP">VIP</option>
                <option value="VVIP">VVIP</option>
              </select>
            </div>

            {/* Meal Time Filter */}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Meal Time</label>
              <select
                value={mealTimeFilter}
                onChange={(e) => withPageReset(setMealTimeFilter)(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="">All Day</option>
                <option value="Lunch">Lunch</option>
                <option value="Supper">Supper</option>
              </select>
            </div>

            {/* Source Filter */}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Source</label>
              <select
                value={sourceFilter}
                onChange={(e) => withPageReset(setSourceFilter)(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="">All</option>
                <option value="subscription">Subscription</option>
                <option value="prepaid">Prepaid</option>
                <option value="credit">Credit</option>
                <option value="paid_ticket">Paid Ticket</option>
              </select>
            </div>
          </div>

          {/* Date Range and Actions */}
          <div className="flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
            {/* Date Range */}
            <div className="flex flex-col md:flex-row items-center gap-2">
              <div className="flex items-center gap-2 border border-gray-300 rounded-md px-2 py-2 bg-white">
                <Calendar className="w-4 h-4 text-gray-400" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => withPageReset(setStartDate)(e.target.value)}
                  max={endDate || undefined}
                  className="text-sm outline-none w-32"
                />
                <span className="text-gray-400 text-sm">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => withPageReset(setEndDate)(e.target.value)}
                  min={startDate || undefined}
                  className="text-sm outline-none w-32"
                />
              </div>
              {(startDate || endDate) && (
                <Button
                  variant="ghost"
                  className="text-sm"
                  onClick={() => { setStartDate(""); setEndDate(""); setCurrentPage(1); }}
                >
                  Clear
                </Button>
              )}
            </div>

            {/* Export Button */}
            <Button variant="outline" className="text-sm border-gray-300" onClick={handleExport} disabled={exporting}>
              <Download className="w-4 h-4 mr-2" /> {exporting ? "Exporting..." : "Export"}
            </Button>
          </div>
        </div>

        {/* Loading and Error States */}
        {mealLogsLoading && (
          <div className="mt-6 space-y-4">
             <div className="flex justify-between items-center mb-4">
               <UiSkeleton className="h-10 w-[200px]" />
               <UiSkeleton className="h-10 w-[120px]" />
             </div>
             <div className="border border-gray-200 rounded-md">
                <div className="h-12 bg-gray-50/50 border-b border-gray-200 px-4 flex items-center gap-4">
                   <UiSkeleton className="h-4 w-[100px]" />
                   <UiSkeleton className="h-4 w-[80px]" />
                   <UiSkeleton className="h-4 w-[80px]" />
                   <UiSkeleton className="h-4 w-[120px]" />
                   <UiSkeleton className="h-4 w-[120px]" />
                </div>
                {[1, 2, 3, 4, 5].map((i) => (
                   <div key={i} className="h-16 px-4 flex items-center gap-4 border-b last:border-0 border-gray-200">
                      <UiSkeleton className="h-4 w-[100px]" />
                      <UiSkeleton className="h-4 w-[80px]" />
                      <UiSkeleton className="h-4 w-[80px]" />
                      <UiSkeleton className="h-4 w-[120px]" />
                      <UiSkeleton className="h-4 w-[120px]" />
                   </div>
                ))}
             </div>
          </div>
        )}
        {mealLogsState.error && (
          <div className="p-6 text-center text-red-500 bg-red-50">
            Error: {mealLogsState.error}
          </div>
        )}

        {!mealLogsLoading && !mealLogsState.error && (
          <>
            <div className="px-4 md:px-6 py-2 text-sm text-gray-500  border-gray-100 bg-gray-50/50 flex w-full justify-end gap-2">
               Found <span className="font-medium text-green-600">{totalItems.toLocaleString()}</span> meal logs
               <span className="text-gray-400 text-xs self-center">
                 (page {currentPage} of {totalPages})
               </span>
            </div>
            {/* Logs Table */}
            <div className="mt-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">Client Name</TableHead>
                <TableHead className="whitespace-nowrap">Client Type</TableHead>
                <TableHead className="whitespace-nowrap">Meal Type</TableHead>
                <TableHead className="whitespace-nowrap">Source</TableHead>
                <TableHead className="whitespace-nowrap hidden lg:table-cell">Date & Time</TableHead>
                <TableHead className="whitespace-nowrap hidden md:table-cell">Scanned By</TableHead>
                {!isCashier && (
                  <TableHead className="whitespace-nowrap hidden xl:table-cell">Branch</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleLogs.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-sm font-medium">
                    {item.clientUser?.full_name || resolveUserName(item.client_user_id) ||
                      (item.client_type === 'irregular_client' ? 'Irregular Client' :
                       item.client_type === 'worker' ? 'Worker' : '-')}
                  </TableCell>
                  <TableCell className="text-sm">{item.client_type}</TableCell>
                  <TableCell className="text-sm">{item.meal_type}</TableCell>
                  <TableCell className="text-sm">{item.deduction_source}</TableCell>
                  <TableCell className="whitespace-nowrap hidden lg:table-cell text-sm">{new Date(item.created_at).toLocaleString()}</TableCell>
                  <TableCell className="whitespace-nowrap hidden md:table-cell text-sm">
                    {item.scannedBy?.full_name || item.scanner?.full_name || resolveUserName(item.scanned_by) || (item.scanned_by ? String(item.scanned_by) : "")}
                  </TableCell>
                  {!isCashier && (
                    <TableCell className="whitespace-nowrap hidden xl:table-cell text-sm">
                      {item.branch?.name || resolveBranchName(item.branch_id)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {!mealLogsLoading && visibleLogs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-sm text-gray-500">
                    No logs found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            </Table>
            </div>

            {/* Pagination */}
            <div className="px-4 md:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <Button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                variant="outline"
              >
                ← Previous
              </Button>
              <div className="flex gap-2 flex-wrap justify-center items-center">
                {(() => {
                  const windowSize = 5;
                  const half = Math.floor(windowSize / 2);
                  const start = Math.max(1, Math.min(currentPage - half, totalPages - windowSize + 1));
                  const pages = Array.from(
                    { length: Math.min(windowSize, totalPages) },
                    (_, i) => start + i
                  );
                  return pages.map((page) => (
                    <Button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={currentPage === page ? "bg-blue-600 w-8 h-8 p-0 text-white" : "outline w-8 h-8 p-0"}
                    >
                      {page}
                    </Button>
                  ));
                })()}
                {totalPages > 5 && (
                  <span className="text-xs text-gray-500 ml-2">of {totalPages}</span>
                )}
              </div>
              <Button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                variant="outline"
              >
                Next →
              </Button>
            </div>
          </>
        )}
      </section>

      {/* View/Edit sheets removed (legacy UI causing compile errors) */}
    </main>
  );
};

export default MealsLogs;
