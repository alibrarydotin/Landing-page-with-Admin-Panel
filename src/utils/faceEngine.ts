import * as faceapi from '@vladmandic/face-api';
import type { EnrollmentPose } from '../types/attendance';

export const FACE_MODEL_NAME = '@vladmandic/face-api (ResNet-34 128-D + 68-Landmark)';
export const FACE_MODEL_LICENSE = 'MIT License';
export const FACE_MODEL_PATH = '/models/face-api';
export const FACE_MODEL_CDN_FALLBACKS = [
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model',
  'https://unpkg.com/@vladmandic/face-api@1.7.15/model',
];

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameQualityMetrics {
  brightness: number; // 0..255
  contrast: number; // luminance stddev
  sharpness: number; // variance of Laplacian edge energy
  glareRatio: number; // fraction of saturated (>248) pixels inside face box
  faceAreaRatio: number; // face bbox area / video frame area
}

export interface FacePoseEstimate {
  pose: EnrollmentPose;
  yawRatio: number; // negative = looking right (mirrored camera perspective adjusted carefully)
  pitchRatio: number; // negative = looking up, positive = looking down
}

export interface ExtractedFaceFrame {
  faceCount: number;
  detectionScore: number;
  bbox: FaceBox;
  descriptor: number[]; // length 128
  earLeft: number;
  earRight: number;
  earAvg: number;
  poseEstimate: FacePoseEstimate;
  quality: FrameQualityMetrics;
  landmarks: Array<{ x: number; y: number }>;
  noseTipNormalized: { x: number; y: number };
}

let modelsLoaded = false;
let modelsLoadPromise: Promise<void> | null = null;
let activeModelSource = FACE_MODEL_PATH;

export function areFaceModelsLoaded(): boolean {
  return modelsLoaded;
}

export function getActiveFaceModelSource(): string {
  return activeModelSource;
}

async function loadAllNetsFromBase(baseUri: string, onProgress?: (label: string) => void): Promise<void> {
  const sourceLabel = baseUri === FACE_MODEL_PATH ? 'local /models' : 'CDN fallback';
  onProgress?.(`Loading face detector model (${sourceLabel})…`);
  await faceapi.nets.tinyFaceDetector.loadFromUri(baseUri);
  onProgress?.(`Loading precision enrollment detector (${sourceLabel})…`);
  await faceapi.nets.ssdMobilenetv1.loadFromUri(baseUri);
  onProgress?.(`Loading 68-point facial landmarks (${sourceLabel})…`);
  await faceapi.nets.faceLandmark68Net.loadFromUri(baseUri);
  onProgress?.(`Loading 128-D face recognition model (${sourceLabel})…`);
  await faceapi.nets.faceRecognitionNet.loadFromUri(baseUri);
}

export async function loadFaceModels(onProgress?: (label: string) => void): Promise<void> {
  if (modelsLoaded) return;
  if (modelsLoadPromise) return modelsLoadPromise;

  modelsLoadPromise = (async () => {
    const candidates = [FACE_MODEL_PATH, ...FACE_MODEL_CDN_FALLBACKS];
    const errors: string[] = [];
    for (const uri of candidates) {
      try {
        await loadAllNetsFromBase(uri, onProgress);
        activeModelSource = uri;
        modelsLoaded = true;
        onProgress?.(
          uri === FACE_MODEL_PATH
            ? 'AI Face Engine ready'
            : 'AI Face Engine ready (CDN fallback)'
        );
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${uri}: ${msg}`);
        console.warn(`[FaceEngine] Failed to load models from ${uri}, trying next source…`, err);
      }
    }
    modelsLoadPromise = null;
    throw new Error(`Failed to load face recognition models from all sources (${errors.join(' | ')})`);
  })();

  return modelsLoadPromise;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function computeEyeAspectRatio(eye: Array<{ x: number; y: number }>): number {
  if (eye.length < 6) return 0.3;
  const v1 = dist(eye[1], eye[5]);
  const v2 = dist(eye[2], eye[4]);
  const h = dist(eye[0], eye[3]);
  if (h <= 0.0001) return 0.3;
  return (v1 + v2) / (2 * h);
}

export function estimateHeadPose(landmarks: faceapi.FaceLandmarks68, bbox: FaceBox): FacePoseEstimate {
  const noseTip = landmarks.getNose()[3] || landmarks.positions[30];
  const jaw = landmarks.getJawOutline();
  const leftCheek = jaw[1] || landmarks.positions[1];
  const rightCheek = jaw[15] || landmarks.positions[15];
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const chin = jaw[8] || landmarks.positions[8];

  const eyeCenterY =
    (leftEye.reduce((s, p) => s + p.y, 0) / Math.max(1, leftEye.length) +
      rightEye.reduce((s, p) => s + p.y, 0) / Math.max(1, rightEye.length)) /
    2;

  const faceWidth = Math.max(1, rightCheek.x - leftCheek.x);
  const cheekMidX = (leftCheek.x + rightCheek.x) / 2;
  // Note: webcam preview is mirrored visually, raw video frames are unmirrored.
  // yawRatio > 0 means nose shifted toward image-right (user's physical left).
  const yawRatio = (noseTip.x - cheekMidX) / faceWidth;

  const eyeToChin = Math.max(1, chin.y - eyeCenterY);
  const pitchRatio = (noseTip.y - eyeCenterY) / eyeToChin; // neutral ~0.40 - 0.52

  const faceAreaRatio = (bbox.width * bbox.height) / (640 * 480);

  let pose: EnrollmentPose = 'FRONT';
  if (yawRatio > 0.11) {
    pose = 'LEFT';
  } else if (yawRatio < -0.11) {
    pose = 'RIGHT';
  } else if (pitchRatio < 0.36) {
    pose = 'UP';
  } else if (faceAreaRatio >= 0.14) {
    pose = 'CENTER_CLOSE';
  } else {
    pose = 'FRONT';
  }

  return {
    pose,
    yawRatio: Number(yawRatio.toFixed(4)),
    pitchRatio: Number(pitchRatio.toFixed(4)),
  };
}

const analysisCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

export function analyzeFrameQuality(video: HTMLVideoElement, bbox: FaceBox): FrameQualityMetrics {
  const defaultMetrics: FrameQualityMetrics = {
    brightness: 120,
    contrast: 40,
    sharpness: 30,
    glareRatio: 0,
    faceAreaRatio: 0.1,
  };
  if (!analysisCanvas || !video.videoWidth || !video.videoHeight) return defaultMetrics;

  const targetW = 128;
  const targetH = 128;
  analysisCanvas.width = targetW;
  analysisCanvas.height = targetH;
  const ctx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return defaultMetrics;

  const sx = Math.max(0, Math.floor(bbox.x));
  const sy = Math.max(0, Math.floor(bbox.y));
  const sw = Math.max(16, Math.min(video.videoWidth - sx, Math.floor(bbox.width)));
  const sh = Math.max(16, Math.min(video.videoHeight - sy, Math.floor(bbox.height)));

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
  const img = ctx.getImageData(0, 0, targetW, targetH);
  const data = img.data;
  const totalPixels = targetW * targetH;
  const gray = new Float32Array(totalPixels);

  let sum = 0;
  let glareCount = 0;
  for (let i = 0; i < totalPixels; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sum += lum;
    if (lum >= 248) glareCount++;
  }

  const mean = sum / totalPixels;
  let varSum = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = gray[i] - mean;
    varSum += d * d;
  }
  const contrast = Math.sqrt(varSum / totalPixels);

  // Laplacian variance edge-sharpness score (real blur check)
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < targetH - 1; y++) {
    for (let x = 1; x < targetW - 1; x++) {
      const idx = y * targetW + x;
      const lap =
        gray[idx - 1] +
        gray[idx + 1] +
        gray[idx - targetW] +
        gray[idx + targetW] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapSum / Math.max(1, lapCount);
  const sharpness = Math.max(0, Math.sqrt(Math.max(0, lapSqSum / Math.max(1, lapCount) - lapMean * lapMean)));

  const faceAreaRatio = (bbox.width * bbox.height) / Math.max(1, video.videoWidth * video.videoHeight);

  return {
    brightness: Number(mean.toFixed(1)),
    contrast: Number(contrast.toFixed(1)),
    sharpness: Number(sharpness.toFixed(1)),
    glareRatio: Number((glareCount / totalPixels).toFixed(4)),
    faceAreaRatio: Number(faceAreaRatio.toFixed(4)),
  };
}

export async function detectAndExtractFace(
  video: HTMLVideoElement,
  options: { useAccurateDetector?: boolean; extractDescriptor?: boolean } = {}
): Promise<ExtractedFaceFrame | { faceCount: number; multipleFaces: true } | null> {
  if (!modelsLoaded || !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null;
  }
  const { useAccurateDetector = false, extractDescriptor = true } = options;

  const detectorOptions = useAccurateDetector
    ? new faceapi.SsdMobilenetv1Options({ minConfidence: 0.55 })
    : new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.52 });

  if (extractDescriptor) {
    const detections = await faceapi
      .detectAllFaces(video, detectorOptions)
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (!detections.length) return null;
    if (detections.length > 1) {
      return { faceCount: detections.length, multipleFaces: true };
    }

    const d = detections[0];
    const bbox: FaceBox = {
      x: d.detection.box.x,
      y: d.detection.box.y,
      width: d.detection.box.width,
      height: d.detection.box.height,
    };
    const leftEye = d.landmarks.getLeftEye();
    const rightEye = d.landmarks.getRightEye();
    const earLeft = computeEyeAspectRatio(leftEye);
    const earRight = computeEyeAspectRatio(rightEye);
    const nose = d.landmarks.getNose()[3] || d.landmarks.positions[30];
    const quality = analyzeFrameQuality(video, bbox);
    const poseEstimate = estimateHeadPose(d.landmarks, bbox);

    return {
      faceCount: 1,
      detectionScore: Number(d.detection.score.toFixed(3)),
      bbox,
      descriptor: Array.from(d.descriptor).map((v) => Number(v.toFixed(6))),
      earLeft: Number(earLeft.toFixed(4)),
      earRight: Number(earRight.toFixed(4)),
      earAvg: Number(((earLeft + earRight) / 2).toFixed(4)),
      poseEstimate,
      quality,
      landmarks: d.landmarks.positions.map((p) => ({ x: p.x, y: p.y })),
      noseTipNormalized: {
        x: (nose.x - bbox.x) / Math.max(1, bbox.width),
        y: (nose.y - bbox.y) / Math.max(1, bbox.height),
      },
    };
  }

  // Fast landmark-only pass (no descriptor cost) for live liveness tracking
  const detections = await faceapi
    .detectAllFaces(video, detectorOptions)
    .withFaceLandmarks();

  if (!detections.length) return null;
  if (detections.length > 1) {
    return { faceCount: detections.length, multipleFaces: true };
  }

  const d = detections[0];
  const bbox: FaceBox = {
    x: d.detection.box.x,
    y: d.detection.box.y,
    width: d.detection.box.width,
    height: d.detection.box.height,
  };
  const leftEye = d.landmarks.getLeftEye();
  const rightEye = d.landmarks.getRightEye();
  const earLeft = computeEyeAspectRatio(leftEye);
  const earRight = computeEyeAspectRatio(rightEye);
  const nose = d.landmarks.getNose()[3] || d.landmarks.positions[30];
  const quality = analyzeFrameQuality(video, bbox);
  const poseEstimate = estimateHeadPose(d.landmarks, bbox);

  return {
    faceCount: 1,
    detectionScore: Number(d.detection.score.toFixed(3)),
    bbox,
    descriptor: [],
    earLeft: Number(earLeft.toFixed(4)),
    earRight: Number(earRight.toFixed(4)),
    earAvg: Number(((earLeft + earRight) / 2).toFixed(4)),
    poseEstimate,
    quality,
    landmarks: d.landmarks.positions.map((p) => ({ x: p.x, y: p.y })),
    noseTipNormalized: {
      x: (nose.x - bbox.x) / Math.max(1, bbox.width),
      y: (nose.y - bbox.y) / Math.max(1, bbox.height),
    },
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom <= 1e-12) return 0;
  return dot / denom;
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}
