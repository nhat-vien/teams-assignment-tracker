const normalize = (value: unknown) =>
  String(value ?? "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export function prepareRoster(lines: unknown[][]) {
  const locate = (row: unknown[]) => {
    const cells = row.map(normalize);
    return [
      cells.findIndex((v) =>
        ["mssv", "mã sinh viên", "mã sv", "student id"].includes(v),
      ),
      cells.findIndex((v) =>
        [
          "họ tên",
          "họ và tên",
          "sinh viên",
          "student name",
          "full name",
          "name",
        ].includes(v),
      ),
    ];
  };
  const start = lines.findIndex((r) => locate(r).every((i) => i >= 0));
  if (start < 0) return lines;
  const [id, name] = locate(lines[start]);
  const header = lines[start].map(normalize);
  const rows = lines.slice(start + 1).filter((row, i) => {
    const fields = row.map(normalize);
    if (fields[id] === header[id] && fields[name] === header[name])
      return false;
    if (!fields[id] && !fields[name]) return false;
    if (!fields[id] || !fields[name])
      throw Error("Dòng " + (start + i + 2) + " thiếu MSSV hoặc họ tên.");
    return true;
  });
  return [header, ...rows];
}
