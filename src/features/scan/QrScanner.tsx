import { useEffect, useRef, useState, type RefObject } from "react";
import { cameraErrorMessage, createDetector, readVideoFrame } from "../../decode.ts";

type QrScannerProps = {
  active: boolean;
  paused: boolean;
  onCode: (value: string) => void;
};

export function QrScanner({ active, paused, onCode }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  const { status, error } = useCamera(active, attempt, paused, videoRef, onCodeRef);

  if (!active) return null;

  return (
    <div className="finder-wrap">
      <div className={`finder ${status === "live" ? "is-live" : ""} ${paused ? "is-paused" : ""}`}>
        <video ref={videoRef} playsInline muted autoPlay />
        <div className="brackets" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        {status === "live" && !paused && <div className="scanline" aria-hidden="true" />}
        <p className="finder-caption">
          {status === "starting" && "Starting camera…"}
          {status === "live" && (paused ? "Code read" : "Hold the tag inside the frame")}
          {status === "error" && error}
        </p>
      </div>
      {status === "error" && (
        <button type="button" className="secondary" onClick={() => setAttempt((value) => value + 1)}>
          Try camera again
        </button>
      )}
    </div>
  );
}

function useCamera(
  enabled: boolean,
  attempt: number,
  paused: boolean,
  videoRef: RefObject<HTMLVideoElement | null>,
  onScanRef: RefObject<(code: string) => void>,
) {
  const [status, setStatus] = useState<"idle" | "starting" | "live" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [tracked, setTracked] = useState({ enabled, attempt });
  const pausedRef = useRef(paused);
  const ignoreUntilRef = useRef(0);
  const resumeDelayRef = useRef(false);

  if (tracked.enabled !== enabled || tracked.attempt !== attempt) {
    setTracked({ enabled, attempt });
    if (!enabled) {
      setStatus("idle");
      setError(null);
    } else if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setError("The camera needs a secure page. On a phone, open the https site.");
    } else {
      setStatus("starting");
      setError(null);
    }
  }

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      resumeDelayRef.current = true;
      return;
    }
    if (resumeDelayRef.current) {
      ignoreUntilRef.current = Date.now() + 900;
      resumeDelayRef.current = false;
    }
  }, [paused]);

  useEffect(() => {
    if (!enabled || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return;

    const videoEl = videoRef.current;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const detector = createDetector();

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (!videoEl) return;
        videoEl.srcObject = stream;
        videoEl.muted = true;
        videoEl.playsInline = true;
        await videoEl.play();
        if (cancelled) return;
        setStatus("live");

        const tick = async () => {
          if (cancelled) return;
          if (
            !pausedRef.current &&
            Date.now() >= ignoreUntilRef.current &&
            videoEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
          ) {
            const text = await readVideoFrame(videoEl, canvas, ctx, detector);
            if (text && !cancelled && !pausedRef.current && Date.now() >= ignoreUntilRef.current) {
              ignoreUntilRef.current = Date.now() + 1200;
              onScanRef.current(text);
            }
          }
          if (!cancelled) timer = window.setTimeout(tick, 200);
        };
        timer = window.setTimeout(tick, 300);
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setError(cameraErrorMessage(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoEl) videoEl.srcObject = null;
    };
  }, [attempt, enabled, onScanRef, videoRef]);

  return { status, error };
}
