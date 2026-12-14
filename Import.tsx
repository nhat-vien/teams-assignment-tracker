import { readyDates, applyReady, readyStatus } from "./ready.ts";
import { dutScope, scanCoverage, titleKey, type DutScope } from "./coverage.ts";
import { fmt, date, isNotTurnedIn } from "./core.ts";
import React, { useState } from "react";
import JSZip from "jszip";
import { posts, type Row } from "./core.ts";
import { read } from "./files";
import { combine, match } from "./match.ts";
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
    setTeamsOnly(false);
    setScan(undefined);
    setWarnings([]);
    setReady("");
    setManual({});
    setStatuses({});
    setFolders([]);
    exclude([]);
    note("");
    warn([]);
    if (!f?.name.toLowerCase().endsWith(".json")) {
      mode(false);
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
        note(
          "Đã đọc " +
            names.length +
            (input.total ? "/" + input.total : "") +
            " bài trực tiếp từ _Teams.json" +
            (input.partial ? " (bản tạm chưa đủ tất cả bài)" : "") +
            ". Chọn danh sách lớp DUT, kiểm tra năm hạn nộp rồi bấm Đối chiếu lớp.",
        );
        return;
      }
      if (input.format !== "Tracker-SP2") {
        mode(false);
        return;
      }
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
    } catch (e) {
      note(e.message);
      zip(undefined);
    } finally {
      wait(false);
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
      if (teamsOnly && direct) {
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
        let pair;
        if (
          archive?.name.toLowerCase().endsWith(".json") &&
          archive.size <= 15000000
        ) {
          const input = JSON.parse(await archive.text());
          if (input.format === "Tracker-SP2") {
            if (
              input.complete !== true ||
              !Array.isArray(input.submitted?.records) ||
              !Array.isArray(input.working?.records)
            )
              throw Error("Thiếu một nguồn. Hãy đọc lại cả hai thư mục.");
            pair = input;
          }
        }
        async function readSource(archive: File, working: boolean) {
          if (archive?.size > 300 * 1024 * 1024)
            throw Error("Chọn ZIP dưới 300 MB.");
          const modified = new Map<string, number>();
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
          );
        }
        if (work && !archive)
          throw Error("Cần Submitted files trước khi chấm Working.");
        const first = await readSource(archive, false),
          second = await readSource(pair ? archive : work, true);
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
          (teamsOnly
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
          <strong>
            1. Chọn bảng điểm DUT và tệp JSON (_Teams.json hoặc
            StudentWork.json)
          </strong>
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
              _Teams.json, StudentWork.json hoặc ZIP cũ
              <input
                id="archive"
                type="file"
                accept=".zip,.json"
                onChange={(e) => chooseArchive(e.target.files[0])}
              />
            </label>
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
            Có thể chọn trực tiếp <b>_Teams.json</b> quét từ MS Teams để chấm
            ngay (không cần SharePoint), hoặc chọn <b>StudentWork.json</b> rồi
            nhập thêm <b>_Teams.json</b> ở mục 3 để đối chiếu tệp nháp Working.
          </p>
          <label>
            <input
              type="checkbox"
              checked={!direct}
              onChange={(e) => mode(!e.target.checked)}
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
                  <summary>
                    3. Teams → Ready to grade (
                    {teamsOnly ? "đã nạp từ _Teams.json" : "tùy chọn"})
                  </summary>
                  <label>
                    Nhập nhiều bài từ _Teams.json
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
            Đối chiếu lớp
          </button>{" "}
          {location.protocol !== "file:" && (
            <a href="/TeamsPosts.zip" download>
              Tải tiện ích Edge / Chrome
            </a>
          )}
          <p>
            Chấm theo phút trễ. Tệp Working cần kiểm tra trước khi cho điểm. Với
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
