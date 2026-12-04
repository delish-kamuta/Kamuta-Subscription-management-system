import { NavLink } from 'react-router';
import { SidebarMenuItem , SidebarMenuButton, useSidebar } from '~/components/ui/sidebar'
import { sidebarItems } from '~/constants'
import {cn} from '~/lib/utils';
import { useAppSelector } from '~/store/hooks';
import { UserRole, CustomerType } from '~/types/auth';

const NavItems = () => {
  const { setOpenMobile, isMobile } = useSidebar()
  // Filter sidebar items based on user role
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  // Default to STUDENT for guests
  const userRole = user?.role || UserRole.STUDENT;
  
  // Map UserRole enum to the sidebar role strings it may see. A super admin
  // sees every admin item plus the super-admin-only ones (Activity Log).
  const roleMap: Record<UserRole, string[]> = {
    [UserRole.SUPER_ADMIN]: ["super_admin", "admin"],
    [UserRole.CASHIER]: ["cashier"],
    [UserRole.WAITSTAFF]: ["scanner"],
    [UserRole.ADMIN]: ["admin"],
    [UserRole.STUDENT]: ["student"],
    [UserRole.WORKER]: ["worker"],
  };
  
  const mappedRoles = roleMap[userRole] ?? [];
  
  const filteredItems = sidebarItems
    .filter((item) => item.roles?.some((r) => mappedRoles.includes(r)))
    .filter((item) => {
      // Hide "My QR Code" for guests and regular clients
      if (item.label === "My QR Code") {
        if (!isAuthenticated) return false;
        // return user?.customerType === CustomerType.STUDENT || user?.customerType === CustomerType.CAMPUS_WORKER;
        return true;
      }
      return true;
    });

  return (
    <>
    {filteredItems.map((item) => (
      <SidebarMenuItem key={item.label} className="rounded-2xl w-full group-data-[collapsible=icon]:py-[18px] flex items-center justify-center ">
        {/* Provide tooltip so label is visible on hover when collapsed */}
        <SidebarMenuButton
          asChild
          className="w-full flex justify-center h-full inset-0 hover:bg-transparent hover:text-inherit "
          tooltip={item.label}
        >
          <NavLink
            to={item.href}
            key={item.id}
            className="w-full"
            onClick={() => isMobile && setOpenMobile(false)}
          >
            {({ isActive }: { isActive: boolean }) => (
              <div
                className={cn(
                  "nav-item flex items-center w-full gap-2 inset-0 transition-all justify-start",
                    "group-data-[collapsible=icon]:justify-center  group-data-[collapsible=icon]:w-16 group-data-[collapsible=icon]:p-2 group-data-[collapsible=icon]:rounded-md",
                  {
                    "bg-primary-100 text-white!": isActive,
                  }
                )}
              >
                <item.icon className='size-6 ' />
                {/* hide text when sidebar is collapsed (icons-only) */}
                <span className="ml-2 group-data-[collapsible=icon]:hidden text-[13px] lg:text-[18px] truncate">{item.label}</span>
              </div>
            )}
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ))}
    </>
  )
}

export default NavItems
