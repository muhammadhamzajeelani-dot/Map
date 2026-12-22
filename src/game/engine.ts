import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCityTextures } from './textures';
import { createCJCharacter, createPedestrian, type Pedestrian } from './character';
import { createCyberpunkBike, createVehicle, type VehicleKind, type VehicleRig } from './vehicles';
import { buildCity, type CityBuildResult, type TrafficLane } from './city';
import { SoundManager } from './audio';
import {
  DEFAULT_STYLE,
  type CameraMode,
  type CharacterStyle,
  type HudSnapshot,
  type RadarEntity,
  type SavedProgress,
  type TimeOfDay,
} from './types';

const STORAGE_KEY = 'grove_city_streets_v1';

interface CarEntity {
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  velY: number;
  steerAngle: number;
  grounded: boolean;
  isTraffic: boolean;
  lane?: TrafficLane;
  wpIdx?: number;
  laneSpeed?: number;
  airTime: number;
  hornCooldown: number;
}

interface PedEntity {
  ped: Pedestrian;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  t: number;
  dir: number;
  speed: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRoadData?: (roads: CityBuildResult['roadLines'], cul: CityBuildResult['culDeSac']) => void;
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      cash: typeof parsed.cash === 'number' ? parsed.cash : 350,
      respect: typeof parsed.respect === 'number' ? parsed.respect : 5,
      missionsCompleted: typeof parsed.missionsCompleted === 'number' ? parsed.missionsCompleted : 0,
      bestJump: typeof parsed.bestJump === 'number' ? parsed.bestJump : 0,
      style: { ...DEFAULT_STYLE, ...(parsed.style ?? {}) },
    };
  } catch {
    return {
      cash: 350,
      respect: 5,
      missionsCompleted: 0,
      bestJump: 0,
      style: { ...DEFAULT_STYLE },
    };
  }
}

function saveProgress(p: SavedProgress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export class GroveCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isTouchDevice: boolean;
  private lastW = 0;
  private lastH = 0;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private resizeTimer = 0;

  private textures: ReturnType<typeof createCityTextures>;
  private city: CityBuildResult;
  private cj: ReturnType<typeof createCJCharacter>;
  private audio = new SoundManager();

  // Lighting & Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;
  private timeOfDay: TimeOfDay = 'golden';
  private cameraMode: CameraMode = 'follow';

  // Gameplay state
  private started = false;
  private progress: SavedProgress;
  private missionIndex = 0;
  private toastText = '';
  private toastSub = '';
  private toastTimer = 0;

  // Player state
  private px = 122;
  private py = 0;
  private pz = 20;
  private pYaw = -Math.PI / 2;
  private pVelY = 0;
  private pSpeed = 0;
  private pGrounded = true;
  private stamina = 100;
  private health = 100;
  private activeCar: CarEntity | null = null;
  private sprayCooldown = 0;

  // Entities
  private cars: CarEntity[] = [];
  private peds: PedEntity[] = [];
  private particles: Particle[] = [];
  private missionBeacon: THREE.Group;
  private playerShadow: THREE.Mesh;

  // Camera rig
  private camYaw = -Math.PI / 2;
  private camPitch = 0.28;
  private dragging = false;
  private dragPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private orbitTitleAngle = 0.4;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchJump = false;

  // Scratch vectors (zero GC in loop)
  private readonly _vA = new THREE.Vector3();
  private readonly _vB = new THREE.Vector3();
  private readonly _camDesired = new THREE.Vector3();
  private readonly _camLook = new THREE.Vector3();
  private hudAccum = 0;
  private clockElapsed = 0;

  private readonly SPRAY_COLORS = [0x1f6e3d, 0xb92b27, 0x1d5b9c, 0xd4a017, 0xe8e4dc, 0x26282e, 0xc95a2b, 0x4f356b];

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.progress = loadProgress();

    // Detect software WebGL per renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.isTouchDevice =
      window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isTouchDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Cap DPR at 1.25 on mobile touch GPUs to prevent overheating & hangs during multi-touch!
    const dpr = this.isSoftwareGl ? 1 : this.isTouchDevice ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.lastW = container.clientWidth || window.innerWidth;
    this.lastH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(this.lastW, this.lastH);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xeab880, 0.0026);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.25, 620);

    // Studio RoomEnvironment PMREM for crisp car paint & chrome reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Procedural vertical gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2f5d8a') },
        midColor: { value: new THREE.Color('#d98d5c') },
        horizonColor: { value: new THREE.Color('#f5cfa0') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.22, h));
          col = mix(col, topColor, smoothstep(0.18, 0.72, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    // Balanced 3-point warm/cool outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9bc4e8, 0x8f6b48, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b0, 2.2);
    this.sunLight.position.set(-140, 120, -60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isTouchDevice ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 420;
    const d = 145;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build textures & city
    this.textures = createCityTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.city = buildCity(this.textures);
    this.scene.add(this.city.group);
    this.callbacks.onRoadData?.(this.city.roadLines, this.city.culDeSac);

    // Build CJ character
    this.cj = createCJCharacter(this.progress.style);
    this.cj.root.position.set(this.px, this.py, this.pz);
    this.cj.root.rotation.y = this.pYaw;
    this.scene.add(this.cj.root);

    // Grounded soft contact shadow under CJ
    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.set(this.px, 0.14, this.pz);
    this.scene.add(this.playerShadow);

    // Golden Mission Beacon Ring + Column
    this.missionBeacon = new THREE.Group();
    const mRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.24, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    mRing.rotation.x = Math.PI / 2;
    mRing.position.y = 0.4;
    const mBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.2, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mBeam.position.y = 13;
    this.missionBeacon.add(mRing, mBeam);
    this.scene.add(this.missionBeacon);
    this.updateMissionBeacon();

    // Spawn parked hero cars + cruising city traffic + pedestrians
    this.spawnVehicles();
    this.spawnPedestrians();
    this.setTimeOfDay('golden');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitHud();
    this.loop();
  }

  private spawnVehicles() {
    // Spawn user's hero Cyberpunk Bike right next to CJ at the Grove St. spawn point!
    const bikeX = 121.4;
    const bikeZ = 22.8;
    const bikeYaw = -Math.PI / 2;
    const bikeRig = createCyberpunkBike(this.renderer.capabilities.getMaxAnisotropy());
    bikeRig.group.position.set(bikeX, 0.12, bikeZ);
    bikeRig.group.rotation.y = bikeYaw;
    this.scene.add(bikeRig.group);
    this.cars.push({
      rig: bikeRig,
      x: bikeX,
      y: 0.12,
      z: bikeZ,
      yaw: bikeYaw,
      speed: 0,
      velY: 0,
      steerAngle: 0,
      grounded: true,
      isTraffic: false,
      airTime: 0,
      hornCooldown: 0,
    });

    const parked: Array<{ kind: VehicleKind; x: number; z: number; yaw: number; color?: number }> = [
      { kind: 'lowrider', x: 125.0, z: 29.0, yaw: -Math.PI / 2, color: 0x206e3a }, // Hero Grove Classic nearby
      { kind: 'lowrider', x: 147, z: 26, yaw: -Math.PI / 2, color: 0x1a562d }, // Driveway Grove Classic at CJ's house
      { kind: 'muscle', x: 120, z: 9, yaw: Math.PI / 4, color: 0xc22b26 }, // Red muscle coupe across cul-de-sac
      { kind: 'taxi', x: 40, z: -15, yaw: Math.PI / 2 }, // Outside diner
      { kind: 'convertible', x: 55, z: 80, yaw: -Math.PI / 2, color: 0xe6e1d4 }, // Beach park cruiser
      { kind: 'police', x: -15, z: 12, yaw: -Math.PI / 2 }, // Downtown Plaza patrol
      { kind: 'muscle', x: -65, z: 83, yaw: Math.PI / 2, color: 0xd97706 }, // Sunset orange coupe near beach
      { kind: 'van', x: 78, z: -4, yaw: Math.PI }, // Utility van near Pay 'n' Spray
    ];

    parked.forEach((p) => {
      const rig = createVehicle(p.kind, p.color);
      rig.group.position.set(p.x, 0.1, p.z);
      rig.group.rotation.y = p.yaw;
      this.scene.add(rig.group);
      this.cars.push({
        rig,
        x: p.x,
        y: 0.1,
        z: p.z,
        yaw: p.yaw,
        speed: 0,
        velY: 0,
        steerAngle: 0,
        grounded: true,
        isTraffic: false,
        airTime: 0,
        hornCooldown: 0,
      });
    });

    // Autonomous cruising traffic cars on the loop lanes
    const trafficDefs: Array<{ kind: VehicleKind; laneIdx: number; wp: number; color?: number }> = [
      { kind: 'taxi', laneIdx: 0, wp: 0 },
      { kind: 'lowrider', laneIdx: 0, wp: 2, color: 0x3b5998 },
      { kind: 'van', laneIdx: 1, wp: 1, color: 0xd6d1c4 },
      { kind: 'police', laneIdx: 1, wp: 3 },
      { kind: 'muscle', laneIdx: 2, wp: 0, color: 0x1e6091 },
      { kind: 'convertible', laneIdx: 2, wp: 2, color: 0x9b2c2c },
    ];

    trafficDefs.forEach((t) => {
      const lane = this.city.trafficLanes[t.laneIdx];
      const pt = lane.points[t.wp];
      const next = lane.points[(t.wp + 1) % lane.points.length];
      const yaw = Math.atan2(next.x - pt.x, next.z - pt.z);
      const rig = createVehicle(t.kind, t.color);
      rig.group.position.set(pt.x, 0.1, pt.z);
      rig.group.rotation.y = yaw;
      this.scene.add(rig.group);
      this.cars.push({
        rig,
        x: pt.x,
        y: 0.1,
        z: pt.z,
        yaw,
        speed: 10.5,
        velY: 0,
        steerAngle: 0,
        grounded: true,
        isTraffic: true,
        lane,
        wpIdx: (t.wp + 1) % lane.points.length,
        laneSpeed: 9 + Math.random() * 4.5,
        airTime: 0,
        hornCooldown: 0,
      });
    });
  }

  private spawnPedestrians() {
    const shirts = [0x2b6cb0, 0xc53030, 0xd69e2e, 0x2f855a, 0xedf2f7, 0x6b46c1, 0xdd6b20];
    const pants = [0x2d3748, 0x3b5375, 0x8b7e66, 0x1a202c];
    const skins = ['#6d4428', '#8d5b37', '#c89b74', '#4d2e1b', '#b47f57'];

    this.city.pedPaths.forEach((path, idx) => {
      for (let k = 0; k < 2; k++) {
        const ped = createPedestrian(
          shirts[(idx * 2 + k) % shirts.length],
          pants[(idx + k) % pants.length],
          skins[(idx + k * 3) % skins.length]
        );
        const t = k === 0 ? 0.2 : 0.78;
        const x = THREE.MathUtils.lerp(path.ax, path.bx, t);
        const z = THREE.MathUtils.lerp(path.az, path.bz, t);
        ped.group.position.set(x, 0.12, z);
        this.scene.add(ped.group);
        this.peds.push({
          ped,
          ax: path.ax,
          az: path.az,
          bx: path.bx,
          bz: path.bz,
          t,
          dir: k === 0 ? 1 : -1,
          speed: 0.045 + Math.random() * 0.03,
        });
      }
    });
  }

  private spawnParticle(x: number, y: number, z: number, color: number, vx: number, vy: number, vz: number, size = 0.28, life = 0.45) {
    if (this.particles.length > 60) return;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.particles.push({ mesh, vx, vy, vz, life, maxLife: life });
  }

  private updateMissionBeacon() {
    const m = this.city.missions[this.missionIndex % this.city.missions.length];
    const gy = this.groundHeightAt(m.targetX, m.targetZ);
    this.missionBeacon.position.set(m.targetX, gy + 0.05, m.targetZ);
  }

  private showToast(text: string, sub: string) {
    this.toastText = text;
    this.toastSub = sub;
    this.toastTimer = 3.2;
  }

  // Public API for React UI
  startGame() {
    this.started = true;
    this.audio.unlock();
    this.camYaw = this.pYaw;
    this.showToast('Cyberpunk Bike Ready', 'Tap Ride Bike or use the touch driving buttons');
    this.emitHud();
  }

  setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    if (tod === 'morning') {
      this.skyMat.uniforms.topColor.value.set('#2c76b8');
      this.skyMat.uniforms.midColor.value.set('#80bce6');
      this.skyMat.uniforms.horizonColor.value.set('#dfeffa');
      (this.scene.fog as THREE.FogExp2).color.set('#cfe4f4');
      (this.scene.fog as THREE.FogExp2).density = 0.0021;
      this.sunLight.color.set('#fff5e0');
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(120, 150, 90);
      this.hemiLight.color.set('#cce8ff');
      this.hemiLight.groundColor.set('#7a7d5c');
      this.hemiLight.intensity = 0.95;
      this.renderer.toneMappingExposure = 1.05;
      this.city.lampBulbs.emissiveIntensity = 0.08;
      this.city.buildingEmissives.forEach((m) => (m.emissiveIntensity = 0.05));
      this.cars.forEach((c) => {
        c.rig.headlightMat.emissiveIntensity = c.rig.isBike ? 0.9 : 0.12;
        c.rig.headlightBeamMat.opacity = c.rig.isBike ? 0.04 : 0;
        if (c.rig.underglowMat) c.rig.underglowMat.opacity = 0.25;
      });
    } else if (tod === 'golden') {
      this.skyMat.uniforms.topColor.value.set('#315b85');
      this.skyMat.uniforms.midColor.value.set('#d98d5c');
      this.skyMat.uniforms.horizonColor.value.set('#f5cfa0');
      (this.scene.fog as THREE.FogExp2).color.set('#eab880');
      (this.scene.fog as THREE.FogExp2).density = 0.0025;
      this.sunLight.color.set('#ffd49e');
      this.sunLight.intensity = 2.25;
      this.sunLight.position.set(-160, 72, -30);
      this.hemiLight.color.set('#9ec5e8');
      this.hemiLight.groundColor.set('#8a5f3b');
      this.hemiLight.intensity = 0.85;
      this.renderer.toneMappingExposure = 1.1;
      this.city.lampBulbs.emissiveIntensity = 0.45;
      this.city.buildingEmissives.forEach((m) => (m.emissiveIntensity = 0.35));
      this.cars.forEach((c) => {
        c.rig.headlightMat.emissiveIntensity = c.rig.isBike ? 1.5 : 0.45;
        c.rig.headlightBeamMat.opacity = c.rig.isBike ? 0.12 : 0.08;
        if (c.rig.underglowMat) c.rig.underglowMat.opacity = 0.55;
      });
    } else {
      this.skyMat.uniforms.topColor.value.set('#0a1020');
      this.skyMat.uniforms.midColor.value.set('#18243d');
      this.skyMat.uniforms.horizonColor.value.set('#2c2e4a');
      (this.scene.fog as THREE.FogExp2).color.set('#1c2236');
      (this.scene.fog as THREE.FogExp2).density = 0.0031;
      this.sunLight.color.set('#8eb4ff');
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(-100, 120, 80);
      this.hemiLight.color.set('#3b5280');
      this.hemiLight.groundColor.set('#1d2028');
      this.hemiLight.intensity = 0.6;
      this.renderer.toneMappingExposure = 1.25;
      this.city.lampBulbs.emissiveIntensity = 2.0;
      this.city.buildingEmissives.forEach((m) => (m.emissiveIntensity = 1.15));
      this.cars.forEach((c) => {
        c.rig.headlightMat.emissiveIntensity = c.rig.isBike ? 2.8 : 2.2;
        c.rig.headlightBeamMat.opacity = c.rig.isBike ? 0.34 : 0.24;
        if (c.rig.underglowMat) c.rig.underglowMat.opacity = 0.9;
      });
    }
    this.emitHud();
  }

  cycleCameraMode() {
    this.cameraMode = this.cameraMode === 'follow' ? 'wide' : this.cameraMode === 'wide' ? 'low' : 'follow';
    this.emitHud();
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  updateStyle(style: CharacterStyle) {
    this.progress.style = { ...style };
    this.cj.applyStyle(this.progress.style);
    saveProgress(this.progress);
  }

  triggerEnterExitCar() {
    this.audio.unlock();
    if (this.activeCar) {
      // Safe exit: try left door, right door, rear, then resolve against buildings so CJ never clips inside walls!
      const c = this.activeCar;
      const offset = c.rig.isBike ? 1.85 : 2.5;
      const candidates: Array<[number, number]> = [
        [c.x + Math.cos(c.yaw) * offset, c.z - Math.sin(c.yaw) * offset],
        [c.x - Math.cos(c.yaw) * offset, c.z + Math.sin(c.yaw) * offset],
        [c.x - Math.sin(c.yaw) * 3.0, c.z - Math.cos(c.yaw) * 3.0],
      ];
      let exitX = candidates[0][0];
      let exitZ = candidates[0][1];
      for (const [tx, tz] of candidates) {
        const test = this.resolveCollisions(tx, tz, 0.55, c.z > 130);
        if (Math.hypot(test.x - tx, test.z - tz) < 0.25) {
          exitX = test.x;
          exitZ = test.z;
          break;
        }
      }
      const safe = this.resolveCollisions(exitX, exitZ, 0.55, c.z > 130);
      this.px = safe.x;
      this.pz = safe.z;
      this.py = this.groundHeightAt(this.px, this.pz);
      this.pYaw = c.yaw;
      this.pVelY = 0;
      this.pGrounded = true;
      c.speed *= 0.2;
      if (c.rig.isBike) {
        c.rig.bodyGroup.rotation.z = 0;
        c.rig.bodyGroup.rotation.x = 0;
      }
      if (this.cj.root.parent !== this.scene) {
        this.scene.add(this.cj.root);
      }
      this.cj.root.position.set(this.px, this.py, this.pz);
      this.cj.root.rotation.set(0, this.pYaw, 0);
      this.activeCar = null;
      this.cj.root.visible = true;
      this.playerShadow.visible = true;
      this.audio.playDoor();
      this.audio.updateEngine(false, 0, false);
      this.emitHud();
      return;
    }

    const nearest = this.findNearestCar(5.5);
    if (nearest) {
      this.activeCar = nearest;
      nearest.isTraffic = false; // Player takes control
      if (nearest.rig.isBike) {
        // Keep CJ visible riding on the Cyberpunk Bike saddle so he leans & wheelies with it!
        nearest.rig.bodyGroup.add(this.cj.root);
        this.cj.root.position.set(0, 0.08, -0.34);
        this.cj.root.rotation.set(0, 0, 0);
        this.cj.root.visible = true;
      } else {
        this.cj.root.visible = false;
      }
      this.playerShadow.visible = false;
      this.camYaw = nearest.yaw;
      this.audio.playDoor();
      this.showToast(
        nearest.rig.name,
        nearest.rig.isBike ? 'Left/Right: Steer · Gas/Brake · Nitro · Drift' : 'Shift: Boost · Space: Drift · H: Horn'
      );
      this.emitHud();
    }
  }

  triggerHorn() {
    if (this.activeCar) {
      this.audio.unlock();
      this.audio.playHorn();
    }
  }

  respawnAtGrove() {
    if (this.activeCar) {
      if (this.activeCar.rig.isBike) {
        this.activeCar.rig.bodyGroup.rotation.set(0, 0, 0);
      }
      this.activeCar = null;
      if (this.cj.root.parent !== this.scene) {
        this.scene.add(this.cj.root);
      }
      this.cj.root.visible = true;
      this.playerShadow.visible = true;
    }
    this.px = 122;
    this.py = 0.12;
    this.pz = 20;
    this.pYaw = -Math.PI / 2;
    this.camYaw = -Math.PI / 2;
    this.pVelY = 0;
    this.cj.root.position.set(this.px, this.py, this.pz);
    this.cj.root.rotation.set(0, this.pYaw, 0);
    // Bring the Cyberpunk Bike back right next to spawn too!
    const bike = this.cars.find((c) => c.rig.isBike);
    if (bike) {
      bike.x = 121.4;
      bike.y = 0.12;
      bike.z = 22.8;
      bike.yaw = -Math.PI / 2;
      bike.speed = 0;
      bike.velY = 0;
      bike.rig.group.position.set(bike.x, bike.y, bike.z);
      bike.rig.group.rotation.y = bike.yaw;
      bike.rig.bodyGroup.rotation.set(0, 0, 0);
    }
    this.showToast('Back at Grove St.', 'Cyberpunk Bike parked beside you');
    this.emitHud();
  }

  setTouchInput(x: number, y: number, sprint: boolean, jump: boolean) {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprint = sprint;
    this.touchJump = jump;
  }

  private findNearestCar(maxDist: number): CarEntity | null {
    let best: CarEntity | null = null;
    let bestD = maxDist;
    for (const c of this.cars) {
      const d = Math.hypot(c.x - this.px, c.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private resolveCollisions(
    x: number,
    z: number,
    radius: number,
    wasOnPier = false
  ): { x: number; z: number; hit: boolean } {
    let nx = THREE.MathUtils.clamp(x, -162, 168);
    let nz = THREE.MathUtils.clamp(z, -135, 170);
    let hit = nx !== x || nz !== z;

    // Proper Ocean Pier bounds so walking/driving against the railings bounces cleanly instead of teleporting back to beach!
    const onPierSpan = nx > -22.2 && nx < -7.8;
    if (wasOnPier && nz > 129) {
      const clampedX = THREE.MathUtils.clamp(nx, -21.6 + radius * 0.5, -8.4 - radius * 0.5);
      if (clampedX !== nx) {
        nx = clampedX;
        hit = true;
      }
      if (nz > 168.5) {
        nz = 168.5;
        hit = true;
      }
    } else if (!onPierSpan && nz > 131) {
      nz = 131;
      hit = true;
    } else if (onPierSpan && nz > 168.5) {
      nz = 168.5;
      hit = true;
    }

    for (const box of this.city.colliders) {
      const cx = THREE.MathUtils.clamp(nx, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(nz, box.minZ, box.maxZ);
      const dx = nx - cx;
      const dz = nz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.001) {
          nx += (dx / dist) * (radius - dist);
          nz += (dz / dist) * (radius - dist);
        } else {
          // Inside box fallback: push out closest edge
          const penL = Math.abs(nx - box.minX);
          const penR = Math.abs(box.maxX - nx);
          const penT = Math.abs(nz - box.minZ);
          const penB = Math.abs(box.maxZ - nz);
          const m = Math.min(penL, penR, penT, penB);
          if (m === penL) nx = box.minX - radius;
          else if (m === penR) nx = box.maxX + radius;
          else if (m === penT) nz = box.minZ - radius;
          else nz = box.maxZ + radius;
        }
      }
    }
    return { x: nx, z: nz, hit };
  }

  private groundHeightAt(x: number, z: number): number {
    // Smooth sloped entrance ramp onto Ocean Pier (z: 95..100 -> y: 0.11..0.68)
    if (x > -23 && x < -7) {
      if (z >= 95 && z < 100) {
        const t = (z - 95) / 5;
        return THREE.MathUtils.lerp(0.11, 0.68, t);
      }
      if (z >= 100 && z <= 173) return 0.68;
    }
    // Check stunt ramps
    for (const r of this.city.ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const forward = dx * r.dirX + dz * r.dirZ;
      const lateral = Math.abs(dx * -r.dirZ + dz * r.dirX);
      if (lateral < r.halfW && Math.abs(forward) < r.halfL) {
        const t = THREE.MathUtils.clamp((forward + r.halfL) / (r.halfL * 2), 0, 1);
        return 0.11 + t * r.height;
      }
    }
    // Raised Downtown Plaza & Grove Basketball Park slabs
    if (x > -38 && x < 8 && z > -38 && z < 8) return 0.16;
    if (x > 30 && x < 80 && z > 30 && z < 80) return 0.16;
    if (z > 98) return 0.02;
    return 0.12;
  }

  private updatePlayerOnFoot(dt: number) {
    let moveFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.touchMoveY;
    let moveRight = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMoveX;
    moveFwd = THREE.MathUtils.clamp(moveFwd, -1, 1);
    moveRight = THREE.MathUtils.clamp(moveRight, -1, 1);

    const inputMag = Math.hypot(moveFwd, moveRight);
    const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    const isSprinting = wantsSprint && inputMag > 0.1 && this.stamina > 4;

    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    const maxSpeed = isSprinting ? 11.2 : 6.1;
    const targetSpeed = inputMag > 0.1 ? maxSpeed * Math.min(1, inputMag) : 0;
    this.pSpeed = THREE.MathUtils.damp(this.pSpeed, targetSpeed, 12, dt);

    if (inputMag > 0.1) {
      // Camera-relative movement direction
      const fwdX = Math.sin(this.camYaw);
      const fwdZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);

      const wx = fwdX * moveFwd + rightX * moveRight;
      const wz = fwdZ * moveFwd + rightZ * moveRight;
      const desiredYaw = Math.atan2(wx, wz);

      let diff = desiredYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * Math.min(1, dt * 11);

      const step = this.pSpeed * dt;
      const wasOnPier = this.px > -22.2 && this.px < -7.8 && this.pz > 100;
      const res = this.resolveCollisions(this.px + (wx / inputMag) * step, this.pz + (wz / inputMag) * step, 0.55, wasOnPier);
      this.px = res.x;
      this.pz = res.z;

      if (this.pGrounded) {
        this.audio.playStep(isSprinting);
      }
      if (!this.dragging) {
        // Gentle auto-align behind CJ when running
        let cDiff = this.pYaw - this.camYaw;
        while (cDiff > Math.PI) cDiff -= Math.PI * 2;
        while (cDiff < -Math.PI) cDiff += Math.PI * 2;
        if (Math.abs(moveRight) > 0.3) {
          this.camYaw += cDiff * Math.min(1, dt * 1.4);
        }
      }
    }

    // Jump & gravity
    const wantsJump = this.keys.has('Space') || this.touchJump;
    if (wantsJump && this.pGrounded) {
      this.pVelY = 8.4;
      this.pGrounded = false;
      this.audio.playJump();
    }

    const groundY = this.groundHeightAt(this.px, this.pz);
    this.pVelY -= 22 * dt;
    this.py += this.pVelY * dt;
    if (this.py <= groundY) {
      this.py = groundY;
      this.pVelY = 0;
      this.pGrounded = true;
    }

    this.cj.root.position.set(this.px, this.py, this.pz);
    this.cj.root.rotation.y = this.pYaw;
    this.cj.updateAnimation(dt, this.pSpeed, isSprinting, this.pGrounded, this.pVelY);

    this.playerShadow.position.set(this.px, groundY + 0.03, this.pz);
    const shScale = THREE.MathUtils.clamp(1 - (this.py - groundY) * 0.12, 0.45, 1);
    this.playerShadow.scale.setScalar(shScale);
  }

  private updateDriving(dt: number, car: CarEntity) {
    const throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.touchMoveY;
    const steerInput = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - this.touchMoveX;
    const boosting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && throttle > 0.1;
    const handbrake = this.keys.has('Space') || this.touchJump;

    const topSpd = car.rig.maxSpeed * (boosting ? 1.28 : 1.0);
    if (throttle > 0.1) {
      car.speed += car.rig.accel * (boosting ? 1.35 : 1.0) * throttle * dt;
    } else if (throttle < -0.1) {
      if (car.speed > 1.5) car.speed -= car.rig.accel * 1.9 * dt;
      else car.speed += car.rig.accel * 0.7 * throttle * dt;
    } else {
      car.speed *= Math.pow(0.28, dt);
      if (Math.abs(car.speed) < 0.15) car.speed = 0;
    }

    if (handbrake) {
      // Balanced drift decay so smoky slides around corners actually carry momentum!
      car.speed *= Math.pow(0.45, dt);
    }
    car.speed = THREE.MathUtils.clamp(car.speed, -13, topSpd);

    // Steering proportional to velocity
    const targetSteer = steerInput * 0.46;
    car.steerAngle = THREE.MathUtils.damp(car.steerAngle, targetSteer, 12, dt);
    if (Math.abs(car.speed) > 0.4 && car.grounded) {
      const turnDir = car.speed >= 0 ? 1 : -1;
      const driftBoost = handbrake ? 1.55 : 1.0;
      const speedFactor = THREE.MathUtils.clamp(Math.abs(car.speed) / 9, 0.25, 1.05);
      car.yaw += car.steerAngle * 4.4 * driftBoost * speedFactor * turnDir * dt;
    }

    // Move & resolve building / pier collisions
    const isBike = Boolean(car.rig.isBike);
    const prevGround = this.groundHeightAt(car.x, car.z);
    const wasOnPier = car.x > -22.2 && car.x < -7.8 && car.z > 100;
    const nx = car.x + Math.sin(car.yaw) * car.speed * dt;
    const nz = car.z + Math.cos(car.yaw) * car.speed * dt;
    const res = this.resolveCollisions(nx, nz, isBike ? 1.05 : 1.95, wasOnPier);
    car.x = res.x;
    car.z = res.z;
    if (res.hit && Math.abs(car.speed) > 5) {
      car.speed *= -0.3;
      this.audio.playBump();
    }

    // Solid car-to-car collision & bump pushback
    for (const other of this.cars) {
      if (other === car) continue;
      const dx = car.x - other.x;
      const dz = car.z - other.z;
      const dist = Math.hypot(dx, dz);
      const minDist = 3.1;
      if (dist > 0.001 && dist < minDist) {
        const push = minDist - dist;
        const pxDir = dx / dist;
        const pzDir = dz / dist;
        car.x += pxDir * push * 0.65;
        car.z += pzDir * push * 0.65;
        if (!other.isTraffic) {
          other.x -= pxDir * push * 0.35;
          other.z -= pzDir * push * 0.35;
        }
        if (Math.abs(car.speed) > 5) {
          car.speed *= 0.45;
          other.speed *= 0.4;
          this.audio.playBump();
        }
      }
    }

    // Ramp ride & true lip launch physics (sticks to slope, launches at the top lip!)
    const groundY = this.groundHeightAt(car.x, car.z);
    if (car.grounded && prevGround > 1.0 && groundY < prevGround - 0.5 && Math.abs(car.speed) > 9) {
      car.velY = Math.min(13.5, Math.abs(car.speed) * 0.38);
      car.grounded = false;
    } else if (car.grounded && Math.abs(groundY - prevGround) <= 0.65) {
      car.y = groundY;
      car.velY = 0;
    }
    if (!car.grounded) {
      car.velY -= 21 * dt;
      car.y += car.velY * dt;
      if (car.y <= groundY) {
        if (car.airTime > 0.55) {
          const bonus = Math.round(car.airTime * 190);
          this.progress.cash += bonus;
          this.progress.respect += 4;
          if (car.airTime > this.progress.bestJump) {
            this.progress.bestJump = Number(car.airTime.toFixed(1));
          }
          saveProgress(this.progress);
          this.audio.playPickup();
          this.showToast(`Stunt Jump +$${bonus}`, `${car.airTime.toFixed(1)}s airtime`);
        }
        car.y = groundY;
        car.velY = 0;
        car.grounded = true;
        car.airTime = 0;
      } else {
        car.airTime += dt;
      }
    }

    // Body suspension tilt / motorcycle lean & wheelie + drift/nitro particles
    const speedNorm = Math.min(1, Math.abs(car.speed) / car.rig.maxSpeed);
    if (isBike) {
      const leanTarget = -steerInput * Math.min(1, Math.abs(car.speed) / 14) * 0.42;
      car.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.z, leanTarget, 11, dt);
      const wheelieTarget = boosting ? -0.22 : throttle > 0.1 ? -0.06 * (1 - speedNorm * 0.4) : throttle < -0.1 ? 0.08 : 0;
      car.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.x, wheelieTarget, 10, dt);
      this.cj.updateBikePose(dt, steerInput, speedNorm, boosting);
    } else {
      car.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.z, steerInput * Math.min(1, Math.abs(car.speed) / 22) * 0.075, 10, dt);
      car.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(car.rig.bodyGroup.rotation.x, -throttle * 0.032, 10, dt);
    }
    car.rig.taillightMat.emissiveIntensity = throttle < -0.1 || handbrake ? 2.8 : isBike ? 1.5 : this.timeOfDay === 'night' ? 0.9 : 0.35;

    if ((handbrake || boosting) && Math.abs(car.speed) > 6 && Math.random() < (isBike ? 0.65 : 0.45)) {
      const bx = car.x - Math.sin(car.yaw) * (isBike ? 1.5 : 2.1);
      const bz = car.z - Math.cos(car.yaw) * (isBike ? 1.5 : 2.1);
      const pColor = isBike ? (boosting ? 0x22d3ee : 0xec4899) : boosting ? 0xf59e0b : 0xd6d3d1;
      this.spawnParticle(bx, car.y + 0.25, bz, pColor, (Math.random() - 0.5) * 2, 1.0, (Math.random() - 0.5) * 2, isBike ? 0.26 : 0.34, 0.38);
    }

    // Pay 'n' Spray check
    if (this.sprayCooldown > 0) this.sprayCooldown -= dt;
    const dSpray = Math.hypot(car.x - this.city.sprayZone.x, car.z - this.city.sprayZone.z);
    if (dSpray < this.city.sprayZone.radius && this.sprayCooldown <= 0) {
      this.sprayCooldown = 4.5;
      const nextColor = this.SPRAY_COLORS[Math.floor(Math.random() * this.SPRAY_COLORS.length)];
      car.rig.bodyMat.color.setHex(nextColor);
      this.health = 100;
      this.audio.playSpray();
      this.showToast("Pay 'n' Spray Complete", 'Fresh paint & vehicle repaired');
      for (let i = 0; i < 14; i++) {
        this.spawnParticle(car.x + (Math.random() - 0.5) * 3, car.y + 1.2, car.z + (Math.random() - 0.5) * 3, 0x86efac, (Math.random() - 0.5) * 4, 2.5, (Math.random() - 0.5) * 4, 0.4, 0.55);
      }
    }

    // Sync player coordinates & camera auto-follow
    this.px = car.x;
    this.py = car.y;
    this.pz = car.z;
    this.pYaw = car.yaw;
    if (!this.dragging) {
      let cDiff = car.yaw - this.camYaw;
      while (cDiff > Math.PI) cDiff -= Math.PI * 2;
      while (cDiff < -Math.PI) cDiff += Math.PI * 2;
      this.camYaw += cDiff * Math.min(1, dt * 3.8);
    }

    this.audio.updateEngine(true, Math.abs(car.speed) / car.rig.maxSpeed, boosting);
  }

  private updateTraffic(dt: number) {
    for (const c of this.cars) {
      // Police rooftop siren flashes even when driven by player!
      if (c.rig.sirenRed && c.rig.sirenBlue) {
        const flash = Math.sin(this.clockElapsed * 12) > 0;
        c.rig.sirenRed.emissiveIntensity = flash ? 3.2 : 0.25;
        c.rig.sirenBlue.emissiveIntensity = flash ? 0.25 : 3.2;
      }

      if (c === this.activeCar) continue;

      if (c.isTraffic && c.lane && c.wpIdx !== undefined) {
        const target = c.lane.points[c.wpIdx];
        const dx = target.x - c.x;
        const dz = target.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4.5) {
          c.wpIdx = (c.wpIdx + 1) % c.lane.points.length;
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - c.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          c.yaw += diff * Math.min(1, dt * 3.5);

          // Politely slow down if player is right ahead
          const dPlayer = Math.hypot(this.px - c.x, this.pz - c.z);
          const sp = dPlayer < 8 ? 2 : c.laneSpeed ?? 10;
          c.speed = THREE.MathUtils.damp(c.speed, sp, 4, dt);
          c.x += Math.sin(c.yaw) * c.speed * dt;
          c.z += Math.cos(c.yaw) * c.speed * dt;
        }
      }

      c.rig.group.position.set(c.x, c.y, c.z);
      c.rig.group.rotation.y = c.yaw;
      c.rig.frontWheels.forEach((fw) => (fw.rotation.y = c.steerAngle));
      c.rig.wheelMeshes.forEach((wm) => (wm.rotation.x += c.speed * dt * 2.6));
    }

    // Update active car transforms separately
    if (this.activeCar) {
      const c = this.activeCar;
      c.rig.group.position.set(c.x, c.y, c.z);
      c.rig.group.rotation.y = c.yaw;
      c.rig.frontWheels.forEach((fw) => (fw.rotation.y = c.steerAngle));
      c.rig.wheelMeshes.forEach((wm) => (wm.rotation.x += c.speed * dt * 2.6));
    }
  }

  private updatePedestrians(dt: number) {
    for (const p of this.peds) {
      p.t += p.dir * p.speed * dt;
      if (p.t >= 1) {
        p.t = 1;
        p.dir = -1;
      } else if (p.t <= 0) {
        p.t = 0;
        p.dir = 1;
      }
      const nx = THREE.MathUtils.lerp(p.ax, p.bx, p.t);
      const nz = THREE.MathUtils.lerp(p.az, p.bz, p.t);
      const yaw = Math.atan2((p.bx - p.ax) * p.dir, (p.bz - p.az) * p.dir);
      p.ped.group.position.set(nx, nz > 100 && Math.abs(nx + 15) < 9 ? 0.68 : 0.12, nz);
      p.ped.group.rotation.y = yaw;
      p.ped.phase += dt * 7.5;
      const s = Math.sin(p.ped.phase) * 0.45;
      p.ped.legL.rotation.x = s;
      p.ped.legR.rotation.x = -s;
      p.ped.armL.rotation.x = -s * 0.7;
      p.ped.armR.rotation.x = s * 0.7;
    }
  }

  private updateWorldPickupsAndMissions(dt: number) {
    // Rotate & bob Grove tokens
    for (const tk of this.city.tokens) {
      if (tk.collected) continue;
      tk.mesh.rotation.y += dt * 2.2;
      tk.mesh.position.y = tk.baseY + Math.sin(this.clockElapsed * 3 + tk.x) * 0.22;
      const d = Math.hypot(this.px - tk.x, this.pz - tk.z);
      if (this.started && d < (this.activeCar ? 3.8 : 2.3)) {
        tk.collected = true;
        tk.mesh.visible = false;
        this.progress.cash += 200;
        this.progress.respect += 5;
        const left = this.city.tokens.filter((t) => !t.collected).length;
        if (left === 0) {
          this.progress.cash += 1000;
          this.progress.respect = Math.min(100, this.progress.respect + 15);
          this.showToast('All Tokens Found +$1,000', 'Fresh Grove Tokens spawned');
          this.city.tokens.forEach((t) => {
            t.collected = false;
            t.mesh.visible = true;
          });
        } else {
          this.showToast('Grove Token +$200', `Respect +5% · ${left} left`);
        }
        saveProgress(this.progress);
        this.audio.playPickup();
        for (let i = 0; i < 10; i++) {
          this.spawnParticle(tk.x, tk.baseY, tk.z, 0x4ade80, (Math.random() - 0.5) * 5, 3 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.24, 0.45);
        }
      }
    }

    // Active mission beacon pulse & arrival check
    this.missionBeacon.rotation.y += dt * 0.9;
    const m = this.city.missions[this.missionIndex % this.city.missions.length];
    const mDist = Math.hypot(this.px - m.targetX, this.pz - m.targetZ);
    if (this.started && mDist < (this.activeCar ? 5.6 : 4.2)) {
      this.progress.cash += m.reward;
      this.progress.respect = Math.min(100, this.progress.respect + m.respect);
      this.progress.missionsCompleted += 1;
      saveProgress(this.progress);
      this.audio.playMissionComplete();
      this.showToast(`Mission Passed +$${m.reward}`, `${m.title} · Respect +${m.respect}%`);
      this.missionIndex = (this.missionIndex + 1) % this.city.missions.length;
      this.updateMissionBeacon();
    }

    // Subtle ocean ripple drift & fountain spray
    this.textures.waterBump.offset.x = (this.clockElapsed * 0.025) % 1;
    this.textures.waterBump.offset.y = (this.clockElapsed * 0.018) % 1;
    if (Math.random() < 0.25 && Math.hypot(this.px + 15, this.pz + 15) < 75) {
      this.spawnParticle(-15 + (Math.random() - 0.5) * 0.8, 4.1, -15 + (Math.random() - 0.5) * 0.8, 0xd8f3ff, (Math.random() - 0.5) * 2.8, 3.8, (Math.random() - 0.5) * 2.8, 0.24, 0.65);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= 9 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (p.life / p.maxLife) * 0.75;
      }
    }
  }

  private updateCamera(dt: number) {
    if (!this.started) {
      // Clean hero title orbit west-side of CJ (clear of the palm tree island at 132,20!) showcasing CJ, Green Lowrider & Grove skyline
      this.orbitTitleAngle += dt * 0.14;
      const ox = this.px - 6.8 + Math.cos(this.orbitTitleAngle) * 2.2;
      const oz = this.pz + 5.6 + Math.sin(this.orbitTitleAngle) * 2.4;
      this.camera.position.set(ox, 2.7, oz);
      this.camera.lookAt(this.px + 1.0, 1.45, this.pz + 1.2);
      return;
    }

    const inCar = Boolean(this.activeCar);
    const baseDist =
      this.cameraMode === 'wide' ? (inCar ? 13.5 : 8.5) : this.cameraMode === 'low' ? (inCar ? 7.2 : 4.2) : inCar ? 9.8 : 6.2;
    const baseHeight =
      this.cameraMode === 'wide' ? (inCar ? 5.6 : 4.2) : this.cameraMode === 'low' ? (inCar ? 2.4 : 1.9) : inCar ? 3.8 : 2.8;

    const pitchOffset = Math.sin(this.camPitch) * baseDist * 0.55;
    this._camDesired.set(
      this.px - Math.sin(this.camYaw) * baseDist,
      this.py + baseHeight + pitchOffset * 0.55,
      this.pz - Math.cos(this.camYaw) * baseDist
    );
    this._camLook.set(this.px, this.py + (inCar ? 1.5 : 1.55), this.pz);

    // Pull camera forward gently if a building wall sits between player and desired camera position
    for (let s = 0.25; s <= 1.0; s += 0.15) {
      const sx = THREE.MathUtils.lerp(this._camLook.x, this._camDesired.x, s);
      const sz = THREE.MathUtils.lerp(this._camLook.z, this._camDesired.z, s);
      const inside = this.city.colliders.some(
        (b) => b.topY > 3.2 && sx > b.minX - 0.5 && sx < b.maxX + 0.5 && sz > b.minZ - 0.5 && sz < b.maxZ + 0.5
      );
      if (inside) {
        const pull = Math.max(0.28, s - 0.12);
        this._camDesired.x = THREE.MathUtils.lerp(this._camLook.x, this._camDesired.x, pull);
        this._camDesired.z = THREE.MathUtils.lerp(this._camLook.z, this._camDesired.z, pull);
        break;
      }
    }

    const k = inCar ? 9.5 : 11;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._camDesired.x, k, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, Math.max(0.8, this._camDesired.y), k, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._camDesired.z, k, dt);
    this.camera.lookAt(this._camLook);

    // Dynamic FOV widening with speed
    const speedNorm = this.activeCar ? Math.min(1, Math.abs(this.activeCar.speed) / 40) : 0;
    const targetFov = 58 + speedNorm * 14;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Keep shadow frustum centered around player for crisp shadows everywhere in the city
    this._vA.set(this.px, 0, this.pz);
    this.sunLight.target.position.copy(this._vA);
    this.sunLight.position.set(this.px - 140, this.timeOfDay === 'morning' ? 145 : 85, this.pz - 55);
  }

  private emitHud() {
    const m = this.city.missions[this.missionIndex % this.city.missions.length];
    const mDist = Math.round(Math.hypot(this.px - m.targetX, this.pz - m.targetZ));
    const nearCar = this.activeCar ? null : this.findNearestCar(5.5);

    const radarEntities: RadarEntity[] = [];
    for (const c of this.cars) {
      if (c === this.activeCar) continue;
      radarEntities.push({ x: c.x, z: c.z, kind: c.rig.isBike ? 'bike' : c.isTraffic ? 'traffic' : 'car' });
    }
    for (const tk of this.city.tokens) {
      if (!tk.collected) radarEntities.push({ x: tk.x, z: tk.z, kind: 'token' });
    }
    radarEntities.push({ x: this.city.sprayZone.x, z: this.city.sprayZone.z, kind: 'spray' });
    radarEntities.push({ x: m.targetX, z: m.targetZ, kind: 'mission' });

    this.callbacks.onHudUpdate({
      started: this.started,
      cash: this.progress.cash,
      respect: this.progress.respect,
      health: this.health,
      stamina: this.stamina,
      speedKmh: this.activeCar ? Math.round(Math.abs(this.activeCar.speed) * 3.8) : 0,
      inVehicle: Boolean(this.activeCar),
      inBike: Boolean(this.activeCar?.rig.isBike),
      vehicleName: this.activeCar ? this.activeCar.rig.name : '',
      nearVehicle: Boolean(nearCar),
      nearIsBike: Boolean(nearCar?.rig.isBike),
      nearVehicleName: nearCar ? nearCar.rig.name : '',
      nearSpray: Math.hypot(this.px - this.city.sprayZone.x, this.pz - this.city.sprayZone.z) < 12,
      district: this.city.getDistrict(this.px, this.pz),
      missionsCompleted: this.progress.missionsCompleted,
      missionTitle: m.title,
      missionSubtitle: m.subtitle,
      missionDistance: mDist,
      tokensCollected: this.city.tokens.filter((t) => t.collected).length,
      tokensTotal: this.city.tokens.length,
      bestJump: this.progress.bestJump,
      toastText: this.toastTimer > 0 ? this.toastText : '',
      toastSub: this.toastTimer > 0 ? this.toastSub : '',
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.pYaw,
      missionX: m.targetX,
      missionZ: m.targetZ,
      radarEntities,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clockElapsed += dt;

    if (this.toastTimer > 0) this.toastTimer -= dt;

    if (this.started) {
      if (this.activeCar) {
        this.updateDriving(dt, this.activeCar);
      } else {
        this.updatePlayerOnFoot(dt);
      }
    } else {
      this.cj.updateAnimation(dt, 0, false, true, 0);
    }

    this.updateTraffic(dt);
    this.updatePedestrians(dt);
    this.updateWorldPickupsAndMissions(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const vv = window.visualViewport;
    const w = Math.round(this.container.clientWidth || vv?.width || window.innerWidth);
    const h = Math.max(1, Math.round(this.container.clientHeight || vv?.height || window.innerHeight));
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w;
    this.lastH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleOrientationChange = () => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      this.handleResize();
      this.resizeTimer = window.setTimeout(() => this.handleResize(), 200);
    }, 120);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (!this.started || e.repeat) return;

    if (e.code === 'KeyF' || e.code === 'KeyE') this.triggerEnterExitCar();
    else if (e.code === 'KeyC') this.cycleCameraMode();
    else if (e.code === 'KeyH') this.triggerHorn();
    else if (e.code === 'KeyM') this.toggleMute();
    else if (e.code === 'KeyR') this.respawnAtGrove();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.dragging = false;
    this.dragPointerId = null;
  };

  private handlePointerDown = (e: PointerEvent) => {
    // Only one finger orbits camera on canvas; ignore secondary touches (prevent zoom/spin glitches)
    if (this.dragPointerId !== null) return;
    this.dragPointerId = e.pointerId;
    this.dragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.dragging || !this.started || e.pointerId !== this.dragPointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.05, 0.72);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.dragPointerId || this.dragPointerId === null) {
      this.dragging = false;
      this.dragPointerId = null;
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  getSavedStyle(): CharacterStyle {
    return { ...this.progress.style };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    this.particles.forEach((p) => {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    });
    this.particles = [];
    this.audio.dispose();
    this.cj.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
    void this._vB;
  }
}
