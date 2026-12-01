import { useState, useEffect, useMemo, useRef } from "react";
import { useAppDispatch, useAppSelector } from "~/store/hooks";
import { fetchBranchesThunk } from "~/store/branchesSlice";
import { fetchUsersThunk } from "~/store/usersSlice";
import { exportToCsv } from "~/lib/utils";
import { UserRole, mapApiRoleToUserRole } from "~/types/auth";
import {
  listAllPayments,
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
        return role === UserRole.CASHIER || role === UserRole.ADMIN;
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

  // Change a filter and go back to page 1 in the same render
  const withPageReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setCurrentPage(1);
  };

  const isAdmin = user?.role === UserRole.ADMIN;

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

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await listAllPayments(query);
      if (!res.success) throw new Error(res.message || "Failed to fetch export data");
      if (res.truncated) {
        alert(`Export limited to the most recent ${res.items.length.toLocaleString()} payments. Narrow the filters to export older ones.`);
      }
      const headers = [
        "Payment ID", "Date & Time (Kigali)", "Client Name", "Reg Number", "Type",
        "Meal Type", "Amount (RWF)", "Payment Method", "Branch", "Recorded By",
      ];
      const rows = res.items.map((p) => [
        p.id,
        formatKigaliDateTime(p.created_at),
        p.client_name || "",
        p.reg_number || "",
        paymentTypeLabel(p.type),
        p.meal_type || "",
        p.amount,
        paymentMethodLabel(p.payment_method),
        p.branch_name || "",
        p.recorded_by_name || "",
      ]);
      exportToCsv(headers, rows, "payments");
    } catch (e: any) {
      alert(`Export failed: ${e?.message || e}`);
    } finally {
      setExporting(false);
    }
  };

  const handleViewDetails = (payment: PaymentItem) => {
    setSelectedItem(payment);
    setViewDetailsOpen(true);
  };

  const clearFilters = () => {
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
    setSearchTerm,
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
    handleExport,
    viewDetailsOpen,
    setViewDetailsOpen,
    selectedItem,
    handleViewDetails,
  };
};
