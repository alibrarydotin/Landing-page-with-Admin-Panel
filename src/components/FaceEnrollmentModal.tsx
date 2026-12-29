import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { AttendanceWebcamCapture } from './AttendanceWebcamCapture';
import { useCamera } from '../context/CameraContext';
import { attendanceFetch } from '../utils/attendanceApi';
import {
  cosineSimilarity,
  detectAndExtractFace,
  FACE_MODEL_NAME,
  type FaceBox,
  loadFaceModels,
} from '../utils/faceEngine';
import {
  saveFaceProfileToCloud,
  saveStaffToCloud,
} from '../utils/attendancePersistence';
import type { AttendanceEmployee, EnrollmentPose } from '../types/attendance';

interface CapturedSample {
  pose: EnrollmentPose;
  descriptor: number[];
  brightness: number;
  sharpness: number;
  previewDataUrl?: string;
}

const POSE_SEQUENCE: Array<{ pose: EnrollmentPose; title: string; instruction: string }> = [
  { pose: 'FRONT', title: 'Look Straight', instruction: 'Face the camera directly with neutral expression.' },
  { pose: 'LEFT', title: 'Turn Slightly Left', instruction: 'Turn your head gently to your left side.' },
  { pose: 'RIGHT', title: 'Turn Slightly Right', instruction: 'Turn your head gently to your right side.' },
  { pose: 'UP', title: 'Tilt Slightly Up', instruction: 'Lift your chin slightly while keeping eyes visible.' },
  { pose: 'FRONT', title: 'Natural Front #2', instruction: 'Return straight and blink naturally.' },
  { pose: 'CENTER_CLOSE', title: 'Move Slightly Closer', instruction: 'Lean slightly closer for a crisp final sample.' },
];

interface FaceEnrollmentModalProps {
  employee: AttendanceEmployee;
  targetSamples?: number;
  minSharpness?: number;
  minBrightness?: number;
  maxBrightness?: number;
  duplicateMaxCosine?: number;
  headerLabel?: string;
  customSubmit?: (
    collected: Array<{
      pose: EnrollmentPose;
      descriptor: number[];
      brightness: number;
      sharpness: number;
    }>
  ) => Promise<{ ok: boolean; error?: string; employee?: AttendanceEmployee }>;
  onClose: () => void;
  onEnrolled: (updated: AttendanceEmployee) => void;
  onCloudWarning?: (message: string) => void;
}

export function FaceEnrollmentModal({
  employee,
  targetSamples = 6,
  minSharpness = 12,
  minBrightness = 40,
  maxBrightness = 235,
  duplicateMaxCosine = 0.996,
  headerLabel,
  customSubmit,
  onClose,
  onEnrolled,
  onCloudWarning,
}: FaceEnrollmentModalProps) {
  const {
    captureThumbnail,
    isActive,
    devices,
    selectedDeviceId,
    defaultDeviceId,
    switchCamera,
    setDefaultCamera,
    refreshDevices,
  } = useCamera();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const runningRef = useRef(false);

  const [modelsReady, setModelsReady] = useState(false);
  const [phase, setPhase] = useState<'ready' | 'capturing' | 'saving' | 'done' | 'error'>('ready');
  const [statusMessage, setStatusMessage] = useState('Click Start Automatic Enrollment to begin.');
  const [samples, setSamples] = useState<CapturedSample[]>([]);
  const [overlayBox, setOverlayBox] = useState<FaceBox | null>(null);
  const [overlayLandmarks, setOverlayLandmarks] = useState<Array<{ x: number; y: number }> | null>(null);
  const [overlayTone, setOverlayTone] = useState<'ok' | 'warn' | 'error' | 'idle'>('idle');
  const [overlayLabel, setOverlayLabel] = useState('');
  const [flashTick, setFlashTick] = useState(0);
  const [refreshingCams, setRefreshingCams] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const effectiveSteps = POSE_SEQUENCE.slice(0, Math.max(5, Math.min(targetSamples, POSE_SEQUENCE.length)));
  const totalTarget = effectiveSteps.length;

  useEffect(() => {
    let cancelled = false;
    loadFaceModels((msg) => {
      if (!cancelled) setStatusMessage(msg);
    })
      .then(() => {
        if (!cancelled) {
          setModelsReady(true);
          setStatusMessage('AI Face Engine ready. Position only ' + employee.name + ' in frame.');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPhase('error');
          setErrorText(err instanceof Error ? err.message : 'Failed to load local face models.');
        }
      });
    return () => {
      cancelled = true;
      runningRef.current = false;
    };
  }, [employee.name]);

  const handleVideoReady = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
  }, []);

  const submitEnrollment = useCallback(
    async (collected: CapturedSample[]) => {
      setPhase('saving');
      setStatusMessage('Validating uniqueness & encrypting 128-D embeddings on server…');
      const payload = collected.map((s) => ({
        pose: s.pose,
        descriptor: s.descriptor,
        brightness: s.brightness,
        sharpness: s.sharpness,
      }));
      if (customSubmit) {
        const customRes = await customSubmit(payload);
        if (!customRes.ok) {
          setPhase('error');
          setErrorText(customRes.error || 'Server rejected face enrollment. Please try again.');
          return;
        }
        setPhase('done');
        setStatusMessage(
          `Saved ${collected.length} encrypted Admin Face embeddings. Password + Face unlock is now active.`
        );
        onEnrolled(customRes.employee || employee);
        return;
      }
      const res = await attendanceFetch<{
        ok: boolean;
        employee?: AttendanceEmployee;
        error?: string;
      }>(`/staff/${encodeURIComponent(employee.id)}/enroll`, {
        method: 'POST',
        body: { samples: payload },
      }).catch((err) => ({
        ok: false,
        status: 0,
        data: {
          ok: false,
          employee: undefined as AttendanceEmployee | undefined,
          error: err instanceof Error ? err.message : 'Network error contacting server.',
        },
      }));

      // If the server rejected validation strictly (400/403), show the exact error
      if (!res.ok && (res.status === 400 || res.status === 403 || res.status === 423)) {
        setPhase('error');
        setErrorText(res.data.error || 'Server rejected face enrollment. Please try again.');
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedEmp: AttendanceEmployee = {
        ...(res.ok && res.data.employee ? res.data.employee : employee),
        staffId: (res.ok && res.data.employee ? res.data.employee.employeeCode : employee.employeeCode).toUpperCase(),
        status: (res.ok && res.data.employee ? res.data.employee.active : employee.active) ? 'ACTIVE' : 'INACTIVE',
        faceEnrolled: true,
        isFaceEnrolled: true,
        enrolledSampleCount: collected.length,
        enrolledCount: collected.length,
        faceDescriptors: payload,
        enrollmentModel: FACE_MODEL_NAME,
        faceEnrolledAtIso: employee.faceEnrolledAtIso || nowIso,
        faceProfileUpdatedAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      // Persist 128-D face descriptors directly inside Firestore /staff/{staffId} (single source of truth)
      const [{ result: faceSave }, staffSave] = await Promise.all([
        saveFaceProfileToCloud({
          staffId: updatedEmp.id,
          employeeCode: updatedEmp.employeeCode,
          modelName: FACE_MODEL_NAME,
          samples: payload,
          enrolledAtIso: updatedEmp.faceEnrolledAtIso,
        }),
        saveStaffToCloud(updatedEmp),
      ]);

      const warnings: string[] = [];
      if (!faceSave.ok) {
        warnings.push(
          `Firestore write failed at ${faceSave.collectionPath} (${faceSave.errorCode || 'error'}: ${faceSave.errorMessage || 'rejected'}). Please retry while online.`
        );
      }
      if (!staffSave.ok) {
        warnings.push(
          `Firestore write failed at ${staffSave.collectionPath} (${staffSave.errorCode || 'error'}: ${staffSave.errorMessage || 'rejected'}). Please retry while online.`
        );
      }
      if (!res.ok) {
        warnings.push(
          `Server sync deferred (HTTP ${res.status || 'offline'}: ${res.data.error || 'instance cold-start'}). Saved directly to Firestore for automatic sync.`
        );
      }

      if (warnings.length > 0) {
        const joined = warnings.join(' ');
        onCloudWarning?.(joined);
        setPhase('done');
        setStatusMessage(
          `Processed ${collected.length} face sample(s) for ${employee.name}. ${joined}`
        );
        onEnrolled(updatedEmp);
        return;
      }

      setPhase('done');
      setStatusMessage(
        `Saved ${collected.length} facial embeddings for ${employee.name} directly to Firestore.`
      );
      onEnrolled(updatedEmp);
    },
    [customSubmit, employee, onEnrolled, onCloudWarning]
  );

  const startAutoEnrollment = useCallback(async () => {
    if (!modelsReady || runningRef.current) return;
    setSamples([]);
    setErrorText('');
    setRetryCount(0);
    setPhase('capturing');
    runningRef.current = true;

    const collected: CapturedSample[] = [];
    let retries = 0;

    while (runningRef.current && collected.length < totalTarget) {
      const video = videoRef.current;
      const step = effectiveSteps[collected.length];

      if (!video || video.readyState < 2) {
        setStatusMessage('Waiting for webcam stream…');
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }

      try {
        const result = await detectAndExtractFace(video, {
          useAccurateDetector: true,
          extractDescriptor: true,
        });

        if (!result) {
          retries++;
          setRetryCount(retries);
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayTone('warn');
          setOverlayLabel('No face');
          setStatusMessage(`${step.title}: No face detected. Look directly at the webcam.`);
          await new Promise((r) => setTimeout(r, 420));
          continue;
        }

        if ('multipleFaces' in result) {
          retries++;
          setRetryCount(retries);
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayTone('error');
          setOverlayLabel(`${result.faceCount} faces`);
          setStatusMessage(
            `Multiple faces detected (${result.faceCount}). Ensure ONLY ${employee.name} stands in front of the camera.`
          );
          await new Promise((r) => setTimeout(r, 550));
          continue;
        }

        setOverlayBox(result.bbox);
        setOverlayLandmarks(result.landmarks);

        // Lighting quality check
        if (result.quality.brightness < minBrightness) {
          retries++;
          setRetryCount(retries);
          setOverlayTone('warn');
          setOverlayLabel('Too dark');
          setStatusMessage('Poor lighting detected. Move to a brighter area or turn on a light.');
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        if (result.quality.brightness > maxBrightness) {
          retries++;
          setRetryCount(retries);
          setOverlayTone('warn');
          setOverlayLabel('Too bright');
          setStatusMessage('Overexposed lighting detected. Avoid direct backlight.');
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }

        // Sharpness / blur check
        if (result.quality.sharpness < minSharpness) {
          retries++;
          setRetryCount(retries);
          setOverlayTone('warn');
          setOverlayLabel('Blurry');
          setStatusMessage('Frame is blurry. Hold still briefly for a crisp capture.');
          await new Promise((r) => setTimeout(r, 420));
          continue;
        }

        // Face size check
        if (result.quality.faceAreaRatio < 0.045) {
          setOverlayTone('warn');
          setOverlayLabel('Move closer');
          setStatusMessage('Face is too far away. Move closer to the webcam.');
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }

        // Pose guidance (smooth & natural for real laptop/USB webcams)
        const currentPose = result.poseEstimate.pose;
        const poseMatches =
          step.pose === 'FRONT'
            ? Math.abs(result.poseEstimate.yawRatio) <= 0.16
            : step.pose === 'LEFT'
            ? result.poseEstimate.yawRatio >= 0.05
            : step.pose === 'RIGHT'
            ? result.poseEstimate.yawRatio <= -0.05
            : step.pose === 'UP'
            ? result.poseEstimate.pitchRatio <= 0.47
            : result.quality.faceAreaRatio >= 0.075;

        if (!poseMatches) {
          setOverlayTone('idle');
          setOverlayLabel(`Pose: ${currentPose}`);
          setStatusMessage(`Step ${collected.length + 1}/${totalTarget} — ${step.title}: ${step.instruction}`);
          await new Promise((r) => setTimeout(r, 380));
          continue;
        }

        // Reject duplicate / near-identical frames
        const isDuplicate = collected.some(
          (prev) => cosineSimilarity(prev.descriptor, result.descriptor) > duplicateMaxCosine
        );
        if (isDuplicate) {
          retries++;
          setRetryCount(retries);
          setOverlayTone('warn');
          setOverlayLabel('Duplicate');
          setStatusMessage('Frame too similar to previous sample. Adjust your head angle slightly.');
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }

        // Capture genuine high-quality sample!
        const thumb = captureThumbnail(video, 120, 0.65);
        const sample: CapturedSample = {
          pose: step.pose,
          descriptor: result.descriptor,
          brightness: result.quality.brightness,
          sharpness: result.quality.sharpness,
          previewDataUrl: thumb,
        };
        collected.push(sample);
        setSamples([...collected]);
        setFlashTick((t) => t + 1);
        setOverlayTone('ok');
        setOverlayLabel(`Captured ${collected.length}/${totalTarget}`);
        setStatusMessage(`Captured sample ${collected.length}/${totalTarget} (${step.title}).`);
        // Short natural pause so next frame reflects real movement
        await new Promise((r) => setTimeout(r, 650));
      } catch (err) {
        retries++;
        setRetryCount(retries);
        setStatusMessage(
          `Analyzing frame… (${err instanceof Error ? err.message : 'retrying'})`
        );
        await new Promise((r) => setTimeout(r, 450));
      }
    }

    runningRef.current = false;
    if (collected.length >= totalTarget) {
      await submitEnrollment(collected);
    }
  }, [
    captureThumbnail,
    duplicateMaxCosine,
    effectiveSteps,
    employee.name,
    maxBrightness,
    minBrightness,
    minSharpness,
    modelsReady,
    submitEnrollment,
    totalTarget,
  ]);

  const currentStep = effectiveSteps[Math.min(samples.length, totalTarget - 1)];
  const progressPct = Math.round((samples.length / totalTarget) * 100);

  const isCurrentDefault = Boolean(selectedDeviceId && selectedDeviceId === defaultDeviceId);

  const handleRefreshCameras = async () => {
    setRefreshingCams(true);
    try {
      await refreshDevices();
    } finally {
      setRefreshingCams(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#2C160C] px-6 py-4 text-[#FBF6EE]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A359]">
              {headerLabel || 'Automatic AI Face Enrollment'}
            </p>
            <h3 className="text-lg font-bold">
              {employee.name}{' '}
              <span className="text-sm font-normal text-[#FBF6EE]/70">({employee.employeeCode})</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              runningRef.current = false;
              onClose();
            }}
            className="rounded-xl p-2 text-[#FBF6EE]/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
            aria-label="Close enrollment modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Animated Webcam Feed with Oval Reticle, Laser Sweep, 68-Point Mesh & Directional Arrows */}
          <AttendanceWebcamCapture
            onVideoReady={handleVideoReady}
            overlayBox={overlayBox}
            overlayLandmarks={overlayLandmarks}
            overlayLabel={overlayLabel}
            overlayTone={overlayTone}
            aspectClass="aspect-[16/10]"
            scanning={phase === 'capturing'}
            progressPct={progressPct}
            guidePose={phase === 'capturing' && currentStep ? currentStep.pose : null}
            guideText={
              phase === 'capturing' && currentStep
                ? `Step ${samples.length + 1}/${totalTarget}: ${currentStep.instruction}`
                : phase === 'ready'
                ? 'Center your face inside the oval guide, then click Start.'
                : undefined
            }
            flashTick={flashTick}
          />

          {/* Camera Switcher & Set Default Bar (switch blurry built-in cam to external USB cam) */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#3E2723]/12 bg-[#FBF6EE] px-3 py-2">
            <Camera className="h-3.5 w-3.5 shrink-0 text-[#8B5E2E]" />
            <select
              value={selectedDeviceId}
              onChange={(e) => void switchCamera(e.target.value)}
              disabled={devices.length === 0 || phase === 'capturing' || phase === 'saving'}
              className="min-w-[160px] flex-1 rounded-lg border border-[#3E2723]/15 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#2C160C] focus:outline-none disabled:opacity-60"
              aria-label="Select webcam for enrollment"
            >
              {devices.length === 0 ? (
                <option value="">No cameras detected</option>
              ) : (
                devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.deviceId === defaultDeviceId ? `★ ${d.label} (Default)` : d.label}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={!selectedDeviceId || isCurrentDefault}
              onClick={() => setDefaultCamera(selectedDeviceId)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                isCurrentDefault
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-default'
                  : 'bg-[#2C160C] text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50'
              }`}
              title="Use this camera automatically every time Attendance opens"
            >
              <Star className={`h-3 w-3 ${isCurrentDefault ? 'fill-emerald-600 text-emerald-600' : 'text-[#D4A359]'}`} />
              {isCurrentDefault ? 'Default Saved' : 'Set as Default'}
            </button>

            <button
              type="button"
              onClick={() => void handleRefreshCameras()}
              disabled={refreshingCams}
              className="inline-flex items-center justify-center rounded-lg border border-[#3E2723]/15 bg-white p-1.5 text-[#3E2723] hover:bg-[#EFE5D8] transition cursor-pointer disabled:opacity-50"
              title="Refresh connected cameras"
              aria-label="Refresh connected cameras"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingCams ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Animated Step-by-Step Pose Checklist */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {effectiveSteps.map((s, idx) => {
              const done = idx < samples.length;
              const active = phase === 'capturing' && idx === samples.length;
              const shortLabel =
                s.pose === 'CENTER_CLOSE'
                  ? 'Closer'
                  : s.pose === 'FRONT'
                  ? idx === 0
                    ? 'Front'
                    : 'Front #2'
                  : s.pose === 'LEFT'
                  ? 'Left'
                  : s.pose === 'RIGHT'
                  ? 'Right'
                  : 'Tilt Up';
              return (
                <div
                  key={`${s.pose}-${idx}`}
                  className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[10px] font-bold transition-all duration-300 ${
                    done
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : active
                      ? 'border-[#C98E40] bg-[#C98E40]/15 text-[#2C160C] ring-2 ring-[#D4A359]/45 animate-pulse'
                      : 'border-[#3E2723]/10 bg-[#FBF6EE]/60 text-[#6D4C41]/75'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60 shrink-0" />
                  )}
                  <span className="truncate">{shortLabel}</span>
                </div>
              );
            })}
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-[#2C160C]">
              <span>
                {phase === 'capturing' && currentStep
                  ? `Step ${samples.length + 1}/${totalTarget}: ${currentStep.title}`
                  : phase === 'done'
                  ? 'Enrollment Complete'
                  : `Progress: ${samples.length}/${totalTarget} unique samples`}
              </span>
              <span className="text-[#8B5E2E] font-mono">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE5D8]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C98E40] to-[#6B1D3B] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Live feedback banner */}
          <div
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
              phase === 'done'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : phase === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-[#C98E40]/35 bg-[#FBF6EE] text-[#2C160C]'
            }`}
          >
            {phase === 'done' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : phase === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            ) : phase === 'saving' || phase === 'capturing' ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C98E40] mt-0.5" />
            ) : (
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#8B5E2E] mt-0.5" />
            )}
            <div className="flex-1">
              <p className="font-medium">{phase === 'error' ? errorText : statusMessage}</p>
              {phase === 'capturing' && retryCount > 0 && (
                <p className="mt-0.5 text-[11px] text-[#6D4C41]">
                  Auto-retries performed: {retryCount} (blurry/duplicate/multi-face frames are skipped automatically)
                </p>
              )}
            </div>
          </div>

          {/* Captured in-memory preview strip (never saved to database) */}
          {samples.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {samples.map((s, i) => (
                <div
                  key={`${s.pose}-${i}`}
                  className="relative shrink-0 overflow-hidden rounded-xl border border-emerald-500/40 bg-[#EFE5D8] w-16 h-16"
                >
                  {s.previewDataUrl && (
                    <img
                      src={s.previewDataUrl}
                      alt={`Sample ${i + 1}`}
                      className="h-full w-full object-cover scale-x-[-1]"
                    />
                  )}
                  <span className="absolute bottom-0 inset-x-0 bg-black/65 text-center text-[9px] font-semibold text-white py-0.5">
                    #{i + 1} {s.pose === 'CENTER_CLOSE' ? 'CLOSE' : s.pose}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Privacy note */}
          <p className="text-[11px] text-[#6D4C41]">
            Privacy: Only encrypted 128-dimensional numeric facial embeddings are saved on the server.
            The preview thumbnails above stay in browser memory only and are discarded when you close this window.
          </p>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                runningRef.current = false;
                onClose();
              }}
              className="rounded-xl border border-[#3E2723]/20 px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] transition cursor-pointer"
            >
              {phase === 'done' ? 'Done' : 'Cancel'}
            </button>
            {phase !== 'done' && (
              <button
                type="button"
                disabled={!modelsReady || !isActive || phase === 'capturing' || phase === 'saving'}
                onClick={() => void startAutoEnrollment()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2C160C] px-5 py-2.5 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
              >
                {phase === 'capturing' || phase === 'saving' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#D4A359]" />
                    {phase === 'saving' ? 'Encrypting & Saving…' : 'Auto-Capturing…'}
                  </>
                ) : (
                  'START FACE ENROLLMENT'
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
