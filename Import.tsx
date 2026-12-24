import { readyDates, applyReady, readyStatus } from "./ready.ts";
import { dutScope, scanCoverage, titleKey, type DutScope } from "./coverage.ts";
import { fmt, date, isNotTurnedIn } from "./core.ts";
import React, { useState } from "react";
import JSZip from "jszip";
import { posts, type Row } from "./core.ts";
import { read } from "./files";
import { combine, match } from "./match.ts";
import { missingSharePointAssignments, sharePointUrl } from "./sharepoint.ts";
export default function Import({
  accept,
  invalidate,
}: {
  invalidate: () => void;
  accept: (rows: Row[], file: File, unmatched: number, scope: DutScope) => void;
}) {
  const [cls, set] = useState(""),
    [year, y] = useState(new Date().getFullYear()),
    [text, paste] = useState(""),
    [roster, list] = useState<File>(),
    [work, setWork] = useState<File>(),
    [archive, zip] = useState<File>(),
    [sharepoint, setSharepoint] = useState<File>(),
    [studentWorkLink, setStudentWorkLink] = useState(""),
    [sourceInfo, setSourceInfo] = useState(""),
    [shareInfo, setShareInfo] = useState(""),
    [msg, note] = useState(""),
    [other, warn] = useState<string[]>([]),
    [busy, wait] = useState(false);
  const [folders, setFolders] = useState<string[]>([]),
    [omit, exclude] = useState<string[]>([]),
    [direct, mode] = useState(true),
    [teamsOnly, setTeamsOnly] = useState(false);
  const [ready, setReady] = useState(""),
    [statuses, setStatuses] = useState<Record<string, string>>({});
  const [scan, setScan] = useState<ReturnType<typeof scanCoverage>>();
  const [manual, setManual] = useState<Record<string, string>>({});
  const dueFor = readyDates(ready, year);
  const sharePointHref =
    sharePointUrl(studentWorkLink) ||
    "https://m365.cloud.microsoft/launch/sharepoint";
  async function importBatch(file: File) {
    if (!file) return;
    wait(true);
    try {
      if (file.size > 15000000) throw Error("Tệp quá lớn.");
      const input = JSON.parse(await file.text());
      if (
        input.format !== "Tracker-Teams1" ||
        !Array.isArray(input.tasks) ||
        !input.tasks.length
      )
        throw Error("Cần tệp _Teams.json từ tiện ích 2.6.");
      const coverage = scanCoverage(input);
      const key = (s: string) =>
        s
          .normalize("NFC")
          .replace(/[\/\\:*?"<>|]/g, "_")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
      const inventory = [...folders];
      const next = new Map<string, string>(),
        blocks = [];
      const warnings = [];
      const canonical = (title: string) => {
        let matched = inventory.filter((f) => key(f) === key(title));
        if (!matched.length)
          matched = inventory.filter((f) => titleKey(f) === titleKey(title));
        if (matched.length > 1) throw Error("Không khớp duy nhất bài " + title);
        if (matched.length) return matched[0];
        inventory.push(title);
        return title;
      };
      if (
        folders.length &&
        !coverage.titles.some((title) =>
          folders.some((folder) => titleKey(folder) === titleKey(title)),
        )
      )
        throw Error(
          "Không có bài nào khớp lớp đang mở. Kiểm tra lại tệp _Teams.json.",
        );
      const mappedPlan = coverage.titles.map(canonical);
      if (new Set(mappedPlan).size !== mappedPlan.length)
        throw Error("Trùng tên bài khi đối chiếu hai nguồn.");
      for (const t of input.tasks) {
        const title = canonical(t.title.trim());
        if (next.has(title)) throw Error("Trùng dữ liệu bài " + title);
        if (
          !Array.isArray(t.rows) ||
          !t.rows.length ||
          typeof t.deadline !== "string"
        )
          throw Error("Thiếu dữ liệu bài " + t.title);
        next.set(title, t.rows.join("\n"));
        blocks.push(t.deadline);
        warnings.push(
          t.title + " · " + t.rows.length + " dòng · " + (t.warning || ""),
        );
      }
      if (
        !confirm(
          "Nhập " +
            input.group +
            " vào " +
            cls +
            "? Nạp trạng thái từ " +
            next.size +
            " bài. Không tự bỏ chọn bài còn thiếu.",
        )
      )
        return;
      setStatuses(Object.fromEntries(next));
      setReady(blocks.join("\n"));
      setManual({});
      setFolders(inventory);
      setScan({
        ...coverage,
        titles: mappedPlan,
        incomplete: coverage.incomplete.map(canonical),
      });
      note(
        "Đã nhập " +
          next.size +
          "/" +
          inventory.length +
          " bài từ Teams. Bài thiếu vẫn được giữ trong danh sách tính điểm. Kiểm tra năm và sĩ số trước khi đối chiếu.",
      );
      setWarnings(warnings);
    } catch (e) {
      note(e.message);
    } finally {
      wait(false);
    }
  }
  const [warnings, setWarnings] = useState<string[]>([]);
  async function chooseArchive(f: File) {
    zip(f);
    setSharepoint(undefined);
    setShareInfo("");
    setTeamsOnly(false);
    setScan(undefined);
    setWarnings([]);
    setReady("");
    setManual({});
    setStatuses({});
    setStudentWorkLink("");
    setFolders([]);
    exclude([]);
    note("");
    setSourceInfo("");
    warn([]);
    if (!f?.name.toLowerCase().endsWith(".json")) {
      mode(false);
      if (f) setSourceInfo("Đã chọn ZIP cũ: " + f.name + ". Cần chọn thêm Working riêng nếu muốn đối chiếu tệp nháp.");
      return;
    }
    wait(true);
    try {
      if (f.size > 15000000) throw Error("JSON quá lớn.");
      const input = JSON.parse(await f.text());
      if (input.format === "Tracker-Teams1") {
        if (!Array.isArray(input.tasks) || !input.tasks.length)
          throw Error("Tệp _Teams.json không có bài tập nào.");
        const nextStatuses: Record<string, string> = {};
        const blocks: string[] = [];
        const names: string[] = [];
        const warns: string[] = [];
        const seenTitles = new Set<string>();
        for (const t of input.tasks) {
          if (
            typeof t?.title !== "string" ||
            !t.title.trim() ||
            !Array.isArray(t.rows) ||
            !t.rows.length ||
            typeof t.deadline !== "string"
          )
            throw Error("Thiếu dữ liệu bài " + (t?.title || "không rõ tên"));
          const title = t.title.trim();
          const normTitle = title
            .normalize("NFC")
            .replace(/\s+/g, " ")
            .toLowerCase();
          if (seenTitles.has(normTitle))
            throw Error("Trùng tên bài trong _Teams.json: " + title);
          seenTitles.add(normTitle);
          names.push(title);
          nextStatuses[title] = t.rows.join("\n");
          blocks.push(t.deadline);
          warns.push(
            title +
              " · " +
              t.rows.length +
              "/" +
              (t.expected || "?") +
              " dòng" +
              (t.warning ? " · " + t.warning : ""),
          );
        }
        if (input.group && !cls.trim()) set(String(input.group));
        const coverage = scanCoverage(input);
        setScan(coverage);
        setFolders(coverage.titles);
        setStatuses(nextStatuses);
        setReady(blocks.join("\n"));
        setWarnings(warns);
        setTeamsOnly(true);
        mode(true);
        setSourceInfo("Đã chọn " + f.name + ": " + names.length + " bài từ Teams. Chọn thêm StudentWork.json ở ô kế tiếp để xác nhận tệp của các dòng Đã xem.");
        note(
          "Đã đọc " +
            names.length +
            (input.total ? "/" + input.total : "") +
            " bài trực tiếp từ _Teams.json" +
            (input.partial ? " (bản tạm chưa đủ tất cả bài)" : "") +
            ". Chọn danh sách lớp DUT và bổ sung StudentWork.json từ SharePoint nếu cần kiểm tra bài đã tải nhưng chưa bấm Nộp.",
        );
        return;
      }
      if (input.format !== "Tracker-SP2") {
        mode(false);
        setSourceInfo("Đã chọn JSON cũ: " + f.name + ". Chọn thêm Working riêng ở ô bên dưới.");
        return;
      }
      if (
        input.complete !== true ||
        !Array.isArray(input.submitted?.records) ||
        !Array.isArray(input.working?.records)
      )
        throw Error("StudentWork.json chưa đọc đủ Submitted files và Working files.");
      const exactLink = sharePointUrl(input.studentWorkUrl);
      if (exactLink) setStudentWorkLink(exactLink);
      const titles = new Map<string, string>();
      for (const source of [input.submitted, input.working]) {
        for (const value of [
          ...(source?.assignments || []),
          ...(source?.records || []).map((r) => r.path.split("/")[1]),
        ]) {
          if (typeof value !== "string" || !value.trim())
            throw Error("Thiếu tên thư mục bài.");
          titles.set(
            value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase(),
            value,
          );
        }
      }
      const names = [...titles.values()].sort((a, b) =>
        a.localeCompare(b, "vi", { numeric: true }),
      );
      if (!names.length)
        throw Error(
          "Không tìm thấy bài. Đọc lại Student Work với tiện ích 2.3.",
        );
      setFolders(names);
      mode(true);
      setSourceInfo(
        "Đã chọn " +
          f.name +
          ": " +
          input.submitted.records.length +
          " tệp Submitted, " +
          input.working.records.length +
          " tệp Working, " +
          names.length +
          " bài."
      );
      note(
        "Đã đọc StudentWork.json: " +
          input.submitted.records.length +
          " tệp Submitted, " +
          input.working.records.length +
          " tệp Working, " +
          names.length +
          " bài. Chọn danh sách lớp, kiểm tra bài được tính điểm, rồi bấm Đối chiếu lớp. Có thể nhập thêm _Teams.json ở mục 3 để đối chiếu trạng thái.",
      );
    } catch (e) {
      note(e.message);
      zip(undefined);
      setSourceInfo("");
    } finally {
      wait(false);
    }
  }
  async function chooseSharepoint(f: File) {
    setSharepoint(undefined);
    setShareInfo("");
    if (!f) return;
    try {
      if (f.size > 15000000 || !f.name.toLowerCase().endsWith(".json"))
        throw Error("Chọn StudentWork.json dưới 15 MB.");
      const input = JSON.parse(await f.text());
      if (
        input.format !== "Tracker-SP2" ||
        input.complete !== true ||
        !Array.isArray(input.submitted?.records) ||
        !Array.isArray(input.working?.records)
      )
        throw Error("Cần StudentWork.json đã quét đủ Submitted files và Working files.");
      const selectedTitles = folders.filter((title) => !omit.includes(title));
      const missing = missingSharePointAssignments(selectedTitles, input);
      if (selectedTitles.length && missing.length === selectedTitles.length)
        throw Error("Không thấy bài nào trùng giữa _Teams.json và StudentWork.json. Kiểm tra đúng lớp.");
      setSharepoint(f);
      const exactLink = sharePointUrl(input.studentWorkUrl);
      if (exactLink) setStudentWorkLink(exactLink);
      const hasCreated = input.working.records.some(
        (record: any) => typeof record?.created === "string",
      );
      setShareInfo(
        "Đã bổ sung " + f.name + ": " +
          input.submitted.records.length + " tệp Submitted, " +
          input.working.records.length + " tệp Working." +
          (missing.length
            ? " Có " + missing.length + " bài chưa khớp thư mục; bỏ chọn bài đó ở mục 2 hoặc quét lại đúng lớp."
            : " Bấm Cập nhật từ Teams + SharePoint để cập nhật các dòng Đã xem.") +
          (!hasCreated && input.working.records.length
            ? " JSON này thiếu giờ tạo tệp; quét lại bằng tiện ích 2.8.2 để tính điểm trễ."
            : "")
      );
      note("Đã chọn JSON bổ sung từ SharePoint. Bấm Cập nhật từ Teams + SharePoint để tính lại điểm.");
    } catch (e) {
      note(e.message);
    }
  }
  const deadlines = new Map<string, string>();
  const times = direct
    ? new Map<string, number>(
        folders.filter((f) => !omit.includes(f)).map((f) => [f, NaN]),
      )
    : posts(text, year, deadlines);
  const scope = dutScope(
    [...times.keys()],
    direct ? scan : undefined,
    statuses,
    direct &&
      (teamsOnly ||
        !!scan ||
        Object.values(statuses).some((value) => value.trim())),
  );
  async function go() {
    wait(true);
    note("Đang đọc…");
    warn([]);
    try {
      if (!roster || !cls.trim())
        throw Error("Nhập tên lớp và chọn danh sách sinh viên.");

      if (direct && !times.size)
        throw Error(
          "Chọn StudentWork.json hoặc _Teams.json và ít nhất một bài tập.",
        );
      if (!times.size || (!direct && (year < 2000 || year > 2100)))
        throw Error("Kiểm tra năm và mẫu bài đăng cùng ngày.");
      const people = await read(roster, true);
      if (people.length * times.size > 30000)
        throw Error("Chia nhỏ theo nhóm bài, tối đa 30.000 dòng.");
      let rows: Row[];
      let other: string[] = [];
      if (teamsOnly && direct && !sharepoint) {
        rows = match(
          people,
          [],
          times,
          cls.trim(),
          deadlines,
          new Map(),
          false,
          true,
        ).rows.map((r) => ({
          ...r,
          evidence: "Teams",
          origin: "Teams · Ready to grade",
        }));
      } else {
        const sourceFile = teamsOnly && sharepoint ? sharepoint : archive;
        let pair;
        if (
          sourceFile?.name.toLowerCase().endsWith(".json") &&
          sourceFile.size <= 15000000
        ) {
          const input = JSON.parse(await sourceFile.text());
          if (input.format === "Tracker-SP2") {
            if (
              input.complete !== true ||
              !Array.isArray(input.submitted?.records) ||
              !Array.isArray(input.working?.records)
            )
              throw Error("Thiếu một nguồn. Hãy đọc lại cả hai thư mục.");
            pair = input;
            if (teamsOnly && sharepoint) {
              const missing = missingSharePointAssignments(times.keys(), input);
              if (missing.length)
                throw Error(
                  "SharePoint chưa khớp " + missing.length +
                    " bài: " + missing.slice(0, 3).join(" · ") +
                    ". Bỏ chọn ở mục 2 hoặc quét lại đúng lớp."
                );
            }
          }
        }
        async function readSource(archive: File, working: boolean) {
          if (archive?.size > 300 * 1024 * 1024)
            throw Error("Chọn ZIP dưới 300 MB.");
          const modified = new Map<string, number>();
          const created = new Map<string, number>();
          const isJSON = archive?.name.toLowerCase().endsWith(".json");
          if (isJSON) {
            if (archive.size > 15000000) throw Error("JSON quá lớn.");
            const input = pair
              ? {
                  format: "Tracker-SP1",
                  source: working ? "working" : "submitted",
                  records: working
                    ? pair.working.records
                    : pair.submitted.records,
                }
              : JSON.parse(await archive.text());
            if (input.partial)
              throw Error(
                "Không chấm cả lớp từ dữ liệu một bài. Hãy đọc cả hai thư mục.",
              );
            if (
              (working && input.source !== "working") ||
              (!working && input.source === "working")
            )
              throw Error(
                "Kiểm tra nguồn JSON. Working files cần tiện ích 2.1.",
              );
            if (input.format !== "Tracker-SP1" || !Array.isArray(input.records))
              throw Error("Chọn JSON xuất từ tiện ích Teams Tracker.");
            for (const item of input.records) {
              if (
                typeof item.path !== "string" ||
                item.path.split("/").length !== 3 ||
                typeof item.modified !== "string" ||
                !/(Z|[+-]\d\d:\d\d)$/i.test(item.modified) ||
                !Number.isFinite(Date.parse(item.modified))
              )
                throw Error("Đường dẫn hoặc giờ sửa tệp không hợp lệ.");
              modified.set(item.path, Date.parse(item.modified));
              if (item.created != null) {
                if (
                  typeof item.created !== "string" ||
                  !/(Z|[+-]\d\d:\d\d)$/i.test(item.created) ||
                  !Number.isFinite(Date.parse(item.created))
                )
                  throw Error("Giờ tạo tệp không hợp lệ.");
                created.set(item.path, Date.parse(item.created));
              }
            }
          }
          const files = isJSON
            ? [...modified.keys()]
            : archive
              ? Object.values(
                  (await JSZip.loadAsync(await archive.arrayBuffer())).files,
                )
                  .filter((f) => !f.dir)
                  .map((f) => f.name)
              : [];
          if (archive && !files.length && !isJSON)
            throw Error("Không tìm thấy tệp trong ZIP.");
          if (
            files.some((f) =>
              f
                .split("/")
                .some(
                  (p) =>
                    p.toLowerCase() ===
                    (working ? "submitted files" : "working files"),
                ),
            )
          )
            throw Error("Chọn đúng ô Submitted và Working.");
          return match(
            people,
            working
              ? files.map((f) => f.replace(/(^|\/)working files\//i, "$1"))
              : files,
            times,
            cls.trim(),
            deadlines,
            modified,
            Boolean(archive),
            direct,
            created,
          );
        }
        if (work && !sourceFile)
          throw Error("Cần Submitted files trước khi chấm Working.");
        const first = await readSource(sourceFile, false),
          second = await readSource(pair ? sourceFile : work, true);
        other = [...first.other, ...second.other].filter(
          (path) => !direct || !omit.includes(path.split("/")[1]),
        );
        rows = combine(first.rows, second.rows);
      }
      const report = direct ? applyReady(rows, ready, year, statuses) : null;
      if (direct)
        for (const r of rows)
          if (Object.hasOwn(manual, r.title) && manual[r.title]) {
            r.due = date(manual[r.title]);
            r.origin = "Thủ công";
            r.pending = undefined;
            if (isNotTurnedIn(r.raw)) r.k = readyStatus(r, r.raw);
          }
      accept(rows, roster, other.length, scope);
      warn(other);
      note(
        (report && (ready || Object.keys(statuses).length)
          ? "Teams ghép được " +
            report.count +
            "/" +
            rows.length +
            " trạng thái, bỏ qua " +
            report.skipped +
            " dòng chưa rõ. "
          : "") +
          people.length +
          " sinh viên • " +
          times.size +
          " bài" +
          (teamsOnly && !sharepoint
            ? ". Kiểm tra hạn nộp và sĩ số trước khi xuất."
            : " • " +
              rows.filter((r) => ["Submitted", "Working"].includes(r.evidence))
                .length +
              " lượt có tệp • " +
              other.length +
              " tệp chưa ghép. Kiểm tra số bài và thư mục trước khi xuất."),
      );
    } catch (e) {
      note("Chưa thay báo cáo. " + e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <details open>
        <summary>Chấm điểm từ MS Teams hoặc Student Work</summary>
        <fieldset disabled={busy} onChangeCapture={invalidate}>
          <strong>1. Chọn danh sách lớp và tệp nguồn</strong>
          <div style={{ margin: "12px 0", padding: 14, border: "1px solid #c9ddd6", borderRadius: 9 }}>
            <strong>Đọc tệp đã tải lên nhưng chưa bấm Nộp</strong>
            <ol>
              <li>Trong Teams của lớp, mở <b>Tệp → Mở trong SharePoint</b>, rồi tìm thư viện <b>Student Work</b>.</li>
              <li>Tại Student Work, bấm tiện ích Teams Tracker → <b>Đọc cả hai thư mục và tải JSON</b>. Chờ tải xong tệp <b>StudentWork.json</b>.</li>
              <li>Nếu đã chọn <b>_Teams.json</b>, nhập StudentWork.json ở ô <b>Bổ sung SharePoint</b> bên dưới. Nếu chưa có _Teams.json, có thể chọn StudentWork.json làm tệp nguồn chính.</li>
            </ol>
            <p>
              <a className="button" href={sharePointHref} target="_blank" rel="noopener noreferrer">
                {sharePointUrl(studentWorkLink) ? "Mở Student Work ↗" : "Mở SharePoint ↗"}
              </a>
            </p>
            <label>
              Liên kết Student Work của lớp (tùy chọn; JSON mới sẽ điền tự động)
              <input
                type="url"
                value={studentWorkLink}
                placeholder="https://ten-truong.sharepoint.com/sites/ten-lop/..."
                onChange={(e) => setStudentWorkLink(e.target.value)}
              />
            </label>
          </div>
          <div className="flex">
            <label>
              Tên lớp và học kỳ
              <input
                value={cls}
                placeholder="Linux 24A • HK1"
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <label>
              Danh sách lớp (.xlsx, .csv)
              <input
                id="roster"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => {
                  const f = e.target.files[0];
                  list(f);
                  if (f && !cls.trim()) set(f.name.replace(/\.[^.]+$/, ""));
                }}
              />
            </label>
            <label>
              Tệp nguồn: _Teams.json, StudentWork.json hoặc ZIP cũ
              <input
                id="archive"
                type="file"
                accept=".zip,.json"
                onChange={(e) => chooseArchive(e.target.files[0])}
              />
            </label>
            {sourceInfo && <p role="status" style={{ width: "100%" }}>{sourceInfo}</p>}
            {teamsOnly && direct && (
              <label>
                Bổ sung SharePoint: chọn StudentWork.json để cập nhật bài đã tải nhưng chưa bấm Nộp
                <input
                  id="sharepoint-update"
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    await chooseSharepoint(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            {shareInfo && <p role="status" style={{ width: "100%" }}>{shareInfo}</p>}
            {!direct && (
              <>
                <label>
                  Working riêng (chỉ bản cũ)
                  <input
                    type="file"
                    id="work"
                    accept=".json,.zip"
                    onChange={(e) => setWork(e.target.files[0])}
                  />
                </label>
                <label>
                  Năm giao
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => y(+e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          <p>
            <b>_Teams.json</b> cho biết ai đang “Đã xem” nhưng không xác nhận có tệp.
            Bổ sung <b>StudentWork.json</b> từ SharePoint sẽ ghép Submitted files,
            Working files và giờ tạo tệp vào các bài đã quét từ Teams. Sau đó bấm
            <b> Đối chiếu lớp</b> để cập nhật điểm.
          </p>
          <label>
            <input
              type="checkbox"
              checked={!direct}
              onChange={(e) => {
                mode(!e.target.checked);
                if (e.target.checked) {
                  setSharepoint(undefined);
                  setShareInfo("");
                }
              }}
            />{" "}
            Dùng Teams Posts để lấy hạn nộp hoặc nhập hai tệp cũ
          </label>
          {!direct ? (
            <div>
              {" "}
              <label htmlFor="paste-posts">
                <strong>Dán danh sách bài tập vào đây (Ctrl + V)</strong>
              </label>{" "}
              <textarea
                aria-label="Thông báo Teams"
                id="paste-posts"
                style={{
                  width: "100%",
                  padding: 12,
                  border: "2px solid #13876c",
                  borderRadius: 9,
                  fontSize: 16,
                  marginTop: 8,
                }}
                rows={4}
                value={text}
                placeholder={"9/21 8:44 AM\nBai tap 21/09\nDue Sep 21"}
                onChange={(e) => paste(e.target.value)}
              />
              <p role="status">
                {text.trim()
                  ? "Đọc được " +
                    times.size +
                    " tên bài. Kiểm tra danh sách bên dưới trước khi đối chiếu."
                  : "Trong tiện ích Teams Posts, bấm Sao chép bài tập. Sau đó bấm vào khung xanh bên trên và nhấn Ctrl + V."}
              </p>
              {[...times].map(([title, t]) => (
                <div key={title}>
                  <b>{title}</b> ·{" "}
                  {isFinite(t)
                    ? "Hạn " +
                      deadlines.get(title).split("-").reverse().join("/")
                    : "Trùng tên, hãy kiểm tra"}
                </div>
              ))}
              <p>
                Chỉ ước tính 75 phút cho bài hết hạn cùng ngày. Với bài khác
                ngày, hãy kiểm tra giờ hạn.
              </p>
            </div>
          ) : (
            <div style={{ margin: "15px 0" }}>
              <strong>
                2. Chọn bài tính điểm ({times.size}/{folders.length})
              </strong>
              <p>
                Kiểm tra cả các thư mục trống. Bỏ chọn bài không giao cho cả lớp
                trước khi đối chiếu.
              </p>
              {scope.blockers.map((message) => (
                <p role="alert" key={message}>
                  {message}
                </p>
              ))}
              {folders.map((f) => (
                <label
                  key={f}
                  style={{ display: "inline-block", marginRight: 18 }}
                >
                  <input
                    type="checkbox"
                    checked={!omit.includes(f)}
                    onChange={(e) =>
                      exclude(
                        e.target.checked
                          ? omit.filter((v) => v !== f)
                          : [...omit, f],
                      )
                    }
                  />
                  {f}
                </label>
              ))}
              {!!folders.length && (
                <details open={teamsOnly}>
                  <summary>3. Đối chiếu trạng thái Teams và hạn nộp ({teamsOnly ? "đã nạp từ _Teams.json" : "tùy chọn"})</summary>
                  <label>
                    Chọn _Teams.json đã quét từ Teams (tùy chọn)
                    <input
                      type="file"
                      accept=".json"
                      onChange={(e) => {
                        importBatch(e.target.files[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                  <p>
                    Chọn đúng lớp trên Teams Web. Dùng tiện ích 2.6 hoặc sao
                    chép từ tiêu đề ngày đến giờ hạn. Kiểm tra năm và múi giờ
                    Việt Nam.
                  </p>
                  <label>
                    Năm hạn nộp
                    <input
                      type="number"
                      min="2000"
                      max="2100"
                      value={year}
                      onChange={(e) => y(+e.target.value)}
                    />
                  </label>
                  <textarea
                    rows={5}
                    style={{ width: "100%" }}
                    placeholder={
                      "Sep 16th Wednesday\nBai tap 16/09\nDue at 11:40 AM"
                    }
                    value={ready}
                    onChange={(e) => setReady(e.target.value)}
                  />
                  <p>
                    Mở từng bài bên dưới để dán hai cột Name và Status của đúng
                    bài. Nếu thiếu hạn, mở tên bài và nhập ngày giờ trực tiếp.
                  </p>
                  {[...times.keys()].map((f) => (
                    <details key={f}>
                      <summary>
                        {f} ·{" "}
                        {fmt(date(manual[f]) || dueFor(f)) ||
                          "Chưa ghép được hạn"}{" "}
                        {Object.hasOwn(statuses, f) && statuses[f]
                          ? " · Đã nhập"
                          : ""}
                      </summary>
                      <label>
                        Hạn thủ công (giờ Việt Nam)
                        <input
                          type="datetime-local"
                          value={Object.hasOwn(manual, f) ? manual[f] : ""}
                          onChange={(e) =>
                            setManual({ ...manual, [f]: e.target.value })
                          }
                        />
                      </label>
                      <textarea
                        rows={4}
                        style={{ width: "100%" }}
                        placeholder={
                          "Nguyễn Văn, An\tTurned in\nTrần Minh, Bình\tTurned in 11 hours late"
                        }
                        value={Object.hasOwn(statuses, f) ? statuses[f] : ""}
                        onChange={(e) =>
                          setStatuses({ ...statuses, [f]: e.target.value })
                        }
                      />
                    </details>
                  ))}
                </details>
              )}
            </div>
          )}
          <button className="primary" onClick={go}>
            {teamsOnly && sharepoint ? "Cập nhật từ Teams + SharePoint" : "Đối chiếu lớp"}
          </button>{" "}
          {location.protocol !== "file:" && (
            <a href="/TeamsPosts.zip" download>
              Tải tiện ích Edge / Chrome
            </a>
          )}
          <p>
            Chấm theo phút trễ. Tệp Working có giờ tạo được trừ 1 điểm so với
            mức trễ tương ứng; thiếu giờ tạo cần kiểm tra. Với
            StudentWork.json chỉ cần chọn một tệp, bỏ qua ô Working riêng. Chỉ
            đọc tên tệp trong ZIP. Thiếu tệp chưa đủ kết luận không nộp. Mọi cặp
            sinh viên và bài đều cần đối chiếu với Teams trước khi tính điểm.
          </p>
          <strong style={{ fontSize: 14 }}>{msg}</strong>
          {!!other.length && (
            <details>
              <summary>Tệp chưa ghép (tối đa 100)</summary>
              {other.slice(0, 100).map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </details>
          )}
        </fieldset>
      </details>
    </section>
  );
}
