import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { PageLoader } from './components/ui';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
import PatientDetail from './pages/PatientDetail';
import Appointments from './pages/Appointments';
import Opd from './pages/Opd';
import Beds from './pages/Beds';
import Pharmacy from './pages/Pharmacy';
import Laboratory from './pages/Laboratory';
import Staff from './pages/Staff';
import Billing from './pages/Billing';
import Inventory from './pages/Inventory';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';

function Protected({ children }) {
  const { token, loading, user } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[var(--canvas)]">
        <div className="flex flex-col items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#0f1a2e] text-blue-300 shadow-soft">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-blue-300/30 border-t-blue-300" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Preparing workspace</p>
        </div>
      </div>
    );
  }
  if (!token || !user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function Guard({ module, children }) {
  const { can } = useAuth();
  if (!can(module, 'view')) {
    return (
      <div className="panel mx-auto mt-10 max-w-lg p-10 text-center">
        <p className="eyebrow">Access restricted</p>
        <h2 className="mt-2 text-2xl font-extrabold text-slate-900">You don't have access to this module</h2>
        <p className="mt-2 text-sm text-slate-500">Ask an administrator to adjust your role permissions in Settings &gt; Access control.</p>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Navigate to="/app" replace />} />
      <Route
        path="/app"
        element={(
          <Protected>
            <Layout />
          </Protected>
        )}
      >
        <Route index element={<Guard module="dashboard"><Dashboard /></Guard>} />
        <Route path="dashboard" element={<Navigate to="/app" replace />} />
        <Route path="patients" element={<Guard module="patients"><Patients /></Guard>} />
        <Route path="patients/:id" element={<Guard module="patients"><PatientDetail /></Guard>} />
        <Route path="appointments" element={<Guard module="appointments"><Appointments /></Guard>} />
        <Route path="opd" element={<Guard module="opd_ipd"><Opd /></Guard>} />
        <Route path="beds" element={<Guard module="beds"><Beds /></Guard>} />
        <Route path="pharmacy" element={<Guard module="pharmacy"><Pharmacy /></Guard>} />
        <Route path="laboratory" element={<Guard module="laboratory"><Laboratory /></Guard>} />
        <Route path="staff" element={<Guard module="staff"><Staff /></Guard>} />
        <Route path="billing" element={<Guard module="billing"><Billing /></Guard>} />
        <Route path="inventory" element={<Guard module="inventory"><Inventory /></Guard>} />
        <Route path="reports" element={<Guard module="reports"><Reports /></Guard>} />
        <Route path="settings" element={<Guard module="settings"><Settings /></Guard>} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
