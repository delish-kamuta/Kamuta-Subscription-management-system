import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "~/components/ui/sheet"
import { Input } from "~/components/ui/input"
import { Button } from "~/components/ui/button"
import {useAppSelector } from "~/store/hooks"
import { CASHIER_MANAGEABLE_ROLES, isAdmin, isSuperAdmin } from "~/types/auth"

type BranchOption = { id: string; name: string }

const MEAL_TYPES = ["VIP", "VVIP", "Regular"] as const

type Props = {
  open: boolean
  onOpenChange: (v: boolean) => void
  error: string
  successMessage: string
  isLoading: boolean
  action:string
  formData: {
    full_name: string
    phone: string
    role: string
    branch_id: string
    password: string
    reg_number: string
    student_type?: string
    allowed_meal_types?: string[]
  }
  setFormData: (data: any) => void
  branches: BranchOption[]
  staticBranches: BranchOption[]
  roles?: { id?: string; name: string }[]
  onSubmit: (e: React.FormEvent) => void
  /** id of the user being edited/viewed, to detect editing your own account */
  targetUserId?: string
}

export function AddUserSheet({ open, onOpenChange, error, successMessage, isLoading, formData, setFormData, branches,action, staticBranches, roles, onSubmit, targetUserId }: Props) {
  const branchOptions = branches.length > 0 ? branches : staticBranches
  const user = useAppSelector((state)=>state.auth.user)
  const baseRoles = (roles && roles.length > 0)
    ? roles
    : [
        { name: 'student' },
        { name: 'worker' },
        { name: 'cashier' },
        { name: 'scanner' },
        { name: 'admin' },
      ]

  // Role options follow the backend rules:
  // - only a super admin may assign the super_admin role;
  // - a cashier may only assign student, scanner or worker, and can't move users
  //   to another branch;
  // - nobody can change their own role.
  const viewerIsSuperAdmin = isSuperAdmin(user?.role)
  const viewerIsCashier = String(user?.role || '').toLowerCase() === 'cashier'
  const isViewOnly = action.includes("View")
  const isEditingSelf = Boolean(targetUserId) && String(user?.id) === String(targetUserId)

  let roleOptions = baseRoles.filter((r) => r.name !== 'super_admin')
  if (viewerIsSuperAdmin) roleOptions = [...roleOptions, { name: 'super_admin' }]
  if (viewerIsCashier) {
    roleOptions = roleOptions.filter((r) => (CASHIER_MANAGEABLE_ROLES as readonly string[]).includes(r.name))
  }
  // Always show the user's current role when it can't be changed here
  if (formData.role && !roleOptions.some((r) => r.name === formData.role) && (isEditingSelf || isViewOnly)) {
    roleOptions = [{ name: formData.role }, ...roleOptions]
  }
  const roleLocked = isEditingSelf || isViewOnly
  const branchLocked = viewerIsCashier || isViewOnly
  const roleText = (name: string) => (name === 'super_admin' ? 'super admin' : name)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto bg-white p-6">
        <SheetHeader>
          <SheetTitle>{action}</SheetTitle>
          <SheetDescription>
            Fill in the details to create a new user account
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} className="space-y-4 mt-6">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{error}</div>
          )}
          {successMessage && (
            <div className="bg-green-50 text-green-600 p-3 rounded-md text-sm">{successMessage}</div>
          )}

          <div className="space-y-2">
            <label htmlFor="full_name" className="text-sm font-medium">Full Name *</label>
            <Input id="full_name" type="text" value={formData.full_name} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} required placeholder="John Doe" />
          </div>

          <div className="space-y-2">
            <label htmlFor="phone" className="text-sm font-medium">Phone Number *</label>
            <Input id="phone" type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} required placeholder="+250788123456" />
          </div>

          <div className="space-y-2">
            <label htmlFor="role" className="text-sm font-medium">Role *</label>
            <select id="role" value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })} required disabled={roleLocked} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-70 disabled:cursor-not-allowed">
              {roleOptions.map((r) => (
                <option key={r.id ?? r.name} value={r.name}>{roleText(r.name)}</option>
              ))}
            </select>
            {isEditingSelf && !isViewOnly && (
              <p className="text-xs text-gray-500">You cannot change your own role.</p>
            )}
          </div>

          {(formData.role.toLowerCase() === 'scanner' || formData.role.toLowerCase() === 'cashier') && (
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Allowed Meal Types
                <span className="ml-1 text-xs font-normal text-gray-500">(leave unchecked to allow all)</span>
              </label>
              <div className="flex gap-4 flex-wrap">
                {MEAL_TYPES.map((type) => {
                  const checked = (formData.allowed_meal_types ?? []).includes(type)
                  return (
                    <label key={type} className="flex items-center gap-1.5 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const current = formData.allowed_meal_types ?? []
                          const next = e.target.checked
                            ? [...current, type]
                            : current.filter((t) => t !== type)
                          setFormData({ ...formData, allowed_meal_types: next })
                        }}
                        className="rounded border-gray-300"
                      />
                      {type}
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          {formData.role.toLowerCase() === 'student' && (
            <>
            <div className="space-y-2">
              <label htmlFor="reg_number" className="text-sm font-medium">Registration Number *</label>
              <Input id="reg_number" type="text" value={formData.reg_number} onChange={(e) => setFormData({ ...formData, reg_number: e.target.value })} required={formData.role.toLowerCase() === 'student'} placeholder="STU2024001" />
            </div>

            {isAdmin(user?.role) && (
                <div className="space-y-2">
                  <label htmlFor="student_type" className="text-sm font-medium">Student Type</label>
                  <select
                    id="student_type"
                    value={formData.student_type || 'regular'}
                    onChange={(e) => setFormData({ ...formData, student_type: e.target.value })}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="regular">Regular</option>
                    <option value="leader">Leader</option>
                  </select>
                </div>
              )}
            </>
          )}

          <div className="space-y-2">
            <label htmlFor="branch_id" className="text-sm font-medium">Branch *</label>
            <select
              id="branch_id"
              value={formData.branch_id}
              onChange={(e) => setFormData({ ...formData, branch_id: e.target.value })}
              required={true}
              disabled={branchLocked}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-70 disabled:cursor-not-allowed"
            >
              <option value="">Select a branch</option>
              {branchOptions.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
            {viewerIsCashier && !isViewOnly && (
              <p className="text-xs text-gray-500">Cashiers can't move users to another branch.</p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              Password {action.includes("Edit") ? "(Leave blank to keep unchanged)" : "*"}
            </label>
            <Input 
              id="password" 
              type="password" 
              value={formData.password} 
              onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
              required={!action.includes("Edit") && !action.includes("View")} 
              placeholder="••••••••" 
              minLength={6} 
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="flex-1" disabled={isLoading}>Cancel</Button>
            {!action.includes("View") && (
              <Button type="submit" className="flex-1 bg-primary-100 hover:bg-primary-100/90" disabled={isLoading}>
                {isLoading ? "Saving..." : action.includes("Edit") ? "Update User" : "Add User"}
              </Button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
