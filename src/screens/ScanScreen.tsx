import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { identify } from "../api/client.ts";
import type { QrKind, ResolveResponse } from "../domain/types.ts";
import { readImageFile } from "../decode.ts";
import { acknowledgeScan } from "../features/scan/feedback.ts";
import { QrScanner } from "../features/scan/QrScanner.tsx";

type ScanScreenProps = {
  initialCode: string | null;
  onConsumed: () => void;
};

export function ScanScreen({ initialCode, onConsumed }: ScanScreenProps) {
  const [cameraOn, setCameraOn] = useState(false);
  const [expectBag, setExpectBag] = useState(false);
  const [result, setResult] = useState<ResolveResponse | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const expectBagRef = useRef(expectBag);

  useEffect(() => {
    expectBagRef.current = expectBag;
  }, [expectBag]);

  const submit = useCallback((raw: string) => {
    const expected: QrKind | undefined = expectBagRef.current ? "BAG" : undefined;
    const response = identify(raw, expected);
    setResult(response);
    setCameraOn(false);
    acknowledgeScan(response.result === "resolved");
  }, []);

  useEffect(() => {
    if (!initialCode) return;
    onConsumed();
    submit(initialCode);
  }, [initialCode, onConsumed, submit]);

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
      submit(raw);
    } catch {
      setFileError("That photo couldn’t be read.");
    }
  }

  function onType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit(String(data.get("code") ?? ""));
  }

  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          {expectBag ? "Expecting a BAG tag." : "Identify any sandbox tag. This does not change inventory."}
        </p>
        <label className="check">
          <input type="checkbox" checked={expectBag} onChange={(event) => setExpectBag(event.target.checked)} />
          Expect a bag
        </label>
        {!cameraOn && (
          <button type="button" className="primary" onClick={() => setCameraOn(true)}>
            Open camera
          </button>
        )}
        <QrScanner active={cameraOn} paused={result !== null} onCode={submit} />
        {cameraOn && (
          <button type="button" className="secondary" onClick={() => setCameraOn(false)}>
            Close camera
          </button>
        )}
        <label className="secondary file">
          Upload a photo
          <input type="file" accept="image/*" onChange={onFile} />
        </label>
        <form className="lookup" onSubmit={onType}>
          <label htmlFor="tag-code">Tag code</label>
          <div className="code-row">
            <input
              id="tag-code"
              name="code"
              placeholder="US1:SET:SET-00287"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
            <button type="submit">Identify</button>
          </div>
        </form>
        {fileError && <p className="banner warn">{fileError}</p>}
        {result && <ResultCard result={result} onClear={() => setResult(null)} />}
      </div>
    </div>
  );
}

function ResultCard({ result, onClear }: { result: ResolveResponse; onClear: () => void }) {
  const ok = result.result === "resolved";
  return (
    <section className={ok ? "result ok" : "result bad"} aria-live="polite">
      <p className="eyebrow">{ok ? "Resolved" : "Rejected"}</p>
      {result.entity && (
        <>
          <p className="kind">{result.entity.kind}</p>
          <h2>{result.entity.title}</h2>
          <p className="mono">{result.entity.id}</p>
          <p className="pill">{result.entity.statusLabel}</p>
          <p>{result.entity.detail}</p>
        </>
      )}
      <p>{result.message}</p>
      <button type="button" className="secondary" onClick={onClear}>
        Scan another
      </button>
    </section>
  );
}
