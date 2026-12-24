// Runs only in the active SharePoint tab, after a click.
async function readSubmitted(mode) {
  const url = new URL(location.href);
  const path = (
    url.searchParams.get("id") ||
    url.searchParams.get("RootFolder") ||
    decodeURIComponent(url.pathname)
  )
    .replace(/\/Forms\/[^/]+\.aspx$/i, "")
    .replace(/\/+$/, "");
  const parts = path.split("/");
  const groupName =
    document.querySelector("#SiteHeaderTitle")?.textContent.trim() ||
    document
      .querySelector('[data-automationid="SiteHeaderTitle"]')
      ?.textContent.trim() ||
    parts[2] ||
    "SharePoint";
  const root = parts.findIndex((p) =>
    ["submitted files", "working files"].includes(p.toLowerCase()),
  );
  if (
    (root < 0 && mode !== "both") ||
    !url.hostname.endsWith(".sharepoint.com") ||
    url.protocol !== "https:"
  )
    return {
      error:
        "Mở Student Work → Submitted files hoặc Working files bằng đường dẫn thư mục SharePoint.",
    };
  const source =
    parts[root]?.toLowerCase() === "working files" ? "working" : "submitted";
  const libraryPath = root >= 0 ? parts.slice(0, root).join("/") : path;
  const libraryUrl = new URL(location.origin);
  libraryUrl.pathname =
    libraryPath.split("/").map(encodeURIComponent).join("/") +
    "/Forms/AllItems.aspx";
  libraryUrl.searchParams.set("id", libraryPath);
  const studentWorkUrl = libraryUrl.href;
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
    return { groupName, source, records, skipped, studentWorkUrl };
  }
  if (
    (mode !== "both" && parts.length !== root + 1) ||
    !/^\/(sites|teams)\/[^/]+\//i.test(path)
  )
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
      (type === "Files" ? ",TimeCreated,TimeLastModified" : "") +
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
  async function scan(folder) {
    const assignments = new Set();
    const students = await get(folder, "Folders"),
      records = [];
    const queue = students.filter((s) => s.Name !== "Forms").map((s) => s.Name);
    async function worker() {
      while (queue.length) {
        const student = queue.shift();
        const base = folder + "/" + student;
        for (const task of await get(base, "Folders")) {
          assignments.add(task.Name);
          const taskPath = base + "/" + task.Name;
          for (const f of await get(taskPath, "Files")) {
            records.push({
              path: [student, task.Name, f.Name].join("/"),
              created: f.TimeCreated,
              modified: f.TimeLastModified,
            });
          }
        }
      }
    }
    await Promise.all([worker(), worker()]);
    return {
      records,
      assignments: [...assignments].sort(),
      students: students.length,
    };
  }
  try {
    if (mode !== "both")
      return { groupName, source, studentWorkUrl, ...(await scan(path)) };
    const library = root >= 0 ? parts.slice(0, root).join("/") : path;
    const folders = await get(library, "Folders");
    const find = (name) =>
      folders.find((f) => f.Name.toLowerCase() === name)?.Name;
    const sub = find("submitted files"),
      work = find("working files");
    if (!sub || !work)
      throw Error(
        "Chưa thấy đủ hai thư mục. Mở Student Work hoặc Submitted files rồi thử lại.",
      );
    const submitted = await scan(library + "/" + sub);
    const working = await scan(library + "/" + work);
    return {
      groupName,
      studentWorkUrl,
      format: "Tracker-SP2",
      complete: true,
      submitted,
      working,
    };
  } catch (e) {
    return { error: e.message };
  }
}
function shareFileName(groupName, source) {
  const raw =
    groupName
      .normalize("NFC")
      .replace(/[^\p{L}\p{M}\p{N}-]+/gu, "_")
      .replace(/^_+|_+$/g, "") || "SharePoint";
  const prefix =
    raw.length > 140 ? raw.slice(0, 90) + "_" + raw.slice(-48) : raw;
  return (
    prefix + "_" + (source ? source + "-Tracker" : "StudentWork") + ".json"
  );
}
function openShare(tabId) {
  document.body.innerHTML =
    '<h2>Student Work → Tracker</h2><p>Mở Student Work nơi có cả Submitted files và Working files. Giữ cửa sổ này mở cho đến khi tải xong.</p><button id="both">Đọc cả hai thư mục và tải JSON</button><p id="state" role="status">Tệp Working chưa bấm Nộp: điểm theo hạn trừ 1 nếu có giờ tạo. Không có tệp: 0 điểm.</p><button disabled id="save">Tải lại JSON</button><details><summary>Đọc riêng để kiểm tra</summary><button id="all">Một thư mục</button> <button id="one">Bài đang mở</button></details>';
  const state = document.querySelector("#state"),
    save = document.querySelector("#save");
  async function read(mode) {
    const buttons = document.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    save.onclick = null;
    state.textContent = "Đang đọc tên, giờ tạo và giờ sửa tệp. Giữ cửa sổ mở…";
    try {
      const [{ result: r }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: readSubmitted,
        args: [mode],
      });
      if (!r || r.error) throw Error(r?.error || "Không đọc được trang.");
      const both = mode === "both";
      const data = both
        ? r
        : {
            format: "Tracker-SP1",
            groupName: r.groupName,
            studentWorkUrl: r.studentWorkUrl,
            source: r.source,
            records: r.records,
            partial: mode === "screen",
          };
      const filename = shareFileName(r.groupName, both ? null : r.source);
      state.style.overflowWrap = "anywhere";
      state.textContent = both
        ? "Submitted: " +
          r.submitted.records.length +
          " tệp · Working: " +
          r.working.records.length +
          " tệp. Chọn " +
          filename +
          " tại ô Bổ sung SharePoint nếu đã chọn _Teams.json, hoặc ô Tệp nguồn trong Tracker."
        : r.source + " • " + r.records.length + " tệp. " + filename;
      save.onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(data)], { type: "application/json" }),
        );
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      };
      save.disabled = false;
      save.click();
    } catch (e) {
      state.textContent = "Chưa xuất dữ liệu. " + e.message;
    } finally {
      buttons.forEach((b) => {
        if (b !== save) b.disabled = false;
      });
    }
  }
  document.querySelector("#both").onclick = () => read("both");
  document.querySelector("#all").onclick = () => read("class");
  document.querySelector("#one").onclick = () => read("screen");
}
