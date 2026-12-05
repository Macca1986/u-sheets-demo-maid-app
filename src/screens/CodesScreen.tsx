import { useEffect, useState } from "react";
import { toDataURL } from "qrcode";
import { SAMPLE_CODES } from "../api/seed.ts";

export function CodesScreen({ onIdentify }: { onIdentify: (payload: string) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        SAMPLE_CODES.map(async (code) => {
          const url = await toDataURL(code.payload, {
            margin: 1,
            width: 280,
            color: { dark: "#0b1f33", light: "#ffffff" },
          });
          return [code.payload, url] as const;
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
        <p className="lede">Open this tab on a computer and scan a code with the phone. Or identify it on this device.</p>
        <ul className="tag-list">
          {SAMPLE_CODES.map((code) => (
            <li key={code.payload} className="tag-card">
              {urls[code.payload] ? (
                <img src={urls[code.payload]} width={96} height={96} alt="" />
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
