import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { logActivity } from '../services/activity.js';
import { HttpError, asyncHandler, requireAuth, validateBody } from '../middleware/http.js';

const router = Router();

interface SlotDef {
  key: string;
  slotType: string;
  label: string;
  room?: 'living' | 'kitchen' | 'bedroom' | 'bathroom';
}

interface UnlockedSlotsConfig {
  exterior: SlotDef[];
  interior: SlotDef[];
}

function parseSlotsConfig(raw: unknown): UnlockedSlotsConfig {
  const cfg = raw as UnlockedSlotsConfig | null;
  return {
    exterior: Array.isArray(cfg?.exterior) ? cfg.exterior : [],
    interior: Array.isArray(cfg?.interior) ? cfg.interior : [],
  };
}

const setActiveHouseSchema = z.object({
  houseTierId: z.number().int().positive(),
});

const placementSchema = z.object({
  zone: z.enum(['exterior', 'interior']),
  slotKey: z.string().trim().min(1).max(50),
  itemId: z.number().int().positive().nullable(),
});

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;

    const [user, tiers, ownedHouses, inventory, placements] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, totalPoints: true, coins: true, activeHouseId: true },
      }),
      prisma.houseTier.findMany({ orderBy: { level: 'asc' } }),
      prisma.userHouse.findMany({ where: { userId }, select: { houseTierId: true } }),
      prisma.userInventory.findMany({
        where: { userId },
        include: { item: true },
        orderBy: { itemId: 'asc' },
      }),
      prisma.housePlacement.findMany({
        where: { userId },
        include: { item: true },
      }),
    ]);

    if (!user) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
    }

    const ownedTierIds = new Set(ownedHouses.map((h) => h.houseTierId));
    const placedCountByItem = new Map<number, number>();
    for (const p of placements) {
      placedCountByItem.set(p.itemId, (placedCountByItem.get(p.itemId) ?? 0) + 1);
    }

    const formattedTiers = tiers.map((t) => ({
      id: t.id,
      level: t.level,
      code: t.code,
      name: t.name,
      requiredPoints: t.requiredPoints,
      priceCoins: t.priceCoins,
      unlockedSlots: parseSlotsConfig(t.unlockedSlots),
      owned: ownedTierIds.has(t.id),
      isActive: user.activeHouseId === t.id,
      pointsUnlocked: user.role === 'admin' || user.totalPoints >= t.requiredPoints,
      canAfford: user.role === 'admin' || user.coins >= t.priceCoins,
    }));

    const activeHouse = formattedTiers.find((t) => t.isActive) ?? null;

    const placementsByZone: {
      exterior: Record<string, { itemId: number; code: string; name: string; category: string; visualValue: string }>;
      interior: Record<string, { itemId: number; code: string; name: string; category: string; visualValue: string }>;
    } = { exterior: {}, interior: {} };

    for (const p of placements) {
      placementsByZone[p.zone][p.slotKey] = {
        itemId: p.item.id,
        code: p.item.code,
        name: p.item.name,
        category: p.item.category,
        visualValue: p.item.visualValue,
      };
    }

    const formattedInventory = inventory.map((inv) => {
      const placedCount = placedCountByItem.get(inv.itemId) ?? 0;
      return {
        itemId: inv.item.id,
        code: inv.item.code,
        name: inv.item.name,
        zone: inv.item.zone,
        category: inv.item.category,
        slotType: inv.item.slotType,
        visualValue: inv.item.visualValue,
        isStackable: inv.item.isStackable,
        quantity: inv.quantity,
        placedCount,
        availableCount: Math.max(0, inv.quantity - placedCount),
      };
    });

    res.json({
      totalPoints: user.totalPoints,
      coins: user.coins,
      activeHouse,
      tiers: formattedTiers,
      placements: placementsByZone,
      inventory: formattedInventory,
    });
  }),
);

router.post(
  '/buy/:tierId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const tierId = Number(req.params.tierId);
    if (!Number.isInteger(tierId) || tierId <= 0) {
      throw new HttpError(400, 'INVALID_ID', 'ID cấp độ nhà không hợp lệ.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<
        Array<{ id: number; role: 'user' | 'admin'; total_points: number; coins: number }>
      >`
        SELECT id, role, total_points, coins FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
      }

      const tier = await tx.houseTier.findUnique({ where: { id: tierId } });
      if (!tier) {
        throw new HttpError(404, 'HOUSE_TIER_NOT_FOUND', 'Không tìm thấy cấp độ nhà.');
      }

      const alreadyOwned = await tx.userHouse.findUnique({
        where: { userId_houseTierId: { userId, houseTierId: tier.id } },
      });
      if (alreadyOwned) {
        throw new HttpError(409, 'ALREADY_OWNED', 'Bạn đã sở hữu ngôi nhà này rồi.');
      }

      const isAdmin = lockedUser.role === 'admin';
      if (!isAdmin && lockedUser.total_points < tier.requiredPoints) {
        throw new HttpError(
          403,
          'POINTS_REQUIRED',
          `Cần đạt ít nhất ${tier.requiredPoints} điểm để mở khóa ${tier.name} (hiện có ${lockedUser.total_points} điểm).`,
        );
      }

      if (!isAdmin && lockedUser.coins < tier.priceCoins) {
        throw new HttpError(
          400,
          'INSUFFICIENT_COINS',
          `Không đủ coin để mua ${tier.name} (cần ${tier.priceCoins.toLocaleString('vi-VN')} coin).`,
        );
      }

      await tx.userHouse.create({
        data: { userId, houseTierId: tier.id },
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          ...(isAdmin ? {} : { coins: { decrement: tier.priceCoins } }),
          activeHouseId: tier.id,
        },
        select: { coins: true, totalPoints: true, activeHouseId: true },
      });

      return {
        tierName: tier.name,
        tierPrice: isAdmin ? 0 : tier.priceCoins,
        message: `Chúc mừng! Bạn đã sở hữu ${tier.name}!`,
        coins: updatedUser.coins,
        totalPoints: updatedUser.totalPoints,
        activeHouseId: updatedUser.activeHouseId,
      };
    });

    logActivity(
      userId,
      'house',
      'house_buy',
      `Mua ngôi nhà "${result.tierName}" (${result.tierPrice.toLocaleString('vi-VN')} coin)`,
      { houseTierId: tierId, priceCoins: result.tierPrice },
    );

    res.status(201).json({
      message: result.message,
      coins: result.coins,
      totalPoints: result.totalPoints,
      activeHouseId: result.activeHouseId,
    });
  }),
);

router.put(
  '/active',
  requireAuth,
  validateBody(setActiveHouseSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { houseTierId } = req.body as z.infer<typeof setActiveHouseSchema>;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

      const owned = await tx.userHouse.findUnique({
        where: { userId_houseTierId: { userId, houseTierId } },
        include: { houseTier: true },
      });
      if (!owned) {
        throw new HttpError(403, 'HOUSE_NOT_OWNED', 'Bạn chưa sở hữu ngôi nhà này.');
      }

      await tx.user.update({
        where: { id: userId },
        data: { activeHouseId: houseTierId },
      });

      // Automatically unplace items sitting on slots not supported by the newly selected house tier
      const slotsCfg = parseSlotsConfig(owned.houseTier.unlockedSlots);
      const validExterior = new Set(slotsCfg.exterior.map((s) => s.key));
      const validInterior = new Set(slotsCfg.interior.map((s) => s.key));

      const currentPlacements = await tx.housePlacement.findMany({
        where: { userId },
        select: { id: true, zone: true, slotKey: true },
      });

      const invalidIds = currentPlacements
        .filter((p) =>
          p.zone === 'exterior' ? !validExterior.has(p.slotKey) : !validInterior.has(p.slotKey),
        )
        .map((p) => p.id);

      if (invalidIds.length > 0) {
        await tx.housePlacement.deleteMany({ where: { id: { in: invalidIds } } });
      }

      return {
        houseName: owned.houseTier.name,
        message: `Đã chuyển sang ${owned.houseTier.name}.`,
        activeHouseId: houseTierId,
        unplacedCount: invalidIds.length,
      };
    });

    logActivity(userId, 'house', 'house_switch', `Đổi mẫu nhà sang "${result.houseName}"`, {
      houseTierId,
      unplacedCount: result.unplacedCount,
    });

    res.json({
      message: result.message,
      activeHouseId: result.activeHouseId,
      unplacedCount: result.unplacedCount,
    });
  }),
);

router.put(
  '/placements',
  requireAuth,
  validateBody(placementSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { zone, slotKey, itemId } = req.body as z.infer<typeof placementSchema>;

    const placementInfo = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { activeHouse: true },
      });
      if (!user?.activeHouse) {
        throw new HttpError(403, 'HOUSE_REQUIRED', 'Bạn cần mua Nhà Cấp 1 trước khi trang trí.');
      }

      const slotsCfg = parseSlotsConfig(user.activeHouse.unlockedSlots);
      const slotDef = slotsCfg[zone].find((s) => s.key === slotKey);
      if (!slotDef) {
        throw new HttpError(400, 'INVALID_SLOT', 'Vị trí trang trí này không tồn tại hoặc chưa được mở khóa ở cấp nhà hiện tại.');
      }

      if (itemId === null) {
        await tx.housePlacement.deleteMany({
          where: { userId, zone, slotKey },
        });
        return { slotLabel: slotDef.label, itemName: null as string | null };
      }

      const inv = await tx.userInventory.findUnique({
        where: { userId_itemId: { userId, itemId } },
        include: { item: true },
      });
      if (!inv || inv.quantity <= 0) {
        throw new HttpError(403, 'ITEM_NOT_OWNED', 'Bạn chưa sở hữu vật phẩm này.');
      }

      if (inv.item.zone !== zone || inv.item.slotType !== slotDef.slotType) {
        throw new HttpError(400, 'SLOT_MISMATCH', 'Vật phẩm này không phù hợp với vị trí bạn đã chọn.');
      }

      const existingAtSlot = await tx.housePlacement.findUnique({
        where: { userId_zone_slotKey: { userId, zone, slotKey } },
        select: { itemId: true },
      });

      if (existingAtSlot?.itemId === itemId) {
        return { slotLabel: slotDef.label, itemName: inv.item.name }; // Already placed here
      }

      const currentlyPlacedQty = await tx.housePlacement.count({
        where: { userId, itemId },
      });

      if (currentlyPlacedQty >= inv.quantity) {
        throw new HttpError(
          409,
          'NO_AVAILABLE_QUANTITY',
          'Tất cả số lượng vật phẩm này đang được đặt ở vị trí khác. Hãy mua thêm hoặc tháo bớt.',
        );
      }

      await tx.housePlacement.upsert({
        where: { userId_zone_slotKey: { userId, zone, slotKey } },
        update: { itemId, placedAt: new Date() },
        create: { userId, zone, slotKey, itemId },
      });

      return { slotLabel: slotDef.label, itemName: inv.item.name };
    });

    if (itemId === null) {
      logActivity(userId, 'house', 'house_unplace', `Tháo vật phẩm tại "${placementInfo.slotLabel}"`, {
        zone,
        slotKey,
      });
    } else {
      logActivity(
        userId,
        'house',
        'house_place',
        `Đặt "${placementInfo.itemName}" tại "${placementInfo.slotLabel}"`,
        { zone, slotKey, itemId },
      );
    }

    res.json({ message: itemId === null ? 'Đã tháo vật phẩm khỏi vị trí.' : 'Đã cập nhật trang trí!' });
  }),
);

export default router;
