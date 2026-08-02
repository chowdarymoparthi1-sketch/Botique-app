import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { FullScreen } from '@/components/ui';
import AuthScreen from '@/pages/AuthScreen';
import OwnerLayout from '@/components/OwnerLayout';
import WorkerLayout from '@/components/WorkerLayout';
import OwnerDashboard from '@/pages/OwnerDashboard';
import OrdersPage from '@/pages/OrdersPage';
import OrderDetail from '@/pages/OrderDetail';
import CreateOrder from '@/pages/CreateOrder';
import EditOrder from '@/pages/EditOrder';
import AssignWork from '@/pages/AssignWork';
import WorkersPage from '@/pages/WorkersPage';
import WorkerProfile from '@/pages/WorkerProfile';
import WorkerAttendance from '@/pages/WorkerAttendance';
import ReportsPage from '@/pages/ReportsPage';
import OwnerAttendance from '@/pages/OwnerAttendance';
import OwnerProfile from '@/pages/OwnerProfile';
import CustomerProfile from '@/pages/CustomerProfile';
import WorkerDashboard from '@/pages/WorkerDashboard';
import WorkerOrders from '@/pages/WorkerOrders';
import WorkerAttendanceView from '@/pages/WorkerAttendanceView';
import WorkerProfilePage from '@/pages/WorkerProfilePage';
import WorkerOrderDetail from '@/pages/WorkerOrderDetail';
import OrderListPage from '@/pages/OrderListPage';
import WorkerOrderListPage from '@/pages/WorkerOrderListPage';

function AppRoutes() {
  const { profile, session, loading } = useAuth();

  if (loading) return <FullScreen label="Loading your boutique…" />;

  // Not logged in — only show auth screen, redirect everything else to /auth
  if (!session || !profile) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthScreen />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  // Worker routes
  if (profile.role === 'worker') {
    return (
      <Routes>
        <Route path="/worker" element={<WorkerLayout />}>
          <Route path="dashboard" element={<WorkerDashboard />} />
          <Route path="orders" element={<WorkerOrders />} />
          <Route path="attendance" element={<WorkerAttendanceView />} />
          <Route path="profile" element={<WorkerProfilePage />} />
        </Route>
        <Route path="/worker/order/:id" element={<WorkerLayout />}>
          <Route index element={<WorkerOrderDetail />} />
        </Route>
        <Route path="/worker/list/:filter" element={<WorkerLayout />}>
          <Route index element={<WorkerOrderListPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/worker/dashboard" replace />} />
      </Routes>
    );
  }

  // Owner routes
  return (
    <Routes>
      <Route path="/auth" element={<Navigate to="/app/dashboard" replace />} />
      <Route path="/app" element={<OwnerLayout />}>
        <Route path="dashboard" element={<OwnerDashboard />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="workers" element={<WorkersPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="attendance" element={<OwnerAttendance />} />
        <Route path="profile" element={<OwnerProfile />} />
      </Route>
      <Route path="/app/order/new" element={<CreateOrder />} />
      <Route path="/app/order/:id" element={<OrderDetail />} />
      <Route path="/app/order/:id/edit" element={<EditOrder />} />
      <Route path="/app/order/:id/assign" element={<AssignWork />} />
      <Route path="/app/customer/:id" element={<CustomerProfile />} />
      <Route path="/app/list/:filter" element={<OrderListPage />} />
      <Route path="/app/worker/:id" element={<WorkerProfile />} />
      <Route path="/app/worker/:id/attendance" element={<WorkerAttendance />} />
      <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
