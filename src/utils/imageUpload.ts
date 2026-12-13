export interface ProcessedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  format: 'PNG' | 'JPEG';
  sizeKb: number;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg']);
const ALLOWED_EXTENSIONS = /\.(png|jpe?g)$/i;

async function detectImageFormat(file: File): Promise<'PNG' | 'JPEG' | null> {
  const headerBuffer = await file.slice(0, 8).arrayBuffer();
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

  return null;
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Image has invalid dimensions.'));
      }
    };
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = objectUrl;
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

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  return Math.ceil(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

function renderResizedDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number,
  format: 'PNG' | 'JPEG'
): { dataUrl: string; width: number; height: number } {
  const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (format === 'JPEG') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.84),
      width: targetWidth,
      height: targetHeight,
    };
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const transparent = hasTransparency(ctx, targetWidth, targetHeight);
  const pngUrl = canvas.toDataURL('image/png');

  if (!transparent && estimateDataUrlBytes(pngUrl) > 220 * 1024) {
    // Opaque large PNGs are encoded as high-quality JPEG to keep browser storage fast & reliable
    const opaqueCanvas = document.createElement('canvas');
    opaqueCanvas.width = targetWidth;
    opaqueCanvas.height = targetHeight;
    const opaqueCtx = opaqueCanvas.getContext('2d');
    if (opaqueCtx) {
      opaqueCtx.fillStyle = '#FFFFFF';
      opaqueCtx.fillRect(0, 0, targetWidth, targetHeight);
      opaqueCtx.drawImage(img, 0, 0, targetWidth, targetHeight);
      return {
        dataUrl: opaqueCanvas.toDataURL('image/jpeg', 0.86),
        width: targetWidth,
        height: targetHeight,
      };
    }
  }

  return { dataUrl: pngUrl, width: targetWidth, height: targetHeight };
}

export async function validateAndProcessProductImage(file: File): Promise<ProcessedImageResult> {
  if (!file) {
    throw new Error('No image file selected.');
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty. Please choose a valid PNG or JPEG image.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Image is too large (max 10 MB). Please choose a smaller PNG or JPEG file.');
  }

  const hasAllowedMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : true;
  const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name);

  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Only PNG (.png) and JPEG (.jpg, .jpeg) images are supported.');
  }

  const detectedFormat = await detectImageFormat(file);
  if (!detectedFormat) {
    throw new Error('Invalid image format. Please upload a genuine PNG or JPEG (.jpg / .jpeg) file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    let result = renderResizedDataUrl(img, 800, 600, detectedFormat);
    let sizeBytes = estimateDataUrlBytes(result.dataUrl);

    // If a transparent PNG is still quite large for localStorage, gently scale down once more
    if (sizeBytes > 360 * 1024) {
      result = renderResizedDataUrl(img, 560, 420, detectedFormat);
      sizeBytes = estimateDataUrlBytes(result.dataUrl);
    }

    return {
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
      format: detectedFormat,
      sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
    };
  } catch (err) {
    if (err instanceof Error && err.message) {
      throw new Error(err.message);
    }
    throw new Error('Could not read this image. Please select a valid PNG or JPEG file.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processProductImageFile(
  file: File
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  try {
    const res = await validateAndProcessProductImage(file);
    return { ok: true, dataUrl: res.dataUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid PNG or JPEG image file.',
    };
  }
}

/**
 * High-resolution widescreen processor for Landing Page Hero Carousel banners (up to 1280×720).
 * Keeps file size compact so multiple scheduled slides persist reliably in browser storage.
 */
export async function validateAndProcessHeroImage(file: File): Promise<ProcessedImageResult> {
  if (!file) throw new Error('No image file selected.');
  if (file.size === 0) throw new Error('The selected file is empty.');
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Banner image is too large (max 10 MB). Please choose a smaller PNG or JPEG.');
  }

  const hasAllowedMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : true;
  const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name);
  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Only PNG (.png) and JPEG (.jpg, .jpeg) banner images are supported.');
  }

  const detectedFormat = await detectImageFormat(file);
  if (!detectedFormat) {
    throw new Error('Invalid image format. Please upload a genuine PNG or JPEG file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    let result = renderResizedDataUrl(img, 1280, 720, detectedFormat);
    let sizeBytes = estimateDataUrlBytes(result.dataUrl);

    if (sizeBytes > 320 * 1024) {
      result = renderResizedDataUrl(img, 1080, 608, 'JPEG');
      sizeBytes = estimateDataUrlBytes(result.dataUrl);
    }

    return {
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
      format: detectedFormat,
      sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
    };
  } catch (err) {
    if (err instanceof Error && err.message) throw new Error(err.message);
    throw new Error('Could not decode hero banner image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface ProcessedVideoResult {
  videoUrl: string;
  format: string;
  sizeMb: string;
  persistedInStorage: boolean;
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

  if (file.size <= PERSISTABLE_VIDEO_LIMIT_BYTES) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      videoUrl: dataUrl,
      format,
      sizeMb,
      persistedInStorage: true,
    };
  }

  const blobUrl = URL.createObjectURL(file);
  return {
    videoUrl: blobUrl,
    format,
    sizeMb,
    persistedInStorage: false,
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


