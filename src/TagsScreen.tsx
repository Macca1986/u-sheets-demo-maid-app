import { useEffect, useState } from "react";
import { toDataURL } from "qrcode";
import { statusLabel } from "./inventory.ts";
import type { LinenItem } from "./types.ts";

type TagsScreenProps = {
  items: LinenItem[];
  onUse: (id: string) => void;
};

export function TagsScreen({ items, onUse }: TagsScreenProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        items.map(async (item) => {
          const url = await toDataURL(item.id, {
            margin: 1,
            width: 280,
            color: { dark: "#1c1915", light: "#fffcf8" },
          });
          return [item.id, url] as const;
        }),
      );
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);

  return (
    <div className="screen">
      <div className="pad stack">
        <p className="lede">
          Open this tab on a laptop, then scan a code with your phone. Each code is the tag for one physical piece.
        </p>
        <ul className="tag-list">
          {items.map((item) => (
            <li key={item.id} className="tag-card">
              {urls[item.id] ? (
                <img src={urls[item.id]} width={112} height={112} alt={`QR code for ${item.id}`} />
              ) : (
                <div className="qr-fallback" />
              )}
              <div className="tag-copy">
                <strong>{item.type}</strong>
                <span className="mono">{item.id}</span>
                <span className="pill" data-status={item.status}>
                  {statusLabel(item.status)}
                </span>
                <button type="button" className="text-button" onClick={() => onUse(item.id)}>
                  Use tag
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
