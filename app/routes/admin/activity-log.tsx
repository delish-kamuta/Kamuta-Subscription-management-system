import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router";
import { Search, Calendar, AlertTriangle, ChevronRight } from "lucide-react";
import { Header } from "../../../components/Header";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { useAppDispatch, useAppSelector } from "~/store/hooks";
import { fetchBranchesThunk } from "~/store/branchesSlice";
import { fetchUsersThunk } from "~/store/usersSlice";
import { isSuperAdmin } from "~/types/auth";
import {
  ACTIVITY_ACTIONS,
  actionLabel,
  formatKigali,
  getActivitySummary,
  isRisky,
  listActivity,
  roleBadgeClass,
  roleLabel,
  type ActivityEntry,
  type ActivityFilters,
  type ActivityPagination,
  type ActivitySummary,
} from "~/services/staffActivity";
import { ActivityDetailSheet } from "~/components/activity/ActivityDetailSheet";

const ROLE_OPTIONS = [
  { value: "admin,cashier", label: "Admin + Cashier" },
  { value: "admin", label: "Admin" },
  { value: "cashier", label: "Cashier" },
  { value: "super_admin", label: "Super admin" },
  { value: "admin,cashier,super_admin", label: "Everyone" },
];

const selectClass = "w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white";
const ITEMS_PER_PAGE = 20;

export default function ActivityLogPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const allowed = isSuperAdmin(user?.role);
  const branches = useAppSelector((s) => s.branches.items);
  const branchesLoaded = useAppSelector((s) => s.branches.loaded);
  const users = useAppSelector((s) => s.users.items);
  const usersLoaded = useAppSelector((s) => s.users.loaded);

  // Filters
  const [role, setRole] = useState("admin,cashier");
  const [actorId, setActorId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  // "History of this record" (set from the detail panel or a History button)
  const [entity, setEntity] = useState<{ entity: string; entity_id: string } | null>(null);
  const [page, setPage] = useState(1);

  // Data
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [pagination, setPagination] = useState<ActivityPagination | null>(null);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ActivityEntry | null>(null);

  useEffect(() => {
    if (!allowed) return;
    if (!branchesLoaded) dispatch(fetchBranchesThunk());
    if (!usersLoaded) dispatch(fetchUsersThunk());
  }, [allowed, branchesLoaded, usersLoaded, dispatch]);

  // Debounce search (~300ms); a new search starts again from page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchTerm) setPage(1);
        return searchTerm;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Change a filter and go back to page 1 in the same render
  const withPageReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const staffOptions = useMemo(
    () =>
      (Array.isArray(users) ? users : [])
        .filter((u: any) => ["admin", "cashier", "super_admin"].includes(String(u.role).toLowerCase()))
        .map((u: any) => ({ id: String(u.id), name: `${u.full_name} (${roleLabel(String(u.role).toLowerCase())})` }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users]
  );

  const filters: ActivityFilters = useMemo(() => {
    const f: ActivityFilters = { role };
    if (actorId) f.actor_id = actorId;
    if (branchId) f.branch_id = branchId;
    if (action) f.action = action;
    if (startDate) f.start_date = startDate;
    if (endDate) f.end_date = endDate;
    const term = debouncedSearch.trim();
    if (term) f.search = term.slice(0, 100);
    if (!showRaw) f.type = "event";
    if (entity) {
      f.entity = entity.entity;
      f.entity_id = entity.entity_id;
    }
    return f;
  }, [role, actorId, branchId, action, startDate, endDate, debouncedSearch, showRaw, entity]);

  // List (newest first, paginated). The request id ignores outdated responses.
  const listRequest = useRef(0);
  useEffect(() => {
    if (!allowed) return;
    const id = ++listRequest.current;
    setLoading(true);
    setError(null);
    listActivity({ ...filters, page, limit: ITEMS_PER_PAGE })
      .then((res) => {
        if (id !== listRequest.current) return;
        setItems(res.items);
        setPagination(res.pagination ?? null);
      })
      .catch((e: any) => {
        if (id !== listRequest.current) return;
        setItems([]);
        setPagination(null);
        setError(e?.message || "Failed to load the activity log");
      })
      .finally(() => {
        if (id === listRequest.current) setLoading(false);
      });
  }, [allowed, filters, page]);

  // Summary cards (same filters, all types so the "failed/blocked" figure is meaningful)
  const summaryRequest = useRef(0);
  useEffect(() => {
    if (!allowed) return;
    const id = ++summaryRequest.current;
    const { type: _t, ...rest } = filters;
    getActivitySummary(rest)
      .then((s) => { if (id === summaryRequest.current) setSummary(s); })
      .catch(() => { if (id === summaryRequest.current) setSummary(null); });
  }, [allowed, filters]);

  if (!allowed) return <Navigate to="/unauthorized" replace />;

  const totalPages = Math.max(1, pagination?.total_pages ?? 1);
  const totalItems = pagination?.total_items ?? 0;
  const windowSize = 5;
  const start = Math.max(1, Math.min(page - Math.floor(windowSize / 2), totalPages - windowSize + 1));
  const pageNumbers = Array.from({ length: Math.min(windowSize, totalPages) }, (_, i) => start + i);

  const loginFailures = summary?.by_action.find((a) => a.action === "LOGIN_FAILED")?.count ?? 0;
  const mostActive = summary?.by_actor[0];

  const hasFilters = Boolean(
    actorId || branchId || action || startDate || endDate || searchTerm || showRaw || entity || role !== "admin,cashier"
  );
  const clearFilters = () => {
    setRole("admin,cashier");
    setActorId("");
    setBranchId("");
    setAction("");
    setStartDate("");
    setEndDate("");
    setSearchTerm("");
    setDebouncedSearch("");
    setShowRaw(false);
    setEntity(null);
    setPage(1);
  };

  return (
    <main className="dashboard wrapper">
      <Header
        title="Activity Log"
        description="Everything admins and cashiers do, newest first"
        action={<SidebarTrigger className="rounded-md p-1 border border-transparent md:border-slate-200" />}
      />

      {/* Summary cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <SummaryCard label="Total actions" value={summary?.total} />
        <SummaryCard label="Business events" value={summary?.events} />
        <SummaryCard label="Failed logins" value={summary ? loginFailures : undefined} warn={loginFailures > 0} />
        <SummaryCard
          label="Most active"
          value={mostActive ? mostActive.full_name : summary ? "—" : undefined}
          hint={mostActive ? `${mostActive.count} actions · ${roleLabel(mostActive.role)}` : undefined}
        />
      </section>

      <section className="bg-white rounded-lg shadow-sm">
        {/* Filters */}
        <div className="p-4 md:p-6 border-b border-gray-200 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              type="text"
              placeholder="Search by staff name, action or description"
              value={searchTerm}
              maxLength={100}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 border-gray-300"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <Filter label="Role">
              <select value={role} onChange={(e) => withPageReset(setRole)(e.target.value)} className={selectClass}>
                {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Filter>
            <Filter label="Staff">
              <select value={actorId} onChange={(e) => withPageReset(setActorId)(e.target.value)} className={selectClass}>
                <option value="">All</option>
                {staffOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Filter>
            <Filter label="Branch">
              <select value={branchId} onChange={(e) => withPageReset(setBranchId)(e.target.value)} className={selectClass}>
                <option value="">All</option>
                {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name || b.id}</option>)}
              </select>
            </Filter>
            <Filter label="Action">
              <select value={action} onChange={(e) => withPageReset(setAction)(e.target.value)} className={selectClass}>
                <option value="">All</option>
                {ACTIVITY_ACTIONS.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
              </select>
            </Filter>
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-3">
              <div className="flex items-center gap-2 border border-gray-300 rounded-md px-2 py-2 bg-white">
                <Calendar className="w-4 h-4 text-gray-400" />
                <input type="date" value={startDate} max={endDate || undefined}
                  onChange={(e) => withPageReset(setStartDate)(e.target.value)} className="text-sm outline-none" />
                <span className="text-gray-400 text-sm">to</span>
                <input type="date" value={endDate} min={startDate || undefined}
                  onChange={(e) => withPageReset(setEndDate)(e.target.value)} className="text-sm outline-none" />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" checked={showRaw} onChange={(e) => withPageReset(setShowRaw)(e.target.checked)}
                  className="rounded border-gray-300" />
                Show raw requests
              </label>
            </div>
            {hasFilters && (
              <Button variant="ghost" className="text-sm" onClick={clearFilters}>Clear filters</Button>
            )}
          </div>

          {entity && (
            <div className="flex items-center justify-between gap-2 bg-blue-50 text-blue-800 text-sm rounded-md px-3 py-2">
              <span>Showing the history of one {entity.entity} record.</span>
              <button type="button" className="underline" onClick={() => withPageReset(setEntity)(null)}>Show all</button>
            </div>
          )}
        </div>

        {error && <div className="px-4 md:px-6 py-4 text-sm text-red-600 bg-red-50">{error}</div>}

        {!error && (
          <>
            <div className="px-4 md:px-6 py-2 text-sm text-gray-500 bg-gray-50/50 flex justify-end gap-2">
              {loading ? "Loading…" : (
                <>
                  <span><span className="font-medium text-gray-900">{totalItems.toLocaleString()}</span> entries</span>
                  <span className="text-gray-400 text-xs self-center">(page {page} of {totalPages})</span>
                </>
              )}
            </div>
            <div className={`overflow-x-auto ${loading ? "opacity-50 pointer-events-none" : ""}`}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">Time</TableHead>
                    <TableHead className="whitespace-nowrap">Staff</TableHead>
                    <TableHead className="whitespace-nowrap hidden md:table-cell">Branch</TableHead>
                    <TableHead>What happened</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((e) => {
                    const risky = isRisky(e);
                    const actorRole = e.actor?.role ?? e.payload?.actor_role ?? null;
                    const status = e.payload?.status;
                    return (
                      <TableRow
                        key={e.id}
                        onClick={() => setSelected(e)}
                        className={`cursor-pointer ${risky ? "bg-orange-50/60 hover:bg-orange-50" : ""}`}
                      >
                        <TableCell className="whitespace-nowrap text-sm text-gray-600">{formatKigali(e.created_at)}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="text-sm font-medium">{e.actor?.full_name || e.payload?.actor_name || "Unknown"}</div>
                          <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-xs ${roleBadgeClass(actorRole)}`}>
                            {roleLabel(actorRole)}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm hidden md:table-cell">{e.branch?.name || "—"}</TableCell>
                        <TableCell className="text-sm">
                          <div className="flex items-start gap-2">
                            {risky && <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" aria-label="Needs attention" />}
                            <div>
                              <div className={risky ? "text-orange-900" : ""}>{e.payload?.description || actionLabel(e.action)}</div>
                              <div className="text-xs text-gray-500 flex flex-wrap gap-2 mt-0.5">
                                <span>{actionLabel(e.action)}</span>
                                {typeof status === "number" && (
                                  <span className={status >= 400 ? (status === 403 ? "text-red-600 font-medium" : "text-orange-600") : "text-green-700"}>
                                    HTTP {status}{status === 403 ? " · blocked" : ""}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell><ChevronRight className="w-4 h-4 text-gray-400" /></TableCell>
                      </TableRow>
                    );
                  })}
                  {!loading && items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-sm text-gray-500 py-8">No activity matches these filters</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {/* Pagination */}
        <div className="px-4 md:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1 || loading}
            className="px-4 py-2 border rounded-md disabled:opacity-50">← Previous</button>
          <div className="flex gap-2 flex-wrap justify-center items-center">
            {pageNumbers.map((n) => (
              <button key={n} onClick={() => setPage(n)}
                className={`w-8 h-8 rounded-md ${page === n ? "bg-blue-600 text-white" : "border border-gray-300"}`}>{n}</button>
            ))}
            {totalPages > windowSize && <span className="text-xs text-gray-500 ml-2">of {totalPages}</span>}
          </div>
          <button onClick={() => setPage((n) => Math.min(totalPages, n + 1))} disabled={page >= totalPages || loading}
            className="px-4 py-2 border rounded-md disabled:opacity-50">Next →</button>
        </div>
      </section>

      <ActivityDetailSheet
        entry={selected}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        onShowHistory={(ent, entId) => {
          setSelected(null);
          // A record's full history: every role, events and raw requests
          setRole("admin,cashier,super_admin");
          setActorId("");
          setAction("");
          withPageReset(setEntity)({ entity: ent, entity_id: entId });
        }}
      />
    </main>
  );
}

function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs text-gray-500 block mb-1">{label}</label>
      {children}
    </div>
  );
}

function SummaryCard({ label, value, hint, warn }: { label: string; value?: number | string; hint?: string; warn?: boolean }) {
  return (
    <div className={`rounded-lg p-4 shadow-sm ${warn ? "bg-orange-50 border border-orange-200" : "bg-white"}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold truncate ${warn ? "text-orange-700" : "text-gray-900"}`}>
        {value === undefined ? "…" : typeof value === "number" ? value.toLocaleString() : value}
      </p>
      {hint && <p className="text-xs text-gray-500 mt-0.5 truncate">{hint}</p>}
    </div>
  );
}
