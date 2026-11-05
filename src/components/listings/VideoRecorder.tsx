"use client";

/**
 * In-browser video recorder for Screen 3.
 *
 * Uses MediaRecorder with cross-browser MIME detection (WebM on desktop,
 * MP4 on iOS Safari). Enforces the 3-minute limit by auto-stopping.
 * Returns a File that can be validated and stored in CreateListingContext.
 */

import {
  Camera,
  Circle,
  FlipHorizontal,
  Stop,
  X,
} from "@phosphor-icons/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  blobToFile,
  detectRecorderSupport,
  requestCameraAccess,
  stopAllTracks,
  type RecorderSupport,
} from "@/lib/media-recorder";
import { MAX_VIDEO_SECONDS } from "@/lib/listing-video";

type RecorderState =
  | "initializing"
  | "ready"
  | "recording"
  | "stopped"
  | "error";

interface VideoRecorderProps {
  /** Called when the user accepts the recording. */
  onRecorded: (file: File, previewUrl: string, durationSeconds: number) => void;
  /** Called when the user cancels/closes the recorder. */
  onCancel: () => void;
}

export function VideoRecorder({ onRecorded, onCancel }: VideoRecorderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [support, setSupport] = useState<RecorderSupport | null>(null);
  const [state, setState] = useState<RecorderState>("initializing");
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [elapsed, setElapsed] = useState(0);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);

  // Detect support on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = detectRecorderSupport();
      setSupport(result);
      if (!result.supported) {
        setError(result.reason);
        setState("error");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Request camera when support is confirmed
  useEffect(() => {
    if (!support?.supported) return;

    let cancelled = false;

    async function init() {
      try {
        const stream = await requestCameraAccess(facingMode);
        if (cancelled) {
          stopAllTracks(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setState("ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Camera error");
        setState("error");
      }
    }

    void init();

    return () => {
      cancelled = true;
      stopAllTracks(streamRef.current);
      streamRef.current = null;
    };
  }, [support?.supported, facingMode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      stopAllTracks(streamRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const elapsedRef = useRef(0);
  const mimeType = support?.mimeType ?? null;

  const startRecording = useCallback(() => {
    if (!streamRef.current || !mimeType) return;

    chunksRef.current = [];
    elapsedRef.current = 0;
    setElapsed(0);

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }

      const file = blobToFile(chunksRef.current, mimeType);
      const url = URL.createObjectURL(file);
      setRecordedFile(file);
      setRecordedUrl(url);
      setRecordedDuration(elapsedRef.current);
      setState("stopped");

      // Stop camera after recording
      stopAllTracks(streamRef.current);
      streamRef.current = null;
    };

    recorder.start(1000); // Collect data every second
    setState("recording");

    // Timer for elapsed display + auto-stop at limit
    timerRef.current = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current >= MAX_VIDEO_SECONDS) {
        mediaRecorderRef.current?.stop();
      }
    }, 1000);
  }, [mimeType]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
  }, []);

  const retake = useCallback(() => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedFile(null);
    setRecordedUrl(null);
    setRecordedDuration(0);
    setElapsed(0);
    setState("initializing");

    // Re-request camera
    async function reinit() {
      try {
        const stream = await requestCameraAccess(facingMode);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setState("ready");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Camera error");
        setState("error");
      }
    }
    void reinit();
  }, [recordedUrl, facingMode]);

  const useRecording = useCallback(() => {
    if (recordedFile && recordedUrl) {
      onRecorded(recordedFile, recordedUrl, recordedDuration);
    }
  }, [recordedFile, recordedUrl, recordedDuration, onRecorded]);

  const flipCamera = useCallback(() => {
    setFacingMode((m) => (m === "user" ? "environment" : "user"));
  }, []);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  // Error state
  if (state === "error") {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-surface p-6 text-center">
        <Camera size={48} className="text-muted" />
        <p className="text-sm text-muted">{error}</p>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full bg-accent px-6 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          Upload a video instead
        </button>
      </div>
    );
  }

  // Preview recorded video
  if (state === "stopped" && recordedUrl) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="relative w-full max-w-[240px] overflow-hidden rounded-3xl bg-black shadow-xl">
          <video
            src={recordedUrl}
            controls
            playsInline
            className="aspect-[9/16] w-full object-cover"
          />
          <span className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium text-white">
            {formatTime(recordedDuration)}
          </span>
        </div>
        <div className="flex w-full max-w-[240px] gap-2">
          <button
            type="button"
            onClick={retake}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
          >
            Retake
          </button>
          <button
            type="button"
            onClick={useRecording}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Use video
          </button>
        </div>
      </div>
    );
  }

  // Camera viewfinder + controls
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-[240px] overflow-hidden rounded-3xl bg-black shadow-xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="aspect-[9/16] w-full object-cover"
        />

        {/* Close button */}
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close recorder"
          className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
        >
          <X size={20} weight="bold" />
        </button>

        {/* Flip camera */}
        <button
          type="button"
          onClick={flipCamera}
          aria-label="Flip camera"
          disabled={state === "recording"}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70 disabled:opacity-50"
        >
          <FlipHorizontal size={20} weight="bold" />
        </button>

        {/* Recording indicator */}
        {state === "recording" && (
          <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/70 px-3 py-1 backdrop-blur-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            <span className="text-sm font-medium tabular-nums text-white">
              {formatTime(elapsed)} / {formatTime(MAX_VIDEO_SECONDS)}
            </span>
          </div>
        )}

        {/* Record/Stop button */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
          {state === "ready" && (
            <button
              type="button"
              onClick={startRecording}
              aria-label="Start recording"
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-red-500 transition-transform hover:scale-105 active:scale-95"
            >
              <Circle size={24} weight="fill" className="text-white" />
            </button>
          )}
          {state === "recording" && (
            <button
              type="button"
              onClick={stopRecording}
              aria-label="Stop recording"
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-red-500 transition-transform hover:scale-105 active:scale-95"
            >
              <Stop size={24} weight="fill" className="text-white" />
            </button>
          )}
          {state === "initializing" && (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white/50 bg-black/30">
              <span className="text-xs text-white">Loading...</span>
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-muted">
        {state === "ready" && "Tap the red button to start recording"}
        {state === "recording" && "Recording... tap to stop"}
        {state === "initializing" && "Accessing camera..."}
      </p>
    </div>
  );
}
