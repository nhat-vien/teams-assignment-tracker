import { fmt, day, type Row } from "./core.ts";
const norm = (s: string) =>
  s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
export function match(
  roster: Row[],
  files: string[],
  schedule: Map<string, number>,
  cls: string,
  deadlines = new Map<string, string>(),
  modified = new Map<string, number>(),
  loaded = files.length > 0,
  fromFolders = false,
  created = new Map<string, number>(),
) {
  const people = new Map<string, Set<string>>();
  for (const r of roster)
    for (const key of [r.name, r.user, r.id, r.user.split("@")[0], r.student]) {
      if (!key) continue;
      const k = norm(key);
      if (!people.has(k)) people.set(k, new Set());
      people.get(k).add(r.id);
    }
  const titles = new Map<string, string>();
  for (const [title, time] of schedule) {
    if (
      titles.has(norm(title.replaceAll("/", "_"))) ||
      (!fromFolders && !isFinite(time))
    )
      throw Error("Tên bài bị trùng. Chỉ giữ một thông báo cho mỗi bài.");
    titles.set(norm(title.replaceAll("/", "_")), title);
  }
  const latest = new Map<string, number>();
  const latestUpload = new Map<string, number>();
  const hits = new Map<string, string[]>(),
    other: string[] = [];
  for (const path of files) {
    const parts = path.split("/");
    if (
      parts.some((x) => /^working files$|^__MACOSX$|^\./i.test(x)) ||
      /desktop\.ini$|thumbs\.db$/i.test(path)
    )
      continue;
    const candidates = [];
    for (let i = 1; i < parts.length - 1; i++) {
      const ids = people.get(norm(parts[i - 1])),
        title = titles.get(norm(parts[i]));
      if (ids?.size === 1 && title)
        candidates.push(JSON.stringify([[...ids][0], title]));
    }
    if (candidates.length !== 1) {
      other.push(path);
      continue;
    }
    const key = candidates[0];
    if (modified.has(path))
      latest.set(key, Math.max(latest.get(key) ?? 0, modified.get(path)));
    if (created.has(path))
      latestUpload.set(key, Math.max(latestUpload.get(key) ?? 0, created.get(path)!));
    if (!hits.has(key)) hits.set(key, []);
    hits.get(key).push(parts.at(-1));
  }
  const rows: Row[] = [];
  for (const [title, given] of schedule)
    for (const r of roster) {
      const names = hits.get(JSON.stringify([r.id, title]));
      rows.push({
        ...r,
        cls,
        title,
        aid: JSON.stringify([title, day(given)]),
        given,
        origin: fromFolders ? "Thư mục SharePoint" : undefined,
        pending: deadlines.get(title) || day(given),
        due: NaN,
        sub: NaN,
        raw: "unknown",
        k: 6,
        evidence: !loaded ? "Chưa có ZIP" : names ? "Có tệp" : "Chưa thấy tệp",
        modified: fmt(latest.get(JSON.stringify([r.id, title]))),
        uploadAt: latestUpload.get(JSON.stringify([r.id, title])),
        names: names?.join(" • ").slice(0, 30000) || "",
      });
    }
  return { rows, other };
}
export function combine(submitted: Row[], working: Row[]) {
  return submitted.map((s, i) => {
    const w = working[i];
    if (!w || w.id !== s.id || w.aid !== s.aid)
      throw Error("Hai danh sách không cùng lớp và bài.");
    if (s.evidence === "Có tệp") return { ...s, evidence: "Submitted" };
    if (s.evidence !== "Chưa có ZIP" && w.evidence === "Có tệp")
      return { ...w, evidence: "Working" };
    return {
      ...s,
      evidence:
        s.evidence === "Chưa có ZIP"
          ? "Thiếu Submitted"
          : w.evidence === "Chưa có ZIP"
            ? "Chờ Working"
            : "Không có bài",
    };
  });
}
