import { date, day, isNotTurnedIn, status, type Row } from "./core.ts";
const norm = (v: string) =>
  v
    .normalize("NFC")
    .replace(/[\u200b-\u200f]/g, "")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const task = (s: string) => norm(s.replace(/[\/\\:*?"<>|]/g, "_"));
export function readyDates(text: string, year: number) {
  const map = new Map<string, number>();
  let current = "",
    prev = "";
  for (const s of text
    .split(/[\n\t]+/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const h = s.match(
      /^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:\s*(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))?$/i,
    );
    if (h) {
      const m =
        "jan feb mar apr may jun jul aug sep oct nov dec"
          .split(" ")
          .indexOf(h[1].slice(0, 3).toLowerCase()) + 1;
      const iso = [
        h[3] || year,
        String(m).padStart(2, "0"),
        h[2].padStart(2, "0"),
      ].join("-");
      current = m && day(date(iso)) === iso ? iso : "";
      prev = "";
      continue;
    }
    if (/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(s))
      continue;
    const due = s.match(/^Due at (\d{1,2}):([0-5]\d)\s*([AP]M)$/i);
    if (due) {
      if (current && prev && +due[1] >= 1 && +due[1] <= 12) {
        const hour = (+due[1] % 12) + (/pm/i.test(due[3]) ? 12 : 0);
        const stamp = date(
          current + "T" + String(hour).padStart(2, "0") + ":" + due[2],
        );
        const key = task(prev);
        map.set(key, map.has(key) && map.get(key) !== stamp ? NaN : stamp);
      }
      prev = "";
    } else prev = s;
  }
  return (title: string) => map.get(task(title));
}
export function readyStatus(r: Row, raw: string) {
  const k = status(isNotTurnedIn(raw) ? "not turned in" : raw, r.due, NaN);
  return r.evidence === "Teams" && k === 2 && isNotTurnedIn(raw) ? 6 : k;
}
export function applyReady(
  rows: Row[],
  text: string,
  year: number,
  byTitle: Record<string, string>,
) {
  const dueFor = readyDates(text, year);
  const lookup = new Map<string, Row | null>();
  for (const r of rows) {
    const d = dueFor(r.title);
    if (Number.isFinite(d)) {
      r.due = d;
      r.pending = undefined;
      r.origin = "Teams · Ready to grade";
    }
    const key = JSON.stringify([r.title, norm(r.name)]);
    lookup.set(key, lookup.has(key) ? null : r);
  }
  let count = 0,
    skipped = 0;
  for (const [title, body] of Object.entries(byTitle)) {
    if (!body.trim() || !rows.some((r) => r.title === title)) continue;
    for (const r of rows) if (r.title === title) r.missingTeams = true;
    const found = new Map<Row, string>();
    const lines = body
      .split(/[\t\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const resolveRow = (rawName: string) => {
      const tryMatch = (name: string) => {
        let found = lookup.get(JSON.stringify([title, norm(name)]));
        if (!found && name.includes(",")) {
          const parts = name.split(",");
          if (parts.length === 2)
            found = lookup.get(
              JSON.stringify([title, norm(parts[1] + " " + parts[0])]),
            );
        }
        return found;
      };
      const direct = tryMatch(rawName);
      if (direct) return direct;
      const stripped = rawName.replace(/^[\p{Lu}]{1,3}\s+/u, "");
      return stripped !== rawName ? tryMatch(stripped) : undefined;
    };
    lines.forEach((line, i) => {
      const m = line.match(
        /^(?:(.+?)\s+)??(not turned in|viewed|turned in(?: .+)? late|turned in|late|excused|reassigned|returned)$/i,
      );
      if (!m) return;
      const rawName = m[1] || lines[i - 1] || "";
      const r = resolveRow(rawName);
      if (!r) {
        skipped++;
        return;
      }
      found.set(r, found.has(r) && found.get(r) !== m[2] ? "" : m[2]);
    });
    if (!found.size)
      throw Error(
        "Không ghép được sinh viên cho " +
          title +
          ". Kiểm tra cột Name và Status.",
      );
    for (const [r, s] of found) {
      if (!s) {
        skipped++;
        continue;
      }
      r.missingTeams = false;
      r.raw = s;
      r.k = readyStatus(r, s);
      count++;
    }
  }
  return { count, skipped };
}
