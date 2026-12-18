const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export const BN_WEEKDAYS = [
  "রবিবার",
  "সোমবার",
  "মঙ্গলবার",
  "বুধবার",
  "বৃহস্পতিবার",
  "শুক্রবার",
  "শনিবার",
] as const;

export const BN_WEEKDAYS_SHORT = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"] as const;

export const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
] as const;

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function normalizeDigits(value: string): string {
  return value
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local calendar date -> YYYY-MM-DD */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function parseISODate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function isValidISODate(iso: string | undefined | null): iso is string {
  return typeof iso === "string" && parseISODate(iso) !== null;
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  if (!date) throw new Error(`Invalid ISO date: ${iso}`);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Calendar-day difference: b - a (independent of time zones/DST). */
export function diffDaysISO(a: string, b: string): number {
  const da = parseISODate(a);
  const db = parseISODate(b);
  if (!da || !db) return NaN;
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

/** JS weekday index: 0 = Sunday ... 6 = Saturday. */
export function weekdayOfISO(iso: string): number {
  const date = parseISODate(iso);
  if (!date) return -1;
  return date.getDay();
}

export function formatShortDate(iso: string): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  const day = toBanglaDigits(date.getDate());
  const month = BN_MONTHS[date.getMonth()];
  return `${day} ${month}`;
}

export function formatWeekdayDate(iso: string, includeWeekday = true): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  const day = toBanglaDigits(date.getDate());
  const month = BN_MONTHS[date.getMonth()];
  const year = toBanglaDigits(date.getFullYear());
  if (!includeWeekday) return `${day} ${month} ${year}`;
  return `${BN_WEEKDAYS[date.getDay()]}, ${day} ${month} ${year}`;
}

const BN_MONTH_ALIASES: Record<string, number> = {
  জানুয়ারি: 0,
  জানুয়ারি: 0,
  ফেব্রুয়ারি: 1,
  ফেব্রুয়ারি: 1,
  ফেব্রুয়ারী: 1,
  ফেব্রুয়ারী: 1,
  মার্চ: 2,
  এপ্রিল: 3,
  মে: 4,
  জুন: 5,
  জুলাই: 6,
  আগস্ট: 7,
  আগষ্ট: 7,
  সেপ্টেম্বর: 8,
  সেপ্টেম্বার: 8,
  অক্টোবর: 9,
  নভেম্বর: 10,
  ডিসেম্বর: 11,
};

const EN_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function makeISO(year: number, monthIndex: number, day: number): string | null {
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const d = new Date(year, monthIndex, day, 12, 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== monthIndex || d.getDate() !== day) return null;
  return toISODate(d);
}

/**
 * Best-effort deterministic parser for exam dates written in Bangla/English text.
 * Returns YYYY-MM-DD or null.
 */
export function parseFlexibleDate(rawText: string, today: string): string | null {
  const text = normalizeDigits(rawText);
  if (!text) return null;

  // ISO: 2027-02-18
  const iso = /(20\d{2})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (iso) {
    const result = makeISO(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (result) return result;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/.exec(text);
  if (dmy) {
    const result = makeISO(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    if (result) return result;
  }

  // Bangla month name: 18 ফেব্রুয়ারি 2027 / 18 ফেব্রুয়ারি
  const words = text.split(/[\s,]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    let monthIndex = BN_MONTH_ALIASES[word];
    if (monthIndex === undefined) {
      const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
      monthIndex = EN_MONTHS.indexOf(cleaned);
    }
    if (monthIndex !== undefined && monthIndex >= 0) {
      const dayMatch = i > 0 ? /^(\d{1,2})(?:st|nd|rd|th)?$/i.exec(words[i - 1]) : null;
      let yearMatch: RegExpExecArray | null = null;
      for (let j = i + 1; j < Math.min(words.length, i + 3); j++) {
        const ym = /^(20\d{2})$/.exec(words[j]);
        if (ym) {
          yearMatch = ym;
          break;
        }
      }
      if (dayMatch) {
        const day = Number(dayMatch[1]);
        const todayYear = Number(today.slice(0, 4));
        const todayMonth = Number(today.slice(5, 7)) - 1;
        let year = yearMatch ? Number(yearMatch[1]) : todayYear;
        if (!yearMatch && monthIndex < todayMonth) year += 1;
        const result = makeISO(year, monthIndex, day);
        if (result) return result;
      }
    }
  }

  return null;
}

const WEEKDAY_PATTERNS: Array<{ day: number; pattern: RegExp }> = [
  { day: 0, pattern: /রবিবার|রোববার/ },
  { day: 1, pattern: /সোমবার/ },
  { day: 2, pattern: /মঙ্গলবার/ },
  { day: 3, pattern: /বুধবার/ },
  { day: 4, pattern: /বৃহস্পতিবার/ },
  { day: 5, pattern: /শুক্রবার/ },
  { day: 6, pattern: /শনিবার/ },
];

/** Detects "শুক্রবারে বিশ্রাম দরকার" / "Friday off" style sentences. */
export function parseWeeklyOffDaysFromText(rawText: string): number[] {
  if (!/বিশ্রাম|ছুটি|অফ\b|রেস্ট|পড়ব\s*না|পড়া\s*হবে\s*না|পড়িনা|rest|off\b/i.test(rawText)) return [];
  const found: number[] = [];
  for (const { day, pattern } of WEEKDAY_PATTERNS) {
    if (pattern.test(rawText)) found.push(day);
  }
  return found;
}

export function parsePaceModeFromText(rawText: string): "balanced" | "intensive" | "catch_up" | null {
  const t = rawText.toLowerCase();
  if (/ইনটেনসিভ|ইনটেন্সিভ|intensive|স্প্রিন্ট/.test(t)) return "intensive";
  if (/ক্যাচ[\s-]*আপ|catch[\s-]*up|পিছিয়ে|recovery/.test(t)) return "catch_up";
  if (/ব্যালান্সড|balanced|সমান গতি/.test(t)) return "balanced";
  return null;
}
