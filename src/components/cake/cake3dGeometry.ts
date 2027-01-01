import * as THREE from 'three';
import type {
  CakeBottomBorderStyle,
  CakeDripStyle,
  CakeSideTexture,
  CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';
import type {
  CakeInscriptionStyle3D,
  CakeShape3D,
  ToppingKind,
} from './cake3dTypes';

/**
 * Sample a 2D point and outward unit normal along the cake silhouette perimeter.
 * Angle `theta` runs [0, 2π), where 0 faces +X and π/2 faces +Z (front camera).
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
    const local = ((theta % sector) + sector) % sector - sector / 2;
    const apothem = radius * 0.92;
    const dist = apothem / Math.max(Math.cos(local), 0.25);
    const x = c * dist;
    const z = s * dist;
    const faceAngle = Math.floor((theta + sector / 2) / sector) * sector;
    return { x, z, nx: Math.cos(faceAngle), nz: Math.sin(faceAngle) };
  }

  if (shape === 'Heart') {
    // Classic parametric heart oriented so the tip faces +Z (front of pedestal)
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
    // Approximate outward normal via small derivative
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

  // Round
  return { x: c * radius, z: s * radius, nx: c, nz: s };
}

/**
 * Builds a closed THREE.Shape in the XY plane (later rotated into XZ so +Y is up).
 * When `wedgeAngleStart`/`wedgeAngleEnd` are passed, generates a pie slice or cutaway body.
 */
export function buildCakeFootprintShape(
  shape: CakeShape3D,
  radius: number,
  angleStart = 0,
  angleSweep = Math.PI * 2,
  segments = 64
): THREE.Shape {
  const s = new THREE.Shape();
  const isFull = Math.abs(angleSweep - Math.PI * 2) < 0.001;

  if (!isFull) {
    s.moveTo(0, 0);
  }

  for (let i = 0; i <= segments; i++) {
    const theta = angleStart + (angleSweep * i) / segments;
    const p = sampleCakePerimeter(shape, radius, theta);
    // Notice rotationX(-Math.PI/2) maps shape (x, y) -> world (x, 0, -y)
    // So y = -p.z gives world (p.x, 0, p.z)
    if (i === 0 && isFull) {
      s.moveTo(p.x, -p.z);
    } else {
      s.lineTo(p.x, -p.z);
    }
  }

  if (!isFull) {
    s.lineTo(0, 0);
  }
  s.closePath();
  return s;
}

/**
 * Build a beveled 3D cake tier body with bottom flush at y = 0 and top at y = height.
 */
export function createTierBodyGeometry(
  shape: CakeShape3D,
  radius: number,
  height: number,
  angleStart = 0,
  angleSweep = Math.PI * 2
): THREE.BufferGeometry {
  const isFull = Math.abs(angleSweep - Math.PI * 2) < 0.001;
  const bevel = isFull ? Math.min(0.045, height * 0.055) : 0;
  const innerHeight = Math.max(0.1, height - bevel * 2);
  const footShape = buildCakeFootprintShape(
    shape,
    Math.max(0.15, radius - bevel),
    angleStart,
    angleSweep,
    isFull ? 72 : 48
  );

  const geo = new THREE.ExtrudeGeometry(footShape, {
    depth: innerHeight,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 24,
  });

  // Rotate from XY extrusion (+Z) to XZ base (+Y up)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a crisp procedural cross-section CanvasTexture showing layered cake sponge,
 * velvety truffle/cream filling bands, and outer frosting crust for the Slice View cutaway.
 */
export function createCakeCrossSectionTexture(
  spongeHex: string,
  fillingHex: string,
  frostingHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Outer frosting margin fill
  ctx.fillStyle = frostingHex;
  ctx.fillRect(0, 0, w, h);

  const padSide = 34;
  const padTop = 34;
  const padBot = 24;
  const innerW = w - padSide * 2;
  const innerH = h - padTop - padBot;

  // 3 sponge layers + 2 generous cream filling bands
  const bands: Array<{ frac: number; color: string; type: 'sponge' | 'filling' }> = [
    { frac: 0.25, color: spongeHex, type: 'sponge' },
    { frac: 0.125, color: fillingHex, type: 'filling' },
    { frac: 0.25, color: spongeHex, type: 'sponge' },
    { frac: 0.125, color: fillingHex, type: 'filling' },
    { frac: 0.25, color: spongeHex, type: 'sponge' },
  ];

  // Deterministic pseudo-random crumb noise
  let seed = 42;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let curY = padTop;
  bands.forEach((band) => {
    const bh = band.frac * innerH;
    ctx.fillStyle = band.color;
    ctx.fillRect(padSide, curY, innerW, bh);

    if (band.type === 'sponge') {
      // Soft baked crumb shading + pores
      const grad = ctx.createLinearGradient(0, curY, 0, curY + bh);
      grad.addColorStop(0, 'rgba(0,0,0,0.08)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      grad.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(padSide, curY, innerW, bh);

      for (let i = 0; i < 420; i++) {
        const px = padSide + rnd() * innerW;
        const py = curY + rnd() * bh;
        const r = 1 + rnd() * 2.8;
        ctx.fillStyle =
          rnd() > 0.35 ? 'rgba(30,14,6,0.16)' : 'rgba(255,245,220,0.12)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Glossy cream / ganache filling highlight ribbon
      const grad = ctx.createLinearGradient(0, curY, 0, curY + bh);
      grad.addColorStop(0, 'rgba(255,255,255,0.18)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
      grad.addColorStop(1, 'rgba(0,0,0,0.14)');
      ctx.fillStyle = grad;
      ctx.fillRect(padSide, curY, innerW, bh);

      // Subtle wavy piped sheen
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= innerW; x += 8) {
        const wy = curY + bh * 0.45 + Math.sin(x * 0.045) * 3;
        if (x === 0) ctx.moveTo(padSide + x, wy);
        else ctx.lineTo(padSide + x, wy);
      }
      ctx.stroke();
    }

    curY += bh;
  });

  // Inner edge glaze border where frosting meets sponge
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(padSide, padTop, innerW, innerH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle procedural bumpMap CanvasTexture for buttercream surface textures.
 */
export function createFrostingBumpTexture(
  sideTexture: CakeSideTexture,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (sideTexture === 'Horizontal Combs') {
    for (let y = 0; y < size; y += 16) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 16);
      grad.addColorStop(0, '#5a5a5a');
      grad.addColorStop(0.5, '#d4d4d4');
      grad.addColorStop(1, '#5a5a5a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, size, 16);
    }
  } else if (sideTexture === 'Quilted Diamond') {
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 4;
    const step = 32;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
  } else if (sideTexture === 'Rustic Palette') {
    for (let y = 0; y < size; y += 14) {
      for (let x = 0; x < size; x += 28) {
        const shade = 110 + ((x * 7 + y * 13) % 70);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.ellipse(x + 14, y + 7, 16, 7, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Smooth Velvet micro-sheen
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 900; i++) {
      const g = 118 + Math.floor(rnd() * 24);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(rnd() * size, rnd() * size, 3, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle luxury veined cream marble texture for the pedestal stand.
 */
export function createMarblePedestalTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 270);
  grad.addColorStop(0, '#FFFDF9');
  grad.addColorStop(0.7, '#F5EFE7');
  grad.addColorStop(1, '#E8DDD0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft marble veins
  ctx.strokeStyle = 'rgba(155, 134, 114, 0.18)';
  for (let v = 0; v < 9; v++) {
    ctx.lineWidth = 1.2 + (v % 3) * 1.1;
    ctx.beginPath();
    let x = (v * 67) % size;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 0; s < 24; s++) {
      x += Math.sin(s * 0.7 + v * 1.9) * 18 + 6;
      y += size / 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow alpha texture.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(44, 21, 13, 0.42)');
  grad.addColorStop(0.45, 'rgba(44, 21, 13, 0.20)');
  grad.addColorStop(1, 'rgba(44, 21, 13, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp high-DPI live 3D Royal Name Plaque CanvasTexture.
 */
export function createPlaqueCanvasTexture(
  text: string,
  style: CakeInscriptionStyle3D,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 640;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark royal chocolate base with subtle gloss
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3C1B10');
  bg.addColorStop(0.5, '#2C150D');
  bg.addColorStop(1, '#210F09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Double gold inlay border
  const borderCol = accentHex && accentHex.toUpperCase() !== '#411902' ? '#E3B958' : '#E3B958';
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(245, 216, 168, 0.6)';
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Corner gold diamonds
  const drawDiamond = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = '#F5D8A8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  };
  drawDiamond(44, 44, 6);
  drawDiamond(w - 44, 44, 6);
  drawDiamond(44, h - 44, 6);
  drawDiamond(w - 44, h - 44, 6);

  // Render live message text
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

  let fontSize = cleanText.length > 22 ? 42 : cleanText.length > 14 ? 52 : 62;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;

  // Auto-shrink to ensure clean margin inside plaque
  while (ctx.measureText(cleanText).width > w - 110 && fontSize > 26) {
    fontSize -= 2;
    ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;
  }

  // Gold shadow + warm champagne ink
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(cleanText, w / 2, h / 2 + 4);
  ctx.fillStyle = '#FBE6B4';
  ctx.fillText(cleanText, w / 2, h / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates vertical cross-section cap planes along both cutaway angles of a tier so the
 * interior sponge & truffle layers show clearly when Slice View is active.
 */
export function buildSliceCutFaceGroup(
  shape: CakeShape3D,
  radius: number,
  height: number,
  angle: number,
  material: THREE.Material
): THREE.Mesh {
  const p = sampleCakePerimeter(shape, radius, angle);
  const edgeLen = Math.hypot(p.x, p.z);
  const geo = new THREE.PlaneGeometry(edgeLen, height);
  const mesh = new THREE.Mesh(geo, material);
  // Position centered along the ray from (0, height/2, 0) to (p.x, height/2, p.z)
  mesh.position.set(p.x * 0.5, height * 0.5, p.z * 0.5);
  mesh.rotation.y = -Math.atan2(p.z, p.x);
  return mesh;
}

/**
 * Build animated/sculpted 3D drip geometry around a tier rim (respecting cutaway gap).
 */
export function buildTierDripGroup(
  shape: CakeShape3D,
  radius: number,
  height: number,
  dripStyle: CakeDripStyle,
  dripMaterial: THREE.Material,
  skipStart?: number,
  skipEnd?: number
): THREE.Group {
  const group = new THREE.Group();
  const count = dripStyle === 'Thick Ganache' ? 30 : 26;
  const ringPts: THREE.Vector3[] = [];
  const capSegments = 56;
  const isMetallic = dripStyle === 'Metallic Ribbon';

  // Top collar segments
  const collarY = height - 0.012;
  for (let i = 0; i <= capSegments; i++) {
    const theta = (i / capSegments) * Math.PI * 2;
    if (skipStart !== undefined && skipEnd !== undefined) {
      const norm = ((theta - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const span = ((skipEnd - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (norm > 0.02 && norm < span - 0.02) {
        if (ringPts.length > 2) {
          const curve = new THREE.CatmullRomCurve3(ringPts);
          const tubeR = isMetallic ? 0.036 : dripStyle === 'Thick Ganache' ? 0.056 : 0.044;
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, Math.max(8, ringPts.length), tubeR, 8, false),
            dripMaterial
          );
          group.add(tube);
        }
        ringPts.length = 0;
        continue;
      }
    }
    const p = sampleCakePerimeter(shape, radius * 1.005, theta);
    ringPts.push(new THREE.Vector3(p.x, collarY, p.z));
  }

  if (ringPts.length > 2) {
    const isClosed = skipStart === undefined;
    const curve = new THREE.CatmullRomCurve3(ringPts, isClosed);
    const tubeR = isMetallic ? 0.036 : dripStyle === 'Thick Ganache' ? 0.056 : 0.044;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, tubeR, 8, isClosed),
      dripMaterial
    );
    group.add(tube);
  }

  // Organic teardrop drips hanging down the vertical wall
  const dropGeo = new THREE.CapsuleGeometry(
    dripStyle === 'Thick Ganache' ? 0.052 : isMetallic ? 0.034 : 0.042,
    0.26,
    6,
    10
  );
  const tipGeo = new THREE.SphereGeometry(
    dripStyle === 'Thick Ganache' ? 0.062 : isMetallic ? 0.04 : 0.05,
    10,
    8
  );

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2 + 0.06;
    if (skipStart !== undefined && skipEnd !== undefined) {
      const norm = ((theta - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const span = ((skipEnd - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (norm > 0.02 && norm < span - 0.02) continue;
    }

    const wave = Math.sin(i * 2.3 + 0.8) * 0.5 + 0.5;
    const dripLen = Math.min(height * 0.62, 0.16 + wave * 0.34);
    const p = sampleCakePerimeter(shape, radius * 1.008, theta);

    const drop = new THREE.Mesh(dropGeo, dripMaterial);
    drop.scale.set(1, dripLen / 0.32, 0.65);
    drop.position.set(p.x + p.nx * 0.015, height - dripLen * 0.52, p.z + p.nz * 0.015);
    drop.rotation.y = -Math.atan2(p.nz, p.nx) + Math.PI / 2;
    group.add(drop);

    const tip = new THREE.Mesh(tipGeo, dripMaterial);
    tip.scale.set(1.02, 1.15, 0.68);
    tip.position.set(p.x + p.nx * 0.02, height - dripLen * 0.96, p.z + p.nz * 0.02);
    tip.rotation.y = -Math.atan2(p.nz, p.nx) + Math.PI / 2;
    group.add(tip);
  }

  return group;
}

/**
 * Build piping borders (top or bottom rim) using InstancedMesh for high framerate.
 */
export function buildPipingBorder(
  shape: CakeShape3D,
  radius: number,
  yPos: number,
  style: CakeTopBorderStyle | CakeBottomBorderStyle,
  material: THREE.Material,
  skipStart?: number,
  skipEnd?: number
): THREE.Object3D | null {
  if (style === 'None') return null;

  const isTop = yPos > 0.25;
  const count =
    style === 'Pearls' || style === 'Pearl Beading'
      ? Math.max(24, Math.round(radius * 26))
      : style === 'Ribbon Band'
        ? 1
        : Math.max(16, Math.round(radius * 18));

  if (style === 'Ribbon Band') {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 56; i++) {
      const theta = (i / 56) * Math.PI * 2;
      if (skipStart !== undefined && skipEnd !== undefined) {
        const norm = ((theta - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const span = ((skipEnd - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        if (norm > 0.02 && norm < span - 0.02) continue;
      }
      const p = sampleCakePerimeter(shape, radius * 1.015, theta);
      pts.push(new THREE.Vector3(p.x, yPos + 0.055, p.z));
    }
    if (pts.length < 3) return null;
    const curve = new THREE.CatmullRomCurve3(pts, skipStart === undefined);
    const geo = new THREE.TubeGeometry(curve, 64, 0.048, 8, skipStart === undefined);
    return new THREE.Mesh(geo, material);
  }

  let geo: THREE.BufferGeometry;
  let itemScale = 1;
  if (style === 'Pearls' || style === 'Pearl Beading') {
    geo = new THREE.SphereGeometry(0.052, 12, 10);
  } else if (style === 'Shell Border' || style === 'Ruffle Trim') {
    geo = new THREE.SphereGeometry(0.068, 12, 10);
    itemScale = 1.15;
  } else {
    // Swirl Rosettes / Macaron Crown / Gold Leaf Flakes / Fresh Berries rim fallback
    geo = new THREE.TorusKnotGeometry(0.052, 0.024, 24, 6, 2, 3);
    itemScale = 0.9;
  }

  const validPoints: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    if (skipStart !== undefined && skipEnd !== undefined) {
      const norm = ((theta - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const span = ((skipEnd - skipStart) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (norm > 0.02 && norm < span - 0.02) continue;
    }
    validPoints.push(sampleCakePerimeter(shape, isTop ? radius * 0.94 : radius * 1.02, theta));
  }
  if (validPoints.length === 0) return null;

  const inst = new THREE.InstancedMesh(geo, material, validPoints.length);
  const dummy = new THREE.Object3D();
  validPoints.forEach((p, idx) => {
    dummy.position.set(
      p.x + (isTop ? 0 : p.nx * 0.015),
      yPos + (isTop ? 0.035 : 0.042),
      p.z + (isTop ? 0 : p.nz * 0.015)
    );
    dummy.rotation.set(
      isTop ? Math.PI / 2 : 0.2,
      -Math.atan2(p.nz, p.nx),
      style === 'Shell Border' ? Math.PI / 4 : 0
    );
    if (style === 'Ruffle Trim') {
      dummy.scale.set(0.65, 1.35, 1.0);
    } else if (style === 'Shell Border') {
      dummy.scale.set(itemScale, 0.85, 1.15);
    } else {
      dummy.scale.setScalar(itemScale);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

/**
 * Multi-part composite procedural 3D topping builders (3–8 sub-parts each, grounded at y = 0).
 */
export function buildToppingMesh(kind: ToppingKind, seedIndex = 0): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9ad3c,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.5,
  });

  if (kind === 'gold-leaf') {
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.PlaneGeometry(0.16, 0.11, 3, 3);
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const z = Math.sin(pos.getX(v) * 18 + i) * 0.02 + Math.cos(pos.getY(v) * 20) * 0.015;
        pos.setZ(v, z);
      }
      geo.computeVertexNormals();
      const mat = goldMat.clone();
      mat.side = THREE.DoubleSide;
      const foil = new THREE.Mesh(geo, mat);
      foil.position.set((i - 1) * 0.07, 0.04 + i * 0.025, (i % 2 === 0 ? 1 : -1) * 0.03);
      foil.rotation.set(-0.55 + i * 0.25, i * 1.1, 0.25 * (i - 1));
      group.add(foil);
    }
    return group;
  }

  if (kind === 'berries') {
    // Glossy strawberry body + leafy calyx + 2 plump blueberries
    const strawGeo = new THREE.ConeGeometry(0.088, 0.18, 12);
    strawGeo.rotateX(Math.PI);
    const strawMat = new THREE.MeshPhysicalMaterial({
      color: 0xb91c34,
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });
    const berry = new THREE.Mesh(strawGeo, strawMat);
    berry.position.set(0, 0.085, 0);
    berry.rotation.z = 0.28;
    group.add(berry);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x265c36, roughness: 0.68 });
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 4), leafMat);
      const a = (i / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.035 - 0.02, 0.16, Math.sin(a) * 0.035);
      leaf.rotation.set(Math.sin(a) * 0.9, a, Math.cos(a) * 0.9);
      group.add(leaf);
    }

    const blueMat = new THREE.MeshPhysicalMaterial({
      color: 0x2e3159,
      roughness: 0.35,
      clearcoat: 0.4,
    });
    for (let b = 0; b < 2; b++) {
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), blueMat);
      bl.position.set(0.095 + b * 0.02, 0.046, b === 0 ? 0.055 : -0.055);
      group.add(bl);
    }
    return group;
  }

  if (kind === 'macarons') {
    const colors = [0xe8a5b8, 0xc9d8b5, 0xf3d49b, 0xcab6dc];
    const shellHex = colors[seedIndex % colors.length];
    const shellMat = new THREE.MeshStandardMaterial({
      color: shellHex,
      roughness: 0.56,
      metalness: 0.0,
    });
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfff4e6,
      roughness: 0.42,
    });
    const mac = new THREE.Group();
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.042, 20), shellMat);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.034, 20), creamMat);
    fill.position.y = 0.034;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), shellMat);
    top.scale.y = 0.55;
    top.position.y = 0.048;
    mac.add(bot, fill, top);
    mac.position.y = 0.095;
    mac.rotation.z = 0.42;
    mac.rotation.x = 0.12;
    group.add(mac);
    return group;
  }

  if (kind === 'roses') {
    // Layered Kannauj rose rosette + 3 emerald leaves
    const petalColors = [0xa5374f, 0xc44b66, 0x8d2740];
    const coreMat = new THREE.MeshStandardMaterial({ color: petalColors[0], roughness: 0.62 });
    const midMat = new THREE.MeshStandardMaterial({ color: petalColors[1], roughness: 0.6 });
    const outerMat = new THREE.MeshStandardMaterial({ color: petalColors[2], roughness: 0.64 });

    const center = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), coreMat);
    center.position.y = 0.08;
    group.add(center);

    for (let ring = 0; ring < 2; ring++) {
      const petals = ring === 0 ? 5 : 7;
      const r = ring === 0 ? 0.055 : 0.095;
      const pMat = ring === 0 ? midMat : outerMat;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + ring * 0.4;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.052 + ring * 0.014, 10, 8), pMat);
        p.scale.set(0.38, 1.05, 1.0);
        p.position.set(Math.cos(a) * r, 0.068 + (1 - ring) * 0.018, Math.sin(a) * r);
        p.rotation.y = -a;
        p.rotation.z = ring === 0 ? -0.35 : -0.65;
        group.add(p);
      }
    }

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2c633b, roughness: 0.72 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), leafMat);
      leaf.scale.set(1.25, 0.22, 0.58);
      leaf.position.set(Math.cos(a) * 0.145, 0.025, Math.sin(a) * 0.145);
      leaf.rotation.y = -a;
      group.add(leaf);
    }
    return group;
  }

  if (kind === 'choco-shards') {
    const chocoMat = new THREE.MeshPhysicalMaterial({
      color: 0x38190e,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });
    const shardShape = new THREE.Shape();
    shardShape.moveTo(-0.08, 0);
    shardShape.lineTo(0.09, 0);
    shardShape.lineTo(0.055, 0.34);
    shardShape.lineTo(-0.025, 0.40);
    shardShape.lineTo(-0.10, 0.24);
    shardShape.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(shardShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    const mainShard = new THREE.Mesh(shardGeo, chocoMat);
    mainShard.rotation.set(-0.18, 0.35, -0.14);
    group.add(mainShard);

    // Gold leaf edge accent
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.028), goldMat);
    goldEdge.position.set(0.015, 0.36, 0.01);
    goldEdge.rotation.z = -0.35;
    group.add(goldEdge);

    // Smaller pairing shard
    const small = new THREE.Mesh(shardGeo, chocoMat);
    small.scale.set(0.62, 0.68, 0.9);
    small.position.set(0.08, 0, -0.04);
    small.rotation.set(0.16, -0.5, 0.22);
    group.add(small);
    return group;
  }

  if (kind === 'butterflies') {
    const bodyMat = goldMat;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 8), bodyMat);
    body.rotation.x = Math.PI / 2 - 0.3;
    body.position.set(0, 0.14, 0);
    group.add(body);

    // Subtle wafer-paper translucent pink/ivory wings
    const wingColors = [0xf6d4dc, 0xfaf0df, 0xe2d4f4];
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: wingColors[seedIndex % wingColors.length],
      roughness: 0.45,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.11, 0.12, 0.16, 0.06);
    wingShape.quadraticCurveTo(0.15, -0.02, 0.05, -0.03);
    wingShape.quadraticCurveTo(0.11, -0.09, 0.06, -0.11);
    wingShape.quadraticCurveTo(0.01, -0.09, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wingShape);

    [-1, 1].forEach((dir) => {
      const w = new THREE.Mesh(wingGeo, wingMat);
      w.position.set(0, 0.15, 0);
      w.rotation.y = dir * 0.55;
      w.rotation.x = -0.35;
      w.scale.x = dir;
      group.add(w);
    });
    return group;
  }

  // Sprinkles cluster (festive sugar rods + gold dragees)
  const palette = [0xd4af37, 0xc94d6b, 0xfff8eb, 0x5c9f75, 0xe39e3d];
  const rodGeo = new THREE.CapsuleGeometry(0.012, 0.05, 4, 6);
  const pearlGeo = new THREE.SphereGeometry(0.022, 8, 8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seedIndex * 0.7;
    const r = 0.04 + (i % 3) * 0.042;
    const mat = new THREE.MeshStandardMaterial({
      color: palette[(i + seedIndex) % palette.length],
      roughness: i % 3 === 0 ? 0.2 : 0.45,
      metalness: i % 3 === 0 ? 0.85 : 0.05,
    });
    const m = new THREE.Mesh(i % 3 === 0 ? pearlGeo : rodGeo, mat);
    m.position.set(Math.cos(a) * r, 0.018, Math.sin(a) * r);
    m.rotation.set(Math.PI / 2, a + 0.5, 0.2 * (i % 2));
    group.add(m);
  }
  return group;
}

/**
 * Recursively disposes geometries, materials, and textures attached to an Object3D subtree.
 */
export function disposeObjectSubtree(obj: THREE.Object3D): void {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        if (std.bumpMap) std.bumpMap.dispose();
        m.dispose();
      });
    }
  });
}
