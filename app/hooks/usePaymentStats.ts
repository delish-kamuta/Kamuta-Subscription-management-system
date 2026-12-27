import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAppDispatch, useAppSelector } from "~/store/hooks";
import { fetchBranchesThunk } from "~/store/branchesSlice";
import { fetchUsersThunk } from "~/store/usersSlice";
import { logout } from "~/store/authSlice";
import { UserRole, mapApiRoleToUserRole, isAdmin as isAdminRole } from "~/types/auth";
import {
  downloadPaymentsExcel,
  listPayments,
  type PaymentItem,
  type PaymentsPagination,
  type PaymentsQuery,
  type PaymentsSummary,
} from "~/services/payments";

const KIGALI_TZ = "Africa/Kigali";

/** "1 Dec 2026, 14:05" in Kigali time, whatever the viewer's own timezone is */
export const formatKigaliDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: KIGALI_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export const paymentTypeLabel = (type: PaymentItem["type"]) =>
  type === "wallet" ? "Worker wallet" : "Student subscription";

export const paymentMethodLabel = (method: PaymentItem["payment_method"]) =>
  method === "cash" ? "Cash" : method === "momo" ? "MoMo" : "—";

/**
 * Payments table state: all filtering and pagination happen on the backend
 * (GET /payments), so the page only ever holds one page of rows.
 */
export const usePaymentStats = (itemsPerPage: number = 20) => {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const branchesState = useAppSelector((s) => (s as any).branches);
  const usersState = useAppSelector((s) => (s as any).users);

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [branchFilter, setBranchFilter] = useState("");
  const [cashierFilter, setCashierFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [items, setItems] = useState<PaymentItem[]>([]);
  const [pagination, setPagination] = useState<PaymentsPagination | null>(null);
  const [summary, setSummary] = useState<PaymentsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const [viewDetailsOpen, setViewDetailsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<PaymentItem | null>(null);

  // Lookup lists for the dropdowns
  useEffect(() => {
    if (!branchesState?.loaded && !branchesState?.loading) dispatch(fetchBranchesThunk());
    if (!usersState?.loaded && !usersState?.loading) dispatch(fetchUsersThunk());
  }, [dispatch, branchesState?.loaded, branchesState?.loading, usersState?.loaded, usersState?.loading]);

  // People who can record payments
  const cashiers = useMemo(() => {
    const list = Array.isArray(usersState?.items) ? usersState.items : [];
    return list
      .filter((u: any) => {
        const role = mapApiRoleToUserRole(u.role);
        return role === UserRole.CASHIER || isAdminRole(role);
      })
      .map((u: any) => ({ id: String(u.id), name: u.full_name || u.username || "Unknown" }))
      .sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name));
  }, [usersState?.items]);

  const branches = useMemo(
    () => (Array.isArray(branchesState?.items) ? branchesState.items : [])
      .map((b: any) => ({ id: String(b.id), name: b.name || String(b.id) })),
    [branchesState?.items]
  );

  // Debounce search (~300ms); a new search starts again from page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchTerm) setCurrentPage(1);
        return searchTerm;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Change a filter and go back to page 1 in the same render. An export error
  // was about the old filters, so it goes too.
  const withPageReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setCurrentPage(1);
    setExportError(null);
  };

  const isAdmin = isAdminRole(user?.role);

  const query: PaymentsQuery = useMemo(() => {
    const q: PaymentsQuery = {};
    const term = debouncedSearch.trim();
    if (term) q.search = term;
    if (isAdmin && branchFilter) q.branch_id = branchFilter; // cashiers are scoped by the backend
    if (cashierFilter) q.cashier_id = cashierFilter;
    if (methodFilter) q.payment_method = methodFilter as PaymentsQuery["payment_method"];
    if (typeFilter) q.type = typeFilter as PaymentsQuery["type"];
    if (startDate) q.date_from = startDate;
    if (endDate) q.date_to = endDate;
    return q;
  }, [debouncedSearch, isAdmin, branchFilter, cashierFilter, methodFilter, typeFilter, startDate, endDate]);

  // Fetch the current page. A request id makes sure a slow, outdated response
  // can never overwrite a newer one.
  const requestId = useRef(0);
  useEffect(() => {
    if (!user) return;
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    listPayments({ ...query, page: currentPage, limit: itemsPerPage }).then((res) => {
      if (id !== requestId.current) return;
      if (!res.success) {
        setError(res.message || "Failed to load payments");
        setItems([]);
        setPagination(null);
        setSummary(null);
      } else {
        setItems(res.data);
        setPagination(res.pagination ?? null);
        setSummary(res.summary ?? null);
      }
      setLoading(false);
    });
  }, [query, currentPage, itemsPerPage, user]);

  const totalItems = pagination?.total_items ?? 0;
  const totalPages = Math.max(1, pagination?.total_pages ?? 1);

  // Excel file built by the backend from the current filters (admins only; the API refuses others)
  const handleExport = async () => {
    if (exporting || !isAdmin) return;
    if (!loading && !error && totalItems === 0 &&
        !window.confirm("No payments match these filters. Download an empty file anyway?")) return;
    setExporting(true);
    setExportError(null);
    const res = await downloadPaymentsExcel(query);
    setExporting(false);
    if (res.success) return;

    if (res.status === 401) {
      // Login expired: same clean-up as the Log out button, then come back here after logging in
      dispatch(logout());
      try {
        localStorage.removeItem("authToken");
        localStorage.removeItem("authUser");
      } catch {}
      navigate("/auth/login", { state: { from: location } });
    } else if (res.status === 404 && !query.branch_id) {
      // Not about a branch: this backend has no export endpoint yet ("Route not found")
      setExportError("Excel export isn't available on this server yet. The backend needs updating.");
    } else if (res.status === 404) {
      setBranchFilter("");
      setCurrentPage(1);
      dispatch(fetchBranchesThunk());
      setExportError("Branch not found. The branch list has been reloaded, so pick the branch again.");
    } else if (res.status !== undefined && res.status >= 500) {
      setExportError("Could not generate the report, try again.");
    } else {
      setExportError(res.message || "Export failed.");
    }
  };

  const handleViewDetails = (payment: PaymentItem) => {
    setSelectedItem(payment);
    setViewDetailsOpen(true);
  };

  const clearFilters = () => {
    setExportError(null);
    setSearchTerm("");
    setDebouncedSearch("");
    setBranchFilter("");
    setCashierFilter("");
    setMethodFilter("");
    setTypeFilter("");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  return {
    loading,
    error,
    items,
    totalItems,
    totalPages,
    summary,
    currentPage,
    setCurrentPage,
    searchTerm,
    setSearchTerm: (v: string) => { setSearchTerm(v); setExportError(null); },
    branchFilter,
    setBranchFilter: withPageReset(setBranchFilter),
    cashierFilter,
    setCashierFilter: withPageReset(setCashierFilter),
    methodFilter,
    setMethodFilter: withPageReset(setMethodFilter),
    typeFilter,
    setTypeFilter: withPageReset(setTypeFilter),
    startDate,
    setStartDate: withPageReset(setStartDate),
    endDate,
    setEndDate: withPageReset(setEndDate),
    clearFilters,
    isAdmin,
    branches,
    cashiers,
    exporting,
    exportError,
    handleExport,
    viewDetailsOpen,
    setViewDetailsOpen,
    selectedItem,
    handleViewDetails,
  };
};
