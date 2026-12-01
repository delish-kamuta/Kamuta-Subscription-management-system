import { Search, Calendar, Download } from "lucide-react";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";

interface Option {
  id: string;
  name: string;
}

interface PaymentFiltersProps {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  showBranchFilter: boolean;
  branchFilter: string;
  setBranchFilter: (value: string) => void;
  cashierFilter: string;
  setCashierFilter: (value: string) => void;
  methodFilter: string;
  setMethodFilter: (value: string) => void;
  typeFilter: string;
  setTypeFilter: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  onClearFilters: () => void;
  onExport: () => void;
  exporting?: boolean;
  branches?: Option[];
  cashiers?: Option[];
}

const selectClass = "w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white";

export default function PaymentFilters({
  searchTerm,
  setSearchTerm,
  showBranchFilter,
  branchFilter,
  setBranchFilter,
  cashierFilter,
  setCashierFilter,
  methodFilter,
  setMethodFilter,
  typeFilter,
  setTypeFilter,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  onClearFilters,
  onExport,
  exporting = false,
  branches = [],
  cashiers = [],
}: PaymentFiltersProps) {
  const hasFilters = Boolean(
    searchTerm || branchFilter || cashierFilter || methodFilter || typeFilter || startDate || endDate
  );

  return (
    <div className="p-4 md:p-6 border-b border-gray-200">
      {/* Search */}
      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
        <Input
          type="text"
          placeholder="Search by client name, reg number or payment ID"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 border-gray-300"
        />
      </div>

      {/* Filters — values are IDs / API codes, never display names */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {showBranchFilter && (
          <div>
            <label className="text-xs text-gray-500 block mb-1">Branch</label>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className={selectClass}>
              <option value="">All</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-xs text-gray-500 block mb-1">Recorded by</label>
          <select value={cashierFilter} onChange={(e) => setCashierFilter(e.target.value)} className={selectClass}>
            <option value="">All</option>
            {cashiers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Payment Method</label>
          <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className={selectClass}>
            <option value="">All</option>
            <option value="cash">Cash</option>
            <option value="momo">MoMo</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Type</label>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={selectClass}>
            <option value="">All</option>
            <option value="subscription">Student subscription</option>
            <option value="wallet">Worker wallet</option>
          </select>
        </div>
      </div>

      {/* Date range + actions */}
      <div className="flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
        <div className="flex flex-col md:flex-row items-center gap-2">
          <div className="flex items-center gap-2 border border-gray-300 rounded-md px-2 py-2 bg-white">
            <Calendar className="w-4 h-4 text-gray-400" />
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
              className="text-sm outline-none"
            />
            <span className="text-gray-400 text-sm">to</span>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="text-sm outline-none"
            />
          </div>
          {hasFilters && (
            <Button variant="ghost" className="text-sm" onClick={onClearFilters}>
              Clear filters
            </Button>
          )}
        </div>
        <Button variant="outline" className="text-sm border-gray-300" onClick={onExport} disabled={exporting}>
          <Download className="w-4 h-4 mr-2" /> {exporting ? "Exporting..." : "Export"}
        </Button>
      </div>
    </div>
  );
}
