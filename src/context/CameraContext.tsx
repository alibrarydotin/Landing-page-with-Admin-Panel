import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'error';
export type CameraPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export type CameraFacingMode = 'user' | 'environment';

interface CameraContextValue {
  stream: MediaStream | null;
  status: CameraStatus;
  permissionState: CameraPermissionState;
  errorMessage: string;
  devices: CameraDeviceInfo[];
  selectedDeviceId: string;
  defaultDeviceId: string;
  defaultDeviceLabel: string;
  facingMode: CameraFacingMode;
  isActive: boolean;
  ensureStream: (preferredDeviceId?: string, overrideFacingMode?: CameraFacingMode) => Promise<MediaStream | null>;
  switchCamera: (deviceId: string) => Promise<MediaStream | null>;
  toggleFacingMode: () => Promise<MediaStream | null>;
  setDefaultCamera: (deviceId: string) => Promise<void>;
  clearDefaultCamera: () => void;
  stopStream: () => void;
  attachToVideo: (videoEl: HTMLVideoElement | null) => void;
  captureThumbnail: (videoEl: HTMLVideoElement | null, maxWidth?: number, quality?: number) => string | undefined;
  refreshDevices: () => Promise<void>;
}

const DEFAULT_CAMERA_ID_KEY = 'oms_attendance_default_camera_id';
const DEFAULT_CAMERA_LABEL_KEY = 'oms_attendance_default_camera_label';

const CameraContext = createContext<CameraContextValue | null>(null);

// Module-level singleton stream prevents repeated browser permission prompts
// across React remounts, tab switches, or enrollment modals while on the Attendance page.
let singletonStream: MediaStream | null = null;
let singletonDeviceId: string | null = null;
let inFlightStreamPromise: Promise<MediaStream> | null = null;
// Debounced teardown timer avoids killing camera during React 19 StrictMode dev double-mount
let unmountCleanupTimer: ReturnType<typeof setTimeout> | null = null;

function readStoredDefault(): { id: string; label: string } {
  try {
    return {
      id: localStorage.getItem(DEFAULT_CAMERA_ID_KEY)?.trim() || '',
      label: localStorage.getItem(DEFAULT_CAMERA_LABEL_KEY)?.trim() || '',
    };
  } catch {
    return { id: '', label: '' };
  }
}

function writeStoredDefault(id: string, label: string): void {
  try {
    if (id) {
      localStorage.setItem(DEFAULT_CAMERA_ID_KEY, id);
      localStorage.setItem(DEFAULT_CAMERA_LABEL_KEY, label);
    } else {
      localStorage.removeItem(DEFAULT_CAMERA_ID_KEY);
      localStorage.removeItem(DEFAULT_CAMERA_LABEL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function isStreamLive(stream: MediaStream | null): stream is MediaStream {
  if (!stream) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks.some((t) => t.readyState === 'live' && t.enabled);
}

function stopSingletonTracks(): void {
  if (singletonStream) {
    singletonStream.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    singletonStream = null;
    singletonDeviceId = null;
  }
}

function mapCameraError(err: unknown): { message: string; denied: boolean } {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(msg)) {
    return {
      message: 'Camera permission was denied. Click Allow Camera in your browser address bar, then retry.',
      denied: true,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: 'No webcam detected on this PC. Connect a USB/built-in camera and retry.',
      denied: false,
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      message: 'Webcam is currently busy in another app (Zoom/Meet/browser tab). Close that app and retry.',
      denied: false,
    };
  }
  if (name === 'OverconstrainedError') {
    return {
      message: 'Selected camera could not satisfy requested resolution. Falling back to default webcam.',
      denied: false,
    };
  }
  return {
    message: msg || 'Unable to access webcam. Verify HTTPS and browser camera permissions.',
    denied: false,
  };
}

export function CameraProvider({ children }: { children: React.ReactNode }) {
  const stored = useMemo(() => readStoredDefault(), []);
  const [stream, setStream] = useState<MediaStream | null>(() => (isStreamLive(singletonStream) ? singletonStream : null));
  const [status, setStatus] = useState<CameraStatus>(() => (isStreamLive(singletonStream) ? 'active' : 'idle'));
  const [permissionState, setPermissionState] = useState<CameraPermissionState>(() =>
    isStreamLive(singletonStream) ? 'granted' : 'unknown'
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(singletonDeviceId || stored.id || '');
  const [defaultDeviceId, setDefaultDeviceId] = useState<string>(stored.id);
  const [defaultDeviceLabel, setDefaultDeviceLabel] = useState<string>(stored.label);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('user');
  const mountedRef = useRef(true);

  const stopStream = useCallback(() => {
    stopSingletonTracks();
    if (mountedRef.current) {
      setStream(null);
      setStatus('idle');
      setErrorMessage('');
    }
  }, []);

  // Automatically turn off camera when leaving Attendance page OR closing/refreshing tab!
  useEffect(() => {
    mountedRef.current = true;
    if (unmountCleanupTimer) {
      clearTimeout(unmountCleanupTimer);
      unmountCleanupTimer = null;
    }

    const handlePageExit = () => {
      stopSingletonTracks();
    };
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      unmountCleanupTimer = setTimeout(() => {
        stopSingletonTracks();
        unmountCleanupTimer = null;
      }, 120);
    };
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Webcam ${idx + 1}`,
        }));
      if (mountedRef.current) {
        setDevices(videoInputs);
        // Keep saved default synced by label if browser regenerated deviceId
        const saved = readStoredDefault();
        if (saved.id && videoInputs.some((v) => v.deviceId === saved.id)) {
          setDefaultDeviceId(saved.id);
          const matched = videoInputs.find((v) => v.deviceId === saved.id);
          if (matched?.label && matched.label !== saved.label) {
            writeStoredDefault(saved.id, matched.label);
            setDefaultDeviceLabel(matched.label);
          }
        } else if (saved.label && videoInputs.some((v) => v.label === saved.label)) {
          const matched = videoInputs.find((v) => v.label === saved.label);
          if (matched) {
            writeStoredDefault(matched.deviceId, matched.label);
            setDefaultDeviceId(matched.deviceId);
          }
        }
        if (videoInputs.length > 0 && !selectedDeviceId) {
          setSelectedDeviceId(singletonDeviceId || saved.id || videoInputs[0].deviceId);
        }
      }
    } catch {
      // Ignore enumerate failures silently
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshDevices]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let cancelled = false;
    let permStatus: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((res) => {
        if (cancelled) return;
        permStatus = res;
        if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
          setPermissionState(res.state);
        }
        res.onchange = () => {
          if (!cancelled && (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt')) {
            setPermissionState(res.state);
          }
        };
      })
      .catch(() => {
        // Permissions query may reject inside iframes — rely on stream state
      });
    return () => {
      cancelled = true;
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const attachTrackEndedListener = useCallback((mediaStream: MediaStream) => {
    mediaStream.getVideoTracks().forEach((track) => {
      track.onended = () => {
        if (singletonStream === mediaStream && !isStreamLive(singletonStream)) {
          singletonStream = null;
          singletonDeviceId = null;
          if (mountedRef.current) {
            setStream(null);
            setStatus('idle');
            setErrorMessage('Camera disconnected. Reconnect the webcam or select another camera.');
          }
        }
      };
    });
  }, []);

  const ensureStream = useCallback(
    async (
      preferredDeviceId?: string,
      overrideFacingMode?: CameraFacingMode
    ): Promise<MediaStream | null> => {
      const saved = readStoredDefault();
      const targetFacing: CameraFacingMode = overrideFacingMode || facingMode || 'user';
      // When explicitly toggling front/rear camera, do not pin the old saved deviceId.
      const targetDevice = overrideFacingMode ? '' : preferredDeviceId || saved.id || '';

      // Reuse existing live stream immediately — zero repeated permission prompts!
      if (
        !overrideFacingMode &&
        isStreamLive(singletonStream) &&
        (!preferredDeviceId || singletonDeviceId === preferredDeviceId)
      ) {
        if (mountedRef.current) {
          setStream(singletonStream);
          setStatus('active');
          setPermissionState('granted');
          setErrorMessage('');
        }
        return singletonStream;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (mountedRef.current) {
          setStatus('error');
          setErrorMessage('This browser does not support webcam access (getUserMedia unavailable).');
        }
        return null;
      }

      if (inFlightStreamPromise) {
        try {
          const pendingStream = await inFlightStreamPromise;
          if (mountedRef.current) {
            setStream(pendingStream);
            setStatus('active');
            setPermissionState('granted');
            setErrorMessage('');
          }
          return pendingStream;
        } catch {
          return null;
        }
      }

      if (mountedRef.current) {
        setStatus('requesting');
        setErrorMessage('');
      }

      if (overrideFacingMode || (targetDevice && singletonStream && singletonDeviceId !== targetDevice)) {
        stopSingletonTracks();
      }

      const request = async (): Promise<MediaStream> => {
        const videoConstraints: MediaTrackConstraints = targetDevice
          ? { deviceId: { exact: targetDevice }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { facingMode: { ideal: targetFacing }, width: { ideal: 640 }, height: { ideal: 480 } };
        try {
          return await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
        } catch (err) {
          // Graceful fallback if saved default camera was unplugged or rejected resolution constraints
          if (
            err instanceof Error &&
            (err.name === 'OverconstrainedError' ||
              err.name === 'NotFoundError' ||
              err.name === 'DevicesNotFoundError' ||
              err.name === 'ConstraintNotSatisfiedError')
          ) {
            return await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: targetFacing } },
              audio: false,
            }).catch(() =>
              navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
              }).catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }))
            );
          }
          throw err;
        }
      };

      inFlightStreamPromise = request();
      try {
        const nextStream = await inFlightStreamPromise;
        if (!mountedRef.current) {
          nextStream.getTracks().forEach((t) => {
            try {
              t.onended = null;
              t.stop();
            } catch {
              // ignore
            }
          });
          return null;
        }
        singletonStream = nextStream;
        const activeTrack = nextStream.getVideoTracks()[0];
        const trackSettings = activeTrack?.getSettings?.();
        const actualDeviceId = trackSettings?.deviceId || targetDevice || '';
        const actualFacing =
          trackSettings?.facingMode === 'environment'
            ? 'environment'
            : trackSettings?.facingMode === 'user'
            ? 'user'
            : targetFacing;
        singletonDeviceId = actualDeviceId || null;
        attachTrackEndedListener(nextStream);
        setStream(nextStream);
        setStatus('active');
        setPermissionState('granted');
        setErrorMessage('');
        setFacingMode(actualFacing);
        if (actualDeviceId) setSelectedDeviceId(actualDeviceId);
        void refreshDevices();
        return nextStream;
      } catch (err) {
        const mapped = mapCameraError(err);
        if (mountedRef.current) {
          setStatus('error');
          setErrorMessage(mapped.message);
          if (mapped.denied) setPermissionState('denied');
        }
        return null;
      } finally {
        inFlightStreamPromise = null;
      }
    },
    [attachTrackEndedListener, facingMode, refreshDevices]
  );

  const switchCamera = useCallback(
    async (deviceId: string): Promise<MediaStream | null> => {
      if (!deviceId) return ensureStream();
      setSelectedDeviceId(deviceId);
      if (isStreamLive(singletonStream) && singletonDeviceId === deviceId) {
        return singletonStream;
      }
      return ensureStream(deviceId);
    },
    [ensureStream]
  );

  const toggleFacingMode = useCallback(async (): Promise<MediaStream | null> => {
    const nextMode: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    return ensureStream(undefined, nextMode);
  }, [ensureStream, facingMode]);

  const setDefaultCamera = useCallback(
    async (deviceId: string) => {
      if (!deviceId) return;
      const found = devices.find((d) => d.deviceId === deviceId);
      const label = found?.label || 'Saved Default Camera';
      writeStoredDefault(deviceId, label);
      setDefaultDeviceId(deviceId);
      setDefaultDeviceLabel(label);
      setSelectedDeviceId(deviceId);
      if (singletonDeviceId !== deviceId) {
        await ensureStream(deviceId);
      }
    },
    [devices, ensureStream]
  );

  const clearDefaultCamera = useCallback(() => {
    writeStoredDefault('', '');
    setDefaultDeviceId('');
    setDefaultDeviceLabel('');
  }, []);

  const attachToVideo = useCallback((videoEl: HTMLVideoElement | null) => {
    if (!videoEl) return;
    if (!isStreamLive(singletonStream)) {
      if (videoEl.srcObject !== null) {
        videoEl.srcObject = null;
      }
      return;
    }
    if (videoEl.srcObject !== singletonStream) {
      videoEl.srcObject = singletonStream;
    }
    videoEl.muted = true;
    videoEl.playsInline = true;
    if (videoEl.paused) {
      videoEl.play().catch(() => {
        // Ignore transient autoplay rejection before metadata arrives
      });
    }
  }, []);

  const captureThumbnail = useCallback(
    (videoEl: HTMLVideoElement | null, maxWidth = 280, quality = 0.7): string | undefined => {
      if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
        return undefined;
      }
      const scale = Math.min(1, maxWidth / videoEl.videoWidth);
      const w = Math.max(1, Math.round(videoEl.videoWidth * scale));
      const h = Math.max(1, Math.round(videoEl.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(videoEl, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    },
    []
  );

  const value = useMemo<CameraContextValue>(
    () => ({
      stream,
      status,
      permissionState,
      errorMessage,
      devices,
      selectedDeviceId,
      defaultDeviceId,
      defaultDeviceLabel,
      facingMode,
      isActive: status === 'active' && isStreamLive(stream),
      ensureStream,
      switchCamera,
      toggleFacingMode,
      setDefaultCamera,
      clearDefaultCamera,
      stopStream,
      attachToVideo,
      captureThumbnail,
      refreshDevices,
    }),
    [
      stream,
      status,
      permissionState,
      errorMessage,
      devices,
      selectedDeviceId,
      defaultDeviceId,
      defaultDeviceLabel,
      facingMode,
      ensureStream,
      switchCamera,
      toggleFacingMode,
      setDefaultCamera,
      clearDefaultCamera,
      stopStream,
      attachToVideo,
      captureThumbnail,
      refreshDevices,
    ]
  );

  return <CameraContext.Provider value={value}>{children}</CameraContext.Provider>;
}

export function useCamera(): CameraContextValue {
  const ctx = useContext(CameraContext);
  if (!ctx) {
    throw new Error('useCamera must be used inside a CameraProvider');
  }
  return ctx;
}
