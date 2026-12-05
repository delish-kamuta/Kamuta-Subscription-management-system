import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "~/components/ui/sheet";
import { Separator } from "~/components/ui/separator";
import {
  actionLabel,
  dataLabel,
  entryData,
  entryDescription,
  entrySubjectName,
  entryTarget,
  formatKigali,
  hasBuffetGap,
  isRisky,
  roleBadgeClass,
  roleLabel,
  showValue,
  sourceLabel,
  type ActivityEntry,
} from "~/services/staffActivity";

const SCAN_ACTIONS = new Set(["MEAL_SCANNED", "MEAL_SCAN_REJECTED", "WALLET_MEAL_DEDUCTED"]);
/** Data fields shown in the highlighted scan / shift blocks, so they aren't repeated under Details */
const HIGHLIGHTED_KEYS = new Set([
  "client_name", "meal_type", "source", "remaining_meals", "remaining_balance", "reason",
  "scans_count", "gap_plates", "gap_rwf",
]);

const rwf = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : `${Number(v).toLocaleString()} RWF`);

type Props = {
  entry: ActivityEntry | null;
  onOpenChange: (open: boolean) => void;
  /** Called with the record's entity + id to list its full history */
  onShowHistory?: (entity: string, entityId: string) => void;
};

export function ActivityDetailSheet({ entry: e, onOpenChange, onShowHistory }: Props) {
  const [showRaw, setShowRaw] = useState(false);
  const p = e?.payload ?? null;
  const changes = p?.changes && typeof p.changes === "object" ? Object.entries(p.changes) : [];
  const data = entryData(e);
  const subject = entrySubjectName(e);
  const target = entryTarget(e);
  const actorRole = e?.actor?.role ?? p?.actor_role ?? null;
  const isScan = Boolean(e && SCAN_ACTIONS.has(e.action));
  const isShiftClosed = e?.action === "BUFFET_SHIFT_CLOSED";
  const gap = hasBuffetGap(e);
  const usesHighlights = isScan || isShiftClosed;
  const otherData = data
    ? Object.entries(data).filter(([k]) => !(usesHighlights && HIGHLIGHTED_KEYS.has(k)))
    : [];

  return (
    <Sheet open={Boolean(e)} onOpenChange={(open) => { if (!open) setShowRaw(false); onOpenChange(open); }}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto bg-white p-6">
        <SheetHeader>
          <SheetTitle>Activity details</SheetTitle>
          <SheetDescription>{e ? actionLabel(e.action) : ""}</SheetDescription>
        </SheetHeader>

        {e && (
          <div className="mt-6 space-y-4 text-sm">
            {isRisky(e) && (
              <div className="flex items-start gap-2 bg-orange-50 text-orange-800 rounded-md p-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  {p?.status === 403
                    ? "This request was blocked: the user tried something their role does not allow."
                    : e.action === "MEAL_SCAN_REJECTED"
                      ? "The scanner refused this meal."
                      : gap
                        ? "The plates served don't match the scans for this shift."
                        : "This kind of action deserves a closer look."}
                </span>
              </div>
            )}

            <p className="text-base font-medium text-gray-900">{entryDescription(e)}</p>

            {e.action === "MEAL_SCAN_REJECTED" && data?.reason != null && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3">
                <p className="text-xs text-red-600">Reason the scanner saw</p>
                <p className="text-base font-semibold text-red-800">{showValue(data.reason)}</p>
              </div>
            )}

            {isScan && data && (
              <div className="grid grid-cols-2 gap-3 bg-gray-50 border border-gray-200 rounded-md p-3">
                <Fact label="Client" value={showValue(data.client_name)} />
                <Fact label="Meal type" value={showValue(data.meal_type)} />
                <Fact label="Paid from" value={sourceLabel(data.source) ?? "—"} />
                {data.remaining_meals != null && <Fact label="Meals left" value={showValue(data.remaining_meals)} />}
                {data.remaining_balance != null && <Fact label="Balance left" value={rwf(data.remaining_balance)} />}
              </div>
            )}

            {isShiftClosed && data && (
              <div className={`grid grid-cols-3 gap-3 rounded-md p-3 border ${gap ? "bg-orange-50 border-orange-200" : "bg-gray-50 border-gray-200"}`}>
                <Fact label="Scans" value={showValue(data.scans_count)} />
                <Fact label="Plate gap" value={showValue(data.gap_plates)} warn={gap} />
                <Fact label="Gap" value={rwf(data.gap_rwf)} warn={gap} />
              </div>
            )}

            <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
              <dt className="text-gray-500">Staff</dt>
              <dd className="col-span-2">
                {e.actor?.full_name || p?.actor_name || "Unknown"}{" "}
                <span className={`ml-1 px-2 py-0.5 rounded-full text-xs ${roleBadgeClass(actorRole)}`}>{roleLabel(actorRole)}</span>
                {!e.actor && p?.actor_name && <span className="block text-xs text-gray-400">User no longer exists</span>}
              </dd>
              {subject && !isScan && (<><dt className="text-gray-500">For</dt><dd className="col-span-2 font-medium">{subject}</dd></>)}
              <dt className="text-gray-500">Time (Kigali)</dt>
              <dd className="col-span-2">{formatKigali(e.created_at, true)}</dd>
              <dt className="text-gray-500">Branch</dt>
              <dd className="col-span-2">{e.branch?.name || "—"}</dd>
              {p?.ip && (<><dt className="text-gray-500">IP address</dt><dd className="col-span-2 font-mono text-xs">{p.ip}</dd></>)}
              {(p?.method || p?.path) && (
                <><dt className="text-gray-500">Request</dt><dd className="col-span-2 font-mono text-xs break-all">{p?.method} {p?.path}</dd></>
              )}
              {typeof p?.status === "number" && (
                <><dt className="text-gray-500">Result</dt>
                  <dd className={`col-span-2 ${p.status >= 400 ? "text-red-600 font-medium" : "text-green-700"}`}>
                    HTTP {p.status}{p.status >= 200 && p.status < 300 ? " (succeeded)" : p.status === 403 ? " (not allowed)" : " (failed)"}
                  </dd></>
              )}
              {p?.user_agent && (<><dt className="text-gray-500">Device</dt><dd className="col-span-2 text-xs text-gray-600 break-words">{p.user_agent}</dd></>)}
            </dl>

            {changes.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="font-medium mb-2">Changes</p>
                  <table className="w-full text-sm border border-gray-200 rounded-md overflow-hidden">
                    <thead className="bg-gray-50 text-gray-500 text-xs">
                      <tr><th className="text-left p-2">Field</th><th className="text-left p-2">Before</th><th className="text-left p-2">After</th></tr>
                    </thead>
                    <tbody>
                      {changes.map(([field, change]) => (
                        <tr key={field} className="border-t border-gray-100">
                          <td className="p-2 text-gray-600">{field.replace(/_/g, " ")}</td>
                          <td className="p-2 text-gray-500 break-all">{showValue((change as any)?.from)}</td>
                          <td className="p-2 font-semibold break-all">{showValue((change as any)?.to)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {target && onShowHistory && (
              <button
                type="button"
                className="text-blue-700 underline text-sm"
                onClick={() => onShowHistory(target.entity, target.id)}
              >
                View the full history of this {target.entity.replace(/_/g, " ")}
              </button>
            )}

            {data && (
              <>
                <Separator />
                {otherData.length > 0 && (
                  <div>
                    <p className="font-medium mb-2">Details</p>
                    <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
                      {otherData.map(([key, value]) => (
                        <div key={key} className="contents">
                          <dt className="text-gray-500">{dataLabel(key)}</dt>
                          <dd className="col-span-2 break-all">{key === "source" ? sourceLabel(value) ?? "—" : showValue(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                <button type="button" className="text-sm text-gray-600 underline" onClick={() => setShowRaw((v) => !v)}>
                  {showRaw ? "Hide raw data" : "Show raw data"}
                </button>
                {showRaw && (
                  <pre className="bg-gray-50 border border-gray-200 rounded-md p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(data, null, 2)}
                  </pre>
                )}
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`font-medium break-words ${warn ? "text-orange-700" : "text-gray-900"}`}>{value}</p>
    </div>
  );
}
