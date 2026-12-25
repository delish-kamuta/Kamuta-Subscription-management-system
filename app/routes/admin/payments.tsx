import { SidebarTrigger } from "~/components/ui/sidebar";
import { Header } from "../../../components/Header";
import PaymentFilters from "~/components/payments/PaymentFilters";
import FinancialStatsSection from "~/components/payments/FinancialStatsSection";
import ChartsSection from "~/components/payments/ChartsSection";
import PaymentModals from "~/components/payments/PaymentModals";
import PaymentTable from "~/components/payments/PaymentTable";
import { usePaymentStats } from "~/hooks/usePaymentStats";
import { usePaymentOverview } from "~/hooks/usePaymentOverview";
import { formatCurrency } from "~/lib/utils";

const Payments = () => {
  const itemsPerPage = 20;
  const p = usePaymentStats(itemsPerPage);

  const { data: overviewData } = usePaymentOverview({ time_range: 'week' });

  const paymentMethods = overviewData ? [
    { method: "Cash", count: overviewData.by_payment_method.cash.count, percentage: overviewData.by_payment_method.cash.percentage },
    { method: "MoMo", count: overviewData.by_payment_method.momo.count, percentage: overviewData.by_payment_method.momo.percentage }
  ] : [];

  const dailyRevenue = overviewData?.daily_trends || [];

  // Sliding window of 5 page buttons around the current page
  const windowSize = 5;
  const start = Math.max(1, Math.min(p.currentPage - Math.floor(windowSize / 2), p.totalPages - windowSize + 1));
  const pageNumbers = Array.from({ length: Math.min(windowSize, p.totalPages) }, (_, i) => start + i);

  return (
    <main className="dashboard wrapper">
      <Header
        title="All Payments"
        description="Track activity, trends, and popular destinations in real time"
        action={
          <SidebarTrigger className="rounded-md p-1 border border-transparent md:border-slate-200" />
        }
      />

      {/* Financial Summary */}
      <FinancialStatsSection summary={overviewData?.summary || null} />

      {/* Charts Section */}
      <ChartsSection
        dailyRevenue={dailyRevenue}
        paymentMethods={paymentMethods}
        totalRevenue={overviewData?.summary.total_revenue || 0}
      />

      {/* Payments Table */}
      <section className="mt-6 bg-white rounded-lg shadow-sm">
        <PaymentFilters
          searchTerm={p.searchTerm}
          setSearchTerm={p.setSearchTerm}
          showBranchFilter={p.isAdmin}
          branchFilter={p.branchFilter}
          setBranchFilter={p.setBranchFilter}
          cashierFilter={p.cashierFilter}
          setCashierFilter={p.setCashierFilter}
          methodFilter={p.methodFilter}
          setMethodFilter={p.setMethodFilter}
          typeFilter={p.typeFilter}
          setTypeFilter={p.setTypeFilter}
          startDate={p.startDate}
          setStartDate={p.setStartDate}
          endDate={p.endDate}
          setEndDate={p.setEndDate}
          onClearFilters={p.clearFilters}
          onExport={p.isAdmin ? p.handleExport : undefined}
          exporting={p.exporting}
          exportError={p.exportError}
          branches={p.branches}
          cashiers={p.cashiers}
        />

        {p.error && (
          <div className="px-4 md:px-6 py-4 text-sm text-red-600 bg-red-50">{p.error}</div>
        )}

        {!p.error && (
          <>
            <div className="px-4 md:px-6 py-2 text-sm text-gray-500 bg-gray-50/50 flex flex-wrap w-full justify-end gap-x-2">
              {p.loading ? (
                <span>Loading payments…</span>
              ) : (
                <>
                  Found <span className="font-medium text-green-600">{p.totalItems.toLocaleString()}</span> payments
                  {p.summary && (
                    <>
                      totalling <span className="font-medium text-green-600">{formatCurrency(p.summary.total_amount)}</span>
                    </>
                  )}
                  <span className="text-gray-400 text-xs self-center">(page {p.currentPage} of {p.totalPages})</span>
                </>
              )}
            </div>
            <div className={p.loading ? "opacity-50 pointer-events-none" : ""}>
              <PaymentTable payments={p.items} showBranch={p.isAdmin} onViewDetails={p.handleViewDetails} />
            </div>
          </>
        )}

        {/* Pagination */}
        <div className="px-4 md:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            onClick={() => p.setCurrentPage((n) => Math.max(1, n - 1))}
            disabled={p.currentPage <= 1 || p.loading}
            className="px-4 py-2 border rounded-md disabled:opacity-50"
          >
            ← Previous
          </button>
          <div className="flex gap-2 flex-wrap justify-center items-center">
            {pageNumbers.map((page) => (
              <button
                key={page}
                onClick={() => p.setCurrentPage(page)}
                className={`w-8 h-8 rounded-md ${
                  p.currentPage === page ? "bg-blue-600 text-white" : "border border-gray-300"
                }`}
              >
                {page}
              </button>
            ))}
            {p.totalPages > windowSize && (
              <span className="text-xs text-gray-500 ml-2">of {p.totalPages}</span>
            )}
          </div>
          <button
            onClick={() => p.setCurrentPage((n) => Math.min(p.totalPages, n + 1))}
            disabled={p.currentPage >= p.totalPages || p.loading}
            className="px-4 py-2 border rounded-md disabled:opacity-50"
          >
            Next →
          </button>
        </div>
      </section>

      {/* Modals */}
      <PaymentModals
        viewDetailsOpen={p.viewDetailsOpen}
        setViewDetailsOpen={p.setViewDetailsOpen}
        selectedItem={p.selectedItem}
      />
    </main>
  );
};

export default Payments;
