// Inject only in the selected Teams frame. Never click grading controls.
async function navigate(title, due) {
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
  function tryClick() {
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
  for (const el of controls()) {
    if (!/Due at /i.test(localized(el.innerText))) continue;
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
      (job?.plan[job.tasks.length]?.title || "") +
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
    const list = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: readGrades,
      args: [true],
    });
    await guard();
    const found = list.filter(
      (x) => x.result?.kind === "hạn nộp" && x.result.data.length,
    );
    if (found.length !== 1)
      throw Error(
        "Mở Sẵn sàng chấm điểm (Ready to grade) của một lớp. Nếu thiếu quyền, bấm biểu tượng tiện ích → Quét và cuộn danh sách.",
      );
    const { frameId, result } = found[0];
    if (result.incomplete) throw Error("Chưa cuộn hết danh sách bài.");
    const plan = [];
    for (let i = 0; i < result.data.length; i += 3) {
      const [day, title, due] = result.data.slice(i, i + 3);
      plan.push({ title, due, deadline: [day, title, due].join("\n") });
    }
    const fingerprint = (p) => JSON.stringify(p.map((t) => t.deadline).sort());
    if (new Set(plan.map((t) => t.title)).size !== plan.length)
      throw Error("Có tên bài trùng. Quét riêng để tránh ghép nhầm.");
    if (
      job &&
      (job.url !== tab.url || fingerprint(plan) !== fingerprint(job.plan))
    )
      throw Error(
        "Lớp, địa chỉ hoặc hạn đã thay đổi. Kiểm tra đúng lớp trước khi tiếp tục.",
      );
    job ??= { group, url: tab.url, plan, tasks: [] };
    await store.set({ [key]: job });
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
    async function waitPage(kind) {
      for (let i = 0; i < 24; i++) {
        await sleep(400);
        const r = await call(readGrades, false);
        if (r.kind === kind && r.data.length) {
          if (kind === "Name và Status") await sleep(400);
          return;
        }
      }
      throw Error("Quá thời gian chờ Teams tải trang.");
    }
    while (job.tasks.length < job.plan.length) {
      if (paused) break;
      const task = job.plan[job.tasks.length];
      render("Đang mở bài " + (job.tasks.length + 1) + " · " + task.title);
      if (!(await call(navigate, task.title, task.due)))
        throw Error("Không tìm thấy thẻ duy nhất cho " + task.title + ".");
      await waitPage("Name và Status");
      render("Đang cuộn danh sách · " + task.title);
      let r = await call(readGrades, true, channel);
      if (r.incomplete || !r.data.length) {
        await sleep(900);
        r = await call(readGrades, true, channel);
      }
      await guard();
      if (r.kind !== "Name và Status" || !r.data.length || r.incomplete)
        throw Error(
          task.title +
            " · " +
            r.data.length +
            "/" +
            (r.expected || "?") +
            " dòng. " +
            (r.warning || "Chưa đủ dữ liệu."),
        );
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
      if (!back) throw Error("Không thấy nút Quay lại.");
      await waitPage("hạn nộp");
    }
    message =
      "Đã tạm dừng. Trở về Sẵn sàng chấm điểm (Ready to grade) rồi chọn Tiếp tục.";
  } catch (e) {
    message =
      e.message +
      "\n" +
      (job
        ? "Mở lại Sẵn sàng chấm điểm (Ready to grade) và nhấn Tiếp tục."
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
      : "Chọn Sẵn sàng chấm điểm (Ready to grade) để bắt đầu.",
  );
  $("start").disabled = false;
}
init().catch((e) => render(e.message));
