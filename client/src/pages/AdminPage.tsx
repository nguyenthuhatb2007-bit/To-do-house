import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Coins,
  Eye,
  Home,
  Package,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  ApiError,
  api,
  type ActivityCategory,
  type AdminActivityItem,
  type AdminOverviewResponse,
  type AdminUserDetailResponse,
} from '../api/client';

const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; badgeClass: string }
> = {
  auth: { label: 'Tài khoản', badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  task: { label: 'Công việc', badgeClass: 'bg-teal-50 text-teal-700 ring-teal-200' },
  shop: { label: 'Cửa hàng', badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200' },
  house: { label: 'Ngôi nhà', badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
};

function formatDateTimeVn(iso: string | null): string {
  if (!iso) return 'Chưa có';
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPage() {
  const [activeTab, setActiveTab] = useState<'users' | 'activities'>('users');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User table filter & detail modal
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'tasks' | 'house' | 'activities'>('tasks');

  // Activity feed state
  const [activities, setActivities] = useState<AdminActivityItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filterUserId, setFilterUserId] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<ActivityCategory | ''>('');
  const [filterQuery, setFilterQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const data = await api.admin.overview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu quản trị.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadActivities = useCallback(
    async (opts?: { append?: boolean; cursor?: number | null }) => {
      const append = Boolean(opts?.append);
      if (append) setLoadingMore(true);
      else setLoadingActivities(true);

      try {
        const res = await api.admin.activities({
          userId: filterUserId ? Number(filterUserId) : undefined,
          category: filterCategory || undefined,
          q: appliedQuery || undefined,
          limit: 50,
          cursor: append && opts?.cursor ? opts.cursor : undefined,
        });
        setActivities((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(res.hasMore);
        setNextCursor(res.nextCursor);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Không thể tải dòng thời gian hoạt động.');
      } finally {
        setLoadingActivities(false);
        setLoadingMore(false);
      }
    },
    [filterUserId, filterCategory, appliedQuery],
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleOpenUserDetail = async (id: number) => {
    setSelectedUserId(id);
    setDetailTab('tasks');
    setUserDetail(null);
    setLoadingDetail(true);
    try {
      const data = await api.admin.userDetail(id);
      setUserDetail(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải chi tiết người dùng.');
      setSelectedUserId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRefreshAll = async () => {
    await Promise.all([loadOverview(), loadActivities()]);
    if (selectedUserId) {
      handleOpenUserDetail(selectedUserId);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return overview.users;
    return overview.users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.activeHouse?.name.toLowerCase().includes(q) ?? false),
    );
  }, [overview, userSearch]);

  const stats = overview?.stats;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Shield className="h-5 w-5" />
            </span>
            <h1 className="text-xl font-bold text-slate-900">Bảng điều khiển Quản trị</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Quan sát tổng quan người dùng, tiến độ công việc, sở hữu nhà và dòng thời gian hoạt động (chế độ chỉ xem).
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={loadingOverview || loadingActivities}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-stone-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loadingOverview || loadingActivities ? 'animate-spin' : ''}`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Người dùng</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.totalUsers.toLocaleString('vi-VN') : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {stats ? `+ ${stats.totalAdmins} admin` : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Công việc đã xong</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.completedTasks.toLocaleString('vi-VN') : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {stats ? `${stats.activeTasks} việc đang làm` : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>User đã có nhà</span>
            <Home className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.usersWithHouse.toLocaleString('vi-VN') : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {stats && stats.totalUsers > 0
              ? `${Math.round((stats.usersWithHouse / stats.totalUsers) * 100)}% người dùng`
              : '0% người dùng'}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Coin user lưu hành</span>
            <Coins className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.totalCoinsInCirculation.toLocaleString('vi-VN') : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">Không tính coin Admin</div>
        </div>

        <div className="col-span-2 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hoạt động 24h</span>
            <Activity className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {stats ? stats.activitiesLast24h.toLocaleString('vi-VN') : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">Sự kiện được ghi nhận</div>
        </div>
      </div>

      {/* Main Tabs */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === 'users'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Danh sách người dùng ({overview?.users.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activities')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === 'activities'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
              }`}
            >
              <Activity className="h-4 w-4" />
              <span>Dòng thời gian hoạt động</span>
            </button>
          </div>
        </div>

        {/* TAB 1: USERS TABLE */}
        {activeTab === 'users' && (
          <div className="p-4">
            <div className="relative mb-4 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Tìm theo tên, email hoặc mẫu nhà..."
                className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
              />
            </div>

            {loadingOverview && !overview ? (
              <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Không tìm thấy người dùng phù hợp.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="pb-3 pr-3">Người dùng</th>
                      <th className="pb-3 pr-3">Điểm / Coin</th>
                      <th className="pb-3 pr-3">Ngôi nhà</th>
                      <th className="pb-3 pr-3">Công việc</th>
                      <th className="pb-3 pr-3">Hoạt động gần nhất</th>
                      <th className="pb-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="transition hover:bg-stone-50/80">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <span>{u.displayName}</span>
                            {u.role === 'admin' && (
                              <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                                Admin
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-teal-800">
                            {u.totalPoints.toLocaleString('vi-VN')} điểm{' '}
                            <span className="text-xs font-normal text-slate-400">({u.rank})</span>
                          </div>
                          <div className="text-xs font-medium text-amber-700">
                            {u.coins.toLocaleString('vi-VN')} coin
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800">
                            {u.activeHouse ? u.activeHouse.name : 'Đất trống'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.ownedHouseCount} nhà • {u.inventoryItemTypes} loại đồ ({u.placedItemCount} đang đặt)
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                            {u.completedTaskCount} xong
                          </span>{' '}
                          <span className="inline-flex items-center rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {u.activeTaskCount} đang làm
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-500">
                          {formatDateTimeVn(u.lastActivityAt)}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenUserDetail(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Xem</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ACTIVITY TIMELINE */}
        {activeTab === 'activities' && (
          <div className="space-y-4 p-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Lọc theo người dùng"
                value={filterUserId}
                onChange={(e) => setFilterUserId(e.target.value)}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="">Tất cả người dùng</option>
                {overview?.users.map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['', 'auth', 'task', 'shop', 'house'] as const).map((cat) => {
                  const active = filterCategory === cat;
                  const label = cat === '' ? 'Tất cả' : CATEGORY_META[cat].label;
                  return (
                    <button
                      key={cat || 'all'}
                      type="button"
                      onClick={() => setFilterCategory(cat)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-teal-600 text-white'
                          : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedQuery(filterQuery.trim());
                }}
                className="relative flex flex-1 min-w-[200px] items-center gap-1.5"
              >
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Tìm nội dung hoạt động, email..."
                  className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  Tìm
                </button>
              </form>
            </div>

            {/* Feed list */}
            {loadingActivities ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Đang tải dòng thời gian hoạt động...
              </div>
            ) : activities.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-200 py-12 text-center text-sm text-slate-500">
                Chưa có hoạt động nào khớp với bộ lọc hiện tại.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                {activities.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 hover:bg-stone-50/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenUserDetail(item.user.id)}
                            className="text-sm font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                          >
                            {item.user.displayName}
                          </button>
                          <span className="text-xs text-slate-400">{item.user.email}</span>
                          {item.user.role === 'admin' && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                              Admin
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-slate-700">{item.summary}</p>
                      </div>
                      <div className="shrink-0 text-xs text-slate-400">
                        {formatDateTimeVn(item.createdAt)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {hasMore && nextCursor && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => loadActivities({ append: true, cursor: nextCursor })}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-teal-700 shadow-sm hover:bg-teal-50 disabled:opacity-60"
                >
                  {loadingMore ? 'Đang tải thêm...' : 'Tải thêm hoạt động'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* USER DETAIL MODAL */}
      {selectedUserId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setSelectedUserId(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {userDetail ? userDetail.user.displayName : 'Đang tải chi tiết...'}
                </h2>
                {userDetail && (
                  <p className="text-xs text-slate-500">
                    {userDetail.user.email} • Tham gia {formatDateTimeVn(userDetail.user.createdAt)}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setSelectedUserId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail || !userDetail ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải dữ liệu người dùng...
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* User summary strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-teal-50 p-3">
                    <div className="text-xs text-teal-700">Điểm & Hạng</div>
                    <div className="mt-1 font-bold text-teal-900">
                      {userDetail.user.totalPoints.toLocaleString('vi-VN')} điểm
                    </div>
                    <div className="text-xs text-teal-700">{userDetail.user.rank}</div>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3">
                    <div className="text-xs text-amber-800">Số dư Coin</div>
                    <div className="mt-1 font-bold text-amber-900">
                      {userDetail.user.coins.toLocaleString('vi-VN')}
                    </div>
                    <div className="text-xs text-amber-700">
                      Email nhắc: {userDetail.user.emailAlertsEnabled ? 'Bật' : 'Tắt'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-100 p-3">
                    <div className="text-xs text-slate-500">Nhà hiện tại</div>
                    <div className="mt-1 font-bold text-slate-800">
                      {userDetail.user.activeHouse?.name ?? 'Đất trống'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Sở hữu {userDetail.ownedHouses.length}/3 mẫu
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-100 p-3">
                    <div className="text-xs text-slate-500">Kho trang trí</div>
                    <div className="mt-1 font-bold text-slate-800">
                      {userDetail.inventory.length} loại
                    </div>
                    <div className="text-xs text-slate-500">
                      Đang đặt {userDetail.placements.length} vị trí
                    </div>
                  </div>
                </div>

                {/* Inner tabs */}
                <div className="flex gap-2 border-b border-stone-200 pb-2">
                  {(
                    [
                      ['tasks', `Công việc (${userDetail.tasks.length})`],
                      ['house', `Nhà & Vật phẩm (${userDetail.inventory.length})`],
                      ['activities', `Hoạt động (${userDetail.activities.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDetailTab(key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        detailTab === key
                          ? 'bg-teal-600 text-white'
                          : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {detailTab === 'tasks' && (
                  <div className="space-y-2">
                    {userDetail.tasks.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        Người dùng chưa tạo công việc nào.
                      </p>
                    ) : (
                      userDetail.tasks.map((t) => (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
                        >
                          <div>
                            <div className="flex items-center gap-2 font-medium text-slate-800">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  t.completedAt
                                    ? 'bg-emerald-500'
                                    : t.priority === 'important'
                                      ? 'bg-red-500'
                                      : 'bg-blue-500'
                                }`}
                              />
                              <span className={t.completedAt ? 'line-through text-slate-400' : ''}>
                                {t.title}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              Hạn: {t.dueDate}
                              {t.startTime
                                ? ` • ${t.startTime}${t.endTime ? `–${t.endTime}` : ''}`
                                : ''}
                              {' • '}
                              {t.timeframe === 'daily' ? 'Hằng ngày' : 'Hằng tuần'}
                            </div>
                          </div>
                          <div className="text-right text-xs">
                            {t.completedAt ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                Đã xong (+{t.awardedPoints}đ / +{t.awardedCoins} coin)
                              </span>
                            ) : (
                              <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-slate-600">
                                Đang làm
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'house' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
                        <Home className="h-3.5 w-3.5" /> Nhà đã sở hữu
                      </h3>
                      {userDetail.ownedHouses.length === 0 ? (
                        <p className="text-sm text-slate-500">Chưa sở hữu ngôi nhà nào.</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {userDetail.ownedHouses.map((h) => (
                            <div
                              key={h.id}
                              className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm"
                            >
                              <div className="font-semibold text-slate-800">{h.name}</div>
                              <div className="text-xs text-slate-500">
                                Cấp {h.level} • {formatDateTimeVn(h.purchasedAt)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
                        <Package className="h-3.5 w-3.5" /> Vật phẩm trong kho ({userDetail.inventory.length})
                      </h3>
                      {userDetail.inventory.length === 0 ? (
                        <p className="text-sm text-slate-500">Chưa mua vật phẩm trang trí nào.</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {userDetail.inventory.map((inv) => (
                            <div
                              key={inv.id}
                              className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-800">{inv.name}</div>
                                <div className="text-slate-400">
                                  {inv.zone === 'exterior' ? 'Ngoài sân' : 'Trong nhà'}
                                </div>
                              </div>
                              <span className="rounded-full bg-teal-50 px-2 py-0.5 font-bold text-teal-700">
                                x{inv.quantity}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {detailTab === 'activities' && (
                  <div className="space-y-2">
                    {userDetail.activities.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        Chưa ghi nhận hoạt động nào của người dùng này.
                      </p>
                    ) : (
                      userDetail.activities.map((a) => {
                        const meta = CATEGORY_META[a.category];
                        return (
                          <div
                            key={a.id}
                            className="flex items-start justify-between gap-2 rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
                          >
                            <div>
                              <span
                                className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-slate-700">{a.summary}</span>
                            </div>
                            <span className="shrink-0 text-xs text-slate-400">
                              {formatDateTimeVn(a.createdAt)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
