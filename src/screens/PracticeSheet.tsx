import { useEffect, useState } from "react";
import { PRACTICE_ITEMS } from "../api/seed.ts";
import { tagImage } from "../features/scan/tagImage.ts";

export function PracticeSheet() {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const previous = document.title;
    document.title = "Uber Sheets practice sheet";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        PRACTICE_ITEMS.map(async (item) => [item.payload, await tagImage(item.payload)] as const),
      );
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="practice">
      <header className="practice-head">
        <p className="brand">Uber Sheets</p>
        <a className="text-button" href="#staff">
          Back to the app
        </a>
      </header>
      <h1>Practice set</h1>
      <p className="lede practice-lede">
        Seven loose king pieces, one complete set. On the phone, sign in as Warehouse, start a king set, and scan each code. Any order works. If a piece is already in a set, reset the sandbox from the sign-in screen.
      </p>
      <ol className="practice-grid">
        {PRACTICE_ITEMS.map((item, index) => (
          <li key={item.payload} className="practice-card">
            <p className="eyebrow">
              {index + 1} of {PRACTICE_ITEMS.length}
            </p>
            {urls[item.payload] ? <img className="qr-image" src={urls[item.payload]} alt="" /> : <div className="qr-fallback" />}
            <strong>{item.caption}</strong>
            <span className="mono">{item.payload}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
