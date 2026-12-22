import * as THREE from 'three';
import type { CityTextures } from './textures';
import type { MissionDef } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface RampZone {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  dirX: number;
  dirZ: number;
  height: number;
}

export interface TokenPickup {
  mesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
  baseY: number;
}

export interface TrafficLane {
  points: Array<{ x: number; z: number }>;
}

export interface CityBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  ramps: RampZone[];
  tokens: TokenPickup[];
  missions: MissionDef[];
  sprayZone: { x: number; z: number; radius: number };
  fountainWater: THREE.Mesh;
  oceanMesh: THREE.Mesh;
  lampBulbs: THREE.MeshStandardMaterial;
  buildingEmissives: THREE.MeshStandardMaterial[];
  trafficLanes: TrafficLane[];
  pedPaths: Array<{ ax: number; az: number; bx: number; bz: number }>;
  roadLines: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }>;
  culDeSac: { x: number; z: number; radius: number };
  getDistrict: (x: number, z: number) => string;
  dispose: () => void;
}

export function buildCity(textures: CityTextures): CityBuildResult {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const ramps: RampZone[] = [];
  const buildingEmissives: THREE.MeshStandardMaterial[] = [];
  const roadLines: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }> = [];

  const addBoxCollider = (cx: number, cz: number, w: number, d: number, topY = 20) => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      topY,
    });
  };

  // Shared materials
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.94,
    metalness: 0.02,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.88,
    metalness: 0.04,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.86,
    metalness: 0.06,
  });
  const laneYellowMat = new THREE.MeshStandardMaterial({
    color: 0xe6b94c,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const laneWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xebe8df,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const stuccoMat = new THREE.MeshStandardMaterial({
    map: textures.houseStucco,
    roughness: 0.85,
  });
  const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0x9b543a, roughness: 0.82 });
  const roofSlate = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.78 });
  const roofGreen = new THREE.MeshStandardMaterial({ color: 0x355943, roughness: 0.8 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.45, metalness: 0.7 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ad, roughness: 0.85 });
  const fenceWoodMat = new THREE.MeshStandardMaterial({ color: 0x7e6448, roughness: 0.9 });
  const lampBulbs = new THREE.MeshStandardMaterial({
    color: 0xfff3cc,
    emissive: 0xffc66d,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // 1. Expansive Ground Base (extends to horizon so no floating void edge)
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), grassMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.set(0, -0.06, -160);
  baseGround.receiveShadow = true;
  group.add(baseGround);

  // City concrete base slab (stops cleanly at x=100 so Grove Cul-de-Sac stays lush grass)
  const citySlab = new THREE.Mesh(new THREE.BoxGeometry(268, 0.16, 238), sidewalkMat);
  citySlab.position.set(-34, -0.02, -19);
  citySlab.receiveShadow = true;
  group.add(citySlab);

  // Beach sand strip (south edge)
  const beachMat = new THREE.MeshStandardMaterial({
    map: textures.sand,
    roughness: 0.96,
    metalness: 0.0,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(900, 48), beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(0, 0.02, 120);
  beach.receiveShadow = true;
  group.add(beach);

  // Ocean plane (far south to horizon)
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e6e8c,
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 0.85,
    bumpMap: textures.waterBump,
    bumpScale: 0.35,
  });
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1100, 420), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -0.32, 344);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // White surf foam strip along beach
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4f7,
    roughness: 0.55,
    transparent: true,
    opacity: 0.72,
  });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(900, 5.5), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -0.24, 136);
  group.add(foam);

  // 2. Road Network (Wide 14m avenues with double yellow lines & crosswalks)
  const ROAD_W = 14;
  const hRoads = [-120, -50, 20, 90];
  const vRoads = [-120, -50, 20, 90];

  const makeRoadSeg = (cx: number, cz: number, w: number, d: number, y = 0.11) => {
    const tex = textures.asphalt.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, w / 12), Math.max(1, d / 12));
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.86,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, y, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  hRoads.forEach((z) => {
    // Span from Westside (-158) cleanly to east edge of Grove Way (+97) without cutting into cul-de-sac
    makeRoadSeg(-30.5, z, 255, ROAD_W, 0.11);
    roadLines.push({ x1: -158, z1: z, x2: 97, z2: z, width: ROAD_W });
    // Dashed center yellow lines between intersections
    for (let x = -148; x < 92; x += 9) {
      const nearInt = vRoads.some((vx) => Math.abs(x - vx) < 9);
      if (nearInt) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.34), laneYellowMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.142, z);
      group.add(dash);
    }
  });

  vRoads.forEach((x) => {
    makeRoadSeg(x, -15, ROAD_W, 224, 0.12);
    roadLines.push({ x1: x, z1: -127, x2: x, z2: 97, width: ROAD_W });
    for (let z = -118; z < 92; z += 9) {
      const nearInt = hRoads.some((hz) => Math.abs(z - hz) < 9);
      if (nearInt) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 4.2), laneYellowMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.142, z);
      group.add(dash);
    }
  });

  // Crosswalks at intersections
  hRoads.forEach((hz) => {
    vRoads.forEach((vx) => {
      for (let i = -5; i <= 5; i += 2) {
        const cw1 = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.0), laneWhiteMat);
        cw1.rotation.x = -Math.PI / 2;
        cw1.position.set(vx + i, 0.145, hz + ROAD_W / 2 + 1.8);
        const cw2 = cw1.clone();
        cw2.position.set(vx + i, 0.145, hz - ROAD_W / 2 - 1.8);
        group.add(cw1, cw2);
      }
    });
  });

  // 3. Grove Cul-de-Sac (CJ's Home Block — East of Grove Way at x=132, z=20)
  const culDeSac = { x: 132, z: 20, radius: 19 };
  const culLawn = new THREE.Mesh(new THREE.CylinderGeometry(42, 44, 0.16, 32), grassMat);
  culLawn.position.set(culDeSac.x + 8, -0.01, culDeSac.z);
  culLawn.receiveShadow = true;
  group.add(culLawn);

  // Connecting road cleanly from Grove Way east edge (97) into cul-de-sac edge (116)
  makeRoadSeg(106.5, 20, 19, 12, 0.126);
  roadLines.push({ x1: 90, z1: 20, x2: 132, z2: 20, width: 12 });

  // Circular asphalt cul-de-sac pad
  const culPad = new THREE.Mesh(new THREE.CircleGeometry(culDeSac.radius, 36), asphaltMat);
  culPad.rotation.x = -Math.PI / 2;
  culPad.position.set(culDeSac.x, 0.132, culDeSac.z);
  culPad.receiveShadow = true;
  group.add(culPad);

  // Green center island planter with palm & solid collider so cars drive around the circle
  const islandCurb = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.2, 0.28, 24), concreteMat);
  islandCurb.position.set(culDeSac.x, 0.14, culDeSac.z);
  islandCurb.receiveShadow = true;
  islandCurb.castShadow = true;
  group.add(islandCurb);
  const islandGrass = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.3, 24), grassMat);
  islandGrass.position.set(culDeSac.x, 0.15, culDeSac.z);
  group.add(islandGrass);
  addBoxCollider(culDeSac.x, culDeSac.z, 7.6, 7.6, 2.5);

  // Helper to build suburban Grove houses
  const buildHouse = (
    cx: number,
    cz: number,
    rotY: number,
    colorHex: number,
    roofMat: THREE.Material,
    isCJHome = false
  ) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(cx, 0, cz);
    hGroup.rotation.y = rotY;

    const wallMat = stuccoMat.clone();
    wallMat.color.setHex(colorHex);
    const w = isCJHome ? 13 : 10.5;
    const d = isCJHome ? 10 : 8.8;
    const h = isCJHome ? 6.8 : 4.2;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hGroup.add(body);

    // Pitched hip roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, isCJHome ? 3.2 : 2.5, 4), roofMat);
    roof.position.y = h + (isCJHome ? 1.55 : 1.2);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d) * 1.12, 1, d / Math.max(w, d) * 1.12);
    roof.castShadow = true;
    hGroup.add(roof);

    // Front porch deck & awning
    const porch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.3, 2.4), concreteMat);
    porch.position.set(0, 0.15, d / 2 + 1.1);
    porch.receiveShadow = true;
    hGroup.add(porch);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.22, 2.5), roofMat);
    awning.position.set(0, 3.05, d / 2 + 1.05);
    awning.castShadow = true;
    hGroup.add(awning);

    // Porch pillars
    [-w * 0.25, w * 0.25].forEach((px) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.22), stuccoMat);
      pil.position.set(px, 1.5, d / 2 + 2.05);
      hGroup.add(pil);
    });

    // Door & glowing windows
    const doorMat = new THREE.MeshStandardMaterial({ color: isCJHome ? 0x1f5c35 : 0x5c3a22, roughness: 0.75 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.35, 0.16), doorMat);
    door.position.set(0, 1.35, d / 2 + 0.04);
    hGroup.add(door);

    const winMat = new THREE.MeshStandardMaterial({
      color: 0x3f5e73,
      emissive: 0xffd185,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    buildingEmissives.push(winMat);
    [-3.1, 3.1].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.4, 0.12), winMat);
      win.position.set(wx, 2.1, d / 2 + 0.04);
      hGroup.add(win);
      if (isCJHome) {
        const win2 = win.clone();
        win2.position.y = 5.0;
        hGroup.add(win2);
      }
    });

    if (isCJHome) {
      // Iconic driveway basketball hoop
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 8), darkMetal);
      pole.position.set(-5.8, 1.8, d / 2 + 3.2);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.0, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.45 })
      );
      board.position.set(-5.8, 3.4, d / 2 + 2.7);
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.04, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.4 })
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(-5.8, 3.05, d / 2 + 2.35);
      hGroup.add(pole, board, hoop);
    }

    group.add(hGroup);
    // Approximate world collider
    const isEW = Math.abs(Math.sin(rotY)) > 0.7;
    addBoxCollider(cx, cz, isEW ? d : w, isEW ? w : d, h);
  };

  // CJ's family house facing west right down Grove St toward downtown skyline!
  buildHouse(160, 20, -Math.PI / 2, 0xe7dec8, roofGreen, true);
  // Surrounding Grove neighbor houses
  buildHouse(139, -7, 0.18, 0xddd1b8, roofTerracotta);
  buildHouse(118, -5, 0.45, 0xc7d1c3, roofSlate);
  buildHouse(141, 47, Math.PI - 0.2, 0xd8c3a5, roofGreen);
  buildHouse(119, 45, Math.PI - 0.48, 0xe0d6c2, roofTerracotta);

  // Wooden yard fence behind CJ's house
  const fenceBack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 52), fenceWoodMat);
  fenceBack.position.set(171, 0.9, 20);
  fenceBack.castShadow = true;
  group.add(fenceBack);
  addBoxCollider(171, 20, 0.8, 52, 2);

  // Grove St. street sign banner at the entrance to cul-de-sac
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.2, 8), darkMetal);
  signPole.position.set(103, 2.6, 11.5);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.15, 0.18),
    new THREE.MeshStandardMaterial({ map: textures.groveSign, roughness: 0.45 })
  );
  signBoard.position.set(103, 4.9, 11.5);
  group.add(signPole, signBoard);

  // 4. Downtown Skyline District (Blocks West & North-West)
  const buildSkyscraper = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    facadeIdx: number,
    stepped = true,
    hasAntenna = false
  ) => {
    const f = textures.facades[facadeIdx % textures.facades.length];
    const map = f.map.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(h / 16)));
    const emap = f.emissiveMap.clone();
    emap.needsUpdate = true;
    emap.repeat.copy(map.repeat);

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissive: 0xffffff,
      emissiveMap: emap,
      emissiveIntensity: 0.25,
      roughness: facadeIdx === 2 ? 0.24 : 0.62,
      metalness: facadeIdx === 2 ? 0.45 : 0.12,
    });
    buildingEmissives.push(mat);

    const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    main.position.set(cx, h / 2, cz);
    main.castShadow = true;
    main.receiveShadow = true;
    group.add(main);

    // Roof parapet trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.85, d + 0.6), darkMetal);
    roof.position.set(cx, h + 0.35, cz);
    group.add(roof);

    if (stepped && h > 28) {
      const topH = h * 0.22;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, topH, d * 0.68), mat);
      top.position.set(cx, h + topH / 2, cz);
      top.castShadow = true;
      group.add(top);

      if (hasAntenna) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 16, 8), darkMetal);
        spire.position.set(cx, h + topH + 8, cz);
        group.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2d20, emissiveIntensity: 1.5 })
        );
        beacon.position.set(cx, h + topH + 16.2, cz);
        group.add(beacon);
      }
    }

    // Ground floor awning
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.2, 0.35, d + 1.2),
      new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.65 })
    );
    awning.position.set(cx, 3.8, cz);
    group.add(awning);

    addBoxCollider(cx, cz, w, d, h);
  };

  // Northwest block (-85, -85)
  buildSkyscraper(-96, -96, 22, 22, 58, 0, true, true);
  buildSkyscraper(-72, -94, 18, 22, 38, 1, true, false);
  buildSkyscraper(-96, -70, 20, 16, 30, 3, false, false);
  buildSkyscraper(-72, -70, 18, 18, 46, 2, true, false);

  // North-central landmark block (-15, -85)
  buildSkyscraper(-15, -85, 26, 26, 76, 2, true, true); // Iconic tall Grove Tower
  buildSkyscraper(-34, -72, 12, 16, 32, 4, false, false);
  buildSkyscraper(4, -96, 12, 14, 28, 1, false, false);

  // Northeast commercial block (+55, -85)
  buildSkyscraper(42, -92, 20, 20, 36, 4, true, false);
  buildSkyscraper(68, -90, 20, 24, 48, 0, true, false);
  buildSkyscraper(56, -68, 36, 12, 22, 3, false, false);

  // Mid-west skyline block (-85, -15)
  buildSkyscraper(-96, -26, 20, 22, 42, 1, true, false);
  buildSkyscraper(-72, -26, 18, 22, 52, 2, true, true);
  buildSkyscraper(-85, 2, 38, 14, 24, 4, false, false);

  // Central Plaza Fountain (-15, -15) — open breathable city square!
  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(46, 0.18, 46), concreteMat);
  plazaPad.position.set(-15, 0.07, -15);
  plazaPad.receiveShadow = true;
  group.add(plazaPad);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 0.9, 28), concreteMat);
  basin.position.set(-15, 0.55, -15);
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);
  addBoxCollider(-15, -15, 14.4, 14.4, 2);

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.3, 6.3, 0.2, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x3aa4c2, roughness: 0.1, clearcoat: 1.0 })
  );
  fountainWater.position.set(-15, 0.94, -15);
  group.add(fountainWater);

  const fSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.4, 3.8, 12), concreteMat);
  fSpire.position.set(-15, 2.3, -15);
  group.add(fSpire);

  // 5. Commercial Strip: Cluck & Burger Diner + Pay 'n' Spray Garage (x: 28..82, z: -42..12)
  // Diner
  const diner = new THREE.Mesh(
    new THREE.BoxGeometry(22, 6.5, 14),
    new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.78 })
  );
  diner.position.set(42, 3.25, -30);
  diner.castShadow = true;
  diner.receiveShadow = true;
  group.add(diner);
  const dinerBand = new THREE.Mesh(
    new THREE.BoxGeometry(22.4, 1.1, 14.4),
    new THREE.MeshStandardMaterial({ color: 0xb9312a, roughness: 0.45 })
  );
  dinerBand.position.set(42, 5.9, -30);
  group.add(dinerBand);
  const dinerSignMesh = new THREE.Mesh(
    new THREE.BoxGeometry(11, 2.6, 0.35),
    new THREE.MeshStandardMaterial({ map: textures.dinerSign, roughness: 0.35, emissive: 0x441812, emissiveIntensity: 0.5 })
  );
  dinerSignMesh.position.set(42, 8.0, -24);
  group.add(dinerSignMesh);
  addBoxCollider(42, -30, 22, 14, 7);

  // Pay 'n' Spray open-front garage bay (drive inside to repaint/repair!)
  const sprayZone = { x: 64, z: -4, radius: 5.5 };
  const garageMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a7, roughness: 0.8 });
  const gRoof = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 13), new THREE.MeshStandardMaterial({ color: 0x1a5e39, roughness: 0.55 }));
  gRoof.position.set(64, 5.4, -4);
  gRoof.castShadow = true;
  group.add(gRoof);
  const gWallBack = new THREE.Mesh(new THREE.BoxGeometry(14, 5.0, 0.9), garageMat);
  gWallBack.position.set(64, 2.5, -10);
  const gWallL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.0, 12.2), garageMat);
  gWallL.position.set(57.4, 2.5, -4);
  const gWallR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.0, 12.2), garageMat);
  gWallR.position.set(70.6, 2.5, -4);
  group.add(gWallBack, gWallL, gWallR);
  addBoxCollider(64, -10, 14, 1.2, 6);
  addBoxCollider(57.4, -4, 1.2, 12.2, 6);
  addBoxCollider(70.6, -4, 1.2, 12.2, 6);

  const spraySignMesh = new THREE.Mesh(
    new THREE.BoxGeometry(11, 2.3, 0.3),
    new THREE.MeshStandardMaterial({ map: textures.spraySign, roughness: 0.35, emissive: 0x0e3b22, emissiveIntensity: 0.7 })
  );
  spraySignMesh.position.set(64, 6.8, 2.6);
  group.add(spraySignMesh);

  // Glowing floor circle inside Pay 'n' Spray
  const sprayFloor = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 28),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.1, side: THREE.DoubleSide })
  );
  sprayFloor.rotation.x = -Math.PI / 2;
  sprayFloor.position.set(64, 0.14, -4);
  group.add(sprayFloor);

  // 6. Grove Basketball Court Park (x: 28..82, z: 28..82)
  const parkLawn = new THREE.Mesh(new THREE.BoxGeometry(50, 0.15, 50), grassMat);
  parkLawn.position.set(55, 0.075, 55);
  parkLawn.receiveShadow = true;
  group.add(parkLawn);

  const courtMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 16),
    new THREE.MeshStandardMaterial({
      map: textures.court,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.set(55, 0.17, 55);
  courtMesh.receiveShadow = true;
  group.add(courtMesh);

  // Two basketball hoops
  [-13.5, 13.5].forEach((hx) => {
    const dir = hx > 0 ? -1 : 1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.2, 8), darkMetal);
    pole.position.set(55 + hx, 2.1, 55);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.4, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xf6f3eb, roughness: 0.4 })
    );
    board.position.set(55 + hx + dir * 0.65, 3.7, 55);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.045, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.4 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(55 + hx + dir * 1.05, 3.3, 55);
    group.add(pole, board, rim);
  });

  // 7. South-Central Apartments & Westside Block
  buildSkyscraper(-85, 55, 38, 16, 18, 3, false, false);
  buildSkyscraper(-85, 74, 28, 12, 14, 1, false, false);
  buildSkyscraper(-15, 55, 42, 18, 22, 4, false, false);

  // 8. Santa Cruz Beach Boardwalk & Pier (South Edge)
  const pierMat = new THREE.MeshStandardMaterial({ map: textures.boardwalk, roughness: 0.88 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 74), pierMat);
  pier.position.set(-15, 0.35, 136);
  pier.castShadow = true;
  pier.receiveShadow = true;
  group.add(pier);

  // Smooth sloped wooden ramp connecting Ocean Blvd to Pier deck (no 0.57m step!)
  const pierRampGeo = new THREE.BoxGeometry(15.6, 0.24, 5.2);
  const pierRamp = new THREE.Mesh(pierRampGeo, pierMat);
  pierRamp.position.set(-15, 0.3, 97.6);
  pierRamp.rotation.x = -0.115;
  pierRamp.receiveShadow = true;
  group.add(pierRamp);

  // Pier wooden pilings into ocean
  for (let pz = 104; pz <= 170; pz += 11) {
    [-7.1, 7.1].forEach((px) => {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 3.6, 8), fenceWoodMat);
      piling.position.set(-15 + px, -0.9, pz);
      group.add(piling);
    });
    // Pier railing posts
    [-7.5, 7.5].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.15, 0.22), fenceWoodMat);
      post.position.set(-15 + px, 1.25, pz);
      group.add(post);
    });
  }
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 72), fenceWoodMat);
  railL.position.set(-22.5, 1.78, 136);
  const railR = railL.clone();
  railR.position.x = -7.5;
  group.add(railL, railR);

  // Lifeguard tower on beach
  const lgBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.8, 4.2), new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.72 }));
  lgBase.position.set(32, 1.9, 118);
  lgBase.castShadow = true;
  const lgRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.5, 4), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 }));
  lgRoof.position.set(32, 4.5, 118);
  lgRoof.rotation.y = Math.PI / 4;
  group.add(lgBase, lgRoof);
  addBoxCollider(32, 118, 4.2, 4.2, 5);

  // Beach umbrellas
  const umbColors = [0xd94826, 0x228be6, 0xf59f00, 0x2b8a3e];
  [
    [-46, 116],
    [-64, 121],
    [14, 115],
    [54, 122],
    [76, 116],
  ].forEach(([ux, uz], i) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), darkMetal);
    pole.position.set(ux, 1.4, uz);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.75 })
    );
    top.position.set(ux, 2.7, uz);
    top.castShadow = true;
    group.add(pole, top);
  });

  // 9. Vinewood Hills Backdrop + Giant "GROVE CITY" Sign
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x5c7240, roughness: 0.96 });
  const hillSpecs = [
    [-110, -172, 110, 26, 52],
    [-15, -182, 130, 34, 60],
    [95, -176, 120, 28, 54],
    [215, -155, 95, 22, 62],
    [-215, -145, 95, 24, 62],
  ];
  hillSpecs.forEach(([hx, hz, w, h, d]) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hillMat);
    hill.scale.set(w, h, d);
    hill.position.set(hx, -h * 0.15, hz);
    hill.receiveShadow = true;
    group.add(hill);
  });

  // Giant Hollywood-style "GROVE CITY" letters on the northern hill
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 192;
  const sctx = signCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, 1024, 192);
  sctx.fillStyle = '#f8f5ec';
  sctx.font = 'bold 136px Oswald, sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.shadowColor = 'rgba(0,0,0,0.45)';
  sctx.shadowBlur = 14;
  sctx.fillText('GROVE CITY', 512, 104);
  const hillSignTex = new THREE.CanvasTexture(signCanvas);
  hillSignTex.colorSpace = THREE.SRGBColorSpace;
  const hillSign = new THREE.Mesh(
    new THREE.PlaneGeometry(86, 16),
    new THREE.MeshBasicMaterial({ map: hillSignTex, transparent: true, side: THREE.DoubleSide })
  );
  hillSign.position.set(-15, 22, -142);
  group.add(hillSign);

  // 10. Billboards along major avenues
  const buildBillboard = (bx: number, bz: number, rotY: number, tex: THREE.CanvasTexture) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    bg.rotation.y = rotY;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 11, 8), darkMetal);
    post.position.y = 5.5;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(14, 7, 0.45),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })
    );
    panel.position.y = 11.5;
    panel.castShadow = true;
    bg.add(post, panel);
    group.add(bg);
  };
  buildBillboard(28, 10, -Math.PI / 4, textures.billboardGrove);
  buildBillboard(-58, 82, 0.2, textures.billboardBeach);

  // 11. Stunt Ramps (fixed rotation so high end matches dirX/dirZ & placed clear of AI traffic lanes!)
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.72 });
  const addRamp = (cx: number, cz: number, rotY: number, w = 6.2, l = 11, h = 2.6) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(l, 0);
    shape.lineTo(l, h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(-l / 2, 0, -w / 2);
    const mesh = new THREE.Mesh(geo, rampMat);
    mesh.position.set(cx, 0.11, cz);
    // Align local +X (high end) with world direction (sin(rotY), cos(rotY))
    mesh.rotation.y = rotY - Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    ramps.push({
      x: cx,
      z: cz,
      halfW: w / 2 + 0.5,
      halfL: l / 2 + 0.5,
      dirX: Math.sin(rotY),
      dirZ: Math.cos(rotY),
      height: h,
    });
  };
  addRamp(-15, 16.5, -Math.PI / 2); // Central Avenue Westbound launch (clear of eastbound traffic)
  addRamp(16.5, 62, 0); // Southbound towards Ocean Blvd
  addRamp(48, 110, -Math.PI / 2); // Scenic Beach sand stunt ramp

  // 12. California Palm Trees (tall curved trunks + feathery fronds!)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.94 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.8, side: THREE.DoubleSide });
  const addPalm = (px: number, pz: number, h = 11.5, lean = 0.08) => {
    const palm = new THREE.Group();
    palm.position.set(px, 0, pz);
    palm.rotation.y = Math.random() * Math.PI * 2;
    const segs = 5;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < segs; i++) {
      const segH = h / segs;
      const rB = 0.34 - i * 0.04;
      const rT = 0.28 - i * 0.035;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, segH + 0.12, 7), trunkMat);
      seg.position.set(cx, cy + segH / 2, 0);
      seg.rotation.z = -lean * (i + 1) * 0.35;
      seg.castShadow = true;
      palm.add(seg);
      cx += Math.sin(lean * (i + 1) * 0.35) * segH;
      cy += Math.cos(lean * (i + 1) * 0.35) * segH;
    }
    const crown = new THREE.Group();
    crown.position.set(cx, cy, 0);
    for (let f = 0; f < 7; f++) {
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 4.4), frondMat);
      const ang = (f / 7) * Math.PI * 2;
      frond.position.set(Math.sin(ang) * 1.9, -0.35, Math.cos(ang) * 1.9);
      frond.rotation.y = ang;
      frond.rotation.x = 0.42;
      frond.castShadow = true;
      crown.add(frond);
    }
    palm.add(crown);
    group.add(palm);
  };

  // Palms lining Ocean Blvd, Grove Cul-de-Sac, and Downtown Plaza
  for (let x = -125; x <= 110; x += 24) {
    addPalm(x, 100, 10.5 + (Math.abs(x) % 5) * 0.7, 0.12);
  }
  addPalm(culDeSac.x, culDeSac.z, 12.5, 0.06);
  addPalm(148, 4, 10.5, 0.1);
  addPalm(148, 36, 11.2, 0.1);
  addPalm(112, 4, 10.0, 0.08);
  addPalm(112, 36, 10.8, 0.09);
  addPalm(-32, -32, 11, 0.07);
  addPalm(2, -32, 11.5, 0.09);
  addPalm(-32, 2, 10.5, 0.06);
  addPalm(2, 2, 10.8, 0.08);
  addPalm(32, 34, 9.8, 0.08);
  addPalm(78, 34, 10.5, 0.08);
  addPalm(32, 76, 10.2, 0.09);
  addPalm(78, 76, 9.9, 0.07);

  // 13. Streetlamps along avenues
  const addStreetLamp = (lx: number, lz: number, rotY = 0) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    lg.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 6), darkMetal);
    pole.position.y = 3.6;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.8), darkMetal);
    arm.position.set(0, 7.1, 0.8);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.7), lampBulbs);
    bulb.position.set(0, 6.95, 1.4);
    lg.add(pole, arm, bulb);
    group.add(lg);
  };
  for (let x = -100; x <= 80; x += 36) {
    addStreetLamp(x, 11.5, 0);
    addStreetLamp(x, 28.5, Math.PI);
    addStreetLamp(x, -41.5, 0);
    addStreetLamp(x, 81.5, 0);
  }

  // 14. Collectible Green Grove Tokens scattered across the city
  const tokenCoords: Array<[number, number]> = [
    [132, 12], // Cul-de-sac intro token
    [76, 20],
    [55, 55], // Basketball court center
    [55, -18], // Outside Diner
    [-15, -5], // Plaza Fountain
    [-15, -50], // Downtown north
    [-85, -50], // Skyline west
    [-15, 126], // End-approach of Ocean Pier
    [-15, 162], // Tip of Ocean Pier!
    [40, 90], // Coastal Blvd
    [-70, 90], // Beach west
    [-120, 20], // Westside Hwy
  ];

  const tokenGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.18, 18);
  tokenGeo.rotateX(Math.PI / 2);
  const tokenMat = new THREE.MeshPhysicalMaterial({
    color: 0x38d96c,
    emissive: 0x16a34a,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.8,
    clearcoat: 1.0,
  });

  const tokens: TokenPickup[] = tokenCoords.map(([tx, tz]) => {
    const tg = new THREE.Group();
    const coin = new THREE.Mesh(tokenGeo, tokenMat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.08, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.75 })
    );
    tg.add(coin, ring);
    const baseY = tz > 100 && Math.abs(tx + 15) < 9 ? 1.85 : 1.35;
    tg.position.set(tx, baseY, tz);
    group.add(tg);
    return { mesh: tg, x: tx, z: tz, collected: false, baseY };
  });

  // 15. Cycling Street Missions across every district!
  const missions: MissionDef[] = [
    {
      id: 1,
      title: 'Welcome Home Run',
      subtitle: 'Head west to the Downtown Plaza fountain',
      reward: 500,
      respect: 15,
      targetX: -15,
      targetZ: 2,
    },
    {
      id: 2,
      title: 'Diner Drop-Off',
      subtitle: 'Cruise over to Cluck & Burger on Grove Ave',
      reward: 650,
      respect: 18,
      targetX: 42,
      targetZ: -16,
      vehicleRecommended: true,
    },
    {
      id: 3,
      title: 'Sunset Pier Cruise',
      subtitle: 'Reach the far end of Ocean Pier',
      reward: 900,
      respect: 25,
      targetX: -15,
      targetZ: 158,
      vehicleRecommended: true,
    },
    {
      id: 4,
      title: 'Court Check-In',
      subtitle: 'Swing by the Grove Basketball Park',
      reward: 600,
      respect: 16,
      targetX: 55,
      targetZ: 55,
    },
    {
      id: 5,
      title: 'Skyline Sprint',
      subtitle: 'Race up to North Downtown Tower',
      reward: 1100,
      respect: 30,
      targetX: -15,
      targetZ: -50,
      vehicleRecommended: true,
    },
    {
      id: 6,
      title: 'Back to Grove',
      subtitle: 'Return to CJ’s house in the cul-de-sac',
      reward: 800,
      respect: 22,
      targetX: 132,
      targetZ: 28,
      vehicleRecommended: true,
    },
  ];

  // 16. Traffic Loop Lanes (clean right-hand lanes on city road grid)
  const trafficLanes: TrafficLane[] = [
    {
      points: [
        { x: -116.5, z: -116.5 },
        { x: 86.5, z: -116.5 },
        { x: 86.5, z: 86.5 },
        { x: -116.5, z: 86.5 },
      ],
    },
    {
      points: [
        { x: 93.5, z: -123.5 },
        { x: -123.5, z: -123.5 },
        { x: -123.5, z: 93.5 },
        { x: 93.5, z: 93.5 },
      ],
    },
    {
      points: [
        { x: -46.5, z: 23.5 },
        { x: 86.5, z: 23.5 },
        { x: 86.5, z: -46.5 },
        { x: -46.5, z: -46.5 },
      ],
    },
  ];

  // Sidewalk pedestrian walking paths (clean of vehicle center lanes on pier!)
  const pedPaths = [
    { ax: -42, az: 11, bx: 12, bz: 11 },
    { ax: 28, az: 11, bx: 82, bz: 11 },
    { ax: 28, az: 29, bx: 82, bz: 29 },
    { ax: -42, az: -41, bx: 12, bz: -41 },
    { ax: -42, az: 81, bx: 12, bz: 81 },
    { ax: 28, az: 81, bx: 82, bz: 81 },
    { ax: -40, az: 102, bx: 10, bz: 102 },
    { ax: -20.4, az: 108, bx: -20.4, bz: 162 },
    { ax: -9.6, az: 108, bx: -9.6, bz: 162 },
  ];

  const getDistrict = (x: number, z: number) => {
    if (z > 100) return 'Ocean Pier Beach';
    if (x > 102 && z > -20 && z < 60) return 'Grove Cul-de-Sac';
    if (x > 25 && z > 25 && z < 92) return 'Grove Park';
    if (x > 25 && z < 20 && z > -48) return 'Commercial Strip';
    if (z < -48 && x < 25) return 'Downtown Skyline';
    if (x < -48 && z < 20) return 'Civic Plaza';
    if (z > 76) return 'Ocean Blvd';
    return 'Central Grove';
  };

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
      }
    });
  };

  return {
    group,
    colliders,
    ramps,
    tokens,
    missions,
    sprayZone,
    fountainWater,
    oceanMesh,
    lampBulbs,
    buildingEmissives,
    trafficLanes,
    pedPaths,
    roadLines,
    culDeSac,
    getDistrict,
    dispose,
  };
}
