import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../db/types';
import { desktop } from '../lib/desktop';
import { t } from '../i18n/i18n';
import { anglesFromMatrix, GestureDetector, type FaceSample } from '../lib/gesture';
import type { TurnAction } from '../lib/keys';

/** Keep the screen awake (Wake Lock API, plus the Electron power blocker on desktop). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && 'wakeLock' in navigator) {
          lock = await navigator.wakeLock.request('screen');
          if (!alive) lock.release().catch(() => {});
        }
      } catch { /* not supported / denied */ }
    };
    acquire();
    desktop?.setKeepAwake(true);
    const onVis = () => { if (document.visibilityState === 'visible') acquire(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
      desktop?.setKeepAwake(false);
    };
  }, [enabled]);
}

export type FaceStatus = 'off' | 'starting' | 'calibrating' | 'on' | 'error';

/**
 * Experimental face-gesture page turning. Runs MediaPipe Face Landmarker
 * entirely locally on the front camera; frames are never stored or sent.
 */
export function useFaceGesture(
  enabled: boolean,
  opts: Settings['faceGesture'],
  onAction: (a: TurnAction) => void,
  onSample?: (s: FaceSample) => void,
) {
  const [status, setStatus] = useState<FaceStatus>('off');
  const [error, setError] = useState<string | null>(null);
  const cb = useRef({ onAction, onSample });
  cb.current = { onAction, onSample };
  const detector = useRef(new GestureDetector(opts));
  detector.current.setOptions(opts);

  useEffect(() => {
    if (!enabled) { setStatus('off'); return; }
    let stopped = false;
    let stream: MediaStream | null = null;
    let landmarker: { close(): void; detectForVideo(v: HTMLVideoElement, t: number): any } | null = null;
    let timer = 0;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    detector.current.reset();
    setStatus('starting');
    setError(null);

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
        if (stopped) return;
        video.srcObject = stream;
        await video.play();
        const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
        const fileset = await FilesetResolver.forVisionTasks(new URL('./mediapipe/wasm', document.baseURI).href);
        const make = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: new URL('./models/face_landmarker.task', document.baseURI).href, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
        landmarker = await make('GPU').catch(() => make('CPU'));
        if (stopped) { landmarker.close(); return; }
        setStatus('calibrating');
        const tick = () => {
          if (stopped || !landmarker) return;
          if (video.readyState >= 2) {
            const res = landmarker.detectForVideo(video, performance.now());
            const m = res.facialTransformationMatrixes?.[0]?.data;
            const bs = res.faceBlendshapes?.[0]?.categories as { categoryName: string; score: number }[] | undefined;
            if (m && bs) {
              const { yaw, pitch } = anglesFromMatrix(m);
              const get = (n: string) => bs.find((c) => c.categoryName === n)?.score ?? 0;
              // the front camera is mirrored, flip yaw so "turn right" is positive
              const sample: FaceSample = { yaw: -yaw, pitch, jawOpen: get('jawOpen'), pucker: get('mouthPucker') };
              cb.current.onSample?.(sample);
              const action = detector.current.feed(sample, performance.now());
              if (detector.current.calibrated) setStatus('on');
              if (action) cb.current.onAction(action);
            }
          }
          timer = window.setTimeout(tick, 66);
        };
        tick();
      } catch (e) {
        if (stopped) return;
        const err = e as Error & { name?: string };
        setError(err.name === 'NotAllowedError' ? t('Camera access was denied.') : t('Face tracking unavailable: {msg}', { msg: err.message }));
        setStatus('error');
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      landmarker?.close();
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };
  }, [enabled]);

  return { status, error, recalibrate: () => detector.current.reset() };
}
