import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, CalendarCheck, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const tabs = [
  { to: '/worker/dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
  { to: '/worker/attendance', label: 'Attendance',  icon: CalendarCheck },
  { to: '/worker/profile',    label: 'Profile',     icon: User },
];

export default function WorkerLayout() {
  const { profile } = useAuth();
  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto relative">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border px-5 py-4 flex items-center justify-between z-40">
        <div>
          <p className="text-sm text-dark-muted">Worker</p>
          <p className="font-semibold text-white text-lg leading-tight">{profile?.name ?? 'Worker'}</p>
        </div>
        <span className="text-gold text-sm font-medium border border-gold/40 rounded-full px-3 py-1.5 capitalize">
          {profile?.role ?? 'stitching'}
        </span>
      </header>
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
                `flex flex-col items-center justify-center flex-1 py-3 gap-1 transition-colors ${isActive ? 'text-gold' : 'text-dark-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <t.icon className="w-6 h-6" strokeWidth={isActive ? 2.4 : 2} />
                  <span className="text-xs font-medium">{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
