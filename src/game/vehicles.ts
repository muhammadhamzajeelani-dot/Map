import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type VehicleKind = 'lowrider' | 'muscle' | 'convertible' | 'police' | 'taxi' | 'van' | 'bike';

export interface VehicleRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  frontWheels: THREE.Group[];
  wheelMeshes: THREE.Object3D[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  headlightBeamMat: THREE.MeshBasicMaterial;
  underglowMat?: THREE.MeshBasicMaterial;
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  name: string;
  kind: VehicleKind;
  isBike?: boolean;
  maxSpeed: number;
  accel: number;
  halfWidth: number;
  halfLength: number;
}

const VEHICLE_SPECS: Record<
  VehicleKind,
  { name: string; color: number; len: number; wid: number; cabinH: number; maxSpeed: number; accel: number; roof?: boolean }
> = {
  lowrider: { name: 'Grove Classic', color: 0x226938, len: 4.5, wid: 1.92, cabinH: 0.54, maxSpeed: 34, accel: 22 },
  muscle: { name: 'Sunset Coupe', color: 0xb92b27, len: 4.35, wid: 1.95, cabinH: 0.48, maxSpeed: 42, accel: 28 },
  convertible: { name: 'Coastal GT', color: 0xe6e1d4, len: 4.3, wid: 1.88, cabinH: 0.36, maxSpeed: 38, accel: 25, roof: false },
  police: { name: 'City Patrol', color: 0x1e2126, len: 4.6, wid: 1.96, cabinH: 0.56, maxSpeed: 40, accel: 26 },
  taxi: { name: 'City Cab', color: 0xe5b126, len: 4.45, wid: 1.92, cabinH: 0.56, maxSpeed: 32, accel: 20 },
  van: { name: 'Cargo Van', color: 0xd9d7d0, len: 4.85, wid: 2.08, cabinH: 1.05, maxSpeed: 26, accel: 15 },
  bike: { name: 'Cyberpunk Bike', color: 0x06b6d4, len: 3.15, wid: 1.15, cabinH: 0.4, maxSpeed: 56, accel: 35 },
};

function makeUnderglowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(34, 211, 238, 0.85)');
  grad.addColorStop(0.45, 'rgba(6, 182, 212, 0.38)');
  grad.addColorStop(0.75, 'rgba(236, 72, 153, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCyberpunkBike(maxAnisotropy = 4): VehicleRig {
  const spec = VEHICLE_SPECS.bike;
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: 0.25,
    metalness: 0.7,
    clearcoat: 0.9,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a6d,
    emissive: 0xff1e56,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const headlightBeamMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Neon cyan/magenta ground underglow
  const underglowMat = new THREE.MeshBasicMaterial({
    map: makeUnderglowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.4), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.set(0, 0.04, 0);
  group.add(underglow);

  // Subtle headlight & taillight strips aligned with normalized bike (+Z front)
  const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), headlightMat);
  hlMesh.position.set(0, 0.88, 1.38);
  bodyGroup.add(hlMesh);

  const beamGeo = new THREE.PlaneGeometry(1.5, 9.5);
  beamGeo.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
  beam.position.set(0, 0.08, 1.4 + 4.75);
  bodyGroup.add(beam);

  const tlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.06), taillightMat);
  tlMesh.position.set(0, 0.78, -1.48);
  bodyGroup.add(tlMesh);

  // Lightweight loading placeholder removed immediately when GLB loads
  const placeholderGroup = new THREE.Group();
  const phBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 2.3), bodyMat);
  phBody.position.set(0, 0.72, 0);
  const phWheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 16);
  phWheelGeo.rotateZ(Math.PI / 2);
  const phWheelMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.85 });
  const phWF = new THREE.Mesh(phWheelGeo, phWheelMat);
  phWF.position.set(0, 0.38, 1.05);
  const phWR = new THREE.Mesh(phWheelGeo, phWheelMat);
  phWR.position.set(0, 0.38, -1.05);
  placeholderGroup.add(phBody, phWF, phWR);
  bodyGroup.add(placeholderGroup);

  // Load user's cyberpunk_bike.glb from /public/cyberpunk_bike.glb
  const loader = new GLTFLoader();
  loader.load(
    '/cyberpunk_bike.glb',
    (gltf) => {
      const model = gltf.scene;

      // Upgrade embedded baked textures to crisp PBR lighting while keeping vibrant cyberpunk contrast
      model.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = oldMats.map((m) => {
          const anyMat = m as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
          const map = anyMat.map ?? null;
          if (map) {
            map.colorSpace = THREE.SRGBColorSpace;
            map.anisotropy = Math.min(8, maxAnisotropy);
            map.needsUpdate = true;
          }
          return new THREE.MeshStandardMaterial({
            color: map ? 0xffffff : anyMat.color ?? 0xd4d4d8,
            map,
            emissive: map ? 0xffffff : 0x000000,
            emissiveMap: map,
            emissiveIntensity: map ? 0.42 : 0,
            roughness: 0.34,
            metalness: 0.38,
            envMapIntensity: 0.75,
          });
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      });

      // Normalize scale, center X/Z, and ground tires flush at y = 0
      model.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const rawLength = Math.max(rawSize.x, rawSize.z, 0.001);
      const scaleFactor = spec.len / rawLength;
      model.scale.multiplyScalar(scaleFactor);
      model.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y -= scaledBox.min.y;

      // Remove and dispose placeholder geometry/material cleanly
      bodyGroup.remove(placeholderGroup);
      phBody.geometry.dispose();
      phWheelGeo.dispose();
      phWheelMat.dispose();

      bodyGroup.add(model);
    },
    undefined,
    (err) => {
      console.warn('Could not load /cyberpunk_bike.glb, keeping fallback bike mesh:', err);
    }
  );

  return {
    group,
    bodyGroup,
    bodyMat,
    frontWheels: [],
    wheelMeshes: [],
    headlightMat,
    taillightMat,
    headlightBeamMat,
    underglowMat,
    name: spec.name,
    kind: 'bike',
    isBike: true,
    maxSpeed: spec.maxSpeed,
    accel: spec.accel,
    halfWidth: spec.wid / 2,
    halfLength: spec.len / 2,
  };
}

export function createVehicle(kind: VehicleKind, overrideColor?: number): VehicleRig {
  if (kind === 'bike') {
    return createCyberpunkBike();
  }
  const spec = VEHICLE_SPECS[kind];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const paintColor = overrideColor ?? spec.color;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  const whiteTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f1ea,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.7,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    roughness: 0.16,
    metalness: 0.95,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.78,
    metalness: 0.12,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b2b3a,
    roughness: 0.1,
    metalness: 0.35,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.92,
    metalness: 0.05,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff7dd,
    emissive: 0xffe4a1,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2222,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  const { len, wid, cabinH } = spec;

  // Lower chassis body
  const chassisH = kind === 'van' ? 0.72 : 0.58;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(wid, chassisH, len), bodyMat);
  chassis.position.y = 0.36 + chassisH / 2;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Underbody skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.96, 0.12, len * 0.92), darkTrimMat);
  skirt.position.y = 0.34;
  bodyGroup.add(skirt);

  // Chrome bumpers
  const bumperGeo = new THREE.BoxGeometry(wid + 0.08, 0.14, 0.18);
  const bumperF = new THREE.Mesh(bumperGeo, chromeMat);
  bumperF.position.set(0, 0.44, len / 2 + 0.02);
  const bumperR = new THREE.Mesh(bumperGeo, chromeMat);
  bumperR.position.set(0, 0.44, -len / 2 - 0.02);
  bodyGroup.add(bumperF, bumperR);

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.56, 0.22, 0.06), chromeMat);
  grille.position.set(0, 0.64, len / 2 + 0.01);
  bodyGroup.add(grille);

  // Cabin / greenhouse
  const cabinZ = kind === 'van' ? -0.35 : -0.18;
  const cabinLen = kind === 'van' ? len * 0.74 : len * 0.5;
  const cabinMat = kind === 'police' ? whiteTrimMat : bodyMat;

  if (spec.roof === false) {
    // Convertible open cockpit + angled windshield
    const seat = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.78, 0.32, cabinLen * 0.72), darkTrimMat);
    seat.position.set(0, 0.85, -0.35);
    bodyGroup.add(seat);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.82, 0.44, 0.08), glassMat);
    windshield.position.set(0, 1.05, 0.72);
    windshield.rotation.x = -0.52;
    bodyGroup.add(windshield);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.86, cabinH, cabinLen), cabinMat);
    cabin.position.set(0, 0.36 + chassisH + cabinH / 2 - 0.02, cabinZ);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    // Side & front/rear windows wrap
    const glassWrap = new THREE.Mesh(
      new THREE.BoxGeometry(wid * 0.88, cabinH * 0.72, cabinLen * 0.88),
      glassMat
    );
    glassWrap.position.set(0, 0.36 + chassisH + cabinH * 0.46, cabinZ);
    bodyGroup.add(glassWrap);

    // Rear/front window planes
    const windF = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.78, cabinH * 0.7, cabinLen * 1.015), glassMat);
    windF.position.set(0, 0.36 + chassisH + cabinH * 0.46, cabinZ);
    bodyGroup.add(windF);
  }

  // Distinct model details
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;

  if (kind === 'lowrider') {
    // Classic golden stripe on hood & side trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.03, 0.06, len * 0.86), chromeMat);
    trim.position.set(0, 0.68, 0);
    bodyGroup.add(trim);
  } else if (kind === 'muscle') {
    // Twin racing stripes + rear spoiler
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf6f3eb, roughness: 0.3 });
    [-0.22, 0.22].forEach((sx) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, len * 0.96), stripeMat);
      s.position.set(sx, 0.36 + chassisH + 0.006, 0);
      bodyGroup.add(s);
    });
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.88, 0.06, 0.28), darkTrimMat);
    wing.position.set(0, 1.15, -len / 2 + 0.22);
    bodyGroup.add(wing);
    [-0.55, 0.55].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), darkTrimMat);
      strut.position.set(sx, 1.04, -len / 2 + 0.22);
      bodyGroup.add(strut);
    });
  } else if (kind === 'police') {
    // Police doors + flashing rooftop lightbar
    const door = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.02, chassisH * 0.92, len * 0.42), whiteTrimMat);
    door.position.set(0, 0.36 + chassisH / 2, -0.1);
    bodyGroup.add(door);

    sirenRed = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 0.4, roughness: 0.2 });
    sirenBlue = new THREE.MeshStandardMaterial({ color: 0x2277ff, emissive: 0x1155ff, emissiveIntensity: 0.4, roughness: 0.2 });
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.26), darkTrimMat);
    barBase.position.set(0, 0.36 + chassisH + cabinH + 0.03, -0.15);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.22), sirenRed);
    barR.position.set(-0.32, 0.36 + chassisH + cabinH + 0.09, -0.15);
    const barB = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.22), sirenBlue);
    barB.position.set(0.32, 0.36 + chassisH + cabinH + 0.09, -0.15);
    bodyGroup.add(barBase, barR, barB);
  } else if (kind === 'taxi') {
    const signMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffcc33,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const taxiSign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.26), signMat);
    taxiSign.position.set(0, 0.36 + chassisH + cabinH + 0.06, -0.1);
    bodyGroup.add(taxiSign);
  }

  // Headlights & Taillights
  const hlGeo = new THREE.BoxGeometry(0.34, 0.15, 0.06);
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.PlaneGeometry(1.15, 7.2);
  beamGeo.rotateX(-Math.PI / 2);
  [-0.64, 0.64].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, 0.68, len / 2 + 0.01);
    bodyGroup.add(hl);
    const tl = new THREE.Mesh(hlGeo, taillightMat);
    tl.position.set(hx, 0.68, -len / 2 - 0.01);
    bodyGroup.add(tl);
    const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
    beam.position.set(hx, 0.08, len / 2 + 3.6);
    bodyGroup.add(beam);
  });

  // 4 detailed wheels (tire + chrome rim + spoke detail)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.255, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.BoxGeometry(0.27, 0.07, 0.36);

  const frontWheels: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const wheelPositions: Array<[number, number, boolean]> = [
    [-wid / 2 + 0.04, len * 0.31, true],
    [wid / 2 - 0.04, len * 0.31, true],
    [-wid / 2 + 0.04, -len * 0.31, false],
    [wid / 2 - 0.04, -len * 0.31, false],
  ];

  for (const [wx, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.36, wz);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const spoke1 = new THREE.Mesh(hubGeo, chromeMat);
    const spoke2 = new THREE.Mesh(hubGeo, chromeMat);
    spoke2.rotation.x = Math.PI / 2;
    spinGroup.add(tire, rim, spoke1, spoke2);
    pivot.add(spinGroup);
    group.add(pivot);
    if (isFront) frontWheels.push(pivot);
    wheelMeshes.push(spinGroup);
  }

  return {
    group,
    bodyGroup,
    bodyMat,
    frontWheels,
    wheelMeshes,
    headlightMat,
    taillightMat,
    headlightBeamMat,
    sirenRed,
    sirenBlue,
    name: spec.name,
    kind,
    maxSpeed: spec.maxSpeed,
    accel: spec.accel,
    halfWidth: wid / 2,
    halfLength: len / 2,
  };
}
