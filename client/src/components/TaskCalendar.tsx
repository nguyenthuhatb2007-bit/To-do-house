import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Edit3,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  X,
} from 'lucide-react';
import type { TaskItem } from '../api/client';

type CalendarViewMode = 'day' | 'week' | 'month';

const HOUR_HEIGHT = 52;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
// Monday-first labels (matching VN convention & Mon-Sun weekly reward cap)
const MON_FIRST_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getVnTodayStr(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function getVnCurrentMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

function parseDateUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr: string, delta: number): string {
  const d = parseDateUtc(dateStr);
  return formatDateUtc(new Date(d.getTime() + delta * 86_400_000));
}

function addMonths(year: number, monthIndex0: number, delta: number): { year: number; month0: number } {
  const d = new Date(Date.UTC(year, monthIndex0 + delta, 1));
  return { year: d.getUTCFullYear(), month0: d.getUTCMonth() };
}

/** Returns Monday of the ISO week containing dateStr */
function getMondayOfWeek(dateStr: string): string {
  const d = parseDateUtc(dateStr);
  const dow = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, offset);
}

/** Returns 42-day (6-week) Monday-first grid covering the month */
function buildMonthGrid(year: number, month0: number): Array<{ dateStr: string; dayNumber: number; inMonth: boolean }> {
  const firstOfMonth = formatDateUtc(new Date(Date.UTC(year, month0, 1)));
  const gridStart = getMondayOfWeek(firstOfMonth);
  return Array.from({ length: 42 }, (_, i) => {
    const dateStr = addDays(gridStart, i);
    const d = parseDateUtc(dateStr);
    return {
      dateStr,
      dayNumber: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month0,
    };
  });
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return '';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface PositionedTask {
  task: TaskItem;
  top: number;
  height: number;
  col: number;
  totalCols: number;
}

function layoutDayTasks(tasks: TaskItem[]): PositionedTask[] {
  const items = tasks
    .map((task) => {
      const startMin = parseTimeToMinutes(task.startTime!);
      const endMin = task.endTime
        ? parseTimeToMinutes(task.endTime)
        : Math.min(24 * 60, startMin + 60);
      const durationMin = Math.max(30, endMin - startMin);
      return { task, startMin, endMin: startMin + durationMin, durationMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.durationMin - a.durationMin);

  const placed: Array<PositionedTask & { startMin: number; endMin: number }> = [];
  const colEndTimes: number[] = [];

  for (const item of items) {
    let col = colEndTimes.findIndex((endT) => endT <= item.startMin);
    if (col === -1) {
      col = colEndTimes.length;
      colEndTimes.push(item.endMin);
    } else {
      colEndTimes[col] = item.endMin;
    }
    placed.push({
      task: item.task,
      top: (item.startMin / 60) * HOUR_HEIGHT,
      height: Math.max(26, (item.durationMin / 60) * HOUR_HEIGHT),
      col,
      totalCols: 1,
      startMin: item.startMin,
      endMin: item.endMin,
    });
  }

  for (const p of placed) {
    const overlapping = placed.filter((o) => o.startMin < p.endMin && o.endMin > p.startMin);
    p.totalCols = Math.max(...overlapping.map((o) => o.col)) + 1;
  }

  return placed;
}

interface TaskCalendarProps {
  tasks: TaskItem[];
  nowMs: number;
  busyTaskId: number | null;
  leftCollapsed: boolean;
  onToggleLeftCollapsed: () => void;
  onPickSlot: (dateStr: string, startTime: string, endTime: string) => void;
  onEditTask: (task: TaskItem) => void;
  onCompleteTask: (task: TaskItem) => void;
}

export function TaskCalendar({
  tasks,
  nowMs,
  busyTaskId,
  leftCollapsed,
  onToggleLeftCollapsed,
  onPickSlot,
  onEditTask,
  onCompleteTask,
}: TaskCalendarProps) {
  const todayStr = useMemo(() => getVnTodayStr(), []);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [anchorDateStr, setAnchorDateStr] = useState(todayStr);
  const [miniOpen, setMiniOpen] = useState(false);
  const [miniMonth, setMiniMonth] = useState(() => {
    const d = parseDateUtc(todayStr);
    return { year: d.getUTCFullYear(), month0: d.getUTCMonth() };
  });
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [nowMinutes, setNowMinutes] = useState(() => getVnCurrentMinutes());

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to 07:00 whenever entering Day or Week timeline view
  useEffect(() => {
    if ((viewMode === 'day' || viewMode === 'week') && scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_HEIGHT - 12;
    }
  }, [viewMode]);

  useEffect(() => {
    const id = setInterval(() => setNowMinutes(getVnCurrentMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Keep selectedTask synced with active tasks (auto-closes if completed or deleted)
  useEffect(() => {
    if (!selectedTask) return;
    const found = tasks.find((t) => t.id === selectedTask.id) ?? null;
    setSelectedTask(found);
  }, [tasks, selectedTask]);

  // Close Mini-Calendar popover on outside click or Escape
  useEffect(() => {
    if (!miniOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMiniOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (miniRef.current && !miniRef.current.contains(e.target as Node)) {
        setMiniOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [miniOpen]);

  // Index tasks by dateStr for fast Day / Week / Month / Mini-calendar rendering
  const tasksByDate = useMemo(() => {
    const map: Record<string, TaskItem[]> = {};
    for (const task of tasks) {
      if (!map[task.dueDate]) map[task.dueDate] = [];
      map[task.dueDate].push(task);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => {
        if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
        if (a.startTime) return 1;
        if (b.startTime) return -1;
        return a.priority === b.priority ? 0 : a.priority === 'important' ? -1 : 1;
      });
    }
    return map;
  }, [tasks]);

  const visibleDays = useMemo(() => {
    if (viewMode === 'day') {
      const d = parseDateUtc(anchorDateStr);
      const monIdx = d.getUTCDay() === 0 ? 6 : d.getUTCDay() - 1;
      return [
        {
          dateStr: anchorDateStr,
          dayLabel: MON_FIRST_LABELS[monIdx],
          dayNumber: d.getUTCDate(),
          month: d.getUTCMonth() + 1,
          year: d.getUTCFullYear(),
          isToday: anchorDateStr === todayStr,
        },
      ];
    }
    const mondayStr = getMondayOfWeek(anchorDateStr);
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(mondayStr, i);
      const d = parseDateUtc(dateStr);
      return {
        dateStr,
        dayLabel: MON_FIRST_LABELS[i],
        dayNumber: d.getUTCDate(),
        month: d.getUTCMonth() + 1,
        year: d.getUTCFullYear(),
        isToday: dateStr === todayStr,
      };
    });
  }, [anchorDateStr, viewMode, todayStr]);

  const anchorParts = useMemo(() => {
    const d = parseDateUtc(anchorDateStr);
    return { year: d.getUTCFullYear(), month0: d.getUTCMonth(), day: d.getUTCDate() };
  }, [anchorDateStr]);

  const monthGrid = useMemo(
    () => buildMonthGrid(anchorParts.year, anchorParts.month0),
    [anchorParts.year, anchorParts.month0],
  );

  const miniGrid = useMemo(
    () => buildMonthGrid(miniMonth.year, miniMonth.month0),
    [miniMonth.year, miniMonth.month0],
  );

  const headerTitle = useMemo(() => {
    if (viewMode === 'day') {
      return `${anchorParts.day}/${anchorParts.month0 + 1}/${anchorParts.year}`;
    }
    if (viewMode === 'month') {
      return `Tháng ${anchorParts.month0 + 1}, ${anchorParts.year}`;
    }
    const first = visibleDays[0];
    const last = visibleDays[visibleDays.length - 1];
    if (first.month === last.month && first.year === last.year) {
      return `Tháng ${first.month}, ${first.year}`;
    }
    if (first.year === last.year) {
      return `Tháng ${first.month} – Tháng ${last.month}, ${first.year}`;
    }
    return `Tháng ${first.month}/${first.year} – Tháng ${last.month}/${last.year}`;
  }, [viewMode, anchorParts, visibleDays]);

  function navigatePeriod(direction: -1 | 1) {
    if (viewMode === 'day') {
      setAnchorDateStr((s) => addDays(s, direction));
    } else if (viewMode === 'week') {
      setAnchorDateStr((s) => addDays(s, direction * 7));
    } else {
      const next = addMonths(anchorParts.year, anchorParts.month0, direction);
      setAnchorDateStr(formatDateUtc(new Date(Date.UTC(next.year, next.month0, 1))));
    }
  }

  function jumpToToday() {
    setAnchorDateStr(todayStr);
    const d = parseDateUtc(todayStr);
    setMiniMonth({ year: d.getUTCFullYear(), month0: d.getUTCMonth() });
  }

  function jumpToDate(dateStr: string, switchToDay = false) {
    setAnchorDateStr(dateStr);
    const d = parseDateUtc(dateStr);
    setMiniMonth({ year: d.getUTCFullYear(), month0: d.getUTCMonth() });
    if (switchToDay) setViewMode('day');
    setMiniOpen(false);
  }

  function getEventClasses(priority: 'important' | 'normal') {
    return priority === 'important'
      ? 'bg-red-600 text-white border-red-700 hover:bg-red-700'
      : 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700';
  }

  const selectedRemainingSec = useMemo(() => {
    if (!selectedTask || selectedTask.completedAt) return 0;
    const diff = new Date(selectedTask.eligibleAt).getTime() + 5 * 60 * 1000 - nowMs;
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }, [selectedTask, nowMs]);

  return (
    <section
      aria-label="Lịch công việc"
      className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Desktop collapse/expand left To-Do panel button */}
          <button
            type="button"
            onClick={onToggleLeftCollapsed}
            title={leftCollapsed ? 'Hiện cột Công việc bên trái' : 'Thu gọn cột Công việc để xem lịch rộng hơn'}
            aria-label={leftCollapsed ? 'Hiện cột Công việc' : 'Thu gọn cột Công việc'}
            className="hidden items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-stone-100 lg:inline-flex"
          >
            {leftCollapsed ? (
              <>
                <PanelLeftOpen className="h-3.5 w-3.5 text-teal-700" />
                <span>Hiện danh sách</span>
              </>
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={jumpToToday}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-stone-100"
          >
            Hôm nay
          </button>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              aria-label="Kỳ trước"
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-stone-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              aria-label="Kỳ sau"
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-stone-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Month Title + Mini-Calendar Popover Trigger */}
          <div className="relative" ref={miniRef}>
            <button
              type="button"
              onClick={() => {
                if (!miniOpen) {
                  setMiniMonth({ year: anchorParts.year, month0: anchorParts.month0 });
                }
                setMiniOpen((o) => !o);
              }}
              aria-expanded={miniOpen}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-bold text-slate-900 transition hover:bg-stone-100"
            >
              <CalendarIcon className="h-4 w-4 text-teal-700" />
              <span>{headerTitle}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            </button>

            {miniOpen && (
              <div
                role="dialog"
                aria-label="Mini-calendar chọn nhanh ngày"
                className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-2xl border border-stone-200 bg-white p-3 shadow-xl"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Tháng {miniMonth.month0 + 1}, {miniMonth.year}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setMiniMonth((m) => addMonths(m.year, m.month0, -1))}
                      aria-label="Tháng trước"
                      className="rounded p-1 text-slate-500 hover:bg-stone-100"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMiniMonth((m) => addMonths(m.year, m.month0, 1))}
                      aria-label="Tháng sau"
                      className="rounded p-1 text-slate-500 hover:bg-stone-100"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold text-slate-400">
                  {MON_FIRST_LABELS.map((lbl) => (
                    <div key={lbl} className="py-1">
                      {lbl}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {miniGrid.map((cell) => {
                    const cellTasks = tasksByDate[cell.dateStr] || [];
                    const hasImp = cellTasks.some((t) => t.priority === 'important');
                    const hasNorm = cellTasks.some((t) => t.priority === 'normal');
                    const isToday = cell.dateStr === todayStr;
                    const isAnchor = cell.dateStr === anchorDateStr;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => jumpToDate(cell.dateStr)}
                        className={`relative flex flex-col items-center justify-center rounded-lg py-1 text-xs font-medium transition ${
                          isToday
                            ? 'bg-blue-600 font-bold text-white'
                            : isAnchor
                              ? 'bg-teal-100 font-bold text-teal-900'
                              : cell.inMonth
                                ? 'text-slate-700 hover:bg-stone-100'
                                : 'text-slate-300 hover:bg-stone-50'
                        }`}
                      >
                        <span>{cell.dayNumber}</span>
                        {(hasImp || hasNorm) && (
                          <span className="mt-0.5 flex gap-0.5">
                            {hasImp && (
                              <span
                                className={`h-1 w-1 rounded-full ${isToday ? 'bg-red-200' : 'bg-red-600'}`}
                              />
                            )}
                            {hasNorm && (
                              <span
                                className={`h-1 w-1 rounded-full ${isToday ? 'bg-white' : 'bg-blue-600'}`}
                              />
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: View Switcher + Color Legend */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden items-center gap-2.5 text-[11px] font-medium text-slate-600 sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
              Quan trọng
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
              Cần hoàn thành
            </span>
          </div>

          <div
            className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs"
            role="tablist"
            aria-label="Chế độ xem lịch"
          >
            {(
              [
                { id: 'day', label: 'Ngày' },
                { id: 'week', label: 'Tuần' },
                { id: 'month', label: 'Tháng' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={viewMode === mode.id}
                onClick={() => setViewMode(mode.id)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === mode.id
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-stone-200/60'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Task Quick Detail & Action Bar (View / Edit / Complete with 5-min lock) */}
      {selectedTask && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold text-white ${
                selectedTask.priority === 'important' ? 'bg-red-600' : 'bg-blue-600'
              }`}
            >
              {selectedTask.priority === 'important' && <Star className="h-3 w-3 fill-white" />}
              {selectedTask.priority === 'important' ? 'Quan trọng' : 'Cần hoàn thành'}
            </span>
            <span className="font-bold text-slate-900">{selectedTask.title}</span>
            <span className="inline-flex items-center gap-1 text-slate-600">
              <Clock className="h-3.5 w-3.5" />
              {selectedTask.dueDate}
              {selectedTask.startTime
                ? ` • ${selectedTask.startTime}${selectedTask.endTime ? `–${selectedTask.endTime}` : ' (1h)'}`
                : ' • Cả ngày'}
            </span>
            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
              <Coins className="h-3 w-3 text-amber-600" />+{selectedTask.basePoints}đ / +
              {selectedTask.baseCoins.toLocaleString('vi-VN')}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={selectedRemainingSec > 0 || busyTaskId === selectedTask.id}
              onClick={() => onCompleteTask(selectedTask)}
              title={
                selectedRemainingSec > 0
                  ? `Chống cày coin: mở khóa sau ${formatCountdown(selectedRemainingSec)}`
                  : 'Hoàn thành công việc này ngay'
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                selectedRemainingSec > 0
                  ? 'cursor-not-allowed border border-stone-300 bg-stone-200 text-stone-500'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {selectedRemainingSec > 0 ? (
                <>
                  <Lock className="h-3 w-3" />
                  <span>Mở sau {formatCountdown(selectedRemainingSec)}</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Hoàn thành</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onEditTask(selectedTask)}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 font-semibold text-white hover:bg-teal-800"
            >
              <Edit3 className="h-3 w-3" />
              Sửa
            </button>

            <button
              type="button"
              onClick={() => setSelectedTask(null)}
              aria-label="Đóng chi tiết sự kiện"
              className="rounded-lg p-1 text-slate-400 hover:bg-stone-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* === MONTH VIEW === */}
      {viewMode === 'month' ? (
        <div className="bg-white">
          <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50/70 text-center text-[11px] font-bold text-slate-500">
            {MON_FIRST_LABELS.map((lbl) => (
              <div key={lbl} className="py-2">
                {lbl}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-stone-200/80">
            {monthGrid.map((cell) => {
              const dayTasks = tasksByDate[cell.dateStr] || [];
              const visiblePills = dayTasks.slice(0, 3);
              const extraCount = dayTasks.length - visiblePills.length;
              const isToday = cell.dateStr === todayStr;

              return (
                <div
                  key={cell.dateStr}
                  onClick={() => jumpToDate(cell.dateStr, true)}
                  className={`min-h-[104px] cursor-pointer p-1.5 transition hover:bg-teal-50/30 ${
                    cell.inMonth ? 'bg-white' : 'bg-stone-50/60 text-slate-400'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday
                          ? 'bg-blue-600 text-white'
                          : cell.inMonth
                            ? 'text-slate-800'
                            : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {visiblePills.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTask(task);
                        }}
                        title={`${task.title}${task.startTime ? ` (${task.startTime})` : ''}`}
                        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-semibold leading-tight shadow-sm transition ${getEventClasses(
                          task.priority,
                        )}`}
                      >
                        {task.startTime ? `${task.startTime} ` : ''}
                        {task.title}
                      </button>
                    ))}

                    {extraCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToDate(cell.dateStr, true);
                        }}
                        className="block w-full rounded px-1 py-0.5 text-left text-[10px] font-bold text-teal-700 hover:bg-teal-50"
                      >
                        +{extraCount} việc nữa
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* === DAY & WEEK TIMELINE VIEWS === */
        <>
          <div className="border-b border-stone-200 bg-white">
            {/* Day Header Row */}
            <div
              className="grid border-b border-stone-100"
              style={{
                gridTemplateColumns: `54px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="flex items-end justify-center pb-1.5 text-[10px] font-medium text-slate-400">
                GMT+7
              </div>
              {visibleDays.map((day) => (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => {
                    if (viewMode === 'week') jumpToDate(day.dateStr, true);
                  }}
                  title={viewMode === 'week' ? `Xem chi tiết ngày ${day.dateStr}` : undefined}
                  className="flex flex-col items-center py-2 transition hover:bg-stone-50"
                >
                  <span
                    className={`text-[11px] font-semibold uppercase ${
                      day.isToday ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  >
                    {day.dayLabel}
                  </span>
                  <span
                    className={`mt-1 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                      day.isToday ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-800'
                    }`}
                  >
                    {day.dayNumber}
                  </span>
                </button>
              ))}
            </div>

            {/* All-Day Events Row */}
            <div
              className="grid min-h-[34px] divide-x divide-stone-200/80 bg-stone-50/40"
              style={{
                gridTemplateColumns: `54px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="flex items-center justify-center px-1 text-[10px] font-medium text-slate-400">
                Cả ngày
              </div>
              {visibleDays.map((day) => {
                const allDayList = (tasksByDate[day.dateStr] || []).filter((t) => !t.startTime);
                return (
                  <div key={day.dateStr} className="space-y-1 p-1">
                    {allDayList.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTask(task)}
                        title={task.title}
                        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight shadow-sm transition ${getEventClasses(
                          task.priority,
                        )}`}
                      >
                        {task.title}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scrollable 24-Hour Grid */}
          <div ref={scrollRef} className="relative max-h-[600px] overflow-x-auto overflow-y-auto bg-white">
            <div
              className="grid"
              style={{
                minWidth: viewMode === 'week' ? '560px' : undefined,
                gridTemplateColumns: `54px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                height: `${24 * HOUR_HEIGHT}px`,
              }}
            >
              {/* Left Hour Axis */}
              <div className="relative border-r border-stone-200">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="relative pr-1.5 text-right text-[10px] font-medium text-slate-400"
                  >
                    {hour > 0 && <span className="relative -top-2">{formatHourLabel(hour)}</span>}
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              {visibleDays.map((day) => {
                const timedList = (tasksByDate[day.dateStr] || []).filter((t) => Boolean(t.startTime));
                const positioned = layoutDayTasks(timedList);
                return (
                  <div
                    key={day.dateStr}
                    className={`relative border-r border-stone-200/80 last:border-r-0 ${
                      day.isToday ? 'bg-blue-50/20' : ''
                    }`}
                  >
                    {HOURS.map((hour) => (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => {
                          const startStr = `${pad2(hour)}:00`;
                          const endHour = Math.min(23, hour + 1);
                          const endStr = hour === 23 ? '23:59' : `${pad2(endHour)}:00`;
                          onPickSlot(day.dateStr, startStr, endStr);
                        }}
                        title={`Chọn khung giờ ${pad2(hour)}:00 ngày ${day.dateStr}`}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className="block w-full border-b border-stone-200/70 text-left transition hover:bg-teal-50/50"
                      />
                    ))}

                    {day.isToday && (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-10 flex items-center"
                        style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                      >
                        <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
                        <div className="h-[2px] flex-1 bg-red-500" />
                      </div>
                    )}

                    {positioned.map((p) => {
                      const widthPct = 100 / p.totalCols;
                      const leftPct = p.col * widthPct;
                      return (
                        <button
                          key={p.task.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTask(p.task);
                          }}
                          style={{
                            top: `${p.top + 1}px`,
                            height: `${p.height - 2}px`,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                          title={`${p.task.title} (${p.task.startTime}${p.task.endTime ? `–${p.task.endTime}` : ''})`}
                          className={`absolute z-20 overflow-hidden rounded-md border px-1.5 py-0.5 text-left shadow-sm transition ${getEventClasses(
                            p.task.priority,
                          )}`}
                        >
                          <div className="truncate text-[11px] font-bold leading-tight">
                            {p.task.title}
                          </div>
                          {p.height >= 36 && (
                            <div className="truncate text-[10px] opacity-90">
                              {p.task.startTime}
                              {p.task.endTime ? ` – ${p.task.endTime}` : ''}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Helper Footer */}
      <div className="border-t border-stone-100 bg-stone-50/70 px-3.5 py-2 text-[11px] text-slate-500">
        {viewMode === 'month'
          ? 'Mẹo: Nhấn vào bất kỳ ô ngày nào để chuyển sang chế độ xem Ngày theo khung giờ.'
          : 'Mẹo: Nhấn vào ô giờ trống để điền nhanh ngày & giờ vào form tạo công việc; nhấn vào sự kiện để sửa hoặc hoàn thành ngay.'}
      </div>
    </section>
  );
}
