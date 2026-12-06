import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import FlowPage from './pages/FlowPage';
import BrowsePage from './pages/BrowsePage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import ToastHost from './components/ui/Toast';
import { useThemeStore } from './store/themeStore';
import { getToken } from './lib/api';
import { useAuthStore } from './store/authStore';

function RequireAuth({ children, adminOnly }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  if (adminOnly && useAuthStore.getState().user?.role !== 'ADMIN')
    return <Navigate to="/import" replace />;
  return children;
}

export default function App() {
  const initTheme = useThemeStore((s) => s.init);
  useEffect(() => { initTheme(); }, [initTheme]);

  return (
    <BrowserRouter>
      <ToastHost />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<Navigate to="/import" replace />} />
        <Route path="/import" element={<RequireAuth><FlowPage flow="IMPORT" /></RequireAuth>} />
        <Route path="/export" element={<RequireAuth><FlowPage flow="EXPORT" /></RequireAuth>} />
        <Route path="/browse/:flow" element={<RequireAuth><BrowsePage /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth adminOnly><AdminPage /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/import" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
