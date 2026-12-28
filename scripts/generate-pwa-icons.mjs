#!/usr/bin/env node
/**
 * Zero-dependency pure-JS build-time PWA icon generator.
 * Decodes the official One More Scoop logo PNG using Node's built-in `zlib`,
 * mirrors out the tiny bottom-right corner sparkle, resamples with high-quality
 * area-averaging onto rich `#24262e` canvases, and writes 4 spec-compliant
 * binary PNG files inside `public/icons/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const SOURCE_LOGO = path.join(ROOT, 'public/assets/aistudio/One_More_Scoop_Logo_App_6c5af35c.png');
const OUT_DIR = path.join(ROOT, 'public/icons');

// Brand crimson fallback background matching the One More Scoop logo
let BG_RGB = [0xb5, 0x0b, 0x12]; // #b50b12
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Precomputed CRC-32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`Invalid PNG signature in ${filePath}`);
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatParts = [];

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace})`
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const pixels = new Uint8Array(width * height * 4);

  let inPos = 0;
  const prevRow = new Uint8Array(stride);
  const currRow = new Uint8Array(stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[inPos++];
    for (let x = 0; x < stride; x += 1) {
      const byte = raw[inPos++];
      const left = x >= bpp ? currRow[x - bpp] : 0;
      const up = prevRow[x];
      const upLeft = x >= bpp ? prevRow[x - bpp] : 0;
      let val = byte;
      if (filter === 1) val = (byte + left) & 0xff;
      else if (filter === 2) val = (byte + up) & 0xff;
      else if (filter === 3) val = (byte + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(left, up, upLeft)) & 0xff;
      currRow[x] = val;
    }

    const rowOut = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const si = x * bpp;
      const di = rowOut + x * 4;
      pixels[di] = currRow[si];
      pixels[di + 1] = currRow[si + 1];
      pixels[di + 2] = currRow[si + 2];
      pixels[di + 3] = bpp === 4 ? currRow[si + 3] : 255;
    }
    prevRow.set(currRow);
  }

  return { width, height, pixels };
}

function encodePng(width, height, rgba, { opaqueRgb = false } = {}) {
  const bpp = opaqueRgb ? 3 : 4;
  const rowLen = 1 + width * bpp;
  const raw = Buffer.alloc(height * rowLen);

  for (let y = 0; y < height; y += 1) {
    const outRow = y * rowLen;
    raw[outRow] = 0; // Filter type 0 (None)
    for (let x = 0; x < width; x += 1) {
      const si = (y * width + x) * 4;
      const di = outRow + 1 + x * bpp;
      raw[di] = rgba[si];
      raw[di + 1] = rgba[si + 1];
      raw[di + 2] = rgba[si + 2];
      if (!opaqueRgb) {
        raw[di + 3] = rgba[si + 3];
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = opaqueRgb ? 2 : 6; // RGB (no alpha) for Apple touch icon, RGBA otherwise
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Cleanly remove the small corner watermark outside the gold rounded frame
 * by mirroring the symmetric top-right corner onto the bottom-right corner.
 */
function removeCornerWatermark(img) {
  const { width, height, pixels } = img;
  const startX = Math.floor(width * 0.9);
  const startY = Math.floor(height * 0.9);

  for (let y = startY; y < height; y += 1) {
    const mirrorY = height - 1 - y;
    for (let x = startX; x < width; x += 1) {
      // Only paint pixels outside the rounded-corner gold frame (diagonal corner triangle)
      const dx = (x - startX) / (width - startX);
      const dy = (y - startY) / (height - startY);
      if (dx + dy > 0.65) {
        const si = (mirrorY * width + x) * 4;
        const di = (y * width + x) * 4;
        pixels[di] = pixels[si];
        pixels[di + 1] = pixels[si + 1];
        pixels[di + 2] = pixels[si + 2];
        pixels[di + 3] = pixels[si + 3];
      }
    }
  }
}

/**
 * Smooth signed-distance-field coverage for a rounded square (0..1 alpha edge AA).
 */
function roundedRectCoverage(px, py, x0, y0, size, radius) {
  const cx = x0 + size * 0.5;
  const cy = y0 + size * 0.5;
  const hw = size * 0.5 - radius;
  const hh = size * 0.5 - radius;
  const dx = Math.max(Math.abs(px - cx) - hw, 0);
  const dy = Math.max(Math.abs(py - cy) - hh, 0);
  const dist = Math.hypot(dx, dy) - radius;
  // 1px anti-aliased edge feather
  return Math.max(0, Math.min(1, 0.5 - dist));
}

/**
 * Render source image into target canvas using area-averaging box filter.
 */
function composeIcon(src, canvasSize, innerScale, { cornerRadiusRatio = 0 } = {}) {
  const out = new Uint8Array(canvasSize * canvasSize * 4);

  // Fill solid full-bleed background sampled from the logo edge (never black/dark slate)
  for (let i = 0; i < canvasSize * canvasSize; i += 1) {
    const o = i * 4;
    out[o] = BG_RGB[0];
    out[o + 1] = BG_RGB[1];
    out[o + 2] = BG_RGB[2];
    out[o + 3] = 255;
  }

  const drawSize = Math.round(canvasSize * innerScale);
  const offset = Math.round((canvasSize - drawSize) / 2);
  const cornerRadius = drawSize * cornerRadiusRatio;
  const scaleX = src.width / drawSize;
  const scaleY = src.height / drawSize;

  for (let dy = 0; dy < drawSize; dy += 1) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const yStart = Math.max(0, Math.floor(sy0));
    const yEnd = Math.min(src.height - 1, Math.ceil(sy1) - 1);

    for (let dx = 0; dx < drawSize; dx += 1) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const xStart = Math.max(0, Math.floor(sx0));
      const xEnd = Math.min(src.width - 1, Math.ceil(sx1) - 1);

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let wSum = 0;

      for (let sy = yStart; sy <= yEnd; sy += 1) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        const rowOff = sy * src.width * 4;

        for (let sx = xStart; sx <= xEnd; sx += 1) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const w = wx * wy;
          const si = rowOff + sx * 4;
          rSum += src.pixels[si] * w;
          gSum += src.pixels[si + 1] * w;
          bSum += src.pixels[si + 2] * w;
          aSum += src.pixels[si + 3] * w;
          wSum += w;
        }
      }

      if (wSum <= 0) continue;

      const sr = rSum / wSum;
      const sg = gSum / wSum;
      const sb = bSum / wSum;
      const sa = aSum / wSum / 255;

      const tx = offset + dx;
      const ty = offset + dy;
      const mask =
        cornerRadius > 0
          ? roundedRectCoverage(tx + 0.5, ty + 0.5, offset, offset, drawSize, cornerRadius)
          : 1;
      const alpha = sa * mask;
      if (alpha <= 0) continue;

      const di = (ty * canvasSize + tx) * 4;
      out[di] = Math.round(sr * alpha + BG_RGB[0] * (1 - alpha));
      out[di + 1] = Math.round(sg * alpha + BG_RGB[1] * (1 - alpha));
      out[di + 2] = Math.round(sb * alpha + BG_RGB[2] * (1 - alpha));
      out[di + 3] = 255;
    }
  }

  return out;
}

/**
 * Fallback minimal emblem generator if the source logo file is unavailable.
 */
function generateFallbackEmblem(size) {
  const pixels = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= size * 0.42 && dist >= size * 0.37) {
        // Gold ring
        pixels[i] = 212;
        pixels[i + 1] = 175;
        pixels[i + 2] = 106;
        pixels[i + 3] = 255;
      } else if (dist < size * 0.37) {
        // Deep crimson center
        pixels[i] = 166;
        pixels[i + 1] = 14;
        pixels[i + 2] = 38;
        pixels[i + 3] = 255;
      } else {
        pixels[i] = BG_RGB[0];
        pixels[i + 1] = BG_RGB[1];
        pixels[i + 2] = BG_RGB[2];
        pixels[i + 3] = 255;
      }
    }
  }
  return { width: size, height: size, pixels };
}

function sampleEdgeColor(src) {
  const { width, height, pixels } = src;
  const rs = [];
  const gs = [];
  const bs = [];
  const addPixel = (x, y) => {
    if (x > width * 0.85 && y > height * 0.85) return;
    const i = (y * width + x) * 4;
    if (pixels[i + 3] < 220) return;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.08) return;
    rs.push(r);
    gs.push(g);
    bs.push(b);
  };
  const step = Math.max(1, Math.floor(width / 64));
  for (let x = 2; x < width - 2; x += step) {
    addPixel(x, 2);
    addPixel(x, height - 3);
  }
  for (let y = 2; y < height - 2; y += step) {
    addPixel(2, y);
    addPixel(width - 3, y);
  }
  if (rs.length < 16) return [0xb5, 0x0b, 0x12];
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return [rs[mid], gs[mid], bs[mid]];
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let src;
  if (fs.existsSync(SOURCE_LOGO)) {
    src = decodePng(SOURCE_LOGO);
    removeCornerWatermark(src);
    BG_RGB = sampleEdgeColor(src);
    const hex = `#${BG_RGB.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    console.log(`[icons] Decoded source logo (${src.width}x${src.height}), edge bg=${hex}`);
  } else {
    console.warn(`[icons] Source logo not found at ${SOURCE_LOGO}; using fallback emblem.`);
    src = generateFallbackEmblem(512);
  }

  const specs = [
    {
      filename: 'icon-192.png',
      size: 192,
      innerScale: 0.9,
      cornerRadiusRatio: 0,
      opaqueRgb: false,
    },
    {
      filename: 'icon-512.png',
      size: 512,
      innerScale: 0.9,
      cornerRadiusRatio: 0,
      opaqueRgb: false,
    },
    {
      filename: 'icon-maskable-512.png',
      size: 512,
      // Full-bleed sampled crimson edge-to-edge with logo centered at 88% scale (zero dark border ring)
      innerScale: 0.88,
      cornerRadiusRatio: 0,
      opaqueRgb: false,
    },
    {
      filename: 'apple-touch-icon.png',
      size: 180,
      innerScale: 0.9,
      cornerRadiusRatio: 0,
      opaqueRgb: true,
    },
  ];

  for (const spec of specs) {
    const rgba = composeIcon(src, spec.size, spec.innerScale, {
      cornerRadiusRatio: spec.cornerRadiusRatio,
    });
    const pngBuffer = encodePng(spec.size, spec.size, rgba, {
      opaqueRgb: spec.opaqueRgb,
    });
    const outPath = path.join(OUT_DIR, spec.filename);
    fs.writeFileSync(outPath, pngBuffer);
    console.log(
      `[icons] Wrote public/icons/${spec.filename} (${spec.size}x${spec.size}, ${
        spec.opaqueRgb ? 'RGB opaque' : 'RGBA'
      }, ${(pngBuffer.length / 1024).toFixed(1)} KB)`
    );
  }
}

main();
