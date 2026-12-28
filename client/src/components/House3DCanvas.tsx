import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  DoorOpen,
  Lock,
  Moon,
  MousePointerClick,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type { HouseTierView, PlacedItemView } from '../api/client';
import {
  INTERIOR_SLOT_TRANSFORMS,
  LOCATION_LABELS,
  buildEmptyLand,
  buildEnvironment,
  buildExteriorGround,
  buildExteriorHouse,
  buildInteriorRoom,
  buildItem3D,
  buildSlotMarker,
  getExteriorSlotTransforms,
  getVnClockString,
  inferSlotRoom,
  isVnNightTime,
  tagClickable,
  type DoorAnchor,
  type HitMeta,
  type SceneLocation,
} from './house3dModels';

interface House3DCanvasProps {
  activeHouse: HouseTierView | null;
  location: SceneLocation;
  onChangeLocation: (next: SceneLocation) => void;
  placements: {
    exterior: Record<string, PlacedItemView>;
    interior: Record<string, PlacedItemView>;
  };
  selectedSlotKey: string | null;
  onSelectSlot: (slotKey: string) => void;
  totalPoints: number;
  coins: number;
  onOpenHouseShop: () => void;
  disableKeyboard?: boolean;
}

interface CameraState {
  yaw: number;
  pitch: number;
  radius: number;
  fov: number;
  targetYaw: number;
  targetPitch: number;
  targetRadius: number;
  targetFov: number;
}

function getDefaultCamera(location: SceneLocation, isVilla: boolean): CameraState {
  if (location === 'exterior') {
    const r = isVilla ? 21.5 : 15.5;
    const yaw = isVilla ? 0.42 : 0.35;
    const pitch = isVilla ? 0.36 : 0.34;
    return {
      yaw,
      pitch,
      radius: r,
      fov: 58,
      targetYaw: yaw,
      targetPitch: pitch,
      targetRadius: r,
      targetFov: 58,
    };
  }
  return {
    yaw: 0,
    pitch: -0.1,
    radius: 0,
    fov: 72,
    targetYaw: 0,
    targetPitch: -0.1,
    targetRadius: 0,
    targetFov: 72,
  };
}

function disposeScene(scene: THREE.Scene) {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

export function House3DCanvas({
  activeHouse,
  location,
  onChangeLocation,
  placements,
  selectedSlotKey,
  onSelectSlot,
  totalPoints,
  coins,
  onOpenHouseShop,
  disableKeyboard = false,
}: House3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const doorsMapRef = useRef<Record<string, DoorAnchor>>({});
  const roomCamPosRef = useRef<[number, number, number]>([0, 1.9, 2.35]);

  const isVilla = activeHouse?.code === 'house_villa';
  const isVillaRef = useRef(isVilla);
  isVillaRef.current = isVilla;

  const camStateRef = useRef<CameraState>(getDefaultCamera(location, isVilla));
  const keysDownRef = useRef<Set<string>>(new Set());
  const isPointerLockedRef = useRef(false);
  const disableKeyboardRef = useRef(disableKeyboard);
  disableKeyboardRef.current = disableKeyboard;

  const locationRef = useRef<SceneLocation>(location);
  locationRef.current = location;

  const onSelectSlotRef = useRef(onSelectSlot);
  onSelectSlotRef.current = onSelectSlot;

  const onChangeLocationRef = useRef(onChangeLocation);
  onChangeLocationRef.current = onChangeLocation;

  const transitionRef = useRef<{
    active: boolean;
    startTime: number;
    durationMs: number;
    targetLocation: SceneLocation;
    switched: boolean;
    doorPivot: THREE.Group | null;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    lookTarget: THREE.Vector3;
  } | null>(null);

  const [isNight, setIsNight] = useState(() => isVnNightTime());
  const [vnClock, setVnClock] = useState(() => getVnClockString());
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setIsNight(isVnNightTime(now));
      setVnClock(getVnClockString(now));
    };
    const timer = setInterval(syncClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    camStateRef.current = getDefaultCamera(location, isVilla);
  }, [location, isVilla]);

  const startDoorTransition = useCallback(
    (doorId: string) => {
      if (!activeHouse || transitionRef.current?.active) return;
      const anchor = doorsMapRef.current[doorId];
      if (!anchor) return;

      if (document.pointerLockElement) {
        document.exitPointerLock();
      }

      const cam = cameraRef.current;
      const startPos = cam ? cam.position.clone() : new THREE.Vector3(0, 2, 12);

      setHoverLabel(null);
      setIsTransitioning(true);
      transitionRef.current = {
        active: true,
        startTime: performance.now(),
        durationMs: 850,
        targetLocation: anchor.targetLocation,
        switched: false,
        doorPivot: anchor.pivot,
        startPos,
        endPos: anchor.worldPos.clone(),
        lookTarget: anchor.lookTarget.clone(),
      };
    },
    [activeHouse],
  );

  const startDoorTransitionRef = useRef(startDoorTransition);
  startDoorTransitionRef.current = startDoorTransition;

  const handleResetCamera = useCallback(() => {
    const def = getDefaultCamera(locationRef.current, isVillaRef.current);
    camStateRef.current.targetYaw = def.targetYaw;
    camStateRef.current.targetPitch = def.targetPitch;
    camStateRef.current.targetRadius = def.targetRadius;
    camStateRef.current.targetFov = def.targetFov;
  }, []);

  const handleToggleMouseLook = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    } else if (canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  }, []);

  // Initialize Three.js WebGLRenderer & main animation loop once
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(58, 16 / 10, 0.1, 140);
    camera.rotation.order = 'YXZ';
    cameraRef.current = camera;

    const syncSize = () => {
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 320);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      isPointerLockedRef.current = locked;
      setIsPointerLocked(locked);
      if (locked) setHoverLabel(null);
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onKeyDown = (e: KeyboardEvent) => {
      if (disableKeyboardRef.current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        e.preventDefault();
        keysDownRef.current.add(e.key);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.key);
    };
    const onBlur = () => keysDownRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cs = camStateRef.current;
      if (locationRef.current === 'exterior') {
        const minR = isVillaRef.current ? 12 : 9;
        const maxR = isVillaRef.current ? 34 : 24;
        cs.targetRadius = Math.min(maxR, Math.max(minR, cs.targetRadius + e.deltaY * 0.012));
      } else {
        // Inside rooms: scroll adjusts wide-angle FOV (55° - 85°)
        cs.targetFov = Math.min(85, Math.max(55, cs.targetFov + e.deltaY * 0.025));
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const getHitUnderMouse = (e: MouseEvent): HitMeta | null => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const intersects = raycaster.intersectObjects(scene.children, true);
      for (const hit of intersects) {
        const meta = hit.object.userData?.hit as HitMeta | undefined;
        if (meta) return meta;
      }
      return null;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (transitionRef.current?.active) return;

      if (isPointerLockedRef.current) {
        const cs = camStateRef.current;
        const sensitivity = 0.0028;
        if (locationRef.current === 'exterior') {
          cs.targetYaw -= e.movementX * sensitivity;
          cs.targetPitch = Math.min(1.18, Math.max(0.08, cs.targetPitch + e.movementY * sensitivity));
        } else {
          cs.targetYaw -= e.movementX * sensitivity;
          cs.targetPitch = Math.min(1.12, Math.max(-1.22, cs.targetPitch - e.movementY * sensitivity));
        }
        return;
      }

      const meta = getHitUnderMouse(e);
      if (meta) {
        canvas.style.cursor = 'pointer';
        setHoverLabel(meta.label);
      } else {
        canvas.style.cursor = 'default';
        setHoverLabel(null);
      }
    };

    const onMouseLeave = () => {
      if (!isPointerLockedRef.current) setHoverLabel(null);
    };

    const onCanvasClick = (e: MouseEvent) => {
      if (transitionRef.current?.active) return;

      if (isPointerLockedRef.current) {
        document.exitPointerLock();
        return;
      }

      const meta = getHitUnderMouse(e);
      if (!meta) return;
      if (meta.kind === 'door' && meta.doorId) {
        startDoorTransitionRef.current(meta.doorId);
      } else if (meta.kind === 'slot' && meta.slotKey) {
        onSelectSlotRef.current(meta.slotKey);
      }
    };

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('click', onCanvasClick);

    let animId = 0;
    let lastTs = performance.now();

    const tick = (nowTs: number) => {
      animId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (nowTs - lastTs) / 1000);
      lastTs = nowTs;

      const tr = transitionRef.current;
      if (tr && tr.active) {
        const elapsed = nowTs - tr.startTime;
        const t = Math.min(1, elapsed / tr.durationMs);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

        if (!tr.switched) {
          if (tr.doorPivot) {
            tr.doorPivot.rotation.y = -Math.min(1, eased * 1.45) * 1.45;
          }
          camera.position.lerpVectors(tr.startPos, tr.endPos, eased);
          camera.lookAt(tr.lookTarget);

          if (t >= 0.55) {
            const fadeIn = Math.min(1, (t - 0.55) / 0.23);
            setFadeOpacity(fadeIn);
          }
          if (t >= 0.78) {
            tr.switched = true;
            tr.doorPivot = null;
            onChangeLocationRef.current(tr.targetLocation);
          }
        } else {
          const csNew = camStateRef.current;
          if (Math.abs(camera.fov - csNew.fov) > 0.05) {
            camera.fov = csNew.fov;
            camera.updateProjectionMatrix();
          }
          if (locationRef.current === 'exterior') {
            const targetY = isVillaRef.current ? 2.4 : 1.85;
            const horiz = csNew.radius * Math.cos(csNew.pitch);
            camera.position.set(
              Math.sin(csNew.yaw) * horiz,
              targetY + csNew.radius * Math.sin(csNew.pitch),
              Math.cos(csNew.yaw) * horiz,
            );
            camera.lookAt(0, targetY, 0);
          } else {
            const [cx, cy, cz] = roomCamPosRef.current;
            camera.position.set(cx, cy, cz);
            camera.rotation.y = csNew.yaw;
            camera.rotation.x = csNew.pitch;
            camera.rotation.z = 0;
          }
          const fadeOut = Math.max(0, 1 - (t - 0.78) / 0.22);
          setFadeOpacity(fadeOut);
        }

        if (t >= 1) {
          transitionRef.current = null;
          setFadeOpacity(0);
          setIsTransitioning(false);
        }

        renderer.render(scene, camera);
        return;
      }

      const keys = keysDownRef.current;
      const cs = camStateRef.current;
      const rotSpeed = 1.65 * dt;

      if (locationRef.current === 'exterior') {
        if (keys.has('ArrowLeft')) cs.targetYaw -= rotSpeed;
        if (keys.has('ArrowRight')) cs.targetYaw += rotSpeed;
        if (keys.has('ArrowUp')) cs.targetPitch = Math.min(1.18, cs.targetPitch + rotSpeed * 0.85);
        if (keys.has('ArrowDown')) cs.targetPitch = Math.max(0.08, cs.targetPitch - rotSpeed * 0.85);
      } else {
        if (keys.has('ArrowLeft')) cs.targetYaw += rotSpeed;
        if (keys.has('ArrowRight')) cs.targetYaw -= rotSpeed;
        if (keys.has('ArrowUp')) cs.targetPitch = Math.min(1.12, cs.targetPitch + rotSpeed * 0.8);
        if (keys.has('ArrowDown')) cs.targetPitch = Math.max(-1.22, cs.targetPitch - rotSpeed * 0.8);
      }

      const damp = Math.min(1, dt * 10);
      cs.yaw += (cs.targetYaw - cs.yaw) * damp;
      cs.pitch += (cs.targetPitch - cs.pitch) * damp;
      cs.radius += (cs.targetRadius - cs.radius) * damp;
      cs.fov += (cs.targetFov - cs.fov) * damp;
      if (Math.abs(camera.fov - cs.fov) > 0.05) {
        camera.fov = cs.fov;
        camera.updateProjectionMatrix();
      }

      if (locationRef.current === 'exterior') {
        const targetY = isVillaRef.current ? 2.4 : 1.85;
        const horiz = cs.radius * Math.cos(cs.pitch);
        camera.position.set(
          Math.sin(cs.yaw) * horiz,
          targetY + cs.radius * Math.sin(cs.pitch),
          Math.cos(cs.yaw) * horiz,
        );
        camera.lookAt(0, targetY, 0);
      } else {
        const [cx, cy, cz] = roomCamPosRef.current;
        camera.position.set(cx, cy, cz);
        camera.rotation.y = cs.yaw;
        camera.rotation.x = cs.pitch;
        camera.rotation.z = 0;
      }

      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      canvas.removeEventListener('click', onCanvasClick);
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      disposeScene(scene);
      renderer.dispose();
    };
  }, []);

  // Rebuild 3D Scene contents when house, location, placements, selection, or Day/Night changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    disposeScene(scene);
    scene.clear();
    doorsMapRef.current = {};

    const zone: 'exterior' | 'interior' = location === 'exterior' ? 'exterior' : 'interior';
    const villaMode = activeHouse?.code === 'house_villa';
    buildEnvironment(scene, isNight, zone, villaMode);

    if (!activeHouse || location === 'exterior') {
      scene.add(buildExteriorGround(isNight, villaMode));

      if (!activeHouse) {
        scene.add(buildEmptyLand(isNight));
        return;
      }

      const wallHex = placements.exterior['ext_wall']?.visualValue || '#F8FAFC';
      const house = buildExteriorHouse(activeHouse.code, wallHex, isNight);
      doorsMapRef.current = house.doors;
      scene.add(house.group);

      const extTransforms = getExteriorSlotTransforms(activeHouse.code);
      for (const slot of activeHouse.unlockedSlots.exterior) {
        if (slot.key === 'ext_wall') continue;
        const tf = extTransforms[slot.key];
        if (!tf) continue;

        const placed = placements.exterior[slot.key];
        const isSelected = selectedSlotKey === slot.key;
        const slotGroup = new THREE.Group();
        slotGroup.position.set(...tf.position);
        if (tf.rotationY) slotGroup.rotation.y = tf.rotationY;

        const marker = buildSlotMarker(tf.markerRadius ?? 1.0, isSelected, !placed, false, false);
        slotGroup.add(marker);

        if (placed) {
          slotGroup.add(buildItem3D(placed.code, isNight));
        }

        tagClickable(slotGroup, {
          kind: 'slot',
          slotKey: slot.key,
          label: placed ? `${slot.label}: ${placed.name}` : `${slot.label} (Trống — Nhấn để đặt đồ)`,
        });
        scene.add(slotGroup);
      }
    } else {
      const roomBuild = buildInteriorRoom(location, activeHouse.code, isNight);
      doorsMapRef.current = roomBuild.doors;
      roomCamPosRef.current = roomBuild.cameraPos;
      scene.add(roomBuild.group);

      for (const slot of activeHouse.unlockedSlots.interior) {
        if (inferSlotRoom(slot.key, slot.room) !== location) continue;
        const tf = INTERIOR_SLOT_TRANSFORMS[slot.key];
        if (!tf) continue;

        const placed = placements.interior[slot.key];
        const isSelected = selectedSlotKey === slot.key;
        const slotGroup = new THREE.Group();
        slotGroup.position.set(...tf.position);
        if (tf.rotationY) slotGroup.rotation.y = tf.rotationY;

        const marker = buildSlotMarker(
          tf.markerRadius ?? 0.9,
          isSelected,
          !placed,
          Boolean(tf.isWallMounted),
          Boolean(tf.isCeilingMounted),
        );
        slotGroup.add(marker);

        if (placed) {
          slotGroup.add(buildItem3D(placed.code, isNight));
        }

        tagClickable(slotGroup, {
          kind: 'slot',
          slotKey: slot.key,
          label: placed ? `${slot.label}: ${placed.name}` : `${slot.label} (Trống — Nhấn để đặt đồ)`,
        });
        scene.add(slotGroup);
      }
    }
  }, [activeHouse, location, placements, selectedSlotKey, isNight]);

  const ptPct = Math.min(100, Math.round((totalPoints / 10) * 100));
  const coinPct = Math.min(100, Math.round((coins / 1000) * 100));

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div
        ref={containerRef}
        className="relative h-[440px] w-full select-none overflow-hidden sm:h-[520px]"
      >
        <canvas
          ref={canvasRef}
          aria-label={
            activeHouse
              ? `Khung cảnh 3D ${LOCATION_LABELS[location]} ${activeHouse.name}`
              : 'Khung cảnh 3D mảnh đất trống'
          }
          className="block h-full w-full"
        />

        {/* Smooth Door Transition Fade Curtain */}
        <div
          className="pointer-events-none absolute inset-0 bg-slate-950 transition-opacity duration-200"
          style={{ opacity: fadeOpacity }}
        />

        {/* Top-Left HUD: Real-time VN Clock, Current Room & Arrow Keys Hint */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
            {isNight ? (
              <Moon className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>
              {vnClock} VN • {isNight ? 'Ban đêm' : 'Ban ngày'}
              {activeHouse ? ` • ${LOCATION_LABELS[location]}` : ''}
            </span>
          </div>
          <div className="hidden rounded-lg bg-slate-900/60 px-2.5 py-1 text-[11px] text-white/90 backdrop-blur-sm sm:block">
            {location === 'exterior'
              ? 'Phím mũi tên ← ↑ ↓ → để xoay • Cuộn chuột để Zoom'
              : 'Phím ← ↑ ↓ → xoay 360° • Cuộn chuột chỉnh góc nhìn • Click cửa 3D chuyển phòng'}
          </div>
        </div>

        {/* Top-Right HUD: Reset Camera + Pointer-Lock Mouse Look Toggle */}
        <div className="absolute right-3 top-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetCamera}
            title="Đưa camera về góc nhìn mặc định"
            className="inline-flex items-center gap-1 rounded-xl bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-sm transition hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Góc nhìn mặc định</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMouseLook}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-sm transition ${isPointerLocked
              ? 'bg-amber-500 text-white ring-2 ring-amber-300'
              : 'bg-teal-700/95 text-white hover:bg-teal-800'
              }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span>{isPointerLocked ? 'Đang xoay chuột' : 'Xoay bằng chuột'}</span>
          </button>
        </div>

        {/* Pointer Lock Active Crosshair & Exit Hint */}
        {isPointerLocked && (
          <>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="h-2 w-2 rounded-full bg-white/90 ring-2 ring-slate-900/60" />
            </div>
            <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-full bg-amber-600/95 px-4 py-1.5 text-xs font-semibold text-white shadow-md">
              Di chuột để xoay 360° • Click chuột lần nữa hoặc nhấn Esc để tắt
            </div>
          </>
        )}

        {/* Hover Tooltip (shows room door destination or slot name) */}
        {!isPointerLocked && hoverLabel && !isTransitioning && (
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-slate-900/85 px-3.5 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-sm ${location === 'exterior' ? 'bottom-16' : 'bottom-4'
              }`}
          >
            {hoverLabel}
          </div>
        )}

        {/* Bottom-Center Door Button ONLY on Exterior (inside rooms use 3D wall doors exclusively!) */}
        {location === 'exterior' && (
          <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2">
            {activeHouse ? (
              <button
                type="button"
                disabled={isTransitioning}
                onClick={() => startDoorTransition('front_door')}
                className="inline-flex items-center gap-2 rounded-full bg-teal-700/95 px-5 py-2 text-sm font-bold text-white shadow-lg ring-2 ring-white/80 backdrop-blur-sm transition hover:bg-teal-800 disabled:opacity-60"
              >
                <DoorOpen className="h-4 w-4" />
                <span>Mở cửa vào nhà</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                title="Cần mua Nhà Cấp 1 để mở khóa"
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-slate-800/75 px-4 py-2 text-xs font-semibold text-white/85 backdrop-blur-sm"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Mở cửa vào nhà (Cần Nhà Cấp 1)</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty Land Progress Footer */}
      {!activeHouse && (
        <div className="border-t border-stone-200 bg-stone-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Tiến độ mở khóa Nhà gỗ ấm cúng (Cấp 1)</span>
              <span>
                {totalPoints}/10 điểm • {coins.toLocaleString('vi-VN')}/1,000 coin
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                <div className="h-full bg-teal-600" style={{ width: `${ptPct}%` }} />
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                <div className="h-full bg-amber-500" style={{ width: `${coinPct}%` }} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenHouseShop}
            className="mt-3 w-full rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 sm:mt-0 sm:w-auto"
          >
            Xem 3 Cấp độ Nhà
          </button>
        </div>
      )}
    </div>
  );
}
