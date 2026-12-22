import * as THREE from 'three';
import type { CharacterStyle } from './types';

function makeCanvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export interface CharacterController {
  root: THREE.Group;
  applyStyle: (style: CharacterStyle) => void;
  updateAnimation: (dt: number, speed: number, isSprinting: boolean, grounded: boolean, velY: number) => void;
  updateBikePose: (dt: number, steer: number, speedNorm: number, boosting: boolean) => void;
  dispose: () => void;
}

export function createCJCharacter(initialStyle: CharacterStyle): CharacterController {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  // Materials (shared & updated dynamically on style change)
  const skinMat = new THREE.MeshStandardMaterial({
    color: initialStyle.skinTone,
    roughness: 0.62,
    metalness: 0.04,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: '#1b1716',
    roughness: 0.92,
    metalness: 0.02,
  });

  const tankTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#f2f0eb';
    ctx.fillRect(0, 0, 128, 128);
    // Ribbed cotton lines
    for (let x = 0; x < 128; x += 6) {
      ctx.fillStyle = 'rgba(0,0,0,0.05)';
      ctx.fillRect(x, 0, 2, 128);
    }
    // Subtle shading around lower hem
    const g = ctx.createLinearGradient(0, 90, 0, 128);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 90, 128, 38);
  });

  const hoodieTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#206035';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#184b29';
    ctx.fillRect(28, 82, 72, 28);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 82, 72, 28);
    // White hood drawstrings
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(54, 8, 3, 26);
    ctx.fillRect(71, 8, 3, 26);
  });

  const jeansTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#33537d';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 650; i++) {
      const a = Math.random() * 0.1;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(10,18,32,${a})`;
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 4);
    }
    // Seam stitching
    ctx.fillStyle = 'rgba(218,176,102,0.55)';
    ctx.fillRect(62, 0, 2, 128);
    ctx.fillRect(8, 0, 2, 128);
    ctx.fillRect(118, 0, 2, 128);
  });

  const topMat = new THREE.MeshStandardMaterial({
    map: tankTex,
    color: '#ffffff',
    roughness: 0.85,
    metalness: 0.02,
  });

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: initialStyle.skinTone,
    roughness: 0.62,
    metalness: 0.04,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    map: jeansTex,
    color: '#ffffff',
    roughness: 0.88,
    metalness: 0.04,
  });

  const shoeBlackMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.55,
    metalness: 0.08,
  });
  const shoeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#f2f1ed',
    roughness: 0.5,
    metalness: 0.05,
  });
  const beltMat = new THREE.MeshStandardMaterial({ color: '#1f1812', roughness: 0.45, metalness: 0.15 });
  const silverMat = new THREE.MeshStandardMaterial({ color: '#d8dde3', roughness: 0.2, metalness: 0.92 });
  const accentGreenMat = new THREE.MeshStandardMaterial({ color: '#1e6e39', roughness: 0.72, metalness: 0.05 });
  const shadeLensMat = new THREE.MeshPhysicalMaterial({
    color: '#111418',
    roughness: 0.12,
    metalness: 0.65,
    clearcoat: 1.0,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#f5f3ee', roughness: 0.35 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#2b1b10', roughness: 0.25 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: '#3b211a', roughness: 0.7 });

  // Hierarchy pivots (feet flush at y = 0)
  // Facing +Z is forward!
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.95;
  bodyRoot.add(pelvis);

  // Pelvis / waistband
  const hipsMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.24), pantsMat);
  hipsMesh.position.y = 0.02;
  hipsMesh.castShadow = true;
  hipsMesh.receiveShadow = true;
  pelvis.add(hipsMesh);

  // Belt + chrome buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.048, 0.252), beltMat);
  belt.position.y = 0.11;
  pelvis.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.025), silverMat);
  buckle.position.set(0, 0.11, 0.128);
  pelvis.add(buckle);

  // Torso pivot
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  pelvis.add(torso);

  // Chest & waist (tapered V athletic CJ silhouette)
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.165, 0.28, 12), topMat);
  abdomen.scale.set(1.08, 1, 0.72);
  abdomen.position.y = 0.14;
  abdomen.castShadow = true;
  abdomen.receiveShadow = true;
  torso.add(abdomen);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.185, 0.28, 12), topMat);
  chest.scale.set(1.12, 1, 0.76);
  chest.position.y = 0.39;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Collar / bare neck skin visible above tank top
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.14, 10), skinMat);
  neck.position.y = 0.56;
  neck.castShadow = true;
  torso.add(neck);

  // Iconic silver chain necklace
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.0085, 8, 20), silverMat);
  chain.position.set(0, 0.495, 0.025);
  chain.rotation.x = Math.PI / 2 + 0.38;
  torso.add(chain);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.008), silverMat);
  tag.position.set(0, 0.43, 0.145);
  tag.rotation.x = -0.22;
  torso.add(tag);

  // Tank top shoulder straps
  const strapsGroup = new THREE.Group();
  const strapGeo = new THREE.BoxGeometry(0.055, 0.04, 0.24);
  const leftStrap = new THREE.Mesh(strapGeo, topMat);
  leftStrap.position.set(0.14, 0.528, 0);
  const rightStrap = new THREE.Mesh(strapGeo, topMat);
  rightStrap.position.set(-0.14, 0.528, 0);
  strapsGroup.add(leftStrap, rightStrap);
  torso.add(strapsGroup);

  // Head pivot
  const head = new THREE.Group();
  head.position.y = 0.62;
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
  cranium.scale.set(0.9, 1.08, 0.96);
  cranium.position.y = 0.12;
  cranium.castShadow = true;
  head.add(cranium);

  // Jaw / chin contour
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.1, 0.145), skinMat);
  jaw.position.set(0, 0.048, 0.02);
  jaw.castShadow = true;
  head.add(jaw);

  // Crisp low-fade buzzcut hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.139, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.53),
    hairMat
  );
  hairCap.scale.set(0.91, 1.03, 0.97);
  hairCap.position.set(0, 0.132, -0.008);
  hairCap.castShadow = true;
  head.add(hairCap);

  // Subtle goatee / chin stubble
  const stubble = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.045, 0.025), hairMat);
  stubble.position.set(0, 0.024, 0.09);
  head.add(stubble);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.55, 1.1, 0.85);
  earL.position.set(0.122, 0.11, -0.005);
  const earR = earL.clone();
  earR.position.x = -0.122;
  head.add(earL, earR);

  // Nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.04), skinMat);
  nose.position.set(0, 0.095, 0.128);
  head.add(nose);

  // Eyes & eyebrows
  const eyeGeo = new THREE.SphereGeometry(0.017, 8, 8);
  const pupilGeo = new THREE.SphereGeometry(0.009, 6, 6);
  const browGeo = new THREE.BoxGeometry(0.044, 0.012, 0.014);
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    eye.position.set(side * 0.044, 0.126, 0.115);
    const pupil = new THREE.Mesh(pupilGeo, irisMat);
    pupil.position.set(side * 0.044, 0.126, 0.128);
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.044, 0.15, 0.12);
    brow.rotation.z = side * -0.08;
    head.add(eye, pupil, brow);
  });

  // Mouth line
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.012), mouthMat);
  mouth.position.set(0, 0.055, 0.114);
  head.add(mouth);

  // Headwear / Accessories
  const shadesGroup = new THREE.Group();
  const lensGeo = new THREE.BoxGeometry(0.058, 0.034, 0.014);
  const lensL = new THREE.Mesh(lensGeo, shadeLensMat);
  lensL.position.set(0.044, 0.128, 0.136);
  const lensR = new THREE.Mesh(lensGeo, shadeLensMat);
  lensR.position.set(-0.044, 0.128, 0.136);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), silverMat);
  bridge.position.set(0, 0.134, 0.137);
  shadesGroup.add(lensL, lensR, bridge);
  head.add(shadesGroup);

  const capGroup = new THREE.Group();
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.144, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    accentGreenMat
  );
  capCrown.position.y = 0.142;
  capCrown.scale.set(0.92, 0.92, 1.0);
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.018, 0.13), accentGreenMat);
  capBrim.position.set(0, 0.15, 0.15);
  capBrim.rotation.x = 0.08;
  capGroup.add(capCrown, capBrim);
  head.add(capGroup);

  const bandanaGroup = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.132, 0.052, 16), accentGreenMat);
  band.position.y = 0.165;
  band.scale.set(0.95, 1, 1.02);
  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.045), accentGreenMat);
  knot.position.set(0, 0.155, -0.142);
  bandanaGroup.add(band, knot);
  head.add(bandanaGroup);

  // Arms (shoulder -> upper arm -> elbow -> forearm -> hand)
  function createArm(side: number) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.275, 0.48, 0);
    torso.add(shoulder);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), sleeveMat);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.28, 10), sleeveMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.26, 10), skinMat);
    fore.position.y = -0.13;
    fore.castShadow = true;
    elbow.add(fore);

    // Watch on left wrist
    if (side === 1) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 10), silverMat);
      watch.position.y = -0.22;
      elbow.add(watch);
    }

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.085, 0.055), skinMat);
    hand.position.y = -0.29;
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow, upper, deltoid };
  }

  const armL = createArm(1);
  const armR = createArm(-1);

  // Legs (hip -> thigh -> knee -> shin -> high-top sneaker)
  function createLeg(side: number) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.082, 0.43, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);

    const shinMatRef = new THREE.MeshStandardMaterial({
      map: jeansTex,
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.04,
    });
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.4, 10), shinMatRef);
    shin.position.y = -0.2;
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // High-top black & white sneakers (CJ classic!)
    const foot = new THREE.Group();
    foot.position.set(0, -0.41, 0.02);
    knee.add(foot);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.095, 0.23), shoeBlackMat);
    upper.position.set(0, -0.005, 0.03);
    upper.castShadow = true;
    foot.add(upper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.038, 0.245), shoeWhiteMat);
    sole.position.set(0, -0.052, 0.03);
    foot.add(sole);

    const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.045, 0.065), shoeWhiteMat);
    toeCap.position.set(0, -0.026, 0.125);
    foot.add(toeCap);

    return { hip, knee, shinMatRef };
  }

  const legL = createLeg(1);
  const legR = createLeg(-1);

  const applyStyle = (style: CharacterStyle) => {
    skinMat.color.set(style.skinTone);

    // Build proportions
    const bScale = style.build === 'lean' ? 0.9 : style.build === 'muscular' ? 1.16 : 1.02;
    chest.scale.set(1.12 * bScale, 1, 0.76 * (0.94 + 0.08 * bScale));
    abdomen.scale.set(1.06 * (style.build === 'lean' ? 0.92 : style.build === 'muscular' ? 1.12 : 1.0), 1, 0.74);
    armL.shoulder.position.x = 0.275 * bScale;
    armR.shoulder.position.x = -0.275 * bScale;
    const armThick = style.build === 'muscular' ? 1.24 : style.build === 'lean' ? 0.88 : 1.02;
    armL.upper.scale.set(armThick, 1, armThick);
    armR.upper.scale.set(armThick, 1, armThick);
    armL.deltoid.scale.setScalar(armThick);
    armR.deltoid.scale.setScalar(armThick);

    // Top outfit
    if (style.top === 'tank_white') {
      topMat.map = tankTex;
      topMat.color.set('#ffffff');
      sleeveMat.color.set(style.skinTone);
      sleeveMat.roughness = 0.62;
      strapsGroup.visible = true;
    } else if (style.top === 'hoodie_grove') {
      topMat.map = hoodieTex;
      topMat.color.set('#ffffff');
      sleeveMat.color.set('#206035');
      sleeveMat.roughness = 0.88;
      strapsGroup.visible = false;
    } else if (style.top === 'tee_black') {
      topMat.map = null;
      topMat.color.set('#1f2226');
      sleeveMat.color.set('#1f2226');
      sleeveMat.roughness = 0.86;
      strapsGroup.visible = false;
    } else {
      topMat.map = null;
      topMat.color.set('#8f2724');
      sleeveMat.color.set('#ebe6db');
      sleeveMat.roughness = 0.68;
      strapsGroup.visible = false;
    }
    topMat.needsUpdate = true;

    // Pants / shorts
    if (style.pants === 'jeans_blue') {
      pantsMat.map = jeansTex;
      pantsMat.color.set('#ffffff');
      legL.shinMatRef.map = jeansTex;
      legL.shinMatRef.color.set('#ffffff');
      legR.shinMatRef.map = jeansTex;
      legR.shinMatRef.color.set('#ffffff');
    } else if (style.pants === 'cargo_khaki') {
      pantsMat.map = null;
      pantsMat.color.set('#a89773');
      legL.shinMatRef.map = null;
      legL.shinMatRef.color.set('#a89773');
      legR.shinMatRef.map = null;
      legR.shinMatRef.color.set('#a89773');
    } else if (style.pants === 'jeans_black') {
      pantsMat.map = null;
      pantsMat.color.set('#24272c');
      legL.shinMatRef.map = null;
      legL.shinMatRef.color.set('#24272c');
      legR.shinMatRef.map = null;
      legR.shinMatRef.color.set('#24272c');
    } else {
      // Grove green basketball shorts + bare calves
      pantsMat.map = null;
      pantsMat.color.set('#1f6638');
      legL.shinMatRef.map = null;
      legL.shinMatRef.color.set(style.skinTone);
      legR.shinMatRef.map = null;
      legR.shinMatRef.color.set(style.skinTone);
    }
    pantsMat.needsUpdate = true;
    legL.shinMatRef.needsUpdate = true;
    legR.shinMatRef.needsUpdate = true;

    // Headwear
    shadesGroup.visible = style.headwear === 'shades';
    capGroup.visible = style.headwear === 'cap_green';
    bandanaGroup.visible = style.headwear === 'bandana';
    hairCap.visible = style.headwear !== 'cap_green';
  };

  applyStyle(initialStyle);

  let phase = 0;
  let idleTime = 0;

  const updateAnimation = (dt: number, speed: number, isSprinting: boolean, grounded: boolean, velY: number) => {
    idleTime += dt;
    const moving = speed > 0.35;

    if (!grounded) {
      // Mid-air CJ jump pose
      const rise = THREE.MathUtils.clamp(velY / 8, -1, 1);
      torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, 0.12 - rise * 0.12, 10, dt);
      legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, -0.55, 10, dt);
      legL.knee.rotation.x = THREE.MathUtils.damp(legL.knee.rotation.x, 0.72, 10, dt);
      legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, 0.35, 10, dt);
      legR.knee.rotation.x = THREE.MathUtils.damp(legR.knee.rotation.x, 0.4, 10, dt);
      armL.shoulder.rotation.x = THREE.MathUtils.damp(armL.shoulder.rotation.x, -0.9, 10, dt);
      armR.shoulder.rotation.x = THREE.MathUtils.damp(armR.shoulder.rotation.x, -0.5, 10, dt);
      armL.elbow.rotation.x = THREE.MathUtils.damp(armL.elbow.rotation.x, -0.5, 10, dt);
      armR.elbow.rotation.x = THREE.MathUtils.damp(armR.elbow.rotation.x, -0.45, 10, dt);
      return;
    }

    if (moving) {
      const freq = isSprinting ? 12.5 : 8.2;
      phase += dt * freq * THREE.MathUtils.clamp(speed / 6, 0.65, 1.35);
      const stride = isSprinting ? 0.78 : 0.48;
      const armSwing = isSprinting ? 0.92 : 0.52;

      const sinP = Math.sin(phase);
      const cosP = Math.cos(phase);

      legL.hip.rotation.x = sinP * stride;
      legR.hip.rotation.x = -sinP * stride;
      legL.knee.rotation.x = Math.max(0, -cosP) * (isSprinting ? 0.95 : 0.52);
      legR.knee.rotation.x = Math.max(0, cosP) * (isSprinting ? 0.95 : 0.52);

      armL.shoulder.rotation.x = -sinP * armSwing;
      armR.shoulder.rotation.x = sinP * armSwing;
      armL.shoulder.rotation.z = 0.14;
      armR.shoulder.rotation.z = -0.14;
      armL.elbow.rotation.x = -0.35 - Math.max(0, sinP) * (isSprinting ? 0.65 : 0.25);
      armR.elbow.rotation.x = -0.35 - Math.max(0, -sinP) * (isSprinting ? 0.65 : 0.25);

      torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, isSprinting ? 0.22 : 0.06, 12, dt);
      torso.rotation.y = sinP * 0.1;
      pelvis.position.y = 0.95 + Math.abs(sinP) * (isSprinting ? 0.065 : 0.032);
      pelvis.rotation.z = sinP * 0.035;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, 0, 8, dt);
    } else {
      // Relaxed confident street idle
      const breath = Math.sin(idleTime * 2.1);
      pelvis.position.y = THREE.MathUtils.damp(pelvis.position.y, 0.945 + breath * 0.01, 10, dt);
      pelvis.rotation.z = THREE.MathUtils.damp(pelvis.rotation.z, 0.025, 8, dt);
      torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, 0.02, 10, dt);
      torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, 0, 8, dt);
      head.rotation.y = Math.sin(idleTime * 0.65) * 0.18;

      legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, -0.04, 10, dt);
      legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, 0.06, 10, dt);
      legL.knee.rotation.x = THREE.MathUtils.damp(legL.knee.rotation.x, 0.05, 10, dt);
      legR.knee.rotation.x = THREE.MathUtils.damp(legR.knee.rotation.x, 0.04, 10, dt);

      armL.shoulder.rotation.x = THREE.MathUtils.damp(armL.shoulder.rotation.x, 0.05 + breath * 0.02, 10, dt);
      armR.shoulder.rotation.x = THREE.MathUtils.damp(armR.shoulder.rotation.x, -0.04 - breath * 0.02, 10, dt);
      armL.shoulder.rotation.z = 0.15;
      armR.shoulder.rotation.z = -0.15;
      armL.elbow.rotation.x = THREE.MathUtils.damp(armL.elbow.rotation.x, -0.18, 10, dt);
      armR.elbow.rotation.x = THREE.MathUtils.damp(armR.elbow.rotation.x, -0.18, 10, dt);
    }

    // Reset bike riding offsets when back on foot
    legL.hip.rotation.z = THREE.MathUtils.damp(legL.hip.rotation.z, 0, 12, dt);
    legR.hip.rotation.z = THREE.MathUtils.damp(legR.hip.rotation.z, 0, 12, dt);
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, 0, 12, dt);
  };

  const updateBikePose = (dt: number, steer: number, speedNorm: number, boosting: boolean) => {
    const tuck = Math.min(1, speedNorm) * 0.16 + (boosting ? 0.08 : 0);
    pelvis.position.y = THREE.MathUtils.damp(pelvis.position.y, 0.72, 14, dt);
    pelvis.rotation.z = THREE.MathUtils.damp(pelvis.rotation.z, 0, 14, dt);
    torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, 0.44 + tuck, 12, dt);
    torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, steer * 0.12, 12, dt);
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, -0.34 - tuck * 0.5, 12, dt);
    head.rotation.y = THREE.MathUtils.damp(head.rotation.y, steer * 0.28, 12, dt);

    // Straddling knees bent on footpegs
    legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, -0.82, 14, dt);
    legL.hip.rotation.z = THREE.MathUtils.damp(legL.hip.rotation.z, 0.28, 14, dt);
    legL.knee.rotation.x = THREE.MathUtils.damp(legL.knee.rotation.x, 1.28, 14, dt);
    legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, -0.82, 14, dt);
    legR.hip.rotation.z = THREE.MathUtils.damp(legR.hip.rotation.z, -0.28, 14, dt);
    legR.knee.rotation.x = THREE.MathUtils.damp(legR.knee.rotation.x, 1.28, 14, dt);

    // Reaching forward to handlebars
    armL.shoulder.rotation.x = THREE.MathUtils.damp(armL.shoulder.rotation.x, -1.06 + tuck * 0.3, 14, dt);
    armL.shoulder.rotation.z = THREE.MathUtils.damp(armL.shoulder.rotation.z, 0.22 + steer * 0.1, 14, dt);
    armL.elbow.rotation.x = THREE.MathUtils.damp(armL.elbow.rotation.x, -0.45, 14, dt);
    armR.shoulder.rotation.x = THREE.MathUtils.damp(armR.shoulder.rotation.x, -1.06 + tuck * 0.3, 14, dt);
    armR.shoulder.rotation.z = THREE.MathUtils.damp(armR.shoulder.rotation.z, -0.22 + steer * 0.1, 14, dt);
    armR.elbow.rotation.x = THREE.MathUtils.damp(armR.elbow.rotation.x, -0.45, 14, dt);
  };

  const dispose = () => {
    tankTex.dispose();
    hoodieTex.dispose();
    jeansTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
      }
    });
  };

  return { root, applyStyle, updateAnimation, updateBikePose, dispose };
}

// Lightweight multi-part sidewalk pedestrians for city atmosphere
export interface Pedestrian {
  group: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  phase: number;
}

export function createPedestrian(shirtColor: number, pantsColor: number, skinHex: string): Pedestrian {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1b1615', roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hair.position.y = 1.64;
  group.add(hair);

  const legGeo = new THREE.BoxGeometry(0.14, 0.85, 0.16);
  legGeo.translate(0, -0.425, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(0.11, 0.9, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(-0.11, 0.9, 0);
  legR.castShadow = true;
  group.add(legL, legR);

  const armGeo = new THREE.BoxGeometry(0.11, 0.52, 0.11);
  armGeo.translate(0, -0.24, 0);
  const armL = new THREE.Mesh(armGeo, skinMat);
  armL.position.set(0.28, 1.4, 0);
  const armR = new THREE.Mesh(armGeo, skinMat);
  armR.position.set(-0.28, 1.4, 0);
  group.add(armL, armR);

  return { group, legL, legR, armL, armR, phase: Math.random() * Math.PI * 2 };
}
