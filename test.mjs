import assert from "node:assert/strict";
import { date, day, status, tables, demo } from "./core.ts";
const d = date("01/12/2026 23:59:00");
assert.equal(day(d + 60000), "2026-12-02");
assert.equal(status("submitted", d, d), 0);
assert.equal(status("returned", d, d + 1), 1);
assert.equal(status("working", d, NaN, NaN, d + 1), 2);
assert.equal(status("working", d, NaN, NaN, d), 3);
assert.equal(status("excused", d, NaN), 4);
assert.equal(status("reassigned", d, d), 5);
assert.equal(status("returned", d, NaN), 6);
assert.equal(status("working", d, d - 2, d - 1, d + 1), 2);
assert.equal(status("submitted", d, d, d - 1), 0);
assert.deepEqual(
  tables(demo(), 8, true).map((t) => t.length),
  [33, 9, 5],
);
import { resolveDeadline, fmt } from "./core.ts";
const example = {
  ...demo()[0],
  given: date("21/09/2026 08:44"),
  pending: "2026-09-21",
  sub: date("21/09/2026 09:59"),
  raw: "submitted",
};
assert.equal(fmt(resolveDeadline(example).due), "21/09/2026 09:59:00");
assert.equal(
  fmt(
    resolveDeadline({
      ...example,
      given: date("28/09/2026 08:35"),
      pending: "2026-09-28",
    }).due,
  ),
  "28/09/2026 09:50:00",
);
assert.equal(resolveDeadline(example).k, 0);
assert.equal(resolveDeadline({ ...example, sub: example.sub + 1000 }).k, 1);
assert.equal(resolveDeadline({ ...example, pending: "2026-09-22" }).k, 6);
assert.equal(resolveDeadline({ ...example, given: NaN }).k, 6);
assert.equal(resolveDeadline(example, { minutes: 70, grace: 5 }).k, 0);
assert.equal(
  resolveDeadline(example, { manual: { 0: "2026-09-21T09:45" } }).k,
  1,
);
assert.equal(
  resolveDeadline({ ...example, pending: undefined }, { minutes: 30 }).due,
  example.due,
);
import { posts } from "./core.ts";
const post =
  "Assignments 9/21 8:44 AM\nBai tap 21/09\nDue Sep 21\nView assignment\n";
assert.equal(posts(post, 2026).get("Bai tap 21/09"), example.given);
assert.ok(Number.isNaN(posts(post + post, 2026).get("Bai tap 21/09")));
assert.equal(posts(post.replace("Sep 21", "Sep 23"), 2026).size, 0);
import { match } from "./match.ts";
const roster = [
  { name: "An", id: "01", user: "01@a" },
  { name: "An", id: "02", user: "02@a" },
];
const matched = match(
  roster,
  [
    "Submitted files/01/Bai tap 21_09/report.pdf",
    "Working files/02/Bai tap 21_09/draft.docx",
    "An/Bai tap 21_09/test.txt",
  ],
  new Map([["Bai tap 21/09", example.given]]),
  "Linux",
);
assert.equal(matched.other.length, 1);
assert.deepEqual(
  matched.rows.map((r) => r.evidence),
  ["Có tệp", "Chưa thấy tệp"],
);
assert.ok(matched.rows.every((r) => resolveDeadline(r).k === 6));
const limits = new Map();
const multi = posts("11/9 8:38 AM\nChủ đề tuần 14\nDue Nov 15", 2026, limits);
const row14 = match(roster, [], multi, "Lớp", limits).rows[0];
assert.equal(row14.pending, "2026-11-15");
assert.ok(Number.isNaN(resolveDeadline(row14).due));
import { prepareRoster } from "./roster.ts";
const hdr = ["STT", "MSSV", "Họ tên", "BT"];
const item = [1, "001", "Sinh viên mẫu", null];
for (const second of [hdr, ["", "", "", "BT"]]) {
  assert.deepEqual(
    prepareRoster([["Bảng điểm"], ["Mã lớp"], hdr, second, item]),
    [["stt", "mssv", "họ tên", "bt"], item],
  );
}
assert.deepEqual(prepareRoster([["Email"], ["a@example.org"]]), [
  ["Email"],
  ["a@example.org"],
]);
const spPath = "01/Bai tap 21_09/sample.png";
const spResult = match(
  roster,
  [spPath],
  new Map([["Bai tap 21/09", example.given]]),
  "Demo",
  new Map(),
  new Map([[spPath, Date.parse("2026-09-21T01:53:00Z")]]),
);
assert.equal(spResult.rows[0].modified, "21/09/2026 08:53:00");
assert.equal(resolveDeadline(spResult.rows[0]).k, 6);
import { combine } from "./match.ts";
const sample = spResult.rows;
const scores = combine(
  sample,
  sample.map((r) => ({ ...r, evidence: "Có tệp" })),
);
assert.deepEqual(
  scores.map((r) => r.evidence),
  ["Submitted", "Working"],
);
assert.deepEqual(
  tables(scores, 8, true)[0]
    .slice(1)
    .map((r) => r[20]),
  ["", ""],
);
assert.equal(tables(combine(sample, sample), 8, true)[0][2][20], 0);
const emptySource = match(
  roster,
  [],
  new Map([["Bai tap 21/09", example.given]]),
  "Demo",
  new Map(),
  new Map(),
  true,
).rows;
assert.deepEqual(
  tables(combine(emptySource, emptySource), 8, true)[2][1].slice(-2),
  [2, 0],
);
assert.equal(
  tables(
    combine(
      sample,
      emptySource.map((r) => ({ ...r, evidence: "Chưa có ZIP" })),
    ),
    8,
    true,
  )[0][2][20],
  "",
);
const fromFolders = match(
  roster,
  [],
  new Map([["Empty", NaN]]),
  "Demo",
  new Map(),
  new Map(),
  true,
  true,
).rows;
assert.equal(fromFolders.length, 2);
assert.ok(fromFolders.every((r) => !Number.isFinite(r.given)));

import vm from "node:vm";
import fs from "node:fs";
const shareContext = vm.createContext({
  URL,
  location: {
    href: "https://example.sharepoint.com/sites/demo/StudentWork/Forms/AllItems.aspx",
    origin: "https://example.sharepoint.com",
  },
  document: {
    querySelector: (sel) =>
      sel === "#SiteHeaderTitle"
        ? { textContent: "Group_LT Demo 44BTh4, Tiet4, 5 K1 25-26" }
        : null,
  },
  fetch: async () => ({
    ok: true,
    json: async () => ({
      value: [{ Name: "Submitted files" }, { Name: "Working files" }],
    }),
  }),
});
vm.runInContext(fs.readFileSync("extension/share.js", "utf8"), shareContext);
const resultSP = await shareContext.readSubmitted("both");
assert.equal(
  new URL(resultSP.studentWorkUrl).searchParams.get("id"),
  "/sites/demo/StudentWork",
);
assert.ok(resultSP.studentWorkUrl.startsWith("https://example.sharepoint.com/"));
assert.equal(
  shareContext.shareFileName(resultSP.groupName, null),
  "Group_LT_Demo_44BTh4_Tiet4_5_K1_25-26_StudentWork.json",
);
assert.equal(
  shareContext.shareFileName("Lớp / A: B", "working"),
  "Lớp_A_B_working-Tracker.json",
);
assert.equal(
  shareContext.shareFileName("A", "submitted"),
  "A_submitted-Tracker.json",
);
import { applyReady, readyDates } from "./ready.ts";
const sampleReady =
  "Sep 16th Wednesday\nBai tap 16/09\nDue at 11:40 AM\nSep 9th\nWednesday\nBài tập\nDue at 12:10 PM";
assert.equal(
  readyDates(sampleReady, 2026)("Bài tập"),
  date("09/09/2026 12:10"),
);
const readyRows = ["A", "B", "C", "D"].map((name) => ({
  name: "Nguyễn " + name,
  title: "Bai tap 16_09",
  k: 6,
  sub: NaN,
}));
assert.equal(
  applyReady(readyRows, sampleReady, 2026, {
    "Bai tap 16_09":
      "Nguyễn, A\tViewed\nNguyễn B\nTurned in\nNguyễn C\tTurned in late\nNguyễn D\tNot turned in",
  }).count,
  4,
);
assert.equal(readyRows[0].due, date("16/09/2026 11:40"));
assert.deepEqual(
  readyRows.map((r) => r.k),
  [
    Date.now() > readyRows[0].due ? 2 : 3,
    6,
    1,
    Date.now() > readyRows[0].due ? 2 : 3,
  ],
);
const popupSource = (await import("node:fs")).readFileSync(
  "extension/grades.js",
  "utf8",
);
const scanGrades = (innerText) =>
  Function(
    "document",
    popupSource.slice(
      popupSource.indexOf("function readGrades()"),
      popupSource.length,
    ) + "return readGrades()",
  )({ body: { innerText } });
assert.equal(scanGrades(sampleReady).data.length, 6);
assert.equal(
  scanGrades("Nguyễn, A\nNot turned in\nNguyễn B\tTurned in").data.length,
  2,
);
import { points, scale, workingUploads } from "./core.ts";
for (const [minute, exact, after] of [
  [30, 9, 7],
  [60, 7, 5],
  [100, 5, 3],
  [120, 3, 2],
]) {
  const row = { k: 1, due: d, sub: d + minute * 60000 };
  assert.equal(points(row), exact);
  assert.equal(points({ ...row, sub: row.sub + 1 }), after);
  assert.equal(scale(minute + 1 / 60), after);
}
assert.equal(points({ k: 1, raw: "Turned in late" }), 9);
assert.equal(points({ k: 6, raw: "Turned in" }), 9);
assert.equal(
  points({
    k: 6,
    evidence: "Submitted",
    modified: fmt(d + 3600000),
    due: d,
    proxy: true,
  }),
  7,
);
assert.equal(
  points({ k: 6, evidence: "Submitted", modified: fmt(d + 3600000), due: d }),
  "",
);
assert.equal(points({ k: 1, delayMinutes: 101 }), 3);
assert.deepEqual(
  scanGrades("Sep\u00a016\nth\nWednesday\nBai tap 16/09Due at 11:40\u202fAM")
    .data,
  ["Sep 16", "Bai tap 16/09", "Due at 11:40 AM"],
);
import { grade } from "./core.ts";
for (const [duration, minutes, expected] of [
  ["11 hours", 660, 2],
  ["30 minutes", 30, 9],
  ["1 hour", 60, 7],
  ["1 hour 1 minute", 61, 5],
  ["1 hour, 41 minutes", 101, 3],
  ["2 hours", 120, 3],
  ["2 hours 1 second", 120 + 1 / 60, 2],
  ["1 day", 1440, 2],
  ["some time", undefined, ""],
]) {
  const raw = "Turned in " + duration + " late";
  const extracted = scanGrades("Test, A\t" + raw + "\nTest, B\tTurned in");
  const group = ["A", "B"].map((n) => ({
    title: "Test",
    name: "Test " + n,
    user: n,
    id: n,
    aid: "test",
    k: 6,
    sub: NaN,
  }));
  assert.equal(
    applyReady(group, "", 2026, { Test: extracted.data.join("\n") }).count,
    2,
  );
  assert.equal(group[0].k, 1);
  assert.equal(grade(group[0]).minutes, minutes);
  assert.equal(points(group[0]), expected);
  assert.equal(points(group[1]), 9);
  assert.equal(tables(group, 0, true)[0][1][20], expected);
}
const hybrid = ["A", "B", "C", "D"].map((name) => ({
  name,
  title: "Demo",
  raw: "unknown",
  evidence: "Working",
  k: 6,
  sub: NaN,
}));
applyReady(hybrid, "Sep 16\nDemo\nDue at 11:40 AM", 2020, {
  Demo: "A\tViewed\nB\tNot turned in\nC\tTurned in 11 hours late",
});
assert.deepEqual(hybrid.map(points), ["", "", 2, ""]);
assert.equal(points({ ...hybrid[0], draftScore: 6 }), "");
assert.equal(points({ ...hybrid[1], draftScore: 0 }), 0);
assert.equal(points({ ...hybrid[2], draftScore: 6 }), 2);
assert.equal(points({ ...hybrid[3], evidence: "Không có bài" }), 0);
assert.equal(points({ ...hybrid[0], evidence: "Không có bài" }), 0);
assert.equal(points({ ...hybrid[1], evidence: "Submitted" }), "");
assert.equal(
  points({
    evidence: "Không có bài",
    raw: "unknown",
    k: 6,
    due: d,
    missingTeams: true,
  }),
  0,
);
assert.equal(
  points({
    evidence: "Không có bài",
    raw: "unknown",
    k: 6,
    due: Date.now() + 60000,
    missingTeams: true,
  }),
  "",
);
assert.equal(
  points({
    evidence: "Chờ Working",
    raw: "unknown",
    k: 6,
    due: d,
    missingTeams: true,
  }),
  "",
);
const draftBase = {
  evidence: "Working",
  raw: "Viewed",
  k: 2,
  due: d,
  sub: NaN,
};
for (const [minutes, expected] of [
  [-1, 8],
  [0, 8],
  [30, 8],
  [31, 6],
  [61, 4],
  [101, 2],
  [121, 1],
])
  assert.equal(points({ ...draftBase, uploadAt: d + minutes * 60000 }), expected);
assert.equal(points(draftBase), "");
assert.equal(points({ ...draftBase, raw: "Turned in", k: 0, sub: d, uploadAt: d }), 9);
const uploads = workingUploads([
  {
    assignmentResourceUrl: "https://example.org/template",
    resource: { fileUrl: "https://example.org/template.docx", createdDateTime: fmt(d) },
  },
  {
    assignmentResourceUrl: null,
    resource: { fileUrl: "https://example.org/answer.docx", displayName: "answer.docx", createdDateTime: new Date(d - 60000).toISOString() },
  },
  {
    assignmentResourceUrl: null,
    resource: { fileUrl: "https://example.org/final.pdf", displayName: "final.pdf", createdDateTime: new Date(d + 60000).toISOString() },
  },
]);
assert.equal(uploads.count, 2);
assert.equal(uploads.at, d + 60000);
assert.equal(uploads.names, "answer.docx • final.pdf");
const { sharePointUrl, missingSharePointAssignments } = await import("./sharepoint.ts");
assert.equal(
  sharePointUrl("https://school.sharepoint.com/sites/class/Student%20Work/Forms/AllItems.aspx?id=abc#section"),
  "https://school.sharepoint.com/sites/class/Student%20Work/Forms/AllItems.aspx?id=abc",
);
assert.equal(sharePointUrl("https://evil.example/sites/class"), undefined);
assert.equal(sharePointUrl("javascript:alert(1)"), undefined);
assert.deepEqual(
  missingSharePointAssignments(["Quiz/1", "Other"], {
    submitted: { assignments: ["Quiz_1"], records: [] },
    working: { assignments: [], records: [] },
  }),
  ["Other"],
);
const filePath = "01/Quiz/answer.pdf";
const fileRoster = [{ name: "Student A", id: "01", user: "01@school.edu" }];
const fileSchedule = new Map([["Quiz", d - 3600000]]);
const submittedFileRows = match(
  fileRoster, [], fileSchedule, "Class", new Map(), new Map(), true, true,
).rows;
const workingFileRows = match(
  fileRoster, [filePath], fileSchedule, "Class", new Map(), new Map(), true, true,
  new Map([[filePath, d + 31 * 60000]]),
).rows;
const joinedFileRows = combine(submittedFileRows, workingFileRows);
applyReady(joinedFileRows, "Dec 1\nQuiz\nDue at 11:59 PM", 2026, {
  Quiz: "Student A\tViewed",
});
assert.equal(joinedFileRows[0].evidence, "Working");
assert.equal(joinedFileRows[0].uploadAt, d + 31 * 60000);
assert.equal(points(joinedFileRows[0]), 6);
assert.equal(tables(joinedFileRows, 0, true)[0][1].at(-1), fmt(d + 31 * 60000));

// A class with only part of its roster rendered must not be marked complete.
const gradeFn = Function("document", popupSource + ";return readGrades");
const frameMock = (total) => ({
  body: { innerText: "To return (" + total + ")\nTest, A\nViewed" },
  createTreeWalker: () => ({ nextNode: () => false }),
});
assert.equal((await gradeFn(frameMock(2))(true)).incomplete, true);
assert.equal((await gradeFn(frameMock(1))(true)).incomplete, false);
const manifest = JSON.parse(fs.readFileSync("extension/manifest.json", "utf8"));
assert.ok(manifest.permissions.includes("sidePanel"));
assert.ok(fs.existsSync("extension/" + manifest.side_panel.default_path));
const viPlan = scanGrades(
  "Thứ Năm, 27 tháng 8\nBài tập 1 27/08\nĐến hạn lúc 10:00\n11 thg 11 Thứ Tư\nChủ đề tuần 13\nHạn nộp: 11:59 CH\n01/10/2026\nBài 2\nHết hạn vào lúc 00:30",
);
assert.deepEqual(viPlan.data, [
  "Aug 27",
  "Bài tập 1 27/08",
  "Due at 10:00 AM",
  "Nov 11",
  "Chủ đề tuần 13",
  "Due at 11:59 PM",
  "Oct 1 2026",
  "Bài 2",
  "Due at 12:30 AM",
]);
const viRows = scanGrades(
  "Test, A\nĐã nộp\nTest, B\nĐã xem\nTest, C\nChưa nộp\nTest, D\nĐã nộp muộn 1 giờ 15 phút\nTest, E\nĐã nộp trễ 11 giờ",
);
assert.deepEqual(viRows.data, [
  "Test, A\tTurned in",
  "Test, B\tViewed",
  "Test, C\tNot turned in",
  "Test, D\tTurned in 1 hours 15 minutes late",
  "Test, E\tTurned in 11 hours late",
]);
const viaTeams = "Test, D\nĐã nộp\nmuộn 1 giờ 15 phút";
const viReport = [{ name: "Test D", title: "Bài tập 1 27_08", k: 6, sub: NaN }];
applyReady(viReport, viPlan.data.join("\n"), 2026, {
  "Bài tập 1 27_08": scanGrades(viaTeams).data.join("\n"),
});
assert.equal(points(viReport[0]), 5);
assert.equal(viReport[0].due, date("27/08/2026 10:00"));
const cardField = (kind, textContent) => ({
  textContent,
  getClientRects: () => [1],
  matches: (s) => s.includes(kind),
});
const titleField = cardField(
  "assignment-card-title-class-view",
  "Bai tap 1 25/11",
);
const fields = [
  cardField("date-group-label-date__", "25 thg 11"),
  titleField,
  cardField("badge", "53 Sẵn sàng để chấm điểm"),
  cardField("due", "Đến hạn lúc 15:30"),
];
const actualCard = gradeFn({
  body: { innerText: "" },
  querySelectorAll: (s) =>
    s === "*" ? [] : s.startsWith("[data-test") ? [titleField] : fields,
})();
assert.deepEqual(actualCard.data, [
  "Nov 25",
  "Bai tap 1 25/11",
  "Due at 3:30 PM",
]);
const vnState = gradeFn({
  ...frameMock(3),
  body: {
    innerText:
      "Bài tập 1 11/11/2026\nCần trả về (55)\nĐã trả bài (0)\nTên\nTrạng thái\nTest, A\nĐã nộp bài\nTest, B\nĐã xem\nTest, C\nĐã nộp bài muộn 22 phút",
  },
});
const partialVN = await vnState(true, null, "Bài tập 1 11/11/2026");
assert.equal(partialVN.expected, 55);
assert.equal(partialVN.matchesTitle, true);
assert.equal(partialVN.incomplete, true);
assert.deepEqual(partialVN.data, [
  "Test, A\tTurned in",
  "Test, B\tViewed",
  "Test, C\tTurned in 22 minutes late",
]);
assert.equal(points({ k: 1, raw: partialVN.data[2].split("\t")[1] }), 9);
assert.equal(vnState(false, null, "Bai tap 1 25/11").matchesTitle, false);
assert.equal(
  gradeFn({
    body: { innerText: "Bai tap 1 25/11\nCần trả về (1)\nTest, A\nĐã nộp bài" },
  })(false, null, "Bai tap 1 25/11").matchesTitle,
  true,
);
const panelSource = fs.readFileSync("extension/panel.js", "utf8");
const { pendingTasks, mergeBackup } = Function(
  panelSource.slice(
    panelSource.indexOf("function pendingTasks"),
    panelSource.indexOf("const channel ="),
  ) + ";return {pendingTasks,mergeBackup}",
)();
const sequence = ["A", "B", "C", "D"].map((title) => ({
  title,
  deadline: "Nov 25\n" + title + "\nDue at 3:30 PM",
}));
const saved = {
  format: "Tracker-Teams1",
  group: "Test",
  total: 4,
  tasks: sequence.slice(0, 2).map((t) => ({ ...t, rows: ["Test, A\tViewed"] })),
};
const restored = mergeBackup(sequence, saved, "Test");
assert.throws(() => mergeBackup(sequence, saved, "Other"));
assert.throws(() =>
  mergeBackup(
    sequence,
    { ...saved, tasks: [saved.tasks[0], saved.tasks[0]] },
    "Test",
  ),
);
assert.deepEqual(
  pendingTasks({ plan: sequence, tasks: [...restored, sequence[3]] }),
  [sequence[2]],
);
const stateVN = vnState(false, null, ["A", "B", "Bài tập 1 11/11/2026"]);
assert.equal(stateVN.openTitle, "Bài tập 1 11/11/2026");
const combineReads = Function(
  panelSource.slice(
    panelSource.indexOf("function combineReads"),
    panelSource.indexOf("const channel ="),
  ) + ";return combineReads",
)();
const task276 = sequence[0];
const read276 = (i) => ({
  data: Array.from(
    { length: 55 },
    (_, j) => "Student " + j + "\tViewed",
  ).filter((_, j) => j !== i),
  incomplete: true,
  expected: 55,
  kind: "Name và Status",
  matchesTitle: true,
  openTitle: task276.title,
  warning: "partial",
});
const part276 = combineReads(task276, [read276(0)]);
assert.equal(part276.rows.length, 54);
assert.ok(part276.incomplete);
assert.equal(pendingTasks({ tasks: [part276], plan: sequence }).length, 4);
assert.equal(combineReads(task276, [read276(1)], part276).rows.length, 55);
assert.equal(combineReads(task276, [read276(0), read276(1)]).incomplete, false);
assert.equal(combineReads(sequence[1], [read276(0)]), null);
assert.equal(
  mergeBackup(sequence, { ...saved, tasks: [part276] }, "Test")[0].incomplete,
  true,
);

// Regression tests for 2.7.7: weeks/months late durations, Returned status, flipped comma names,
// sanitized SharePoint titles, whitespace-tolerant combineReads, and heading-based title matching.
const viExtended = scanGrades(
  "Test, A\nĐã nộp muộn 2 tuần\nTest, B\nĐã nộp trễ 1 tháng 2 ngày\nTest, C\nĐã nộp bài (muộn 22 phút)",
);
assert.deepEqual(viExtended.data, [
  "Test, A\tTurned in 2 weeks late",
  "Test, B\tTurned in 1 months 2 days late",
  "Test, C\tTurned in 22 minutes late",
]);
assert.equal(points({ k: 1, raw: "Turned in 2 weeks late" }), 2);
assert.equal(points({ k: 1, raw: "Turned in 1 months 2 days late" }), 2);
assert.equal(points({ k: 1, raw: "Turned in 22 minutes late" }), 9);
assert.equal(
  readyDates("Sep 16\nBài 1: Cài đặt / cấu hình\nDue at 11:40 AM", 2026)(
    "Bài 1_ Cài đặt _ cấu hình",
  ),
  date("16/09/2026 11:40"),
);
const flippedRows = [
  { name: "Nguyễn Văn An", title: "Lab 1", k: 6, sub: NaN },
  { name: "Trần Thị Bình", title: "Lab 1", k: 6, sub: NaN },
];
const flippedRes = applyReady(flippedRows, "", 2026, {
  "Lab 1": "An, Nguyễn Văn\tTurned in 1 week late\nTrần Thị, Bình\tReturned",
});
assert.equal(flippedRes.count, 2);
assert.equal(points(flippedRows[0]), 2);
assert.equal(flippedRows[1].raw, "Returned");
assert.equal(flippedRows[1].missingTeams, false);
assert.equal(flippedRows[1].k, 6);
const wsRead1 = {
  data: ["Nguyễn Văn, An\tTurned in"],
  incomplete: false,
  expected: 1,
  kind: "Name và Status",
  matchesTitle: true,
  openTitle: task276.title,
  warning: "ok",
};
const wsRead2 = {
  ...wsRead1,
  data: ["Nguyễn Văn,  An\tTurned in"],
};
const mergedWs = combineReads(task276, [wsRead1, wsRead2]);
assert.equal(mergedWs.rows.length, 1);
assert.equal(mergedWs.incomplete, false);
const headingMatch = gradeFn({
  body: {
    innerText:
      "Bài tập 1\nBài tập 2\nĐể trả lại (1)\nTest, A\nĐã nộp bài",
  },
  querySelectorAll: (sel) =>
    sel.includes("h1")
      ? [{ textContent: "Bài tập 2", getClientRects: () => [1] }]
      : [],
})(false, null, ["Bài tập 1", "Bài tập 2"]);
assert.equal(headingMatch.matchesTitle, true);
assert.equal(headingMatch.openTitle, "Bài tập 2");
assert.equal(headingMatch.hasDetailHeader, true);

// Regression tests for 2.7.8: automatic back navigation (arrow prefix, data-test, breadcrumb, history, never clicking Return).
const makeNavigate = (elements, historyObj) =>
  Function(
    "document",
    "location",
    "window",
    "history",
    "MouseEvent",
    panelSource.slice(
      panelSource.indexOf("async function navigate"),
      panelSource.indexOf("const $ ="),
    ) + ";return navigate",
  )(
    {
      querySelectorAll: (sel) => (sel === "*" ? [] : elements),
    },
    { origin: "https://assignments.onenote.com", href: "https://assignments.onenote.com/a" },
    {},
    historyObj,
    class FakeMouseEvent {
      constructor(type) {
        this.type = type;
      }
    },
  );
const mockBtn = (opts) => {
  let clicked = 0;
  return {
    isConnected: true,
    innerText: opts.text || "",
    id: opts.id || "",
    className: opts.className || "",
    innerHTML: opts.html || "",
    getClientRects: () => [1],
    getBoundingClientRect: () => ({
      top: opts.top ?? 20,
      left: opts.left ?? 20,
      width: opts.width ?? 40,
      height: opts.height ?? 32,
    }),
    getAttribute: (k) => opts.attrs?.[k] ?? null,
    closest: () => null,
    click: () => clicked++,
    get clicked() {
      return clicked;
    },
  };
};
const backArrowBtn = mockBtn({ text: "← Quay lại" });
const returnBtn = mockBtn({ text: "Trả bài", attrs: { "aria-label": "Trả bài" } });
assert.equal(
  await makeNavigate([returnBtn, backArrowBtn], { length: 2 })("", "", false),
  true,
);
assert.equal(backArrowBtn.clicked, 1);
assert.equal(returnBtn.clicked, 0);
const dataTestBack = mockBtn({ attrs: { "data-test": "back-button" } });
assert.equal(
  await makeNavigate([returnBtn, dataTestBack], { length: 2 })("", "", false),
  true,
);
assert.equal(dataTestBack.clicked, 1);
const crumbBtn = mockBtn({ text: "Sẵn sàng để chấm điểm", top: 40, left: 80 });
assert.equal(
  await makeNavigate([returnBtn, crumbBtn], { length: 2 })("", "", "breadcrumb"),
  true,
);
assert.equal(crumbBtn.clicked, 1);
let historyBacked = 0;
assert.equal(
  await makeNavigate([returnBtn], {
    length: 3,
    back: () => historyBacked++,
  })("", "", "history"),
  true,
);
assert.equal(historyBacked, 1);
assert.equal(returnBtn.clicked, 0);

// Regression test: grading directly from _Teams.json (without SharePoint StudentWork.json).
const teamsOnlyRoster = [
  { name: "Nguyễn Văn An", id: "101", user: "101@dut", student: "101" },
  { name: "Trần Thị Bình", id: "102", user: "102@dut", student: "102" },
];
const teamsOnlyRows = match(
  teamsOnlyRoster,
  [],
  new Map([["Bài tập 1 27/08", NaN]]),
  "Chuyên đề 5",
  new Map(),
  new Map(),
  false,
  true,
).rows.map((r) => ({
  ...r,
  evidence: "Teams",
  origin: "Teams · Ready to grade",
}));
const teamsOnlyReport = applyReady(
  teamsOnlyRows,
  "Aug 27\nBài tập 1 27/08\nDue at 10:00 AM",
  2020,
  {
    "Bài tập 1 27/08":
      "Nguyễn Văn, An\tTurned in\nTrần Thị, Bình\tTurned in 1 hours 15 minutes late",
  },
);
assert.equal(teamsOnlyReport.count, 2);
assert.deepEqual(teamsOnlyRows.map(points), [9, 5]);
assert.equal(tables(teamsOnlyRows, 0, true)[1][1].at(-1), 9);
assert.equal(tables(teamsOnlyRows, 0, true)[1][2].at(-1), 5);

// Regression test for 2.7.9: "Turned in late" (without duration) in status-text- DOM must be accepted.
const lateRow = {
  innerText: "Nguyễn Văn, An\nĐã nộp bài muộn",
  querySelectorAll: (sel) =>
    sel.includes("status-text-") ? [lateStatusEl] : [],
};
const lateStatusEl = {
  textContent: "Đã nộp bài muộn",
  innerText: "Đã nộp bài muộn",
  getClientRects: () => [1],
  closest: (sel) => (sel.includes("role=\"row\"") ? lateRow : null),
  parentElement: lateRow,
  contains: () => false,
};
const domLate = gradeFn({
  body: { innerText: "" },
  querySelectorAll: (sel) =>
    sel.includes("status-text-") ? [lateStatusEl] : [],
})();
assert.deepEqual(domLate.data, ["Nguyễn Văn, An\tTurned in late"]);
assert.deepEqual(domLate.unknown, []);
assert.equal(points({ k: 1, raw: "Turned in 1 years late" }), 2);

// Regression test for 2.7.10: loading header/tab labels ("Cần trả về (55)", "Đã trả bài", "Trạng thái", "Đã nộp") must NOT create fake student rows.
const loadingPage = scanGrades(
  "Bài tập 14/10\nCần trả về (55)\nĐã trả bài\nTrạng thái\nĐã nộp\nChưa nộp",
);
assert.deepEqual(loadingPage.data, []);

// Regression test for 2.7.11: avatar initials prefix ("BĐ Bùi Hải, Đăng", "Đ Đinh Văn Gia, Bảo")
// must match DUT Excel names in applyReady, and grades.js must pick the innermost name span.
const avatarRows = [
  { name: "Bùi Hải Đăng", title: "Bai tap 1 25/11", k: 6, sub: NaN },
  { name: "Đinh Văn Gia Bảo", title: "Bai tap 1 25/11", k: 6, sub: NaN },
];
const avatarRes = applyReady(avatarRows, "", 2026, {
  "Bai tap 1 25/11":
    "BĐ Bùi Hải, Đăng\tTurned in\nĐ Đinh Văn Gia, Bảo\tTurned in 40 minutes late",
});
assert.equal(avatarRes.count, 2);
assert.equal(avatarRes.skipped, 0);
assert.deepEqual(avatarRows.map(points), [9, 7]);
const outerCell = {
  innerText: "BĐ Bùi Hải, Đăng",
  contains: () => false,
  compareDocumentPosition: () => 4,
};
const innerSpan = {
  innerText: "Bùi Hải, Đăng",
  contains: () => false,
  compareDocumentPosition: () => 4,
};
const avatarDomRow = {
  innerText: "BĐ\nBùi Hải, Đăng\nĐã nộp",
  querySelectorAll: (sel) =>
    sel.includes("status-text-") ? [avatarStatusEl] : [outerCell, innerSpan],
};
const avatarStatusEl = {
  textContent: "Đã nộp",
  innerText: "Đã nộp",
  getClientRects: () => [1],
  closest: (sel) => (sel.includes('role="row"') ? avatarDomRow : null),
  parentElement: avatarDomRow,
  contains: () => false,
};
const domAvatar = gradeFn({
  body: { innerText: "" },
  querySelectorAll: (sel) =>
    sel.includes("status-text-") ? [avatarStatusEl] : [],
})();
assert.deepEqual(domAvatar.data, ["Bùi Hải, Đăng\tTurned in"]);
assert.deepEqual(
  scanGrades(
    "Test, A\nĐã nộp bài muộn dưới 1 phút\nTest, B\nĐã nộp bài muộn hơn 2 giờ\nTest, C\nĐã nộp muộn hơn 1 ngày",
  ).data,
  [
    "Test, A\tTurned in 1 minutes late",
    "Test, B\tTurned in 2 hours 1 minutes late",
    "Test, C\tTurned in 1 days late",
  ],
);

// Scope is independent of imported grades, even if every row from B is absent.
import { dutScope, scanCoverage } from "./coverage.ts";
import { averages, exportDut } from "./dut.ts";
import Excel from "exceljs";
const incompleteScan = scanCoverage({
  total: 2,
  partial: true,
  plan: ["A", "B"],
  tasks: [{ title: "A" }],
});
assert.deepEqual(incompleteScan.titles, ["A", "B"]);
assert.match(
  dutScope(incompleteScan.titles, incompleteScan, { A: "ok" }, true)
    .blockers[0],
  /B$/,
);
assert.deepEqual(
  dutScope(["A"], incompleteScan, { A: "ok" }, true).blockers,
  [],
);
assert.equal(
  scanCoverage({ total: 2, partial: true, tasks: [{ title: "A" }] }).unknown,
  true,
);
assert.throws(
  () => scanCoverage({ total: 2, plan: ["A"], tasks: [{ title: "A" }] }),
  /không hợp lệ/,
);
const completeScope = dutScope(["A", "B"], undefined, {}, false);
const gradedA = {
  ...teamsOnlyRows[0],
  aid: "a",
  title: "A",
  raw: "Turned in late",
  k: 1,
};
const gradedB = { ...gradedA, aid: "b", title: "B", raw: "", k: 6 };
applyReady([gradedB], "Aug 27\nB\nDue at 10:00 AM", 2020, {
  B: gradedB.name + "\tViewed",
});
assert.equal(gradedB.k, 6);
assert.equal(points(gradedB), "");
assert.equal(points({ ...gradedB, raw: "Not turned in", k: 2 }), "");
assert.equal(points({ ...gradedB, k: 3, verifiedMissing: true }), "");
assert.equal(
  points({ ...gradedB, missingTeams: true, verifiedMissing: true }),
  "",
);
assert.equal(points({ ...gradedB, verifiedMissing: true }), 0);
assert.deepEqual(grade(gradedA), {
  score: 9,
  source: "Turned in late · 9 điểm mặc định",
});
assert.equal(grade({ ...gradedA, raw: "Turned in 40 minutes late" }).score, 7);
assert.throws(() => averages([gradedA], 1, completeScope, 2), /thiếu bài: B/);
assert.throws(
  () => averages([gradedA], 1, dutScope(["A"], undefined, {}, false), 2),
  /số bài/i,
);
assert.throws(
  () => averages([gradedA, gradedB], 1, completeScope, 2),
  /chưa có điểm/,
);
assert.equal(
  averages(
    [gradedA, { ...gradedB, verifiedMissing: true }],
    1,
    completeScope,
    2,
  ).get(gradedA.student),
  4.5,
);
assert.equal(
  averages(
    [gradedA, { ...gradedB, evidence: "Không có bài", raw: "unknown", missingTeams: true }],
    1,
    completeScope,
    2,
  ).get(gradedA.student),
  4.5,
);

// Exercise the actual DUT workbook export (fake roster, download stub).
const book = new Excel.Workbook();
const sheet = book.addWorksheet("Điểm");
sheet.getCell("B3").value = "MSSV";
sheet.getCell("F4").value = "BT";
sheet.getCell("B5").value = gradedA.student;
sheet.getCell("G5").value = "Giữ nguyên";
const fakeTemplate = new File(
  [await book.xlsx.writeBuffer()],
  "DUT-fixture.xlsx",
);
await assert.rejects(
  exportDut(fakeTemplate, [gradedA], 1, completeScope, 2),
  /thiếu bài: B/,
);
const download = { click() {} };
const exportGlobals = {
  document: globalThis.document,
  setTimeout: globalThis.setTimeout,
};
try {
  globalThis.document = { createElement: () => download };
  globalThis.setTimeout = () => 0;
  await exportDut(
    fakeTemplate,
    [gradedA, { ...gradedB, evidence: "Không có bài", raw: "unknown", missingTeams: true }],
    1,
    completeScope,
    2,
  );
  const output = new Excel.Workbook();
  await output.xlsx.load(await (await fetch(download.href)).arrayBuffer());
  assert.equal(output.worksheets[0].getCell("F5").value, 4.5);
  assert.equal(output.worksheets[0].getCell("G5").value, "Giữ nguyên");
  assert.equal(download.download, fakeTemplate.name);
} finally {
  URL.revokeObjectURL(download.href);
  Object.assign(globalThis, exportGlobals);
}

// Regression tests: ordered cell insertion before G5 and non-matching sheetId -> sheet XML path.
import JSZip from "jszip";
const orderZip = await JSZip.loadAsync(await fakeTemplate.arrayBuffer());
const wbXml = await orderZip.file("xl/workbook.xml").async("string");
orderZip.file("xl/workbook.xml", wbXml.replace(/sheetId="1"/, 'sheetId="7"'));
const relsXml = await orderZip.file("xl/_rels/workbook.xml.rels").async("string");
assert.ok(relsXml.includes("sheet1.xml"));
const orderTemplate = new File(
  [await orderZip.generateAsync({ type: "arraybuffer" })],
  "DUT-sheet7.xlsx",
);
try {
  globalThis.document = { createElement: () => download };
  globalThis.setTimeout = () => 0;
  await exportDut(
    orderTemplate,
    [
      gradedA,
      {
        ...gradedB,
        evidence: "Không có bài",
        raw: "unknown",
        missingTeams: true,
      },
    ],
    1,
    completeScope,
    2,
  );
  const outZip = await JSZip.loadAsync(
    await (await fetch(download.href)).arrayBuffer(),
  );
  const sheetXml = await outZip.file("xl/worksheets/sheet1.xml").async("string");
  const idxF = sheetXml.indexOf('r="F5"');
  const idxG = sheetXml.indexOf('r="G5"');
  assert.ok(idxF > 0 && idxG > 0 && idxF < idxG, "Cell F5 must precede G5");
  assert.equal(outZip.file("xl/worksheets/sheet7.xml"), null);
} finally {
  URL.revokeObjectURL(download.href);
  Object.assign(globalThis, exportGlobals);
}

// Regression test: save() sets proper xlsx MIME type and Vietnamese-safe filename.
import { save as saveExcel } from "./files.ts";
try {
  globalThis.document = { createElement: () => download };
  globalThis.setTimeout = () => 0;
  await saveExcel(tables([gradedA], 0, true), "Lập trình Linux · 24A");
  assert.equal(download.download, "Teams-Lập_trình_Linux_24A.xlsx");
  const blob = await (await fetch(download.href)).blob();
  assert.equal(
    blob.type,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
} finally {
  URL.revokeObjectURL(download.href);
  Object.assign(globalThis, exportGlobals);
}

// Regression test: DUT QT template (F3/F4 = "QT") is accepted and updated cleanly.
const qtBook = new Excel.Workbook();
const qtSheet = qtBook.addWorksheet("Điểm");
qtSheet.getCell("B3").value = "MSSV";
qtSheet.getCell("F3").value = "QT";
qtSheet.getCell("F4").value = "QT";
qtSheet.getCell("B5").value = gradedA.student;
const qtTemplate = new File(
  [await qtBook.xlsx.writeBuffer()],
  "Bang_diem_QT.xlsx",
);
try {
  globalThis.document = { createElement: () => download };
  globalThis.setTimeout = () => 0;
  const qtMsg = await exportDut(
    qtTemplate,
    [
      gradedA,
      {
        ...gradedB,
        evidence: "Không có bài",
        raw: "unknown",
        missingTeams: true,
      },
    ],
    1,
    completeScope,
    2,
  );
  assert.match(qtMsg, /cột QT/);
  const qtOut = new Excel.Workbook();
  await qtOut.xlsx.load(await (await fetch(download.href)).arrayBuffer());
  assert.equal(qtOut.worksheets[0].getCell("F5").value, 4.5);
} finally {
  URL.revokeObjectURL(download.href);
  Object.assign(globalThis, exportGlobals);
}
