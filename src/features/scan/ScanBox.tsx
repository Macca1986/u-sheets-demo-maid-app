import { useRef, useState, type FormEvent } from "react";
import { QrScanner } from "./QrScanner.tsx";

export function ScanBox({ prompt, onCode }: { prompt: string; onCode: (value: string) => void }) {
  const [cameraOn, setCameraOn] = useState(false);
  const lastRef = useRef<{ value: string; at: number } | null>(null);

  function submit(value: string) {
    const trimmed = value.trim();
    const now = Date.now();
    if (lastRef.current && lastRef.current.value === trimmed && now - lastRef.current.at < 2500) return;
    lastRef.current = { value: trimmed, at: now };
    onCode(trimmed);
  }

  function onType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    event.currentTarget.reset();
    submit(String(data.get("code") ?? ""));
  }

  return (
    <div className="stack">
      <p className="lede">{prompt}</p>
      {!cameraOn && (
        <button type="button" className="primary" onClick={() => setCameraOn(true)}>
          Open camera
        </button>
      )}
      <QrScanner active={cameraOn} paused={false} onCode={submit} />
      {cameraOn && (
        <button type="button" className="secondary" onClick={() => setCameraOn(false)}>
          Close camera
        </button>
      )}
      <form className="lookup" onSubmit={onType}>
        <span>Type a tag</span>
        <div className="code-row">
          <input name="code" aria-label="Tag code" autoCapitalize="characters" autoComplete="off" autoCorrect="off" placeholder="US1:…" />
          <button type="submit">Use</button>
        </div>
      </form>
    </div>
  );
}
