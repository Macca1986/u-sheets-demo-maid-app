import { useCallback, useState } from "react";
import type { ActionResponse } from "../domain/types.ts";
import { acknowledgeScan } from "../features/scan/feedback.ts";

export function useReport() {
  const [response, setResponse] = useState<ActionResponse | null>(null);
  const report = useCallback((next: ActionResponse) => {
    setResponse(next);
    acknowledgeScan(next.result === "applied");
  }, []);
  return [response, report] as const;
}
