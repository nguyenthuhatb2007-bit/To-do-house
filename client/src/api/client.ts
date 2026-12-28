export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface UserProfile {
  id: number;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  totalPoints: number;
  coins: number;
  rank: string;
  activeHouseId: number | null;
  activeHouse?: { id: number; level: number; code: string; name: string } | null;
  emailAlertsEnabled: boolean;
}

export type ActivityCategory = 'auth' | 'task' | 'shop' | 'house';

export interface AdminUserSummary {
  id: number;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  totalPoints: number;
  coins: number;
  rank: string;
  emailAlertsEnabled: boolean;
  createdAt: string;
  activeHouse: { id: number; level: number; code: string; name: string } | null;
  activeTaskCount: number;
  completedTaskCount: number;
  ownedHouseCount: number;
  inventoryItemTypes: number;
  placedItemCount: number;
  lastActivityAt: string | null;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    totalAdmins: number;
    activeTasks: number;
    completedTasks: number;
    totalCoinsInCirculation: number;
    usersWithHouse: number;
    activitiesLast24h: number;
  };
  users: AdminUserSummary[];
}

export interface AdminActivityItem {
  id: number;
  category: ActivityCategory;
  action: string;
  summary: string;
  metadata: unknown;
  createdAt: string;
  user: {
    id: number;
    email: string;
    displayName: string;
    role: 'user' | 'admin';
  };
}

export interface AdminActivitiesResponse {
  items: AdminActivityItem[];
  hasMore: boolean;
  nextCursor: number | null;
}

export interface AdminUserDetailResponse {
  user: {
    id: number;
    email: string;
    displayName: string;
    role: 'user' | 'admin';
    totalPoints: number;
    coins: number;
    rank: string;
    emailAlertsEnabled: boolean;
    createdAt: string;
    activeHouse: { id: number; level: number; code: string; name: string } | null;
  };
  ownedHouses: Array<{
    id: number;
    level: number;
    code: string;
    name: string;
    priceCoins: number;
    purchasedAt: string;
  }>;
  inventory: Array<{
    id: number;
    code: string;
    name: string;
    zone: 'exterior' | 'interior';
    category: string;
    priceCoins: number;
    quantity: number;
    updatedAt: string;
  }>;
  placements: Array<{
    zone: 'exterior' | 'interior';
    slotKey: string;
    itemName: string;
    placedAt: string;
  }>;
  tasks: Array<{
    id: number;
    title: string;
    priority: 'important' | 'normal';
    timeframe: 'daily' | 'weekly';
    dueDate: string;
    startTime: string | null;
    endTime: string | null;
    completedAt: string | null;
    awardedPoints: number;
    awardedCoins: number;
    createdAt: string;
  }>;
  activities: Array<{
    id: number;
    category: ActivityCategory;
    action: string;
    summary: string;
    metadata: unknown;
    createdAt: string;
  }>;
}

export interface RewardCaps {
  dailyUsedPoints: number;
  dailyPointCap: number;
  weeklyUsedPoints: number;
  weeklyPointCap: number;
}

export interface TaskItem {
  id: number;
  title: string;
  priority: 'important' | 'normal';
  timeframe: 'daily' | 'weekly';
  dueDate: string;
  startTime: string | null;
  endTime: string | null;
  isOverdue: boolean;
  eligibleAt: string;
  remainingLockSeconds: number;
  basePoints: number;
  baseCoins: number;
  completedAt: string | null;
  awardedPoints: number;
  awardedCoins: number;
  createdAt: string;
}

export type InteriorRoom = 'living' | 'kitchen' | 'bedroom' | 'bathroom';

export interface SlotDef {
  key: string;
  slotType: string;
  label: string;
  room?: InteriorRoom;
}

export interface HouseTierView {
  id: number;
  level: number;
  code: string;
  name: string;
  requiredPoints: number;
  priceCoins: number;
  unlockedSlots: {
    exterior: SlotDef[];
    interior: SlotDef[];
  };
  owned: boolean;
  isActive: boolean;
  pointsUnlocked: boolean;
  canAfford: boolean;
}

export interface PlacedItemView {
  itemId: number;
  code: string;
  name: string;
  category: string;
  visualValue: string;
}

export interface InventoryItemView {
  itemId: number;
  code: string;
  name: string;
  zone: 'exterior' | 'interior';
  category: string;
  slotType: string;
  visualValue: string;
  isStackable: boolean;
  quantity: number;
  placedCount: number;
  availableCount: number;
}

export interface HouseStateResponse {
  totalPoints: number;
  coins: number;
  activeHouse: HouseTierView | null;
  tiers: HouseTierView[];
  placements: {
    exterior: Record<string, PlacedItemView>;
    interior: Record<string, PlacedItemView>;
  };
  inventory: InventoryItemView[];
}

export interface ShopItemView {
  id: number;
  code: string;
  name: string;
  zone: 'exterior' | 'interior';
  category: string;
  priceCoins: number;
  isStackable: boolean;
  slotType: string;
  visualValue: string;
  ownedQuantity: number;
  placedCount: number;
  canBuyMore: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.code || 'REQUEST_FAILED',
      data.message || 'Đã xảy ra lỗi khi kết nối máy chủ.',
      data.details,
    );
  }
  return data as T;
}

export const api = {
  auth: {
    me: () => request<{ user: UserProfile; caps: RewardCaps }>('/api/auth/me'),
    register: (body: { email: string; password: string; displayName?: string }) =>
      request<{ user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    login: (body: { email: string; password: string }) =>
      request<{ user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    logout: () => request<{ message: string }>('/api/auth/logout', { method: 'POST' }),
    forgotPassword: (email: string) =>
      request<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (body: { token: string; newPassword: string }) =>
      request<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  users: {
    updateMe: (body: { displayName?: string; emailAlertsEnabled?: boolean }) =>
      request<{ user: UserProfile }>('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      request<{ message: string }>('/api/users/me/change-password', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  tasks: {
    list: (status: 'active' | 'completed' = 'active') =>
      request<{ tasks: TaskItem[]; caps: RewardCaps }>(`/api/tasks?status=${status}`),
    create: (body: {
      title: string;
      priority: 'important' | 'normal';
      timeframe: 'daily' | 'weekly';
      dueDate?: string;
      startTime?: string | null;
      endTime?: string | null;
    }) =>
      request<{ task: TaskItem }>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: number,
      body: {
        title?: string;
        priority?: 'important' | 'normal';
        timeframe?: 'daily' | 'weekly';
        dueDate?: string;
        startTime?: string | null;
        endTime?: string | null;
      },
    ) =>
      request<{ task: TaskItem; lockReset: boolean }>(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    remove: (id: number) =>
      request<{ message: string }>(`/api/tasks/${id}`, { method: 'DELETE' }),
    complete: (id: number) =>
      request<{
        task: TaskItem;
        reward: {
          basePoints: number;
          awardedPoints: number;
          awardedCoins: number;
          cap: number;
          capReached: boolean;
        };
        totalPoints: number;
        coins: number;
        rank: string;
        usedPointsAfter: number;
      }>(`/api/tasks/${id}/complete`, { method: 'POST' }),
    uncomplete: (id: number) =>
      request<{
        task: TaskItem;
        refundedPoints: number;
        refundedCoins: number;
        totalPoints: number;
        coins: number;
        rank: string;
      }>(`/api/tasks/${id}/uncomplete`, { method: 'POST' }),
  },

  house: {
    get: () => request<HouseStateResponse>('/api/house'),
    buyTier: (tierId: number) =>
      request<{ message: string; coins: number; totalPoints: number; activeHouseId: number }>(
        `/api/house/buy/${tierId}`,
        { method: 'POST' },
      ),
    setActive: (houseTierId: number) =>
      request<{ message: string; activeHouseId: number; unplacedCount: number }>(
        '/api/house/active',
        { method: 'PUT', body: JSON.stringify({ houseTierId }) },
      ),
    setPlacement: (body: { zone: 'exterior' | 'interior'; slotKey: string; itemId: number | null }) =>
      request<{ message: string }>('/api/house/placements', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  },

  shop: {
    list: (zone?: 'exterior' | 'interior') =>
      request<{ hasHouse: boolean; coins: number; items: ShopItemView[] }>(
        zone ? `/api/shop?zone=${zone}` : '/api/shop',
      ),
    buy: (itemId: number) =>
      request<{ message: string; coins: number; itemId: number; ownedQuantity: number }>(
        `/api/shop/buy/${itemId}`,
        { method: 'POST' },
      ),
  },

  admin: {
    overview: () => request<AdminOverviewResponse>('/api/admin/overview'),
    userDetail: (id: number) => request<AdminUserDetailResponse>(`/api/admin/users/${id}`),
    activities: (params?: {
      userId?: number;
      category?: ActivityCategory | '';
      q?: string;
      limit?: number;
      cursor?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.userId) qs.set('userId', String(params.userId));
      if (params?.category) qs.set('category', params.category);
      if (params?.q) qs.set('q', params.q);
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.cursor) qs.set('cursor', String(params.cursor));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<AdminActivitiesResponse>(`/api/admin/activities${suffix}`);
    },
  },
};
