import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, AlertCircle, CheckCircle2, Copy, Check } from 'lucide-react';

interface AttendanceWebcamCaptureProps {
  onCapture: (dataUrl: string) => void;
  capturedPreview?: string | null;
  onRetake?: () => void;
  label?: string;
  autoStart?: boolean;
  disabled?: boolean;
}

export function AttendanceWebcamCapture({
  onCapture,
  capturedPreview,
  onRetake,
  label = 'Live Admin PC Webcam Capture',
  autoStart = true,
  disabled = false,
}: AttendanceWebcamCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [errorHint, setErrorHint] = useState<string>('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === 'videoinput');
      setDevices(cams);
      if (!selectedDeviceId && cams[0]?.deviceId) {
        setSelectedDeviceId(cams[0].deviceId);
      }
    } catch {
      // ignore enumeration errors
    }
  }, [selectedDeviceId]);

  const startCamera = useCallback(
    async (explicitDeviceId?: string) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setErrorMessage('Webcam API is unavailable in this browser.');
        setErrorHint('Open this Admin Panel in Chrome or Edge over HTTPS on the registered PC.');
        return;
      }

      stopCamera();
      setCameraState('starting');
      setErrorMessage('');
      setErrorHint('');

      const targetDeviceId = explicitDeviceId ?? selectedDeviceId;
      const primaryConstraints: MediaStreamConstraints = targetDeviceId
        ? {
            video: {
              deviceId: { exact: targetDeviceId },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          }
        : {
            video: {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          };

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
      } catch (firstErr) {
        // Desktop USB cameras often reject facingMode/resolution constraints; retry plain video
        if (
          firstErr instanceof DOMException &&
          (firstErr.name === 'OverconstrainedError' || firstErr.name === 'ConstraintNotSatisfiedError')
        ) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } catch (fallbackErr) {
            firstErr = fallbackErr;
          }
        }

        if (!stream) {
          const errName = firstErr instanceof Error ? firstErr.name : '';
          const rawMsg = firstErr instanceof Error ? firstErr.message : '';
          const isPolicyBlocked = /permissions policy|disallowed by policy|feature policy/i.test(rawMsg);

          setCameraState('error');
          if (isPolicyBlocked || (errName === 'NotAllowedError' && isInIframe)) {
            setErrorMessage(
              'Camera access was blocked by the browser or embedded preview frame.'
            );
            setErrorHint(
              'Reload the preview after allowing camera permission, OR open this Admin Console directly in a new Chrome/Edge tab using the URL below and click Allow.'
            );
          } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            setErrorMessage(
              'Camera permission denied. Allow webcam access on this Admin PC.'
            );
            setErrorHint(
              'Click the camera/site-settings icon in the left side of your browser address bar, set Camera to Allow, then click Retry Camera.'
            );
          } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            setErrorMessage('No webcam detected on this computer.');
            setErrorHint('Connect a USB webcam or enable the built-in camera, then click Retry Camera.');
          } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
            setErrorMessage('Webcam is currently busy in another app or tab.');
            setErrorHint('Close Zoom, Teams, WhatsApp Desktop, or another tab using the camera and retry.');
          } else {
            setErrorMessage('Unable to access the webcam.');
            setErrorHint(rawMsg || 'Verify a camera is connected and allowed in browser settings.');
          }
          return;
        }
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('active');
      void refreshDevices();
    },
    [isInIframe, refreshDevices, selectedDeviceId, stopCamera]
  );

  useEffect(() => {
    if (autoStart && !capturedPreview && !disabled) {
      void startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [autoStart, capturedPreview, disabled, startCamera, stopCamera]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setCameraState('idle');
    onCapture(dataUrl);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-label-md text-light-on-surface flex items-center gap-1.5">
          <Camera className="w-4 h-4 text-light-primary" />
          {label}
        </span>
        <div className="flex items-center gap-2">
          {!capturedPreview && devices.length > 1 && (
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedDeviceId(nextId);
                void startCamera(nextId);
              }}
              aria-label="Select webcam"
              className="text-[11px] px-2 py-1 rounded-md border border-light-outline-variant bg-white text-light-on-surface max-w-[180px]"
            >
              {devices.map((cam, idx) => (
                <option key={cam.deviceId || idx} value={cam.deviceId}>
                  {cam.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          )}
          {!capturedPreview && cameraState === 'active' && (
            <span className="text-[11px] font-medium text-[#1E6B43]">Live stream active</span>
          )}
        </div>
      </div>

      <div className="relative w-full aspect-[4/3] max-w-md mx-auto rounded-xl overflow-hidden bg-[#1E130D] border border-light-outline-variant/60 shadow-inner">
        {capturedPreview ? (
          <>
            <img
              src={capturedPreview}
              alt="Captured live attendance frame"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1E6B43] text-white text-xs font-medium shadow">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Fresh live frame captured
            </div>
          </>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            {/* Oval Face Positioning Guide */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div className="w-[46%] h-[68%] rounded-full border-2 border-dashed border-[#F7E6CA]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
                <span className="mt-2 px-2.5 py-0.5 rounded bg-black/55 text-[#FFF8F0] text-[11px] font-medium">
                  Align face inside guide · Good lighting
                </span>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#1E130D]/90 text-[#FFF8F0] text-sm">
                Starting Admin PC webcam…
              </div>
            )}

            {cameraState === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#1E130D]/95 text-[#FFF8F0] p-4 text-center">
                <Camera className="w-9 h-9 text-[#D7A16B]" />
                <p className="text-xs text-[#E8D5C4]">
                  Camera is off. Click below to start live capture.
                </p>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void startCamera()}
                  className="px-4 py-2 rounded-lg bg-[#D7A16B] text-[#2B1408] text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-50"
                >
                  Open Live Camera
                </button>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#2A1111] text-[#FFE8E8] p-4 text-center">
                <AlertCircle className="w-7 h-7 text-[#F2A6A6] shrink-0" />
                <p className="text-xs font-semibold leading-snug">{errorMessage}</p>
                {errorHint && (
                  <p className="text-[11px] text-[#F7D7D7]/90 leading-relaxed max-w-xs">
                    {errorHint}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer"
                  >
                    Retry Camera
                  </button>
                  {isInIframe && (
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D7A16B] text-[#2B1408] text-xs font-semibold cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'URL Copied' : 'Copy Direct Tab URL'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <div className="flex items-center justify-center gap-2.5">
        {capturedPreview ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onRetake?.();
              void startCamera();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-light-outline-variant bg-white text-light-on-surface text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retake Live Photo
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || cameraState !== 'active'}
            onClick={handleCaptureFrame}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold shadow-sm hover:bg-light-primary-container cursor-pointer disabled:opacity-45"
          >
            <Camera className="w-4 h-4" />
            Capture Live Photo
          </button>
        )}
      </div>
      <p className="text-[11px] text-center text-light-on-surface-variant">
        Direct live camera frame only — gallery/file uploads are disabled for attendance verification.
      </p>
    </div>
  );
}
