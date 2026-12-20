/**
 * Google AI Studio free-tier daily quotas reset at midnight America/Los_Angeles
 * (Pacific Time). We persist a per-model cooldown until that reset instant so an
 * exhausted model is not retried on every single chat turn.
 */

const PACIFIC_TZ = "America/Los_Angeles";
const DHAKA_TZ = "Asia/Dhaka";
const DAY_MS = 86_400_000;

function pacificDateParts(nowMs: number): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(new Date(nowMs));
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
  return { year: value("year"), month: value("month"), day: value("day") };
}

function pacificOffsetMsAt(utcMs: number): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: PACIFIC_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
  const asIfUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour") % 24,
    value("minute"),
    value("second"),
  );
  return asIfUtc - utcMs; // negative for PST/PDT (e.g. -8h / -7h)
}

/** UTC epoch ms of the next midnight in Pacific Time after `nowMs`. */
export function getNextQuotaResetMs(nowMs: number = Date.now()): number {
  const { year, month, day } = pacificDateParts(nowMs);
  const nextDay = new Date(Date.UTC(year, month - 1, day) + DAY_MS);
  const ny = nextDay.getUTCFullYear();
  const nm = nextDay.getUTCMonth() + 1;
  const nd = nextDay.getUTCDate();
  const localMidnightAsIfUtc = Date.UTC(ny, nm - 1, nd, 0, 0, 0, 0);
  // Two-pass offset resolution handles DST transitions cleanly.
  let guess = localMidnightAsIfUtc - pacificOffsetMsAt(localMidnightAsIfUtc);
  guess = localMidnightAsIfUtc - pacificOffsetMsAt(guess);
  return guess;
}

export function getNextQuotaResetISO(nowMs: number = Date.now()): string {
  return new Date(getNextQuotaResetMs(nowMs)).toISOString();
}

/** "২০ ডিসে, ২:০০ PM (বাংলাদেশ সময়)" for UI notices. */
export function formatQuotaResetBn(untilISO: string): string {
  const date = new Date(untilISO);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const formatted = new Intl.DateTimeFormat("bn-BD", {
      timeZone: DHAKA_TZ,
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
    return `${formatted} (বাংলাদেশ সময়)`;
  } catch {
    return date.toISOString();
  }
}

export function isCooldownActive(untilISO: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!untilISO) return false;
  const until = Date.parse(untilISO);
  return Number.isFinite(until) && until > nowMs;
}
