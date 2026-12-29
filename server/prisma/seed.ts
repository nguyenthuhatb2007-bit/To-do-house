import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, HouseZone, ShopCategory } from '@prisma/client';

const prisma = new PrismaClient();

export type InteriorRoom = 'living' | 'kitchen' | 'bedroom' | 'bathroom';

export interface SlotDef {
  key: string;
  slotType: string;
  label: string;
  room?: InteriorRoom;
}

export interface UnlockedSlotsConfig {
  exterior: SlotDef[];
  interior: SlotDef[];
}

const BASE_EXTERIOR_SLOTS: SlotDef[] = [
  { key: 'ext_wall', slotType: 'wall', label: 'Sơn tường ngoài' },
  { key: 'ext_yard_1', slotType: 'yard', label: 'Sân trái' },
  { key: 'ext_yard_2', slotType: 'yard', label: 'Sân phải' },
];

const TIER2_EXTERIOR_SLOTS: SlotDef[] = [
  ...BASE_EXTERIOR_SLOTS,
  { key: 'ext_yard_3', slotType: 'yard', label: 'Vườn trước trái' },
  { key: 'ext_decor_1', slotType: 'ext_decor', label: 'Tiện ích sân vườn' },
];

const TIER3_EXTERIOR_SLOTS: SlotDef[] = [
  ...TIER2_EXTERIOR_SLOTS,
  { key: 'ext_yard_4', slotType: 'yard', label: 'Vườn trước phải' },
  { key: 'ext_water', slotType: 'water_area', label: 'Khu tiểu cảnh nước' },
];

// All 4 rooms are available from Tier 1; higher tiers unlock additional decorative slots per room
const BASE_INTERIOR_SLOTS: SlotDef[] = [
  // Phòng khách
  { key: 'int_tv', slotType: 'tv_spot', label: 'Kệ Tivi', room: 'living' },
  { key: 'int_table', slotType: 'table_spot', label: 'Bàn phòng khách', room: 'living' },
  { key: 'int_curtain', slotType: 'window', label: 'Rèm cửa sổ', room: 'living' },
  { key: 'int_lamp_1', slotType: 'lamp_spot', label: 'Đèn góc trái', room: 'living' },
  { key: 'int_plant_1', slotType: 'indoor_plant', label: 'Cây góc phải', room: 'living' },
  // Nhà bếp
  { key: 'kit_counter', slotType: 'kit_counter_spot', label: 'Quầy bếp & Bếp nấu', room: 'kitchen' },
  { key: 'kit_fridge', slotType: 'kit_fridge_spot', label: 'Tủ lạnh', room: 'kitchen' },
  { key: 'kit_dining', slotType: 'kit_dining_spot', label: 'Bộ bàn ăn', room: 'kitchen' },
  // Phòng ngủ
  { key: 'bed_main', slotType: 'bed_spot', label: 'Giường ngủ', room: 'bedroom' },
  { key: 'bed_wardrobe', slotType: 'wardrobe_spot', label: 'Tủ quần áo', room: 'bedroom' },
  { key: 'bed_desk', slotType: 'desk_spot', label: 'Bàn học / Làm việc', room: 'bedroom' },
  // Phòng tắm
  { key: 'bath_tub', slotType: 'bath_tub_spot', label: 'Bồn tắm', room: 'bathroom' },
  { key: 'bath_vanity', slotType: 'bath_vanity_spot', label: 'Lavabo & Gương', room: 'bathroom' },
  { key: 'bath_shower', slotType: 'bath_shower_spot', label: 'Khu vòi sen đứng', room: 'bathroom' },
];

const TIER2_INTERIOR_SLOTS: SlotDef[] = [
  ...BASE_INTERIOR_SLOTS,
  { key: 'int_decor_1', slotType: 'wall_decor', label: 'Trang trí tường', room: 'living' },
  { key: 'int_lamp_2', slotType: 'lamp_spot', label: 'Đèn góc phải', room: 'living' },
  { key: 'kit_coffee', slotType: 'kit_coffee_spot', label: 'Góc pha chế', room: 'kitchen' },
  { key: 'kit_lamp', slotType: 'kit_lamp_spot', label: 'Đèn thả bàn ăn', room: 'kitchen' },
  { key: 'bed_lamp', slotType: 'bed_lamp_spot', label: 'Đèn ngủ đầu giường', room: 'bedroom' },
  { key: 'bath_shelf', slotType: 'bath_shelf_spot', label: 'Kệ khăn & Spa', room: 'bathroom' },
];

const TIER3_INTERIOR_SLOTS: SlotDef[] = [
  ...TIER2_INTERIOR_SLOTS,
  { key: 'int_plant_2', slotType: 'indoor_plant', label: 'Cây góc cửa', room: 'living' },
  { key: 'bed_decor', slotType: 'bed_decor_spot', label: 'Trang trí phòng ngủ', room: 'bedroom' },
];

const HOUSE_TIERS = [
  {
    level: 1,
    code: 'house_wood',
    name: 'Nhà gỗ ấm cúng',
    requiredPoints: 10,
    priceCoins: 1000,
    unlockedSlots: {
      exterior: BASE_EXTERIOR_SLOTS,
      interior: BASE_INTERIOR_SLOTS,
    } satisfies UnlockedSlotsConfig,
  },
  {
    level: 2,
    code: 'house_modern',
    name: 'Nhà phố hiện đại',
    requiredPoints: 60,
    priceCoins: 5000,
    unlockedSlots: {
      exterior: TIER2_EXTERIOR_SLOTS,
      interior: TIER2_INTERIOR_SLOTS,
    } satisfies UnlockedSlotsConfig,
  },
  {
    level: 3,
    code: 'house_villa',
    name: 'Biệt thự sân vườn',
    requiredPoints: 150,
    priceCoins: 15000,
    unlockedSlots: {
      exterior: TIER3_EXTERIOR_SLOTS,
      interior: TIER3_INTERIOR_SLOTS,
    } satisfies UnlockedSlotsConfig,
  },
];

const SHOP_ITEMS: Array<{
  code: string;
  name: string;
  zone: HouseZone;
  category: ShopCategory;
  priceCoins: number;
  isStackable: boolean;
  slotType: string;
  visualValue: string;
}> = [
  // === EXTERIOR: Paint (unique) ===
  { code: 'paint_sky', name: 'Sơn Xanh Da Trời', zone: 'exterior', category: 'paint', priceCoins: 250, isStackable: false, slotType: 'wall', visualValue: '#BAE6FD' },
  { code: 'paint_butter', name: 'Sơn Vàng Kem', zone: 'exterior', category: 'paint', priceCoins: 250, isStackable: false, slotType: 'wall', visualValue: '#FEF08A' },
  { code: 'paint_mint', name: 'Sơn Xanh Bạc Hà', zone: 'exterior', category: 'paint', priceCoins: 350, isStackable: false, slotType: 'wall', visualValue: '#A7F3D0' },
  { code: 'paint_terracotta', name: 'Sơn Cam Đất Cao Cấp', zone: 'exterior', category: 'paint', priceCoins: 800, isStackable: false, slotType: 'wall', visualValue: '#FDBA74' },
  { code: 'paint_lavender', name: 'Sơn Tím Oải Hương', zone: 'exterior', category: 'paint', priceCoins: 900, isStackable: false, slotType: 'wall', visualValue: '#DDD6FE' },

  // === EXTERIOR: Yard trees & flowers (stackable) ===
  { code: 'flower_bush', name: 'Bụi Hoa Cẩm Tú', zone: 'exterior', category: 'tree', priceCoins: 200, isStackable: true, slotType: 'yard', visualValue: 'flower_bush' },
  { code: 'tree_pine', name: 'Cây Thông Xanh', zone: 'exterior', category: 'tree', priceCoins: 400, isStackable: true, slotType: 'yard', visualValue: 'tree_pine' },
  { code: 'tree_oak', name: 'Cây Sồi Cổ Thụ', zone: 'exterior', category: 'tree', priceCoins: 800, isStackable: true, slotType: 'yard', visualValue: 'tree_oak' },
  { code: 'tree_sakura', name: 'Cây Hoa Anh Đào', zone: 'exterior', category: 'tree', priceCoins: 1400, isStackable: true, slotType: 'yard', visualValue: 'tree_sakura' },

  // === EXTERIOR: Yard decor & water ===
  { code: 'garden_lamp', name: 'Đèn Sân Vườn Cổ Điển', zone: 'exterior', category: 'lighting', priceCoins: 650, isStackable: false, slotType: 'ext_decor', visualValue: 'garden_lamp' },
  { code: 'wooden_bench', name: 'Ghế Gỗ Sân Vườn', zone: 'exterior', category: 'decor', priceCoins: 950, isStackable: false, slotType: 'ext_decor', visualValue: 'wooden_bench' },
  { code: 'pond_koi', name: 'Ao Cá Koi Nhật Bản', zone: 'exterior', category: 'water', priceCoins: 2800, isStackable: false, slotType: 'water_area', visualValue: 'pond_koi' },
  { code: 'rockery_fountain', name: 'Hòn Non Bộ Thác Nước', zone: 'exterior', category: 'water', priceCoins: 3600, isStackable: false, slotType: 'water_area', visualValue: 'rockery_fountain' },

  // === INTERIOR — PHÒNG KHÁCH ===
  { code: 'tv_retro', name: 'Tivi Cổ Điển', zone: 'interior', category: 'furniture', priceCoins: 700, isStackable: false, slotType: 'tv_spot', visualValue: 'tv_retro' },
  { code: 'tv_smart', name: 'Smart TV 4K 65 Inch', zone: 'interior', category: 'furniture', priceCoins: 2200, isStackable: false, slotType: 'tv_spot', visualValue: 'tv_smart' },
  { code: 'table_wood', name: 'Bàn Phòng Khách Gỗ Sồi', zone: 'interior', category: 'furniture', priceCoins: 600, isStackable: false, slotType: 'table_spot', visualValue: 'table_wood' },
  { code: 'table_marble', name: 'Bàn Trà Đá Cẩm Thạch', zone: 'interior', category: 'furniture', priceCoins: 1500, isStackable: false, slotType: 'table_spot', visualValue: 'table_marble' },
  { code: 'curtain_linen', name: 'Rèm Vải Linen Kem', zone: 'interior', category: 'curtain', priceCoins: 300, isStackable: false, slotType: 'window', visualValue: 'curtain_linen' },
  { code: 'curtain_velvet', name: 'Rèm Nhung Xanh Hoàng Gia', zone: 'interior', category: 'curtain', priceCoins: 1100, isStackable: false, slotType: 'window', visualValue: 'curtain_velvet' },
  { code: 'lamp_floor', name: 'Đèn Đứng Ánh Vàng', zone: 'interior', category: 'lighting', priceCoins: 550, isStackable: true, slotType: 'lamp_spot', visualValue: 'lamp_floor' },
  { code: 'lamp_modern', name: 'Đèn Vòm Hiện Đại', zone: 'interior', category: 'lighting', priceCoins: 1200, isStackable: true, slotType: 'lamp_spot', visualValue: 'lamp_modern' },
  { code: 'plant_monstera', name: 'Chậu Cây Monstera', zone: 'interior', category: 'tree', priceCoins: 250, isStackable: true, slotType: 'indoor_plant', visualValue: 'plant_monstera' },
  { code: 'plant_bonsai', name: 'Chậu Bonsai Nghệ Thuật', zone: 'interior', category: 'tree', priceCoins: 900, isStackable: true, slotType: 'indoor_plant', visualValue: 'plant_bonsai' },
  { code: 'wall_painting', name: 'Tranh Phong Cảnh Treo Tường', zone: 'interior', category: 'decor', priceCoins: 850, isStackable: false, slotType: 'wall_decor', visualValue: 'wall_painting' },
  { code: 'wall_clock', name: 'Đồng Hồ Treo Tường Nghệ Thuật', zone: 'interior', category: 'decor', priceCoins: 1300, isStackable: false, slotType: 'wall_decor', visualValue: 'wall_clock' },

  // === INTERIOR — NHÀ BẾP (10 items) ===
  { code: 'kit_counter_wood', name: 'Quầy Bếp Gỗ Ấm Cúng', zone: 'interior', category: 'furniture', priceCoins: 750, isStackable: false, slotType: 'kit_counter_spot', visualValue: 'kit_counter_wood' },
  { code: 'kit_counter_stone', name: 'Quầy Bếp Đá Cao Cấp', zone: 'interior', category: 'furniture', priceCoins: 1800, isStackable: false, slotType: 'kit_counter_spot', visualValue: 'kit_counter_stone' },
  { code: 'kit_fridge_classic', name: 'Tủ Lạnh Cổ Điển', zone: 'interior', category: 'furniture', priceCoins: 650, isStackable: false, slotType: 'kit_fridge_spot', visualValue: 'kit_fridge_classic' },
  { code: 'kit_fridge_modern', name: 'Tủ Lạnh Side-by-Side Inox', zone: 'interior', category: 'furniture', priceCoins: 1900, isStackable: false, slotType: 'kit_fridge_spot', visualValue: 'kit_fridge_modern' },
  { code: 'kit_dining_wood', name: 'Bộ Bàn Ăn Gỗ 4 Ghế', zone: 'interior', category: 'furniture', priceCoins: 800, isStackable: false, slotType: 'kit_dining_spot', visualValue: 'kit_dining_wood' },
  { code: 'kit_dining_marble', name: 'Bộ Bàn Ăn Đá Hiện Đại', zone: 'interior', category: 'furniture', priceCoins: 2100, isStackable: false, slotType: 'kit_dining_spot', visualValue: 'kit_dining_marble' },
  { code: 'kit_spice_rack', name: 'Kệ Gia Vị & Ấm Trà', zone: 'interior', category: 'decor', priceCoins: 350, isStackable: false, slotType: 'kit_coffee_spot', visualValue: 'kit_spice_rack' },
  { code: 'kit_espresso_bar', name: 'Máy Pha Cà Phê Espresso', zone: 'interior', category: 'decor', priceCoins: 1250, isStackable: false, slotType: 'kit_coffee_spot', visualValue: 'kit_espresso_bar' },
  { code: 'kit_lamp_warm', name: 'Đèn Thả Bàn Ăn Ấm', zone: 'interior', category: 'lighting', priceCoins: 500, isStackable: false, slotType: 'kit_lamp_spot', visualValue: 'kit_lamp_warm' },
  { code: 'kit_lamp_chandelier', name: 'Đèn Chùm Bếp Hiện Đại', zone: 'interior', category: 'lighting', priceCoins: 1350, isStackable: false, slotType: 'kit_lamp_spot', visualValue: 'kit_lamp_chandelier' },

  // === INTERIOR — PHÒNG NGỦ (10 items) ===
  { code: 'bed_wood', name: 'Giường Gỗ Ấm Cúng', zone: 'interior', category: 'furniture', priceCoins: 850, isStackable: false, slotType: 'bed_spot', visualValue: 'bed_wood' },
  { code: 'bed_king', name: 'Giường King Hoàng Gia', zone: 'interior', category: 'furniture', priceCoins: 2400, isStackable: false, slotType: 'bed_spot', visualValue: 'bed_king' },
  { code: 'bed_wardrobe_wood', name: 'Tủ Quần Áo Gỗ 2 Cánh', zone: 'interior', category: 'furniture', priceCoins: 700, isStackable: false, slotType: 'wardrobe_spot', visualValue: 'bed_wardrobe_wood' },
  { code: 'bed_wardrobe_glass', name: 'Tủ Cửa Lùa Kính Hiện Đại', zone: 'interior', category: 'furniture', priceCoins: 1850, isStackable: false, slotType: 'wardrobe_spot', visualValue: 'bed_wardrobe_glass' },
  { code: 'bed_desk_simple', name: 'Bàn Học Gỗ Gọn Gàng', zone: 'interior', category: 'furniture', priceCoins: 600, isStackable: false, slotType: 'desk_spot', visualValue: 'bed_desk_simple' },
  { code: 'bed_desk_pro', name: 'Góc Làm Việc Chuyên Nghiệp', zone: 'interior', category: 'furniture', priceCoins: 1600, isStackable: false, slotType: 'desk_spot', visualValue: 'bed_desk_pro' },
  { code: 'bed_lamp_table', name: 'Đèn Ngủ Để Bàn', zone: 'interior', category: 'lighting', priceCoins: 350, isStackable: false, slotType: 'bed_lamp_spot', visualValue: 'bed_lamp_table' },
  { code: 'bed_lamp_crystal', name: 'Đèn Ngủ Pha Lê Cao Cấp', zone: 'interior', category: 'lighting', priceCoins: 1100, isStackable: false, slotType: 'bed_lamp_spot', visualValue: 'bed_lamp_crystal' },
  { code: 'bed_lavender_pot', name: 'Chậu Cây Oải Hương', zone: 'interior', category: 'decor', priceCoins: 400, isStackable: false, slotType: 'bed_decor_spot', visualValue: 'bed_lavender_pot' },
  { code: 'bed_starry_art', name: 'Kệ Sách & Tranh Đêm Sao', zone: 'interior', category: 'decor', priceCoins: 1200, isStackable: false, slotType: 'bed_decor_spot', visualValue: 'bed_starry_art' },

  // === INTERIOR — PHÒNG TẮM (8 items) ===
  { code: 'bath_tub_ceramic', name: 'Bồn Tắm Sứ Trắng', zone: 'interior', category: 'water', priceCoins: 900, isStackable: false, slotType: 'bath_tub_spot', visualValue: 'bath_tub_ceramic' },
  { code: 'bath_tub_jacuzzi', name: 'Bồn Tắm Jacuzzi Cao Cấp', zone: 'interior', category: 'water', priceCoins: 2800, isStackable: false, slotType: 'bath_tub_spot', visualValue: 'bath_tub_jacuzzi' },
  { code: 'bath_vanity_wood', name: 'Lavabo Gỗ & Gương Tròn', zone: 'interior', category: 'furniture', priceCoins: 650, isStackable: false, slotType: 'bath_vanity_spot', visualValue: 'bath_vanity_wood' },
  { code: 'bath_vanity_led', name: 'Lavabo Đá & Gương Đèn LED', zone: 'interior', category: 'lighting', priceCoins: 1650, isStackable: false, slotType: 'bath_vanity_spot', visualValue: 'bath_vanity_led' },
  { code: 'bath_shower_basic', name: 'Vòi Sen Đứng Cơ Bản', zone: 'interior', category: 'water', priceCoins: 550, isStackable: false, slotType: 'bath_shower_spot', visualValue: 'bath_shower_basic' },
  { code: 'bath_shower_glass', name: 'Buồng Tắm Kính Mưa Rơi', zone: 'interior', category: 'water', priceCoins: 1750, isStackable: false, slotType: 'bath_shower_spot', visualValue: 'bath_shower_glass' },
  { code: 'bath_shelf_bamboo', name: 'Kệ Khăn Gỗ Tre', zone: 'interior', category: 'decor', priceCoins: 300, isStackable: false, slotType: 'bath_shelf_spot', visualValue: 'bath_shelf_bamboo' },
  { code: 'bath_shelf_spa', name: 'Kệ Spa Nến Thơm & Cây Xanh', zone: 'interior', category: 'decor', priceCoins: 950, isStackable: false, slotType: 'bath_shelf_spot', visualValue: 'bath_shelf_spa' },
];

async function main() {
  for (const tier of HOUSE_TIERS) {
    await prisma.houseTier.upsert({
      where: { code: tier.code },
      update: {
        level: tier.level,
        name: tier.name,
        requiredPoints: tier.requiredPoints,
        priceCoins: tier.priceCoins,
        unlockedSlots: tier.unlockedSlots as unknown as object,
      },
      create: {
        level: tier.level,
        code: tier.code,
        name: tier.name,
        requiredPoints: tier.requiredPoints,
        priceCoins: tier.priceCoins,
        unlockedSlots: tier.unlockedSlots as unknown as object,
      },
    });
  }

  for (const item of SHOP_ITEMS) {
    await prisma.shopItem.upsert({
      where: { code: item.code },
      update: {
        name: item.name,
        zone: item.zone,
        category: item.category,
        priceCoins: item.priceCoins,
        isStackable: item.isStackable,
        slotType: item.slotType,
        visualValue: item.visualValue,
      },
      create: item,
    });
  }

  console.log(`Seeded ${HOUSE_TIERS.length} house tiers and ${SHOP_ITEMS.length} shop items.`);

  // Seed default Admin account with full coins, all 3 house tiers, and all 53 shop items
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@todohouse.local').trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD || 'Admin123456').trim();
  const adminName = (process.env.ADMIN_NAME || 'Quản trị viên').trim();

  const allTiers = await prisma.houseTier.findMany({ orderBy: { level: 'asc' } });
  const villaTier = allTiers.find((t) => t.code === 'house_villa') ?? allTiers[allTiers.length - 1];
  const allItems = await prisma.shopItem.findMany();

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const adminUser = existingAdmin
    ? await prisma.user.update({
        where: { id: existingAdmin.id },
        data: {
          displayName: adminName,
          passwordHash,
          role: 'admin',
          coins: Math.max(existingAdmin.coins, 999999),
          totalPoints: Math.max(existingAdmin.totalPoints, 999),
          activeHouseId: existingAdmin.activeHouseId ?? villaTier?.id ?? null,
          emailVerifiedAt: existingAdmin.emailVerifiedAt ?? new Date(),
        },
      })
    : await prisma.user.create({
        data: {
          email: adminEmail,
          displayName: adminName,
          passwordHash,
          role: 'admin',
          coins: 999999,
          totalPoints: 999,
          activeHouseId: villaTier?.id ?? null,
          emailVerifiedAt: new Date(),
          emailAlertsEnabled: false,
        },
      });

  for (const tier of allTiers) {
    await prisma.userHouse.upsert({
      where: { userId_houseTierId: { userId: adminUser.id, houseTierId: tier.id } },
      update: {},
      create: { userId: adminUser.id, houseTierId: tier.id },
    });
  }

  for (const item of allItems) {
    const minQty = item.isStackable ? 5 : 1;
    const existingInv = await prisma.userInventory.findUnique({
      where: { userId_itemId: { userId: adminUser.id, itemId: item.id } },
      select: { quantity: true },
    });
    if (!existingInv) {
      await prisma.userInventory.create({
        data: { userId: adminUser.id, itemId: item.id, quantity: minQty },
      });
    } else if (existingInv.quantity < minQty) {
      await prisma.userInventory.update({
        where: { userId_itemId: { userId: adminUser.id, itemId: item.id } },
        data: { quantity: minQty },
      });
    }
  }

  console.log(
    `Seeded admin account (${adminEmail}) with ${allTiers.length} house tiers and ${allItems.length} shop items.`,
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
