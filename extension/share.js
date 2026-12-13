// Runs only in the active SharePoint tab, after a click.
async function readSubmitted(mode) {
  const url = new URL(location.href);
  const path = (
    url.searchParams.get("id") ||
    url.searchParams.get("RootFolder") ||
    decodeURIComponent(url.pathname)
  ).replace(/\/+$/, "");
  const parts = path.split("/");
  const root = parts.findIndex((p) =>
    ["submitted files", "working files"].includes(p.toLowerCase()),
  );
  if (
    root < 0 ||
    !url.hostname.endsWith(".sharepoint.com") ||
    url.protocol !== "https:"
  )
    return {
      error:
        "Mở Student Work → Submitted files hoặc Working files bằng đường dẫn thư mục SharePoint.",
    };
  const source =
    parts[root].toLowerCase() === "working files" ? "working" : "submitted";
  const records = [];
  if (mode === "screen") {
    if (parts.length !== root + 3)
      return {
        error:
          "Mở thư mục của một bài trong Submitted files hoặc Working files → Sinh viên → Bài tập.",
      };
    let skipped = 0;
    for (const cell of document.querySelectorAll(
      '[data-automationid="field-Modified"][title]',
    )) {
      const row = cell.closest('[role="row"]') || cell.parentElement;
      const nameCell = row.querySelector(
        '[data-automationid="field-LinkFilename"],[data-automationid="field-FileLeafRef"],[data-automationid="field-LinkFilenameNoMenu"],[data-automationid="FieldRenderer-name"]',
      );
      const name = (
        nameCell?.querySelector("a,button") || nameCell
      )?.textContent.trim();
      const icon = row.querySelector('[data-automationid="field-DocIcon"] img');
      const stamp = cell.title
        .trim()
        .match(/^(\d+)\/(\d+)\/(\d{4})\s+(\d+):(\d\d)\s*([AP])M$/i);
      if (
        !name ||
        !stamp ||
        !name.includes(".") ||
        /folder/i.test(icon?.alt || "") ||
        row.querySelectorAll('[data-automationid="field-Modified"]').length !==
          1
      ) {
        skipped++;
        continue;
      }
      const [, m, d, y, h, min, amp] = stamp;
      const pad = (x) => String(x).padStart(2, "0");
      const hour = (Number(h) % 12) + (amp.toUpperCase() === "P" ? 12 : 0);
      records.push({
        path: [...parts.slice(root + 1), name].join("/"),
        modified:
          y +
          "-" +
          pad(m) +
          "-" +
          pad(d) +
          "T" +
          pad(hour) +
          ":" +
          min +
          ":00+07:00",
      });
    }
    return { source, records, skipped };
  }
  if (parts.length !== root + 1 || !/^\/(sites|teams)\/[^/]+\//i.test(path))
    return {
      error:
        "Quay lên đúng thư mục Submitted files hoặc Working files để đọc cả lớp.",
    };
  const api =
    location.origin +
    parts.slice(0, 3).map(encodeURIComponent).join("/") +
    "/_api/web/";
  async function get(folder, type) {
    const safe = encodeURIComponent(folder.replaceAll("'", "''"));
    let next =
      api +
      "GetFolderByServerRelativePath(decodedUrl='" +
      safe +
      "')/" +
      type +
      "?$select=Name" +
      (type === "Files" ? ",TimeLastModified" : "") +
      "&$top=500";
    const result = [];
    while (next) {
      const target = new URL(next, location.href);
      if (
        target.origin !== location.origin ||
        !target.pathname.includes("/_api/web/")
      )
        throw Error("Đường dẫn không hợp lệ.");
      const r = await fetch(target, {
        redirect: "error",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      if (!r.ok)
        throw Error(
          "SharePoint HTTP " + r.status + ". Kiểm tra quyền đọc hoặc thử ZIP.",
        );
      const data = await r.json();
      if (!Array.isArray(data.value))
        throw Error("Không đọc được danh sách SharePoint.");
      result.push(...data.value);
      next = data["odata.nextLink"] || data["@odata.nextLink"];
    }
    return result;
  }
  try {
    const students = await get(path, "Folders");
    for (const student of students) {
      const base = path + "/" + student.Name;
      const tasks = await get(base, "Folders");
      for (const task of tasks) {
        const files = await get(base + "/" + task.Name, "Files");
        for (const f of files)
          records.push({
            path: [student.Name, task.Name, f.Name].join("/"),
            modified: f.TimeLastModified,
          });
      }
    }
    return { source, records, students: students.length };
  } catch (e) {
    return { error: e.message };
  }
}
function openShare(tabId) {
  document.body.innerHTML =
    '<h2>SharePoint → Tracker</h2><p>Trong Student Work, mở <b>Submitted files hoặc Working files</b> để đọc tên và giờ sửa tệp của lớp. Chỉ đọc tệp trực tiếp trong thư mục từng bài. Giữ cửa sổ này mở.</p><button id="all">Đọc cả lớp</button> <button id="one">Đọc bài đang mở</button><p id="state" role="status">Đọc một bài chỉ lấy dòng đã tải trên màn hình. Cần múi giờ UTC+7 và định dạng Mỹ.</p><button disabled id="save">Tải danh sách JSON</button><p>Chọn JSON ở mục 2 trong Tracker, cùng danh sách lớp và Teams Posts. Giờ sửa tệp không xác nhận giờ nộp.</p>';
  const state = document.querySelector("#state"),
    save = document.querySelector("#save");
  async function read(mode) {
    save.disabled = true;
    const buttons = document.querySelectorAll("#all,#one");
    buttons.forEach((b) => (b.disabled = true));
    state.textContent = "Đang đọc… Không đóng cửa sổ tiện ích.";
    try {
      const [{ result: r }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: readSubmitted,
        args: [mode],
      });
      if (!r || r.error) throw Error(r?.error || "Không đọc được trang.");
      state.textContent =
        (r.students != null ? r.students + " thư mục sinh viên. " : "") +
        r.source +
        " • " +
        r.records.length +
        " tệp." +
        (r.skipped
          ? " Bỏ qua " + r.skipped + " dòng chưa rõ tên hoặc giờ."
          : "");
      if (!r.records.length) return;
      save.disabled = false;
      save.onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify({
                format: "Tracker-SP1",
                source: r.source,
                records: r.records,
              }),
            ],
            { type: "application/json" },
          ),
        );
        a.download =
          r.source === "working"
            ? "Working-Tracker.json"
            : "Submitted-Tracker.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      };
    } catch (e) {
      state.textContent = e.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  document.querySelector("#all").onclick = () => read("class");
  document.querySelector("#one").onclick = () => read("screen");
}
