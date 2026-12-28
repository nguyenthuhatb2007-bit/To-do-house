import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Coins,
  Edit3,
  History,
  Lock,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, api, type RewardCaps, type TaskItem } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { TaskCalendar } from '../components/TaskCalendar';

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getPreviewCoins(priority: 'important' | 'normal', timeframe: 'daily' | 'weekly'): number {
  if (priority === 'important') return timeframe === 'weekly' ? 1400 : 200;
  return timeframe === 'weekly' ? 700 : 100;
}

function getVnTodayStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

interface ToastState {
  message: string;
  undoTaskId?: number;
  variant: 'success' | 'info' | 'error';
}

export function TodoPage() {
  const { caps, patchLocalUser, setLocalCaps } = useAuth();
  const [viewMode, setViewMode] = useState<'active' | 'completed'>('active');
  const [timeframeFilter, setTimeframeFilter] = useState<'all' | 'daily' | 'weekly'>('all');
  const [mobileSection, setMobileSection] = useState<'list' | 'calendar'>('list');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [activeTasks, setActiveTasks] = useState<TaskItem[]>([]);
  const [completedTasks, setCompletedTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Create form state
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'important' | 'normal'>('normal');
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly'>('daily');
  const [showTimelinePicker, setShowTimelinePicker] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<'important' | 'normal'>('normal');
  const [editTimeframe, setEditTimeframe] = useState<'daily' | 'weekly'>('daily');
  const [editDueDate, setEditDueDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6500);
    return () => clearTimeout(timer);
  }, [toast]);

  const hasLockedTask = useMemo(
    () => activeTasks.some((t) => new Date(t.eligibleAt).getTime() + 5 * 60 * 1000 > nowMs),
    [activeTasks, nowMs],
  );

  useEffect(() => {
    if (!hasLockedTask) return;
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasLockedTask]);

  const loadActiveTasks = useCallback(async () => {
    const res = await api.tasks.list('active');
    setActiveTasks(res.tasks);
    setLocalCaps(res.caps);
    setNowMs(Date.now());
  }, [setLocalCaps]);

  const loadCompletedTasks = useCallback(async () => {
    const res = await api.tasks.list('completed');
    setCompletedTasks(res.tasks);
    setLocalCaps(res.caps);
  }, [setLocalCaps]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError('');
    const job = viewMode === 'active' ? loadActiveTasks() : Promise.all([loadActiveTasks(), loadCompletedTasks()]);
    job
      .catch((err) => {
        if (mounted) {
          setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách công việc.');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [viewMode, loadActiveTasks, loadCompletedTasks]);

  function handlePickCalendarSlot(pickedDate: string, pickedStart: string, pickedEnd: string) {
    setLeftCollapsed(false);
    setMobileSection('list');
    setShowTimelinePicker(true);
    setDueDate(pickedDate);
    setStartTime(pickedStart);
    setEndTime(pickedEnd);
    setViewMode('active');
    setTimeout(() => titleInputRef.current?.focus(), 0);
    showToast({
      variant: 'info',
      message: `Đã chọn khung giờ ${pickedStart}–${pickedEnd} ngày ${pickedDate}. Nhập tên công việc để lưu lên lịch!`,
    });
  }

  function clearCreateTimeline() {
    setDueDate('');
    setStartTime('');
    setEndTime('');
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError('');
    try {
      const res = await api.tasks.create({
        title: title.trim(),
        priority,
        timeframe,
        ...(dueDate ? { dueDate } : {}),
        ...(startTime ? { startTime } : {}),
        ...(endTime ? { endTime } : {}),
      });
      setTitle('');
      clearCreateTimeline();
      setShowTimelinePicker(false);
      setActiveTasks((prev) => [res.task, ...prev]);
      if (viewMode !== 'active') setViewMode('active');
      setNowMs(Date.now());
    } catch (err) {
      showToast({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'Không thể tạo công việc.',
      });
    } finally {
      setCreating(false);
    }
  }

  function startEdit(task: TaskItem) {
    setLeftCollapsed(false);
    setMobileSection('list');
    setViewMode('active');
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditTimeframe(task.timeframe);
    setEditDueDate(task.dueDate);
    setEditStartTime(task.startTime ?? '');
    setEditEndTime(task.endTime ?? '');
  }

  async function handleSaveEdit(task: TaskItem) {
    if (!editTitle.trim()) return;
    setBusyId(task.id);
    try {
      const res = await api.tasks.update(task.id, {
        title: editTitle.trim(),
        priority: editPriority,
        timeframe: editTimeframe,
        dueDate: editDueDate || task.dueDate,
        startTime: editStartTime ? editStartTime : null,
        endTime: editEndTime ? editEndTime : null,
      });
      setActiveTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      setEditingId(null);
      setNowMs(Date.now());
      if (res.lockReset) {
        showToast({
          variant: 'info',
          message: 'Đã cập nhật công việc. Mốc chờ 5 phút đã được tính lại do nâng ưu tiên/khung thời gian.',
        });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'Cập nhật công việc thất bại.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(taskId: number) {
    setBusyId(taskId);
    try {
      await api.tasks.remove(taskId);
      setActiveTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      showToast({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'Xóa công việc thất bại.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleComplete(task: TaskItem) {
    setBusyId(task.id);
    try {
      const res = await api.tasks.complete(task.id);
      setActiveTasks((prev) => prev.filter((t) => t.id !== task.id));
      patchLocalUser({
        totalPoints: res.totalPoints,
        coins: res.coins,
        rank: res.rank,
      });
      if (caps) {
        const nextCaps: RewardCaps = {
          ...caps,
          ...(task.timeframe === 'daily'
            ? { dailyUsedPoints: res.usedPointsAfter }
            : { weeklyUsedPoints: res.usedPointsAfter }),
        };
        setLocalCaps(nextCaps);
      }

      const msg =
        res.reward.awardedPoints > 0
          ? `Hoàn thành! +${res.reward.awardedPoints} điểm (+${res.reward.awardedCoins.toLocaleString('vi-VN')} coin)${res.reward.capReached ? ' (đã chạm trần thưởng kỳ này)' : ''
          }`
          : 'Đã hoàn thành công việc! (+0 coin vì đã đạt giới hạn thưởng kỳ này)';

      showToast({
        variant: res.reward.awardedPoints > 0 ? 'success' : 'info',
        message: msg,
        undoTaskId: task.id,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'Không thể hoàn thành công việc.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndo(taskId: number) {
    setBusyId(taskId);
    try {
      const res = await api.tasks.uncomplete(taskId);
      patchLocalUser({
        totalPoints: res.totalPoints,
        coins: res.coins,
        rank: res.rank,
      });
      setToast(null);
      await loadActiveTasks();
      if (viewMode === 'completed') await loadCompletedTasks();
      showToast({
        variant: 'info',
        message: `Đã hoàn tác công việc${res.refundedCoins > 0 ? ` (-${res.refundedPoints} điểm, -${res.refundedCoins} coin)` : ''
          }.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'Không thể hoàn tác.',
      });
    } finally {
      setBusyId(null);
    }
  }

  const displayedList = viewMode === 'active' ? activeTasks : completedTasks;
  const dailyTasks = useMemo(
    () => displayedList.filter((t) => t.timeframe === 'daily'),
    [displayedList],
  );
  const weeklyTasks = useMemo(
    () => displayedList.filter((t) => t.timeframe === 'weekly'),
    [displayedList],
  );

  function getLiveRemainingSec(task: TaskItem): number {
    if (task.completedAt) return 0;
    const diff = new Date(task.eligibleAt).getTime() + 5 * 60 * 1000 - nowMs;
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }

  const hasCustomTimeline = Boolean(dueDate || startTime || endTime);

  function renderTaskCard(task: TaskItem) {
    const isEditing = editingId === task.id;
    const remainingSec = getLiveRemainingSec(task);
    const isLocked = remainingSec > 0;
    const isImportant = task.priority === 'important';
    const isBusy = busyId === task.id;

    if (isEditing) {
      const willResetLock =
        (task.priority === 'normal' && editPriority === 'important') ||
        (task.timeframe === 'daily' && editTimeframe === 'weekly');

      return (
        <div
          key={task.id}
          className="rounded-xl border border-teal-300 bg-teal-50/40 p-3 shadow-sm"
        >
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={255}
            className="mb-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
          />
          <div className="mb-2 grid grid-cols-2 gap-2">
            <select
              value={editPriority}
              onChange={(e) => setEditPriority(e.target.value as 'important' | 'normal')}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium"
            >
              <option value="important">★ Quan trọng</option>
              <option value="normal">Cần hoàn thành</option>
            </select>
            <select
              value={editTimeframe}
              onChange={(e) => setEditTimeframe(e.target.value as 'daily' | 'weekly')}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium"
            >
              <option value="daily">Trong ngày</option>
              <option value="weekly">Trong tuần</option>
            </select>
          </div>
          {/* Edit Timeline */}
          <div className="mb-2 grid grid-cols-3 gap-1.5 rounded-lg border border-stone-200 bg-white p-2 text-xs">
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium text-slate-500">Ngày</span>
              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="w-full rounded border border-stone-200 px-1.5 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium text-slate-500">Từ giờ</span>
              <input
                type="time"
                value={editStartTime}
                onChange={(e) => setEditStartTime(e.target.value)}
                className="w-full rounded border border-stone-200 px-1.5 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium text-slate-500">Đến giờ</span>
              <input
                type="time"
                value={editEndTime}
                onChange={(e) => setEditEndTime(e.target.value)}
                className="w-full rounded border border-stone-200 px-1.5 py-1 text-xs"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            {(editStartTime || editEndTime) ? (
              <button
                type="button"
                onClick={() => {
                  setEditStartTime('');
                  setEditEndTime('');
                }}
                className="text-[11px] font-medium text-slate-500 underline hover:text-slate-700"
              >
                Chuyển về Cả ngày
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleSaveEdit(task)}
                disabled={isBusy}
                className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-stone-100"
              >
                Hủy
              </button>
            </div>
          </div>
          {willResetLock && (
            <p className="mt-1.5 text-[11px] text-amber-700">
              Lưu ý: Nâng ưu tiên hoặc khung thời gian sẽ tính lại mốc chờ 5 phút.
            </p>
          )}
        </div>
      );
    }

    return (
      <div
        key={task.id}
        className={`group rounded-xl border p-3 transition ${isImportant
          ? 'border-red-200 bg-red-50/40 hover:border-red-300'
          : 'border-blue-200/80 bg-blue-50/20 hover:border-blue-300'
          }`}
      >
        <div className="flex items-start gap-2.5">
          {viewMode === 'active' ? (
            <button
              type="button"
              disabled={isLocked || isBusy}
              onClick={() => handleComplete(task)}
              aria-label={
                isLocked
                  ? `Đang khóa hoàn thành, còn ${formatCountdown(remainingSec)}`
                  : `Hoàn thành công việc ${task.title}`
              }
              title={
                isLocked
                  ? `Chống cày coin: mở khóa sau ${formatCountdown(remainingSec)}`
                  : 'Tích hoàn thành để nhận thưởng'
              }
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${isLocked
                ? 'cursor-not-allowed border-stone-300 bg-stone-100 text-stone-400'
                : 'border-teal-600 bg-white text-transparent hover:bg-teal-600 hover:text-white'
                }`}
            >
              {isLocked ? <Lock className="h-3 w-3" /> : <Check className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-100 text-emerald-700">
              <Check className="h-3.5 w-3.5" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              {isImportant ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Star className="h-2.5 w-2.5 fill-white text-white" />
                  Quan trọng
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Cần hoàn thành
                </span>
              )}
              {task.isOverdue && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  Quá hạn
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/70">
                <Coins className="h-2.5 w-2.5 text-amber-600" />
                {viewMode === 'active'
                  ? `+${task.basePoints}đ / +${task.baseCoins.toLocaleString('vi-VN')}`
                  : `Nhận +${task.awardedPoints}đ`}
              </span>
            </div>

            <p
              className={`mt-1 break-words text-sm font-medium leading-snug ${viewMode === 'completed' ? 'text-slate-500 line-through' : 'text-slate-800'
                }`}
            >
              {task.title}
            </p>

            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {task.dueDate}
                {task.startTime && (
                  <strong className="text-slate-700">
                    ({task.startTime}
                    {task.endTime ? `–${task.endTime}` : ''})
                  </strong>
                )}
              </span>
              {isLocked && (
                <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                  <Clock className="h-3 w-3" />
                  Mở sau {formatCountdown(remainingSec)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {viewMode === 'active' ? (
              <>
                <button
                  type="button"
                  onClick={() => startEdit(task)}
                  disabled={isBusy}
                  aria-label={`Sửa công việc ${task.title}`}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-slate-700"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(task.id)}
                  disabled={isBusy}
                  aria-label={`Xóa công việc ${task.title}`}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleUndo(task.id)}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-stone-100"
              >
                <RotateCcw className="h-3 w-3" />
                Hoàn tác
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-4">
      {/* Mobile Section Switcher (Danh sách / Lịch) */}
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-stone-200 bg-white p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSection('list')}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${mobileSection === 'list' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-stone-100'
            }`}
        >
          Danh sách ({activeTasks.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('calendar')}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${mobileSection === 'calendar'
            ? 'bg-teal-700 text-white'
            : 'text-slate-600 hover:bg-stone-100'
            }`}
        >
          Lịch (Calendar)
        </button>
      </div>

      <div
        className={`grid items-start gap-4 ${leftCollapsed ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(360px,38%)_1fr]'
          }`}
      >
        {/* === LEFT PANEL: Compact To-Do List (~38%) === */}
        <div
          className={`space-y-3.5 ${mobileSection === 'list' ? 'block' : 'hidden'
            } ${leftCollapsed ? 'lg:hidden' : 'lg:block'}`}
        >
          {/* Compact Anti-farming Cap Indicators */}
          {caps && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Hạn mức ngày</span>
                  <span className="text-teal-700">
                    {caps.dailyUsedPoints}/{caps.dailyPointCap}đ
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{
                      width: `${Math.min(100, (caps.dailyUsedPoints / caps.dailyPointCap) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Hạn mức tuần</span>
                  <span className="text-amber-700">
                    {caps.weeklyUsedPoints}/{caps.weeklyPointCap}đ
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all"
                    style={{
                      width: `${Math.min(100, (caps.weeklyUsedPoints / caps.weeklyPointCap) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Compact Create Form + Timeline Selector Button */}
          <form
            onSubmit={handleCreate}
            className="space-y-2.5 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
          >
            <input
              ref={titleInputRef}
              id="create-task-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={255}
              placeholder="Thêm công việc mới... (tự động đồng bộ lên lịch)"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
            />

            <div className="flex flex-wrap items-center gap-2">
              <select
                id="create-task-priority"
                name="priority"
                aria-label="Mức độ ưu tiên"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'important' | 'normal')}
                className="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="important">★ Quan trọng</option>
                <option value="normal">Cần hoàn thành</option>
              </select>

              <select
                id="create-task-timeframe"
                name="timeframe"
                aria-label="Khung thời gian"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as 'daily' | 'weekly')}
                className="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="daily">Trong ngày</option>
                <option value="weekly">Trong tuần</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  const next = !showTimelinePicker;
                  setShowTimelinePicker(next);
                  if (next && !dueDate) setDueDate(getVnTodayStr());
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${showTimelinePicker || hasCustomTimeline
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-stone-300 bg-white text-slate-700 hover:bg-stone-100'
                  }`}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>
                  {startTime
                    ? `${dueDate ? dueDate.slice(5) : ''} ${startTime}${endTime ? `–${endTime}` : ''}`
                    : dueDate
                      ? `Ngày ${dueDate.slice(5)}`
                      : 'Chọn time-line'}
                </span>
              </button>

              <button
                type="submit"
                disabled={creating || !title.trim()}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm (+{getPreviewCoins(priority, timeframe).toLocaleString('vi-VN')})</span>
              </button>
            </div>

            {showTimelinePicker && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-blue-900">
                  <span>Chọn ngày &amp; khung giờ hiển thị trên Calendar</span>
                  {hasCustomTimeline && (
                    <button
                      type="button"
                      onClick={clearCreateTimeline}
                      className="text-slate-500 underline hover:text-slate-800"
                    >
                      Xóa time-line
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Ngày thực hiện
                    </span>
                    <input
                      id="create-task-date"
                      name="dueDate"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Giờ bắt đầu
                    </span>
                    <input
                      id="create-task-start"
                      name="startTime"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Giờ kết thúc
                    </span>
                    <input
                      id="create-task-end"
                      name="endTime"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                </div>
              </div>
            )}
          </form>

          {/* View Mode & Timeframe Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('active')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${viewMode === 'active'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-stone-100'
                  }`}
              >
                Đang làm ({activeTasks.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('completed')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition ${viewMode === 'completed'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-stone-100'
                  }`}
              >
                <History className="h-3.5 w-3.5" />
                Đã xong
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'daily', label: `Ngày (${dailyTasks.length})` },
                  { id: 'weekly', label: `Tuần (${weeklyTasks.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTimeframeFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${timeframeFilter === tab.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:bg-stone-100'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
              <div className="h-5 w-32 animate-pulse rounded bg-stone-200" />
              <div className="h-16 animate-pulse rounded-xl bg-stone-100" />
              <div className="h-16 animate-pulse rounded-xl bg-stone-100" />
            </div>
          ) : (
            <div className="space-y-3.5">
              {(timeframeFilter === 'all' || timeframeFilter === 'daily') && (
                <section className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm">
                  <div className="mb-2.5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Công việc trong ngày</h2>
                      <p className="text-[11px] text-slate-500">
                        Quan trọng: 2đ (200) • Thường: 1đ (100)
                      </p>
                    </div>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">
                      {dailyTasks.length}
                    </span>
                  </div>

                  {dailyTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-stone-200 py-6 text-center text-xs text-slate-500">
                      {viewMode === 'active'
                        ? 'Chưa có công việc trong ngày.'
                        : 'Chưa có công việc ngày nào hoàn thành.'}
                    </div>
                  ) : (
                    <div className="space-y-2">{dailyTasks.map(renderTaskCard)}</div>
                  )}
                </section>
              )}

              {(timeframeFilter === 'all' || timeframeFilter === 'weekly') && (
                <section className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm">
                  <div className="mb-2.5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Công việc trong tuần</h2>
                      <p className="text-[11px] text-slate-500">
                        Quan trọng: 14đ (1,400) • Thường: 7đ (700)
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                      {weeklyTasks.length}
                    </span>
                  </div>

                  {weeklyTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-stone-200 py-6 text-center text-xs text-slate-500">
                      {viewMode === 'active'
                        ? 'Chưa có mục tiêu trong tuần.'
                        : 'Chưa có công việc tuần nào hoàn thành.'}
                    </div>
                  ) : (
                    <div className="space-y-2">{weeklyTasks.map(renderTaskCard)}</div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>

        {/* === RIGHT PANEL: Synced Calendar (~62%, or 100% when left collapsed) === */}
        <div
          className={`lg:sticky lg:top-[72px] ${mobileSection === 'calendar' ? 'block' : 'hidden lg:block'
            }`}
        >
          <TaskCalendar
            tasks={activeTasks}
            nowMs={nowMs}
            busyTaskId={busyId}
            leftCollapsed={leftCollapsed}
            onToggleLeftCollapsed={() => setLeftCollapsed((c) => !c)}
            onPickSlot={handlePickCalendarSlot}
            onEditTask={startEdit}
            onCompleteTask={handleComplete}
          />
        </div>
      </div>

      {/* Floating Toast with Undo */}
      {toast && (
        <div
          role="status"
          className={`animate-fade-up fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${toast.variant === 'error'
            ? 'bg-red-700 text-white'
            : toast.variant === 'success'
              ? 'bg-teal-800 text-white'
              : 'bg-slate-800 text-white'
            }`}
        >
          <span className="flex-1">{toast.message}</span>
          {toast.undoTaskId && (
            <button
              type="button"
              onClick={() => handleUndo(toast.undoTaskId!)}
              className="rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/30"
            >
              Hoàn tác
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="text-white/70 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
