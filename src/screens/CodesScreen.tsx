import { useEffect, useState } from "react";
import { SAMPLE_CODES } from "../api/seed.ts";
import { tagImage } from "../features/scan/tagImage.ts";

export function CodesScreen({ onIdentify }: { onIdentify: (payload: string) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        SAMPLE_CODES.map(async (code) => {
          return [code.payload, await tagImage(code.payload)] as const;
        }),
      );
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          One code at a time lives here. For a full king set, open the practice sheet on the laptop and scan it with the phone.
        </p>
        <a className="text-button" href="#practice">
          Open the practice sheet
        </a>
        <ul className="tag-list">
          {SAMPLE_CODES.map((code) => (
            <li key={code.payload} className="tag-card">
              {urls[code.payload] ? (
                <img className="qr-image" src={urls[code.payload]} alt="" />
              ) : (
                <div className="qr-fallback" />
              )}
              <div className="tag-copy">
                <strong>{code.caption}</strong>
                <span className="mono">{code.payload}</span>
                <button type="button" className="text-button" onClick={() => onIdentify(code.payload)}>
                  Identify
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
