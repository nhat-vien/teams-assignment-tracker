// Inject only in the selected Teams frame. Never click grading controls.
async function navigate(title, due, alternate = false) {
  const clean = (s) =>
    String(s || "")
      .normalize("NFC")
      .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .replace(/[\u00a0\u202f]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const localized = (s) =>
    clean(
      String(s || "")
        .normalize("NFC")
        .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
        .replace(/[\u00a0\u202f]/g, " ")
        .replace(
          /(?:đến hạn|hết hạn|hạn(?: chót)?(?: nộp(?: bài)?)?|đáo hạn|phải nộp)(?:\s+(?:lúc|vào|vào lúc|là))*\s*:?\s*(\d{1,2})[:h]([0-5]\d)(?:[ \t]*(SA|CH|AM|PM|sáng|chiều|tối))?/gi,
          (raw, h, m, period) => {
            if (+h > 23) return raw;
            const pm = period ? /^(CH|PM|chiều|tối)$/i.test(period) : +h >= 12;
            return (
              "\nDue at " +
              (+h % 12 || 12) +
              ":" +
              m +
              " " +
              (pm ? "PM" : "AM") +
              "\n"
            );
          },
        ),
    );
  const unsafeLink = (el) => {
    const link = el.closest("a[href]");
    if (!link) return false;
    try {
      return (
        link.target === "_blank" ||
        new URL(link.href, location.href).origin !== location.origin
      );
    } catch {
      return true;
    }
  };
  const getRoots = () => {
    const list = [document];
    for (const root of list) {
      for (const el of root.querySelectorAll?.("*") || []) {
        if (el.shadowRoot && !list.includes(el.shadowRoot))
          list.push(el.shadowRoot);
      }
    }
    return list;
  };
  const controls = () => {
    const out = [];
    for (const root of getRoots()) {
      for (const el of root.querySelectorAll?.(
        'button,[role=button],a[href],[role=link],[role=listitem],[role=tab],[tabindex="0"]',
      ) || []) {
        if (
          el.getClientRects?.().length &&
          !el.disabled &&
          el.getAttribute?.("aria-disabled") !== "true" &&
          (!el.href ||
            (el.target !== "_blank" &&
              new URL(el.href, location.href).origin === location.origin))
        )
          out.push(el);
      }
    }
    return out;
  };
  const clickElement = (el) => {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect?.() || {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    };
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    el.focus?.({ preventScroll: true });
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      if (!el.isConnected) break;
      const EventType =
        type.startsWith("pointer") && typeof PointerEvent !== "undefined"
          ? PointerEvent
          : MouseEvent;
      el.dispatchEvent?.(
        new EventType(type, {
          view: window,
          bubbles: true,
          composed: true,
          cancelable: true,
          button: 0,
          buttons: type.endsWith("down") ? 1 : 0,
          clientX: x,
          clientY: y,
          pointerType: "mouse",
          pointerId: 1,
          isPrimary: true,
          detail: 1,
        }),
      );
    }
    if (el.isConnected) el.click?.();
    return true;
  };
  const stripArrows = (s) => clean(s).replace(/^[<‹«←\u2190\u2039\s]+/, "");
  const isDangerAction = (el) => {
    const label = clean(
      [
        el.getAttribute?.("aria-label"),
        el.getAttribute?.("title"),
        el.innerText,
        el.getAttribute?.("data-test"),
        el.getAttribute?.("data-tid"),
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (
      /^(?:sẵn sàng để chấm điểm|ready to grade)$/i.test(
        stripArrows(el.getAttribute?.("aria-label") || el.innerText || ""),
      )
    )
      return false;
    return /(?:^|[\s([{-])(?:return|trả bài|trả về|cần trả|chấm điểm|grade|delete|xóa|edit|chỉnh sửa|create|tạo|export|xuất|reassign|giao lại|excuse|miễn|submit|post|save|lưu)(?:$|[\s)\]}:.,!?])/i.test(
      label,
    );
  };
  const tryBack = () => {
    if (alternate === "history") {
      if (typeof history !== "undefined" && history.length > 1) {
        history.back();
        return true;
      }
      return false;
    }
    const all = controls().filter(
      (el) => !el.closest?.("form") && !isDangerAction(el),
    );
    const labelOf = (el) =>
      stripArrows(
        el.getAttribute?.("aria-label") ||
          el.getAttribute?.("title") ||
          el.innerText ||
          "",
      );
    const textOf = (el) => stripArrows(el.innerText || "");
    const backRe =
      /^(?:back(?:\s+to\s+(?:assignments|ready to grade|list|class))?|(?:quay|trở)\s+(?:lại|về)(?:\s+(?:bài tập|danh sách(?: bài tập)?|trang bài tập|sẵn sàng để chấm điểm|lớp))?)$/i;
    const isBackAttr = (el) => {
      const a = [
        el.getAttribute?.("data-test"),
        el.getAttribute?.("data-tid"),
        el.id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return (
        /(?:^|[-_])back(?:[-_]|$)|goback|backbutton/.test(a) &&
        !el.closest?.('[role="row"],tr,[role="dialog"]')
      );
    };
    const isReadyTab = (el) =>
      /^(?:sẵn sàng để chấm điểm|ready to grade)$/i.test(labelOf(el)) &&
      el.getAttribute?.("aria-selected") !== "true" &&
      el.getAttribute?.("aria-current") !== "page";
    if (alternate === "tab") {
      const tabs = all.filter(isReadyTab);
      return tabs.length === 1 ? clickElement(tabs[0]) : false;
    }
    if (alternate === "breadcrumb") {
      const crumbs = all.filter((el) => {
        const rect = el.getBoundingClientRect?.() || { top: 0, left: 0 };
        if (rect.top > 240 || rect.left > 600) return false;
        const l = labelOf(el);
        const t = textOf(el);
        return (
          /^(?:sẵn sàng để chấm điểm|ready to grade|bài tập|assignments)$/i.test(
            l || t,
          ) &&
          el.getAttribute?.("aria-selected") !== "true" &&
          el.getAttribute?.("aria-current") !== "page"
        );
      });
      const leafCrumbs = crumbs.filter(
        (el) => !crumbs.some((other) => other !== el && el.contains?.(other)),
      );
      if (leafCrumbs.length) {
        const preferred =
          leafCrumbs.find((el) =>
            /sẵn sàng để chấm điểm|ready to grade/i.test(
              labelOf(el) || textOf(el),
            ),
          ) || leafCrumbs[0];
        return clickElement(preferred);
      }
      const iconBack = all.filter((el) => {
        const rect = el.getBoundingClientRect?.() || {
          top: 999,
          left: 999,
          width: 999,
          height: 999,
        };
        if (
          rect.top > 180 ||
          rect.left > 180 ||
          rect.width > 64 ||
          rect.height > 64
        )
          return false;
        const meta = [
          el.getAttribute?.("aria-label"),
          el.getAttribute?.("title"),
          el.getAttribute?.("data-icon-name"),
          el.className,
          el.innerHTML?.slice(0, 300),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return /back|arrow.?left|chevron.?left|navigate.?back/.test(meta);
      });
      if (iconBack.length === 1) return clickElement(iconBack[0]);
      return false;
    }
    const hits = all.filter(
      (el) =>
        isBackAttr(el) || backRe.test(labelOf(el)) || backRe.test(textOf(el)),
    );
    let targets = hits.filter(
      (el) => !hits.some((other) => other !== el && el.contains?.(other)),
    );
    if (targets.length > 1) {
      const specific = targets.filter(
        (el) =>
          isBackAttr(el) ||
          /(?:assignments|ready to grade|bài tập|danh sách|sẵn sàng)/i.test(
            labelOf(el) || textOf(el),
          ),
      );
      if (specific.length === 1) targets = specific;
    }
    if (targets.length === 1) return clickElement(targets[0]);
    return false;
  };
  const titleSelector = '[data-test="assignment-card-title-class-view"]';
  function tryClick() {
    if (title) {
      const matches = Array.from(
        document.querySelectorAll(titleSelector),
      ).filter(
        (el) =>
          el.getClientRects().length &&
          clean(el.textContent.normalize("NFC")) === clean(title),
      );
      if (matches.length > 1) return false;
      if (matches.length === 1) {
        const label = matches[0];
        for (
          let node = label.parentElement;
          node && node !== document.body;
          node = node.parentElement
        ) {
          if (node.querySelectorAll(titleSelector).length !== 1) break;
          if (!localized(node.innerText).includes(clean(due))) continue;
          if (label.closest('[aria-disabled="true"],[disabled],form'))
            return false;
          const card = label.closest(
            'button,[role=button],a[href],[role=link],[role=listitem],[tabindex="0"],[tabindex="-1"]',
          );
          const clickable =
            card && card.querySelectorAll(titleSelector).length === 1
              ? card
              : node;
          if (
            unsafeLink(clickable) ||
            clickable.closest("form,[disabled],[aria-disabled=true]")
          )
            return false;
          label.scrollIntoView({ block: "center", behavior: "instant" });
          if (alternate === "guide") {
            label.animate(
              [
                { backgroundColor: "#ffe08a", outline: "3px solid #edaa12" },
                { backgroundColor: "#fff2c4", outline: "3px solid #f9c74f" },
              ],
              { duration: 900, iterations: 80, direction: "alternate" },
            );
            return true;
          }
          const rect = label.getBoundingClientRect();
          const x = rect.left + rect.width / 2,
            y = rect.top + rect.height / 2;
          const top = document.elementFromPoint(x, y);
          const target = alternate
            ? clickable
            : top &&
                clickable.contains(top) &&
                !top.closest(
                  "input,select,textarea,[role=menu],[aria-haspopup=menu]",
                ) &&
                (top === label || label.contains(top) || top === clickable)
              ? top
              : label;
          if (
            unsafeLink(target) ||
            target.closest("form,[disabled],[aria-disabled=true]")
          )
            return false;
          if (alternate) clickable.focus({ preventScroll: true });
          for (const type of [
            "pointerdown",
            "mousedown",
            "pointerup",
            "mouseup",
            "click",
          ]) {
            if (!target.isConnected) break;
            const EventType = type.startsWith("pointer")
              ? PointerEvent
              : MouseEvent;
            target.dispatchEvent(
              new EventType(type, {
                view: window,
                bubbles: true,
                composed: true,
                cancelable: true,
                button: 0,
                buttons: type.endsWith("down") ? 1 : 0,
                clientX: x,
                clientY: y,
                pointerType: "mouse",
                pointerId: 1,
                isPrimary: true,
                detail: 1,
              }),
            );
          }
          if (alternate && clickable.isConnected) {
            clickable.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "Enter",
                code: "Enter",
                bubbles: true,
                composed: true,
                cancelable: true,
              }),
            );
          }
          return true;
        }
        return false;
      }
    }
    if (!title) return tryBack();
    if (alternate === "guide") return false;
    const hits = controls().filter((el) => {
      const text = localized(el.innerText);
      return (
        text.includes(clean(due)) &&
        (text.match(/Due at /gi) || []).length === 1 &&
        (el.innerText
          .split(/[\n\t]+/)
          .map(clean)
          .includes(clean(title)) ||
          text === clean(title + " " + due)) &&
        (!el.closest("form") || el.type !== "submit")
      );
    });
    const targets = hits.filter(
      (el) => !hits.some((other) => other !== el && el.contains(other)),
    );
    if (targets.length !== 1) return false;
    return clickElement(targets[0]);
  }
  if (tryClick()) return true;
  if (!title) return false;
  const containers = new Map();
  for (const el of [
    ...controls(),
    ...document.querySelectorAll(titleSelector),
  ]) {
    if (!el.matches(titleSelector) && !/Due at /i.test(localized(el.innerText)))
      continue;
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (
        node.clientHeight > 0 &&
        node.scrollHeight > node.clientHeight + 2 &&
        (node === document.scrollingElement ||
          (node.clientHeight >= 80 &&
            /auto|scroll|overlay/.test(getComputedStyle(node).overflowY)))
      ) {
        containers.set(node, (containers.get(node) || 0) + 1);
        break;
      }
    }
  }
  const box = [...containers].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!box) return false;
  const old = box.scrollTop;
  box.scrollTop = 0;
  for (let i = 0; i < 160 && box.isConnected; i++) {
    await new Promise((done) => setTimeout(done, 250));
    if (tryClick()) return true;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) break;
    box.scrollTop += Math.max(
      40,
      Math.min(Math.floor(box.clientHeight * 0.35), 260),
    );
  }
  box.scrollTop = old;
  return false;
}
const $ = (id) => document.getElementById(id);
const active = async () =>
  (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
let job = null,
  busy = false,
  paused = false,
  cancelled = false,
  key,
  tabId;
let currentTitle = "";
function pendingTasks(job) {
  const done = new Set(
    job.tasks.filter((t) => !t.incomplete).map((t) => t.title),
  );
  return job.plan.filter((t) => !done.has(t.title));
}
function mergeBackup(plan, input, group) {
  if (
    input?.format !== "Tracker-Teams1" ||
    input.group !== group ||
    !Array.isArray(input.tasks) ||
    !input.tasks.length ||
    input.total !== plan.length
  )
    throw Error("Tệp tạm không khớp tên lớp hoặc tổng số bài.");
  const unique = new Set();
  return input.tasks.map((t) => {
    const task = plan.find(
      (p) => p.title === t.title && p.deadline === t.deadline,
    );
    if (
      !task ||
      unique.has(t.title) ||
      !Array.isArray(t.rows) ||
      !t.rows.length ||
      t.rows.some((row) => typeof row !== "string" || !row.includes("\t")) ||
      (!t.incomplete && t.expected && t.rows.length !== t.expected)
    )
      throw Error(
        "Không thể xác minh bài trong tệp tạm. Kiểm tra tên bài, hạn và sĩ số.",
      );
    unique.add(t.title);
    return {
      ...task,
      rows: t.rows,
      incomplete: t.incomplete === true,
      expected: Number(t.expected) || 0,
      warning: String(t.warning || "Đã khôi phục"),
    };
  });
}
function combineReads(task, reads, previous) {
  const valid = reads.filter(
    (r) =>
      r.matchesTitle &&
      r.openTitle === task.title &&
      r.kind === "Name và Status" &&
      r.data.length,
  );
  if (!valid.length) return null;
  const latest = valid.at(-1);
  const expected = Number(
    latest.expected || valid[0].expected || previous?.expected || 0,
  );
  const rows = new Map(),
    blocked = new Set();
  const key = (line) =>
    line
      .split("\t")[0]
      .normalize("NFC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  const statusOf = (line) =>
    (line.split("\t")[1] || "")
      .normalize("NFC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  for (const r of valid) {
    for (const name of r.ambiguous || []) blocked.add(key(name));
    for (const line of r.data) {
      const k = key(line);
      if (rows.has(k) && statusOf(rows.get(k)) !== statusOf(line))
        blocked.add(k);
      rows.set(k, line);
    }
  }
  if (latest.incomplete && previous?.rows?.length)
    for (const line of previous.rows)
      if (!rows.has(key(line))) rows.set(key(line), line);
  for (const k of blocked) rows.delete(k);
  if (!rows.size) return null;
  const mismatch = valid.some((r) => r.expected && r.expected !== expected);
  const incomplete = !!(
    blocked.size ||
    mismatch ||
    (!expected && !latest.rosterDOM && rows.size <= 2) ||
    (expected ? rows.size !== expected : latest.incomplete) ||
    latest.bottomReached === false
  );
  const warning = incomplete
    ? "Chưa đủ · " +
      rows.size +
      "/" +
      (expected || "?") +
      " · " +
      latest.warning
    : latest.incomplete
      ? "Đã ghép đủ hai lượt quét."
      : latest.warning;
  return { ...task, rows: [...rows.values()], expected, warning, incomplete };
}
const channel = crypto.randomUUID();
chrome.runtime?.onMessage?.addListener((event, sender, reply) => {
  if (
    event?.type !== "tracker-progress" ||
    event.report !== channel ||
    sender.tab?.id !== tabId
  )
    return;
  if (busy && !paused && !cancelled)
    $("msg").textContent =
      currentTitle +
      " · " +
      event.count +
      "/" +
      (event.expected || "?") +
      " sinh viên";
  reply(cancelled || !busy);
});
const store = chrome.storage.session;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
function render(message) {
  const done = job?.tasks.length || 0,
    total = job?.plan.length || 0;
  const complete = total > 0 && !pendingTasks(job).length;
  $("restore").hidden = !!job || busy;
  $("remaining").textContent = job
    ? "Cần quét hoặc bổ sung · " +
      pendingTasks(job)
        .map((t) => t.title)
        .join(" · ")
    : "";
  $("remaining").hidden = !job || complete;
  $("group").disabled = busy || !!job;
  $("start").hidden = !!job || busy;
  $("resume").hidden = !job || busy || complete;
  $("pause").hidden = !busy;
  $("pause").disabled = paused || cancelled;
  $("cancel").hidden = !busy && !job;
  $("cancel").textContent = complete
    ? "Xóa phiên · Quét lớp khác"
    : "Hủy và xóa tiến độ";
  $("save").hidden = !done;
  $("save").textContent = complete
    ? "Tải lại JSON"
    : "Tải tạm " + done + " bài đã đọc";
  $("stats").textContent = total
    ? "Đã lưu " +
      done +
      "/" +
      total +
      " bài · " +
      job.tasks.filter((t) => t.incomplete).length +
      " bài chưa đủ dòng"
    : "Chưa có bài đã lưu";
  document.querySelector("progress").value = total
    ? (total - pendingTasks(job).length) / total
    : 0;
  $("msg").textContent = message;
  $("log").replaceChildren(
    ...(job?.tasks || []).map((t) => {
      const li = document.createElement("li");
      li.textContent =
        t.title +
        " · " +
        t.rows.length +
        "/" +
        (t.expected || "?") +
        " sinh viên" +
        (t.incomplete ? " · " + t.warning : "");
      li.title = t.warning;
      return li;
    }),
  );
}
function save() {
  if (!job?.tasks.length) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify({
          format: "Tracker-Teams1",
          group: job.group,
          tasks: job.tasks,
          total: job.plan.length,
          plan: job.plan.map((t) => t.title),
          partial: pendingTasks(job).length > 0,
        }),
      ],
      { type: "application/json" },
    ),
  );
  a.download =
    job.group.replace(/[^\p{L}\d_-]+/gu, "_").slice(0, 95) +
    (!pendingTasks(job).length ? "" : "_partial") +
    "_Teams.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function guard() {
  if (cancelled) throw Error("Đã hủy.");
  if ((await active())?.id !== tabId)
    throw Error("Quay lại tab Teams ban đầu.");
}
async function scan() {
  if (busy) return;
  const group = $("group").value.trim();
  if (!group) return render("Điền tên lớp và học kỳ.");
  busy = true;
  paused = cancelled = false;
  render("Đang đọc danh sách hạn nộp…");
  let message = "";
  try {
    const tab = await active();
    if (
      !tab?.url ||
      ![
        "https://teams.microsoft.com",
        "https://teams.cloud.microsoft",
      ].includes(new URL(tab.url).origin)
    )
      throw Error(
        "Mở Teams Web và bấm lại biểu tượng tiện ích để cấp quyền đọc tab.",
      );
    if (tab.id !== tabId) throw Error("Mở lại bảng bên từ tab ban đầu.");
    $("grant").hidden = true;
    const read = async (allFrames, scroll) =>
      chrome.scripting.executeScript({
        target: { tabId, allFrames },
        func: readGrades,
        args: [scroll, null, job?.plan.map((t) => t.title) || ""],
      });
    const main = await read(false, false);
    let list = [],
      reason = "";
    try {
      list = await read(true, true);
    } catch (e) {
      reason = e.message;
    }
    await guard();
    let found = list.filter(
      (x) => x.result?.kind === "hạn nộp" && x.result.data.length,
    );
    if (found.some((x) => x.result.structured))
      found = found.filter((x) => x.result.structured);
    if (found.length > 1)
      throw Error("Có nhiều danh sách bài tập. Chỉ mở một lớp trong tab này.");
    const opened = job
      ? list.filter((f) => f.result?.matchesTitle && f.result.data.length)
      : [];
    let manual = opened.length === 1;
    if (manual) found = [opened[0]];
    if (
      !found.length &&
      list.some((f) => f.result?.rosterDOM || f.result?.hasDetailHeader)
    )
      throw Error(
        "Đang ở bảng sinh viên nhưng chưa ghép được tên bài. Quay lại danh sách của đúng lớp để đối chiếu.",
      );
    if (!found.length) {
      const origins = new Set(
        [...main, ...list].flatMap((x) => x.result?.frames || []),
      );
      const denied = [];
      for (const origin of origins)
        if (!(await chrome.permissions.contains({ origins: [origin] })))
          denied.push(origin);
      if (denied.length) {
        const button = $("grant");
        button.hidden = false;
        button.textContent =
          "Cho phép đọc " + denied.map((o) => new URL(o).hostname).join(", ");
        button.onclick = async () => {
          try {
            if (await chrome.permissions.request({ origins: denied })) {
              button.hidden = true;
              await scan();
            } else render("Chưa cấp quyền đọc khung. Bấm lại để thử tiếp.");
          } catch (e) {
            render(e.message);
          }
        };
        throw Error(
          "Có khung Microsoft chưa được cấp quyền. Kiểm tra tên miền rồi bấm nút bên dưới để quét lại.",
        );
      }
      const count = [...main, ...list].reduce(
        (n, x) => Math.max(n, x.result?.titleCount || 0),
        0,
      );
      throw Error(
        "Đọc " +
          list.length +
          " khung, thấy " +
          count +
          " tên bài. " +
          (reason ||
            (count
              ? "Chưa ghép được ngày và giờ."
              : "Chưa thấy thẻ bài tập.")) +
          " Cuộn lên đầu Sẵn sàng để chấm điểm rồi thử lại.",
      );
    }
    let { frameId, result } = found[0];
    if (!manual) {
      if (result.incomplete) throw Error("Chưa cuộn hết danh sách bài.");
      const plan = [];
      for (let i = 0; i < result.data.length; i += 3) {
        const [day, title, due] = result.data.slice(i, i + 3);
        plan.push({ title, due, deadline: [day, title, due].join("\n") });
      }
      const fingerprint = (p) =>
        JSON.stringify(p.map((t) => t.deadline).sort());
      if (new Set(plan.map((t) => t.title)).size !== plan.length)
        throw Error("Có tên bài trùng. Quét riêng để tránh ghép nhầm.");
      if (
        job &&
        (new URL(job.url).origin !== new URL(tab.url).origin ||
          fingerprint(plan) !== fingerprint(job.plan))
      )
        throw Error(
          "Lớp, địa chỉ hoặc hạn đã thay đổi. Kiểm tra đúng lớp trước khi tiếp tục.",
        );
      if (!job) {
        const file = $("backup").files[0];
        let tasks = [];
        if (file) {
          if (file.size > 15000000) throw Error("Tệp tạm quá lớn.");
          tasks = mergeBackup(plan, JSON.parse(await file.text()), group);
          if (
            !confirm(
              "Khôi phục " +
                tasks.length +
                "/" +
                plan.length +
                " bài của " +
                group +
                "? Kiểm tra đúng lớp và học kỳ.",
            )
          )
            throw Error("Đã dừng khôi phục.");
        }
        job = { group, url: tab.url, plan, tasks };
        $("backup").value = "";
      }
      await store.set({ [key]: job });
    }
    const call = async (func, ...args) => {
      await guard();
      const [r] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId] },
        func,
        args,
      });
      if (!r || r.result == null) throw Error("Khung Teams đã thay đổi.");
      return r.result;
    };
    async function waitPage(kind, task) {
      const roster = kind === "Name và Status";
      let info = "",
        guided = false;
      for (let i = 0; i < 120; i++) {
        if (paused) throw Error("Đã tạm dừng.");
        await sleep(i < 12 ? 450 : 700);
        await guard();
        const frames = await read(true, false).catch(() => []);
        const candidates = frames.filter(
          (f) => f.result?.kind === kind && f.result.data.length,
        );
        const valid = roster
          ? candidates.filter(
              (f) =>
                f.result.matchesTitle &&
                (f.result.rosterDOM ||
                  (f.result.hasDetailHeader && f.result.data.length >= 1)),
            )
          : candidates.filter(
              (f) => f.result.structured || f.frameId === frameId,
            );
        if (valid.length === 1) {
          frameId = valid[0].frameId;
          if (roster) {
            await sleep(500);
            return valid[0].result.openTitle;
          }
          return;
        }
        const counts = frames.map((f) => f.result?.visibleStatuses || 0);
        const stillList =
          roster &&
          frames.find(
            (f) =>
              f.result?.kind === "hạn nộp" &&
              f.result.data.includes(task.title),
          );
        const details = frames.some(
          (f) => f.result?.hasDetailHeader || f.result?.rosterDOM,
        );
        info =
          frames.length + " khung · " + Math.max(0, ...counts) + " trạng thái";
        if (roster && i === 6 && stillList && !details) {
          frameId = stillList.frameId;
          render("Teams vẫn ở danh sách. Đang thử mở lại " + task.title);
          await call(navigate, task.title, task.due, true);
        }
        if (!roster && details && i === 3) {
          render("Đang thử quay lại Sẵn sàng để chấm điểm…");
          await call(navigate, "", "", "breadcrumb").catch(() => false);
        }
        if (!roster && details && i === 6) {
          render("Đang tự động quay lại danh sách bài tập…");
          await call(navigate, "", "", "history").catch(() => false);
        }
        if (!roster && !details && (i === 5 || i === 9)) {
          await call(navigate, "", "", "tab").catch(() => false);
        }
        if (i >= 12) {
          if (roster && stillList && !details) {
            if (!guided) {
              frameId = stillList.frameId;
              await call(navigate, task.title, task.due, "guide").catch(
                () => false,
              );
              guided = true;
            }
            render(
              "Teams vẫn ở danh sách. Thầy bấm trực tiếp vào “" +
                task.title +
                "” bên trái. Tiện ích sẽ tự đọc khi bài mở, không cần nhấn Tiếp tục.",
            );
          } else if (roster) {
            render(
              "Đang chờ bảng của “" +
                task.title +
                "”. Kiểm tra đúng tên bài. " +
                info,
            );
          } else
            render(
              "Đã lưu bài. Thầy quay lại Sẵn sàng để chấm điểm để tự động quét bài tiếp theo.",
            );
        }
      }
      throw Error(
        roster
          ? "Mở thủ công “" + task.title + "” rồi nhấn Tiếp tục. " + info
          : "Chưa trở về danh sách bài tập.",
      );
    }
    const attempted = new Set();
    const missed = [];
    while (pendingTasks(job).length) {
      if (paused) break;
      let task = manual
        ? job.plan.find((t) => t.title === result.openTitle)
        : pendingTasks(job).find((t) => !attempted.has(t.title));
      if (!task)
        throw Error(
          "Còn thiếu " +
            pendingTasks(job).length +
            " bài cần kiểm tra. Tải JSON tạm để giữ các dòng đã đọc hoặc nhấn Tiếp tục để quét bù. " +
            missed.join(" · "),
        );
      currentTitle = task.title;
      if (!manual) {
        attempted.add(task.title);
        render("Đang mở " + task.title);
        await call(navigate, task.title, task.due);
      }
      manual = false;
      const actual = await waitPage("Name và Status", task);
      const openedTask = job.plan.find((t) => t.title === actual);
      if (!openedTask) throw Error("Tên bài chưa khớp với danh sách.");
      if (job.tasks.some((t) => t.title === actual && !t.incomplete)) {
        render(actual + " đã lưu. Đang trở về danh sách.");
        await call(navigate, "", "");
        await waitPage("hạn nộp");
        continue;
      }
      task = openedTask;
      currentTitle = actual;
      attempted.add(actual);
      render("Đang cuộn danh sách · " + task.title);
      const reads = [await call(readGrades, true, channel, task.title)];
      const idx = job.tasks.findIndex((t) => t.title === task.title);
      const record = async () => {
        const t = combineReads(task, reads, job.tasks[idx]);
        if (!t) return null;
        const index = job.tasks.findIndex((item) => item.title === task.title);
        if (index < 0) job.tasks.push(t);
        else job.tasks[index] = t;
        await store.set({ [key]: job });
        return t;
      };
      let saved = await record();
      if (!saved || saved.incomplete) {
        render(
          "Đã giữ " +
            (saved?.rows.length || 0) +
            " dòng · Đang quét bù " +
            task.title,
        );
        await sleep(900);
        reads.push(await call(readGrades, true, channel, task.title));
        saved = await record();
      }
      await guard();
      if (!saved || saved.incomplete)
        missed.push(
          task.title +
            " · " +
            (saved?.rows.length || 0) +
            "/" +
            (saved?.expected || "?"),
        );
      render(task.title + " · Đã lưu " + (saved?.rows.length || 0) + " dòng.");
      if (!reads.at(-1).matchesTitle)
        throw Error("Tên bài thay đổi khi quét. Đã giữ kết quả trước đó.");
      const back = await call(navigate, "", "");
      if (!pendingTasks(job).length) break;
      if (!back)
        render("Đã lưu bài. Đang tự động quay lại Sẵn sàng để chấm điểm…");
      if (pendingTasks(job).every((t) => attempted.has(t.title))) break;
      await waitPage("hạn nộp");
    }
    if (!paused && missed.length) {
      save();
      message =
        "Đã xuất tạm các dòng đọc được. Cần kiểm tra " + missed.join(" · ");
    } else
      message =
        "Đã tạm dừng. Trở về Sẵn sàng để chấm điểm (Ready to grade) rồi chọn Tiếp tục.";
  } catch (e) {
    message =
      e.message +
      "\n" +
      (job && !e.message.includes("thủ công")
        ? "Mở lại Sẵn sàng để chấm điểm (Ready to grade) và nhấn Tiếp tục."
        : "");
  } finally {
    busy = false;
    if (cancelled) {
      job = null;
      await store.remove(key);
      message = "Đã hủy và xóa tiến độ.";
    } else if (job && !pendingTasks(job).length) {
      save();
      message =
        "Đã quét hết danh sách. Kiểm tra sĩ số trong Tracker, nhất là các bài có dấu ?.";
    }
    render(message);
  }
}
$("backup").onchange = async () => {
  const file = $("backup").files[0];
  if (!file) return;
  try {
    if (file.size > 15000000) throw Error();
    const input = JSON.parse(await file.text());
    if (
      input.format !== "Tracker-Teams1" ||
      !input.group ||
      !input.tasks?.length
    )
      throw Error();
    $("group").value = input.group;
    render(
      "Đã chọn " +
        input.tasks.length +
        " bài. Mở đúng lớp tại Sẵn sàng để chấm điểm rồi bấm Bắt đầu quét.",
    );
  } catch {
    $("backup").value = "";
    render("Chọn tệp _partial_Teams.json đã tải tạm.");
  }
};
$("start").onclick = $("resume").onclick = scan;
$("pause").onclick = () => {
  paused = true;
  render("Sẽ dừng sau khi xử lý bài đang mở.");
};
$("save").onclick = save;
$("cancel").onclick = async () => {
  if (!confirm("Xóa tiến độ trong phiên này? Các tệp đã tải vẫn được giữ."))
    return;
  cancelled = true;
  if (busy) return render("Đang hủy sau thao tác hiện tại…");
  await store.remove(key);
  job = null;
  $("group").value = "";
  render("Đã xóa phiên. Mở bảng bên từ tab lớp cần quét.");
};
async function init() {
  $("start").disabled = true;
  const tab = await active();
  tabId = tab.id;
  key = "semester-" + tabId;
  job = (await store.get(key))[key] || null;
  if (job) $("group").value = job.group;
  render(
    job
      ? "Đã khôi phục tiến độ trong phiên trình duyệt."
      : "Chọn Sẵn sàng để chấm điểm (Ready to grade) để bắt đầu.",
  );
  $("start").disabled = false;
}
init().catch((e) => render(e.message));
