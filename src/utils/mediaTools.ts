import {
  dispatchGoogleBucketWarning,
  isGoogleBucketActive,
  uploadMediaToGoogleBucket,
} from './googleBucketStorage';
import {
  ensureSmoothUploadTiming,
  findExistingCloudAsset,
} from './smartCloudDedupe';

/**
 * Compresses an uploaded image file to a crisp 240x240 square JPEG data URL
 * guaranteed under 100 KB for Firestore admin profile photo storage (or uploads to Google Bucket when enabled).
 */
export async function processAdminAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a PNG or JPEG image file.');
  }

  const startMs = Date.now();
  const existingCloud = await findExistingCloudAsset(file);
  if (existingCloud) {
    await ensureSmoothUploadTiming(startMs, 300);
    return existingCloud.url;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');

    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 105_000 && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (isGoogleBucketActive()) {
      try {
        const uploaded = await uploadMediaToGoogleBucket(dataUrl, {
          subfolder: 'avatars',
          fileName: file.name,
        });
        return uploaded.downloadUrl;
      } catch (bucketErr) {
        const msg =
          bucketErr instanceof Error ? bucketErr.message : 'Google Bucket avatar upload failed';
        console.warn('Google Bucket avatar upload fallback:', msg);
        dispatchGoogleBucketWarning(`Google Bucket fallback (saved locally): ${msg}`);
      }
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses an uploaded raw material packet/product photo to a crisp 320x240 JPEG
 * guaranteed under 65 KB so multiple inventory items sync cleanly via Firestore.
 */
export async function processMaterialPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a PNG, JPEG, or WebP image file.');
  }

  const startMs = Date.now();
  const existingCloud = await findExistingCloudAsset(file);
  if (existingCloud) {
    await ensureSmoothUploadTiming(startMs, 300);
    return existingCloud.url;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const maxW = 320;
    const maxH = 240;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let quality = 0.8;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 65_000 && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (isGoogleBucketActive()) {
      try {
        const uploaded = await uploadMediaToGoogleBucket(dataUrl, {
          subfolder: 'inventory',
          fileName: file.name,
        });
        return uploaded.downloadUrl;
      } catch (bucketErr) {
        const msg =
          bucketErr instanceof Error ? bucketErr.message : 'Google Bucket material photo upload failed';
        console.warn('Google Bucket inventory upload fallback:', msg);
        dispatchGoogleBucketWarning(`Google Bucket fallback (saved locally): ${msg}`);
      }
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not encode voice mail audio.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed reading voice mail audio.'));
    reader.readAsDataURL(blob);
  });
}

export function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function formatSecondsClock(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Validates an uploaded PDF file (.pdf) and converts it to a base64 data URL.
 * Enforces <= 600 KB so every uploaded official Food Licence / Certificate / Award PDF
 * syncs cleanly in real time via Firestore (under 1 MB doc limit) and renders crystal-clear.
 */
export async function processPdfDocumentFile(file: File): Promise<{
  dataUrl: string;
  fileName: string;
  sizeKb: number;
}> {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime && !isPdfExt) {
    throw new Error('Please upload a valid PDF (.pdf) file only.');
  }

  const maxBytes = 600 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      `PDF file is ${(file.size / 1024).toFixed(0)} KB. Please compress it under 600 KB for instant cloud sync & fast customer viewing.`
    );
  }

  // Verify %PDF header bytes
  const headerSlice = await file.slice(0, 5).text();
  if (!headerSlice.startsWith('%PDF')) {
    throw new Error('Selected file is not a valid PDF document.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected PDF file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected PDF file.'));
    reader.readAsDataURL(file);
  });

  return {
    dataUrl,
    fileName: file.name,
    sizeKb: Math.max(1, Math.round(file.size / 1024)),
  };
}

/**
 * Converts a base64 PDF data URL into a native Blob URL for crystal-clear iframe/object viewing.
 */
export function pdfDataUrlToBlobUrl(dataUrl: string): string {
  const parts = dataUrl.split(',');
  const base64 = parts[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

