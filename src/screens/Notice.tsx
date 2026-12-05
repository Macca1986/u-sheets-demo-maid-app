import type { ActionResponse } from "../domain/types.ts";

export function Notice({ response }: { response: ActionResponse | null }) {
  if (!response) return null;
  return <p className={response.result === "applied" ? "result ok" : "result bad"}>{response.message}</p>;
}
