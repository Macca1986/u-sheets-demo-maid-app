import jsQR from "jsqr";

type DetectedBarcode = { rawValue: string };

type BarcodeDetectorInstance = {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
};

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance;

export function normalizeCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/US-[A-Z]+-\d+/i);
  if (match) return match[0].toUpperCase();
  return trimmed;
}

export function createDetector(): BarcodeDetectorInstance | null {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

export async function readVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D | null,
  detector: BarcodeDetectorInstance | null,
): Promise<string | null> {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;

  if (detector) {
    try {
      const codes = await detector.detect(video);
      return codes[0]?.rawValue ?? null;
    } catch {
      return null;
    }
  }

  if (!ctx) return null;
  const scale = Math.min(1, 480 / video.videoWidth);
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(video, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const code = jsQR(image.data, width, height, { inversionAttempts: "attemptBoth" });
  return code?.data ?? null;
}

export async function readImageFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const detector = createDetector();
    if (detector) {
      try {
        const codes = await detector.detect(bitmap);
        if (codes[0]?.rawValue) return codes[0].rawValue;
      } catch {
        // Fall through to the software decoder.
      }
    }

    const scale = Math.min(1, 1200 / bitmap.width, 1200 / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height);
    return jsQR(image.data, width, height, { inversionAttempts: "attemptBoth" })?.data ?? null;
  } finally {
    bitmap.close();
  }
}

export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission is blocked. Allow it in the browser settings, or upload a photo of the tag.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera was found. Upload a photo, or use a demo tag below.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The camera is busy in another app. Close it and try again.";
  }
  if (name === "SecurityError") {
    return "The camera needs a secure page. On a phone, run npm run dev:phone and open the https link.";
  }
  return "The camera didn’t start. Upload a photo, or use a demo tag.";
}
