import * as THREE from 'three';
import type { ToppingKind } from './cake3dTypes';

import roseImgUrl from '../../assets/images/garnish_rose_cluster_1798814546619.jpg';
import berriesImgUrl from '../../assets/images/garnish_fresh_berries_1798814548185.jpg';
import macaronsImgUrl from '../../assets/images/garnish_french_macarons_1798814549060.jpg';
import ferreroImgUrl from '../../assets/images/garnish_ferrero_truffle_1798814548619.jpg';
import goldLeafImgUrl from '../../assets/images/garnish_gold_leaf_1798814548867.jpg';
import lollipopImgUrl from '../../assets/images/garnish_swirl_lollipop_1798814548932.jpg';

export const GARNISH_SPRITE_URLS: Partial<Record<ToppingKind, string>> = {
  roses: roseImgUrl,
  berries: berriesImgUrl,
  macarons: macaronsImgUrl,
  ferrero: ferreroImgUrl,
  'gold-leaf': goldLeafImgUrl,
  lollipops: lollipopImgUrl,
};

export const SPRITE_BACKED_TOPPINGS = new Set<ToppingKind>([
  'roses',
  'berries',
  'macarons',
  'ferrero',
  'gold-leaf',
  'lollipops',
]);

interface CachedCutout {
  canvas: HTMLCanvasElement;
  aspect: number;
  /** Normalized height fraction of the bottom visible pixel (0 = very bottom of sprite) */
  bottomInset: number;
}

const cutoutCache = new Map<ToppingKind, CachedCutout>();
let preloadPromise: Promise<void> | null = null;
let contactShadowCanvasCache: HTMLCanvasElement | null = null;

/**
 * Border-seeded flood-fill white background removal with feathered edges.
 * Preserves creamy ivory rose petals, lollipop cream stripes, and pastel macarons
 * while turning pure-white studio margins and faint outer shadows cleanly transparent.
 */
function buildAlphaCutoutCanvas(img: HTMLImageElement, kind: ToppingKind): CachedCutout {
  const MAX_DIM = 512;
  const scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
  const w = Math.max(32, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(32, Math.round((img.naturalHeight || 512) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas, aspect: 1, bottomInset: 0.08 };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const isGoldOrLollipop = kind === 'gold-leaf' || kind === 'lollipops';
  const isNeutralBg = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    const lum = (r * 0.299 + g * 0.587 + b * 0.114);
    // Strict threshold on ivory-edged subjects (roses, macarons, lollipop) so cream stays 100% opaque
    if (lum >= 246 && sat <= 0.05) return true;
    if (lum >= 232 && sat <= 0.032) return true;
    // Remove very faint pure-gray studio floor shadow strictly connected to outer background
    if (!isGoldOrLollipop && lum >= 205 && sat <= 0.025) return true;
    return false;
  };

  // Border-seeded BFS flood fill so interior white highlights remain completely untouched
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const pos = y * w + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    if (isNeutralBg(pos * 4)) {
      bgMask[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  // Zero out background alpha and find tight bounding box of the visible garnish
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pos = y * w + x;
      const idx = pos * 4;
      if (bgMask[pos]) {
        data[idx + 3] = 0;
      } else {
        // Soft anti-aliased fringe feathering strictly adjacent to transparent background
        let bgNeighbors = 0;
        if (x > 0 && bgMask[pos - 1]) bgNeighbors++;
        if (x < w - 1 && bgMask[pos + 1]) bgNeighbors++;
        if (y > 0 && bgMask[pos - w]) bgNeighbors++;
        if (y < h - 1 && bgMask[pos + w]) bgNeighbors++;
        if (bgNeighbors > 0) {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = r * 0.299 + g * 0.587 + b * 0.114;
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
          if (lum > 218 && sat < 0.08) {
            data[idx + 3] = Math.round(data[idx + 3] * Math.max(0.22, 1 - bgNeighbors * 0.22));
            // Subtle warm edge pull to prevent bright white halo on dark chocolate frosting
            data[idx] = Math.round(r * 0.9);
            data[idx + 1] = Math.round(g * 0.88);
            data[idx + 2] = Math.round(b * 0.85);
          }
        }
        if (data[idx + 3] > 25) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    return { canvas, aspect: 1, bottomInset: 0.06 };
  }

  // Crop tightly with a 4% breathing pad so sprites sit cleanly grounded on cake surfaces
  const padX = Math.max(4, Math.round((maxX - minX) * 0.04));
  const padY = Math.max(4, Math.round((maxY - minY) * 0.04));
  const sx = Math.max(0, minX - padX);
  const sy = Math.max(0, minY - padY);
  const sw = Math.min(w - sx, maxX - minX + 1 + padX * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + padY * 2);

  const cropped = document.createElement('canvas');
  cropped.width = sw;
  cropped.height = sh;
  const cCtx = cropped.getContext('2d');
  if (cCtx) {
    cCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  }

  return {
    canvas: cCtx ? cropped : canvas,
    aspect: sw / Math.max(1, sh),
    bottomInset: padY / Math.max(1, sh),
  };
}

function loadSingleCutout(kind: ToppingKind, url: string): Promise<void> {
  if (cutoutCache.has(kind)) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        cutoutCache.set(kind, buildAlphaCutoutCanvas(img, kind));
      } catch {
        // Leave uncached — stage gracefully keeps sculpted 3D fallback mesh
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export function preloadGarnishCutouts(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (!preloadPromise) {
    const entries = Object.entries(GARNISH_SPRITE_URLS) as Array<[ToppingKind, string]>;
    preloadPromise = Promise.all(entries.map(([k, u]) => loadSingleCutout(k, u))).then(() => undefined);
  }
  return preloadPromise;
}

export function areGarnishCutoutsReady(): boolean {
  return cutoutCache.size > 0;
}

function getContactShadowCanvas(): HTMLCanvasElement {
  if (contactShadowCanvasCache) return contactShadowCanvasCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, 'rgba(34, 18, 10, 0.52)');
    grad.addColorStop(0.45, 'rgba(34, 18, 10, 0.24)');
    grad.addColorStop(0.8, 'rgba(34, 18, 10, 0.06)');
    grad.addColorStop(1, 'rgba(34, 18, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  contactShadowCanvasCache = c;
  return c;
}

/**
 * Target physical dimensions (height in Three.js cake units) per studio sprite topping.
 * Tuned for lush, appetizing, editorial cake proportions without crowding neighboring tiers.
 */
const SPRITE_TARGET_HEIGHT: Partial<Record<ToppingKind, number>> = {
  roses: 0.72,
  berries: 0.52,
  macarons: 0.54,
  ferrero: 0.44,
  'gold-leaf': 0.56,
  lollipops: 0.88,
};

/**
 * Builds a crisp, camera-facing high-resolution studio cutout garnish with a grounded
 * soft radial drop shadow underneath (or flush foil plane for 24K gold leaf).
 * Returns null if the cutout texture is not loaded yet so the stage can fall back cleanly.
 */
export function buildStudioSpriteTopping(
  kind: ToppingKind,
  seedIndex = 0,
  isSideWall = false
): THREE.Group | null {
  const cutout = cutoutCache.get(kind);
  if (!cutout) return null;

  const group = new THREE.Group();
  group.name = `studio-sprite-${kind}`;

  const tex = new THREE.CanvasTexture(cutout.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  const targetH = SPRITE_TARGET_HEIGHT[kind] ?? 0.52;
  const targetW = targetH * cutout.aspect;

  // Gold leaf behaves best as a flush crinkled metallic foil sheet resting smoothly along the surface
  if (kind === 'gold-leaf') {
    const foilGeo = new THREE.PlaneGeometry(targetW, targetH, 4, 4);
    const posAttr = foilGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const crinkle = Math.sin(px * 9 + seedIndex) * Math.cos(py * 11 + seedIndex * 0.7) * 0.018;
      posAttr.setZ(i, crinkle);
    }
    foilGeo.computeVertexNormals();

    const foilMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.24,
      metalness: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const foilMesh = new THREE.Mesh(foilGeo, foilMat);
    if (isSideWall) {
      foilMesh.position.set(0, targetH * 0.42, 0.018);
      foilMesh.rotation.z = (seedIndex % 5 - 2) * 0.22;
    } else {
      foilMesh.rotation.x = -Math.PI / 2;
      foilMesh.rotation.z = seedIndex * 1.1;
      foilMesh.position.set(0, 0.022, 0);
    }
    group.add(foilMesh);
    return group;
  }

  // Soft grounded contact drop shadow directly beneath the garnish
  const shadowTex = new THREE.CanvasTexture(getContactShadowCanvas());
  shadowTex.needsUpdate = true;
  const shadowW = targetW * 1.08;
  const shadowD = kind === 'lollipops' ? 0.34 : targetW * 0.72;
  const shadowGeo = new THREE.PlaneGeometry(shadowW, shadowD);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: kind === 'lollipops' ? 0.5 : 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  if (isSideWall) {
    shadowMesh.position.set(0, 0.014, 0.008);
    shadowMesh.rotation.x = -Math.PI / 2;
  } else {
    shadowMesh.position.set(0, 0.014, 0.02);
    shadowMesh.rotation.x = -Math.PI / 2;
  }
  group.add(shadowMesh);

  // Subtle ambient warm studio tint so whites match the warm champagne softbox backdrop
  const spriteMat = new THREE.SpriteMaterial({
    map: tex,
    color: new THREE.Color(0xfffaf3),
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
  });
  const sprite = new THREE.Sprite(spriteMat);

  // Slightly flip horizontal scale on alternating items for organic bakery arrangement
  const flipX = seedIndex % 2 === 1 && kind !== 'ferrero' ? -1 : 1;
  sprite.center.set(0.5, Math.max(0.02, cutout.bottomInset));
  sprite.scale.set(targetW * flipX, targetH, 1);

  // Lollipop stick tucks slightly into the sponge crown; others sit right on the frosting
  const yAnchor = kind === 'lollipops' ? -0.02 : 0.018;
  sprite.position.set(0, yAnchor, 0);
  sprite.renderOrder = 2;

  // Store slight natural tilt in userData so rotate button can cycle crisp angles cleanly
  sprite.material.rotation = kind === 'lollipops' ? (seedIndex % 2 === 0 ? -0.09 : 0.09) : 0;
  group.userData.isStudioSprite = true;
  group.add(sprite);

  return group;
}
