// Keep the expected selection separate from the rows available for grading.
export type DutScope = {
  titles: string[];
  blockers: string[];
};

export const titleKey = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\/\\:*?"<>|_\s]+/g, " ")
    .trim()
    .toLowerCase();

export function scanCoverage(input: {
  tasks: { title: string; incomplete?: boolean }[];
  plan?: unknown;
  total?: number;
  partial?: boolean;
}) {
  const scanned = input.tasks.map((t) => t.title.trim());
  const plan = input.plan === undefined ? scanned : input.plan;
  if (
    !Array.isArray(plan) ||
    plan.some((v) => typeof v !== "string" || !titleKey(v)) ||
    new Set(plan.map(titleKey)).size !== plan.length ||
    scanned.some((s) => !plan.includes(s)) ||
    (input.plan !== undefined && input.total !== plan.length)
  )
    throw Error("Danh sách bài dự kiến trong _Teams.json không hợp lệ.");
  return {
    titles: plan as string[],
    incomplete: input.tasks
      .filter((t) => t.incomplete)
      .map((t) => t.title.trim()),
    unknown:
      input.plan === undefined &&
      (input.total > scanned.length ||
        (input.partial === true &&
          !(
            input.total === scanned.length &&
            input.tasks.some((t) => t.incomplete)
          ))),
  };
}

export function dutScope(
  titles: string[],
  scan: ReturnType<typeof scanCoverage> | undefined,
  statuses: Record<string, string>,
  checkTeams: boolean,
): DutScope {
  const blockers: string[] = [];
  if (scan?.unknown)
    blockers.push(
      "Bản quét cũ còn thiếu bài nhưng không có danh sách đầy đủ. Nhập bản quét đủ hoặc quét tiếp bằng tiện ích mới.",
    );
  const missing = checkTeams
    ? titles.filter(
        (title) => !Object.hasOwn(statuses, title) || !statuses[title]?.trim(),
      )
    : [];
  const incomplete = new Set(scan?.incomplete.map(titleKey));
  const unread = titles.filter((title) => incomplete.has(titleKey(title)));
  if (missing.length)
    blockers.push("Chưa có dữ liệu Teams cho: " + missing.join("; "));
  if (unread.length)
    blockers.push("Quét chưa đủ sinh viên: " + unread.join("; "));
  return { titles, blockers };
}
