// Inject only in the selected Teams frame. Never click grading controls.
async function navigate(title, due, alternate = false) {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const localized = (s) =>
    clean(
      s
        .normalize("NFC")
        .replace(/[\u200b-\u200f\ufeff]/g, "")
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
  const controls = () =>
    Array.from(
      document.querySelectorAll(
        'button,[role=button],a[href],[role=link],[role=listitem],[tabindex="0"]',
      ),
    ).filter(
      (el) =>
        el.getClientRects().length &&
        !el.disabled &&
        el.getAttribute("aria-disabled") !== "true" &&
        (!el.href ||
          (el.target !== "_blank" &&
            new URL(el.href).origin === location.origin)),
    );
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
            'button,[role=button],[role=link],[role=listitem],[tabindex="0"],[tabindex="-1"]',
          );
          const clickable =
            card && card.querySelectorAll(titleSelector).length === 1
              ? card
              : node;
          if (clickable.closest("a[href],form,[disabled],[aria-disabled=true]"))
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
                  "input,select,textarea,[role=menu], [aria-haspopup=menu]",
                ) &&
                (top === label || label.contains(top) || top === clickable)
              ? top
              : label;
          if (target.closest("a[href],form,[disabled],[aria-disabled=true]"))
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
          return true;
        }
        return false;
      }
    }
    if (alternate === "guide") return false;
    const hits = controls().filter((el) => {
      if (!title)
        return /^(?:back(?: to assignments| to ready to grade)?|(?:quay|trở) lại(?: (?:bài tập|danh sách bài tập|trang bài tập))?)$/i.test(
          clean(el.getAttribute("aria-label") || el.innerText),
        );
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
    targets[0].click();
    return true;
  }
  if (tryClick()) return true;
  if (!title) return false;
  const containers = new Set();
  for (const el of [
    ...controls(),
    ...document.querySelectorAll(titleSelector),
  ]) {
    if (!el.matches(titleSelector) && !/Due at /i.test(localized(el.innerText)))
      continue;
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (
        node.clientHeight &&
        node.scrollHeight > node.clientHeight + 2 &&
        (/auto|scroll/.test(getComputedStyle(node).overflowY) ||
          node === document.scrollingElement)
      ) {
        containers.add(node);
        break;
      }
    }
  }
  if (containers.size !== 1) return false;
  const box = [...containers][0],
    old = box.scrollTop;
  box.scrollTop = 0;
  for (let i = 0; i < 100 && box.isConnected; i++) {
    await new Promise((done) => setTimeout(done, 250));
    if (tryClick()) return true;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) break;
    box.scrollTop += Math.max(1, Math.floor(box.clientHeight / 2));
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
  const done = new Set(job.tasks.map((t) => t.title));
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
      (t.expected && t.rows.length !== t.expected)
    )
      throw Error(
        "Không thể xác minh bài trong tệp tạm. Kiểm tra tên bài, hạn và sĩ số.",
      );
    unique.add(t.title);
    return {
      ...task,
      rows: t.rows,
      expected: Number(t.expected) || 0,
      warning: String(t.warning || "Đã khôi phục"),
    };
  });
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
  const complete = total > 0 && done === total;
  $("restore").hidden = !!job || busy;
  $("remaining").textContent = job
    ? "Còn lại · " +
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
    ? done + "/" + total + " bài · " + Math.floor((100 * done) / total) + "%"
    : "Chưa có bài đã lưu";
  document.querySelector("progress").value = done / (total || 1);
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
        " sinh viên";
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
          partial: job.tasks.length !== job.plan.length,
        }),
      ],
      { type: "application/json" },
    ),
  );
  a.download =
    job.group.replace(/[^\p{L}\d_-]+/gu, "_").slice(0, 95) +
    (job.tasks.length === job.plan.length ? "" : "_partial") +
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
        (job.url !== tab.url || fingerprint(plan) !== fingerprint(job.plan))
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
          ? candidates.filter((f) => f.result.matchesTitle)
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
    while (job.tasks.length < job.plan.length) {
      if (paused) break;
      let task = manual
        ? job.plan.find((t) => t.title === result.openTitle)
        : pendingTasks(job).find((t) => !attempted.has(t.title));
      if (!task)
        throw Error(
          "Còn thiếu " +
            pendingTasks(job).length +
            " bài. Nhấn Tiếp tục để thử lại. " +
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
      if (job.tasks.some((t) => t.title === actual)) {
        render(actual + " đã lưu. Đang trở về danh sách.");
        await call(navigate, "", "");
        await waitPage("hạn nộp");
        continue;
      }
      task = openedTask;
      currentTitle = actual;
      attempted.add(actual);
      render("Đang cuộn danh sách · " + task.title);
      let r = await call(readGrades, true, channel, task.title);
      if (r.incomplete || !r.data.length) {
        await sleep(900);
        r = await call(readGrades, true, channel, task.title);
      }
      await guard();
      if (
        !r.matchesTitle ||
        r.kind !== "Name và Status" ||
        !r.data.length ||
        r.incomplete
      ) {
        missed.push(
          task.title + " · " + r.data.length + "/" + (r.expected || "?"),
        );
        render("Chưa đủ dữ liệu, giữ lại để quét sau · " + task.title);
        if (r.matchesTitle) await call(navigate, "", "");
        await waitPage("hạn nộp");
        continue;
      }
      job.tasks.push({
        ...task,
        rows: r.data,
        expected: r.expected,
        warning: r.warning,
      });
      await store.set({ [key]: job });
      render(
        task.title +
          " · " +
          r.data.length +
          "/" +
          (r.expected || "?") +
          " sinh viên. Đã lưu.",
      );
      const back = await call(navigate, "", "");
      if (job.tasks.length === job.plan.length) break;
      if (!back)
        render("Đã lưu. Thầy quay lại danh sách bài tập để tiếp tục tự động.");
      await waitPage("hạn nộp");
    }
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
    } else if (job && job.tasks.length === job.plan.length) {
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
