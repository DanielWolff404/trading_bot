import { HistoryError } from "../ibkr/history-error";

export const maxAttempts = 5;
export const pacingHold = 610_000;

export function failurePolicy(error: unknown, attempts: number) {
  const broker = error instanceof HistoryError ? error : null;
  const code = broker?.code;
  const text = broker?.detail ?? (error instanceof Error ? error.message : "");
  const has = (...codes: number[]) => codes.includes(code ?? -1);
  // 162 wraps many HMDS responses. Only explicit rate limits pause other streams.
  const reason =
    has(420) ||
    /pac(?:ing|e violation)|rate limit|too many (?:historical )?requests|maximum.*requests|code 420\b/i.test(
      text,
    )
      ? "Pacing"
      : has(354, 10186) ||
          /permission|subscri|entitle|not authorized|code (354|10186)\b/i.test(
            text,
          )
        ? "Permission"
        : has(200, 321, 322) ||
            /invalid (?:request|contract|duration|bar|end|date)|no security definition|bad request|validation error/i.test(
              text,
            )
          ? "Invalid request"
          : has(165, 166) ||
              /empty response|no (?:historical |market )?data|data (?:is )?(?:not available|unavailable)|no historical (?:market )?data/i.test(
                text,
              )
            ? "No data"
            : /assert|unique constraint|invalid time/i.test(text)
              ? "Integrity"
              : /timeout|timed out/i.test(text)
                ? "Timeout"
                : code === 162 || /code 162\b/i.test(text)
                  ? "Unclassified HMDS"
                  : "Transport or storage";
  const globalHold = reason === "Pacing" ? pacingHold : 0;
  const terminal = ["Permission", "Invalid request", "Integrity"].includes(
    reason,
  );
  const defer = reason === "No data" && attempts >= 2;
  const state = terminal
    ? "blocked"
    : defer || attempts >= maxAttempts
      ? "deferred"
      : "retry";
  const delay = Math.max(
    globalHold,
    reason === "No data" ? pacingHold : 30000 * 2 ** attempts,
  );
  return {
    state,
    globalHold,
    delay,
    issue: code ? `IBKR ${code} · ${reason}` : reason,
  };
}
