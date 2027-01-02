import * as THREE from 'three';
import type {
  CakeDripStyle3D,
  CakeInscriptionStyle3D,
  CakeShape3D,
  CrownTopperKind,
  DripLengthPreset,
  DripThicknessPreset,
  PipingBorderPro,
  SideWrapStyle,
  SurfaceFinishPro,
  ToppingKind,
} from './cake3dTypes';

/**
 * Sample a 2D point and outward unit normal along the cake silhouette perimeter.
 */
export function sampleCakePerimeter(
  shape: CakeShape3D,
  radius: number,
  theta: number
): { x: number; z: number; nx: number; nz: number } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);

  if (shape === 'Square') {
    const m = Math.max(Math.abs(c), Math.abs(s), 1e-4);
    const r = radius * 0.9;
    const x = (c / m) * r;
    const z = (s / m) * r;
    const nx = Math.abs(c) >= Math.abs(s) ? Math.sign(c) : 0;
    const nz = Math.abs(s) > Math.abs(c) ? Math.sign(s) : 0;
    return { x, z, nx, nz };
  }

  if (shape === 'Hexagon') {
    const sides = 6;
    const sector = (Math.PI * 2) / sides;
    const local = (((theta % sector) + sector) % sector) - sector / 2;
    const apothem = radius * 0.92;
    const dist = apothem / Math.max(Math.cos(local), 0.25);
    const x = c * dist;
    const z = s * dist;
    const faceAngle = Math.floor((theta + sector / 2) / sector) * sector;
    return { x, z, nx: Math.cos(faceAngle), nz: Math.sin(faceAngle) };
  }

  if (shape === 'Heart') {
    const t = Math.PI / 2 - theta;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    const scale = radius / 15.8;
    const x = hx * scale;
    const z = -hy * scale - radius * 0.08;
    const eps = 0.01;
    const t2 = t - eps;
    const hx2 = 16 * Math.pow(Math.sin(t2), 3) * scale;
    const hy2 =
      (13 * Math.cos(t2) -
        5 * Math.cos(2 * t2) -
        2 * Math.cos(3 * t2) -
        Math.cos(4 * t2)) *
      scale;
    const dx = hx2 - x;
    const dz = -hy2 - radius * 0.08 - z;
    const len = Math.hypot(dx, dz) || 1;
    return { x, z, nx: dz / len, nz: -dx / len };
  }

  return { x: c * radius, z: s * radius, nx: c, nz: s };
}

export function buildCakeFootprintShape(
  shape: CakeShape3D,
  radius: number,
  angleStart = 0,
  angleSweep = Math.PI * 2,
  segments = 80
): THREE.Shape {
  const s = new THREE.Shape();
  const isFull = Math.abs(angleSweep - Math.PI * 2) < 0.001;
  if (!isFull) s.moveTo(0, 0);
  for (let i = 0; i <= segments; i++) {
    const theta = angleStart + (angleSweep * i) / segments;
    const p = sampleCakePerimeter(shape, radius, theta);
    if (i === 0 && isFull) s.moveTo(p.x, -p.z);
    else s.lineTo(p.x, -p.z);
  }
  if (!isFull) s.lineTo(0, 0);
  s.closePath();
  return s;
}

export function createTierBodyGeometry(
  shape: CakeShape3D,
  radius: number,
  height: number,
  angleStart = 0,
  angleSweep = Math.PI * 2
): THREE.BufferGeometry {
  const isFull = Math.abs(angleSweep - Math.PI * 2) < 0.001;

  // Soft, creamy hand-smoothed LatheGeometry silhouette for full Round tiers
  // (gentle rounded crown, tiny organic buttercream swell, soft seated bottom edge)
  if (shape === 'Round' && isFull) {
    const bevel = Math.min(0.085, height * 0.095);
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(radius * 0.96, 0),
    ];
    // Lower soft chamfer
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2);
      pts.push(
        new THREE.Vector2(
          radius - bevel * 0.45 + Math.cos(a) * bevel * 0.45,
          bevel * 0.45 + Math.sin(a) * bevel * 0.45
        )
      );
    }
    // Smooth vertical frosting wall with subtle artisanal fullness (+0.7%)
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const y = bevel * 0.45 + t * (height - bevel * 1.45);
      const swell = Math.sin(t * Math.PI) * radius * 0.007;
      pts.push(new THREE.Vector2(radius + swell, y));
    }
    // Creamy rounded top edge (never razor sharp!)
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push(
        new THREE.Vector2(
          radius - bevel + Math.cos(a) * bevel,
          height - bevel + Math.sin(a) * bevel
        )
      );
    }
    // Barely perceptible domed crown center
    pts.push(new THREE.Vector2(radius * 0.45, height + 0.006));
    pts.push(new THREE.Vector2(0.001, height + 0.008));

    const lathe = new THREE.LatheGeometry(pts, 96);
    // Normalize V to physical height [0..1] so horizontal spatula ridges stay crisp
    // and bottom-to-top ombre/marble gradients align flawlessly across beveled edges
    const pos = lathe.attributes.position as THREE.BufferAttribute;
    const uv = lathe.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const vNorm = Math.max(0, Math.min(1, y / Math.max(height, 0.001)));
      uv.setY(i, vNorm);
    }
    uv.needsUpdate = true;
    lathe.computeVertexNormals();
    return lathe;
  }

  const bevel = isFull ? Math.min(0.072, height * 0.082) : 0;
  const innerHeight = Math.max(0.12, height - bevel * 2);
  const footShape = buildCakeFootprintShape(
    shape,
    Math.max(0.15, radius - bevel * 0.85),
    angleStart,
    angleSweep,
    isFull ? 96 : 56
  );

  const geo = new THREE.ExtrudeGeometry(footShape, {
    depth: innerHeight,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 7,
    curveSegments: 32,
  });

  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  // Assign clean cylindrical/height UVs so non-Round shapes & Slice wedges display identical PBR relief
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = (Math.atan2(x, z) + Math.PI) / (Math.PI * 2);
    const v = Math.max(0, Math.min(1, y / Math.max(height, 0.001)));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function makeRng(seedStart = 42) {
  let seed = seedStart;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/**
 * Synthesize a seamless tileable tangent-space normalMap from a grayscale height canvas using a Sobel filter.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const outImg = nCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draw a seamless horizontally-wrapped marble/ombre albedo canvas blending user's primary & accent colors.
 */
function createMarbleOmbreAlbedoTexture(
  primaryHex: string,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const primary = new THREE.Color(primaryHex);
  const accent = new THREE.Color(accentHex);
  const midBlend = primary.clone().lerp(accent, 0.42);
  const highlight = primary.clone().lerp(new THREE.Color(0xffffff), 0.22);

  // Smooth bottom-to-top artisanal ombre gradient (v=0 base -> v=1 crown; canvas y=0 is top!)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, `#${primary.getHexString()}`);
  baseGrad.addColorStop(0.38, `#${primary.getHexString()}`);
  baseGrad.addColorStop(0.68, `#${midBlend.getHexString()}`);
  baseGrad.addColorStop(1.0, `#${accent.getHexString()}`);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Seamless periodic marble ribbons swept organically around the cake circumference
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const pR = primary.r * 255;
  const pG = primary.g * 255;
  const pB = primary.b * 255;
  const aR = accent.r * 255;
  const aG = accent.g * 255;
  const aB = accent.b * 255;
  const hR = highlight.r * 255;
  const hG = highlight.g * 255;
  const hB = highlight.b * 255;

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = top, 1 = bottom
    for (let x = 0; x < w; x++) {
      const theta = (x / w) * Math.PI * 2;
      // Periodic 2D domain-warped marbling (zero horizontal seam!)
      const warp1 =
        Math.sin(theta * 2 + v * 5.2) * 0.52 +
        Math.cos(theta * 3 - v * 7.8) * 0.3 +
        Math.sin(theta * 5 + v * 11.4) * 0.16;
      const warp2 =
        Math.cos(theta * 2 - v * 4.4 + warp1 * 1.4) * 0.48 +
        Math.sin(theta * 4 + v * 9.0 + warp1) * 0.24;

      // Soft feathered ombre transition height
      const ombWave = v + warp1 * 0.11;
      const tAccent = Math.max(0, Math.min(1, (ombWave - 0.34) / 0.56));
      const smoothOmbre = tAccent * tAccent * (3 - 2 * tAccent);

      // Flowing marbled veins of accent color rising softly through the cream
      const veinSignal = Math.abs(Math.sin((theta * 2 + v * 3.1 + warp2 * 1.35) * 1.6));
      const accentVein = Math.pow(Math.max(0, 1 - veinSignal * 3.4), 2.2) * (0.28 + 0.45 * v);

      // Delicate creamy highlight marbling ribbons
      const creamSignal = Math.abs(Math.cos((theta * 3 - v * 2.8 + warp1 * 1.1) * 1.9));
      const creamRibbon = Math.pow(Math.max(0, 1 - creamSignal * 4.4), 2.6) * 0.32;

      let r = pR * (1 - smoothOmbre) + aR * smoothOmbre;
      let g = pG * (1 - smoothOmbre) + aG * smoothOmbre;
      let b = pB * (1 - smoothOmbre) + aB * smoothOmbre;

      r = r * (1 - accentVein) + aR * accentVein;
      g = g * (1 - accentVein) + aG * accentVein;
      b = b * (1 - accentVein) + aB * accentVein;

      r = r * (1 - creamRibbon) + hR * creamRibbon;
      g = g * (1 - creamRibbon) + hG * creamRibbon;
      b = b * (1 - creamRibbon) + hB * creamRibbon;

      const idx = (y * w + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Subtle hand-brushed artisanal shimmer streaks tracing the marble flow
  const rnd = makeRng(808);
  ctx.lineWidth = 1.6;
  for (let s = 0; s < 8; s++) {
    const startY = h * (0.22 + rnd() * 0.62);
    const freq = 1 + Math.floor(rnd() * 3);
    const phase = rnd() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.22)';
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const a = (x / w) * Math.PI * 2;
      const py = startY + Math.sin(a * freq + phase) * 28 + Math.cos(a * (freq + 1) - phase) * 12;
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCakeCrossSectionMaps(
  spongeHex: string,
  fillingHex: string,
  frostingHex: string,
  maxAnisotropy = 4
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  // Outer frosting crumb-coat frame
  ctx.fillStyle = frostingHex;
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, w, h);
  // Frosting roughness ~0.46 (118)
  rCtx.fillStyle = '#767676';
  rCtx.fillRect(0, 0, w, h);

  const padSide = 30;
  const padTop = 34;
  const padBot = 24;
  const innerW = w - padSide * 2;
  const innerH = h - padTop - padBot;

  const spongeCol = new THREE.Color(spongeHex);
  const darkCrust = spongeCol.clone().multiplyScalar(0.62);
  const poreDeep = spongeCol.clone().multiplyScalar(0.36);
  const poreRim = spongeCol.clone().lerp(new THREE.Color(0xfff5e0), 0.34);

  const fillCol = new THREE.Color(fillingHex);
  const fillGlossHi = fillCol.clone().lerp(new THREE.Color(0xffffff), 0.32);
  const fillShade = fillCol.clone().multiplyScalar(0.68);

  const bands: Array<{ frac: number; type: 'sponge' | 'filling' }> = [
    { frac: 0.245, type: 'sponge' },
    { frac: 0.132, type: 'filling' },
    { frac: 0.246, type: 'sponge' },
    { frac: 0.132, type: 'filling' },
    { frac: 0.245, type: 'sponge' },
  ];

  const rnd = makeRng(771);
  let curY = padTop;

  bands.forEach((band, bandIdx) => {
    const bh = band.frac * innerH;
    // Gently organic hand-leveled wavy seam path
    const buildBandPath = (target: CanvasRenderingContext2D) => {
      target.beginPath();
      target.moveTo(padSide, curY);
      for (let x = 0; x <= innerW; x += 16) {
        const wave = Math.sin(x * 0.025 + bandIdx * 1.9) * 2.2;
        target.lineTo(padSide + x, curY + wave);
      }
      target.lineTo(padSide + innerW, curY + bh);
      for (let x = innerW; x >= 0; x -= 16) {
        const wave = Math.sin(x * 0.025 + (bandIdx + 1) * 1.9) * 2.2;
        target.lineTo(padSide + x, curY + bh + wave);
      }
      target.closePath();
    };

    if (band.type === 'sponge') {
      // Base moist sponge tone
      [ctx, bCtx, rCtx].forEach((t) => buildBandPath(t));
      ctx.fillStyle = `#${spongeCol.getHexString()}`;
      ctx.fill();
      bCtx.fillStyle = '#9c9c9c';
      bCtx.fill();
      // Airy sponge stays velvety matte (~0.90 = 230)
      rCtx.fillStyle = '#e6e6e6';
      rCtx.fill();

      // Clip interior for realistic cellular crumb structure
      ctx.save();
      bCtx.save();
      buildBandPath(ctx);
      ctx.clip();
      buildBandPath(bCtx);
      bCtx.clip();

      // Warm toasted golden/cocoa oven crust gradient along top & bottom edges of each baked layer
      const crustGrad = ctx.createLinearGradient(0, curY, 0, curY + bh);
      crustGrad.addColorStop(0, `rgba(${Math.round(darkCrust.r * 255)},${Math.round(darkCrust.g * 255)},${Math.round(darkCrust.b * 255)},0.58)`);
      crustGrad.addColorStop(0.16, 'rgba(0,0,0,0)');
      crustGrad.addColorStop(0.84, 'rgba(0,0,0,0)');
      crustGrad.addColorStop(1, `rgba(${Math.round(darkCrust.r * 255)},${Math.round(darkCrust.g * 255)},${Math.round(darkCrust.b * 255)},0.62)`);
      ctx.fillStyle = crustGrad;
      ctx.fillRect(padSide, curY - 4, innerW, bh + 8);

      // Soft moist tonal mottling across baked crumb
      for (let m = 0; m < 120; m++) {
        const mx = padSide + rnd() * innerW;
        const my = curY + rnd() * bh;
        const mr = 8 + rnd() * 20;
        const mGrad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
        const col = rnd() > 0.45 ? poreRim : darkCrust;
        mGrad.addColorStop(0, `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.16)`);
        mGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 1: Fine cellular micro-grain pinholes (gives unmistakable cake texture!)
      for (let i = 0; i < 1650; i++) {
        const px = padSide + rnd() * innerW;
        const py = curY + rnd() * bh;
        const rx = 0.7 + rnd() * 1.9;
        const ry = 0.6 + rnd() * 1.5;
        ctx.fillStyle =
          rnd() > 0.25
            ? `rgba(${Math.round(poreDeep.r * 255)},${Math.round(poreDeep.g * 255)},${Math.round(poreDeep.b * 255)},0.48)`
            : `rgba(${Math.round(poreRim.r * 255)},${Math.round(poreRim.g * 255)},${Math.round(poreRim.b * 255)},0.28)`;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = rnd() > 0.25 ? 'rgba(54,54,54,0.52)' : 'rgba(205,205,205,0.32)';
        bCtx.beginPath();
        bCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        bCtx.fill();
      }

      // Layer 2: Larger irregular oven air-bubble cavities with bright soft rims
      for (let i = 0; i < 240; i++) {
        const px = padSide + rnd() * innerW;
        const py = curY + 4 + rnd() * Math.max(4, bh - 8);
        const rx = 2.0 + rnd() * 4.8;
        const ry = 1.4 + rnd() * 3.1;
        const rot = rnd() * Math.PI;

        // Soft upper rim highlight
        ctx.fillStyle = `rgba(${Math.round(poreRim.r * 255)},${Math.round(poreRim.g * 255)},${Math.round(poreRim.b * 255)},0.34)`;
        ctx.beginPath();
        ctx.ellipse(px - 0.6, py - 0.7, rx * 1.15, ry * 1.15, rot, 0, Math.PI * 2);
        ctx.fill();

        // Deep porous shadow cavity
        ctx.fillStyle = `rgba(${Math.round(poreDeep.r * 255)},${Math.round(poreDeep.g * 255)},${Math.round(poreDeep.b * 255)},0.68)`;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();

        // Matching deep bump pit
        bCtx.fillStyle = '#222222';
        bCtx.beginPath();
        bCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
        bCtx.fill();
      }

      ctx.restore();
      bCtx.restore();
    } else {
      // Thick, rich, glossy truffle / cream filling layer
      [ctx, bCtx, rCtx].forEach((t) => buildBandPath(t));
      ctx.fillStyle = `#${fillCol.getHexString()}`;
      ctx.fill();
      bCtx.fillStyle = '#c8c8c8';
      bCtx.fill();
      // Glossy low roughness (~0.16 = 41) so studio lights gleam along wet ganache!
      rCtx.fillStyle = '#292929';
      rCtx.fill();

      ctx.save();
      bCtx.save();
      buildBandPath(ctx);
      ctx.clip();
      buildBandPath(bCtx);
      bCtx.clip();

      const fillGrad = ctx.createLinearGradient(0, curY, 0, curY + bh);
      fillGrad.addColorStop(0, `rgba(${Math.round(fillShade.r * 255)},${Math.round(fillShade.g * 255)},${Math.round(fillShade.b * 255)},0.65)`);
      fillGrad.addColorStop(0.26, `rgba(${Math.round(fillGlossHi.r * 255)},${Math.round(fillGlossHi.g * 255)},${Math.round(fillGlossHi.b * 255)},0.38)`);
      fillGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
      fillGrad.addColorStop(1, `rgba(${Math.round(fillShade.r * 255)},${Math.round(fillShade.g * 255)},${Math.round(fillShade.b * 255)},0.72)`);
      ctx.fillStyle = fillGrad;
      ctx.fillRect(padSide, curY - 4, innerW, bh + 8);

      // Hand-spread glossy knife ribbons & subtle sheen ridges
      for (let s = 0; s < 5; s++) {
        const yOff = curY + bh * (0.2 + s * 0.16);
        ctx.strokeStyle =
          s % 2 === 0
            ? `rgba(${Math.round(fillGlossHi.r * 255)},${Math.round(fillGlossHi.g * 255)},${Math.round(fillGlossHi.b * 255)},0.45)`
            : `rgba(${Math.round(fillShade.r * 255)},${Math.round(fillShade.g * 255)},${Math.round(fillShade.b * 255)},0.3)`;
        ctx.lineWidth = 2.6 + (s % 2);
        bCtx.strokeStyle = s % 2 === 0 ? 'rgba(245,245,245,0.48)' : 'rgba(130,130,130,0.4)';
        bCtx.lineWidth = 3;
        ctx.beginPath();
        bCtx.beginPath();
        for (let x = 0; x <= innerW; x += 8) {
          const wy = yOff + Math.sin(x * 0.045 + s * 1.4) * 3.8;
          if (x === 0) {
            ctx.moveTo(padSide + x, wy);
            bCtx.moveTo(padSide + x, wy);
          } else {
            ctx.lineTo(padSide + x, wy);
            bCtx.lineTo(padSide + x, wy);
          }
        }
        ctx.stroke();
        bCtx.stroke();
      }

      ctx.restore();
      bCtx.restore();
    }
    curY += bh;
  });

  // Soft outer crumb-coat shadow bevel framing the cut face
  ctx.strokeStyle = 'rgba(46, 24, 14, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(padSide, padTop, innerW, innerH);
  bCtx.strokeStyle = '#606060';
  bCtx.lineWidth = 6;
  bCtx.strokeRect(padSide, padTop, innerW, innerH);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

/**
 * Paired high-resolution procedural PBR frosting maps for ALL 6 authentic bakery finishes
 * (plus legacy Pearlescent Shimmer and Quilted & Studs wrap), including seamless Sobel normalMap
 * and dynamic two-tone Marble / Ombre Blend canvas map.
 */
export function createFrostingPbrMaps(
  surfaceFinish: SurfaceFinishPro,
  sideWrap: SideWrapStyle,
  maxAnisotropy = 4,
  primaryHex = '#F8F2E6',
  accentHex = '#D4AF37'
): {
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // Base roughness values match physical targets directly (roughness scalar = 1.0 on material!)
  const baseRoughByte =
    surfaceFinish === 'Glossy Mirror Glaze'
      ? 18 // ~0.07 ultra-glossy mirror ganache
      : surfaceFinish === 'Velvet Matte Cocoa'
        ? 230 // ~0.90 velvety cocoa suede
        : surfaceFinish === 'Rustic Buttercream Swirls'
          ? 92 // ~0.36 airy whipped buttercream
          : surfaceFinish === 'Cream Swirl Rosettes'
            ? 107 // ~0.42 piped buttercream rosettes
            : surfaceFinish === 'Pearlescent Shimmer'
              ? 62 // ~0.24 metallic champagne shimmer
              : surfaceFinish === 'Artisanal Marble Ombre'
                ? 88 // ~0.34 satin marble glaze
                : surfaceFinish === 'Rustic Naked Crumb'
                  ? 182 // ~0.71 matte crumb & scraped cream
                  : surfaceFinish === 'Horizontal Comb Stripes'
                    ? 98 // ~0.38 crisp ribbed buttercream
                    : surfaceFinish === 'Crushed Pistachio Coat'
                      ? 214 // ~0.84 toasted nut crumble
                      : 112; // ~0.44 Smooth Royal Fondant

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = `rgb(${baseRoughByte},${baseRoughByte},${baseRoughByte})`;
  rCtx.fillRect(0, 0, size, size);

  const rnd = makeRng(2027);
  let repeatX = 3;
  let repeatY = 1;
  let normalStrength = 1.4;
  let albedoMap: THREE.CanvasTexture | null = null;

  if (surfaceFinish === 'Artisanal Marble Ombre') {
    albedoMap = createMarbleOmbreAlbedoTexture(primaryHex, accentHex, maxAnisotropy);
    repeatX = 1;
    repeatY = 1;
  }

  if (sideWrap === 'quilted-gold-studs') {
    const step = 64;
    repeatX = surfaceFinish === 'Artisanal Marble Ombre' ? 1 : 3;
    repeatY = 1;
    normalStrength = 3.2;

    // Pillowed diamond cushions + deeply indented stitch creases
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const g = bCtx.createRadialGradient(
          x + step / 2,
          y + step / 2,
          2,
          x + step / 2,
          y + step / 2,
          step * 0.52
        );
        g.addColorStop(0, '#ededed');
        g.addColorStop(0.75, '#b6b6b6');
        g.addColorStop(1, 'rgba(90,90,90,0)');
        bCtx.fillStyle = g;
        bCtx.fillRect(x, y, step, step);
      }
    }
    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 6;
    rCtx.strokeStyle = 'rgb(168,168,168)';
    rCtx.lineWidth = 6;
    for (let i = -size; i < size * 2; i += step) {
      [bCtx, rCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + size, size);
        c.stroke();
        c.beginPath();
        c.moveTo(i + size, 0);
        c.lineTo(i, size);
        c.stroke();
      });
    }
  } else if (surfaceFinish === 'Rustic Buttercream Swirls') {
    // Seamless horizontal palette-knife / offset spatula buttercream ridges with airy dimples
    repeatX = 2;
    repeatY = 1;
    normalStrength = 2.8;
    const bands = 22;
    for (let band = 0; band < bands; band++) {
      const yCenter = ((band + 0.5) / bands) * size;
      const ridgeH = 22 + rnd() * 14;
      const freq = 1 + (band % 3);
      const phase = band * 1.45;
      const shade = 112 + Math.floor(rnd() * 52);

      const grad = bCtx.createLinearGradient(0, yCenter - ridgeH * 0.5, 0, yCenter + ridgeH * 0.5);
      grad.addColorStop(0, `rgb(${Math.max(24, shade - 62)},${Math.max(24, shade - 62)},${Math.max(24, shade - 62)})`);
      grad.addColorStop(0.28, `rgb(${Math.min(248, shade + 68)},${Math.min(248, shade + 68)},${Math.min(248, shade + 68)})`);
      grad.addColorStop(0.62, `rgb(${shade},${shade},${shade})`);
      grad.addColorStop(1, `rgb(${Math.max(24, shade - 48)},${Math.max(24, shade - 48)},${Math.max(24, shade - 48)})`);
      bCtx.fillStyle = grad;

      bCtx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const theta = (x / size) * Math.PI * 2;
        const wy = yCenter - ridgeH * 0.5 + Math.sin(theta * freq + phase) * 5.2 + Math.cos(theta * (freq + 1) - phase) * 2.4;
        if (x === 0) bCtx.moveTo(x, wy);
        else bCtx.lineTo(x, wy);
      }
      for (let x = size; x >= 0; x -= 8) {
        const theta = (x / size) * Math.PI * 2;
        const wy = yCenter + ridgeH * 0.5 + Math.sin(theta * freq + phase) * 5.2 + Math.cos(theta * (freq + 1) - phase) * 2.4;
        bCtx.lineTo(x, wy);
      }
      bCtx.closePath();
      bCtx.fill();

      // Subtle glossy ridge crest vs slightly softer trough in roughnessMap (~0.30..0.44)
      const rGrad = rCtx.createLinearGradient(0, yCenter - ridgeH * 0.5, 0, yCenter + ridgeH * 0.5);
      rGrad.addColorStop(0, 'rgba(116,116,116,0.65)');
      rGrad.addColorStop(0.3, 'rgba(72,72,72,0.65)');
      rGrad.addColorStop(1, 'rgba(112,112,112,0.65)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(0, yCenter - ridgeH * 0.48, size, ridgeH * 0.96);
    }
    // Delicate whipped micro air-bubbles (keeps buttercream unmistakably light & airy)
    for (let i = 0; i < 820; i++) {
      const px = rnd() * size;
      const py = rnd() * size;
      bCtx.fillStyle = rnd() > 0.42 ? 'rgba(42,42,42,0.34)' : 'rgba(235,235,235,0.28)';
      bCtx.beginPath();
      bCtx.ellipse(px, py, 1.8 + rnd() * 4.5, 0.9 + rnd() * 1.6, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (surfaceFinish === 'Cream Swirl Rosettes') {
    // Sculpted 3D-style piped cream rosettes & interlocking wave swirls (tileable grid!)
    repeatX = 3;
    repeatY = 1;
    normalStrength = 3.8;
    const cols = 4;
    const rows = 4;
    const cellW = size / cols;
    const cellH = size / rows;

    const drawRosette = (cx: number, cy: number, maxR: number, dir: number) => {
      // Soft pillowed base mound
      const mound = bCtx.createRadialGradient(cx, cy, maxR * 0.1, cx, cy, maxR);
      mound.addColorStop(0, 'rgba(218,218,218,0.85)');
      mound.addColorStop(0.68, 'rgba(168,168,168,0.58)');
      mound.addColorStop(1, 'rgba(65,65,65,0)');
      bCtx.fillStyle = mound;
      bCtx.beginPath();
      bCtx.arc(cx, cy, maxR, 0, Math.PI * 2);
      bCtx.fill();

      // Multi-turn star-tip buttercream spiral ridges
      const turns = 2.65;
      const steps = 110;
      for (let track = 0; track < 2; track++) {
        bCtx.beginPath();
        rCtx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const r = maxR * (0.06 + t * 0.9);
          const a = t * Math.PI * 2 * turns * dir + track * Math.PI * 0.18;
          const starWobble = Math.sin(t * 68) * (2.1 + t * 1.8);
          const px = cx + Math.cos(a) * (r + starWobble);
          const py = cy + Math.sin(a) * (r + starWobble);
          if (s === 0) {
            bCtx.moveTo(px, py);
            rCtx.moveTo(px, py);
          } else {
            bCtx.lineTo(px, py);
            rCtx.lineTo(px, py);
          }
        }
        bCtx.strokeStyle = track === 0 ? 'rgba(250,250,250,0.82)' : 'rgba(34,34,34,0.72)';
        bCtx.lineWidth = track === 0 ? 7.5 : 5.0;
        bCtx.lineCap = 'round';
        bCtx.stroke();

        // Slightly glossier cream peaks, softer recessed grooves
        rCtx.strokeStyle = track === 0 ? 'rgba(82,82,82,0.5)' : 'rgba(148,148,148,0.45)';
        rCtx.lineWidth = track === 0 ? 6.5 : 4.2;
        rCtx.stroke();
      }
    };

    for (let row = 0; row < rows; row++) {
      const yOff = (row + 0.5) * cellH;
      const shiftX = (row % 2) * (cellW * 0.5);
      const dir = row % 2 === 0 ? 1 : -1;
      for (let col = -1; col <= cols; col++) {
        const cx = col * cellW + shiftX + cellW * 0.5;
        drawRosette(cx, yOff, cellW * 0.52, dir);
      }
    }
  } else if (surfaceFinish === 'Glossy Mirror Glaze') {
    // Ultra-smooth liquid-poured mirror glaze with faint fluid shimmer ripples
    repeatX = 2;
    repeatY = 1;
    normalStrength = 0.55;
    for (let y = 0; y < size; y += 2) {
      const v = y / size;
      const ripple = 128 + Math.sin(v * Math.PI * 6) * 4.5 + Math.cos(v * Math.PI * 10) * 2.5;
      bCtx.fillStyle = `rgb(${ripple | 0},${ripple | 0},${ripple | 0})`;
      bCtx.fillRect(0, y, size, 2);
    }
    // Mirror smoothness: tiny micro variance around byte 18 (~0.07 roughness!)
    for (let i = 0; i < 60; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const rad = 28 + rnd() * 54;
      const g = rCtx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, rnd() > 0.5 ? 'rgba(12,12,12,0.45)' : 'rgba(28,28,28,0.4)');
      g.addColorStop(1, 'rgba(18,18,18,0)');
      rCtx.fillStyle = g;
      rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  } else if (surfaceFinish === 'Velvet Matte Cocoa') {
    // High-frequency flocked cocoa-butter airbrush spray micro-dots
    repeatX = 3;
    repeatY = 1;
    normalStrength = 2.0;
    for (let i = 0; i < 11500; i++) {
      const cx = rnd() * size;
      const cy = rnd() * size;
      const dot = 1 + rnd() * 1.9;
      const g = 74 + Math.floor(rnd() * 112);
      bCtx.fillStyle = `rgb(${g},${g},${g})`;
      bCtx.fillRect(cx, cy, dot, dot);

      const rg = 212 + Math.floor(rnd() * 38); // 0.83 .. 0.98 ultra-matte velvet
      rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
      rCtx.fillRect(cx, cy, dot + 0.8, dot + 0.8);
    }
  } else if (surfaceFinish === 'Artisanal Marble Ombre') {
    // Subtle hand-smoothed satin spatula texture beneath the dynamic 2-tone marble/ombre albedo
    normalStrength = 1.1;
    for (let y = 0; y < size; y += 3) {
      const wave = 128 + Math.sin(y * 0.14) * 7 + (rnd() - 0.5) * 4;
      bCtx.fillStyle = `rgb(${wave | 0},${wave | 0},${wave | 0})`;
      bCtx.fillRect(0, y, size, 3);
      const rVal = 80 + Math.sin(y * 0.08) * 14; // ~0.26..0.37 satin glaze sheen
      rCtx.fillStyle = `rgb(${rVal | 0},${rVal | 0},${rVal | 0})`;
      rCtx.fillRect(0, y, size, 3);
    }
  } else if (surfaceFinish === 'Rustic Naked Crumb') {
    // Semi-naked cake: warm golden baked sponge peeking through thin scraped buttercream bands
    repeatX = 2;
    repeatY = 1;
    normalStrength = 2.6;
    const cCanvas = document.createElement('canvas');
    cCanvas.width = size;
    cCanvas.height = size;
    const cCtx = cCanvas.getContext('2d')!;
    cCtx.fillStyle = primaryHex;
    cCtx.fillRect(0, 0, size, size);

    // 3 horizontal golden sponge layers peeking through thin frosting scrape
    const bandPositions = [0.22, 0.5, 0.78];
    bandPositions.forEach((frac, bIdx) => {
      const yMid = frac * size;
      const bandH = 44 + (bIdx % 2) * 14;
      const spongeGrad = cCtx.createLinearGradient(0, yMid - bandH, 0, yMid + bandH);
      spongeGrad.addColorStop(0, 'rgba(196, 148, 92, 0)');
      spongeGrad.addColorStop(0.28, 'rgba(196, 148, 92, 0.72)');
      spongeGrad.addColorStop(0.5, 'rgba(176, 126, 72, 0.88)');
      spongeGrad.addColorStop(0.72, 'rgba(196, 148, 92, 0.72)');
      spongeGrad.addColorStop(1, 'rgba(196, 148, 92, 0)');
      cCtx.fillStyle = spongeGrad;
      cCtx.fillRect(0, yMid - bandH, size, bandH * 2);

      // Coarse airy sponge pores
      for (let i = 0; i < 650; i++) {
        const px = rnd() * size;
        const py = yMid + (rnd() - 0.5) * bandH * 1.45;
        const rad = 1.2 + rnd() * 2.8;
        cCtx.fillStyle = rnd() > 0.35 ? 'rgba(128, 82, 42, 0.42)' : 'rgba(222, 182, 126, 0.38)';
        cCtx.beginPath();
        cCtx.arc(px, py, rad, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = rnd() > 0.4 ? 'rgba(38,38,38,0.58)' : 'rgba(182,182,182,0.45)';
        bCtx.beginPath();
        bCtx.arc(px, py, rad, 0, Math.PI * 2);
        bCtx.fill();

        rCtx.fillStyle = 'rgba(232,232,232,0.65)';
        rCtx.beginPath();
        rCtx.arc(px, py, rad + 0.5, 0, Math.PI * 2);
        rCtx.fill();
      }
    });

    // Horizontal translucent buttercream scraper smears over sponge
    for (let i = 0; i < 24; i++) {
      const sy = rnd() * size;
      const sh = 14 + rnd() * 34;
      cCtx.fillStyle = 'rgba(255, 250, 240, 0.28)';
      cCtx.fillRect(0, sy, size, sh);
      bCtx.fillStyle = 'rgba(220,220,220,0.42)';
      bCtx.fillRect(0, sy, size, sh * 0.6);
      rCtx.fillStyle = 'rgba(110,110,110,0.4)';
      rCtx.fillRect(0, sy, size, sh * 0.6);
    }

    albedoMap = new THREE.CanvasTexture(cCanvas);
    albedoMap.colorSpace = THREE.SRGBColorSpace;
    albedoMap.wrapS = THREE.RepeatWrapping;
    albedoMap.wrapT = THREE.ClampToEdgeWrapping;
    albedoMap.repeat.set(1, 1);
    albedoMap.anisotropy = maxAnisotropy;
    albedoMap.needsUpdate = true;
    repeatX = 1;
    repeatY = 1;
  } else if (surfaceFinish === 'Horizontal Comb Stripes') {
    // Machined bakery-comb fluted parallel horizontal buttercream ribs
    repeatX = 2;
    repeatY = 1;
    normalStrength = 3.5;
    const ribs = 18;
    const ribH = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const y0 = i * ribH;
      const g = bCtx.createLinearGradient(0, y0, 0, y0 + ribH);
      g.addColorStop(0.0, '#1e1e1e');
      g.addColorStop(0.18, '#666666');
      g.addColorStop(0.46, '#f6f6f6');
      g.addColorStop(0.62, '#dcdcdc');
      g.addColorStop(0.84, '#444444');
      g.addColorStop(1.0, '#1e1e1e');
      bCtx.fillStyle = g;
      bCtx.fillRect(0, y0, size, ribH + 0.5);

      const rg = rCtx.createLinearGradient(0, y0, 0, y0 + ribH);
      rg.addColorStop(0.0, 'rgb(148,148,148)');
      rg.addColorStop(0.48, 'rgb(74,74,74)');
      rg.addColorStop(1.0, 'rgb(148,148,148)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(0, y0, size, ribH + 0.5);
    }
    // Fine horizontal combing drag lines
    for (let i = 0; i < 160; i++) {
      const py = rnd() * size;
      bCtx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(20,20,20,0.14)';
      bCtx.fillRect(0, py, size, 1.2);
    }
  } else if (surfaceFinish === 'Crushed Pistachio Coat') {
    // Rich roasted crushed pistachio & golden almond crumble coat
    repeatX = 3;
    repeatY = 1;
    normalStrength = 3.2;
    const cCanvas = document.createElement('canvas');
    cCanvas.width = size;
    cCanvas.height = size;
    const cCtx = cCanvas.getContext('2d')!;
    cCtx.fillStyle = '#97AB6E';
    cCtx.fillRect(0, 0, size, size);

    const nutPalette = ['#6F8A3F', '#8FA858', '#B7C882', '#526A2B', '#C9B486', '#866C44'];
    for (let i = 0; i < 2800; i++) {
      const nx = rnd() * size;
      const ny = rnd() * size;
      const nw = 3 + rnd() * 7;
      const nh = 2 + rnd() * 5;
      const rot = rnd() * Math.PI;
      cCtx.save();
      cCtx.translate(nx, ny);
      cCtx.rotate(rot);
      cCtx.fillStyle = nutPalette[Math.floor(rnd() * nutPalette.length)];
      cCtx.beginPath();
      cCtx.ellipse(0, 0, nw * 0.5, nh * 0.5, 0, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();

      const shade = 78 + Math.floor(rnd() * 170);
      bCtx.save();
      bCtx.translate(nx, ny);
      bCtx.rotate(rot);
      bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, nw * 0.55, nh * 0.55, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      const rg = 192 + Math.floor(rnd() * 52);
      rCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
      rCtx.fillRect(nx - 2, ny - 2, 4, 4);
    }

    albedoMap = new THREE.CanvasTexture(cCanvas);
    albedoMap.colorSpace = THREE.SRGBColorSpace;
    albedoMap.wrapS = THREE.RepeatWrapping;
    albedoMap.wrapT = THREE.RepeatWrapping;
    albedoMap.repeat.set(3, 1);
    albedoMap.anisotropy = maxAnisotropy;
    albedoMap.needsUpdate = true;
  } else if (surfaceFinish === 'Pearlescent Shimmer') {
    // Metallic champagne mica shimmer with fine pearlescent sparkle micro-flakes
    repeatX = 2;
    repeatY = 1;
    normalStrength = 0.92;
    for (let y = 0; y < size; y += 3) {
      const wave = 128 + Math.sin(y * 0.09) * 11 + Math.cos(y * 0.21) * 4;
      bCtx.fillStyle = `rgb(${wave | 0},${wave | 0},${wave | 0})`;
      bCtx.fillRect(0, y, size, 3);
      const rWave = 58 + Math.sin(y * 0.09 + 0.6) * 18;
      rCtx.fillStyle = `rgb(${rWave | 0},${rWave | 0},${rWave | 0})`;
      rCtx.fillRect(0, y, size, 3);
    }
    for (let i = 0; i < 2400; i++) {
      rCtx.fillStyle = rnd() > 0.45 ? 'rgba(20,20,20,0.72)' : 'rgba(92,92,92,0.5)';
      rCtx.fillRect(rnd() * size, rnd() * size, 2, 2);
      bCtx.fillStyle = rnd() > 0.5 ? 'rgba(182,182,182,0.45)' : 'rgba(96,96,96,0.35)';
      bCtx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
    }
  } else {
    // Smooth Royal Fondant: porcelain sugar-paste micro-grain + ultra-faint bench-scraper pass
    repeatX = 2;
    repeatY = 1;
    normalStrength = 0.72;
    for (let y = 0; y < size; y += 4) {
      const wave = 128 + Math.sin(y * 0.11) * 4.5 + (rnd() - 0.5) * 3;
      bCtx.fillStyle = `rgb(${wave | 0},${wave | 0},${wave | 0})`;
      bCtx.fillRect(0, y, size, 4);
      const rWave = 112 + Math.sin(y * 0.07 + 1.2) * 8; // centered cleanly around 0.44
      rCtx.fillStyle = `rgb(${rWave | 0},${rWave | 0},${rWave | 0})`;
      rCtx.fillRect(0, y, size, 4);
    }
    // Ultra-fine icing sugar porcelain grain
    for (let i = 0; i < 3600; i++) {
      const g = 114 + Math.floor(rnd() * 30);
      bCtx.fillStyle = `rgba(${g},${g},${g},0.42)`;
      bCtx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = surfaceFinish === 'Artisanal Marble Ombre' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = surfaceFinish === 'Artisanal Marble Ombre' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const normalMap = heightCanvasToNormalTexture(bCanvas, normalStrength, repeatX, repeatY, maxAnisotropy);
  if (surfaceFinish === 'Artisanal Marble Ombre') {
    normalMap.wrapT = THREE.ClampToEdgeWrapping;
  }

  return { map: albedoMap, bumpMap, normalMap, roughnessMap };
}

export function createMarblePedestalMaps(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 10, 256, 256, 270);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.65, '#F6F2EC');
  grad.addColorStop(1, '#E9E2D7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#2d2d2d';
  rCtx.fillRect(0, 0, size, size);

  const rnd = makeRng(909);
  for (let v = 0; v < 14; v++) {
    const isGoldVein = v % 5 === 0;
    ctx.strokeStyle = isGoldVein
      ? 'rgba(196, 162, 92, 0.22)'
      : `rgba(128, 124, 120, ${0.1 + rnd() * 0.14})`;
    ctx.lineWidth = isGoldVein ? 1.2 : 1.0 + rnd() * 2.6;
    rCtx.strokeStyle = 'rgba(105,105,105,0.4)';
    rCtx.lineWidth = ctx.lineWidth + 1;

    ctx.beginPath();
    rCtx.beginPath();
    let x = rnd() * size;
    let y = 0;
    ctx.moveTo(x, y);
    rCtx.moveTo(x, y);
    for (let s = 0; s < 32; s++) {
      x += Math.sin(s * 0.55 + v * 2.1) * 18 + (rnd() - 0.35) * 14;
      y += size / 32;
      ctx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    ctx.stroke();
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

export function createGoldFoilMaps(maxAnisotropy = 4): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#2d2d2d';
  rCtx.fillRect(0, 0, size, size);

  const rnd = makeRng(2424);
  // Crisp organic crinkle facets imitating hammered edible 24K gold leaf
  for (let i = 0; i < 240; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const rad = 8 + rnd() * 24;
    const shade = 55 + Math.floor(rnd() * 165);
    bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.48)`;
    bCtx.beginPath();
    bCtx.moveTo(x, y - rad * 0.5);
    bCtx.lineTo(x + rad * (0.4 + rnd() * 0.5), y + (rnd() - 0.5) * rad);
    bCtx.lineTo(x - rad * (0.4 + rnd() * 0.5), y + rad * 0.6);
    bCtx.closePath();
    bCtx.fill();

    const rVal = 26 + Math.floor(rnd() * 68);
    rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.45)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 0.45, 0, Math.PI * 2);
    rCtx.fill();
  }
  // Sharp specular crease folds
  for (let i = 0; i < 90; i++) {
    bCtx.strokeStyle = rnd() > 0.5 ? 'rgba(245,245,245,0.55)' : 'rgba(25,25,25,0.55)';
    bCtx.lineWidth = 1 + rnd() * 1.8;
    bCtx.beginPath();
    const sx = rnd() * size;
    const sy = rnd() * size;
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + (rnd() - 0.5) * 60, sy + (rnd() - 0.5) * 60);
    bCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { bumpMap, roughnessMap };
}

export function createLacePorcelainBoardTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  bg.addColorStop(0, '#FFFFFF');
  bg.addColorStop(0.78, '#FAF6EE');
  bg.addColorStop(0.95, '#EFE7D8');
  bg.addColorStop(1, '#DFD2BC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Delicate embossed porcelain lace scallops near outer edge
  ctx.strokeStyle = 'rgba(184, 152, 86, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.465, 0, Math.PI * 2);
  ctx.stroke();

  const scallops = 48;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.strokeStyle = 'rgba(202, 178, 128, 0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * Math.PI * 2;
    const x = cx + Math.cos(a) * size * 0.445;
    const y = cy + Math.sin(a) * size * 0.445;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.stroke();
    const px = cx + Math.cos(a) * size * 0.415;
    const py = cy + Math.sin(a) * size * 0.415;
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(196, 168, 108, 0.36)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createStudioBackdropTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base warm champagne-taupe studio wall gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0.0, '#D2C2A8');
  wallGrad.addColorStop(0.56, '#E8DEC8');
  wallGrad.addColorStop(0.76, '#DCCFB6');
  wallGrad.addColorStop(1.0, '#C9B79B');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle warm softbox halo centered behind the cake + rich outer vignette
  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.44, 70, w * 0.5, h * 0.48, w * 0.64);
  vignette.addColorStop(0.0, 'rgba(246, 238, 222, 0.36)');
  vignette.addColorStop(0.48, 'rgba(232, 222, 200, 0.0)');
  vignette.addColorStop(0.82, 'rgba(176, 155, 126, 0.28)');
  vignette.addColorStop(1.0, 'rgba(128, 108, 82, 0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Very subtle linen/plaster bakery wall micro-texture
  const rnd = makeRng(701);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle =
      rnd() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(92,74,52,0.035)';
    ctx.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 38, 1 + rnd() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createStudioTableTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 26, 256, 256, 360);
  grad.addColorStop(0, '#E8DEC8');
  grad.addColorStop(0.48, '#D6C7AE');
  grad.addColorStop(0.82, '#C7B599');
  grad.addColorStop(1, '#B5A184');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rnd = makeRng(444);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle =
      rnd() > 0.5 ? 'rgba(255,248,234,0.12)' : 'rgba(98,78,54,0.065)';
    ctx.fillRect(rnd() * size, rnd() * size, 16 + rnd() * 58, 1 + rnd() * 2.2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(38, 18, 10, 0.52)');
  grad.addColorStop(0.38, 'rgba(38, 18, 10, 0.28)');
  grad.addColorStop(0.72, 'rgba(38, 18, 10, 0.08)');
  grad.addColorStop(1, 'rgba(38, 18, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSparkleSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Soft warm golden glow core
  const glow = ctx.createRadialGradient(c, c, 2, c, c, c * 0.85);
  glow.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
  glow.addColorStop(0.22, 'rgba(255, 224, 130, 0.92)');
  glow.addColorStop(0.52, 'rgba(218, 172, 62, 0.35)');
  glow.addColorStop(1.0, 'rgba(218, 172, 62, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4-point star sparkle flare
  ctx.fillStyle = 'rgba(255, 255, 244, 0.95)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? c * 0.9 : c * 0.14;
    const px = c + Math.cos(a) * r;
    const py = c + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSpiralLollipopTexture(variantIndex: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const isGoldCream = variantIndex % 2 === 1;
  const colA = isGoldCream ? '#FFF6E6' : '#FFF9F6';
  const colB = isGoldCream ? '#D19A2B' : '#C62839';
  const colC = isGoldCream ? '#F0CE74' : '#E85364';

  ctx.fillStyle = colA;
  ctx.fillRect(0, 0, size, size);

  // Crisp Archimedes candy swirl arms spiraling cleanly from center
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  const cA = new THREE.Color(colA);
  const cB = new THREE.Color(colB);
  const cC = new THREE.Color(colC);
  const arms = 6;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const wave = Math.sin(a * arms + r * 14.5);
      let col = cA;
      if (wave > 0.25) col = cB;
      else if (wave > -0.1) col = cC;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(col.r * 255);
      data[idx + 1] = Math.round(col.g * 255);
      data[idx + 2] = Math.round(col.b * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved rose petal geometry with smooth two-tone vertex color gradient
 * (deeper warm blush/champagne center base fading to creamy ivory tips).
 */
function createGradientPetalGeometry(
  width: number,
  height: number,
  cupDepth: number,
  innerHex: number,
  outerHex: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const innerCol = new THREE.Color(innerHex);
  const outerCol = new THREE.Color(outerHex);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, y / height + 0.5)); // 0 = base, 1 = petal tip
    const u = Math.max(-1, Math.min(1, x / (width * 0.5)));

    // Rounded heart-shaped rose petal silhouette
    const taper = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.94);
    const lipFlare = v > 0.7 ? Math.pow((v - 0.7) / 0.3, 1.4) * cupDepth * 0.85 : 0;
    const cupZ = (1 - u * u) * Math.sin(v * Math.PI) * cupDepth - lipFlare;
    const notch = v > 0.88 ? Math.abs(u) * 0.012 : 0;

    pos.setXYZ(i, x * (0.28 + taper * 0.82), (v - 0.05) * height + notch, cupZ);

    // Rich two-tone blend: deeper center base -> soft creamy ivory outer edge/tip
    const mix = Math.pow(v, 0.82) * 0.82 + Math.abs(u) * 0.18;
    tmpCol.copy(innerCol).lerp(outerCol, Math.min(1, mix));
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createStrawberryMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#850E1F');
  grad.addColorStop(0.32, '#C81E34');
  grad.addColorStop(0.84, '#B6162B');
  grad.addColorStop(1, '#E35E5E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#969696';
  bCtx.fillRect(0, 0, size, size);

  for (let row = 0; row < 12; row++) {
    const y = 16 + row * 20;
    const cols = 14;
    for (let col = 0; col < cols; col++) {
      const x = ((col + (row % 2) * 0.5) / cols) * size;
      ctx.fillStyle = 'rgba(68, 4, 12, 0.55)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 3.4, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ECC96E';
      ctx.beginPath();
      ctx.ellipse(x, y, 1.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep recessed seed dimple for genuine strawberry relief
      const dimple = bCtx.createRadialGradient(x, y, 0.5, x, y, 5.2);
      dimple.addColorStop(0, '#202020');
      dimple.addColorStop(0.5, '#5a5a5a');
      dimple.addColorStop(1, 'rgba(150,150,150,0)');
      bCtx.fillStyle = dimple;
      bCtx.beginPath();
      bCtx.arc(x, y, 5.2, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.needsUpdate = true;
  return { map, bumpMap };
}

function createButterflyWingTexture(tintHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(20, 128, 12, 140, 128, 220);
  grad.addColorStop(0, '#FFFDF9');
  grad.addColorStop(0.55, tintHex);
  grad.addColorStop(0.88, '#D7AE5A');
  grad.addColorStop(1, '#9E7426');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(184, 134, 42, 0.58)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = -0.65 + i * 0.28;
    ctx.beginPath();
    ctx.moveTo(10, 128);
    ctx.quadraticCurveTo(100, 128 + Math.sin(a) * 65, 240, 128 + Math.sin(a) * 125);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFerreroTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4B2413';
  ctx.fillRect(0, 0, size, size);

  const rnd = makeRng(314);
  // Roasted crushed hazelnut bumps across glossy chocolate shell
  for (let i = 0; i < 240; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 3 + rnd() * 6;
    ctx.fillStyle = rnd() > 0.45 ? '#6B381B' : '#321409';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp placeholder wafer texture if user selects Photo Frame/Sheet before uploading.
 */
export function createEdiblePhotoPlaceholderTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FAF2E6';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#C99B3B';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.fillStyle = '#5A3A28';
  ctx.font = 'italic 600 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Your Edible Photo', size / 2, size / 2 - 22);
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillStyle = '#9E765E';
  ctx.fillText('Upload in Toppers Tab', size / 2, size / 2 + 28);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a crisp transparent CanvasTexture for the laser-cut gold calligraphy crown topper.
 */
function createCalligraphyTopperTexture(phrase: string): THREE.CanvasTexture {
  const w = 768;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const gold = ctx.createLinearGradient(0, 40, w, h - 40);
  gold.addColorStop(0, '#FFF0B8');
  gold.addColorStop(0.35, '#D4AF37');
  gold.addColorStop(0.7, '#FBE295');
  gold.addColorStop(1, '#9E721A');

  const lines = phrase.split('\n');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(40,20,6,0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;

  // Metallic gold outline for crisp silhouette from front or back
  lines.forEach((line, idx) => {
    const y = lines.length === 1 ? h / 2 : h / 2 + (idx === 0 ? -56 : 56);
    ctx.font = 'italic 700 108px "Playfair Display", Georgia, serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#8F6818';
    ctx.strokeText(line, w / 2, y);
    ctx.fillStyle = gold;
    ctx.fillText(line, w / 2, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a clean digit texture for molded 3D wax number candles (0–9).
 */
function createCandleDigitTexture(digit: string): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const gold = ctx.createLinearGradient(0, 0, w, h);
  gold.addColorStop(0, '#FFF0BC');
  gold.addColorStop(0.45, '#D9AD3D');
  gold.addColorStop(1, '#9E721B');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 320px "Playfair Display", Georgia, serif';
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#6E4B0D';
  ctx.strokeText(digit, w / 2, h / 2 + 10);
  ctx.fillStyle = gold;
  ctx.fillText(digit, w / 2, h / 2 + 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlaqueCanvasTexture(
  text: string,
  style: CakeInscriptionStyle3D,
  _accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#442014');
  bg.addColorStop(0.35, '#2E140B');
  bg.addColorStop(0.68, '#261009');
  bg.addColorStop(1, '#1A0A06');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const goldGrad = ctx.createLinearGradient(0, 0, w, h);
  goldGrad.addColorStop(0, '#F5D98B');
  goldGrad.addColorStop(0.4, '#D4AF37');
  goldGrad.addColorStop(0.7, '#FBE5A2');
  goldGrad.addColorStop(1, '#AA8022');
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(247, 224, 152, 0.72)';
  ctx.strokeRect(42, 42, w - 84, h - 84);

  const drawFlourish = (y: number) => {
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 140, y);
    ctx.quadraticCurveTo(w / 2 - 60, y - 14, w / 2, y);
    ctx.quadraticCurveTo(w / 2 + 60, y + 14, w / 2 + 140, y);
    ctx.stroke();
    ctx.fillStyle = '#F7DF94';
    ctx.beginPath();
    ctx.arc(w / 2, y, 5, 0, Math.PI * 2);
    ctx.fill();
  };
  drawFlourish(84);
  drawFlourish(h - 84);

  const cleanText = (text || 'Happy Birthday!').trim().slice(0, 32);
  let fontPrefix = 'italic 600 ';
  let fontFamily = '"Playfair Display", Georgia, serif';
  if (style === 'Classic Serif') {
    fontPrefix = '700 ';
    fontFamily = 'Georgia, "Times New Roman", serif';
  } else if (style === 'Modern Clean') {
    fontPrefix = '600 ';
    fontFamily = '"Plus Jakarta Sans", system-ui, sans-serif';
  }

  let fontSize = cleanText.length > 22 ? 66 : cleanText.length > 14 ? 82 : 96;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;
  while (ctx.measureText(cleanText).width > w - 180 && fontSize > 40) {
    fontSize -= 3;
    ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(cleanText, w / 2, h / 2 + 5);
  ctx.fillStyle = goldGrad;
  ctx.fillText(cleanText, w / 2, h / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCurvedPlaqueGroup(
  plaqueMat: THREE.Material,
  goldMat: THREE.Material,
  curveRadius = 1.24,
  isRound = true
): THREE.Group {
  const group = new THREE.Group();
  const w = 1.28;
  const h = 0.45;
  const arcR = Math.max(0.75, curveRadius * 1.028);

  const wrapVertex = (x: number, zOffset = 0): { cx: number; cz: number } => {
    if (!isRound) return { cx: x, cz: zOffset };
    const theta = x / arcR;
    const r = arcR + zOffset;
    return {
      cx: Math.sin(theta) * r,
      cz: Math.cos(theta) * r - arcR,
    };
  };

  const frameGeo = new THREE.PlaneGeometry(w + 0.06, h + 0.06, 32, 1);
  const fPos = frameGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const { cx, cz } = wrapVertex(x, 0.002);
    fPos.setX(i, cx);
    fPos.setZ(i, cz);
  }
  frameGeo.computeVertexNormals();
  const goldBackMat = (goldMat as THREE.MeshPhysicalMaterial).clone();
  goldBackMat.side = THREE.DoubleSide;
  const goldBack = new THREE.Mesh(frameGeo, goldBackMat);
  goldBack.castShadow = true;
  group.add(goldBack);

  const faceGeo = new THREE.PlaneGeometry(w, h, 32, 1);
  const pos = faceGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const { cx, cz } = wrapVertex(x, 0.015);
    pos.setX(i, cx);
    pos.setZ(i, cz);
  }
  faceGeo.computeVertexNormals();
  group.add(new THREE.Mesh(faceGeo, plaqueMat));

  const finialGeo = new THREE.SphereGeometry(0.036, 14, 12);
  [-1, 1].forEach((dir) => {
    const edge = wrapVertex(dir * (w * 0.5 + 0.025), 0.01);
    const topF = new THREE.Mesh(finialGeo, goldMat);
    topF.position.set(edge.cx, h * 0.5 + 0.015, edge.cz);
    const botF = new THREE.Mesh(finialGeo, goldMat);
    botF.position.set(edge.cx, -h * 0.5 - 0.015, edge.cz);
    group.add(topF, botF);
  });

  const pegGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.1, 10);
  [-0.36, 0.36].forEach((px) => {
    const pWrap = wrapVertex(px, -0.008);
    const peg = new THREE.Mesh(pegGeo, goldMat);
    peg.position.set(pWrap.cx, -h * 0.5 - 0.03, pWrap.cz);
    peg.rotation.x = 0.2;
    group.add(peg);
  });

  return group;
}

export function buildSliceCutFaceGroup(
  shape: CakeShape3D,
  radius: number,
  height: number,
  angle: number,
  material: THREE.Material
): THREE.Mesh {
  const p = sampleCakePerimeter(shape, radius, angle);
  const geo = new THREE.PlaneGeometry(Math.hypot(p.x, p.z), height);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(p.x * 0.5, height * 0.5, p.z * 0.5);
  mesh.rotation.y = -Math.atan2(p.z, p.x);
  return mesh;
}

export function buildTierDripGroup(
  shape: CakeShape3D,
  radius: number,
  height: number,
  dripStyle: CakeDripStyle3D,
  dripMaterial: THREE.Material,
  skipStart?: number,
  skipEnd?: number,
  dripLength: DripLengthPreset = 'Medium',
  dripThickness: DripThicknessPreset = 'Medium'
): THREE.Group {
  const group = new THREE.Group();
  const isMetallic = dripStyle === 'Metallic Ribbon' || dripStyle === 'Rose Gold Metallic';
  const isThick = dripStyle === 'Thick Ganache' || dripThickness === 'Thick';
  const isRainbow = dripStyle === 'Rainbow Pastel Drip';
  const isSliced = skipStart !== undefined && skipEnd !== undefined;

  const lengthMin = dripLength === 'Short' ? 0.12 : dripLength === 'Long' ? 0.28 : 0.18;
  const lengthSpan = dripLength === 'Short' ? 0.22 : dripLength === 'Long' ? 0.48 : 0.44;
  const thickMult = dripThickness === 'Fine' ? 0.74 : dripThickness === 'Thick' ? 1.28 : 1.0;

  const rainbowMats: THREE.MeshPhysicalMaterial[] = isRainbow
    ? ['#F7A8B8', '#FFD59E', '#FFF1A8', '#A8E6CF', '#A0D2EB', '#D5B3FF'].map(
        (hex) =>
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(hex),
            roughness: 0.11,
            metalness: 0.02,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            reflectivity: 1.0,
            envMapIntensity: 1.3,
          })
      )
    : [];

  const isInSkipZone = (theta: number, pad = 0.035): boolean => {
    if (!isSliced || skipStart === undefined || skipEnd === undefined) return false;
    const norm = (((theta - skipStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const span = (((skipEnd - skipStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return norm > pad && norm < span - pad;
  };

  // Match tier body bevel & subtle artisanal swell from createTierBodyGeometry
  const tierBevel =
    shape === 'Round' && !isSliced
      ? Math.min(0.085, height * 0.095)
      : !isSliced
        ? Math.min(0.072, height * 0.082)
        : 0;

  // Multi-harmonic organic wave used for both the pouring skirt and varied drip lengths (18%–62%)
  const sampleDripWave = (theta: number): number => {
    const h =
      0.5 +
      0.24 * Math.sin(theta * 3 + 0.45) +
      0.16 * Math.cos(theta * 5 + 1.4) +
      0.1 * Math.sin(theta * 7 + 2.65);
    return Math.max(0, Math.min(1, h));
  };

  const poolLipOverhang = isMetallic ? 0.014 : isThick ? 0.022 : 0.017;
  const poolThickness = isMetallic ? 0.03 : isThick ? 0.044 : 0.038;
  const skirtDrop = isMetallic ? 0.055 : isThick ? 0.092 : 0.076;

  // === 1. SEAMLESS BEVELED TOP GANACHE POOL CAP ===
  if (shape === 'Round' && !isSliced) {
    // High-resolution LatheGeometry pool flowing flush across the top crown and curving over the bevel
    const outerLipR = radius + poolLipOverhang;
    const poolTopY = height + poolThickness;
    const lipCenterY = height - tierBevel * 0.25;
    const skirtBottomY = Math.max(height * 0.65, height - tierBevel - skirtDrop);

    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.001, poolTopY),
      new THREE.Vector2(radius * 0.46, poolTopY - 0.002),
      new THREE.Vector2(radius - tierBevel * 0.92, poolTopY - 0.005),
    ];

    // Lush rounded pouring shoulder rolling smoothly over the cake top edge
    const shoulderSteps = 10;
    for (let i = 0; i <= shoulderSteps; i++) {
      const a = (i / shoulderSteps) * (Math.PI / 2);
      const rStart = radius - tierBevel * 0.92;
      const rx = outerLipR - rStart;
      const ry = poolTopY - 0.005 - lipCenterY;
      pts.push(
        new THREE.Vector2(
          rStart + Math.sin(a) * rx,
          lipCenterY + Math.cos(a) * ry
        )
      );
    }

    // Smooth vertical pouring apron clinging to radius + 0.008 with subtle rounded bottom tuck
    const apronMidY = (lipCenterY + skirtBottomY) * 0.5;
    pts.push(new THREE.Vector2(outerLipR - 0.003, apronMidY));
    pts.push(new THREE.Vector2(radius + 0.009, skirtBottomY + 0.016));
    pts.push(new THREE.Vector2(radius + 0.001, skirtBottomY + 0.004));
    // Tucked inside cake wall so bottom edge is watertight with zero gap
    pts.push(new THREE.Vector2(radius * 0.985, skirtBottomY));

    const capGeo = new THREE.LatheGeometry(pts, 96);

    // Gently undulate the lower apron edge so the pool flows seamlessly into the varied drip streams
    const pos = capGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      if (dist > radius * 0.94 && y < lipCenterY) {
        const theta = Math.atan2(z, x);
        const dropFactor = Math.max(0, Math.min(1, (lipCenterY - y) / Math.max(0.01, lipCenterY - skirtBottomY)));
        const apronWave = (sampleDripWave(theta) - 0.35) * (isThick ? 0.048 : 0.036);
        pos.setY(i, y - apronWave * dropFactor);
      }
    }
    pos.needsUpdate = true;
    capGeo.computeVertexNormals();

    const capMesh = new THREE.Mesh(capGeo, dripMaterial);
    capMesh.name = 'ganache-pool-cap';
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);
  } else {
    // Heart, Square, Hexagon, or Sliced Round: solid beveled footprint cap sitting flush on top
    const angleStart = isSliced && skipEnd !== undefined ? skipEnd : 0;
    const angleSweep =
      isSliced && skipStart !== undefined && skipEnd !== undefined
        ? Math.PI * 2 - ((((skipEnd - skipStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2))
        : Math.PI * 2;

    const capBevel = isSliced ? 0.008 : isThick ? 0.032 : isMetallic ? 0.022 : 0.026;
    const capRadius = isSliced
      ? radius + 0.004
      : Math.max(0.15, radius + poolLipOverhang - capBevel * 0.72);
    const footShape = buildCakeFootprintShape(shape, capRadius, angleStart, angleSweep, 96);
    const capGeo = new THREE.ExtrudeGeometry(footShape, {
      depth: isSliced ? poolThickness : Math.max(0.014, poolThickness - capBevel * 0.65),
      bevelEnabled: true,
      bevelThickness: capBevel,
      bevelSize: isSliced ? 0.004 : capBevel * 0.78,
      bevelSegments: 8,
      curveSegments: 32,
    });
    capGeo.rotateX(-Math.PI / 2);
    // Offset cleanly above cake crown to eliminate any coplanar Z-fighting
    capGeo.translate(0, isSliced ? height + 0.004 : height - capBevel * 0.28, 0);
    capGeo.computeVertexNormals();

    const capMesh = new THREE.Mesh(capGeo, dripMaterial);
    capMesh.name = 'ganache-pool-cap';
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    // Smooth glossy lip collar hugging the outer rim so vertical rivulets merge effortlessly into the cap
    const collarSegs = 88;
    const collarR = isThick ? 0.038 : isMetallic ? 0.024 : 0.031;
    const collarPts: THREE.Vector3[] = [];
    const flushCollar = (closed: boolean) => {
      if (collarPts.length > 2) {
        const curve = new THREE.CatmullRomCurve3(collarPts, closed);
        const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, collarPts.length), collarR, 14, closed);
        const tubeMesh = new THREE.Mesh(tubeGeo, dripMaterial);
        tubeMesh.receiveShadow = true;
        group.add(tubeMesh);
      }
      collarPts.length = 0;
    };

    for (let i = 0; i <= collarSegs; i++) {
      const theta = (i / collarSegs) * Math.PI * 2;
      if (isInSkipZone(theta, 0.04)) {
        flushCollar(false);
        continue;
      }
      const p = sampleCakePerimeter(shape, radius + 0.006, theta);
      const yWave = (sampleDripWave(theta) - 0.5) * 0.012;
      collarPts.push(new THREE.Vector3(p.x, height - 0.006 + yWave, p.z));
    }
    flushCollar(!isSliced);
  }

  // === 2. SMOOTH VARIED-LENGTH TEARDROP RIVULETS (26–30 STREAMS) ===
  const count = isThick ? 30 : isMetallic ? 26 : 28;
  const radiusScale = Math.max(0.74, Math.min(1.18, radius / 1.15));
  const baseStreamR = (isThick ? 0.034 : isMetallic ? 0.022 : 0.028) * radiusScale * thickMult;

  // Shared high-segment geometries for silky softbox specular reflections & low GC overhead
  const neckProfile = [
    new THREE.Vector2(0.001, 0.52),
    new THREE.Vector2(2.05, 0.52),
    new THREE.Vector2(1.62, 0.24),
    new THREE.Vector2(1.24, -0.05),
    new THREE.Vector2(1.04, -0.32),
    new THREE.Vector2(0.98, -0.52),
    new THREE.Vector2(0.001, -0.52),
  ];
  const neckGeo = new THREE.LatheGeometry(neckProfile, 22);
  const shaftGeo = new THREE.CylinderGeometry(0.98, 1.04, 1.0, 22, 1, false);
  const bulbGeo = new THREE.SphereGeometry(1.0, 22, 18);

  const wallOffset = 0.008;
  const streamStartY = height - Math.min(tierBevel * 0.42, 0.026);

  for (let i = 0; i < count; i++) {
    // Organic non-uniform perimeter spacing
    const theta = (i / count) * Math.PI * 2 + Math.sin(i * 2.31 + 0.7) * 0.028;
    if (isInSkipZone(theta, 0.055)) continue;

    // Smooth harmonic variation scaled by Short / Medium / Long preset
    const w = sampleDripWave(theta);
    const localJitter = 0.06 * Math.sin(i * 3.7 + 1.1);
    const dripRatio = Math.max(
      0.1,
      Math.min(0.84, lengthMin + w * lengthSpan + localJitter)
    );
    const totalLen = Math.max(0.11, height * dripRatio);

    // Subtle organic thickness variance: longer drops pool slightly plumper at the tip
    const thickFactor = 0.86 + (i % 3) * 0.09 + w * 0.12;
    const streamR = baseStreamR * thickFactor;
    const bulbRx = streamR * 1.24;
    const bulbRy = streamR * 1.38;
    const bulbRz = streamR * 1.08;

    const neckH = Math.min(totalLen * 0.38, streamR * 2.9);
    const shaftLen = Math.max(0.04, totalLen - bulbRy * 0.55);
    const bulbY = streamStartY - shaftLen;

    // Hug the cake wall cleanly (radius + 0.008) with outward normal orientation
    const p = sampleCakePerimeter(shape, radius, theta);
    const streamX = p.x + p.nx * wallOffset;
    const streamZ = p.z + p.nz * wallOffset;
    const yaw = -Math.atan2(p.nz, p.nx) + Math.PI / 2;

    const streamMat = isRainbow ? rainbowMats[i % rainbowMats.length] : dripMaterial;

    const rivulet = new THREE.Group();
    rivulet.position.set(streamX, 0, streamZ);
    rivulet.rotation.y = yaw;

    // Concave flared pouring neck tucked cleanly into the top ganache lip
    const neckMesh = new THREE.Mesh(neckGeo, streamMat);
    neckMesh.scale.set(streamR, neckH, streamR * 0.88);
    neckMesh.position.set(0, streamStartY - neckH * 0.38, 0);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    rivulet.add(neckMesh);

    // Rounded vertical cylindrical drip column hugging the wall
    const shaftMesh = new THREE.Mesh(shaftGeo, streamMat);
    shaftMesh.scale.set(streamR, shaftLen, streamR * 0.88);
    shaftMesh.position.set(0, streamStartY - shaftLen * 0.5, 0);
    shaftMesh.castShadow = true;
    shaftMesh.receiveShadow = true;
    rivulet.add(shaftMesh);

    // Plump, glossy spherical teardrop bulb catching softbox studio reflections
    const bulbMesh = new THREE.Mesh(bulbGeo, streamMat);
    bulbMesh.scale.set(bulbRx, bulbRy, bulbRz);
    bulbMesh.position.set(0, bulbY, streamR * 0.1);
    bulbMesh.castShadow = true;
    bulbMesh.receiveShadow = true;
    rivulet.add(bulbMesh);

    group.add(rivulet);
  }

  return group;
}

/**
 * Helper: test whether an angle falls inside the open slice cutout gap.
 */
function isAngleInSliceGap(theta: number, skipStart?: number, skipEnd?: number): boolean {
  if (skipStart === undefined || skipEnd === undefined) return false;
  const twoPi = Math.PI * 2;
  const norm = (((theta - skipStart) % twoPi) + twoPi) % twoPi;
  const span = (((skipEnd - skipStart) % twoPi) + twoPi) % twoPi;
  return norm > 0.02 && norm < span - 0.02;
}

/**
 * Ultra-Realistic Sculpted 3D Bakery Piping Borders:
 * - Shell Border: Plump overlapping fluted teardrop shells tilted at a natural 35° piping-bag angle
 * - Star Drop: Soft sculpted 8-point ribbed rosette cream puffs (never sharp cones)
 * - Pearl Beading: Glossy plump spherical cream pearls sitting flush against the tier seam
 * - Twisted Gold Rope / Braided Crown: Smooth intertwined helical TubeGeometry strands
 * - Ruffle Trim: Continuous undulating sinusoidal petal-tip #104 cream ribbon hugging the tier edge
 */
export function buildPipingBorder(
  shape: CakeShape3D,
  radius: number,
  yPos: number,
  style: PipingBorderPro,
  material: THREE.Material,
  skipStart?: number,
  skipEnd?: number
): THREE.Object3D | null {
  if (style === 'None') return null;

  const isTop = yPos > 0.25;

  // 1. Intertwined Helical Strands: Twisted Gold Rope (2-strand) & Braided Crown (3-strand)
  if (style === 'Twisted Gold Rope' || style === 'Braided Crown') {
    const grp = new THREE.Group();
    const isBraid = style === 'Braided Crown';
    const rBase = isTop ? radius * 0.942 : radius * 1.018;
    const sampleCount = 128;
    const twists = Math.max(16, Math.round(radius * (isBraid ? 13 : 17)));
    const phases = isBraid ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3] : [0, Math.PI];
    const tubeRadius = isBraid ? 0.028 : 0.032;
    const waveR = isBraid ? 0.03 : 0.024;
    const waveAmpY = isBraid ? 0.028 : 0.022;
    const yCenter = yPos + (isTop ? 0.038 : 0.048);

    const flushSegment = (pts: THREE.Vector3[], isClosed: boolean) => {
      if (pts.length < 3) return;
      const curve = new THREE.CatmullRomCurve3(pts, isClosed);
      const tubularSegs = isClosed ? 148 : Math.max(24, pts.length * 2);
      const geo = new THREE.TubeGeometry(curve, tubularSegs, tubeRadius, 12, isClosed);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    };

    phases.forEach((phase) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= sampleCount; i++) {
        const theta = (i / sampleCount) * Math.PI * 2;
        if (isAngleInSliceGap(theta, skipStart, skipEnd)) {
          flushSegment(pts, false);
          pts.length = 0;
          continue;
        }
        const wave = Math.sin(theta * twists + phase);
        const waveY = Math.cos(theta * twists + phase);
        const p = sampleCakePerimeter(shape, rBase + wave * waveR, theta);
        pts.push(new THREE.Vector3(p.x, yCenter + waveY * waveAmpY, p.z));
      }
      flushSegment(pts, skipStart === undefined);
    });
    return grp;
  }

  // 2. Continuous Undulating Sinusoidal Cream Ribbon (Petal Tip #104 Ruffle Trim)
  if (style === 'Ruffle Trim') {
    const grp = new THREE.Group();
    const angularSteps = 168;
    const profileSteps = 8; // From attached inner edge (0) to billowing outer ruffled lip (1)
    const ruffleCount = Math.max(22, Math.round(radius * 22));
    const ribbonHeight = isTop ? 0.098 : 0.125;
    const rAttach = isTop ? radius * 0.935 : radius * 1.008;
    const yAttach = yPos + (isTop ? 0.012 : 0.016);

    const buildRibbonSegment = (thetas: number[]) => {
      if (thetas.length < 3) return;
      const cols = thetas.length;
      const rows = profileSteps + 1;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let c = 0; c < cols; c++) {
        const theta = thetas[c];
        const basePt = sampleCakePerimeter(shape, rAttach, theta);
        const u = c / Math.max(1, cols - 1);
        const primaryWave = Math.sin(theta * ruffleCount);
        const harmonicWave = Math.sin(theta * ruffleCount * 2 + 0.65) * 0.28;
        const wave = primaryWave + harmonicWave;

        for (let r = 0; r <= profileSteps; r++) {
          const v = r / profileSteps; // 0 = attached edge, 1 = billowing ruffled lip
          // Soft petal curve: billows smoothly outward and gently folds down/up with rich pleats
          const billow = Math.pow(v, 1.15);
          const radialFlare = isTop
            ? v * 0.048 + billow * (0.042 + wave * 0.028)
            : v * 0.056 + billow * (0.048 + wave * 0.032);
          const verticalLift = isTop
            ? v * ribbonHeight + Math.cos(theta * ruffleCount) * billow * 0.018
            : v * ribbonHeight * 0.92 + Math.cos(theta * ruffleCount) * billow * 0.022;
          // Gentle thickness pillowing so light wraps softly around every fold
          const px = basePt.x + basePt.nx * radialFlare;
          const pz = basePt.z + basePt.nz * radialFlare;
          const py = yAttach + verticalLift;
          positions.push(px, py, pz);
          uvs.push(u * 6, v);
        }
      }

      for (let c = 0; c < cols - 1; c++) {
        for (let r = 0; r < profileSteps; r++) {
          const a = c * rows + r;
          const b = (c + 1) * rows + r;
          const d = c * rows + (r + 1);
          const e = (c + 1) * rows + (r + 1);
          indices.push(a, b, e, a, e, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const ribbonMat = material.clone();
      ribbonMat.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(geo, ribbonMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);

      // Soft inner piping bead hiding the ribbon attachment seam cleanly
      const seamPts = thetas.map((theta) => {
        const sp = sampleCakePerimeter(shape, rAttach + 0.008, theta);
        return new THREE.Vector3(sp.x, yAttach + 0.016, sp.z);
      });
      const isClosed = skipStart === undefined;
      const seamCurve = new THREE.CatmullRomCurve3(seamPts, isClosed);
      const seamGeo = new THREE.TubeGeometry(seamCurve, Math.max(32, seamPts.length), 0.024, 10, isClosed);
      const seamMesh = new THREE.Mesh(seamGeo, material);
      seamMesh.castShadow = true;
      seamMesh.receiveShadow = true;
      grp.add(seamMesh);
    };

    const segThetas: number[] = [];
    for (let i = 0; i <= angularSteps; i++) {
      const theta = (i / angularSteps) * Math.PI * 2;
      if (isAngleInSliceGap(theta, skipStart, skipEnd)) {
        buildRibbonSegment(segThetas);
        segThetas.length = 0;
        continue;
      }
      segThetas.push(theta);
    }
    buildRibbonSegment(segThetas);
    return grp;
  }

  // 3. Sculpted Instanced Piping: Classic Fluted Shells, Plump Star Rosette Drops & Royal Pearls
  const count =
    style === 'Pearl Beading'
      ? Math.max(34, Math.round(radius * 32))
      : style === 'Shell Border'
        ? Math.max(26, Math.round(radius * 23))
        : Math.max(24, Math.round(radius * 21));

  let geo: THREE.BufferGeometry;
  if (style === 'Shell Border') {
    // Plump teardrop shell with soft rounded 8-flute ridges (never sharp spiky cones)
    const shellPts = [
      new THREE.Vector2(0.003, -0.098), // rounded tail tip
      new THREE.Vector2(0.02, -0.082),
      new THREE.Vector2(0.038, -0.052),
      new THREE.Vector2(0.058, -0.014),
      new THREE.Vector2(0.074, 0.022), // plump creamy belly
      new THREE.Vector2(0.076, 0.048),
      new THREE.Vector2(0.062, 0.072),
      new THREE.Vector2(0.034, 0.088),
      new THREE.Vector2(0.004, 0.094),
    ];
    geo = new THREE.LatheGeometry(shellPts, 24);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ang = Math.atan2(pz, px);
      // Softly fade flute depth near tail & rounded nose so cream stays pillowy
      const vNorm = THREE.MathUtils.clamp((py + 0.098) / 0.192, 0, 1);
      const envelope = Math.sin(vNorm * Math.PI);
      const flute = 1 + Math.sin(ang * 8) * 0.14 * envelope;
      // Gentle arched shell profile hugging the curve
      const archX = (1 - Math.abs(vNorm - 0.5) * 2) * 0.014;
      pos.setX(i, px * flute + archX);
      pos.setZ(i, pz * flute * 0.92);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  } else if (style === 'Star Drop') {
    // Plump sculpted 8-point rosette buttercream puff with rounded kiss peak
    const starPts = [
      new THREE.Vector2(0.004, -0.046),
      new THREE.Vector2(0.068, -0.044), // cushioned base seating flush on cake
      new THREE.Vector2(0.078, -0.018),
      new THREE.Vector2(0.072, 0.016),
      new THREE.Vector2(0.056, 0.046),
      new THREE.Vector2(0.036, 0.068),
      new THREE.Vector2(0.016, 0.082),
      new THREE.Vector2(0.004, 0.088), // soft rounded swirl tip
    ];
    geo = new THREE.LatheGeometry(starPts, 24);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const vNorm = THREE.MathUtils.clamp((py + 0.046) / 0.134, 0, 1);
      // Slight gentle swirl twist around the vertical axis like a real #1M tip squeeze
      const twist = vNorm * 0.62;
      const ang = Math.atan2(pz, px) - twist;
      const envelope = Math.sin(vNorm * Math.PI * 0.92);
      const flute = 1 + Math.sin(ang * 8) * 0.16 * envelope;
      pos.setX(i, px * flute);
      pos.setZ(i, pz * flute);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  } else {
    // Royal Pearl Beading: smooth plump pearl slightly cushioned at bottom
    geo = new THREE.SphereGeometry(0.056, 20, 16);
    geo.computeVertexNormals();
  }

  const validPoints: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    if (isAngleInSliceGap(theta, skipStart, skipEnd)) continue;
    validPoints.push(
      sampleCakePerimeter(shape, isTop ? radius * 0.93 : radius * 1.016, theta)
    );
  }
  if (validPoints.length === 0) return null;

  const inst = new THREE.InstancedMesh(geo, material, validPoints.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const groupOut = style === 'Pearl Beading' ? new THREE.Group() : null;

  validPoints.forEach((p, idx) => {
    const outward = isTop ? 0.0 : 0.018;
    const baseY =
      yPos +
      (isTop
        ? style === 'Shell Border'
          ? 0.04
          : style === 'Star Drop'
            ? 0.042
            : 0.038
        : style === 'Shell Border'
          ? 0.05
          : style === 'Star Drop'
            ? 0.048
            : 0.044);
    dummy.position.set(p.x + p.nx * outward, baseY, p.z + p.nz * outward);
    const tangentYaw = -Math.atan2(p.nz, p.nx);
    const micro = 0.96 + Math.sin(idx * 2.3) * 0.045;

    if (style === 'Shell Border') {
      // Natural 35° piping-bag angle overlapping snugly along the perimeter tangent
      const bagTilt = (35 * Math.PI) / 180; // ~0.61 rad
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(bagTilt, tangentYaw + Math.PI * 0.5, isTop ? -0.18 : 0.16);
      dummy.scale.set(1.04 * micro, 1.24 * micro, 0.96 * micro);
    } else if (style === 'Star Drop') {
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(isTop ? 0.08 : 0.34, tangentYaw + idx * 0.25, 0);
      dummy.scale.set(1.06 * micro, 0.96 * micro, 1.06 * micro);
    } else {
      dummy.rotation.order = 'XYZ';
      dummy.rotation.set(0, tangentYaw, 0);
      dummy.scale.set(1.02 * micro, 0.9 * micro, 1.02 * micro);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();

  if (groupOut) {
    groupOut.add(inst);
    // Subtle dark crevice collar band nestled underneath pearls for authentic AO separation
    const aoPts = validPoints.map((p) => {
      const collarY = yPos + (isTop ? 0.008 : 0.012);
      const collarOut = isTop ? -0.006 : 0.006;
      return new THREE.Vector3(p.x + p.nx * collarOut, collarY, p.z + p.nz * collarOut);
    });
    if (aoPts.length > 3) {
      const closed = skipStart === undefined;
      const aoCurve = new THREE.CatmullRomCurve3(aoPts, closed);
      const aoGeo = new THREE.TubeGeometry(aoCurve, closed ? 96 : Math.max(24, aoPts.length * 2), 0.016, 6, closed);
      const aoMat = new THREE.MeshStandardMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.12,
        roughness: 1,
        metalness: 0,
        depthWrite: false,
      });
      const aoMesh = new THREE.Mesh(aoGeo, aoMat);
      groupOut.add(aoMesh);
    }
    return groupOut;
  }

  return inst;
}

/**
 * Side-Wall Luxury Wraps: 24K Gold Leaf Wrap, Satin Ribbon & 3D Bow, or Quilted Gold Studs.
 */
export function buildSideWallWrapGroup(
  shape: CakeShape3D,
  radius: number,
  height: number,
  sideWrap: SideWrapStyle,
  goldMat: THREE.Material,
  ribbonMat: THREE.Material,
  isBottomTier: boolean
): THREE.Group | null {
  if (sideWrap === 'clean') return null;
  const grp = new THREE.Group();

  if (sideWrap === 'gold-leaf-wrap') {
    // Delicate, irregular, thin 24K gold leaf flakes clustered organically beside edges & floral accents
    const rnd = makeRng(isBottomTier ? 108 : Math.round(radius * 100));
    const foilMaps = createGoldFoilMaps(4);
    const foilMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4af37,
      metalness: 0.94,
      roughness: 0.18,
      bumpMap: foilMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: foilMaps.roughnessMap,
      clearcoat: 0.48,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    // 3 asymmetrical artisan clusters around the tier (leaving rich ivory buttercream breathing room!)
    const clusterCenters = isBottomTier
      ? [0.78, 2.24, -1.35]
      : [0.58, 2.52, -0.92];

    clusterCenters.forEach((centerTheta, cIdx) => {
      const flakesInCluster = isBottomTier ? 8 : 6;
      for (let i = 0; i < flakesInCluster; i++) {
        // Organic horizontal ribbon spread near lower/upper edges, never giant blocky squares
        const thetaSpread = (rnd() - 0.5) * 0.62;
        const theta = centerTheta + thetaSpread;
        const p = sampleCakePerimeter(shape, radius * 1.007, theta);
        const isTinySpeck = i >= flakesInCluster - 3;
        const pw = isTinySpeck ? 0.045 + rnd() * 0.04 : 0.08 + rnd() * 0.075;
        const ph = isTinySpeck ? 0.04 + rnd() * 0.04 : height * (0.08 + rnd() * 0.12);

        const foilShape = new THREE.Shape();
        const pts = 11;
        for (let v = 0; v < pts; v++) {
          const ang = (v / pts) * Math.PI * 2;
          const jag = 0.42 + rnd() * 0.72;
          const sx = Math.cos(ang) * pw * 0.62 * jag;
          const sy = Math.sin(ang) * ph * 0.62 * jag;
          if (v === 0) foilShape.moveTo(sx, sy);
          else foilShape.lineTo(sx, sy);
        }
        foilShape.closePath();

        const foilGeo = new THREE.ShapeGeometry(foilShape, 3);
        const pos = foilGeo.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const lx = pos.getX(v);
          const ly = pos.getY(v);
          const curveWrap = shape === 'Round' ? -(lx * lx) / (2 * Math.max(radius, 0.5)) : 0;
          const crinkle = Math.sin(lx * 24 + i) * 0.002 + Math.cos(ly * 22 + cIdx) * 0.002;
          pos.setZ(v, curveWrap + crinkle);
        }
        foilGeo.computeVertexNormals();

        const foil = new THREE.Mesh(foilGeo, foilMat);
        // Cluster delicately near the lower edge above piping OR upper shoulder edge
        const nearTop = cIdx % 2 === 1 && i % 2 === 0;
        const yFrac = nearTop ? 0.72 + (rnd() - 0.5) * 0.18 : 0.24 + (rnd() - 0.5) * 0.18;
        foil.position.set(
          p.x + p.nx * 0.005,
          Math.min(height - ph * 0.65, Math.max(ph * 0.65 + 0.06, yFrac * height)),
          p.z + p.nz * 0.005
        );
        foil.rotation.y = Math.atan2(p.nx, p.nz);
        foil.rotation.z = (rnd() - 0.5) * 0.85;
        grp.add(foil);
      }
    });
    return grp;
  }

  if (sideWrap === 'satin-ribbon-bow') {
    // Smooth satin ribbon band encircling lower tier wall + sculpted 3D double-loop bow
    const bandY = Math.min(height * 0.28, 0.26);
    const bandPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) {
      const theta = (i / 72) * Math.PI * 2;
      const p = sampleCakePerimeter(shape, radius * 1.012, theta);
      bandPts.push(new THREE.Vector3(p.x, bandY, p.z));
    }
    const bandCurve = new THREE.CatmullRomCurve3(bandPts, true);
    const band = new THREE.Mesh(new THREE.TubeGeometry(bandCurve, 80, 0.068, 10, true), ribbonMat);
    band.scale.y = 1.6;
    band.position.y = -bandY * 0.6;
    grp.add(band);

    // Sculpted 3D Bow mounted on front-right edge so it shines alongside the plaque
    if (isBottomTier) {
      const bowAngle = Math.PI * 0.36;
      const bp = sampleCakePerimeter(shape, radius * 1.04, bowAngle);
      const bow = new THREE.Group();
      const loopGeo = new THREE.TorusGeometry(0.14, 0.048, 12, 24);
      [-1, 1].forEach((dir) => {
        const loop = new THREE.Mesh(loopGeo, ribbonMat);
        loop.scale.set(1.25, 0.72, 0.55);
        loop.position.set(dir * 0.14, 0.02, 0.02);
        loop.rotation.z = dir * -0.25;
        bow.add(loop);

        // Draped ribbon tail
        const tailCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.03, 0, 0.02),
          new THREE.Vector3(dir * 0.12, -0.14, 0.06),
          new THREE.Vector3(dir * 0.22, -0.28, 0.03),
        ]);
        const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.042, 8, false), ribbonMat);
        tail.scale.z = 0.35;
        bow.add(tail);
      });
      // Center satin knot
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), ribbonMat);
      knot.scale.set(0.85, 1.0, 0.85);
      bow.add(knot);
      bow.position.set(bp.x + bp.nx * 0.03, bandY, bp.z + bp.nz * 0.03);
      bow.rotation.y = Math.atan2(bp.nx, bp.nz);
      grp.add(bow);
    }
    return grp;
  }

  if (sideWrap === 'quilted-gold-studs') {
    // Gleaming instanced 24K gold sugar dragee studs pinned at every diamond intersection
    const cols = Math.max(14, Math.round(radius * 12));
    const rows = 3;
    const studGeo = new THREE.SphereGeometry(0.028, 10, 8);
    const inst = new THREE.InstancedMesh(studGeo, goldMat, cols * rows);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const y = height * (0.24 + r * 0.25);
      const phase = (r % 2) * (Math.PI / cols);
      for (let c = 0; c < cols; c++) {
        const theta = (c / cols) * Math.PI * 2 + phase;
        const p = sampleCakePerimeter(shape, radius * 1.006, theta);
        dummy.position.set(p.x + p.nx * 0.008, y, p.z + p.nz * 0.008);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    grp.add(inst);
    return grp;
  }

  if (sideWrap === 'floral-lace') {
    // Edible ivory floral lace filigree band wrapping around the tier wall
    const w = 512;
    const h = 192;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.95)';
    ctx.fillStyle = 'rgba(255, 250, 240, 0.9)';
    ctx.lineWidth = 3;

    const motifs = 8;
    const step = w / motifs;
    for (let i = 0; i < motifs; i++) {
      const cx = (i + 0.5) * step;
      // Scalloped arch
      ctx.beginPath();
      ctx.arc(cx, h * 0.62, step * 0.44, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, h * 0.62, step * 0.3, Math.PI, 0, false);
      ctx.stroke();
      // Central 6-petal rosette filigree
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(a) * 14,
          h * 0.54 + Math.sin(a) * 14,
          9,
          4.5,
          a,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      // Eyelet dots along rim
      for (let d = 0; d < 5; d++) {
        const a = Math.PI + (d / 4) * Math.PI;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * step * 0.46, h * 0.62 + Math.sin(a) * step * 0.46, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Lower braided trim line
    ctx.fillRect(0, h * 0.84, w, 6);
    const laceTex = new THREE.CanvasTexture(canvas);
    laceTex.colorSpace = THREE.SRGBColorSpace;
    laceTex.wrapS = THREE.RepeatWrapping;
    laceTex.wrapT = THREE.ClampToEdgeWrapping;
    laceTex.repeat.set(Math.max(2, Math.round(radius * 2)), 1);
    laceTex.needsUpdate = true;

    const laceMat = new THREE.MeshPhysicalMaterial({
      map: laceTex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.58,
      sheen: 0.4,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const bandH = height * 0.44;
    const bandGeo = new THREE.CylinderGeometry(radius * 1.014, radius * 1.014, bandH, 72, 1, true);
    const mesh = new THREE.Mesh(bandGeo, laceMat);
    mesh.position.y = bandH * 0.5 + 0.04;
    if (shape !== 'Round') {
      // Scale subtly for non-round shapes to hug perimeter
      const pos = bandGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const theta = Math.atan2(z, x);
        const p = sampleCakePerimeter(shape, radius * 1.018, theta);
        pos.setX(i, p.x);
        pos.setZ(i, p.z);
      }
      pos.needsUpdate = true;
      bandGeo.computeVertexNormals();
    }
    grp.add(mesh);
    return grp;
  }

  if (sideWrap === 'choco-fence') {
    // Artisan vertical dark chocolate bark collar panels hugging the tier wall
    const chocoMat = new THREE.MeshPhysicalMaterial({
      color: 0x35190d,
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });
    const panels = Math.max(18, Math.round(radius * 16));
    const rnd = makeRng(isBottomTier ? 314 : Math.round(radius * 91));
    const panelW = (Math.PI * 2 * radius * 0.94) / panels;
    const panelGeo = new THREE.BoxGeometry(panelW * 0.92, 1.0, 0.032);
    for (let i = 0; i < panels; i++) {
      const theta = (i / panels) * Math.PI * 2;
      const p = sampleCakePerimeter(shape, radius * 1.022, theta);
      const ph = height * (0.72 + rnd() * 0.34);
      const mesh = new THREE.Mesh(panelGeo, chocoMat);
      mesh.scale.y = ph;
      mesh.position.set(p.x + p.nx * 0.012, ph * 0.5 + 0.01, p.z + p.nz * 0.012);
      mesh.rotation.y = Math.atan2(p.nx, p.nz) + (rnd() - 0.5) * 0.05;
      mesh.rotation.z = (rnd() - 0.5) * 0.06;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
    return grp;
  }

  if (sideWrap === 'brush-strokes') {
    // Layered upward feathered buttercream brush strokes hugging the lower half of the wall
    const rnd = makeRng(isBottomTier ? 707 : Math.round(radius * 55));
    const palette = [0xfff8ee, 0xf2dfc4, 0xd4af37];
    const mats = palette.map(
      (hex, i) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          metalness: i === 2 ? 0.85 : 0.0,
          roughness: i === 2 ? 0.2 : 0.38,
          clearcoat: i === 2 ? 0.45 : 0.14,
          side: THREE.DoubleSide,
        })
    );
    const strokeCount = Math.max(20, Math.round(radius * 18));
    const strokeShape = new THREE.Shape();
    strokeShape.moveTo(-0.06, 0);
    strokeShape.quadraticCurveTo(-0.075, 0.22, -0.028, 0.42);
    strokeShape.quadraticCurveTo(0, 0.48, 0.028, 0.42);
    strokeShape.quadraticCurveTo(0.075, 0.22, 0.06, 0);
    strokeShape.closePath();
    const strokeGeo = new THREE.ExtrudeGeometry(strokeShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    for (let i = 0; i < strokeCount; i++) {
      const theta = (i / strokeCount) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
      const p = sampleCakePerimeter(shape, radius * 1.012, theta);
      const mesh = new THREE.Mesh(strokeGeo, mats[i % mats.length]);
      const sy = height * (0.48 + rnd() * 0.62);
      mesh.scale.set(0.85 + rnd() * 0.45, sy, 0.9);
      mesh.position.set(p.x + p.nx * 0.006, 0.02, p.z + p.nz * 0.006);
      mesh.rotation.y = Math.atan2(p.nx, p.nz);
      mesh.rotation.z = (rnd() - 0.5) * 0.18;
      grp.add(mesh);
    }
    return grp;
  }

  if (sideWrap === 'wafer-ruffles') {
    // Tiered pleated translucent wafer-paper ruffles cascading softly down the tier wall
    const ruffleMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff6ea,
      roughness: 0.52,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xfffdf8),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      const rowY = height * (0.2 + r * 0.27);
      const pts: THREE.Vector3[] = [];
      const segs = 96;
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const pleat = Math.sin(theta * (24 + r * 4)) * 0.028;
        const p = sampleCakePerimeter(shape, radius * 1.032 + pleat, theta);
        pts.push(new THREE.Vector3(p.x, rowY + Math.cos(theta * 18 + r) * 0.018, p.z));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 112, 0.042, 8, true), ruffleMat);
      tube.scale.y = 1.65;
      tube.position.y = -rowY * 0.65;
      tube.castShadow = true;
      tube.receiveShadow = true;
      grp.add(tube);
    }
    return grp;
  }

  return null;
}

/**
 * Grand Crown Topper & Number Candles mounted centered atop the highest tier.
 * Returns { group, candleFlames } so candle flames can flicker smoothly in the render loop.
 */
export function buildCrownTopperGroup(
  kind: CrownTopperKind,
  candleNumber: number,
  topRadius: number,
  ediblePhotoTex: THREE.Texture | null,
  goldMat: THREE.Material
): { group: THREE.Group; candleFlames: THREE.Mesh[] } {
  const group = new THREE.Group();
  const candleFlames: THREE.Mesh[] = [];
  if (kind === 'none') return { group, candleFlames };

  if (kind === 'royal-crown') {
    const r = Math.min(0.46, topRadius * 0.48);
    // Beveled base circlet
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 0.94, 0.14, 32, 1, true),
      goldMat
    );
    (band.material as THREE.MeshPhysicalMaterial).side = THREE.DoubleSide;
    band.position.y = 0.07;
    group.add(band);

    const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, 0.028, 12, 48), goldMat);
    lowerRim.rotation.x = Math.PI / 2;
    lowerRim.position.y = 0.015;
    group.add(lowerRim);

    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 12, 48), goldMat);
    upperRim.rotation.x = Math.PI / 2;
    upperRim.position.y = 0.14;
    group.add(upperRim);

    // 8 regal spires topped with champagne pearls + ruby cabochon gems around band
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8ec,
      roughness: 0.18,
      clearcoat: 0.9,
      metalness: 0.08,
    });
    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xa51d3a,
      roughness: 0.12,
      clearcoat: 1.0,
      metalness: 0.25,
    });

    const spires = 8;
    for (let i = 0; i < spires; i++) {
      const a = (i / spires) * Math.PI * 2;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const isTall = i % 2 === 0;
      const h = isTall ? 0.34 : 0.22;

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.068, h, 8), goldMat);
      spire.position.set(sx, 0.14 + h * 0.5, sz);
      spire.rotation.z = -Math.cos(a) * 0.12;
      spire.rotation.x = Math.sin(a) * 0.12;
      group.add(spire);

      const pearl = new THREE.Mesh(new THREE.SphereGeometry(isTall ? 0.042 : 0.032, 12, 10), pearlMat);
      pearl.position.set(sx * 1.06, 0.14 + h, sz * 1.06);
      group.add(pearl);

      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), rubyMat);
      gem.position.set(Math.cos(a) * (r + 0.008), 0.075, Math.sin(a) * (r + 0.008));
      group.add(gem);
    }

    // Center curved royal orb finial
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), pearlMat);
    finial.position.y = 0.54;
    group.add(finial);
    return { group, candleFlames };
  }

  if (kind === 'calligraphy-birthday' || kind === 'calligraphy-anniversary') {
    const phrase =
      kind === 'calligraphy-birthday' ? 'Happy\nBirthday' : 'Happy\nAnniversary';
    const tex = createCalligraphyTopperTexture(phrase);
    const signMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.68), signMat);
    sign.position.y = 0.62;
    group.add(sign);

    // Twin slim metallic gold acrylic sticks anchored cleanly into top tier
    const stickGeo = new THREE.CylinderGeometry(0.015, 0.012, 0.5, 10);
    [-0.24, 0.24].forEach((px) => {
      const stick = new THREE.Mesh(stickGeo, goldMat);
      stick.position.set(px, 0.22, -0.01);
      group.add(stick);
    });
    return { group, candleFlames };
  }

  if (kind === 'number-candles') {
    const safeNum = Math.max(0, Math.min(99, Math.round(candleNumber || 0)));
    const digits = String(safeNum).split('');
    const spacing = 0.36;
    const startX = -((digits.length - 1) * spacing) / 2;

    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const wickMat = new THREE.MeshStandardMaterial({ color: 0x241914, roughness: 0.9 });

    digits.forEach((digit, idx) => {
      const x = startX + idx * spacing;
      const dTex = createCandleDigitTexture(digit);
      const digitMat = new THREE.MeshBasicMaterial({
        map: dTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
      });
      // Slight 3D thickness via stacked front/mid/back planes
      [-0.015, 0, 0.015].forEach((dz) => {
        const layer = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.62), digitMat);
        layer.position.set(x, 0.36, dz);
        group.add(layer);
      });
      const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.16, 8), goldMat);
      pick.position.set(x, 0.06, 0);
      group.add(pick);

      // Wick + warm flickering candle flame
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), wickMat);
      wick.position.set(x, 0.68, 0);
      group.add(wick);

      const flameGeo = new THREE.ConeGeometry(0.042, 0.14, 12);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(x, 0.78, 0);
      group.add(flame);
      candleFlames.push(flame);
    });
    return { group, candleFlames };
  }

  if (kind === 'rose-bouquet') {
    // Lush cascading cluster of 7 sculpted 16-petal Kannauj roses crowning the cake
    const positions: Array<[number, number, number, number]> = [
      [0, 0.06, 0, 0.64],
      [0.26, 0.02, 0.16, 0.52],
      [-0.24, 0.03, 0.18, 0.54],
      [0.16, 0.02, -0.24, 0.5],
      [-0.2, 0.01, -0.22, 0.48],
      [0.02, 0.0, 0.34, 0.46],
      [0.34, -0.02, -0.08, 0.46],
    ];
    positions.forEach(([x, y, z, s], i) => {
      const rose = buildToppingMesh('roses', i);
      rose.position.set(x, y, z);
      rose.scale.setScalar(s);
      rose.rotation.set(y < 0 ? 0.35 : 0.1, i * 1.1, 0);
      group.add(rose);
    });
    return { group, candleFlames };
  }

  // Ornate standing Edible Photo Frame topper
  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.055), goldMat);
  frameOuter.position.set(0, 0.44, 0);
  group.add(frameOuter);

  const photoTex = ediblePhotoTex || createEdiblePhotoPlaceholderTexture();
  const photoFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.6),
    new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.45 })
  );
  photoFace.position.set(0, 0.44, 0.03);
  group.add(photoFace);

  [-0.26, 0.26].forEach((px) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.2, 8), goldMat);
    leg.position.set(px, 0.06, 0);
    group.add(leg);
  });

  return { group, candleFlames };
}

function createCuppedPetalGeometry(width: number, height: number, curl = 0.045): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + height * 0.5;
    const ny = y / height;
    const nx = x / (width * 0.5);
    const taper = 0.42 + Math.sin(ny * Math.PI * 0.82) * 0.72;
    const zCup = nx * nx * -curl + ny * ny * curl * 0.85;
    pos.setXYZ(i, x * taper, y, zCup);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSerratedLeafGeometry(width: number, length: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  const teeth = 5;
  for (let i = 1; i <= teeth; i++) {
    const t = i / teeth;
    const w = Math.sin(t * Math.PI) * width * 0.55;
    s.lineTo(w * 1.15, t * length * 0.92);
    s.lineTo(w * 0.78, Math.min(length, (t + 0.05) * length * 0.96));
  }
  s.lineTo(0, length);
  for (let i = teeth; i >= 1; i--) {
    const t = i / teeth;
    const w = Math.sin(t * Math.PI) * width * 0.55;
    s.lineTo(-w * 0.78, Math.min(length, (t + 0.05) * length * 0.96));
    s.lineTo(-w * 1.15, t * length * 0.92);
  }
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const ny = y / Math.max(length, 0.01);
    // Natural leaf arch + slight V-fold down central midrib
    pos.setZ(i, Math.abs(x) * 0.16 - ny * ny * 0.036);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photorealistic sculpted multi-part 3D bakery toppings (grounded flush at y = 0).
 */
export function buildToppingMesh(kind: ToppingKind, seedIndex = 0): THREE.Group {
  const group = new THREE.Group();
  const foilMaps = kind === 'gold-leaf' || kind === 'ferrero' ? createGoldFoilMaps(4) : null;
  const goldLeafMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9b342,
    metalness: 0.94,
    roughness: foilMaps ? 0.18 : 0.16,
    bumpMap: foilMaps?.bumpMap,
    bumpScale: 0.022,
    roughnessMap: foilMaps?.roughnessMap,
    clearcoat: 0.52,
    clearcoatRoughness: 0.18,
    side: THREE.DoubleSide,
  });

  if (kind === 'gold-leaf') {
    const rnd = makeRng(555 + seedIndex * 37);
    for (let i = 0; i < 4; i++) {
      const fShape = new THREE.Shape();
      for (let v = 0; v < 9; v++) {
        const a = (v / 9) * Math.PI * 2;
        const r = 0.068 + rnd() * 0.042;
        const fx = Math.cos(a) * r * (i % 2 === 0 ? 1.22 : 0.9);
        const fy = Math.sin(a) * r;
        if (v === 0) fShape.moveTo(fx, fy);
        else fShape.lineTo(fx, fy);
      }
      fShape.closePath();
      const geo = new THREE.ShapeGeometry(fShape, 3);
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vy = pos.getY(v);
        pos.setZ(v, Math.sin(vx * 26 + i * 1.9) * 0.015 + Math.cos(vy * 28 + i) * 0.014);
      }
      geo.computeVertexNormals();
      const foil = new THREE.Mesh(geo, goldLeafMat);
      foil.position.set((i - 1.5) * 0.048, 0.032 + (i % 2) * 0.028, (i % 2 === 0 ? 1 : -1) * 0.028);
      foil.rotation.set(-0.65 + i * 0.34, i * 1.4, 0.28 * (i - 1.5));
      group.add(foil);
    }
    group.scale.setScalar(1.6);
    return group;
  }

  if (kind === 'ferrero') {
    // Pleated brown/gold fluted paper cup + textured hazelnut-studded gold-dusted truffle sphere
    const cupMat = new THREE.MeshStandardMaterial({
      color: 0x3f2314,
      roughness: 0.72,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const cupPts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.088, 0.004),
      new THREE.Vector2(0.118, 0.04),
      new THREE.Vector2(0.138, 0.078),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPts, 28);
    // Add crisp radial pleated ridges around paper cup rim
    const cPos = cupGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i++) {
      const px = cPos.getX(i);
      const py = cPos.getY(i);
      const pz = cPos.getZ(i);
      const r = Math.hypot(px, pz);
      if (r > 0.05 && py > 0.01) {
        const a = Math.atan2(pz, px);
        const pleat = 1 + Math.sin(a * 14) * 0.065;
        cPos.setX(i, px * pleat);
        cPos.setZ(i, pz * pleat);
      }
    }
    cupGeo.computeVertexNormals();
    group.add(new THREE.Mesh(cupGeo, cupMat));

    // Delicate gold-foil ruffled rim collar inside the dark pleated cup
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.01, 8, 28), goldLeafMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.074;
    group.add(rim);

    const fTex = createFerreroTexture();
    const pralineMat = new THREE.MeshPhysicalMaterial({
      map: fTex,
      bumpMap: fTex,
      bumpScale: 0.032,
      roughness: 0.34,
      metalness: 0.24,
      clearcoat: 0.56,
      clearcoatRoughness: 0.22,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.116, 22, 18), pralineMat);
    ball.position.y = 0.124;
    group.add(ball);

    // Classic cream-gold dusting flecks & tiny oval paper seal sticker
    const dustGeo = new THREE.SphereGeometry(0.011, 6, 5);
    for (let d = 0; d < 9; d++) {
      const phi = (d / 9) * Math.PI * 2 + seedIndex;
      const elev = 0.25 + (d % 3) * 0.26;
      const speck = new THREE.Mesh(dustGeo, goldLeafMat);
      speck.position.set(
        Math.cos(phi) * Math.cos(elev) * 0.118,
        0.124 + Math.sin(elev) * 0.112,
        Math.sin(phi) * Math.cos(elev) * 0.118
      );
      group.add(speck);
    }
    const seal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.034, 0.01, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbf4e4, roughness: 0.45 })
    );
    seal.position.set(0, 0.236, 0.02);
    seal.rotation.x = 0.22;
    group.add(seal);

    group.scale.setScalar(1.85);
    return group;
  }

  if (kind === 'lollipops') {
    // Glossy red-and-white / gold-and-cream striped spiral candy pop on clean ivory stick
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xfcf8f2, roughness: 0.35 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.015, 0.44, 10), stickMat);
    stick.position.y = 0.22;
    group.add(stick);

    const spiralTex = createSpiralLollipopTexture(seedIndex);
    const candyFaceMat = new THREE.MeshPhysicalMaterial({
      map: spiralTex,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      metalness: seedIndex % 2 === 1 ? 0.14 : 0.02,
    });
    const candyRimMat = new THREE.MeshPhysicalMaterial({
      color: seedIndex % 2 === 1 ? 0xd9a83a : 0xc62839,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.055, 32),
      [candyRimMat, candyFaceMat, candyFaceMat]
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.46;
    group.add(disc);

    // Glossy sugar torus rim wrapping the lollipop disc edge
    const edgeRing = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.024, 12, 32), candyRimMat);
    edgeRing.position.y = 0.46;
    group.add(edgeRing);

    // Tiny satin ribbon bow tied neatly beneath the candy head
    const bowCol = seedIndex % 2 === 1 ? 0xd4af37 : 0xa52436;
    const bowMat = new THREE.MeshPhysicalMaterial({ color: bowCol, roughness: 0.32, sheen: 0.8 });
    [-1, 1].forEach((dir) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.01, 8, 16), bowMat);
      loop.position.set(dir * 0.036, 0.29, 0.016);
      loop.rotation.y = dir * 0.45;
      loop.scale.set(1.25, 0.8, 0.7);
      group.add(loop);
    });

    // Natural tilted presentation angle on the cake
    group.rotation.z = seedIndex % 2 === 0 ? -0.18 : 0.18;
    group.rotation.x = 0.08;
    group.scale.setScalar(1.8);
    return group;
  }

  if (kind === 'sugar-pearls') {
    const pearlColors = [0xfff8ec, 0xf2dfc0, 0xd4af37, 0xf7efe4];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + seedIndex * 0.5;
      const dist = i === 0 ? 0 : 0.068 + (i % 2) * 0.028;
      const r = 0.032 + (i % 3) * 0.012;
      const isGold = i % 3 === 1;
      const mat = new THREE.MeshPhysicalMaterial({
        color: pearlColors[i % pearlColors.length],
        roughness: 0.14,
        metalness: isGold ? 0.92 : 0.12,
        clearcoat: 0.95,
      });
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      pearl.position.set(Math.cos(a) * dist, r, Math.sin(a) * dist);
      group.add(pearl);
    }
    group.scale.setScalar(1.6);
    return group;
  }

  if (kind === 'berries') {
    // Tapered heart-shaped glossy strawberry + 5-point emerald calyx crown + dusty-blue blueberries
    const strawProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.044, 0.026),
      new THREE.Vector2(0.095, 0.105),
      new THREE.Vector2(0.112, 0.168),
      new THREE.Vector2(0.09, 0.212),
      new THREE.Vector2(0.001, 0.222),
    ];
    const strawMaps = createStrawberryMaps();
    const strawMat = new THREE.MeshPhysicalMaterial({
      map: strawMaps.map,
      bumpMap: strawMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    const strawberry = new THREE.Group();
    const berryBody = new THREE.Mesh(new THREE.LatheGeometry(strawProfile, 26), strawMat);
    berryBody.scale.set(1.06, 1.0, 0.94); // subtly heart-shaped
    strawberry.add(berryBody);

    // Crisp 5-point dark-emerald green leaf calyx crown
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2d5a27,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const leafGeo = createSerratedLeafGeometry(0.052, 0.105);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.014, 0.214, Math.sin(a) * 0.014);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = a;
      leaf.rotation.x = Math.PI * 0.44;
      strawberry.add(leaf);
    }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.05, 8), leafMat);
    stem.position.y = 0.236;
    stem.rotation.z = 0.22;
    strawberry.add(stem);

    strawberry.rotation.z = -0.36;
    strawberry.position.set(-0.022, 0.06, 0);
    group.add(strawberry);

    // Plump dusty-blue blueberries with velvety matte bloom (sheen: 0.7)
    const blueMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a315a,
      roughness: 0.42,
      clearcoat: 0.18,
      sheen: 0.7,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x9aa4d8),
    });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x161830, roughness: 0.9 });
    [
      { x: 0.118, z: 0.058, s: 1.04 },
      { x: 0.105, z: -0.072, s: 0.9 },
    ].forEach((b) => {
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.058 * b.s, 18, 14), blueMat);
      bl.scale.y = 0.88;
      bl.position.set(b.x, 0.048 * b.s, b.z);
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.017 * b.s, 0.006 * b.s, 6, 8), crownMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(b.x, 0.091 * b.s, b.z);
      group.add(bl, crown);
    });
    group.scale.setScalar(2.2);
    return group;
  }

  if (kind === 'macarons') {
    // Authentic pastel double-domed French macarons (Rose Pink, Pistachio, Salted Caramel)
    const palettes = [
      { shell: 0xeaa6b7, cream: 0xfff8f0 }, // Rose Pink
      { shell: 0xb9cfa0, cream: 0xf7f2e1 }, // Pistachio
      { shell: 0xdcb486, cream: 0x5c341d }, // Salted Caramel
    ];
    const p = palettes[seedIndex % palettes.length];
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: p.shell,
      roughness: 0.36,
      clearcoat: 0.24,
      sheen: 0.32,
    });
    const footMat = new THREE.MeshStandardMaterial({ color: p.shell, roughness: 0.92 });
    const creamMat = new THREE.MeshPhysicalMaterial({
      color: p.cream,
      roughness: 0.28,
      clearcoat: 0.34,
    });

    const mac = new THREE.Group();
    const domePts = [
      new THREE.Vector2(0.001, 0.06),
      new THREE.Vector2(0.05, 0.056),
      new THREE.Vector2(0.09, 0.039),
      new THREE.Vector2(0.116, 0.016),
      new THREE.Vector2(0.12, 0.0),
      new THREE.Vector2(0.001, 0.0),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 28);
    const botDome = new THREE.Mesh(domeGeo, shellMat);
    botDome.rotation.x = Math.PI;
    botDome.position.y = 0.038;
    const topDome = new THREE.Mesh(domeGeo, shellMat);
    topDome.position.y = 0.074;

    // Ruffled textured "pied" (macaron foot) ring on both shells
    const beadGeo = new THREE.SphereGeometry(0.014, 8, 6);
    const piedCount = 26;
    const piedInst = new THREE.InstancedMesh(beadGeo, footMat, piedCount * 2);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < piedCount; i++) {
      const a = (i / piedCount) * Math.PI * 2;
      const r = 0.114 + (i % 2) * 0.005;
      dummy.position.set(Math.cos(a) * r, 0.037, Math.sin(a) * r);
      dummy.scale.set(1.12, 0.88, 1.12);
      dummy.updateMatrix();
      piedInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, 0.075, Math.sin(a) * r);
      dummy.updateMatrix();
      piedInst.setMatrixAt(piedCount + i, dummy.matrix);
    }
    piedInst.instanceMatrix.needsUpdate = true;

    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.038, 24), creamMat);
    fill.position.y = 0.056;

    mac.add(botDome, fill, topDome, piedInst);
    mac.position.y = 0.106;
    mac.rotation.z = 0.46;
    mac.rotation.x = 0.14;
    group.add(mac);
    group.scale.setScalar(1.85);
    return group;
  }

  if (kind === 'roses') {
    // Sculpted 16-petal multi-layered 3D Rose (4 inner + 5 mid + 7 outer = 16 curved petals!)
    // Subtle two-tone vertex gradient: warm blush/champagne center -> creamy ivory tips
    const isBlush = seedIndex % 5 === 4;
    const petalMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.45,
      sheen: 0.5,
      sheenRoughness: 0.58,
      sheenColor: new THREE.Color(isBlush ? 0xfff0f4 : 0xfffaf0),
      side: THREE.DoubleSide,
    });

    const rings: Array<{
      count: number;
      radius: number;
      w: number;
      h: number;
      cup: number;
      tilt: number;
      y: number;
      inner: number;
      outer: number;
    }> = [
      // Tight spiraling center bud (4 petals)
      {
        count: 4,
        radius: 0.02,
        w: 0.072,
        h: 0.106,
        cup: 0.036,
        tilt: 0.18,
        y: 0.036,
        inner: isBlush ? 0xb85f6f : 0xc99f6d,
        outer: isBlush ? 0xefc9d0 : 0xf6ead4,
      },
      // Mid blooming whorl (5 petals)
      {
        count: 5,
        radius: 0.052,
        w: 0.108,
        h: 0.128,
        cup: 0.038,
        tilt: 0.52,
        y: 0.028,
        inner: isBlush ? 0xca7987 : 0xd6b489,
        outer: isBlush ? 0xf7dde1 : 0xfaf2e2,
      },
      // Lush open outer petals (7 petals) => 4 + 5 + 7 = 16 total sculpted petals!
      {
        count: 7,
        radius: 0.088,
        w: 0.142,
        h: 0.146,
        cup: 0.042,
        tilt: 0.88,
        y: 0.018,
        inner: isBlush ? 0xde9da7 : 0xe4cda9,
        outer: isBlush ? 0xfdf0f2 : 0xfffcf4,
      },
    ];

    rings.forEach((ring, ri) => {
      const pGeo = createGradientPetalGeometry(
        ring.w,
        ring.h,
        ring.cup,
        ring.inner,
        ring.outer
      );
      for (let i = 0; i < ring.count; i++) {
        // Golden-angle spiral stagger so petals overlap naturally like real Kannauj roses
        const a = (i / ring.count) * Math.PI * 2 + ri * 0.68 + seedIndex * 0.25;
        const p = new THREE.Mesh(pGeo, petalMat);
        p.position.set(Math.cos(a) * ring.radius, ring.y, Math.sin(a) * ring.radius);
        p.rotation.order = 'YXZ';
        p.rotation.y = -a + Math.PI / 2 + (ri === 0 ? 0.24 : 0);
        p.rotation.x = -ring.tilt;
        group.add(p);
      }
    });

    // Sculpted dark-emerald serrated rose/mint leaves (#2D5A27, roughness 0.35) tucked beneath bouquet
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2d5a27,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const serGeo = createSerratedLeafGeometry(0.118, 0.235);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.32 + (seedIndex % 3) * 0.24;
      const leaf = new THREE.Mesh(serGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.088, 0.022, Math.sin(a) * 0.088);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.x = -Math.PI * 0.44;
      group.add(leaf);
    }

    // Lush 2.5x bakery rose scale
    group.scale.setScalar(2.5);
    return group;
  }

  if (kind === 'butterflies') {
    // Modeled right at origin: +Y dorsal/normal outward, +Z head/forward, ±X wings open V at ±32°
    const tints = ['#F7CFD9', '#FCF0DA', '#E4D4F5'];
    const wingTex = createButterflyWingTexture(tints[seedIndex % tints.length]);
    const wingMat = new THREE.MeshPhysicalMaterial({
      map: wingTex,
      roughness: 0.3,
      clearcoat: 0.34,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
    });

    // Slender gold body lying flat along Z axis at tiny +Y clearance above frosting
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.145, 10), goldLeafMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.022, 0);
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), goldLeafMat);
    head.position.set(0, 0.026, 0.076);
    group.add(head);

    // Delicate forward antennae
    const antGeo = new THREE.CylinderGeometry(0.0018, 0.0022, 0.068, 6);
    [-1, 1].forEach((dir) => {
      const ant = new THREE.Mesh(antGeo, goldLeafMat);
      ant.position.set(dir * 0.018, 0.042, 0.112);
      ant.rotation.set(Math.PI * 0.32, 0, dir * -0.45);
      group.add(ant);
    });

    // Sculpted wing silhouette in local +X / Z plane, lifted upward at ±32° open V-angle
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.08, 0.13, 0.21, 0.15, 0.19, 0.04);
    wingShape.bezierCurveTo(0.16, -0.02, 0.09, -0.02, 0.06, -0.03);
    wingShape.bezierCurveTo(0.13, -0.09, 0.09, -0.15, 0.03, -0.11);
    wingShape.bezierCurveTo(0.01, -0.09, 0, -0.04, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wingShape, 18);
    // Lay flat into XZ plane with upper forewing pointing along +Z
    wingGeo.rotateX(-Math.PI / 2);

    const vAngle = THREE.MathUtils.degToRad(32); // ±32° graceful open V-wings
    [-1, 1].forEach((dir) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.024, 0);
      pivot.rotation.z = dir * vAngle;
      const w = new THREE.Mesh(wingGeo, wingMat);
      w.scale.x = dir;
      pivot.add(w);
      group.add(pivot);
    });
    group.scale.setScalar(1.55);
    return group;
  }

  if (kind === 'oreo') {
    // Embossed dark cocoa cookie half perched into a fluffy vanilla cream layer
    const cookieMat = new THREE.MeshPhysicalMaterial({
      color: 0x221b18,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.25,
    });
    const creamMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8f3ea,
      roughness: 0.42,
      clearcoat: 0.12,
    });
    const r = 0.16;
    const halfFront = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.026, 24, 1, false, 0, Math.PI),
      cookieMat
    );
    halfFront.rotation.z = Math.PI / 2;
    halfFront.position.set(0.028, 0.005, 0);
    const halfBack = halfFront.clone();
    halfBack.position.x = -0.028;
    const cream = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.91, r * 0.91, 0.036, 24, 1, false, 0, Math.PI),
      creamMat
    );
    cream.rotation.z = Math.PI / 2;
    cream.position.set(0, 0.005, 0);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.72, 0.009, 6, 20, Math.PI),
      cookieMat
    );
    rim.rotation.y = Math.PI / 2;
    rim.position.set(0.042, 0.005, 0);
    group.add(halfFront, halfBack, cream, rim);
    group.rotation.y = (seedIndex % 5) * 0.4;
    group.scale.setScalar(1.35);
    return group;
  }

  if (kind === 'kitkat') {
    // Angled crispy wafer-layered milk chocolate snap fingers
    const chocoMat = new THREE.MeshPhysicalMaterial({
      color: 0x5d2d16,
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    const waferMat = new THREE.MeshStandardMaterial({
      color: 0xc99c62,
      roughness: 0.78,
    });
    const barGeo = new THREE.BoxGeometry(0.115, 0.36, 0.068);
    [-0.064, 0.064].forEach((ox) => {
      const bar = new THREE.Mesh(barGeo, chocoMat);
      bar.position.set(ox, 0.15, 0);
      group.add(bar);
      const waferSlice = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.03, 0.048), waferMat);
      waferSlice.position.set(ox, 0.015, 0);
      group.add(waferSlice);
    });
    group.rotation.x = -0.35;
    group.scale.setScalar(1.22);
    return group;
  }

  if (kind === 'orchids') {
    // Graceful 5-petal edible Phalaenopsis orchid with violet-gold throat
    const orchidColors = ['#A24E92', '#E5B2DC', '#FAF5F9'];
    const pMat = new THREE.MeshPhysicalMaterial({
      color: orchidColors[seedIndex % orchidColors.length],
      roughness: 0.38,
      sheen: 0.65,
      sheenColor: new THREE.Color(0xfff5fb),
      side: THREE.DoubleSide,
    });
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0x7a1f56,
      roughness: 0.32,
      clearcoat: 0.3,
    });
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.bezierCurveTo(0.09, 0.06, 0.16, 0.18, 0, 0.24);
    petalShape.bezierCurveTo(-0.16, 0.18, -0.09, 0.06, 0, 0);
    const petalGeo = new THREE.ShapeGeometry(petalShape, 14);
    petalGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, pMat);
      petal.rotation.y = a;
      petal.rotation.x = i % 2 === 0 ? -0.2 : -0.34;
      petal.scale.set(i < 2 ? 1.12 : 0.92, 1, 1);
      petal.position.y = 0.06 + (i % 2) * 0.015;
      group.add(petal);
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), lipMat);
    center.scale.set(1, 0.72, 1.35);
    center.position.y = 0.075;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), goldLeafMat);
    dot.position.set(0, 0.095, 0.015);
    group.add(center, dot);
    group.scale.setScalar(1.42);
    return group;
  }

  if (kind === 'golden-hearts') {
    const hs = new THREE.Shape();
    hs.moveTo(0, -0.14);
    hs.bezierCurveTo(0.18, -0.02, 0.22, 0.18, 0.09, 0.19);
    hs.bezierCurveTo(0.03, 0.19, 0, 0.14, 0, 0.11);
    hs.bezierCurveTo(0, 0.14, -0.03, 0.19, -0.09, 0.19);
    hs.bezierCurveTo(-0.22, 0.18, -0.18, -0.02, 0, -0.14);
    const hGeo = new THREE.ExtrudeGeometry(hs, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.022,
      bevelSegments: 5,
    });
    hGeo.center();
    const mesh = new THREE.Mesh(hGeo, goldLeafMat);
    mesh.position.y = 0.15;
    group.add(mesh);
    group.scale.setScalar(1.25);
    return group;
  }

  if (kind === 'popcorn') {
    // Cluster of glossy golden-glazed salted caramel popcorn puffs
    const popMat = new THREE.MeshPhysicalMaterial({
      color: 0xd49b46,
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });
    const kernelMat = new THREE.MeshStandardMaterial({
      color: 0x6b3a16,
      roughness: 0.6,
    });
    const puffGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const puffs: Array<[number, number, number, number]> = [
      [0, 0.08, 0, 1.0],
      [0.055, 0.11, 0.03, 0.85],
      [-0.055, 0.1, 0.02, 0.88],
      [0.01, 0.14, -0.045, 0.8],
      [0.03, 0.06, -0.05, 0.72],
    ];
    puffs.forEach(([px, py, pz, s]) => {
      const m = new THREE.Mesh(puffGeo, popMat);
      m.position.set(px, py, pz);
      m.scale.set(s * 1.12, s * 0.94, s);
      group.add(m);
    });
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), kernelMat);
    k.position.set(0, 0.055, 0.035);
    group.add(k);
    group.scale.setScalar(1.45);
    return group;
  }

  if (kind === 'sparkle-stars') {
    const starShape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.17;
    const innerR = 0.072;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 3,
    });
    starGeo.center();
    const main = new THREE.Mesh(starGeo, goldLeafMat);
    main.position.y = 0.16;
    const side = new THREE.Mesh(starGeo, goldLeafMat);
    side.scale.setScalar(0.56);
    side.position.set(0.11, 0.09, 0.04);
    side.rotation.z = -0.35;
    group.add(main, side);
    group.scale.setScalar(1.22);
    return group;
  }

  // Hand-rolled hollow dark couverture chocolate bark curls (2 graceful intertwined scrolls)
  const chocoMat = new THREE.MeshPhysicalMaterial({
    color: 0x36190d,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    side: THREE.DoubleSide,
  });
  const makeCurl = (length: number, turns: number, outerR: number) => {
    const segsU = 36;
    const segsV = 6;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let u = 0; u <= segsU; u++) {
      const t = u / segsU;
      const theta = t * Math.PI * 2 * turns;
      const r = outerR * (0.42 + t * 0.58);
      const halfW = length * 0.5 * (0.78 + Math.sin(t * Math.PI) * 0.25);
      for (let v = 0; v <= segsV; v++) {
        const vt = v / segsV - 0.5;
        const x = Math.cos(theta) * r;
        const y = r + Math.sin(theta) * r + vt * 0.004;
        const z = vt * halfW * 2 + t * 0.045;
        positions.push(x, y, z);
      }
    }
    const row = segsV + 1;
    for (let u = 0; u < segsU; u++) {
      for (let v = 0; v < segsV; v++) {
        const a = u * row + v;
        const b = (u + 1) * row + v;
        const c = (u + 1) * row + v + 1;
        const d = u * row + v + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };
  const curlA = new THREE.Mesh(makeCurl(0.18, 1.85, 0.068), chocoMat);
  curlA.rotation.set(0.12, seedIndex * 0.6, 0.22);
  curlA.position.set(-0.03, 0.015, 0);
  const curlB = new THREE.Mesh(makeCurl(0.13, 1.55, 0.052), chocoMat);
  curlB.rotation.set(-0.18, seedIndex * 0.6 + 1.35, -0.15);
  curlB.position.set(0.06, 0.01, 0.04);
  group.add(curlA, curlB);
  group.scale.setScalar(2.0);
  return group;
}

export function disposeObjectSubtree(obj: THREE.Object3D): void {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        if (std.bumpMap) std.bumpMap.dispose();
        if (std.roughnessMap) std.roughnessMap.dispose();
        m.dispose();
      });
    }
  });
}
