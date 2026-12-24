export const labels = [
  "Đúng giờ",
  "Nộp trễ",
  "Không nộp",
  "Chưa đến hạn",
  "Miễn nộp",
  "Giao lại",
  "Cần kiểm tra",
];
export type Row = {
  cls: string;
  name: string;
  user: string;
  id: string;
  title: string;
  aid: string;
  due: number;
  sub: number;
  given: number;
  k: number;
  pending?: string;
  raw?: string;
  student?: string;
  evidence?: string;
  names?: string;
  modified?: string;
  uploadAt?: number;
  delayMinutes?: number;
  proxy?: boolean;
  missingTeams?: boolean;
  draftScore?: number;
  verifiedMissing?: boolean;
  origin?: string;
  cutoff?: number;
};
export function date(s: any) {
  if (s instanceof Date) return +s - 25200000;
  if (!s) return NaN;
  let v = String(s)
    .trim()
    .replace(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})/,
      (_, d, m, y) => y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"),
    )
    .replace(" ", "T");
  return Date.parse(
    v.length === 10
      ? v + "T00:00:00+07:00"
      : v.match(/Z$|[+-]\d\d:\d\d$/)
        ? v
        : v + "+07:00",
  );
}
export const day = (n: number) =>
  isFinite(n) ? new Date(n + 25200000).toISOString().slice(0, 10) : "";
export const fmt = (n: number) =>
  day(n)
    ? day(n).split("-").reverse().join("/") +
      " " +
      new Date(n + 25200000).toISOString().slice(11, 19)
    : "";
export function teamsMinutes(raw: string) {
  const match = raw.trim().match(/^turned in (.+) late$/i);
  if (!match) return undefined;
  const tokens = match[1]
    .toLowerCase()
    .replace(/\s*,\s*|\s+and\s+/g, " ")
    .trim();
  if (
    !/^(?:\d+\s*(?:years?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)\s*)+$/.test(
      tokens,
    )
  )
    return undefined;
  let total = 0,
    last = Infinity;
  for (const [, n, u] of tokens.matchAll(/(\d+)\s*([a-z]+)/g)) {
    const unit = u.startsWith("mo")
      ? 2592000
      : { y: 31536000, w: 604800, d: 86400, h: 3600, m: 60, s: 1 }[u[0]];
    if (!unit || unit >= last) return undefined;
    last = unit;
    total += Number(n) * unit;
  }
  return Number.isSafeInteger(total) ? total / 60 : undefined;
}
export function status(
  s: string,
  d: number,
  t: number,
  undo = NaN,
  now = Date.now(),
) {
  const k = labels.indexOf(s);
  if (k >= 0) return k;
  s = s.toLowerCase().trim();
  if (["excused", "miễn"].includes(s)) return 4;
  if (s === "reassigned") return 5;
  if (/^turned in .+ late$/.test(s)) return 1;
  if (["turned in late", "late", "đã nộp muộn"].includes(s)) return 1;
  if (
    [
      "working",
      "notstarted",
      "not turned in",
      "chưa nộp",
      "missing",
      "not submitted",
    ].includes(s)
  ) {
    if (isFinite(t) && !(undo >= t)) return 6;
    return isFinite(d) ? (now > d ? 2 : 3) : 6;
  }
  if (
    ["submitted", "returned", "turned in", "đã nộp", "đã trả lại", ""].includes(
      s,
    ) &&
    isFinite(t) &&
    isFinite(d) &&
    !(undo >= t)
  )
    return +(t > d);
  return 6;
}
export function demo(): Row[] {
  return [
    "Nguyễn Minh Anh",
    "Trần Hải Bình",
    "Lê Phương Chi",
    "Đặng Văn Dũng",
    "Phan Minh Hà",
    "Võ Ngọc Lan",
    "Nguyễn Tuấn Minh",
    "Hồ Thanh Vy",
  ].flatMap((name, i) =>
    ["Lệnh cơ bản", "Bash Script", "Quản lý tiến trình", "Phân quyền"].map(
      (v, j) => {
        const due = date("2026-11-" + (10 + j * 5) + "T23:59:00"),
          k = (i + j * 2) % 8 < 5 ? 0 : (i + j * 2) % 8 === 5 ? 1 : 2;
        return {
          name,
          cls: "Lập trình Linux · 24A",
          user: "10624000" + (i + 1) + "@example.org",
          id: String(i),
          title: "Lab 0" + (j + 1) + " • " + v,
          aid: String(j),
          due,
          given: due - 345600000,
          sub: k === 2 ? NaN : due + (k ? 1 : -1) * (i + 2) * 390000,
          k,
        };
      },
    ),
  );
}
export const head = [
  "Lớp",
  "Sinh viên",
  "Tài khoản",
  "Bài tập",
  "Ngày giao",
  "Hạn nộp",
  "Nộp lúc",
  "Phân loại",
  "Trễ (giây)",
  "ID người nhận",
  "ID bài",
];
export function tables(rows: Row[], late: number, mssv: boolean) {
  const ordered = [...rows].sort(
    (a, b) =>
      (isFinite(a.given) ? a.given : a.due) -
      (isFinite(b.given) ? b.given : b.due),
  );
  const tasks = [...new Map(ordered.map((r) => [r.aid, r.title])).entries()];

  const sp = rows.some((r) => r.evidence);
  const summary = (a: Row[]) =>
    tiers.map((v) => a.filter((r) => points(r) === v).length);
  const cols = tiers.map((v) => (v === "" ? "Chưa đủ dữ liệu" : v + " điểm"));
  function mean(a: Row[]) {
    const scores = a.map(points);
    return scores.some((v) => v === "")
      ? ""
      : +(
          scores.reduce<number>((n, v) => n + Number(v), 0) / scores.length
        ).toFixed(2);
  }
  function compare(r: Row) {
    const t = date(r.modified),
      limit = r.cutoff ?? r.due;
    return !isFinite(t) || !isFinite(limit)
      ? "—"
      : t > limit
        ? "Sửa sau hạn"
        : "Sửa trước/bằng hạn";
  }
  const people = [...new Set(rows.map((r) => r.id))];
  const count = (a: Row[]) =>
    labels.map((_, i) => a.filter((r) => r.k === i).length);
  const code = (r: Row) => r.student || (mssv ? r.user.split("@")[0] : "");
  const students = people.map((id) => {
    const a = rows.filter((r) => r.id === id),
      c = count(a),
      n = c[0] + c[1] + c[2];
    return [
      a[0].name,
      code(a[0]),
      ...(sp ? [] : [a[0].user]),

      ...tasks.map(([key]) => points(a.find((r) => r.aid === key))),
      ...(sp
        ? summary(a)
        : [...c, n ? Math.round((100 * (c[0] + c[1])) / n) + "%" : "—"]),
      mean(a),
    ];
  });
  return [
    [
      [
        ...head,
        "MSSV",
        "Nguồn hạn",
        "Hạn sau gia hạn",
        "Ngày hạn gốc",
        "Trạng thái gốc",
        "SharePoint",
        "Tên tệp",
        "Sửa cuối (VN)",
        "So sánh giờ sửa (tham khảo)",
        "Điểm BT",
        "Căn cứ tính điểm",
        "Trễ (phút)",
        "Tải tệp lên lúc (VN)",
      ],
      ...rows.map((r) => [
        r.cls,
        r.name,
        r.user,
        r.title,
        fmt(r.given),
        fmt(r.due) || (r.pending === "?" ? "" : r.pending),
        fmt(r.sub),
        labels[r.k],
        r.k === 1 && r.sub > (r.cutoff ?? r.due)
          ? (r.sub - (r.cutoff ?? r.due)) / 1000
          : "",
        r.id,
        r.aid,
        code(r),
        r.origin || "",
        fmt(r.cutoff ?? r.due),
        r.pending || "",
        r.raw ?? labels[r.k],
        r.evidence || "",
        r.names || "",
        r.modified || "",
        compare(r),
        points(r),
        grade(r).source,
        grade(r).minutes ?? "",
        fmt(r.uploadAt),
      ]),
    ],
    [
      [
        "Sinh viên",
        "MSSV",
        ...(sp ? [] : ["Tài khoản"]),
        ...tasks.map(
          ([id, title]) =>
            title +
            (rows.some((r) => r.aid === id && r.origin?.startsWith("Ước tính"))
              ? " (ước tính)"
              : ""),
        ),
        ...(sp ? cols : [...labels, "Tỷ lệ nộp"]),
        "Điểm TB",
      ],
      ...students,
    ],
    [
      [
        "Bài tập",
        "Hạn nộp",
        "Nguồn hạn",
        "Hạn sau gia hạn",
        ...(sp ? cols : labels),
      ],
      ...tasks.map(([id, title]) => {
        const a = rows.filter((r) => r.aid === id);
        return [
          title,
          fmt(a[0].due) || (a[0].pending === "?" ? "" : a[0].pending),
          a[0].origin || "",
          fmt(a[0].cutoff ?? a[0].due),
          ...(sp ? summary(a) : count(a)),
        ];
      }),
    ],
  ];
}

export type Rule = {
  minutes?: number;
  grace?: number;
  manual?: Record<string, string>;
};
export function resolveDeadline(
  r: Row,
  rule: Rule = {},
  now = Date.now(),
): Row {
  if (!r.pending)
    return { ...r, origin: r.origin || (day(r.due) ? "Teams" : "Chưa rõ") };
  const manual = date(rule.manual?.[r.aid]);
  const minutes = rule.minutes ?? 75,
    grace = rule.grace ?? 0;
  const same = !!day(r.given) && day(r.given) === r.pending;
  const predicted = r.given + minutes * 60000;
  const due = isFinite(manual)
    ? manual
    : same && day(predicted) === r.pending
      ? predicted
      : NaN;
  const origin = isFinite(manual)
    ? "Thủ công"
    : isFinite(due)
      ? "Ước tính · " + minutes + " phút"
      : "Cần kiểm tra";
  const cutoff = due + grace * 60000;
  return {
    ...r,
    due,
    origin,
    cutoff,
    k: status(r.raw || "", cutoff, r.sub, NaN, now),
  };
}

// Visible English Teams post text only. Reject ambiguous titles.
export function posts(
  text: string,
  year: number,
  deadlines?: Map<string, string>,
) {
  const found = new Map<string, number>();
  const re =
    /(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})\s*([AP])M\s+([^\n]+?)\s+Due\s+([A-Za-z]{3})\s+(\d{1,2})\b/gi;
  for (const [, m, d, h, mm, ap, title, month, end] of text
    .replaceAll("\r", "")
    .matchAll(re)) {
    const mon =
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(month.toLowerCase()) + 1;
    if (
      (!deadlines && (mon !== +m || +d !== +end)) ||
      mon < 1 ||
      +h < 1 ||
      +h > 12 ||
      +mm > 59
    )
      continue;
    const hour = (+h % 12) + (ap.toUpperCase() === "P" ? 12 : 0);
    const stamp = date(
      d + "/" + m + "/" + year + " " + String(hour).padStart(2, "0") + ":" + mm,
    );
    const key = title.trim();
    const limit = day(
      date(end + "/" + mon + "/" + (year + (mon < +m ? 1 : 0))),
    );
    if (
      !limit ||
      !isFinite(stamp) ||
      Number(limit.slice(-2)) !== +end ||
      limit < day(stamp)
    )
      continue;
    deadlines?.set(key, limit);
    if (isFinite(stamp)) found.set(key, found.has(key) ? NaN : stamp);
  }
  return found;
}

export const tiers = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, ""] as const;
export const scale = (minutes: number) =>
  minutes > 120
    ? 2
    : minutes > 100
      ? 3
      : minutes > 60
        ? 5
        : minutes > 30
          ? 7
          : 9;
export function workingUploads(resources: any[]) {
  const uploads = resources.filter(
    (item) =>
      item &&
      item.assignmentResourceUrl === null &&
      typeof item.resource?.fileUrl === "string" &&
      item.resource.fileUrl.length > 0,
  );
  const times = uploads
    .map((item) => date(item.resource.createdDateTime))
    .filter(Number.isFinite);
  return {
    count: uploads.length,
    at: times.length ? times.reduce((latest, at) => Math.max(latest, at), -Infinity) : NaN,
    names: uploads
      .map((item) => String(item.resource.displayName || ""))
      .filter(Boolean)
      .join(" • ")
      .slice(0, 30000),
  };
}
export function draft(r: Row) {
  return (
    r.evidence === "Working" &&
    !r.missingTeams &&
    ["unknown", "", "viewed", "not turned in", "working"].includes(
      (r.raw || "").toLowerCase(),
    ) &&
    !Number.isFinite(r.sub) &&
    ![0, 1, 4, 5].includes(r.k)
  );
}
export const isNotTurnedIn = (s?: string) =>
  /^(viewed|not turned in)$/i.test((s || "").trim());
export const needsMissingCheck = (r: Row) =>
  r.evidence === "Teams" &&
  !r.missingTeams &&
  isNotTurnedIn(r.raw) &&
  r.k !== 3 &&
  !Number.isFinite(r.sub);

export function grade(r?: Row): {
  score: number | "";
  source: string;
  minutes?: number;
} {
  const missing = { score: "" as const, source: "Cần xác minh" };
  if (!r) return missing;
  const limit = r.cutoff ?? r.due;
  const raw = (r.raw || "").trim().toLowerCase();
  if (
    r.evidence === "Không có bài" &&
    Number.isFinite(limit) &&
    limit <= Date.now() &&
    ![4, 5].includes(r.k) &&
    ["unknown", "", "viewed", "not turned in", "working"].includes(raw)
  )
    return { score: 0, source: "Không thấy tệp trong Submitted/Working" };
  if (r.missingTeams) return { score: "", source: "Thiếu dòng Teams" };
  if (draft(r)) {
    if (Number.isFinite(r.uploadAt) && Number.isFinite(limit)) {
      const minutes = Math.max(0, (r.uploadAt! - limit) / 60000);
      return {
        score: scale(minutes) - 1,
        source: "Tệp đã tải lên · chưa Turn in · trừ 1 điểm",
        minutes,
      };
    }
    return {
      score: r.draftScore === 0 ? 0 : "",
      source: "Có tệp nháp · thiếu giờ tải lên",
    };
  }
  const timed = (minutes: number, source: string) => ({
    score: scale(minutes),
    source,
    minutes,
  });
  if (Number.isFinite(r.delayMinutes) && r.delayMinutes >= 0)
    return timed(r.delayMinutes, "Nhập tay");
  if ([4, 5].includes(r.k)) return missing;
  if (r.evidence === "Teams" && isNotTurnedIn(r.raw))
    return needsMissingCheck(r) && r.verifiedMissing
      ? { score: 0, source: "Đã xác minh không nộp" }
      : missing;
  if (/^(not turned in|viewed)$/.test(raw) && r.evidence === "Submitted")
    return missing;
  if (Number.isFinite(r.sub) && Number.isFinite(limit) && ![2, 3].includes(r.k))
    return timed(Math.max(0, (r.sub - limit) / 60000), "Giờ nộp");
  const minutes = teamsMinutes(raw);
  if (minutes !== undefined)
    return timed(minutes, "Teams · thời lượng hiển thị");
  if (r.k === 0 && !Number.isFinite(r.sub))
    return { score: 9, source: "Đúng giờ" };
  if (r.k === 2) return { score: 0, source: "Không nộp" };
  if (r.k === 3) return missing;
  if (/^(turned in late|late|đã nộp muộn)$/.test(raw))
    return { score: 9, source: "Turned in late · 9 điểm mặc định" };
  if (r.k === 1) return missing;
  if (raw === "turned in")
    return { score: 9, source: "Turned in · chưa có giờ" };
  if (r.evidence === "Submitted") {
    const t = date(r.modified);
    if (r.proxy && Number.isFinite(t) && Number.isFinite(limit))
      return timed(Math.max(0, (t - limit) / 60000), "Ước tính từ giờ sửa");
    return missing;
  }
  if (["Working", "Không có bài"].includes(r.evidence) && !(limit > Date.now()))
    return { score: 0, source: "Không có Submitted" };
  return missing;
}
export const points = (r: Row) => grade(r).score;
