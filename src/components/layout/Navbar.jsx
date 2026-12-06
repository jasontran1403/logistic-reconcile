import { motion } from 'framer-motion';
import { Moon, Sun, PackageOpen, PackageCheck, LogOut, ShieldCheck, User, FolderTree } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useThemeStore } from '../../store/themeStore';
import { useAuthStore } from '../../store/authStore';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggle } = useThemeStore();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const path = location.pathname;

  // Luong hien tai (de nut "Tệp" mo dung luong)
  const flow = path.startsWith('/export') || path.startsWith('/browse/export') ? 'export' : 'import';

  // Trang dang mo
  const activeKey = path.startsWith('/browse') ? 'TEP'
    : path.startsWith('/admin') ? 'QUANTRI'
    : path.startsWith('/export') ? 'EXPORT'
    : 'IMPORT';

  const items = [
    { key: 'IMPORT', label: 'Nhập khẩu', icon: PackageOpen, path: '/import' },
    { key: 'EXPORT', label: 'Xuất khẩu', icon: PackageCheck, path: '/export' },
    { key: 'TEP', label: 'Tệp', icon: FolderTree, path: `/browse/${flow}` },
  ];
  if (user?.role === 'ADMIN')
    items.push({ key: 'QUANTRI', label: 'Quản trị', icon: ShieldCheck, path: '/admin' });

  const doLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-40">
      <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-surface/90 backdrop-blur
        border border-border shadow-lg">
        {items.map((it) => {
          const active = activeKey === it.key;
          const Icon = it.icon;
          return (
            <button key={it.key} onClick={() => navigate(it.path)}
              className="relative px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors">
              {active && (
                <motion.div layoutId="nav-active" className="absolute inset-0 rounded-xl bg-primary"
                  transition={{ type: 'spring', stiffness: 350, damping: 30 }} />
              )}
              <span className={`relative z-10 ${active ? 'text-on-primary' : 'text-text-2'}`}><Icon size={16} /></span>
              <span className={`relative z-10 ${active ? 'text-on-primary' : 'text-text-2'}`}>{it.label}</span>
            </button>
          );
        })}

        <div className="w-px h-6 bg-border mx-1" />

        <button onClick={toggle}
          className="p-2 rounded-xl text-text-2 hover:bg-surface-2 transition-colors"
          aria-label="Đổi giao diện sáng/tối">
          <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} className="block">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </motion.span>
        </button>

        {user && (
          <>
            <span className="hidden sm:flex items-center gap-1.5 px-2 text-sm text-text-2 max-w-[140px] truncate">
              <User size={14} /> {user.fullName || user.username}
            </span>
            <button onClick={doLogout} title="Đăng xuất"
              className="p-2 rounded-xl text-text-2 hover:bg-red-500/10 hover:text-red-500 transition-colors">
              <LogOut size={18} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
