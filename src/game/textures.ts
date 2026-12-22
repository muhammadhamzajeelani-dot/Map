import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface FacadeSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface CityTextures {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  boardwalk: THREE.CanvasTexture;
  court: THREE.CanvasTexture;
  facades: FacadeSet[];
  houseStucco: THREE.CanvasTexture;
  groveSign: THREE.CanvasTexture;
  billboardGrove: THREE.CanvasTexture;
  billboardBeach: THREE.CanvasTexture;
  dinerSign: THREE.CanvasTexture;
  spraySign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCityTextures(maxAniso: number): CityTextures {
  const aniso = Math.min(8, Math.max(1, maxAniso));
  const all: THREE.Texture[] = [];
  const reg = <T extends THREE.Texture>(t: T): T => {
    all.push(t);
    return t;
  };

  // Asphalt with fine aggregate grain & subtle tire wear
  const [ac, actx] = createCanvas(256, 256);
  actx.fillStyle = '#33363d';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 38 + Math.floor(Math.random() * 32);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(x, y, 2, 2);
  }
  actx.fillStyle = 'rgba(20,22,26,0.16)';
  actx.fillRect(48, 0, 26, 256);
  actx.fillRect(182, 0, 26, 256);
  const asphalt = reg(finalizeTexture(ac, aniso, 1, 1));

  // Concrete sidewalk tiles
  const [sc, sctx] = createCanvas(256, 256);
  sctx.fillStyle = '#c5bfb3';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 175 + Math.floor(Math.random() * 36);
    sctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 10},0.35)`;
    sctx.fillRect(x, y, 2, 2);
  }
  sctx.strokeStyle = 'rgba(90,85,76,0.38)';
  sctx.lineWidth = 3;
  for (let p = 0; p <= 256; p += 64) {
    sctx.beginPath();
    sctx.moveTo(p, 0);
    sctx.lineTo(p, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, p);
    sctx.lineTo(256, p);
    sctx.stroke();
  }
  const sidewalk = reg(finalizeTexture(sc, aniso, 1, 1));

  // Grass lawn
  const [gc, gctx] = createCanvas(256, 256);
  gctx.fillStyle = '#537b3b';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 98 + Math.floor(Math.random() * 48);
    gctx.fillStyle = `rgba(${Math.floor(g * 0.62)},${g},${Math.floor(g * 0.44)},0.45)`;
    gctx.fillRect(x, y, 2, 3);
  }
  const grass = reg(finalizeTexture(gc, aniso, 4, 4));

  // Beach sand
  const [bdc, bdctx] = createCanvas(256, 256);
  bdctx.fillStyle = '#e0c692';
  bdctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const d = Math.floor(Math.random() * 34) - 17;
    bdctx.fillStyle = `rgba(${224 + d},${196 + d},${144 + d},0.55)`;
    bdctx.fillRect(x, y, 2, 2);
  }
  const sand = reg(finalizeTexture(bdc, aniso, 6, 3));

  // Wooden boardwalk planks
  const [bwc, bwctx] = createCanvas(256, 256);
  bwctx.fillStyle = '#9c7550';
  bwctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const tone = (Math.random() - 0.5) * 26;
    bwctx.fillStyle = `rgb(${156 + tone},${115 + tone * 0.8},${76 + tone * 0.6})`;
    bwctx.fillRect(0, y + 1, 256, 30);
    bwctx.fillStyle = 'rgba(55,35,20,0.5)';
    bwctx.fillRect(0, y, 256, 2);
  }
  const boardwalk = reg(finalizeTexture(bwc, aniso, 3, 2));

  // Basketball court
  const [cc, cctx] = createCanvas(512, 256);
  cctx.fillStyle = '#3b6b64';
  cctx.fillRect(0, 0, 512, 256);
  cctx.fillStyle = '#b45a3c';
  cctx.fillRect(28, 22, 456, 212);
  cctx.strokeStyle = '#f5f0e2';
  cctx.lineWidth = 4;
  cctx.strokeRect(28, 22, 456, 212);
  // Center line & circle
  cctx.beginPath();
  cctx.moveTo(256, 22);
  cctx.lineTo(256, 234);
  cctx.stroke();
  cctx.beginPath();
  cctx.arc(256, 128, 32, 0, Math.PI * 2);
  cctx.stroke();
  // Keys
  cctx.fillStyle = '#2d5c55';
  cctx.fillRect(28, 88, 76, 80);
  cctx.strokeRect(28, 88, 76, 80);
  cctx.fillRect(408, 88, 76, 80);
  cctx.strokeRect(408, 88, 76, 80);
  // 3-point arcs
  cctx.beginPath();
  cctx.arc(54, 128, 78, -Math.PI / 2, Math.PI / 2);
  cctx.stroke();
  cctx.beginPath();
  cctx.arc(458, 128, 78, Math.PI / 2, (Math.PI * 3) / 2);
  cctx.stroke();
  const court = reg(finalizeTexture(cc, aniso, 1, 1));
  court.wrapS = THREE.ClampToEdgeWrapping;
  court.wrapT = THREE.ClampToEdgeWrapping;

  // 5 Skyscraper & Commercial Facade sets (with matching night emissive maps)
  const facadeSpecs = [
    { wall: '#3e4e62', glass: '#79a8c9', lit: '#ffe1a6', cols: 8, rows: 12, frame: '#2a3441', style: 'tower' },
    { wall: '#d6c3a5', glass: '#4c657a', lit: '#ffdb99', cols: 6, rows: 8, frame: '#b49e7e', style: 'artdeco' },
    { wall: '#6d7782', glass: '#89b4cf', lit: '#d4f1ff', cols: 10, rows: 10, frame: '#4a535c', style: 'glass' },
    { wall: '#b8765c', glass: '#394857', lit: '#ffcb80', cols: 5, rows: 6, frame: '#8a523c', style: 'brick' },
    { wall: '#cfd6dc', glass: '#4f7c96', lit: '#ffe8b8', cols: 8, rows: 8, frame: '#8f9aa3', style: 'modern' },
  ];

  const facades: FacadeSet[] = facadeSpecs.map((spec, idx) => {
    const [fc, fctx] = createCanvas(256, 256);
    const [ec, ectx] = createCanvas(256, 256);

    fctx.fillStyle = spec.wall;
    fctx.fillRect(0, 0, 256, 256);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 256, 256);

    const cw = 256 / spec.cols;
    const rh = 256 / spec.rows;

    // Horizontal ledges
    for (let r = 0; r < spec.rows; r++) {
      fctx.fillStyle = spec.frame;
      fctx.fillRect(0, r * rh, 256, 3);
    }

    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const seed = Math.sin((idx + 1) * 19.3 + r * 7.1 + c * 13.7) * 43758.5453;
        const rand = seed - Math.floor(seed);
        const padX = spec.style === 'glass' ? 2 : 4;
        const padY = 4;
        const x = c * cw + padX;
        const y = r * rh + padY;
        const w = cw - padX * 2;
        const h = rh - padY * 2;

        // Window base color with sky reflection gradient
        const grad = fctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, spec.glass);
        grad.addColorStop(1, '#263848');
        fctx.fillStyle = grad;
        fctx.fillRect(x, y, w, h);

        // Mullion highlight
        fctx.fillStyle = 'rgba(255,255,255,0.12)';
        fctx.fillRect(x, y, w, 2);

        // Emissive interior lights
        if (rand > 0.42) {
          const bright = rand > 0.78 ? 1.0 : 0.65;
          ectx.fillStyle = spec.lit;
          ectx.globalAlpha = bright;
          ectx.fillRect(x + 1, y + 1, w - 2, h - 2);
          ectx.globalAlpha = 1;
        }
      }
    }

    const map = reg(finalizeTexture(fc, aniso, 1, 1, true));
    const emissiveMap = reg(finalizeTexture(ec, aniso, 1, 1, true));
    return { map, emissiveMap };
  });

  // House stucco texture
  const [hc, hctx] = createCanvas(128, 128);
  hctx.fillStyle = '#e7dfd0';
  hctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = 215 + Math.floor(Math.random() * 28);
    hctx.fillStyle = `rgba(${v},${v - 8},${v - 20},0.35)`;
    hctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const houseStucco = reg(finalizeTexture(hc, aniso, 2, 2));

  // Grove sign (clean crisp texture)
  const [gs, gsctx] = createCanvas(512, 128);
  gsctx.fillStyle = '#1f5e32';
  gsctx.fillRect(0, 0, 512, 128);
  gsctx.strokeStyle = '#e8c468';
  gsctx.lineWidth = 8;
  gsctx.strokeRect(8, 8, 496, 112);
  gsctx.fillStyle = '#f8f3e3';
  gsctx.font = 'bold 62px Oswald, sans-serif';
  gsctx.textAlign = 'center';
  gsctx.textBaseline = 'middle';
  gsctx.fillText('GROVE ST.', 256, 66);
  const groveSign = reg(finalizeTexture(gs, aniso, 1, 1));
  groveSign.wrapS = THREE.ClampToEdgeWrapping;
  groveSign.wrapT = THREE.ClampToEdgeWrapping;

  // Billboard: Welcome to Grove City
  const [bgc, bgctx] = createCanvas(512, 256);
  const bgrad = bgctx.createLinearGradient(0, 0, 512, 256);
  bgrad.addColorStop(0, '#f39c42');
  bgrad.addColorStop(1, '#c84b31');
  bgctx.fillStyle = bgrad;
  bgctx.fillRect(0, 0, 512, 256);
  bgctx.fillStyle = '#1a1a1f';
  bgctx.fillRect(14, 14, 484, 228);
  bgctx.fillStyle = '#f7c552';
  bgctx.font = 'bold 72px Oswald, sans-serif';
  bgctx.textAlign = 'center';
  bgctx.fillText('GROVE CITY', 256, 120);
  bgctx.fillStyle = '#ffffff';
  bgctx.font = '600 28px Plus Jakarta Sans, sans-serif';
  bgctx.fillText('SUNSET BLVD · EST. 1992', 256, 178);
  const billboardGrove = reg(finalizeTexture(bgc, aniso, 1, 1));
  billboardGrove.wrapS = THREE.ClampToEdgeWrapping;
  billboardGrove.wrapT = THREE.ClampToEdgeWrapping;

  // Billboard: Santa Cruz Pier
  const [bbc, bbctx] = createCanvas(512, 256);
  const sgrad = bbctx.createLinearGradient(0, 0, 0, 256);
  sgrad.addColorStop(0, '#1e88b5');
  sgrad.addColorStop(0.65, '#4ac1d3');
  sgrad.addColorStop(1, '#f2cc8f');
  bbctx.fillStyle = sgrad;
  bbctx.fillRect(0, 0, 512, 256);
  bbctx.fillStyle = '#fff9ed';
  bbctx.font = 'bold 64px Oswald, sans-serif';
  bbctx.textAlign = 'center';
  bbctx.fillText('OCEAN PIER', 256, 118);
  bbctx.fillStyle = '#133142';
  bbctx.font = 'bold 26px Plus Jakarta Sans, sans-serif';
  bbctx.fillText('BOARDWALK & BEACH SOUTH', 256, 176);
  const billboardBeach = reg(finalizeTexture(bbc, aniso, 1, 1));
  billboardBeach.wrapS = THREE.ClampToEdgeWrapping;
  billboardBeach.wrapT = THREE.ClampToEdgeWrapping;

  // Diner sign
  const [dc, dctx] = createCanvas(512, 128);
  dctx.fillStyle = '#b9312a';
  dctx.fillRect(0, 0, 512, 128);
  dctx.strokeStyle = '#ffdf8e';
  dctx.lineWidth = 8;
  dctx.strokeRect(8, 8, 496, 112);
  dctx.fillStyle = '#fff6dc';
  dctx.font = 'bold 60px Oswald, sans-serif';
  dctx.textAlign = 'center';
  dctx.textBaseline = 'middle';
  dctx.fillText('CLUCK & BURGER', 256, 66);
  const dinerSign = reg(finalizeTexture(dc, aniso, 1, 1));
  dinerSign.wrapS = THREE.ClampToEdgeWrapping;
  dinerSign.wrapT = THREE.ClampToEdgeWrapping;

  // Pay 'n' Spray sign
  const [psc, psctx] = createCanvas(512, 128);
  psctx.fillStyle = '#156138';
  psctx.fillRect(0, 0, 512, 128);
  psctx.strokeStyle = '#8ef0a8';
  psctx.lineWidth = 8;
  psctx.strokeRect(8, 8, 496, 112);
  psctx.fillStyle = '#ffffff';
  psctx.font = 'bold 56px Oswald, sans-serif';
  psctx.textAlign = 'center';
  psctx.textBaseline = 'middle';
  psctx.fillText("PAY 'N' SPRAY", 256, 66);
  const spraySign = reg(finalizeTexture(psc, aniso, 1, 1));
  spraySign.wrapS = THREE.ClampToEdgeWrapping;
  spraySign.wrapT = THREE.ClampToEdgeWrapping;

  // Soft radial contact shadow
  const [shc, shctx] = createCanvas(128, 128);
  const sg = shctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  sg.addColorStop(0, 'rgba(0,0,0,0.58)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = sg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = reg(finalizeTexture(shc, aniso, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // Subtle water ripple bump map
  const [wc, wctx] = createCanvas(256, 256);
  wctx.fillStyle = '#808080';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 16) {
      const wave = Math.sin(y * 0.14 + Math.cos(x * 0.08) * 2.0) * 35;
      const v = Math.floor(128 + wave);
      wctx.fillStyle = `rgb(${v},${v},${v})`;
      wctx.fillRect(x, y, 16, 8);
    }
  }
  const waterBump = reg(finalizeTexture(wc, aniso, 12, 6, false));

  return {
    asphalt,
    sidewalk,
    grass,
    sand,
    boardwalk,
    court,
    facades,
    houseStucco,
    groveSign,
    billboardGrove,
    billboardBeach,
    dinerSign,
    spraySign,
    contactShadow,
    waterBump,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
