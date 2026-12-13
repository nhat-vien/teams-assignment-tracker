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
  const tasks = [...new Map(rows.map((r) => [r.aid, r.title])).entries()];
  const people = [...new Set(rows.map((r) => r.id))];
  const count = (a: Row[]) =>
    labels.map((_, i) => a.filter((r) => r.k === i).length);
  const code = (r: Row) => (mssv ? r.user.split("@")[0] : "");
  const students = people.map((id) => {
    const a = rows.filter((r) => r.id === id),
      c = count(a),
      n = c[0] + c[1] + c[2];
    return [
      a[0].name,
      code(a[0]),
      a[0].user,
      ...tasks.map(([key]) => labels[a.find((r) => r.aid === key)?.k] || "—"),
      ...c,
      n ? Math.round((100 * (c[0] + c[1])) / n) + "%" : "—",
      n ? +((10 * c[0] + late * c[1]) / n).toFixed(2) : "—",
    ];
  });
  return [
    [
      [...head, "MSSV"],
      ...rows.map((r) => [
        r.cls,
        r.name,
        r.user,
        r.title,
        fmt(r.given),
        fmt(r.due),
        fmt(r.sub),
        labels[r.k],
        r.k === 1 && r.sub > r.due ? (r.sub - r.due) / 1000 : "",
        r.id,
        r.aid,
        code(r),
      ]),
    ],
    [
      [
        "Sinh viên",
        "MSSV",
        "Tài khoản",
        ...tasks.map((t) => t[1]),
        ...labels,
        "Tỷ lệ nộp",
        "Điểm tham khảo",
      ],
      ...students,
    ],
    [
      ["Bài tập", "Hạn nộp", ...labels],
      ...tasks.map(([id, title]) => {
        const a = rows.filter((r) => r.aid === id);
        return [title, fmt(a[0].due), ...count(a)];
      }),
    ],
  ];
}
