import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "~/components/ui/sheet";
import { Separator } from "~/components/ui/separator";
import { formatCurrency } from "~/lib/utils";
import type { PaymentItem } from "~/services/payments";
import {
  formatKigaliDateTime,
  paymentMethodLabel,
  paymentTypeLabel,
} from "~/hooks/usePaymentStats";

interface PaymentModalsProps {
  viewDetailsOpen: boolean;
  setViewDetailsOpen: (open: boolean) => void;
  selectedItem: PaymentItem | null;
}

const Field = ({ label, value, className = "font-medium" }: { label: string; value: React.ReactNode; className?: string }) => (
  <div>
    <p className="text-sm text-gray-500">{label}</p>
    <p className={className}>{value}</p>
  </div>
);

export default function PaymentModals({
  viewDetailsOpen,
  setViewDetailsOpen,
  selectedItem: p,
}: PaymentModalsProps) {
  return (
    <Sheet open={viewDetailsOpen} onOpenChange={setViewDetailsOpen}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto bg-white p-6">
        <SheetHeader>
          <SheetTitle>Payment Details</SheetTitle>
          <SheetDescription>View complete payment information</SheetDescription>
        </SheetHeader>
        {p && (
          <div className="mt-6 space-y-4">
            <Field label="Payment ID" value={p.id} className="font-mono text-xs break-all" />
            <Separator />
            <Field label="Client Name" value={p.client_name || "—"} />
            {p.reg_number && <Field label="Reg Number" value={p.reg_number} />}
            <Field label="Branch" value={p.branch_name || "—"} />
            <Separator />
            <Field label="Amount Paid" value={formatCurrency(p.amount)} className="font-medium text-lg text-green-600" />
            <Field label="Payment Method" value={paymentMethodLabel(p.payment_method)} />
            <Field label="Type" value={paymentTypeLabel(p.type)} />
            {p.type === "subscription" && (
              <>
                <Field label="Meal Type" value={p.meal_type || "—"} />
                <Field label="Subscription Total Meals" value={p.total_meals ?? "—"} />
              </>
            )}
            {p.description && <Field label="Description" value={p.description} />}
            <Separator />
            <Field label="Date & Time (Kigali)" value={formatKigaliDateTime(p.created_at)} />
            <Field label="Recorded by" value={p.recorded_by_name || "Not recorded"} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
