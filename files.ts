import { prepareRoster } from "./roster.ts";
import Excel from "exceljs";
import Papa from "papaparse";
import { day, date, status, labels, type Row } from "./core.ts";
export const colors = [
  "16785D",
  "AE610B",
  "BF4056",
  "3867BA",
  "66788F",
  "8856BF",
  "986820",
];
export function tint(value: unknown) {
  const k = labels.indexOf(String(value));
  return (
    colors[k] ||
    new Map([
      ["Có tệp", "16785D"],
      ["Submitted", "16785D"],
      ["Working", "A4540A"],
      ["Không có bài", "BF4056"],
      ["Chưa thấy tệp", "A4540A"],
      ["Sửa sau hạn", "A4540A"],
      ["Sửa trước/bằng hạn", "28669A"],
    ]).get(String(value))
  );
}
export async function save(data: (string | number)[][][], source: string) {
  const book = new Excel.Workbook();
  data.forEach((table, i) => {
    const ws = book.addWorksheet(
      ["Chi tiết", "Theo sinh viên", "Theo bài"][i],
      { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] },
    );
    ws.addRows(table);
    if (table.length && table[0]?.length) {
      ws.columns.forEach(
        (c, j) =>
          (c.width = Math.min(
            50,
            Math.max(
              18,
              ...table.slice(0, 300).map((r) => String(r[j] ?? "").length + 5),
            ),
          )),
      );
      ws.autoFilter = {
        from: "A1",
        to: { row: table.length, column: table[0].length },
      };
    }
    ws.eachRow((r, n) => {
      r.height = 22;
      r.eachCell((c) => {
        const tone = tint(c.value);
        if (n === 1 || tone) {
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF" + (n === 1 ? "183553" : tone) },
          };
          c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        }
      });
    });
  });
  const blob = new Blob([await book.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const safeName =
    source
      .normalize("NFC")
      .replace(/[^\p{L}\d_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 90) || "Export";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Teams-" + safeName + ".xlsx";
  document.body?.appendChild?.(a);
  a.click();
  a.remove?.();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export async function read(file: File, roster = false): Promise<Row[]> {
  let lines: any[][];
  if (file.size > 15000000) throw Error("Chọn tệp dưới 15 MB.");
  if (file.name.toLowerCase().endsWith(".csv")) {
    const parsed = Papa.parse<any[]>(await file.text(), {
      skipEmptyLines: "greedy",
    });
    if (parsed.errors.length) throw Error("Kiểm tra dấu phân cách CSV.");
    lines = parsed.data;
  } else {
    const book = new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    lines = [];
    book.worksheets[0].eachRow((r) =>
      lines.push(
        Array.from({ length: r.cellCount }, (_, i) => {
          const c = r.getCell(i + 1);
          return c.value instanceof Date
            ? /h|s/i.test(c.numFmt) || +c.value % 86400000
              ? c.value
              : c.value.toISOString().slice(0, 10)
            : c.text;
        }),
      ),
    );
  }
  if (roster) {
    lines = prepareRoster(lines) as any[][];
  } else {
    const topRows = lines.slice(0, 6).map((r) =>
      r.map((x) =>
        String(x ?? "")
          .normalize("NFC")
          .trim()
          .toLowerCase(),
      ),
    );
    const hasRosterHeaderLater = topRows
      .slice(1)
      .some(
        (cells) =>
          cells.includes("mssv") &&
          cells.some((v) =>
            ["họ tên", "họ và tên", "sinh viên", "full name", "name"].includes(
              v,
            ),
          ),
      );
    if (hasRosterHeaderLater)
      throw Error(
        "Đây là tệp danh sách lớp / bảng điểm DUT. Hãy chọn tệp này ở mục 1 → Danh sách lớp (.xlsx, .csv) phía trên, không nhập ở nút ↑ Nhập Excel / CSV.",
      );
  }
  const headers =
    lines.shift()?.map((x) => String(x).trim().toLowerCase()) || [];
  const seen = new Set<string>();
  let fallback = "";
  const timed = (v: any) =>
    v instanceof Date || /\d{1,2}:\d{2}/.test(String(v)) ? date(v) : NaN;
  const rows = lines
    .filter((a) => a.some(Boolean))
    .map((a, i) => {
      const val = (...names: string[]) =>
        a[headers.findIndex((h) => names.includes(h))] ?? "";
      const text = (...n: string[]) => String(val(...n)).trim();
      const user =
        text("email", "email address", "student email") ||
        text(
          "tài khoản",
          "email",
          "student email",
          "student username",
          "mssv",
          "username",
          "email address",
        );
      const name =
        text(
          "sinh viên",
          "student name",
          "student",
          "họ tên",
          "họ và tên",
          "name",
          "full name",
        ) ||
        [text("last name", "họ"), text("first name", "tên")].join(" ").trim() ||
        user;
      const student = text("mssv", "mã sinh viên", "mã sv", "student id");
      const id = text("id người nhận") || student || user || name;
      const title = roster
        ? "Danh sách lớp"
        : text(
            "bài tập",
            "assignment",
            "assignment title",
            "assignment name",
            "tên bài tập",
          ) ||
          (fallback ||= prompt("Tên bài tập chung của tệp này")?.trim() || "");
      const value = val(
        "hạn nộp",
        "hạn nộp (vn)",
        "due date",
        "due date and time",
        "due datetime",
        "duedatetime",
      );
      const due = timed(value);
      const pending =
        text("ngày hạn gốc") ||
        (!isFinite(due) ? day(date(value)) || "?" : undefined);
      const origin = text("nguồn hạn") || "Tệp có giờ";

      const sub = timed(
        val(
          "nộp lúc",
          "nộp lúc (vn)",
          "submitted date",
          "submitteddatetime",
          "submitted date and time",
          "turned in date",
          "date turned in",
          "ngày nộp",
        ),
      );
      const given = timed(
        val("ngày giao", "assigned date", "assigneddatetime"),
      );
      const cls = text("lớp", "class", "class name") || "Lớp nhập từ tệp",
        aid = text("id bài", "assignment id") || title + "#" + (pending || due);
      const key = JSON.stringify([cls, id, aid]);
      if (!name || !title || seen.has(key))
        throw Error(
          "Dòng " +
            (i + 2) +
            " thiếu tên hoặc trùng người nhận. Xem mẫu Excel và bổ sung mã riêng.",
        );
      seen.add(key);
      const st = text(
        "phân loại",
        "status",
        "trạng thái",
        "turn-in status",
        "submission status",
      );
      return {
        id,
        student,
        evidence: text("sharepoint"),
        names: text("tên tệp"),
        modified: text("sửa cuối (vn)"),
        user,
        name,
        title,
        aid,
        due,
        sub,
        given,
        cls,
        pending: origin === "Thủ công" && isFinite(due) ? undefined : pending,
        origin,
        raw: headers.includes("trạng thái gốc") ? text("trạng thái gốc") : st,
        k: status(st, due, sub),
      };
    });
  if (!rows.length) throw Error("Tệp trống.");
  return rows;
}
