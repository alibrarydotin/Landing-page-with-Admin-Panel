import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CameraOff,
  Maximize2,
  Moon,
  RefreshCw,
  ScanFace,
  Sun,
  SwitchCamera,
} from 'lucide-react';
import { useCamera } from '../context/CameraContext';
import type { EnrollmentPose } from '../types/attendance';
import type { FaceBox } from '../utils/faceEngine';

interface AttendanceWebcamCaptureProps {
  onVideoReady?: (video: HTMLVideoElement | null) => void;
  overlayBox?: FaceBox | null;
  overlayLandmarks?: Array<{ x: number; y: number }> | null;
  overlayLabel?: string;
  overlayTone?: 'ok' | 'warn' | 'error' | 'idle';
  autoStart?: boolean;
  aspectClass?: string;
  className?: string;
  showControls?: boolean;
  showScanGuide?: boolean;
  scanning?: boolean;
  progressPct?: number; // 0..100 for enrollment progress ring
  guidePose?: EnrollmentPose | null;
  guideText?: string;
  flashTick?: number; // increment to trigger emerald capture flash ring
  powerSaverPaused?: boolean;
  onResumeCamera?: () => void;
  onPauseCamera?: () => void;
  showStopButton?: boolean;
}

const JAW_RANGE = [0, 17];
const LEFT_EYE_RANGE = [36, 42];
const RIGHT_EYE_RANGE = [42, 48];
const NOSE_RANGE = [27, 36];
const LIPS_RANGE = [48, 60];

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  vw: number,
  start: number,
  end: number,
  closed = false,
  mirror = true
) {
  if (pts.length < end) return;
  ctx.beginPath();
  for (let i = start; i < end; i++) {
    const mx = mirror ? vw - pts[i].x : pts[i].x;
    const my = pts[i].y;
    if (i === start) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  if (closed) ctx.closePath();
  ctx.stroke();
}

export function AttendanceWebcamCapture({
  onVideoReady,
  overlayBox,
  overlayLandmarks,
  overlayLabel,
  overlayTone = 'idle',
  autoStart = true,
  aspectClass = 'w-full max-w-lg mx-auto aspect-[3/4] sm:aspect-[4/3] max-h-[52dvh]',
  className = '',
  showControls = false,
  showScanGuide = true,
  scanning = false,
  progressPct,
  guidePose = null,
  guideText,
  flashTick = 0,
  powerSaverPaused = false,
  onResumeCamera,
  onPauseCamera,
  showStopButton = false,
}: AttendanceWebcamCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const autoStartAttemptedRef = useRef(false);
  const [faceLightOn, setFaceLightOn] = useState(false);
  const {
    stream,
    status,
    permissionState,
    errorMessage,
    devices,
    facingMode,
    isActive,
    ensureStream,
    toggleFacingMode,
    stopStream,
    attachToVideo,
  } = useCamera();
  const isFrontCamera = facingMode !== 'environment';
  const hasMultipleCameras = devices.length > 1;

  // Only auto-start when the browser already reports persistent 'granted' permission
  // so opening Face Attendance never spams repeated "Allow Camera" popups.
  useEffect(() => {
    if (!autoStart) {
      autoStartAttemptedRef.current = false;
      return;
    }
    if (
      !autoStartAttemptedRef.current &&
      status === 'idle' &&
      permissionState === 'granted'
    ) {
      autoStartAttemptedRef.current = true;
      void ensureStream();
    }
  }, [autoStart, status, permissionState, ensureStream]);

  // Attach shared singleton stream to this <video> without stopping tracks on tab/modal switch
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    attachToVideo(el);
    onVideoReady?.(stream && isActive ? el : null);
  }, [stream, isActive, attachToVideo, onVideoReady]);

  // Draw crisp mirrored biometric face box + 68-point facial mesh overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, vw, vh);

    const stroke =
      overlayTone === 'ok'
        ? '#10B981'
        : overlayTone === 'warn'
        ? '#F59E0B'
        : overlayTone === 'error'
        ? '#EF4444'
        : '#FFFFFF';

    // Delicate, Apple-grade 68-point neural landmark mesh (subtle, non-distracting)
    if (overlayLandmarks && overlayLandmarks.length >= 68) {
      ctx.save();
      ctx.strokeStyle =
        overlayTone === 'ok'
          ? 'rgba(52, 211, 153, 0.36)'
          : overlayTone === 'error'
          ? 'rgba(248, 113, 113, 0.32)'
          : overlayTone === 'warn'
          ? 'rgba(251, 191, 36, 0.28)'
          : 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 0.9;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawPolyline(ctx, overlayLandmarks, vw, JAW_RANGE[0], JAW_RANGE[1], false, isFrontCamera);
      drawPolyline(ctx, overlayLandmarks, vw, LEFT_EYE_RANGE[0], LEFT_EYE_RANGE[1], true, isFrontCamera);
      drawPolyline(ctx, overlayLandmarks, vw, RIGHT_EYE_RANGE[0], RIGHT_EYE_RANGE[1], true, isFrontCamera);
      drawPolyline(ctx, overlayLandmarks, vw, NOSE_RANGE[0], NOSE_RANGE[1], false, isFrontCamera);
      drawPolyline(ctx, overlayLandmarks, vw, LIPS_RANGE[0], LIPS_RANGE[1], true, isFrontCamera);

      ctx.fillStyle =
        overlayTone === 'ok'
          ? 'rgba(110, 231, 183, 0.85)'
          : overlayTone === 'error'
          ? 'rgba(252, 165, 165, 0.8)'
          : overlayTone === 'warn'
          ? 'rgba(253, 230, 138, 0.8)'
          : 'rgba(255, 255, 255, 0.72)';
      for (let i = 0; i < overlayLandmarks.length; i += 2) {
        const mx = isFrontCamera ? vw - overlayLandmarks[i].x : overlayLandmarks[i].x;
        const my = overlayLandmarks[i].y;
        ctx.beginPath();
        ctx.arc(mx, my, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Only draw rectangular bounding box when the oval scan guide is disabled
    if (showScanGuide || !overlayBox) return;

    const mx = isFrontCamera ? vw - (overlayBox.x + overlayBox.width) : overlayBox.x;
    const my = overlayBox.y;
    const mw = overlayBox.width;
    const mh = overlayBox.height;

    const corner = Math.min(24, mw * 0.2, mh * 0.2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx, my + corner);
    ctx.lineTo(mx, my);
    ctx.lineTo(mx + corner, my);
    ctx.moveTo(mx + mw - corner, my);
    ctx.lineTo(mx + mw, my);
    ctx.lineTo(mx + mw, my + corner);
    ctx.moveTo(mx, my + mh - corner);
    ctx.lineTo(mx, my + mh);
    ctx.lineTo(mx + corner, my + mh);
    ctx.moveTo(mx + mw - corner, my + mh);
    ctx.lineTo(mx + mw, my + mh);
    ctx.lineTo(mx + mw, my + mh - corner);
    ctx.stroke();
  }, [overlayBox, overlayLandmarks, overlayTone, showScanGuide, isFrontCamera]);

  // SVG progress oval ring geometry (matches rx=118, ry=158 in 240x320 viewBox)
  const hasProgress = typeof progressPct === 'number' && progressPct >= 0;
  const ringPerimeter = 2 * Math.PI * Math.sqrt((118 ** 2 + 158 ** 2) / 2);
  const clampedPct = hasProgress ? Math.max(0, Math.min(100, progressPct!)) : 0;
  const dashOffset = ringPerimeter * (1 - clampedPct / 100);

  const bottomCueLabel = (() => {
    if (guideText) return guideText;
    if (guidePose === 'LEFT') return 'Turn Left';
    if (guidePose === 'RIGHT') return 'Turn Right';
    if (guidePose === 'UP') return 'Tilt Slightly Up';
    if (guidePose === 'CENTER_CLOSE') return 'Move Slightly Closer';
    return '';
  })();

  const handleStopClick = () => {
    if (onPauseCamera) {
      onPauseCamera();
    } else {
      stopStream();
    }
  };

  const handleResumeClick = () => {
    if (onResumeCamera) {
      onResumeCamera();
    } else {
      void ensureStream();
    }
  };

  return (
    <div
      className={`relative w-full max-w-full box-border overflow-hidden rounded-2xl bg-neutral-950 shadow-lg flex flex-col items-center justify-center text-center transition-all duration-300 ${
        faceLightOn && isActive
          ? 'border-2 border-white ring-4 ring-inset ring-white/95 shadow-[inset_0_0_48px_16px_rgba(255,255,255,0.72)]'
          : 'border border-[#3E2723]/30'
      } ${aspectClass} ${className}`}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`absolute inset-0 w-full h-full object-contain ${isFrontCamera ? 'scale-x-[-1]' : ''} ${
          faceLightOn && isActive ? 'brightness-110 contrast-[1.03]' : ''
        } transition-opacity duration-200 ${isActive ? 'opacity-100' : 'opacity-0'}`}
      />

      {/* Soft White Screen-Light Rim Boost for Low-Light Environments */}
      {faceLightOn && isActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_52px_18px_rgba(255,255,255,0.72)] z-[1]"
        />
      )}

      {/* Studio-Grade Biometric Viewfinder (Calm, Minimal, Zero Clutter) */}
      {isActive && showScanGuide && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-[2]">
          {/* Subtle outer viewfinder frame corners */}
          <div className="absolute inset-3 sm:inset-4 rounded-xl" aria-hidden="true">
            <span className="absolute left-0 top-0 h-4 w-4 rounded-tl-md border-l-[1.5px] border-t-[1.5px] border-white/40" />
            <span className="absolute right-0 top-0 h-4 w-4 rounded-tr-md border-r-[1.5px] border-t-[1.5px] border-white/40" />
            <span className="absolute left-0 bottom-0 h-4 w-4 rounded-bl-md border-l-[1.5px] border-b-[1.5px] border-white/40" />
            <span className="absolute right-0 bottom-0 h-4 w-4 rounded-br-md border-r-[1.5px] border-b-[1.5px] border-white/40" />
          </div>

          {/* Precision Still Oval Cutout with Soft Matte Vignette */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[52%] max-w-[165px] aspect-[3/4] max-h-[78%] rounded-[50%]"
            style={{
              boxShadow: faceLightOn
                ? '0 0 0 9999px rgba(255, 255, 255, 0.34)'
                : '0 0 0 9999px rgba(10, 7, 5, 0.56)',
            }}
          >
            {/* Soft breathing ambient outer halo (NO rotation!) */}
            <div
              className={`${scanning && !hasProgress ? 'oms-oval-breathe ' : ''}absolute -inset-[5px] rounded-[50%] transition-colors duration-300`}
              style={{
                border: `1.5px solid ${
                  overlayTone === 'ok'
                    ? 'rgba(16, 185, 129, 0.7)'
                    : overlayTone === 'error'
                    ? 'rgba(248, 113, 113, 0.55)'
                    : overlayTone === 'warn'
                    ? 'rgba(245, 158, 11, 0.65)'
                    : 'rgba(245, 196, 105, 0.55)'
                }`,
              }}
            />

            {/* Single Razor-Sharp Precision Oval Stroke */}
            <div
              className="absolute inset-0 rounded-[50%] transition-all duration-300"
              style={{
                border: `2.5px solid ${
                  overlayTone === 'ok'
                    ? '#10B981'
                    : overlayTone === 'error'
                    ? '#EF4444'
                    : overlayTone === 'warn'
                    ? '#F59E0B'
                    : hasProgress
                    ? 'rgba(255, 255, 255, 0.35)'
                    : 'rgba(255, 255, 255, 0.92)'
                }`,
                boxShadow:
                  overlayTone === 'ok'
                    ? '0 0 28px rgba(16, 185, 129, 0.45), inset 0 0 24px rgba(16, 185, 129, 0.14)'
                    : overlayTone === 'error'
                    ? '0 0 26px rgba(239, 68, 68, 0.4), inset 0 0 20px rgba(239, 68, 68, 0.12)'
                    : overlayTone === 'warn'
                    ? '0 0 24px rgba(245, 158, 11, 0.32)'
                    : '0 0 22px rgba(0, 0, 0, 0.35)',
              }}
            />

            {/* Smooth Clockwise Progress Stroke for Face Enrollment */}
            {hasProgress && (
              <svg
                viewBox="0 0 240 320"
                className="absolute -inset-[1px] h-[calc(100%+2px)] w-[calc(100%+2px)] overflow-visible"
                aria-hidden="true"
              >
                <ellipse
                  cx="120"
                  cy="160"
                  rx="118"
                  ry="158"
                  fill="none"
                  stroke={overlayTone === 'ok' ? '#10B981' : '#F5C469'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringPerimeter}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 120 160)"
                  style={{
                    filter:
                      overlayTone === 'ok'
                        ? 'drop-shadow(0 0 8px rgba(16,185,129,0.75))'
                        : 'drop-shadow(0 0 8px rgba(245,196,105,0.65))',
                  }}
                  className="transition-all duration-500 ease-out"
                />
              </svg>
            )}

            {/* Silky Glassmorphic Gradient Scan Sheen (no harsh bar!) */}
            {scanning && (
              <div className="absolute inset-[2px] overflow-hidden rounded-[50%]">
                <div
                  className="oms-scan-sweep absolute inset-0"
                  style={{
                    background:
                      overlayTone === 'ok'
                        ? 'linear-gradient(180deg, transparent 0%, transparent 42%, rgba(16, 185, 129, 0.22) 78%, rgba(110, 231, 183, 0.55) 96%, transparent 100%)'
                        : overlayTone === 'warn'
                        ? 'linear-gradient(180deg, transparent 0%, transparent 46%, rgba(245, 158, 11, 0.14) 80%, rgba(253, 230, 138, 0.4) 96%, transparent 100%)'
                        : overlayTone === 'error'
                        ? 'linear-gradient(180deg, transparent 0%, transparent 46%, rgba(239, 68, 68, 0.14) 80%, rgba(252, 165, 165, 0.38) 96%, transparent 100%)'
                        : 'linear-gradient(180deg, transparent 0%, transparent 44%, rgba(255, 255, 255, 0.12) 80%, rgba(255, 255, 255, 0.46) 96%, transparent 100%)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Top Overlay Row: Status Pill + Compact Top-Right Camera Controls */}
          <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1.5 z-10">
            <div className="min-w-0 flex-1 flex items-center">
              {overlayLabel ? (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#120C09]/80 px-2.5 py-1.5 text-[10.5px] sm:text-[11px] font-semibold tracking-wide text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      overlayTone === 'ok'
                        ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]'
                        : overlayTone === 'error'
                        ? 'bg-rose-400 shadow-[0_0_8px_#FB7185]'
                        : overlayTone === 'warn'
                        ? 'bg-amber-400 shadow-[0_0_8px_#FBBF24]'
                        : 'bg-white/80 animate-pulse'
                    }`}
                  />
                  <span className="truncate">{overlayLabel}</span>
                </div>
              ) : guidePose === 'FRONT' && scanning && !bottomCueLabel ? (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#120C09]/80 px-2.5 py-1.5 text-[10.5px] sm:text-[11px] font-semibold text-white/95 shadow-lg ring-1 ring-white/15 backdrop-blur-md">
                  <ScanFace className="h-3.5 w-3.5 shrink-0 text-[#F5C469]" />
                  <span className="truncate">Keep Face Centered</span>
                </div>
              ) : null}
            </div>

            {/* Compact Floating Top-Right Camera Control Pill */}
            <div className="pointer-events-auto shrink-0 inline-flex items-center gap-1 rounded-full bg-[#120C09]/80 p-0.5 sm:p-1 text-[10.5px] sm:text-[11px] font-semibold text-white/95 shadow-lg ring-1 ring-white/15 backdrop-blur-md">
              {hasMultipleCameras && (
                <button
                  type="button"
                  onClick={() => void toggleFacingMode()}
                  className="min-h-[32px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 font-semibold text-white transition cursor-pointer"
                  aria-label="Switch front or rear camera"
                  title="Switch front or rear camera"
                >
                  <SwitchCamera className="h-3.5 w-3.5 shrink-0 text-[#F5C469]" />
                  <span>{isFrontCamera ? 'Front' : 'Rear'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFaceLightOn((prev) => !prev)}
                aria-pressed={faceLightOn}
                aria-label="Toggle screen brightness boost for face lighting"
                title={faceLightOn ? 'Turn off Face Light boost' : 'Turn on Face Light screen boost'}
                className={`min-h-[32px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-full font-semibold transition cursor-pointer ${
                  faceLightOn
                    ? 'bg-amber-300 text-[#2C160C] shadow-[0_0_16px_rgba(252,211,77,0.85)]'
                    : 'bg-white/10 hover:bg-white/20 text-[#FBF6EE]'
                }`}
              >
                <Sun
                  className={`h-3.5 w-3.5 shrink-0 ${
                    faceLightOn
                      ? 'text-[#2C160C]'
                      : overlayTone === 'ok'
                      ? 'text-emerald-400'
                      : overlayTone === 'warn'
                      ? 'text-amber-300'
                      : 'text-[#F5C469]'
                  }`}
                />
                <span>{faceLightOn ? 'ON' : 'Light'}</span>
              </button>
              {showStopButton && (
                <button
                  type="button"
                  onClick={handleStopClick}
                  aria-label="Stop camera"
                  title="Stop camera to save battery & privacy"
                  className="min-h-[32px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-full bg-rose-500/85 hover:bg-rose-600 text-white font-semibold transition cursor-pointer"
                >
                  <CameraOff className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Stop</span>
                </button>
              )}
            </div>
          </div>

          {/* Sleek Centered Bottom Directional / Guidance Pill (never overlaps the face oval) */}
          {bottomCueLabel && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[92%] inline-flex items-center gap-1.5 rounded-full bg-[#120C09]/85 px-3.5 py-1.5 text-[11px] font-semibold text-white/95 shadow-lg ring-1 ring-white/20 backdrop-blur-md z-10">
              {guidePose === 'LEFT' && <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#F5C469]" />}
              {guidePose === 'UP' && <ArrowUp className="h-3.5 w-3.5 shrink-0 text-[#F5C469]" />}
              {guidePose === 'CENTER_CLOSE' && (
                <Maximize2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              )}
              <span className="truncate">{bottomCueLabel}</span>
              {guidePose === 'RIGHT' && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#F5C469]" />}
            </div>
          )}
        </div>
      )}

      {/* 68-Point Landmark Mesh & Face Bounding Box Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain z-[3]"
      />

      {/* Emerald Confirmation Flash Pulse on Capture / Match */}
      {flashTick > 0 && (
        <div
          key={flashTick}
          className="oms-capture-flash pointer-events-none absolute inset-0 rounded-2xl border-4 border-emerald-400 bg-emerald-400/20"
        />
      )}

      {!isActive && (
        <div className="relative z-[4] flex w-full max-w-full flex-col items-center justify-center p-4 sm:p-6 text-center text-[#FBF6EE]">
          {status === 'requesting' ? (
            <>
              <RefreshCw className="h-8 w-8 animate-spin text-[#D4A359] mb-3" />
              <p className="text-sm sm:text-base font-medium">Activating Admin PC Webcam…</p>
              <p className="mt-1 max-w-xs text-xs sm:text-sm text-[#FBF6EE]/70 break-words">
                Allow camera access once — it stays live inside Attendance and auto-turns off when you leave.
              </p>
            </>
          ) : status === 'error' ? (
            <>
              <AlertCircle className="h-9 w-9 text-rose-400 mb-3" />
              <p className="text-base sm:text-lg font-semibold text-rose-200">Camera Unavailable</p>
              <p className="mt-1 max-w-xs text-xs sm:text-sm text-[#FBF6EE]/80 break-words">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void ensureStream()}
                className="mt-4 inline-flex w-auto max-w-full items-center justify-center gap-2 rounded-xl bg-[#C98E40] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1F120C] hover:bg-[#D4A359] transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>Retry Camera</span>
              </button>
            </>
          ) : powerSaverPaused ? (
            <>
              <div className="mb-3 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-[#D4A359]/15 ring-1 ring-[#D4A359]/35">
                <Moon className="h-6 w-6 sm:h-7 sm:w-7 text-[#F5C469]" />
              </div>
              <p className="text-base sm:text-lg font-semibold text-white break-words">
                Camera Paused (Power Saver)
              </p>
              <p className="mt-1.5 max-w-xs text-xs sm:text-sm leading-relaxed text-[#FBF6EE]/70 break-words">
                Automatically paused to save battery &amp; privacy after inactivity or switching away.
              </p>
              <button
                type="button"
                onClick={handleResumeClick}
                className="mt-4 inline-flex w-auto max-w-full items-center justify-center gap-2 rounded-full bg-[#D4A359] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#1F120C] shadow-lg hover:bg-[#E2B770] active:scale-[0.98] transition cursor-pointer"
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span>Tap to Resume Camera</span>
              </button>
            </>
          ) : (
            <>
              <CameraOff className="h-9 w-9 text-[#D4A359]/80 mb-3" />
              <p className="text-base sm:text-lg font-semibold">Webcam Off</p>
              <p className="mt-1 max-w-xs text-xs sm:text-sm text-[#FBF6EE]/70 break-words">
                {permissionState === 'denied'
                  ? 'Camera permission is blocked. Allow it in your browser site settings, then retry.'
                  : 'Click Start Camera once and choose "Allow while visiting the site" so your browser won\'t ask again.'}
              </p>
              <button
                type="button"
                onClick={handleResumeClick}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#C98E40] px-4 py-2 text-xs font-semibold text-[#1F120C] hover:bg-[#D4A359] transition cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                Start Camera
              </button>
            </>
          )}
        </div>
      )}

      {showControls && isActive && (
        <div className="absolute bottom-3 right-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleStopClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-black/60 backdrop-blur-sm px-3 py-1.5 text-[11px] font-medium text-white hover:bg-black/80 transition cursor-pointer"
          >
            <CameraOff className="h-3.5 w-3.5" />
            Turn Off Camera
          </button>
        </div>
      )}
    </div>
  );
}
