export type Priority = 'important' | 'normal';
export type Timeframe = 'daily' | 'weekly';

export const COINS_PER_POINT = 100;
export const DAILY_POINT_CAP = 10;
export const WEEKLY_POINT_CAP = 28;
export const MIN_TASK_AGE_MS = 5 * 60 * 1000;

export function getBasePoints(priority: Priority, timeframe: Timeframe): number {
  if (priority === 'important') {
    return timeframe === 'weekly' ? 14 : 2;
  }
  return timeframe === 'weekly' ? 7 : 1;
}

export function getPointCap(timeframe: Timeframe): number {
  return timeframe === 'weekly' ? WEEKLY_POINT_CAP : DAILY_POINT_CAP;
}

export function computeCappedReward(
  priority: Priority,
  timeframe: Timeframe,
  usedPointsInPeriod: number,
): {
  basePoints: number;
  awardedPoints: number;
  awardedCoins: number;
  cap: number;
  capReached: boolean;
} {
  const basePoints = getBasePoints(priority, timeframe);
  const cap = getPointCap(timeframe);
  const remaining = Math.max(0, cap - Math.max(0, usedPointsInPeriod));
  const awardedPoints = Math.min(basePoints, remaining);
  const awardedCoins = awardedPoints * COINS_PER_POINT;
  return {
    basePoints,
    awardedPoints,
    awardedCoins,
    cap,
    capReached: awardedPoints < basePoints,
  };
}

/** Reset 5-minute anti-farming lock when upgrading priority or timeframe */
export function shouldResetEligibility(
  oldPriority: Priority,
  newPriority: Priority,
  oldTimeframe: Timeframe,
  newTimeframe: Timeframe,
): boolean {
  const upgradedPriority = oldPriority === 'normal' && newPriority === 'important';
  const upgradedTimeframe = oldTimeframe === 'daily' && newTimeframe === 'weekly';
  return upgradedPriority || upgradedTimeframe;
}

export function getRemainingLockSeconds(eligibleAt: Date, now: Date = new Date()): number {
  const unlockAtMs = eligibleAt.getTime() + MIN_TASK_AGE_MS;
  const diffMs = unlockAtMs - now.getTime();
  return diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
}

export function getUserRank(totalPoints: number): string {
  if (totalPoints >= 300) return 'Huyền thoại';
  if (totalPoints >= 150) return 'Chủ Biệt Thự';
  if (totalPoints >= 60) return 'Kiến Trúc Sư';
  if (totalPoints >= 10) return 'Người Chăm Chỉ';
  return 'Tân Thủ';
}
