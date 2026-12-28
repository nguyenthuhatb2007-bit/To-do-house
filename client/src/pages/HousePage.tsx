import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Layers,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ApiError,
  api,
  type HouseStateResponse,
  type InteriorRoom,
  type ShopItemView,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { House3DCanvas } from '../components/House3DCanvas';
import {
  LOCATION_LABELS,
  inferItemRoom,
  type SceneLocation,
} from '../components/house3dModels';

const ROOM_FILTER_OPTIONS: Array<{ id: 'all' | InteriorRoom; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'living', label: 'Phòng khách' },
  { id: 'kitchen', label: 'Nhà bếp' },
  { id: 'bedroom', label: 'Phòng ngủ' },
  { id: 'bathroom', label: 'Phòng tắm' },
];

export function HousePage() {
  const { patchLocalUser } = useAuth();
  const [houseData, setHouseData] = useState<HouseStateResponse | null>(null);
  const [shopItems, setShopItems] = useState<ShopItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<SceneLocation>('exterior');
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopZoneTab, setShopZoneTab] = useState<'houses' | 'exterior' | 'interior'>('exterior');
  const [shopRoomFilter, setShopRoomFilter] = useState<'all' | InteriorRoom>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // Floating toast ONLY for purchases, house switch, or errors — NEVER for placing/removing decor
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const zone: 'exterior' | 'interior' = location === 'exterior' ? 'exterior' : 'interior';

  const loadAll = useCallback(async () => {
    try {
      const [h, s] = await Promise.all([api.house.get(), api.shop.list()]);
      setHouseData(h);
      setShopItems(s.items);
      patchLocalUser({
        coins: h.coins,
        totalPoints: h.totalPoints,
        activeHouseId: h.activeHouse?.id ?? null,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Không thể tải dữ liệu ngôi nhà.',
      });
    } finally {
      setLoading(false);
    }
  }, [patchLocalUser]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!shopOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setShopOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shopOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const activeSlots = useMemo(() => {
    if (!houseData?.activeHouse) return [];
    return houseData.activeHouse.unlockedSlots[zone];
  }, [houseData, zone]);

  const selectedSlotDef = useMemo(
    () => activeSlots.find((s) => s.key === selectedSlotKey) ?? null,
    [activeSlots, selectedSlotKey],
  );

  const compatibleOwnedItems = useMemo(() => {
    if (!houseData || !selectedSlotDef) return [];
    return houseData.inventory.filter(
      (i) => i.zone === zone && i.slotType === selectedSlotDef.slotType,
    );
  }, [houseData, selectedSlotDef, zone]);

  const filteredShopItems = useMemo(() => {
    if (shopZoneTab === 'houses') return [];
    return shopItems.filter((item) => {
      if (item.zone !== shopZoneTab) return false;
      if (shopZoneTab === 'interior' && shopRoomFilter !== 'all') {
        return inferItemRoom(item.slotType) === shopRoomFilter;
      }
      return true;
    });
  }, [shopItems, shopZoneTab, shopRoomFilter]);

  function openShopForCurrentContext() {
    if (!houseData?.activeHouse) {
      setShopZoneTab('houses');
    } else if (location === 'exterior') {
      setShopZoneTab('exterior');
    } else {
      setShopZoneTab('interior');
      setShopRoomFilter(location);
    }
    setShopOpen(true);
  }

  async function handleBuyHouse(tierId: number) {
    setBusyKey(`house-${tierId}`);
    try {
      const res = await api.house.buyTier(tierId);
      setToast({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Mua nhà thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSwitchHouse(tierId: number) {
    setBusyKey(`switch-${tierId}`);
    try {
      const res = await api.house.setActive(tierId);
      setSelectedSlotKey(null);
      setToast({
        type: 'ok',
        text:
          res.unplacedCount > 0
            ? `${res.message} (${res.unplacedCount} vật phẩm ở slot không hỗ trợ đã được cất lại vào kho).`
            : res.message,
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Đổi nhà thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleBuyItem(itemId: number) {
    setBusyKey(`item-${itemId}`);
    try {
      const res = await api.shop.buy(itemId);
      setToast({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Mua vật phẩm thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  // Placing or removing decorative items updates silently in 3D without showing any log banner
  async function handlePlaceItem(slotKey: string, itemId: number | null) {
    setBusyKey(`place-${slotKey}`);
    try {
      await api.house.setPlacement({ zone, slotKey, itemId });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Không thể cập nhật vị trí trang trí.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  if (loading || !houseData) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="h-96 animate-pulse rounded-2xl bg-stone-200" />
      </div>
    );
  }

  const hasHouse = houseData.activeHouse !== null;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      {/* Header & Shop Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {houseData.activeHouse
              ? `${houseData.activeHouse.name} — ${LOCATION_LABELS[location]}`
              : 'Mảnh đất của bạn'}
          </h1>
          <p className="text-sm text-slate-600">
            {hasHouse
              ? location === 'exterior'
                ? 'Dùng 4 phím mũi tên hoặc nút Xoay bằng chuột để ngắm nhà 3D. Nhấn trực tiếp vào tường, vật phẩm hoặc vòng sáng để trang trí.'
                : 'Xoay camera 360° tìm cánh cửa 3D trên tường để chuyển sang các phòng khác hoặc ra sân. Nhấn vào vật phẩm/vòng sáng để trang trí.'
              : 'Hoàn thành công việc để tích lũy 10 điểm & 1,000 coin mua Nhà Cấp 1.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openShopForCurrentContext}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Cửa hàng</span>
        </button>
      </div>

      {/* Main Grid: 3D House Canvas + Slot Decorator / House Tiers */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <House3DCanvas
            activeHouse={houseData.activeHouse}
            location={location}
            onChangeLocation={(next) => {
              setLocation(next);
              setSelectedSlotKey(null);
            }}
            placements={houseData.placements}
            selectedSlotKey={selectedSlotKey}
            onSelectSlot={setSelectedSlotKey}
            totalPoints={houseData.totalPoints}
            coins={houseData.coins}
            onOpenHouseShop={() => {
              setShopZoneTab('houses');
              setShopOpen(true);
            }}
            disableKeyboard={shopOpen}
          />
        </div>

        {/* Right Panel: Selected Slot Decorator OR House Tiers Overview */}
        <div className="space-y-4">
          {hasHouse && selectedSlotDef ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                    Đang chọn vị trí
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">{selectedSlotDef.label}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSlotKey(null)}
                  aria-label="Đóng chọn vị trí"
                  className="rounded-lg p-1 text-slate-400 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {houseData.placements[zone][selectedSlotDef.key] && (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-teal-50 p-3 text-xs">
                  <div>
                    <div className="text-slate-500">Đang đặt:</div>
                    <div className="font-bold text-teal-900">
                      {houseData.placements[zone][selectedSlotDef.key].name}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `place-${selectedSlotDef.key}`}
                    onClick={() => handlePlaceItem(selectedSlotDef.key, null)}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                  >
                    Tháo ra
                  </button>
                </div>
              )}

              <div className="mt-4 space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  Vật phẩm phù hợp trong kho ({compatibleOwnedItems.length})
                </div>

                {compatibleOwnedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-200 p-4 text-center text-xs text-slate-500">
                    Bạn chưa có vật phẩm nào cho vị trí này.
                    <button
                      type="button"
                      onClick={openShopForCurrentContext}
                      className="mt-2 block w-full rounded-lg bg-amber-600 py-1.5 font-semibold text-white hover:bg-amber-700"
                    >
                      Mở Cửa hàng mua ngay
                    </button>
                  </div>
                ) : (
                  compatibleOwnedItems.map((inv) => {
                    const isHere =
                      houseData.placements[zone][selectedSlotDef.key]?.itemId === inv.itemId;
                    const canPlace = isHere || inv.availableCount > 0;
                    return (
                      <div
                        key={inv.itemId}
                        className="flex items-center justify-between rounded-xl border border-stone-200 p-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          {inv.category === 'paint' ? (
                            <span
                              className="h-7 w-7 rounded-full border border-stone-300"
                              style={{ backgroundColor: inv.visualValue }}
                            />
                          ) : (
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-teal-700">
                              <Layers className="h-4 w-4" />
                            </span>
                          )}
                          <div>
                            <div className="text-sm font-semibold text-slate-800">{inv.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {inv.isStackable
                                ? `Sẵn đặt: ${inv.availableCount}/${inv.quantity}`
                                : inv.placedCount > 0
                                  ? 'Đang sử dụng'
                                  : 'Sẵn trong kho'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canPlace || isHere || busyKey === `place-${selectedSlotDef.key}`}
                          onClick={() => handlePlaceItem(selectedSlotDef.key, inv.itemId)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            isHere
                              ? 'bg-emerald-100 text-emerald-800'
                              : canPlace
                                ? 'bg-teal-700 text-white hover:bg-teal-800'
                                : 'bg-stone-100 text-stone-400'
                          }`}
                        >
                          {isHere ? 'Đang đặt' : canPlace ? 'Đặt vào' : 'Hết số lượng'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">3 Cấp độ Ngôi nhà</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Điểm tích lũy mở khóa cấp nhà • Coin dùng để mua nhà &amp; đồ trang trí.
              </p>

              <div className="mt-4 space-y-3">
                {houseData.tiers.map((tier) => (
                  <div
                    key={tier.id}
                    className={`rounded-xl border p-3.5 ${
                      tier.isActive
                        ? 'border-teal-500 bg-teal-50/50'
                        : 'border-stone-200 bg-stone-50/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase text-teal-700">
                          Cấp {tier.level}
                        </div>
                        <div className="text-sm font-bold text-slate-900">{tier.name}</div>
                      </div>
                      {tier.isActive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                          <Check className="h-3 w-3" /> Đang ở
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                        Mở ở {tier.requiredPoints}đ
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <Coins className="h-3.5 w-3.5 text-amber-600" />
                        {tier.priceCoins.toLocaleString('vi-VN')} coin
                      </span>
                    </div>

                    <div className="mt-3">
                      {tier.owned ? (
                        !tier.isActive && (
                          <button
                            type="button"
                            disabled={busyKey === `switch-${tier.id}`}
                            onClick={() => handleSwitchHouse(tier.id)}
                            className="w-full rounded-lg border border-teal-600 bg-white py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                          >
                            Chuyển sang nhà này
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={
                            !tier.pointsUnlocked || !tier.canAfford || busyKey === `house-${tier.id}`
                          }
                          onClick={() => handleBuyHouse(tier.id)}
                          className="w-full rounded-lg bg-teal-700 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
                        >
                          {!tier.pointsUnlocked
                            ? `Cần thêm ${tier.requiredPoints - houseData.totalPoints} điểm`
                            : !tier.canAfford
                              ? `Thiếu ${(tier.priceCoins - houseData.coins).toLocaleString('vi-VN')} coin`
                              : `Mua ngay (${tier.priceCoins.toLocaleString('vi-VN')} coin)`}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shop Drawer Modal */}
      {shopOpen && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex justify-end bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setShopOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cửa hàng Nhà và Vật phẩm"
            className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Cửa hàng Xây nhà</h2>
                <p className="text-xs text-slate-500">
                  Số dư hiện tại:{' '}
                  <strong className="text-amber-700">
                    {houseData.coins.toLocaleString('vi-VN')} coin
                  </strong>{' '}
                  • <strong className="text-teal-700">{houseData.totalPoints} điểm</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                aria-label="Đóng cửa hàng"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Main Zone Tabs */}
            <div className="flex gap-1 border-b border-stone-200 bg-stone-50 px-5 py-2.5">
              {(
                [
                  { id: 'houses', label: 'Mua Nhà (3 Cấp)' },
                  { id: 'exterior', label: 'Bên ngoài' },
                  { id: 'interior', label: 'Bên trong (4 Phòng)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShopZoneTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    shopZoneTab === tab.id
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-stone-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Room Filter Sub-tabs when viewing Interior */}
            {shopZoneTab === 'interior' && (
              <div className="flex flex-wrap gap-1 border-b border-stone-200 bg-white px-5 py-2">
                {ROOM_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setShopRoomFilter(opt.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      shopRoomFilter === opt.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {shopZoneTab === 'houses' ? (
                <div className="space-y-3">
                  {houseData.tiers.map((tier) => (
                    <div key={tier.id} className="rounded-xl border border-stone-200 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-teal-700">Cấp {tier.level}</div>
                          <div className="text-base font-bold text-slate-900">{tier.name}</div>
                        </div>
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                          {tier.priceCoins.toLocaleString('vi-VN')} coin
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Mở khóa ở {tier.requiredPoints} điểm • {tier.unlockedSlots.exterior.length} vị
                        trí ngoài trời &amp; {tier.unlockedSlots.interior.length} vị trí trong 4 phòng.
                      </p>
                      <div className="mt-3">
                        {tier.owned ? (
                          <button
                            type="button"
                            disabled={tier.isActive || busyKey === `switch-${tier.id}`}
                            onClick={() => handleSwitchHouse(tier.id)}
                            className="w-full rounded-lg border border-teal-600 py-2 text-xs font-semibold text-teal-800 disabled:bg-teal-50"
                          >
                            {tier.isActive ? 'Đang ở ngôi nhà này' : 'Chuyển sang nhà này'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              !tier.pointsUnlocked ||
                              !tier.canAfford ||
                              busyKey === `house-${tier.id}`
                            }
                            onClick={() => handleBuyHouse(tier.id)}
                            className="w-full rounded-lg bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-500"
                          >
                            {!tier.pointsUnlocked
                              ? `Cần đạt ${tier.requiredPoints} điểm`
                              : !tier.canAfford
                                ? 'Chưa đủ coin'
                                : 'Mua ngôi nhà này'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {!hasHouse && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Bạn cần mua <strong>Nhà Cấp 1 (Nhà gỗ ấm cúng)</strong> trước khi mở khóa mua
                      vật phẩm trang trí.
                    </div>
                  )}

                  {filteredShopItems.map((item) => {
                    const canAfford = houseData.coins >= item.priceCoins;
                    const disabled =
                      !hasHouse ||
                      !item.canBuyMore ||
                      !canAfford ||
                      busyKey === `item-${item.id}`;
                    const roomLabel =
                      item.zone === 'interior'
                        ? LOCATION_LABELS[inferItemRoom(item.slotType)]
                        : null;

                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          {item.category === 'paint' ? (
                            <span
                              className="h-9 w-9 shrink-0 rounded-full border border-stone-300 shadow-inner"
                              style={{ backgroundColor: item.visualValue }}
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                              <Layers className="h-5 w-5" />
                            </span>
                          )}
                          <div>
                            <div className="text-sm font-bold text-slate-900">{item.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span className="font-semibold text-amber-700">
                                {item.priceCoins.toLocaleString('vi-VN')} coin
                              </span>
                              {roomLabel && (
                                <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-800">
                                  {roomLabel}
                                </span>
                              )}
                              {item.isStackable && (
                                <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  Mua nhiều được
                                </span>
                              )}
                              {item.ownedQuantity > 0 && (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Đang có: {item.ownedQuantity}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleBuyItem(item.id)}
                          className="shrink-0 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
                        >
                          {!item.canBuyMore
                            ? 'Đã sở hữu'
                            : item.ownedQuantity > 0
                              ? 'Mua thêm'
                              : 'Mua'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Non-shifting Floating Toast (only for purchases, house switch, or errors) */}
      {toast && (
        <div
          role="status"
          className={`animate-fade-up fixed bottom-5 right-5 z-50 !mt-0 flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.type === 'err' ? 'bg-red-700' : 'bg-teal-800'
          }`}
        >
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="text-white/75 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
