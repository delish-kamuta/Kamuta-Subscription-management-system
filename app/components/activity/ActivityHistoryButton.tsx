import { useEffect, useState } from "react";
import { History, AlertTriangle } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "~/components/ui/sheet";
import { useAppSelector } from "~/store/hooks";
import { isSuperAdmin } from "~/types/auth";
import {
  actionLabel,
  formatKigali,
  isRisky,
  listActivity,
  roleBadgeClass,
  roleLabel,
  showValue,
  type ActivityEntry,
} from "~/services/staffActivity";

type Props = {
  /** Activity-log entity: "subscription", "user", "order", … */
  entity: string;
  entityId: string;
  /** Shown in the panel header, e.g. the student's name */
  title?: string;
  className?: string;
};

/**
 * "History" button for detail screens: everything staff did to one record.
 * Renders nothing unless the logged-in user is the super admin.
 */
export function ActivityHistoryButton({ entity, entityId, title, className }: Props) {
  const role = useAppSelector((s) => s.auth.user?.role);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    listActivity({ entity, entity_id: entityId, role: "admin,cashier,super_admin", limit: 50 })
      .then((res) => { if (active) setItems(res.items); })
      .catch((e: any) => { if (active) setError(e?.message || "Failed to load history"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, entity, entityId]);

  if (!isSuperAdmin(role)) return null;

  return (
    <>
      <button
        type="button"
        onClick={(ev) => { ev.stopPropagation(); setOpen(true); }}
        className={className ?? "px-2 py-1 text-xs rounded-md border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"}
        title="Everything staff did to this record"
      >
        <History className="w-3.5 h-3.5" /> History
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto bg-white p-6">
          <SheetHeader>
            <SheetTitle>History{title ? `: ${title}` : ""}</SheetTitle>
            <SheetDescription>Everything staff did to this {entity.replace(/_/g, " ")}, newest first (last 50)</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-3 text-sm">
            {loading && <p className="text-gray-500">Loading…</p>}
            {error && <p className="text-red-600 bg-red-50 rounded-md p-3">{error}</p>}
            {!loading && !error && items.length === 0 && <p className="text-gray-500">No recorded activity for this record.</p>}

            {items.map((e) => {
              const p = e.payload;
              const actorRole = e.actor?.role ?? p?.actor_role ?? null;
              const changes = p?.changes ? Object.entries(p.changes) : [];
              const risky = isRisky(e);
              return (
                <div key={e.id} className={`rounded-md border p-3 ${risky ? "border-orange-200 bg-orange-50/60" : "border-gray-200"}`}>
                  <div className="flex items-start gap-2">
                    {risky && <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />}
                    <p className="font-medium">{p?.description || actionLabel(e.action)}</p>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {formatKigali(e.created_at)} · {e.actor?.full_name || p?.actor_name || "Unknown"}{" "}
                    <span className={`px-1.5 py-0.5 rounded-full ${roleBadgeClass(actorRole)}`}>{roleLabel(actorRole)}</span>
                    {typeof p?.status === "number" && (
                      <span className={p.status >= 400 ? "text-red-600" : ""}> · HTTP {p.status}</span>
                    )}
                  </p>
                  {changes.length > 0 && (
                    <ul className="mt-2 text-xs space-y-0.5">
                      {changes.map(([field, c]) => (
                        <li key={field}>
                          <span className="text-gray-500">{field.replace(/_/g, " ")}:</span>{" "}
                          {showValue((c as any)?.from)} → <strong>{showValue((c as any)?.to)}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
