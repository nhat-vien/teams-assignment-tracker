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
function colNumber(ref: string) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "").toUpperCase())
    n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

async function resolveSheetPath(
  zip: JSZip,
  sheet: Excel.Worksheet,
): Promise<string> {
  const wbXml = await zip.file("xl/workbook.xml")?.async("string");
  const relsXml = await zip.file("xl/_rels/workbook.xml.rels")?.async("string");
  if (wbXml && relsXml) {
    const sheets = [...wbXml.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => m[1]);
    const attr = (s: string, name: string) =>
      s.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1] || "";
    const match =
      sheets.find((s) => attr(s, "sheetId") === String(sheet.id)) ||
      sheets.find((s) => attr(s, "name") === sheet.name) ||
      sheets[0];
    const rId = match ? attr(match, "r:id") : "";
    if (rId) {
      const rel = [...relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)]
        .map((m) => m[1])
        .find((s) => attr(s, "Id") === rId);
      const target = rel ? attr(rel, "Target") : "";
      if (target) {
        const normalized = target
          .replace(/^\/+/, "")
          .replace(/^xl\//, "")
          .replace(/^\.\//, "");
        const candidate = "xl/" + normalized;
        if (zip.file(candidate)) return candidate;
      }
    }
  }
  return "xl/worksheets/sheet" + sheet.id + ".xml";
}

function insertCellInOrder(rowXml: string, cellRef: string, newCell: string) {
  const targetCol = colNumber(cellRef);
  const closeIdx = rowXml.lastIndexOf("</row>");
  if (closeIdx < 0) return rowXml;
  const openEnd = rowXml.indexOf(">") + 1;
  const inner = rowXml.slice(openEnd, closeIdx);
  const cellPattern = /<c\b[^>]*\br="([A-Z]+\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;
  for (const m of inner.matchAll(cellPattern)) {
    if (colNumber(m[1]) > targetCol) {
      const pos = openEnd + (m.index ?? 0);
      return rowXml.slice(0, pos) + newCell + rowXml.slice(pos);
    }
  }
  return rowXml.slice(0, closeIdx) + newCell + rowXml.slice(closeIdx);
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
  if (!sheet) throw Error("Không tìm thấy trang tính trong tệp Excel.");
  const text = (cell: string) => sheet.getCell(cell).text.trim();
  const b3 = text("B3"),
    f3 = text("F3"),
    f4 = text("F4");
  const headerF = [f3, f4].find((v) =>
    ["BT", "QT"].includes(v.toUpperCase()),
  );
  if (b3.toUpperCase() !== "MSSV" || !headerF)
    throw Error(
      `Tệp Excel "${file.name}" không đúng mẫu bảng điểm DUT: ` +
        `ô B3 đang là "${b3 || "(trống)"}" (cần "MSSV"), ` +
        `ô F3="${f3 || "(trống)"}" / F4="${f4 || "(trống)"}" (cần "BT" hoặc "QT"). ` +
        `Hãy chọn đúng file bảng điểm _BT.xlsx hoặc _QT.xlsx tải từ hệ thống DUT.`,
    );
  const gradeLabel = headerF.toUpperCase();
  const zip = await JSZip.loadAsync(bytes);
  const path = await resolveSheetPath(zip, sheet);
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
      '<row\\b([^>]*\\br="' + i + '"[^>]*)(?:\\s*/>|>([\\s\\S]*?)</row>)',
    );
    const rowMatch = xml.match(rowPattern);
    if (!rowMatch || rowMatch.index === undefined)
      throw Error("Thiếu dòng " + i);
    const row = rowMatch[2] === undefined
      ? "<row" + rowMatch[1] + "></row>"
      : rowMatch[0];
    const pattern = new RegExp(
      '<c\\b(?=[^>]*\\br="' + cell + '")([^>]*?)(?:\\s*/>|>[\\s\\S]*?</c>)',
    );
    const old = row.match(pattern);
    const attrs = old
      ? old[1].replace(/\s+t="[^"]*"/, "")
      : ' r="' + cell + '"';
    const replacement = "<c" + attrs + "><v>" + grades.get(id) + "</v></c>";
    const updatedRow = old
      ? row.replace(pattern, () => replacement)
      : insertCellInOrder(row, cell, replacement);
    xml =
      xml.slice(0, rowMatch.index) +
      updatedRow +
      xml.slice(rowMatch.index + rowMatch[0].length);
    filled.add(id);
  }
  if (!filled.size || filled.size !== grades.size)
    throw Error("Số sinh viên khác mẫu gốc.");
  if (
    existing &&
    !confirm(
      "Có " +
        existing +
        " ô " +
        gradeLabel +
        " đã có điểm. Thay điểm trong bản sao tải xuống?",
    )
  )
    return "Đã hủy xuất.";
  zip.file(path, xml);
  const wbPart = zip.file("xl/workbook.xml");
  if (wbPart) {
    const wbXml = await wbPart.async("string");
    if (/<calcPr\b/.test(wbXml) && !/\bfullCalcOnLoad="1"/.test(wbXml)) {
      const nextWb = wbXml.replace(/<calcPr\b([^>]*?)(\/?>)/, (m, attrs, end) =>
        /\bfullCalcOnLoad=/.test(attrs)
          ? m.replace(/\bfullCalcOnLoad="[^"]*"/, 'fullCalcOnLoad="1"')
          : "<calcPr" + attrs + ' fullCalcOnLoad="1"' + end,
      );
      zip.file("xl/workbook.xml", nextWb);
    }
  }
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
      throw Error("Không xác minh được " + gradeLabel + " dòng " + i);
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body?.appendChild?.(a);
  a.click();
  a.remove?.();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return (
    "Đã xuất bản sao mẫu DUT cho " +
    filled.size +
    " sinh viên. Chỉ cập nhật cột " +
    gradeLabel +
    "."
  );
}
