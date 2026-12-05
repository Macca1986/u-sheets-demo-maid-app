import { useEffect, useState } from "react";
import { setPayload } from "../../domain/qr.ts";
import { tagImage } from "./tagImage.ts";

export function SetQr({ setId }: { setId: string }) {
  const payload = setPayload(setId);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    tagImage(payload).then((next) => {
      if (!cancelled) setUrl(next);
    });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  return (
    <figure className="tag-card">
      {url ? <img className="qr-image" src={url} alt="" /> : <div className="qr-fallback" />}
      <figcaption className="tag-copy">
        <strong>{payload.slice("US1:SET:".length)}</strong>
        <span className="mono">{payload}</span>
      </figcaption>
    </figure>
  );
}
