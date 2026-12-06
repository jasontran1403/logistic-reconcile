import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn, UserPlus, Loader2, PackageOpen } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';
import Button from '../components/ui/Button';

export default function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const [mode, setMode] = useState('login'); // login | register
  const [f, setF] = useState({ username: '', password: '', email: '', fullName: '' });
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.username.trim() || !f.password) { toast.error('Nhập tên đăng nhập & mật khẩu'); return; }
    setBusy(true);
    try {
      if (mode === 'login') await login(f.username.trim(), f.password);
      else await register({ username: f.username.trim(), password: f.password, email: f.email.trim(), fullName: f.fullName.trim() });
      navigate('/import');
    } catch (err) { toast.error(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-bg p-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl">
        <div className="flex items-center gap-2 mb-1">
          <div className="grid place-items-center w-10 h-10 rounded-xl bg-primary text-on-primary">
            <PackageOpen size={20} />
          </div>
          <div>
            <h1 className="font-semibold text-text">Đối chiếu dữ liệu</h1>
            <p className="text-xs text-text-2">{mode === 'login' ? 'Đăng nhập để tiếp tục' : 'Tạo tài khoản mới'}</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <input value={f.username} onChange={set('username')} placeholder="Tên đăng nhập" autoFocus
            className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
          <input value={f.password} onChange={set('password')} type="password" placeholder="Mật khẩu"
            className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
          {mode === 'register' && (
            <>
              <input value={f.fullName} onChange={set('fullName')} placeholder="Họ tên"
                className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
              <input value={f.email} onChange={set('email')} type="email" placeholder="Email (tùy chọn)"
                className="w-full px-3 py-2 rounded-xl bg-surface-2/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/40" />
            </>
          )}
          <Button type="submit" variant="primary" size="md" className="w-full" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" />
              : mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
            {mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}
          </Button>
        </form>

        <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="mt-4 w-full text-center text-sm text-text-2 hover:text-primary transition-colors">
          {mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </motion.div>
    </div>
  );
}
