import { toDataURL } from "qrcode";

export function tagImage(payload: string): Promise<string> {
  return toDataURL(payload, {
    errorCorrectionLevel: "H",
    margin: 4,
    width: 640,
    color: { dark: "#000000", light: "#ffffff" },
  });
}
