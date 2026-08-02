import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, Package, Users, BarChart3, User, CalendarCheck } from 'lucide-react';

const tabs = [
  { to: '/app/dashboard',   label: 'Dashboard',   icon: LayoutDashboard },
  { to: '/app/orders',      label: 'Customers',    icon: Package },
  { to: '/app/workers',     label: 'Workers',      icon: Users },
  { to: '/app/attendance',  label: 'Attendance',   icon: CalendarCheck },
  { to: '/app/reports',     label: 'Reports',      icon: BarChart3 },
  { to: '/app/profile',     label: 'Profile',      icon: User },
];

export default function OwnerLayout() {
  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto relative">
      <div className="pb-24">
        <Outlet />
      </div>
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-dark-card border-t border-dark-border z-40">
        <div className="flex">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center flex-1 py-2.5 gap-0.5 transition-colors ${isActive ? 'text-gold' : 'text-dark-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <t.icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 2} />
                  <span className="text-[10px] font-medium">{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
