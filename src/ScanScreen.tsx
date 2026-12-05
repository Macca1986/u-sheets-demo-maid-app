import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from "react";
import { cameraErrorMessage, createDetector, readImageFile, readVideoFrame } from "./decode.ts";
import { statusLabel } from "./inventory.ts";
import type { LinenItem } from "./types.ts";

type ScanScreenProps = {
  items: LinenItem[];
  paused: boolean;
  onScan: (code: string) => void;
};

export function ScanScreen({ items, paused, onScan }: ScanScreenProps) {
  const [cameraOn, setCameraOn] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const { status, error } = useCamera(cameraOn, attempt, paused, videoRef, onScanRef);
  const secure = window.isSecureContext;

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setFileError(null);
    try {
      const raw = await readImageFile(file);
      if (!raw) {
        setFileError("No QR code found in that photo.");
        return;
      }
      onScan(raw);
    } catch {
      setFileError("That photo couldn’t be read. Try another image.");
    }
  }

  function onType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = String(data.get("code") ?? "");
    if (!code.trim()) return;
    onScan(code);
  }

  if (cameraOn) {
    return (
      <div className="screen scan-live">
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
            {status === "live" && (paused ? "Tag read" : "Hold the tag inside the frame")}
            {status === "error" && error}
          </p>
        </div>
        <div className="pad actions">
          {status === "error" && (
            <button type="button" className="primary" onClick={() => setAttempt((value) => value + 1)}>
              Try again
            </button>
          )}
          <button type="button" className="ghost" onClick={() => setCameraOn(false)}>
            Close camera
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          Scan the tag on the linen. You’ll see which piece it is, where it is, and the next thing to do with it.
        </p>
        <p className="quiet">500 king flats are in this building. Each one has its own tag.</p>
        {!secure && (
          <p className="banner">
            This page isn’t secure, so the camera will stay blocked. On a phone, run npm run dev:phone and open the https
            link.
          </p>
        )}
        <button type="button" className="primary" onClick={() => setCameraOn(true)}>
          Open camera
        </button>
        <label className="ghost file">
          Upload a photo
          <input type="file" accept="image/*" onChange={onFile} />
        </label>
        <form className="lookup" onSubmit={onType}>
          <label htmlFor="tag-code">Tag code</label>
          <div className="code-row">
            <input
              id="tag-code"
              name="code"
              placeholder="US-KF-000128"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
            <button type="submit">Look up</button>
          </div>
        </form>
        {fileError && <p className="banner">{fileError}</p>}
        <h2 className="section-title">Try a tag</h2>
        <ul className="item-list">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className="item-row" onClick={() => onScan(item.id)}>
                <span>
                  <strong>{item.type}</strong>
                  <span className="mono">{item.id}</span>
                </span>
                <span className="pill" data-status={item.status}>
                  {statusLabel(item.status)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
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
      setError(
        "The camera needs a secure page. Use localhost on this computer, or run npm run dev:phone and open the https link.",
      );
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
      ignoreUntilRef.current = Date.now() + 700;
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
