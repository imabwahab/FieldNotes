/** Small formatting helpers used across the reading and browsing views. */

const DATE_FMT = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

/** "2026-07-14T..." -> "July 14, 2026". Returns null for missing/invalid input. */
export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return DATE_FMT.format(d);
}

/** Total study time for a set of notes: "~45 min" under an hour, else "~12 h". */
export function studyTime(minutes: number): string {
  if (minutes < 60) return `~${Math.max(1, Math.round(minutes))} min`;
  return `~${Math.round(minutes / 60)} h`;
}
