import JSZip from "jszip";
import Excel from "exceljs";
import { points, type Row } from "./core.ts";
import { type DutScope } from "./coverage.ts";

export function averages(
  rows: Row[],
  decimals: number,
  scope: DutScope,
  expectedCount: number,
) {
  if (scope.blockers.length) throw Error(scope.blockers.join(" "));
  const expected = new Set(scope.titles);
  if (
    !Number.isSafeInteger(expectedCount) ||
    expectedCount < 1 ||
    expected.size !== expectedCount
  )
    throw Error(
      "Nhập số bài cần tính BT theo danh sách gốc. Số này phải khớp với các bài đã chọn.",
    );
  const actual = new Set(rows.map((r) => r.title));
  const missing = [...expected].filter((title) => !actual.has(title));
  if (missing.length) throw Error("Báo cáo thiếu bài: " + missing.join("; "));
  if (
    actual.size !== expected.size ||
    new Set(rows.map((r) => r.aid)).size !== expected.size
  )
    throw Error("Báo cáo có bài ngoài danh sách hoặc bài bị trùng.");
  const idsByTitle = new Map<string, string>();
  const titlesById = new Map<string, string>();
  for (const { aid, title } of rows) {
    if (
      (idsByTitle.has(title) && idsByTitle.get(title) !== aid) ||
      (titlesById.has(aid) && titlesById.get(aid) !== title)
    )
      throw Error("Tên và mã bài tập không khớp duy nhất.");
    idsByTitle.set(title, aid);
    titlesById.set(aid, title);
  }
  const ids = new Map<string, Map<string, number>>();

  let missingId = 0;
  const missingScores: string[] = [];
  for (const r of rows) {
    const score = points(r);
    if (!r.student) {
      missingId++;
      continue;
    }
    if (score === "") {
      missingScores.push(r.name + " – " + r.title);
      continue;
    }
    if (!ids.has(r.student)) ids.set(r.student, new Map());
    const grades = ids.get(r.student);
    if (grades.has(r.aid)) throw Error("Trùng MSSV và bài tập.");
    grades.set(r.aid, score);
  }
  if (missingId || missingScores.length) {
    const parts = [];
    if (missingId) parts.push("Thiếu MSSV ở " + missingId + " dòng");
    if (missingScores.length)
      parts.push(
        "Còn " +
          missingScores.length +
          " dòng chưa có điểm (" +
          missingScores.slice(0, 3).join("; ") +
          (missingScores.length > 3 ? "; …" : "") +
          ")",
      );
    throw Error(
      parts.join(". ") +
        ". Bấm nút 'Chỉ xem cần xác minh' bên dưới để kiểm tra trước khi xuất.",
    );
  }
  const result = new Map<string, number>();
  const unit = 10 ** decimals;
  for (const [id, grades] of ids) {
    if (grades.size !== expected.size)
      throw Error("Chưa đủ bài của từng sinh viên.");
    result.set(
      id,
      Math.round(
        ([...grades.values()].reduce((a, b) => a + b, 0) * unit) /
          expected.size,
      ) / unit,
    );
  }
  return result;
}
export async function exportDut(
  file: File,
  rows: Row[],
  decimals: number,
  scope: DutScope,
  expectedCount: number,
) {
  if (!file.name.toLowerCase().endsWith(".xlsx"))
    throw Error(
      "Chọn bảng điểm DUT .xlsx gốc làm danh sách lớp rồi đối chiếu lại.",
    );
  const grades = averages(rows, decimals, scope, expectedCount);
  const bytes = await file.arrayBuffer();
  const book = new Excel.Workbook();
  await book.xlsx.load(bytes);
  const sheet = book.worksheets[0];
  const text = (cell: string) => sheet.getCell(cell).text.trim();
  if (
    text("B3").toUpperCase() !== "MSSV" ||
    ![text("F3"), text("F4")].includes("BT")
  )
    throw Error("Cần mẫu bảng điểm DUT có MSSV tại B3 và BT tại F3 hoặc F4.");
  const zip = await JSZip.loadAsync(bytes);
  const path = "xl/worksheets/sheet" + sheet.id + ".xml";
  const part = zip.file(path);
  if (!part) throw Error("Không tìm thấy trang điểm gốc.");
  let xml = await part.async("string");
  const filled = new Set<string>();
  let existing = 0;
  for (let i = 5; i <= sheet.rowCount; i++) {
    const id = text("B" + i);
    if (!id) continue;
    if (!grades.has(id) || filled.has(id))
      throw Error("Kiểm tra MSSV tại dòng " + i);
    const cell = "F" + i;
    if (text(cell)) existing++;
    const rowPattern = new RegExp(
      '<row\\b[^>]*\\br="' + i + '"[^>]*>[\\s\\S]*?</row>',
    );
    const row = xml.match(rowPattern)?.[0];
    if (!row) throw Error("Thiếu dòng " + i);
    const pattern = new RegExp(
      '<c\\b(?=[^>]*\\br="' + cell + '")([^>]*?)(?:\\s*/>|>[\\s\\S]*?</c>)',
    );
    const old = row.match(pattern);
    const attrs = old
      ? old[1].replace(/\s+t="[^"]*"/, "")
      : ' r="' + cell + '"';
    const replacement = "<c" + attrs + "><v>" + grades.get(id) + "</v></c>";
    xml = xml.replace(row, () =>
      old
        ? row.replace(pattern, () => replacement)
        : row.replace("</row>", replacement + "</row>"),
    );
    filled.add(id);
  }
  if (!filled.size || filled.size !== grades.size)
    throw Error("Số sinh viên khác mẫu gốc.");
  if (
    existing &&
    !confirm(
      "Có " + existing + " ô BT đã có điểm. Thay điểm trong bản sao tải xuống?",
    )
  )
    return "Đã hủy xuất.";
  zip.file(path, xml);
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const check = new Excel.Workbook();
  await check.xlsx.load(await blob.arrayBuffer());
  for (let i = 5; i <= sheet.rowCount; i++) {
    const id = text("B" + i);
    if (id && check.worksheets[0].getCell("F" + i).value !== grades.get(id))
      throw Error("Không xác minh được BT dòng " + i);
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  return (
    "Đã xuất bản sao mẫu DUT cho " +
    filled.size +
    " sinh viên. Chỉ cập nhật cột BT."
  );
}
