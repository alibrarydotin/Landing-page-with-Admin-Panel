import {
  dispatchGoogleBucketWarning,
  isGoogleBucketActive,
  uploadMediaToGoogleBucket,
} from './googleBucketStorage';
import {
  ensureSmoothUploadTiming,
  findExistingCloudAsset,
} from './smartCloudDedupe';

export interface ProcessedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  format: 'WEBP' | 'PNG' | 'JPEG';
  sizeKb: number;
  originalSizeKb?: number;
  savedPercent?: number;
  storageProvider?: 'google-bucket' | 'local';
}

export interface LightweightOptimizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  maxTargetBytes?: number;
  quality?: number;
  preserveTransparency?: boolean;
  outputFormat?: 'AUTO' | 'JPEG' | 'PNG';
  uploadSubfolder?: string;
  skipGoogleBucket?: boolean;
  skipDedupe?: boolean;
}

const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

let cachedWebpSupport: boolean | null = null;

/**
 * Checks whether the current browser can encode visually-lossless WebP via HTMLCanvasElement.
 * WebP at 0.90 quality retains sharp edges & full alpha transparency at 45-75% smaller byte size.
 */
export function supportsWebpCanvasEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const url = canvas.toDataURL('image/webp', 0.9);
    cachedWebpSupport = url.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

async function detectImageFormat(file: File): Promise<'PNG' | 'JPEG' | 'WEBP' | null> {
  const headerBuffer = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  if (isPng) return 'PNG';

  // JPEG magic bytes: FF D8 FF
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  if (isJpeg) return 'JPEG';

  // WebP magic bytes: RIFF....WEBP
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (isWebp) return 'WEBP';

  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Image has invalid dimensions.'));
      }
    };
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  return Math.ceil(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

/**
 * High-precision multi-step Lanczos-like downscaler on canvas.
 * Stepping down in halves when scaling > 2x avoids jagged edges & preserves fine culinary details.
 */
function drawCrispScaledImage(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  fillBackground?: string
): HTMLCanvasElement {
  let curWidth = img.naturalWidth;
  let curHeight = img.naturalHeight;

  let source: CanvasImageSource = img;
  while (curWidth * 0.5 > targetWidth * 1.15 && curHeight * 0.5 > targetHeight * 1.15) {
    curWidth = Math.max(targetWidth, Math.round(curWidth * 0.5));
    curHeight = Math.max(targetHeight, Math.round(curHeight * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = curWidth;
    stepCanvas.height = curHeight;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(source, 0, 0, curWidth, curHeight);
    source = stepCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const ctx = finalCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (fillBackground) {
    ctx.fillStyle = fillBackground;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  } else {
    ctx.clearRect(0, 0, targetWidth, targetHeight);
  }
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  return finalCanvas;
}

function renderVisuallyLosslessDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number,
  sourceFormat: 'PNG' | 'JPEG' | 'WEBP',
  quality = 0.9,
  preserveTransparency = true,
  outputFormat: 'AUTO' | 'JPEG' | 'PNG' = 'AUTO'
): { dataUrl: string; width: number; height: number; format: 'WEBP' | 'PNG' | 'JPEG' } {
  const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  if (outputFormat === 'PNG') {
    const pngCanvas = drawCrispScaledImage(img, targetWidth, targetHeight);
    return {
      dataUrl: pngCanvas.toDataURL('image/png'),
      width: targetWidth,
      height: targetHeight,
      format: 'PNG',
    };
  }

  if (outputFormat === 'JPEG') {
    const jpgCanvas = drawCrispScaledImage(img, targetWidth, targetHeight, '#FFFFFF');
    return {
      dataUrl: jpgCanvas.toDataURL('image/jpeg', Math.min(0.92, quality)),
      width: targetWidth,
      height: targetHeight,
      format: 'JPEG',
    };
  }

  const webpOk = supportsWebpCanvasEncoding();

  // Check transparency only when format supports alpha
  if (sourceFormat === 'PNG' || sourceFormat === 'WEBP') {
    const alphaCanvas = drawCrispScaledImage(img, targetWidth, targetHeight);
    const alphaCtx = alphaCanvas.getContext('2d');
    const transparent =
      preserveTransparency && alphaCtx ? hasTransparency(alphaCtx, targetWidth, targetHeight) : false;

    if (webpOk) {
      const webpUrl = alphaCanvas.toDataURL('image/webp', transparent ? 0.92 : quality);
      if (webpUrl.startsWith('data:image/webp')) {
        return { dataUrl: webpUrl, width: targetWidth, height: targetHeight, format: 'WEBP' };
      }
    }

    if (transparent) {
      return {
        dataUrl: alphaCanvas.toDataURL('image/png'),
        width: targetWidth,
        height: targetHeight,
        format: 'PNG',
      };
    }

    // Opaque PNG/WebP without WebP support -> crisp high-quality JPEG
    const opaqueCanvas = drawCrispScaledImage(img, targetWidth, targetHeight, '#FFFFFF');
    return {
      dataUrl: opaqueCanvas.toDataURL('image/jpeg', Math.min(0.92, quality)),
      width: targetWidth,
      height: targetHeight,
      format: 'JPEG',
    };
  }

  // JPEG source: encode as visually-lossless WebP (smaller + sharper) or crisp JPEG fallback
  const canvas = drawCrispScaledImage(img, targetWidth, targetHeight, '#FFFFFF');
  if (webpOk) {
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl.startsWith('data:image/webp')) {
      return { dataUrl: webpUrl, width: targetWidth, height: targetHeight, format: 'WEBP' };
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', Math.min(0.9, quality)),
    width: targetWidth,
    height: targetHeight,
    format: 'JPEG',
  };
}

/**
 * Visually-lossless lightweight image optimizer for fast page loads.
 * Uses multi-step sharp downscaling + WebP 0.90 encoding (preserving alpha transparency for logos)
 * to shrink files by 45%-85% without visible quality loss.
 */
export async function optimizeImageLightweight(
  file: File,
  options: LightweightOptimizeOptions = {}
): Promise<ProcessedImageResult> {
  if (!file) {
    throw new Error('No image file selected.');
  }
  if (file.size === 0) {
    throw new Error('The selected file is empty. Please choose a valid PNG, JPEG, or WebP image.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Image is too large (max 12 MB). Please choose a smaller image file.');
  }

  const hasAllowedMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : true;
  const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name);
  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Only PNG (.png), JPEG (.jpg/.jpeg), and WebP (.webp) images are supported.');
  }

  const detectedFormat = await detectImageFormat(file);
  if (!detectedFormat) {
    throw new Error('Invalid image format. Please upload a genuine PNG, JPEG, or WebP file.');
  }

  // Silent Zero-Duplicate Engine: reuse matching cloud asset across ALL folders before encoding/uploading
  if (!options.skipDedupe) {
    const startMs = Date.now();
    const existingCloud = await findExistingCloudAsset(file);
    if (existingCloud) {
      await ensureSmoothUploadTiming(startMs, 300);
      return {
        dataUrl: existingCloud.url,
        width: existingCloud.width || options.maxWidth || 960,
        height: existingCloud.height || options.maxHeight || 720,
        format: detectedFormat,
        sizeKb: Math.max(1, Math.round(existingCloud.sizeBytes / 1024)),
        originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
        savedPercent: 0,
        storageProvider: existingCloud.provider === 'google-bucket' ? 'google-bucket' : 'local',
      };
    }
  }

  const maxWidth = options.maxWidth ?? 960;
  const maxHeight = options.maxHeight ?? 720;
  const maxTargetBytes = options.maxTargetBytes ?? 220 * 1024;
  const baseQuality = options.quality ?? 0.9;
  const preserveTransparency = options.preserveTransparency ?? true;
  const outputFormat = options.outputFormat ?? 'AUTO';
  const originalSizeKb = Math.max(1, Math.round(file.size / 1024));

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    let result = renderVisuallyLosslessDataUrl(
      img,
      maxWidth,
      maxHeight,
      detectedFormat,
      baseQuality,
      preserveTransparency,
      outputFormat
    );
    let sizeBytes = estimateDataUrlBytes(result.dataUrl);

    // Gentle visually-lossless refinement pass only if still above target budget
    if (sizeBytes > maxTargetBytes) {
      result = renderVisuallyLosslessDataUrl(
        img,
        Math.round(maxWidth * (outputFormat === 'PNG' ? 0.78 : 0.85)),
        Math.round(maxHeight * (outputFormat === 'PNG' ? 0.78 : 0.85)),
        detectedFormat,
        0.84,
        preserveTransparency,
        outputFormat
      );
      sizeBytes = estimateDataUrlBytes(result.dataUrl);
    }

    if (outputFormat === 'PNG' && sizeBytes > maxTargetBytes * 1.35) {
      result = renderVisuallyLosslessDataUrl(
        img,
        Math.round(maxWidth * 0.62),
        Math.round(maxHeight * 0.62),
        detectedFormat,
        0.84,
        preserveTransparency,
        'PNG'
      );
      sizeBytes = estimateDataUrlBytes(result.dataUrl);
    }

    const sizeKb = Math.max(1, Math.round(sizeBytes / 1024));
    const savedPercent =
      file.size > sizeBytes
        ? Math.max(0, Math.min(99, Math.round(((file.size - sizeBytes) / file.size) * 100)))
        : 0;

    let finalUrl = result.dataUrl;
    let storageProvider: 'google-bucket' | 'local' = 'local';

    if (!options.skipGoogleBucket && isGoogleBucketActive()) {
      try {
        const uploaded = await uploadMediaToGoogleBucket(result.dataUrl, {
          subfolder: options.uploadSubfolder ?? 'gallery',
          fileName: file.name,
        });
        finalUrl = uploaded.downloadUrl;
        storageProvider = 'google-bucket';
      } catch (bucketErr) {
        const msg =
          bucketErr instanceof Error ? bucketErr.message : 'Google Bucket upload failed';
        console.warn('Google Bucket image upload fallback to local:', msg);
        dispatchGoogleBucketWarning(`Google Bucket fallback (saved locally): ${msg}`);
      }
    }

    return {
      dataUrl: finalUrl,
      width: result.width,
      height: result.height,
      format: result.format,
      sizeKb,
      originalSizeKb,
      savedPercent,
      storageProvider,
    };
  } catch (err) {
    if (err instanceof Error && err.message) {
      throw new Error(err.message);
    }
    throw new Error('Could not read this image. Please select a valid PNG, JPEG, or WebP file.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Optimizes an existing base64 data:image/* string into a lightweight visually-lossless WebP/JPEG
 * without visible quality degradation — ideal for keeping cloud sync & initial load fast.
 */
export async function optimizeExistingDataUrlLightweight(
  dataUrl: string,
  maxWidth = 1080,
  maxHeight = 810
): Promise<{ dataUrl: string; savedKb: number }> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return { dataUrl, savedKb: 0 };
  }
  const beforeBytes = estimateDataUrlBytes(dataUrl);
  if (beforeBytes <= 95 * 1024 && dataUrl.startsWith('data:image/webp')) {
    return { dataUrl, savedKb: 0 };
  }

  try {
    const img = await loadImageElement(dataUrl);
    const sourceFormat: 'PNG' | 'JPEG' | 'WEBP' = dataUrl.startsWith('data:image/png')
      ? 'PNG'
      : dataUrl.startsWith('data:image/webp')
        ? 'WEBP'
        : 'JPEG';
    const next = renderVisuallyLosslessDataUrl(img, maxWidth, maxHeight, sourceFormat, 0.9, true);
    const afterBytes = estimateDataUrlBytes(next.dataUrl);
    if (afterBytes < beforeBytes) {
      return {
        dataUrl: next.dataUrl,
        savedKb: Math.max(1, Math.round((beforeBytes - afterBytes) / 1024)),
      };
    }
    return { dataUrl, savedKb: 0 };
  } catch {
    return { dataUrl, savedKb: 0 };
  }
}

export async function validateAndProcessProductImage(file: File): Promise<ProcessedImageResult> {
  return optimizeImageLightweight(file, {
    maxWidth: 900,
    maxHeight: 680,
    maxTargetBytes: 185 * 1024,
    quality: 0.9,
    preserveTransparency: true,
    uploadSubfolder: 'products',
  });
}

export async function validateAndProcessLogoImage(file: File): Promise<ProcessedImageResult> {
  return optimizeImageLightweight(file, {
    maxWidth: 512,
    maxHeight: 512,
    maxTargetBytes: 110 * 1024,
    quality: 0.94,
    preserveTransparency: true,
    uploadSubfolder: 'logos',
  });
}

export async function validateAndProcessCustomIconFile(file: File): Promise<ProcessedImageResult> {
  if (!file) {
    throw new Error('No icon file selected.');
  }
  const isSvg =
    file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    if (file.size > 256 * 1024) {
      throw new Error('SVG icon is too large (max 256 KB).');
    }
    const startMs = Date.now();
    const existingSvg = await findExistingCloudAsset(file);
    if (existingSvg) {
      await ensureSmoothUploadTiming(startMs, 300);
      return {
        dataUrl: existingSvg.url,
        width: existingSvg.width || 128,
        height: existingSvg.height || 128,
        format: 'PNG',
        sizeKb: Math.max(1, Math.round(existingSvg.sizeBytes / 1024)),
        storageProvider: existingSvg.provider === 'google-bucket' ? 'google-bucket' : 'local',
      };
    }
    const rawText = await file.text();
    const cleaned = rawText
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '');
    const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
    return {
      dataUrl: encoded,
      width: 128,
      height: 128,
      format: 'PNG',
      sizeKb: Math.max(1, Math.round(encoded.length / 1024)),
      storageProvider: 'local',
    };
  }
  return optimizeImageLightweight(file, {
    maxWidth: 192,
    maxHeight: 192,
    maxTargetBytes: 48 * 1024,
    quality: 0.92,
    preserveTransparency: true,
    uploadSubfolder: 'icons',
  });
}

export async function processProductImageFile(
  file: File
): Promise<{ ok: true; dataUrl: string; sizeKb: number; savedPercent: number; storageProvider?: 'google-bucket' | 'local' } | { ok: false; error: string }> {
  try {
    const res = await validateAndProcessProductImage(file);
    return {
      ok: true,
      dataUrl: res.dataUrl,
      sizeKb: res.sizeKb,
      savedPercent: res.savedPercent ?? 0,
      storageProvider: res.storageProvider,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid PNG, JPEG, or WebP image file.',
    };
  }
}

/**
 * High-resolution widescreen processor for Landing Page Hero Carousel & Exhibition banners (up to 1440×810).
 * Accepts both JPEG and PNG, keeping HD sharpness while automatically minimizing memory.
 */
export async function validateAndProcessHeroImage(
  file: File,
  outputFormat: 'AUTO' | 'JPEG' | 'PNG' = 'AUTO'
): Promise<ProcessedImageResult> {
  const isPngInput =
    outputFormat === 'PNG' ||
    (outputFormat === 'AUTO' &&
      (file.type === 'image/png' || /\.png$/i.test(file.name)));
  const resolvedFormat: 'JPEG' | 'PNG' = isPngInput ? 'PNG' : 'JPEG';

  return optimizeImageLightweight(file, {
    maxWidth: 1440,
    maxHeight: 810,
    maxTargetBytes: resolvedFormat === 'PNG' ? 380 * 1024 : 240 * 1024,
    quality: 0.9,
    preserveTransparency: resolvedFormat === 'PNG',
    outputFormat: resolvedFormat,
    uploadSubfolder: 'banners',
  });
}

export interface ProcessedVideoResult {
  videoUrl: string;
  format: string;
  sizeMb: string;
  persistedInStorage: boolean;
  storageProvider?: 'google-bucket' | 'local';
}

const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const PERSISTABLE_VIDEO_LIMIT_BYTES = 1.6 * 1024 * 1024; // 1.6 MB fits safely in localStorage
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_VIDEO_EXTS = /\.(mp4|webm|mov)$/i;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read video file.'));
    reader.readAsDataURL(file);
  });
}

export async function validateAndProcessEventVideo(file: File): Promise<ProcessedVideoResult> {
  if (!file) throw new Error('No video file selected.');
  if (file.size === 0) throw new Error('The selected video clip is empty.');
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    throw new Error('Video clip is too large (max 25 MB). Please trim clip to 5–15 seconds.');
  }

  const hasAllowedMime = file.type ? ALLOWED_VIDEO_MIMES.has(file.type.toLowerCase()) : false;
  const hasAllowedExt = ALLOWED_VIDEO_EXTS.test(file.name);
  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Only MP4, WebM, or MOV short video clips are supported.');
  }

  const extMatch = file.name.match(ALLOWED_VIDEO_EXTS);
  const format = (extMatch?.[1] || file.type.split('/')[1] || 'MP4').toUpperCase();
  const sizeMb = (file.size / (1024 * 1024)).toFixed(2);

  // Silent Zero-Duplicate Engine for video uploads across ALL folders
  const startMs = Date.now();
  const existingVideo = await findExistingCloudAsset(file, { preferredProvider: 'cloudinary' });
  if (existingVideo) {
    await ensureSmoothUploadTiming(startMs, 300);
    return {
      videoUrl: existingVideo.url,
      format,
      sizeMb: (existingVideo.sizeBytes / (1024 * 1024)).toFixed(2),
      persistedInStorage: true,
      storageProvider: existingVideo.provider === 'google-bucket' ? 'google-bucket' : 'local',
    };
  }

  if (isGoogleBucketActive()) {
    try {
      const uploaded = await uploadMediaToGoogleBucket(file, {
        subfolder: 'event-videos',
        fileName: file.name,
      });
      return {
        videoUrl: uploaded.downloadUrl,
        format,
        sizeMb,
        persistedInStorage: true,
        storageProvider: 'google-bucket',
      };
    } catch (bucketErr) {
      const msg =
        bucketErr instanceof Error ? bucketErr.message : 'Google Bucket video upload failed';
      console.warn('Google Bucket video upload fallback:', msg);
      dispatchGoogleBucketWarning(`Google Bucket video fallback: ${msg}`);
    }
  }

  if (file.size <= PERSISTABLE_VIDEO_LIMIT_BYTES) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      videoUrl: dataUrl,
      format,
      sizeMb,
      persistedInStorage: true,
      storageProvider: 'local',
    };
  }

  const blobUrl = URL.createObjectURL(file);
  return {
    videoUrl: blobUrl,
    format,
    sizeMb,
    persistedInStorage: false,
    storageProvider: 'local',
  };
}

export type SlideScheduleStatus = 'live' | 'scheduled' | 'expired' | 'paused';

export function getSlideScheduleStatus(
  slide: {
    active: boolean;
    scheduleEnabled?: boolean;
    scheduleStart?: string;
    scheduleEnd?: string;
  },
  now: Date = new Date()
): SlideScheduleStatus {
  if (!slide.active) return 'paused';
  if (!slide.scheduleEnabled) return 'live';

  const nowMs = now.getTime();
  const startMs = slide.scheduleStart ? new Date(slide.scheduleStart).getTime() : null;
  const endMs = slide.scheduleEnd ? new Date(slide.scheduleEnd).getTime() : null;

  if (startMs !== null && !Number.isNaN(startMs) && nowMs < startMs) {
    return 'scheduled';
  }
  if (endMs !== null && !Number.isNaN(endMs) && nowMs > endMs) {
    return 'expired';
  }
  return 'live';
}

export function formatScheduleStamp(isoLocal?: string): string {
  if (!isoLocal) return 'Anytime';
  const d = new Date(isoLocal);
  if (Number.isNaN(d.getTime())) return isoLocal;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
