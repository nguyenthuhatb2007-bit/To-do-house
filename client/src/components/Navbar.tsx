import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckSquare, Coins, Home, LogOut, Settings, Shield, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) return null;

  const navItems = [
    { to: '/', label: 'Công việc', icon: CheckSquare },
    { to: '/house', label: 'Ngôi nhà', icon: Home },
    { to: '/settings', label: 'Cài đặt', icon: Settings },
    ...(user.role === 'admin' ? [{ to: '/admin', label: 'Quản trị', icon: Shield }] : []),
  ];

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-teal-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Home className="h-4 w-4" />
            </span>
            <span>To-Do House</span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Điều hướng chính">
            {navItems.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${active
                    ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-200'
                    : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
                    }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <div
            className="flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 ring-1 ring-teal-200"
            title="Tổng điểm tích lũy dùng để mở khóa cấp độ nhà"
          >
            <Sparkles className="h-4 w-4 text-teal-600" />
            <span>{user.totalPoints.toLocaleString('vi-VN')} điểm</span>
          </div>

          <div
            className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 ring-1 ring-amber-200"
            title="Số coin hiện có dùng để mua nhà và vật phẩm trang trí"
          >
            <Coins className="h-4 w-4 text-amber-600" />
            <span>{user.coins.toLocaleString('vi-VN')}</span>
          </div>

          <div className="hidden border-l border-stone-200 pl-3 text-right md:block">
            <div className="flex items-center justify-end gap-1.5 text-sm font-semibold leading-tight text-slate-800">
              <span>{user.displayName}</span>
              {user.role === 'admin' && (
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                  Admin
                </span>
              )}
            </div>
            <div className="text-xs text-teal-700">{user.rank}</div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            className="flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Thoát</span>
          </button>
        </div>
      </div>
    </header>
  );
}
