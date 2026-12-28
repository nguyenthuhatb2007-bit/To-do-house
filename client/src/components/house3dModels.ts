import * as THREE from 'three';
import type { InteriorRoom } from '../api/client';

export type SceneLocation = 'exterior' | InteriorRoom;

export const LOCATION_LABELS: Record<SceneLocation, string> = {
  exterior: 'Ngoài sân',
  living: 'Phòng khách',
  kitchen: 'Nhà bếp',
  bedroom: 'Phòng ngủ',
  bathroom: 'Phòng tắm',
};

export function inferItemRoom(slotType: string): InteriorRoom {
  if (slotType.startsWith('kit_')) return 'kitchen';
  if (
    slotType.startsWith('bed_') ||
    slotType === 'wardrobe_spot' ||
    slotType === 'desk_spot'
  ) {
    return 'bedroom';
  }
  if (slotType.startsWith('bath_')) return 'bathroom';
  return 'living';
}

export function inferSlotRoom(slotKey: string, explicitRoom?: InteriorRoom): InteriorRoom {
  if (explicitRoom) return explicitRoom;
  if (slotKey.startsWith('kit_')) return 'kitchen';
  if (slotKey.startsWith('bed_')) return 'bedroom';
  if (slotKey.startsWith('bath_')) return 'bathroom';
  return 'living';
}

export interface HitMeta {
  kind: 'slot' | 'door';
  slotKey?: string;
  doorId?: string;
  targetLocation?: SceneLocation;
  label: string;
}

export interface DoorAnchor {
  pivot: THREE.Group;
  worldPos: THREE.Vector3;
  lookTarget: THREE.Vector3;
  targetLocation: SceneLocation;
}

export function isVnNightTime(now: Date = new Date()): boolean {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  return hour >= 19 || hour < 5;
}

export function getVnClockString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
}

export function tagClickable(root: THREE.Object3D, hit: HitMeta): void {
  root.userData.hit = hit;
  root.traverse((child) => {
    child.userData.hit = hit;
  });
}

function makeMat(
  color: string | number,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: string | number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  } = {},
) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.05,
    ...(opts.emissive !== undefined ? { emissive: new THREE.Color(opts.emissive) } : {}),
    ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
    ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 0.85 } : {}),
    ...(opts.side !== undefined ? { side: opts.side } : {}),
  });
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export interface SlotTransform3D {
  position: [number, number, number];
  rotationY?: number;
  markerRadius?: number;
  isWallMounted?: boolean;
  isCeilingMounted?: boolean;
}

export const EXTERIOR_SLOT_TRANSFORMS: Record<string, SlotTransform3D> = {
  ext_yard_1: { position: [-6.0, 0, 1.5], markerRadius: 1.15 },
  ext_yard_2: { position: [6.0, 0, 1.5], markerRadius: 1.15 },
  ext_yard_3: { position: [-5.5, 0, 5.4], markerRadius: 1.05 },
  ext_decor_1: { position: [3.2, 0, 5.2], rotationY: -0.3, markerRadius: 1.05 },
  ext_yard_4: { position: [6.2, 0, 5.5], markerRadius: 1.05 },
  ext_water: { position: [-2.8, 0, 6.2], markerRadius: 1.65 },
};

const VILLA_EXTERIOR_SLOT_TRANSFORMS: Record<string, SlotTransform3D> = {
  ext_yard_1: { position: [-9.8, 0, 1.4], markerRadius: 1.35 },
  ext_yard_2: { position: [9.8, 0, 1.6], markerRadius: 1.35 },
  ext_yard_3: { position: [-8.6, 0, 7.6], markerRadius: 1.2 },
  ext_decor_1: { position: [5.4, 0, 7.5], rotationY: -0.28, markerRadius: 1.2 },
  ext_yard_4: { position: [9.5, 0, 7.4], markerRadius: 1.2 },
  ext_water: { position: [-3.8, 0, 8.6], markerRadius: 1.85 },
};

export function getExteriorSlotTransforms(houseCode?: string | null): Record<string, SlotTransform3D> {
  return houseCode === 'house_villa' ? VILLA_EXTERIOR_SLOT_TRANSFORMS : EXTERIOR_SLOT_TRANSFORMS;
}

export const INTERIOR_SLOT_TRANSFORMS: Record<string, SlotTransform3D> = {
  // === Phòng khách (15.4 x 13.8 x 5.6) ===
  int_curtain: { position: [0, 2.88, -6.72], rotationY: 0, markerRadius: 1.25, isWallMounted: true },
  int_tv: { position: [6.95, 0, -1.55], rotationY: -Math.PI / 2, markerRadius: 1.25 },
  int_table: { position: [0, 0, -1.35], rotationY: 0, markerRadius: 1.3 },
  int_lamp_1: { position: [-6.35, 0, -5.2], rotationY: 0.45, markerRadius: 0.85 },
  int_plant_1: { position: [6.2, 0, -5.25], rotationY: -0.35, markerRadius: 0.85 },
  int_decor_1: { position: [-7.58, 2.85, -1.65], rotationY: Math.PI / 2, markerRadius: 1.05, isWallMounted: true },
  int_lamp_2: { position: [6.25, 0, 5.55], rotationY: -2.4, markerRadius: 0.85 },
  int_plant_2: { position: [-6.25, 0, 5.55], rotationY: 0.6, markerRadius: 0.85 },

  // === Nhà bếp (14.0 x 12.6 x 5.4) ===
  kit_counter: { position: [-1.35, 0, -5.5], rotationY: 0, markerRadius: 1.45 },
  kit_fridge: { position: [4.4, 0, -5.5], rotationY: 0, markerRadius: 1.05 },
  kit_dining: { position: [0.55, 0, -0.3], rotationY: 0, markerRadius: 1.55 },
  kit_coffee: { position: [-6.1, 0, -0.9], rotationY: Math.PI / 2, markerRadius: 1.05 },
  kit_lamp: { position: [0.55, 4.35, -0.3], rotationY: 0, markerRadius: 0.85, isCeilingMounted: true },

  // === Phòng ngủ (14.0 x 12.6 x 5.4) ===
  bed_main: { position: [0, 0, -3.75], rotationY: 0, markerRadius: 1.65 },
  bed_wardrobe: { position: [6.1, 0, -1.5], rotationY: -Math.PI / 2, markerRadius: 1.2 },
  bed_desk: { position: [-6.05, 0, 0.25], rotationY: Math.PI / 2, markerRadius: 1.2 },
  bed_lamp: { position: [-3.2, 0, -5.25], rotationY: 0.2, markerRadius: 0.78 },
  bed_decor: { position: [3.3, 0, -5.25], rotationY: -0.25, markerRadius: 0.85 },

  // === Phòng tắm (11.8 x 11.2 x 5.0) ===
  bath_tub: { position: [-2.5, 0, -3.85], rotationY: 0, markerRadius: 1.35 },
  bath_shower: { position: [3.2, 0, -3.85], rotationY: 0, markerRadius: 1.15 },
  bath_vanity: { position: [-5.0, 0, 0.75], rotationY: Math.PI / 2, markerRadius: 1.05 },
  bath_shelf: { position: [5.0, 0, 0.95], rotationY: -Math.PI / 2, markerRadius: 0.95 },
};

/** Build sky, stars/sun/moon, and global lighting according to VN Day/Night */
export function buildEnvironment(
  scene: THREE.Scene,
  isNight: boolean,
  zone: 'exterior' | 'interior',
  isVilla = false,
) {
  const skyColor = isNight ? '#0b1530' : '#8fd3fe';
  scene.background = new THREE.Color(skyColor);
  scene.fog =
    zone === 'exterior'
      ? new THREE.Fog(skyColor, isVilla ? 36 : 26, isVilla ? 92 : 70)
      : new THREE.Fog(isNight ? '#111827' : '#e2e8f0', 24, 56);

  if (zone === 'exterior') {
    const hemi = new THREE.HemisphereLight(
      isNight ? '#64748b' : '#e0f2fe',
      isNight ? '#1e293b' : '#4d7c0f',
      isNight ? 0.55 : 0.95,
    );
    scene.add(hemi);

    const sunOrMoon = new THREE.DirectionalLight(
      isNight ? '#93c5fd' : '#fff7ed',
      isNight ? 0.6 : 1.55,
    );
    sunOrMoon.position.set(isNight ? -16 : 18, 26, isNight ? -12 : 16);
    sunOrMoon.castShadow = true;
    sunOrMoon.shadow.mapSize.width = 1024;
    sunOrMoon.shadow.mapSize.height = 1024;
    sunOrMoon.shadow.camera.near = 2;
    sunOrMoon.shadow.camera.far = 70;
    const shadowBound = isVilla ? 23 : 16;
    sunOrMoon.shadow.camera.left = -shadowBound;
    sunOrMoon.shadow.camera.right = shadowBound;
    sunOrMoon.shadow.camera.top = shadowBound;
    sunOrMoon.shadow.camera.bottom = -shadowBound;
    sunOrMoon.shadow.bias = -0.0005;
    scene.add(sunOrMoon);

    if (isNight) {
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 20, 20),
        new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
      );
      moon.position.set(-22, 23, -24);
      scene.add(moon);

      const starCount = 240;
      const positions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.42;
        const r = 42 + Math.random() * 10;
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = 8 + r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: '#f8fafc', size: 0.35, sizeAttenuation: true }),
      );
      scene.add(stars);
    } else {
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(1.9, 20, 20),
        new THREE.MeshBasicMaterial({ color: '#fde047' }),
      );
      sun.position.set(22, 24, -20);
      scene.add(sun);

      const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
      const cloudCoords: Array<[number, number, number, number]> = [
        [-14, 15, -18, 1.1],
        [9, 17, -22, 1.3],
        [-22, 13, 6, 0.9],
        [20, 14, 8, 1.0],
      ];
      for (const [cx, cy, cz, scale] of cloudCoords) {
        const cloud = new THREE.Group();
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 10), cloudMat);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), cloudMat);
        b2.position.set(1.3, -0.2, 0.2);
        const b3 = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 10), cloudMat);
        b3.position.set(-1.2, -0.25, -0.1);
        cloud.add(b1, b2, b3);
        cloud.position.set(cx, cy, cz);
        cloud.scale.setScalar(scale);
        scene.add(cloud);
      }
    }
  } else {
    const ambient = new THREE.AmbientLight(
      isNight ? '#475569' : '#fffbeb',
      isNight ? 0.72 : 0.98,
    );
    scene.add(ambient);

    // Subtle upward bounce light so interior ceilings don't look pitch-black at night
    const roomHemi = new THREE.HemisphereLight(
      isNight ? '#94a3b8' : '#ffffff',
      isNight ? '#fde68a' : '#fef3c7',
      isNight ? 0.5 : 0.35,
    );
    scene.add(roomHemi);

    const ceilingLight = new THREE.PointLight(
      isNight ? '#fde68a' : '#ffffff',
      isNight ? 14 : 28,
      28,
      1.4,
    );
    ceilingLight.position.set(0, 4.95, 0);
    ceilingLight.castShadow = true;
    ceilingLight.shadow.mapSize.width = 512;
    ceilingLight.shadow.mapSize.height = 512;
    scene.add(ceilingLight);

    if (!isNight) {
      const windowLight = new THREE.DirectionalLight('#fef9c3', 0.85);
      windowLight.position.set(1, 5, -9);
      scene.add(windowLight);
    }
  }
}

export function buildExteriorGround(isNight: boolean, isVilla = false): THREE.Group {
  const group = new THREE.Group();
  const scale = isVilla ? 1.42 : 1;

  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(28 * scale, 30 * scale, 1.2, 48),
    makeMat(isNight ? '#1b4332' : '#65a30d', { roughness: 0.95 }),
  );
  ground.position.y = -0.6;
  ground.receiveShadow = true;
  group.add(ground);

  const lawn = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5 * scale, 11.8 * scale, 0.08, 48),
    makeMat(isNight ? '#2d6a4f' : '#84cc16', { roughness: 0.92 }),
  );
  lawn.position.y = 0.01;
  lawn.receiveShadow = true;
  group.add(lawn);

  const pathMat = makeMat(isNight ? '#94a3b8' : '#e7e5e4', { roughness: 0.85 });
  const pathCount = isVilla ? 7 : 6;
  const pathStartZ = isVilla ? 4.9 : 3.3;
  const pathX = isVilla ? -1.4 : 0;
  for (let i = 0; i < pathCount; i++) {
    const stone = new THREE.Mesh(
      new THREE.BoxGeometry(isVilla ? 2.4 : 1.9, 0.08, 0.86),
      pathMat,
    );
    stone.position.set(pathX, 0.04, pathStartZ + i * 1.2);
    stone.receiveShadow = true;
    group.add(stone);
  }

  const hillMat = makeMat(isNight ? '#14532d' : '#4d7c0f', { roughness: 0.95 });
  const hills: Array<[number, number, number, number]> = [
    [-19 * scale, -15 * scale, 7 * scale, 3.2 * scale],
    [18 * scale, -16 * scale, 8 * scale, 3.8 * scale],
    [0, -21 * scale, 9 * scale, 4.0 * scale],
    [-21 * scale, 6 * scale, 6 * scale, 2.4 * scale],
    [21 * scale, 7 * scale, 6.5 * scale, 2.6 * scale],
  ];
  for (const [hx, hz, r, h] of hills) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), hillMat);
    hill.position.set(hx, h / 2 - 0.3, hz);
    hill.receiveShadow = true;
    group.add(hill);
  }

  return group;
}

export function buildEmptyLand(isNight: boolean): THREE.Group {
  const group = new THREE.Group();

  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.14, 5.4),
    makeMat(isNight ? '#57534e' : '#d6d3d1', { roughness: 0.95 }),
  );
  plot.position.set(0, 0.07, -0.4);
  plot.receiveShadow = true;
  group.add(plot);

  const stakeMat = makeMat('#78350f');
  for (const [cx, cz] of [
    [-3.3, -3.0],
    [3.3, -3.0],
    [-3.3, 2.2],
    [3.3, 2.2],
  ] as Array<[number, number]>) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 8), stakeMat);
    stake.position.set(cx, 0.55, cz);
    stake.castShadow = true;
    group.add(stake);
  }

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.3, 0.24), makeMat('#78350f'));
  post.position.set(0, 1.15, -0.3);
  post.castShadow = true;
  group.add(post);

  const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.25, 0.18), makeMat('#fef3c7'));
  board.position.set(0, 2.2, -0.2);
  board.castShadow = true;
  group.add(board);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(3.38, 1.42, 0.12), makeMat('#92400e'));
  trim.position.set(0, 2.2, -0.24);
  group.add(trim);

  const tuftMat = makeMat(isNight ? '#15803d' : '#22c55e');
  for (const [tx, tz] of [
    [-4.8, 1.2],
    [4.9, -1.5],
    [-4.2, -4.0],
    [4.5, 2.8],
  ]) {
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), tuftMat);
    tuft.position.set(tx, 0.3, tz);
    tuft.scale.set(1.2, 0.7, 1.2);
    group.add(tuft);
  }

  return group;
}

function makeWindowMesh(w: number, h: number, isNight: boolean, frameColor = '#78350f'): THREE.Group {
  const win = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.14), makeMat(frameColor));
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.16),
    makeMat(isNight ? '#fef08a' : '#7dd3fc', {
      roughness: 0.2,
      metalness: 0.15,
      emissive: isNight ? '#fbbf24' : '#000000',
      emissiveIntensity: isNight ? 1.1 : 0,
    }),
  );
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.19), makeMat(frameColor));
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.19), makeMat(frameColor));
  win.add(frame, glass, crossV, crossH);
  return win;
}

function makeHingedDoor(opts: {
  w: number;
  h: number;
  color: string;
  trimColor?: string;
  doorId: string;
  targetLocation: SceneLocation;
  label: string;
}): { frame: THREE.Group; doorPivot: THREE.Group } {
  const { w, h, color, doorId, targetLocation, label } = opts;
  const frame = new THREE.Group();
  const trimMat = makeMat(opts.trimColor ?? '#451a03');

  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.15, 0.22), trimMat);
  leftPost.position.set(-w / 2 - 0.08, h / 2, 0);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.15, 0.22), trimMat);
  rightPost.position.set(w / 2 + 0.08, h / 2, 0);
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.18, 0.24), trimMat);
  topBeam.position.set(0, h + 0.09, 0);
  frame.add(leftPost, rightPost, topBeam);

  const darkBack = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: '#1e1b18', side: THREE.DoubleSide }),
  );
  darkBack.position.set(0, h / 2, -0.06);
  frame.add(darkBack);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-w / 2, 0, 0.02);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), makeMat(color, { roughness: 0.65 }));
  leaf.position.set(w / 2, h / 2, 0);
  leaf.castShadow = true;

  // Subtle decorative door inset panel
  const inset = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.64, h * 0.34, 0.14),
    makeMat(color, { roughness: 0.55 }),
  );
  inset.position.set(w / 2, h * 0.68, 0.01);

  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 10),
    makeMat('#f59e0b', { metalness: 0.7, roughness: 0.25 }),
  );
  knob.position.set(w - 0.22, h * 0.48, 0.1);

  doorPivot.add(leaf, inset, knob);
  tagClickable(doorPivot, { kind: 'door', doorId, targetLocation, label });
  frame.add(doorPivot);

  return { frame, doorPivot };
}

export interface ExteriorHouseBuild {
  group: THREE.Group;
  doors: Record<string, DoorAnchor>;
}

export function buildExteriorHouse(
  code: string,
  wallHex: string,
  isNight: boolean,
): ExteriorHouseBuild {
  const group = new THREE.Group();
  const wallMat = makeMat(wallHex, { roughness: 0.75 });
  const wallHit: HitMeta = { kind: 'slot', slotKey: 'ext_wall', label: 'Sơn tường ngoài' };

  let doorPivot = new THREE.Group();
  const doorWorldPos = new THREE.Vector3(0, 1.4, 2.55);

  if (code === 'house_wood') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.35, 5.4), makeMat('#78716c'));
    base.position.set(0, 0.175, 0);
    base.receiveShadow = true;
    group.add(base);

    const body = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 4.8), wallMat);
    body.position.set(0, 1.95, 0);
    tagClickable(body, wallHit);
    group.add(body);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-3.6, 0);
    roofShape.lineTo(0, 2.35);
    roofShape.lineTo(3.6, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 5.5, bevelEnabled: false });
    roofGeo.center();
    const roof = new THREE.Mesh(roofGeo, makeMat('#b45309', { roughness: 0.82 }));
    roof.position.set(0, 4.7, 0);
    group.add(roof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.9, 0.75), makeMat('#9a3412'));
    chimney.position.set(1.75, 5.1, -0.8);
    group.add(chimney);

    const door = makeHingedDoor({
      w: 1.25,
      h: 2.15,
      color: '#92400e',
      doorId: 'front_door',
      targetLocation: 'living',
      label: 'Mở cửa vào nhà',
    });
    door.frame.position.set(0, 0.35, 2.41);
    doorPivot = door.doorPivot;
    doorWorldPos.set(0, 1.4, 2.45);
    group.add(door.frame);

    const wf1 = makeWindowMesh(1.15, 1.05, isNight);
    wf1.position.set(-1.85, 2.1, 2.42);
    const wf2 = makeWindowMesh(1.15, 1.05, isNight);
    wf2.position.set(1.85, 2.1, 2.42);
    const ws1 = makeWindowMesh(1.25, 1.05, isNight);
    ws1.rotation.y = Math.PI / 2;
    ws1.position.set(3.02, 2.1, 0);
    const ws2 = makeWindowMesh(1.25, 1.05, isNight);
    ws2.rotation.y = -Math.PI / 2;
    ws2.position.set(-3.02, 2.1, 0);
    const wb = makeWindowMesh(1.6, 1.1, isNight);
    wb.rotation.y = Math.PI;
    wb.position.set(0, 2.1, -2.42);
    group.add(wf1, wf2, ws1, ws2, wb);

    if (isNight) {
      const porchLight = new THREE.PointLight('#fbbf24', 5, 9, 1.6);
      porchLight.position.set(0, 2.9, 3.0);
      group.add(porchLight);
    }
  } else if (code === 'house_modern') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.3, 5.8), makeMat('#64748b'));
    base.position.set(0, 0.15, 0);
    group.add(base);

    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.9, 5.2), wallMat);
    floor1.position.set(0, 1.75, 0);
    tagClickable(floor1, wallHit);
    group.add(floor1);

    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(7.3, 2.7, 5.4), wallMat);
    floor2.position.set(0.15, 4.55, -0.1);
    tagClickable(floor2, wallHit);
    group.add(floor2);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.32, 5.9), makeMat('#1e293b', { roughness: 0.6 }));
    roofCap.position.set(0.15, 6.02, -0.1);
    const midBand = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.22, 5.6), makeMat('#334155'));
    midBand.position.set(0.1, 3.22, 0);
    group.add(roofCap, midBand);

    const balconyFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 1.1), makeMat('#475569'));
    balconyFloor.position.set(1.9, 3.3, 2.9);
    const glassRail = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.8, 0.08),
      makeMat('#bae6fd', { transparent: true, opacity: 0.55, roughness: 0.15 }),
    );
    glassRail.position.set(1.9, 3.78, 3.4);
    group.add(balconyFloor, glassRail);

    const door = makeHingedDoor({
      w: 1.35,
      h: 2.25,
      color: '#7c2d12',
      doorId: 'front_door',
      targetLocation: 'living',
      label: 'Mở cửa vào nhà',
    });
    door.frame.position.set(0, 0.3, 2.62);
    doorPivot = door.doorPivot;
    doorWorldPos.set(0, 1.4, 2.65);
    group.add(door.frame);

    const w1 = makeWindowMesh(1.8, 1.5, isNight, '#1e293b');
    w1.position.set(-2.1, 1.75, 2.62);
    const w2 = makeWindowMesh(1.8, 1.5, isNight, '#1e293b');
    w2.position.set(2.1, 1.75, 2.62);
    const w3 = makeWindowMesh(2.4, 1.65, isNight, '#1e293b');
    w3.position.set(-1.6, 4.65, 2.62);
    const w4 = makeWindowMesh(2.3, 1.65, isNight, '#1e293b');
    w4.position.set(1.9, 4.65, 2.62);
    const wBack = makeWindowMesh(2.6, 1.6, isNight, '#1e293b');
    wBack.rotation.y = Math.PI;
    wBack.position.set(0, 4.6, -2.82);
    group.add(w1, w2, w3, w4, wBack);

    if (isNight) {
      const porchLight = new THREE.PointLight('#fef08a', 6, 11, 1.5);
      porchLight.position.set(0, 3.0, 3.2);
      group.add(porchLight);
    }
  } else {
    // === TIER 3: GRAND L-SHAPED 2-STORY MODERN RESORT VILLA (~1.5x Larger, Flat Overhanging Timber Roofs) ===
    const slateMat = makeMat('#1e293b', { roughness: 0.55 });
    const cedarMat = makeMat('#92400e', { roughness: 0.72 });
    const deckMat = makeMat('#b45309', { roughness: 0.78 });
    const stoneMat = makeMat('#d6d3d1', { roughness: 0.85 });
    const glassMat = makeMat(isNight ? '#fef08a' : '#7dd3fc', {
      roughness: 0.14,
      metalness: 0.22,
      emissive: isNight ? '#fbbf24' : '#000000',
      emissiveIntensity: isNight ? 1.15 : 0,
    });
    const railingGlassMat = makeMat('#bae6fd', {
      transparent: true,
      opacity: 0.48,
      roughness: 0.12,
      metalness: 0.15,
    });

    // Wide travertine stone foundation + front wooden resort deck & wide steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.42, 8.6), stoneMat);
    plinth.position.set(0, 0.21, -0.2);
    const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.28, 2.2), deckMat);
    frontDeck.position.set(-2.2, 0.14, 3.8);
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.65), stoneMat);
    step1.position.set(-1.4, 0.08, 4.95);
    group.add(plinth, frontDeck, step1);

    // 1. Main Left-Center Ground Floor Volume
    const groundMain = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.3, 6.2), wallMat);
    groundMain.position.set(-3.1, 2.07, -1.0);
    tagClickable(groundMain, wallHit);

    // 2. Right Pavilion Wing (forms bold L-shape extending right & forward)
    const rightPavilion = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.35, 6.0), wallMat);
    rightPavilion.position.set(3.8, 2.09, 0.55);
    tagClickable(rightPavilion, wallHit);

    // 3. Cantilevered 2nd-Floor Master Volume (overhangs entry & connects L-shape)
    const upperMaster = new THREE.Mesh(new THREE.BoxGeometry(9.4, 3.25, 6.8), wallMat);
    upperMaster.position.set(-2.1, 5.38, -0.45);
    tagClickable(upperMaster, wallHit);
    group.add(groundMain, rightPavilion, upperMaster);

    // Deep Overhanging Flat Roofs with Dark Slate Fascia + Warm Cedar Timber Soffit
    const upperRoofFascia = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.36, 8.1), slateMat);
    upperRoofFascia.position.set(-2.0, 7.18, -0.35);
    const upperRoofCedar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.12, 7.8), cedarMat);
    upperRoofCedar.position.set(-2.0, 6.96, -0.35);

    const wingRoofFascia = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.3, 6.9), slateMat);
    wingRoofFascia.position.set(3.9, 3.9, 0.65);
    const wingRoofCedar = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 6.6), cedarMat);
    wingRoofCedar.position.set(3.9, 3.72, 0.65);

    // Entry porch overhang ceiling soffit
    const porchSoffit = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 2.1), cedarMat);
    porchSoffit.position.set(-2.3, 3.72, 2.55);
    group.add(upperRoofFascia, upperRoofCedar, wingRoofFascia, wingRoofCedar, porchSoffit);

    // Sleek Architectural Porch Columns supporting cantilever
    for (const px of [-6.35, 0.25]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.35, 0.28), slateMat);
      col.position.set(px, 2.08, 3.15);
      group.add(col);
    }

    // Side Slatted Wooden Pergola over right-side rooftop terrace lounge
    const pergolaZStart = -1.8;
    for (let i = 0; i < 6; i++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.16), cedarMat);
      beam.position.set(4.6, 6.45, pergolaZStart + i * 0.85);
      group.add(beam);
    }
    for (const pz of [-2.0, 2.7]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.45, 0.18), slateMat);
      post.position.set(6.55, 5.25, pz);
      group.add(post);
    }
    const pergolaTie = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 5.0), slateMat);
    pergolaTie.position.set(6.55, 6.45, 0.35);
    group.add(pergolaTie);

    // Panoramic 2nd-Floor Glass Balconies (front & right rooftop terrace)
    const balcFrontGlass = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.95, 0.08), railingGlassMat);
    balcFrontGlass.position.set(-2.1, 4.35, 3.45);
    const balcFrontRail = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.08, 0.12), slateMat);
    balcFrontRail.position.set(-2.1, 4.85, 3.45);

    const terraceFrontGlass = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.95, 0.08), railingGlassMat);
    terraceFrontGlass.position.set(4.55, 4.52, 3.92);
    const terraceRightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 6.3), railingGlassMat);
    terraceRightGlass.position.set(7.2, 4.52, 0.8);
    const terraceTopRailF = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.08, 0.12), slateMat);
    terraceTopRailF.position.set(4.55, 5.02, 3.92);
    const terraceTopRailR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 6.4), slateMat);
    terraceTopRailR.position.set(7.2, 5.02, 0.8);
    group.add(
      balcFrontGlass,
      balcFrontRail,
      terraceFrontGlass,
      terraceRightGlass,
      terraceTopRailF,
      terraceTopRailR,
    );

    // Floor-to-Ceiling Panoramic Glass Walls with Sleek Black Mullions
    const addGlassWall = (w: number, h: number, x: number, y: number, z: number, rotY = 0) => {
      const panel = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.12), slateMat);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), glassMat);
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.18), slateMat);
      m1.position.x = -w / 6;
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.18), slateMat);
      m2.position.x = w / 6;
      panel.add(frame, pane, m1, m2);
      panel.position.set(x, y, z);
      panel.rotation.y = rotY;
      group.add(panel);
    };

    // Front right pavilion panoramic glass
    addGlassWall(4.8, 2.55, 3.8, 2.02, 3.56, 0);
    // Right side pavilion glass
    addGlassWall(4.2, 2.55, 7.02, 2.02, 0.55, Math.PI / 2);
    // Ground floor left panoramic window
    addGlassWall(3.2, 2.45, -4.75, 2.0, 2.12, 0);
    // 2nd floor front master panoramic glass
    addGlassWall(6.8, 2.45, -2.1, 5.38, 2.96, 0);
    // 2nd floor right side glass opening onto rooftop terrace
    addGlassWall(4.4, 2.45, 2.62, 5.38, -0.45, Math.PI / 2);
    // Back panoramic glass walls
    addGlassWall(5.6, 2.45, -2.1, 5.38, -3.86, Math.PI);
    addGlassWall(4.8, 2.45, -3.1, 2.02, -4.12, Math.PI);

    // Grand Hinged Resort Entrance Door (under cantilevered porch)
    const door = makeHingedDoor({
      w: 1.75,
      h: 2.55,
      color: '#451a03',
      trimColor: '#1e293b',
      doorId: 'front_door',
      targetLocation: 'living',
      label: 'Mở cửa vào nhà',
    });
    door.frame.position.set(-1.4, 0.42, 2.12);
    doorPivot = door.doorPivot;
    doorWorldPos.set(-1.4, 1.65, 2.25);
    group.add(door.frame);

    // Architectural Accent Wall Sconces & Warm Night Illumination
    for (const [sx, sy, sz] of [
      [-2.75, 2.35, 2.2],
      [-0.05, 2.35, 2.2],
      [1.0, 2.6, 3.65],
      [6.55, 2.6, 3.65],
    ] as Array<[number, number, number]>) {
      const sconce = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.45, 0.16),
        makeMat('#fef08a', {
          emissive: '#fbbf24',
          emissiveIntensity: isNight ? 2.4 : 0.25,
        }),
      );
      sconce.position.set(sx, sy, sz);
      group.add(sconce);
    }

    if (isNight) {
      const entryGlow = new THREE.PointLight('#fde047', 12, 16, 1.4);
      entryGlow.position.set(-1.4, 3.1, 3.2);
      const wingGlow = new THREE.PointLight('#fbbf24', 10, 15, 1.4);
      wingGlow.position.set(3.8, 3.1, 4.4);
      const terraceGlow = new THREE.PointLight('#fde68a', 9, 14, 1.5);
      terraceGlow.position.set(4.6, 5.9, 0.6);
      group.add(entryGlow, wingGlow, terraceGlow);
    }
  }

  enableShadows(group, true, true);
  return {
    group,
    doors: {
      front_door: {
        pivot: doorPivot,
        worldPos: doorWorldPos.clone().add(new THREE.Vector3(0, 0.1, 0.35)),
        lookTarget: doorWorldPos.clone().add(new THREE.Vector3(0, 0, -2.5)),
        targetLocation: 'living',
      },
    },
  };
}

export interface InteriorRoomBuild {
  group: THREE.Group;
  doors: Record<string, DoorAnchor>;
  cameraPos: [number, number, number];
}

/** Shared helper for enclosed 4-wall room shell + north window showing live VN Day/Night sky */
function buildRoomShell(opts: {
  W: number;
  D: number;
  H: number;
  wallColor: string;
  floorColor: string;
  trimColor: string;
  isNight: boolean;
  windowWidth?: number;
  windowBottom?: number;
  windowHeight?: number;
  floorRoughness?: number;
  tiledFloor?: boolean;
  tileAltColor?: string;
  lowerWallTileColor?: string;
}): THREE.Group {
  const {
    W,
    D,
    H,
    wallColor,
    floorColor,
    trimColor,
    isNight,
    windowWidth = 3.6,
    windowBottom = 1.55,
    windowHeight = 2.0,
    floorRoughness = 0.78,
  } = opts;

  const group = new THREE.Group();

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    makeMat(floorColor, { roughness: floorRoughness }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle checkerboard tiles for Kitchen / Bathroom
  if (opts.tiledFloor && opts.tileAltColor) {
    const tileSize = 1.25;
    const altMat = makeMat(opts.tileAltColor, { roughness: 0.4 });
    const cols = Math.floor(W / tileSize);
    const rows = Math.floor(D / tileSize);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 0) continue;
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(tileSize - 0.02, tileSize - 0.02), altMat);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(
          -W / 2 + tileSize / 2 + c * tileSize,
          0.008,
          -D / 2 + tileSize / 2 + r * tileSize,
        );
        tile.receiveShadow = true;
        group.add(tile);
      }
    }
  }

  // Ceiling + Fixture
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    makeMat(isNight ? '#cbd5e1' : '#ffffff', { roughness: 0.92 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  const fixture = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.12, 16),
    makeMat('#fef3c7', { emissive: '#fde68a', emissiveIntensity: isNight ? 0.75 : 0.3 }),
  );
  fixture.position.set(0, H - 0.07, 0);
  group.add(fixture);

  const wallMat = makeMat(wallColor, { roughness: 0.85 });

  // East, West, South walls
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, H, D), wallMat);
  eastWall.position.set(W / 2, H / 2, 0);
  eastWall.receiveShadow = true;

  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, H, D), wallMat);
  westWall.position.set(-W / 2, H / 2, 0);
  westWall.receiveShadow = true;

  const southWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.2), wallMat);
  southWall.position.set(0, H / 2, D / 2);
  southWall.receiveShadow = true;

  // North Wall with window cutout
  const sideW = (W - windowWidth) / 2;
  const topH = Math.max(0.2, H - (windowBottom + windowHeight));

  const northLeft = new THREE.Mesh(new THREE.BoxGeometry(sideW, H, 0.2), wallMat);
  northLeft.position.set(-W / 2 + sideW / 2, H / 2, -D / 2);
  const northRight = new THREE.Mesh(new THREE.BoxGeometry(sideW, H, 0.2), wallMat);
  northRight.position.set(W / 2 - sideW / 2, H / 2, -D / 2);
  const northBottom = new THREE.Mesh(new THREE.BoxGeometry(windowWidth, windowBottom, 0.2), wallMat);
  northBottom.position.set(0, windowBottom / 2, -D / 2);
  const northTop = new THREE.Mesh(new THREE.BoxGeometry(windowWidth, topH, 0.2), wallMat);
  northTop.position.set(0, windowBottom + windowHeight + topH / 2, -D / 2);
  group.add(eastWall, westWall, southWall, northLeft, northRight, northBottom, northTop);

  // Optional half-height tiled wainscoting for Bathroom
  if (opts.lowerWallTileColor) {
    const dadoMat = makeMat(opts.lowerWallTileColor, { roughness: 0.35 });
    const dh = 1.45;
    const dE = new THREE.Mesh(new THREE.BoxGeometry(0.06, dh, D - 0.2), dadoMat);
    dE.position.set(W / 2 - 0.12, dh / 2, 0);
    const dW = new THREE.Mesh(new THREE.BoxGeometry(0.06, dh, D - 0.2), dadoMat);
    dW.position.set(-W / 2 + 0.12, dh / 2, 0);
    const dN = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, dh, 0.06), dadoMat);
    dN.position.set(0, dh / 2, -D / 2 + 0.12);
    const dS = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, dh, 0.06), dadoMat);
    dS.position.set(0, dh / 2, D / 2 - 0.12);
    group.add(dE, dW, dN, dS);
  }

  // Window frame & live Day/Night sky backdrop
  const frameMat = makeMat(trimColor);
  const winMidY = windowBottom + windowHeight / 2;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(windowWidth + 0.3, 0.14, 0.34), frameMat);
  sill.position.set(0, windowBottom, -D / 2 + 0.08);
  const wTop = new THREE.Mesh(new THREE.BoxGeometry(windowWidth + 0.3, 0.14, 0.28), frameMat);
  wTop.position.set(0, windowBottom + windowHeight, -D / 2 + 0.05);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, windowHeight, 0.12), frameMat);
  mullionV.position.set(0, winMidY, -D / 2);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(windowWidth, 0.08, 0.12), frameMat);
  mullionH.position.set(0, winMidY, -D / 2);

  const skyView = new THREE.Mesh(
    new THREE.PlaneGeometry(windowWidth, windowHeight),
    new THREE.MeshBasicMaterial({ color: isNight ? '#0f172a' : '#7dd3fc' }),
  );
  skyView.position.set(0, winMidY, -D / 2 - 0.14);
  group.add(sill, wTop, mullionV, mullionH, skyView);

  if (isNight) {
    const moonDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.2, 16),
      new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    );
    moonDot.position.set(windowWidth * 0.26, winMidY + windowHeight * 0.22, -D / 2 - 0.12);
    group.add(moonDot);
  }

  // Baseboards
  const bbMat = makeMat(trimColor);
  const bbE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, D), bbMat);
  bbE.position.set(W / 2 - 0.12, 0.08, 0);
  const bbW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, D), bbMat);
  bbW.position.set(-W / 2 + 0.12, 0.08, 0);
  const bbN = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.08), bbMat);
  bbN.position.set(0, 0.08, -D / 2 + 0.12);
  const bbS = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.08), bbMat);
  bbS.position.set(0, 0.08, D / 2 - 0.12);
  group.add(bbE, bbW, bbN, bbS);

  return group;
}

/** Build any of the 4 interior 3D rooms (Living Room hub, Kitchen, Bedroom, Bathroom) */
export function buildInteriorRoom(
  room: InteriorRoom,
  houseCode: string,
  isNight: boolean,
): InteriorRoomBuild {
  const trimColor =
    houseCode === 'house_villa'
      ? '#b45309'
      : houseCode === 'house_modern'
        ? '#334155'
        : '#78350f';

  if (room === 'living') {
    const wallColor =
      houseCode === 'house_villa'
        ? '#fef9c3'
        : houseCode === 'house_modern'
          ? '#f1f5f9'
          : '#ffedd5';
    const floorColor =
      houseCode === 'house_villa'
        ? '#e2e8f0'
        : houseCode === 'house_modern'
          ? '#cbd5e1'
          : '#c89b6e';

    const group = buildRoomShell({
      W: 15.4,
      D: 13.8,
      H: 5.6,
      wallColor,
      floorColor,
      trimColor,
      isNight,
      windowWidth: 5.4,
      windowBottom: 1.55,
      windowHeight: 2.65,
      floorRoughness: houseCode === 'house_villa' ? 0.35 : 0.8,
    });

    // Spacious rug & cozy living sofa
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.4, 0.04, 40),
      makeMat('#fef3c7', { roughness: 0.96 }),
    );
    rug.position.set(0, 0.02, -1.25);
    rug.receiveShadow = true;
    group.add(rug);

    const sofa = new THREE.Group();
    const sofaMainMat = makeMat('#0f766e', { roughness: 0.88 });
    const sofaDarkMat = makeMat('#115e59', { roughness: 0.88 });
    const cushionMat = makeMat('#14b8a6', { roughness: 0.9 });
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.48, 1.25), sofaMainMat);
    seatBase.position.set(0, 0.36, 0);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.95, 0.32), sofaDarkMat);
    backRest.position.set(0, 0.85, -0.48);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.74, 1.25), sofaDarkMat);
    armL.position.set(-1.95, 0.54, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.74, 1.25), sofaDarkMat);
    armR.position.set(1.95, 0.54, 0);
    const cushL = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.96), cushionMat);
    cushL.position.set(-0.9, 0.68, 0.08);
    const cushR = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.96), cushionMat);
    cushR.position.set(0.9, 0.68, 0.08);
    sofa.add(seatBase, backRest, armL, armR, cushL, cushR);
    sofa.position.set(0, 0, -4.45);
    enableShadows(sofa, true, true);
    group.add(sofa);

    // === 4 INTERACTIVE 3D DOORS IN LIVING ROOM (HUB) ===
    const doorOut = makeHingedDoor({
      w: 1.5,
      h: 2.5,
      color: '#7c2d12',
      doorId: 'to_exterior',
      targetLocation: 'exterior',
      label: 'Mở cửa ra ngoài sân',
    });
    doorOut.frame.position.set(-2.1, 0, 6.76);
    doorOut.frame.rotation.y = Math.PI;
    group.add(doorOut.frame);

    const doormat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.8), makeMat('#b45309'));
    doormat.position.set(-2.1, 0.02, 5.98);
    group.add(doormat);

    const doorBath = makeHingedDoor({
      w: 1.35,
      h: 2.42,
      color: '#e0f2fe',
      trimColor: '#0f766e',
      doorId: 'to_bathroom',
      targetLocation: 'bathroom',
      label: 'Mở cửa vào Phòng tắm',
    });
    doorBath.frame.position.set(2.65, 0, 6.76);
    doorBath.frame.rotation.y = Math.PI;
    group.add(doorBath.frame);

    const doorKitchen = makeHingedDoor({
      w: 1.4,
      h: 2.45,
      color: '#d97706',
      trimColor: '#78350f',
      doorId: 'to_kitchen',
      targetLocation: 'kitchen',
      label: 'Mở cửa vào Nhà bếp',
    });
    doorKitchen.frame.position.set(7.56, 0, 2.85);
    doorKitchen.frame.rotation.y = -Math.PI / 2;
    group.add(doorKitchen.frame);

    const doorBedroom = makeHingedDoor({
      w: 1.4,
      h: 2.45,
      color: '#475569',
      trimColor: '#334155',
      doorId: 'to_bedroom',
      targetLocation: 'bedroom',
      label: 'Mở cửa vào Phòng ngủ',
    });
    doorBedroom.frame.position.set(-7.56, 0, 2.85);
    doorBedroom.frame.rotation.y = Math.PI / 2;
    group.add(doorBedroom.frame);

    return {
      group,
      cameraPos: [0, 2.05, 3.65],
      doors: {
        to_exterior: {
          pivot: doorOut.doorPivot,
          worldPos: new THREE.Vector3(-2.1, 1.85, 6.1),
          lookTarget: new THREE.Vector3(-2.1, 1.65, 11.0),
          targetLocation: 'exterior',
        },
        to_bathroom: {
          pivot: doorBath.doorPivot,
          worldPos: new THREE.Vector3(2.65, 1.85, 6.1),
          lookTarget: new THREE.Vector3(2.65, 1.65, 11.0),
          targetLocation: 'bathroom',
        },
        to_kitchen: {
          pivot: doorKitchen.doorPivot,
          worldPos: new THREE.Vector3(6.9, 1.85, 2.85),
          lookTarget: new THREE.Vector3(11.5, 1.65, 2.85),
          targetLocation: 'kitchen',
        },
        to_bedroom: {
          pivot: doorBedroom.doorPivot,
          worldPos: new THREE.Vector3(-6.9, 1.85, 2.85),
          lookTarget: new THREE.Vector3(-11.5, 1.65, 2.85),
          targetLocation: 'bedroom',
        },
      },
    };
  }

  if (room === 'kitchen') {
    const wallColor =
      houseCode === 'house_villa'
        ? '#fffbeb'
        : houseCode === 'house_modern'
          ? '#f8fafc'
          : '#fef3c7';
    const group = buildRoomShell({
      W: 14.0,
      D: 12.6,
      H: 5.4,
      wallColor,
      floorColor: '#f5f5f4',
      trimColor,
      isNight,
      windowWidth: 4.2,
      windowBottom: 1.85,
      windowHeight: 2.15,
      tiledFloor: true,
      tileAltColor: houseCode === 'house_modern' ? '#e2e8f0' : '#e7e5e4',
      floorRoughness: 0.45,
    });

    const backDoor = makeHingedDoor({
      w: 1.45,
      h: 2.45,
      color: '#92400e',
      doorId: 'to_living',
      targetLocation: 'living',
      label: 'Mở cửa về Phòng khách',
    });
    backDoor.frame.position.set(0, 0, 6.16);
    backDoor.frame.rotation.y = Math.PI;
    group.add(backDoor.frame);

    return {
      group,
      cameraPos: [0, 2.05, 3.85],
      doors: {
        to_living: {
          pivot: backDoor.doorPivot,
          worldPos: new THREE.Vector3(0, 1.85, 5.5),
          lookTarget: new THREE.Vector3(0, 1.65, 10.0),
          targetLocation: 'living',
        },
      },
    };
  }

  if (room === 'bedroom') {
    const wallColor =
      houseCode === 'house_villa'
        ? '#f5f3ff'
        : houseCode === 'house_modern'
          ? '#eff6ff'
          : '#fdf2f8';
    const floorColor =
      houseCode === 'house_villa'
        ? '#d6b08c'
        : houseCode === 'house_modern'
          ? '#cbd5e1'
          : '#b08968';

    const group = buildRoomShell({
      W: 14.0,
      D: 12.6,
      H: 5.4,
      wallColor,
      floorColor,
      trimColor,
      isNight,
      windowWidth: 4.4,
      windowBottom: 1.75,
      windowHeight: 2.25,
      floorRoughness: 0.82,
    });

    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.04, 5.2),
      makeMat('#ede9fe', { roughness: 0.96 }),
    );
    carpet.position.set(0, 0.02, -3.1);
    carpet.receiveShadow = true;
    group.add(carpet);

    const backDoor = makeHingedDoor({
      w: 1.45,
      h: 2.45,
      color: '#475569',
      trimColor: '#334155',
      doorId: 'to_living',
      targetLocation: 'living',
      label: 'Mở cửa về Phòng khách',
    });
    backDoor.frame.position.set(0, 0, 6.16);
    backDoor.frame.rotation.y = Math.PI;
    group.add(backDoor.frame);

    return {
      group,
      cameraPos: [0, 2.05, 3.85],
      doors: {
        to_living: {
          pivot: backDoor.doorPivot,
          worldPos: new THREE.Vector3(0, 1.85, 5.5),
          lookTarget: new THREE.Vector3(0, 1.65, 10.0),
          targetLocation: 'living',
        },
      },
    };
  }

  // Bathroom (11.8 x 11.2 x 5.0)
  const group = buildRoomShell({
    W: 11.8,
    D: 11.2,
    H: 5.0,
    wallColor: houseCode === 'house_villa' ? '#f0fdfa' : '#f0f9ff',
    floorColor: '#e0f2fe',
    trimColor: '#0f766e',
    isNight,
    windowWidth: 3.4,
    windowBottom: 2.55,
    windowHeight: 1.45,
    tiledFloor: true,
    tileAltColor: '#bae6fd',
    lowerWallTileColor: '#ccfbf1',
    floorRoughness: 0.3,
  });

  const bathMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.04, 1.2),
    makeMat('#ffffff', { roughness: 0.95 }),
  );
  bathMat.position.set(-2.2, 0.02, -1.2);
  group.add(bathMat);

  const backDoor = makeHingedDoor({
    w: 1.35,
    h: 2.4,
    color: '#e0f2fe',
    trimColor: '#0f766e',
    doorId: 'to_living',
    targetLocation: 'living',
    label: 'Mở cửa về Phòng khách',
  });
  backDoor.frame.position.set(0, 0, 5.46);
  backDoor.frame.rotation.y = Math.PI;
  group.add(backDoor.frame);

  return {
    group,
    cameraPos: [0, 1.98, 3.35],
    doors: {
      to_living: {
        pivot: backDoor.doorPivot,
        worldPos: new THREE.Vector3(0, 1.82, 4.8),
        lookTarget: new THREE.Vector3(0, 1.6, 9.2),
        targetLocation: 'living',
      },
    },
  };
}

/** Build static Low-Poly 3D model for every exterior & 4-room interior decorative item (53 total items) */
export function buildItem3D(code: string, isNight: boolean): THREE.Group {
  const g = new THREE.Group();

  switch (code) {
    // === EXTERIOR ===
    case 'flower_bush': {
      const bushMat = makeMat('#16a34a');
      for (const [bx, by, bz, r] of [
        [0, 0.45, 0, 0.65],
        [-0.48, 0.35, 0.2, 0.48],
        [0.5, 0.38, -0.15, 0.5],
        [0.1, 0.35, 0.45, 0.44],
      ] as Array<[number, number, number, number]>) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), bushMat);
        m.position.set(bx, by, bz);
        g.add(m);
      }
      const colors = ['#f472b6', '#fb7185', '#fde047', '#c084fc'];
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          makeMat(colors[i % colors.length], { roughness: 0.5 }),
        );
        fl.position.set(Math.cos(angle) * 0.55, 0.62 + (i % 2) * 0.22, Math.sin(angle) * 0.5);
        g.add(fl);
      }
      break;
    }

    case 'tree_pine': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.1, 8), makeMat('#78350f'));
      trunk.position.y = 0.55;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.5, 8), makeMat('#166534'));
      c1.position.y = 1.65;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.35, 8), makeMat('#15803d'));
      c2.position.y = 2.5;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.1, 8), makeMat('#22c55e'));
      c3.position.y = 3.25;
      g.add(trunk, c1, c2, c3);
      break;
    }

    case 'tree_oak': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.8, 8), makeMat('#713f12'));
      trunk.position.y = 0.9;
      g.add(trunk);
      for (const [lx, ly, lz, r, col] of [
        [0, 2.65, 0, 1.15, '#16a34a'],
        [-0.78, 2.25, 0.3, 0.85, '#15803d'],
        [0.78, 2.3, -0.25, 0.88, '#22c55e'],
        [0.1, 2.2, 0.72, 0.78, '#15803d'],
        [-0.1, 2.2, -0.7, 0.8, '#16a34a'],
      ] as Array<[number, number, number, number, string]>) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), makeMat(col));
        m.position.set(lx, ly, lz);
        g.add(m);
      }
      break;
    }

    case 'tree_sakura': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.75, 8), makeMat('#7c2d12'));
      trunk.position.y = 0.88;
      g.add(trunk);
      for (const [lx, ly, lz, r, col] of [
        [0, 2.6, 0, 1.12, '#fbcfe8'],
        [-0.82, 2.25, 0.25, 0.85, '#f9a8d4'],
        [0.8, 2.2, -0.2, 0.88, '#f472b6'],
        [0.15, 2.15, 0.7, 0.76, '#fbcfe8'],
        [-0.2, 2.2, -0.68, 0.78, '#f9a8d4'],
      ] as Array<[number, number, number, number, string]>) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), makeMat(col, { roughness: 0.7 }));
        m.position.set(lx, ly, lz);
        g.add(m);
      }
      break;
    }

    case 'garden_lamp': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.22, 8), makeMat('#1e293b'));
      base.position.y = 0.11;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.1, 8), makeMat('#334155'));
      pole.position.y = 1.15;
      const lantern = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.2, 0.45, 6),
        makeMat('#fef08a', { emissive: '#fbbf24', emissiveIntensity: isNight ? 2.4 : 0.45, roughness: 0.25 }),
      );
      lantern.position.y = 2.38;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.3, 6), makeMat('#1e293b'));
      cap.position.y = 2.75;
      g.add(base, pole, lantern, cap);
      const light = new THREE.PointLight('#fbbf24', isNight ? 18 : 2.5, isNight ? 14 : 6, 1.5);
      light.position.y = 2.45;
      g.add(light);
      break;
    }

    case 'wooden_bench': {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.65), makeMat('#b45309'));
      seat.position.set(0, 0.56, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 0.12), makeMat('#92400e'));
      back.position.set(0, 0.98, -0.28);
      back.rotation.x = -0.15;
      const legMat = makeMat('#334155', { metalness: 0.5 });
      for (const lx of [-0.75, 0.75]) {
        for (const lz of [-0.22, 0.22]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.1), legMat);
          leg.position.set(lx, 0.28, lz);
          g.add(leg);
        }
      }
      g.add(seat, back);
      break;
    }

    case 'pond_koi': {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.24, 24), makeMat('#78716c'));
      rim.scale.set(1.2, 1, 0.85);
      rim.position.y = 0.12;
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(1.52, 1.52, 0.22, 24),
        makeMat('#0ea5e9', { roughness: 0.12, metalness: 0.25 }),
      );
      water.scale.set(1.2, 1, 0.85);
      water.position.y = 0.15;
      g.add(rim, water);
      for (const [fx, fz, rot, col] of [
        [-0.55, 0.2, 0.3, '#f97316'],
        [0.5, -0.25, -0.7, '#ef4444'],
        [0.05, 0.45, 2.2, '#f8fafc'],
      ] as Array<[number, number, number, string]>) {
        const fish = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), makeMat(col));
        body.scale.set(1.8, 0.65, 0.8);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), makeMat(col));
        tail.rotation.z = Math.PI / 2;
        tail.position.x = -0.26;
        fish.add(body, tail);
        fish.position.set(fx, 0.28, fz);
        fish.rotation.y = rot;
        g.add(fish);
      }
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 14), makeMat('#22c55e'));
      pad.position.set(0.85, 0.28, 0.32);
      const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), makeMat('#f472b6'));
      lotus.position.set(0.85, 0.38, 0.32);
      g.add(pad, lotus);
      break;
    }

    case 'rockery_fountain': {
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.32, 20), makeMat('#64748b'));
      basin.position.y = 0.16;
      const pool = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.45, 0.28, 20),
        makeMat('#0284c7', { roughness: 0.12, metalness: 0.2 }),
      );
      pool.position.y = 0.2;
      const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), makeMat('#475569'));
      rock1.position.set(-0.2, 0.85, -0.2);
      rock1.scale.set(1.1, 1.35, 0.9);
      const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), makeMat('#64748b'));
      rock2.position.set(0.55, 0.65, 0.25);
      const stream = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 1.1, 0.16),
        makeMat('#7dd3fc', { transparent: true, opacity: 0.85, roughness: 0.1 }),
      );
      stream.position.set(-0.05, 0.85, 0.55);
      stream.rotation.x = 0.25;
      g.add(basin, pool, rock1, rock2, stream);
      break;
    }

    // === LIVING ROOM ===
    case 'tv_retro': {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.68, 0.72), makeMat('#92400e'));
      stand.position.y = 0.34;
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.96, 0.62), makeMat('#475569'));
      box.position.y = 1.16;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.7, 0.08),
        makeMat('#38bdf8', { emissive: '#0284c7', emissiveIntensity: isNight ? 0.65 : 0.2 }),
      );
      screen.position.set(-0.08, 1.18, 0.3);
      const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55), makeMat('#334155'));
      antL.position.set(-0.22, 1.85, 0);
      antL.rotation.z = 0.45;
      const antR = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55), makeMat('#334155'));
      antR.position.set(0.22, 1.85, 0);
      antR.rotation.z = -0.45;
      g.add(stand, box, screen, antL, antR);
      break;
    }

    case 'tv_smart': {
      const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 0.65), makeMat('#334155'));
      consoleMesh.position.y = 0.29;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.14), makeMat('#1e293b'));
      neck.position.y = 0.7;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.32, 0.1), makeMat('#0f172a'));
      bezel.position.y = 1.44;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 1.18, 0.04),
        makeMat('#0ea5e9', { roughness: 0.15, emissive: '#0369a1', emissiveIntensity: isNight ? 0.85 : 0.25 }),
      );
      panel.position.set(0, 1.44, 0.05);
      g.add(consoleMesh, neck, bezel, panel);
      break;
    }

    case 'table_wood': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 1.15), makeMat('#b45309'));
      top.position.y = 0.56;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.9), makeMat('#92400e'));
      shelf.position.y = 0.24;
      for (const lx of [-0.82, 0.82]) {
        for (const lz of [-0.44, 0.44]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.12), makeMat('#78350f'));
          leg.position.set(lx, 0.28, lz);
          g.add(leg);
        }
      }
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.15, 10), makeMat('#f8fafc'));
      cup.position.set(0.25, 0.7, 0.1);
      g.add(top, shelf, cup);
      break;
    }

    case 'table_marble': {
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 0.12, 1.2),
        makeMat('#f8fafc', { roughness: 0.2, metalness: 0.08 }),
      );
      top.position.y = 0.56;
      const goldMat = makeMat('#d97706', { metalness: 0.75, roughness: 0.25 });
      for (const lx of [-0.9, 0.9]) {
        for (const lz of [-0.46, 0.46]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.54, 8), goldMat);
          leg.position.set(lx, 0.27, lz);
          g.add(leg);
        }
      }
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.05, 16), makeMat('#14b8a6'));
      tray.position.set(-0.2, 0.65, 0);
      g.add(top, tray);
      break;
    }

    case 'curtain_linen': {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 6.2, 10), makeMat('#78350f'));
      rod.rotation.z = Math.PI / 2;
      rod.position.y = 1.52;
      const clothMat = makeMat('#fef3c7', { roughness: 0.92 });
      const leftDrape = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.95, 0.2), clothMat);
      leftDrape.position.set(-2.5, 0, 0.05);
      const rightDrape = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.95, 0.2), clothMat);
      rightDrape.position.set(2.5, 0, 0.05);
      g.add(rod, leftDrape, rightDrape);
      break;
    }

    case 'curtain_velvet': {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 6.35, 10),
        makeMat('#d97706', { metalness: 0.7, roughness: 0.25 }),
      );
      rod.rotation.z = Math.PI / 2;
      rod.position.y = 1.54;
      const velvetMat = makeMat('#1d4ed8', { roughness: 0.85 });
      const tieMat = makeMat('#fbbf24', { metalness: 0.5 });
      const leftDrape = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.05, 0.24), velvetMat);
      leftDrape.position.set(-2.48, 0, 0.06);
      const rightDrape = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.05, 0.24), velvetMat);
      rightDrape.position.set(2.48, 0, 0.06);
      const tieL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.28), tieMat);
      tieL.position.set(-2.48, -0.3, 0.07);
      const tieR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.28), tieMat);
      tieR.position.set(2.48, -0.3, 0.07);
      g.add(rod, leftDrape, rightDrape, tieL, tieR);
      break;
    }

    case 'lamp_floor': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.1, 14), makeMat('#451a03'));
      base.position.y = 0.05;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 10), makeMat('#78350f'));
      pole.position.y = 1.0;
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.44, 0.55, 14),
        makeMat('#fde68a', { emissive: '#fbbf24', emissiveIntensity: isNight ? 2.2 : 0.45, roughness: 0.6 }),
      );
      shade.position.y = 2.05;
      g.add(base, pole, shade);
      const light = new THREE.PointLight('#fbbf24', isNight ? 18 : 3, isNight ? 13 : 6, 1.5);
      light.position.y = 2.0;
      g.add(light);
      break;
    }

    case 'lamp_modern': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.14, 14), makeMat('#1e293b'));
      base.position.y = 0.07;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.05, 10), makeMat('#334155'));
      stem.position.set(-0.2, 1.05, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.06), makeMat('#334155'));
      arm.position.set(0.2, 2.08, 0);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
        makeMat('#f59e0b', {
          metalness: 0.45,
          roughness: 0.3,
          emissive: '#f59e0b',
          emissiveIntensity: isNight ? 1.8 : 0.35,
          side: THREE.DoubleSide,
        }),
      );
      dome.position.set(0.55, 1.95, 0);
      g.add(base, stem, arm, dome);
      const light = new THREE.PointLight('#fde047', isNight ? 20 : 3.5, isNight ? 14 : 6, 1.5);
      light.position.set(0.55, 1.75, 0);
      g.add(light);
      break;
    }

    case 'plant_monstera': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.56, 12), makeMat('#ea580c'));
      pot.position.y = 0.28;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), makeMat('#451a03'));
      soil.position.y = 0.55;
      g.add(pot, soil);
      const leafMat = makeMat('#16a34a');
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), leafMat);
        leaf.scale.set(1.3, 0.35, 0.85);
        leaf.position.set(Math.cos(angle) * 0.35, 0.85 + (i % 2) * 0.22, Math.sin(angle) * 0.35);
        leaf.rotation.y = -angle;
        leaf.rotation.z = 0.4;
        g.add(leaf);
      }
      break;
    }

    case 'plant_bonsai': {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.52), makeMat('#1e3a8a'));
      pot.position.y = 0.14;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.78, 8), makeMat('#78350f'));
      trunk.position.set(-0.04, 0.62, 0);
      trunk.rotation.z = -0.25;
      const pad1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), makeMat('#15803d'));
      pad1.scale.set(1.3, 0.55, 1.0);
      pad1.position.set(-0.22, 0.95, 0.08);
      const pad2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), makeMat('#22c55e'));
      pad2.scale.set(1.35, 0.55, 1.05);
      pad2.position.set(0.22, 1.18, -0.05);
      g.add(pot, trunk, pad1, pad2);
      break;
    }

    case 'wall_painting': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 0.12), makeMat('#92400e'));
      const sky = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.2, 0.08), makeMat('#bae6fd'));
      sky.position.z = 0.05;
      const mtn1 = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.7, 3), makeMat('#0f766e'));
      mtn1.position.set(-0.28, -0.18, 0.12);
      const mtn2 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.55, 3), makeMat('#115e59'));
      mtn2.position.set(0.34, -0.25, 0.12);
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), makeMat('#fde047'));
      sun.position.set(0.46, 0.28, 0.12);
      g.add(frame, sky, mtn1, mtn2, sun);
      break;
    }

    case 'wall_clock': {
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.14, 24),
        makeMat('#b45309', { metalness: 0.45, roughness: 0.35 }),
      );
      rim.rotation.x = Math.PI / 2;
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 24), makeMat('#f8fafc'));
      face.rotation.x = Math.PI / 2;
      const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), makeMat('#1e293b'));
      hHand.position.set(0, 0.12, 0.1);
      const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.06), makeMat('#dc2626'));
      mHand.position.set(0.14, 0, 0.12);
      g.add(rim, face, hHand, mHand);
      break;
    }

    // === KITCHEN (10 NEW ITEMS) ===
    case 'kit_counter_wood':
    case 'kit_counter_stone': {
      const isStone = code === 'kit_counter_stone';
      const bodyMat = makeMat(isStone ? '#334155' : '#b45309');
      const topMat = makeMat(isStone ? '#f8fafc' : '#fef3c7', { roughness: isStone ? 0.22 : 0.65 });
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 1.05), bodyMat);
      cabinet.position.y = 0.46;
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 1.12), topMat);
      top.position.y = 0.97;
      // Cooktop burners
      const stove = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.72), makeMat('#0f172a', { roughness: 0.2 }));
      stove.position.set(-0.9, 1.04, 0);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.22, 14), makeMat('#cbd5e1', { metalness: 0.6 }));
      pot.position.set(-1.1, 1.17, 0);
      // Sink & faucet
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.64), makeMat('#94a3b8', { metalness: 0.5 }));
      sink.position.set(0.95, 1.03, 0);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), makeMat('#e2e8f0', { metalness: 0.8 }));
      faucet.position.set(0.95, 1.24, -0.32);
      // Upper range hood for stone tier
      if (isStone) {
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 4), makeMat('#64748b', { metalness: 0.55 }));
        hood.rotation.y = Math.PI / 4;
        hood.position.set(-0.9, 2.35, -0.15);
        const flue = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.36), makeMat('#475569', { metalness: 0.5 }));
        flue.position.set(-0.9, 3.05, -0.15);
        g.add(hood, flue);
      }
      g.add(cabinet, top, stove, pot, sink, faucet);
      break;
    }

    case 'kit_fridge_classic':
    case 'kit_fridge_modern': {
      const isModern = code === 'kit_fridge_modern';
      const w = isModern ? 1.55 : 1.18;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, 2.35, 1.0),
        makeMat(isModern ? '#cbd5e1' : '#fef9c3', { metalness: isModern ? 0.55 : 0.1, roughness: 0.3 }),
      );
      body.position.y = 1.175;
      const handleMat = makeMat(isModern ? '#334155' : '#94a3b8', { metalness: 0.7 });
      if (isModern) {
        const split = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.25, 0.06), makeMat('#475569'));
        split.position.set(0, 1.18, 0.5);
        const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.08), handleMat);
        h1.position.set(-0.14, 1.35, 0.53);
        const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.08), handleMat);
        h2.position.set(0.14, 1.35, 0.53);
        const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.06), makeMat('#1e293b'));
        dispenser.position.set(-0.42, 1.4, 0.5);
        g.add(split, h1, h2, dispenser);
      } else {
        const line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.04, 0.05), makeMat('#d6d3d1'));
        line.position.set(0, 1.58, 0.5);
        const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.08), handleMat);
        h1.position.set(0.42, 1.9, 0.53);
        const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.08), handleMat);
        h2.position.set(0.42, 1.05, 0.53);
        g.add(line, h1, h2);
      }
      g.add(body);
      break;
    }

    case 'kit_dining_wood':
    case 'kit_dining_marble': {
      const isMarble = code === 'kit_dining_marble';
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.12, 1.35),
        makeMat(isMarble ? '#f8fafc' : '#b45309', { roughness: isMarble ? 0.2 : 0.7 }),
      );
      top.position.y = 0.85;
      const legMat = makeMat(isMarble ? '#1e293b' : '#78350f', { metalness: isMarble ? 0.5 : 0.05 });
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-0.52, 0.52]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.84, 0.1), legMat);
          leg.position.set(lx, 0.42, lz);
          g.add(leg);
        }
      }
      // 4 chairs tucked neatly around table
      const chairMat = makeMat(isMarble ? '#0f766e' : '#92400e');
      for (const [cx, cz, rot] of [
        [-0.55, -0.88, 0],
        [0.55, -0.88, 0],
        [-0.55, 0.88, Math.PI],
        [0.55, 0.88, Math.PI],
      ] as Array<[number, number, number]>) {
        const chair = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), chairMat);
        seat.position.y = 0.48;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.08), chairMat);
        back.position.set(0, 0.78, -0.22);
        const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.44), legMat);
        legs.position.y = 0.23;
        chair.add(seat, back, legs);
        chair.position.set(cx, 0, cz);
        chair.rotation.y = rot;
        g.add(chair);
      }
      // Center fruit bowl
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.12, 14), makeMat('#fb923c'));
      bowl.position.set(0, 0.97, 0);
      g.add(top, bowl);
      break;
    }

    case 'kit_spice_rack':
    case 'kit_espresso_bar': {
      const isEspresso = code === 'kit_espresso_bar';
      const cart = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.9, 0.72),
        makeMat(isEspresso ? '#1e293b' : '#b45309'),
      );
      cart.position.y = 0.45;
      g.add(cart);
      if (isEspresso) {
        const machine = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.58, 0.48),
          makeMat('#94a3b8', { metalness: 0.7, roughness: 0.25 }),
        );
        machine.position.set(-0.25, 1.19, 0);
        const accent = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), makeMat('#dc2626'));
        accent.position.set(-0.25, 1.38, 0);
        const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.14, 10), makeMat('#ffffff'));
        mug1.position.set(0.38, 0.97, 0.08);
        const mug2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.14, 10), makeMat('#fde68a'));
        mug2.position.set(0.55, 0.97, -0.08);
        g.add(machine, accent, mug1, mug2);
      } else {
        const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), makeMat('#14b8a6'));
        teapot.position.set(-0.3, 1.08, 0);
        for (let i = 0; i < 3; i++) {
          const jar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.09, 0.24, 10),
            makeMat(['#f59e0b', '#ef4444', '#22c55e'][i]),
          );
          jar.position.set(0.12 + i * 0.22, 1.02, -0.05);
          g.add(jar);
        }
        g.add(teapot);
      }
      break;
    }

    case 'kit_lamp_warm':
    case 'kit_lamp_chandelier': {
      const isChandelier = code === 'kit_lamp_chandelier';
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), makeMat('#1e293b'));
      cord.position.y = 0.45;
      g.add(cord);
      if (isChandelier) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.06), makeMat('#d97706', { metalness: 0.7 }));
        bar.position.y = -0.02;
        g.add(bar);
        for (const gx of [-0.65, 0, 0.65]) {
          const globe = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 12, 12),
            makeMat('#fef08a', { emissive: '#fbbf24', emissiveIntensity: isNight ? 2.4 : 0.6 }),
          );
          globe.position.set(gx, -0.2, 0);
          g.add(globe);
        }
      } else {
        const shade = new THREE.Mesh(
          new THREE.ConeGeometry(0.46, 0.36, 16),
          makeMat('#f59e0b', { emissive: '#fbbf24', emissiveIntensity: isNight ? 1.9 : 0.4 }),
        );
        shade.position.y = -0.1;
        g.add(shade);
      }
      const light = new THREE.PointLight('#fde68a', isNight ? 22 : 4, isNight ? 14 : 6, 1.5);
      light.position.y = -0.35;
      g.add(light);
      break;
    }

    // === BEDROOM (10 NEW ITEMS) ===
    case 'bed_wood':
    case 'bed_king': {
      const isKing = code === 'bed_king';
      const w = isKing ? 2.85 : 2.2;
      const frameMat = makeMat(isKing ? '#451a03' : '#b45309');
      const blanketMat = makeMat(isKing ? '#4f46e5' : '#0d9488', { roughness: 0.9 });

      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, 2.55), frameMat);
      frame.position.y = 0.24;
      const headboard = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.14, isKing ? 1.5 : 1.15, 0.18),
        isKing ? makeMat('#fef3c7', { roughness: 0.85 }) : frameMat,
      );
      headboard.position.set(0, isKing ? 0.95 : 0.78, -1.24);
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.32, 2.38), makeMat('#f8fafc', { roughness: 0.95 }));
      mattress.position.set(0, 0.56, 0);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.34, 1.65), blanketMat);
      blanket.position.set(0, 0.58, 0.36);

      // Pillows
      const pillowMat = makeMat('#ffffff', { roughness: 0.95 });
      for (const px of [-w * 0.24, w * 0.24]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.45), pillowMat);
        p.position.set(px, 0.8, -0.82);
        g.add(p);
      }
      g.add(frame, headboard, mattress, blanket);
      break;
    }

    case 'bed_wardrobe_wood':
    case 'bed_wardrobe_glass': {
      const isGlass = code === 'bed_wardrobe_glass';
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.45, 0.85),
        makeMat(isGlass ? '#334155' : '#92400e'),
      );
      body.position.y = 1.225;
      const doorMat = isGlass
        ? makeMat('#bae6fd', { transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.3 })
        : makeMat('#b45309');
      const dL = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.25, 0.06), doorMat);
      dL.position.set(-0.52, 1.22, 0.44);
      const dR = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.25, 0.06), doorMat);
      dR.position.set(0.52, 1.22, 0.44);
      const hMat = makeMat('#f59e0b', { metalness: 0.7 });
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), hMat);
      h1.position.set(-0.1, 1.25, 0.48);
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), hMat);
      h2.position.set(0.1, 1.25, 0.48);
      g.add(body, dL, dR, h1, h2);
      break;
    }

    case 'bed_desk_simple':
    case 'bed_desk_pro': {
      const isPro = code === 'bed_desk_pro';
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.1, 0.95),
        makeMat(isPro ? '#1e293b' : '#d97706'),
      );
      top.position.y = 0.82;
      const legMat = makeMat(isPro ? '#475569' : '#78350f');
      for (const lx of [-0.92, 0.92]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.82), legMat);
        leg.position.set(lx, 0.41, 0);
        g.add(leg);
      }
      // Chair
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.52), makeMat(isPro ? '#0f766e' : '#92400e'));
      chair.position.set(0, 0.32, 0.65);
      // Monitor / Laptop
      const monitor = new THREE.Mesh(
        new THREE.BoxGeometry(isPro ? 1.05 : 0.56, isPro ? 0.58 : 0.36, 0.06),
        makeMat('#0f172a'),
      );
      monitor.position.set(0, isPro ? 1.24 : 1.06, -0.18);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(isPro ? 0.96 : 0.5, isPro ? 0.5 : 0.3, 0.02),
        makeMat('#38bdf8', { emissive: '#0284c7', emissiveIntensity: isNight ? 0.9 : 0.25 }),
      );
      screen.position.set(0, isPro ? 1.24 : 1.06, -0.14);
      g.add(top, chair, monitor, screen);
      break;
    }

    case 'bed_lamp_table':
    case 'bed_lamp_crystal': {
      const isCrystal = code === 'bed_lamp_crystal';
      const nightstand = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.68, 0.65),
        makeMat(isCrystal ? '#f8fafc' : '#92400e'),
      );
      nightstand.position.y = 0.34;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.14, 0.35, 10),
        makeMat(isCrystal ? '#f59e0b' : '#78350f', { metalness: isCrystal ? 0.7 : 0.1 }),
      );
      stem.position.y = 0.86;
      const shade = new THREE.Mesh(
        isCrystal ? new THREE.OctahedronGeometry(0.26, 0) : new THREE.CylinderGeometry(0.16, 0.26, 0.32, 12),
        makeMat('#fef08a', { emissive: '#fbbf24', emissiveIntensity: isNight ? 2.4 : 0.5 }),
      );
      shade.position.y = 1.16;
      const light = new THREE.PointLight('#fbbf24', isNight ? 16 : 2.5, isNight ? 11 : 5, 1.5);
      light.position.y = 1.22;
      g.add(nightstand, stem, shade, light);
      break;
    }

    case 'bed_lavender_pot': {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.55, 12), makeMat('#f8fafc'));
      stand.position.y = 0.275;
      g.add(stand);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), makeMat('#16a34a'));
        stalk.position.set(Math.cos(ang) * 0.12, 0.82, Math.sin(ang) * 0.12);
        stalk.rotation.z = (i % 2 ? 1 : -1) * 0.15;
        const bloom = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 6), makeMat('#a855f7'));
        bloom.position.set(Math.cos(ang) * 0.15, 1.15, Math.sin(ang) * 0.15);
        g.add(stalk, bloom);
      }
      break;
    }

    case 'bed_starry_art': {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.65, 0.45), makeMat('#78350f'));
      shelf.position.y = 0.825;
      const booksColors = ['#ef4444', '#3b82f6', '#eab308', '#14b8a6'];
      for (let row = 0; row < 2; row++) {
        for (let b = 0; b < 4; b++) {
          const book = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.3), makeMat(booksColors[(row + b) % 4]));
          book.position.set(-0.32 + b * 0.22, 0.55 + row * 0.58, 0.12);
          g.add(book);
        }
      }
      const art = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.72, 0.08),
        makeMat('#1e1b4b', { emissive: '#312e81', emissiveIntensity: isNight ? 0.6 : 0.1 }),
      );
      art.position.set(0, 2.08, -0.08);
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), makeMat('#fde047'));
      star.position.set(0.18, 2.18, -0.02);
      g.add(shelf, art, star);
      break;
    }

    // === BATHROOM (8 NEW ITEMS) ===
    case 'bath_tub_ceramic':
    case 'bath_tub_jacuzzi': {
      const isJacuzzi = code === 'bath_tub_jacuzzi';
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(isJacuzzi ? 2.45 : 2.15, 0.72, isJacuzzi ? 1.45 : 1.15),
        makeMat(isJacuzzi ? '#f8fafc' : '#ffffff', { roughness: 0.2 }),
      );
      outer.position.y = 0.36;
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(isJacuzzi ? 2.1 : 1.85, 0.08, isJacuzzi ? 1.12 : 0.85),
        makeMat('#38bdf8', { roughness: 0.12, metalness: 0.2 }),
      );
      water.position.y = 0.71;
      const faucet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8),
        makeMat('#e2e8f0', { metalness: 0.85, roughness: 0.15 }),
      );
      faucet.position.set(-0.85, 0.88, 0);
      if (isJacuzzi) {
        // Wooden spa deck step & bubbles
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.45), makeMat('#b45309'));
        step.position.set(0, 0.12, 0.92);
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), makeMat('#e0f2fe'));
        bubble.position.set(0.35, 0.78, 0.1);
        g.add(step, bubble);
      }
      g.add(outer, water, faucet);
      break;
    }

    case 'bath_vanity_wood':
    case 'bath_vanity_led': {
      const isLed = code === 'bath_vanity_led';
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.85, 0.72),
        makeMat(isLed ? '#334155' : '#b45309'),
      );
      cab.position.y = 0.425;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.78), makeMat('#f8fafc', { roughness: 0.2 }));
      counter.position.y = 0.89;
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.16, 16), makeMat('#ffffff', { roughness: 0.15 }));
      basin.position.set(0, 0.98, 0.05);
      // Mirror mounted above
      const mirror = new THREE.Mesh(
        isLed ? new THREE.BoxGeometry(1.35, 1.05, 0.06) : new THREE.CylinderGeometry(0.55, 0.55, 0.06, 24),
        makeMat('#bae6fd', { metalness: 0.75, roughness: 0.1 }),
      );
      if (!isLed) mirror.rotation.x = Math.PI / 2;
      mirror.position.set(0, 1.85, -0.32);

      if (isLed) {
        const ledRim = new THREE.Mesh(
          new THREE.BoxGeometry(1.46, 1.16, 0.04),
          makeMat('#fef9c3', { emissive: '#fde047', emissiveIntensity: isNight ? 2.2 : 0.6 }),
        );
        ledRim.position.set(0, 1.85, -0.35);
        const light = new THREE.PointLight('#fef08a', isNight ? 16 : 3, isNight ? 10 : 5, 1.5);
        light.position.set(0, 1.85, 0.2);
        g.add(ledRim, light);
      }
      g.add(cab, counter, basin, mirror);
      break;
    }

    case 'bath_shower_basic':
    case 'bath_shower_glass': {
      const isGlass = code === 'bath_shower_glass';
      const tray = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 1.65), makeMat('#f1f5f9', { roughness: 0.3 }));
      tray.position.y = 0.07;
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 2.35, 8),
        makeMat('#cbd5e1', { metalness: 0.8 }),
      );
      pipe.position.set(0, 1.25, -0.68);
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16),
        makeMat('#94a3b8', { metalness: 0.85 }),
      );
      head.position.set(0, 2.38, -0.25);
      g.add(tray, pipe, head);
      if (isGlass) {
        const glassMat = makeMat('#bae6fd', { transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.15 });
        const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.35, 1.62), glassMat);
        panelL.position.set(-0.8, 1.25, 0);
        const panelF = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.35, 0.06), glassMat);
        panelF.position.set(-0.25, 1.25, 0.8);
        g.add(panelL, panelF);
      }
      break;
    }

    case 'bath_shelf_bamboo':
    case 'bath_shelf_spa': {
      const isSpa = code === 'bath_shelf_spa';
      const woodMat = makeMat(isSpa ? '#b45309' : '#d97706');
      for (const sx of [-0.52, 0.52]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 0.42), woodMat);
        post.position.set(sx, 0.775, 0);
        g.add(post);
      }
      for (const sy of [0.35, 0.85, 1.38]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.44), woodMat);
        plank.position.y = sy;
        g.add(plank);
      }
      // Rolled towels
      const towel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 12), makeMat('#ffffff'));
      towel1.rotation.x = Math.PI / 2;
      towel1.position.set(-0.22, 0.98, 0);
      const towel2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 12), makeMat('#5eead4'));
      towel2.rotation.x = Math.PI / 2;
      towel2.position.set(0.06, 0.98, 0);
      g.add(towel1, towel2);

      if (isSpa) {
        const candle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.09, 0.2, 10),
          makeMat('#fef3c7', { emissive: '#fbbf24', emissiveIntensity: isNight ? 2.2 : 0.4 }),
        );
        candle.position.set(-0.22, 1.52, 0);
        const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), makeMat('#22c55e'));
        plant.position.set(0.24, 1.58, 0);
        const light = new THREE.PointLight('#fbbf24', isNight ? 10 : 1.5, 7, 1.5);
        light.position.set(-0.22, 1.72, 0.1);
        g.add(candle, plant, light);
      }
      break;
    }

    default: {
      const fallback = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), makeMat('#14b8a6'));
      fallback.position.y = 0.4;
      g.add(fallback);
    }
  }

  enableShadows(g, true, true);
  return g;
}

/** Build glowing ring + invisible hit volume ONLY for empty or actively selected 3D slots */
export function buildSlotMarker(
  radius: number,
  isSelected: boolean,
  isEmpty: boolean,
  isWallMounted = false,
  isCeilingMounted = false,
): THREE.Group {
  const marker = new THREE.Group();

  if (!isEmpty && !isSelected) {
    return marker;
  }

  const ringGeo = new THREE.RingGeometry(radius * 0.74, radius, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: isSelected ? '#f59e0b' : '#14b8a6',
    transparent: true,
    opacity: isSelected ? 0.92 : 0.72,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  if (isCeilingMounted) {
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
  } else if (!isWallMounted) {
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
  } else {
    ring.position.z = 0.12;
  }
  marker.add(ring);

  if (isEmpty) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: isSelected ? '#fef3c7' : '#ccfbf1',
        transparent: true,
        opacity: isSelected ? 0.55 : 0.32,
        side: THREE.DoubleSide,
      }),
    );
    if (isCeilingMounted) {
      disc.rotation.x = Math.PI / 2;
      disc.position.y = 0.24;
    } else if (!isWallMounted) {
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.05;
    } else {
      disc.position.z = 0.11;
    }
    marker.add(disc);

    const hitBox = new THREE.Mesh(
      isWallMounted
        ? new THREE.BoxGeometry(radius * 2, radius * 1.6, 0.45)
        : new THREE.CylinderGeometry(radius, radius, 0.9, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    if (!isWallMounted && !isCeilingMounted) hitBox.position.y = 0.45;
    marker.add(hitBox);
  }

  return marker;
}
