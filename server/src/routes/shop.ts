import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { logActivity } from '../services/activity.js';
import { HttpError, asyncHandler, requireAuth } from '../middleware/http.js';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const zoneFilter =
      req.query.zone === 'exterior' || req.query.zone === 'interior' ? req.query.zone : undefined;

    const [user, items, inventory, placements] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { coins: true, activeHouseId: true },
      }),
      prisma.shopItem.findMany({
        where: zoneFilter ? { zone: zoneFilter } : undefined,
        orderBy: [{ zone: 'asc' }, { priceCoins: 'asc' }],
      }),
      prisma.userInventory.findMany({
        where: { userId },
        select: { itemId: true, quantity: true },
      }),
      prisma.housePlacement.groupBy({
        by: ['itemId'],
        where: { userId },
        _count: { itemId: true },
      }),
    ]);

    if (!user) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
    }

    const qtyByItem = new Map(inventory.map((i) => [i.itemId, i.quantity]));
    const placedByItem = new Map(placements.map((p) => [p.itemId, p._count.itemId]));

    res.json({
      hasHouse: user.activeHouseId !== null,
      coins: user.coins,
      items: items.map((item) => {
        const ownedQuantity = qtyByItem.get(item.id) ?? 0;
        const placedCount = placedByItem.get(item.id) ?? 0;
        return {
          id: item.id,
          code: item.code,
          name: item.name,
          zone: item.zone,
          category: item.category,
          priceCoins: item.priceCoins,
          isStackable: item.isStackable,
          slotType: item.slotType,
          visualValue: item.visualValue,
          ownedQuantity,
          placedCount,
          canBuyMore: item.isStackable || ownedQuantity === 0,
        };
      }),
    });
  }),
);

router.post(
  '/buy/:itemId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const itemId = Number(req.params.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new HttpError(400, 'INVALID_ID', 'ID vật phẩm không hợp lệ.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<
        Array<{ id: number; role: 'user' | 'admin'; coins: number; active_house_id: number | null }>
      >`
        SELECT id, role, coins, active_house_id FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
      }

      if (lockedUser.active_house_id === null) {
        throw new HttpError(
          403,
          'HOUSE_REQUIRED',
          'Bạn cần mua Nhà Cấp 1 trước khi mua vật phẩm trang trí.',
        );
      }

      const item = await tx.shopItem.findUnique({ where: { id: itemId } });
      if (!item) {
        throw new HttpError(404, 'ITEM_NOT_FOUND', 'Không tìm thấy vật phẩm trong cửa hàng.');
      }

      const existingInv = await tx.userInventory.findUnique({
        where: { userId_itemId: { userId, itemId: item.id } },
      });

      if (!item.isStackable && existingInv && existingInv.quantity >= 1) {
        throw new HttpError(409, 'ALREADY_OWNED', 'Bạn đã sở hữu vật phẩm này rồi.');
      }

      const isAdmin = lockedUser.role === 'admin';
      if (!isAdmin && lockedUser.coins < item.priceCoins) {
        throw new HttpError(
          400,
          'INSUFFICIENT_COINS',
          `Không đủ coin để mua ${item.name} (cần ${item.priceCoins.toLocaleString('vi-VN')} coin).`,
        );
      }

      const updatedInv = await tx.userInventory.upsert({
        where: { userId_itemId: { userId, itemId: item.id } },
        update: { quantity: { increment: 1 } },
        create: { userId, itemId: item.id, quantity: 1 },
      });

      const updatedCoins = isAdmin
        ? lockedUser.coins
        : (
            await tx.user.update({
              where: { id: userId },
              data: { coins: { decrement: item.priceCoins } },
              select: { coins: true },
            })
          ).coins;

      return {
        itemName: item.name,
        chargedCoins: isAdmin ? 0 : item.priceCoins,
        message: isAdmin ? `Đã nhận miễn phí ${item.name} (Admin)!` : `Đã mua ${item.name}!`,
        coins: updatedCoins,
        itemId: item.id,
        ownedQuantity: updatedInv.quantity,
      };
    });

    logActivity(
      userId,
      'shop',
      'shop_buy',
      `Mua "${result.itemName}" (${result.chargedCoins.toLocaleString('vi-VN')} coin)`,
      { itemId: result.itemId, priceCoins: result.chargedCoins, ownedQuantity: result.ownedQuantity },
    );

    res.status(201).json({
      message: result.message,
      coins: result.coins,
      itemId: result.itemId,
      ownedQuantity: result.ownedQuantity,
    });
  }),
);

export default router;
