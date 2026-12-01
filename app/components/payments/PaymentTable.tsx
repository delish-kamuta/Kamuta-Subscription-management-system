import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Button } from "~/components/ui/button";
import { MoreHorizontal, Eye } from "lucide-react";
import { formatCurrency } from "~/lib/utils";
import type { PaymentItem } from "~/services/payments";
import {
  formatKigaliDateTime,
  paymentMethodLabel,
  paymentTypeLabel,
} from "~/hooks/usePaymentStats";

interface PaymentTableProps {
  /** Already the current page from the server */
  payments: PaymentItem[];
  showBranch: boolean;
  onViewDetails: (payment: PaymentItem) => void;
}

export default function PaymentTable({ payments, showBranch, onViewDetails }: PaymentTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="whitespace-nowrap">Client</TableHead>
            <TableHead className="whitespace-nowrap hidden md:table-cell">Type</TableHead>
            <TableHead className="whitespace-nowrap">Amount</TableHead>
            <TableHead className="whitespace-nowrap">Method</TableHead>
            <TableHead className="whitespace-nowrap hidden lg:table-cell">Date & Time</TableHead>
            {showBranch && <TableHead className="whitespace-nowrap hidden xl:table-cell">Branch</TableHead>}
            <TableHead className="whitespace-nowrap hidden md:table-cell">Recorded by</TableHead>
            <TableHead className="whitespace-nowrap">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div className="font-medium text-sm">{p.client_name || "—"}</div>
                {p.reg_number && <div className="text-xs text-gray-500">{p.reg_number}</div>}
              </TableCell>
              <TableCell className="text-sm hidden md:table-cell">{paymentTypeLabel(p.type)}</TableCell>
              <TableCell className="font-semibold text-green-600 whitespace-nowrap">{formatCurrency(p.amount)}</TableCell>
              <TableCell className="text-sm">{paymentMethodLabel(p.payment_method)}</TableCell>
              <TableCell className="text-sm text-muted-foreground whitespace-nowrap hidden lg:table-cell">
                {formatKigaliDateTime(p.created_at)}
              </TableCell>
              {showBranch && (
                <TableCell className="text-sm whitespace-nowrap hidden xl:table-cell">{p.branch_name || "—"}</TableCell>
              )}
              <TableCell className="text-sm hidden md:table-cell">
                {p.recorded_by_name || <span className="text-gray-400">Not recorded</span>}
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 bg-white border border-black/10">
                    <DropdownMenuItem onClick={() => onViewDetails(p)}>
                      <Eye className="mr-2 h-4 w-4" />
                      View Details
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
          {payments.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center text-sm text-gray-500 py-8">
                No payments found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
