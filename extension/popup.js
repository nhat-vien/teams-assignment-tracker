function collect() {
  const clean = (s) =>
    String(s || "")
      .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  function stamp(t) {
    for (const raw of [t.getAttribute("aria-label"), t.textContent]) {
      const s = clean(raw);
      const long = s.match(
        /([A-Za-z]+) (\d{1,2}),? \d{4},?(?: at)? (\d{1,2}):(\d\d) ?([AP]M)/i,
      );
      const short = s.match(
        /^(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d\d) ?([AP]M)$/i,
      );
      const a = long || short;
      if (!a) continue;
      const m = long
        ? months.findIndex(
            (v) => v.toLowerCase() === a[1].slice(0, 3).toLowerCase(),
          ) + 1
        : +a[1];
      if (m > 0 && m <= 12)
        return (
          m + "/" + +a[2] + " " + a[3] + ":" + a[4] + " " + a[5].toUpperCase()
        );
    }
  }
  const lines = [],
    cards = new Set(document.querySelectorAll(".ac-adaptiveCard"));
  for (const btn of document.querySelectorAll(
    'button[aria-label="View assignment"]',
  )) {
    if (btn.closest(".ac-adaptiveCard")) continue;
    let node = btn.parentElement;
    while (
      node &&
      node !== document.body &&
      node.querySelectorAll('button[aria-label="View assignment"]').length === 1
    ) {
      if (node.querySelectorAll(".ac-textBlock").length >= 2) {
        cards.add(node);
        break;
      }
      node = node.parentElement;
    }
  }
  let missing = 0,
    invalid = 0;
  for (const card of cards) {
    const texts = Array.from(card.querySelectorAll(".ac-textBlock"), (el) =>
      clean(el.textContent),
    ).filter(Boolean);
    const due = texts
      .map((t) => t.match(/^Due\s+([A-Za-z]{3,9})\s+(\d{1,2})\b/i))
      .find(Boolean);
    if (
      !due ||
      !texts[0] ||
      !Array.from(card.querySelectorAll("button,[role=link]")).some((b) =>
        /^View assignment$/i.test(
          clean(b.getAttribute("aria-label") || b.textContent),
        ),
      )
    ) {
      invalid++;
      continue;
    }
    let time;
    for (
      let node = card.parentElement;
      node && node !== document.body;
      node = node.parentElement
    ) {
      if (
        node.querySelectorAll(".ac-adaptiveCard").length > 1 ||
        node.querySelectorAll('button[aria-label="View assignment"]').length > 1
      )
        break;
      const times = Array.from(node.querySelectorAll("time")).filter(
        (t) => !card.contains(t) && !!(t.compareDocumentPosition(card) & 4),
      );
      if (!times.length) continue;
      const values = new Set(times.map(stamp));
      if (values.size === 1) time = [...values][0];
      break;
    }
    if (!time) {
      missing++;
      continue;
    }
    lines.push(
      [time, texts[0], "Due " + due[1].slice(0, 3) + " " + due[2]].join("\n"),
    );
  }
  return { lines, missing, invalid };
}
const msg = document.querySelector("#msg"),
  area = document.querySelector("#out"),
  copy = document.querySelector("#copy"),
  scan = document.querySelector("#scan"),
  help = document.querySelector("#postsPanel details");
function update() {
  const blocks = area.value.trim().split(/\n\s*\n/);
  const valid = blocks.every((b) =>
    /^\d{1,2}\/\d{1,2} +\d{1,2}:\d{2} *[AP]M\n[^\n]+\nDue [a-z]{3} \d{1,2}$/i.test(
      b.trim(),
    ),
  );
  copy.disabled = !valid;
  copy.textContent = valid
    ? "Sao chép " + blocks.length + " bài tập"
    : "Sao chép danh sách bài tập";
}
area.oninput = () => {
  update();
  msg.textContent = copy.disabled
    ? "Nhập đủ 3 dòng cho mỗi bài theo mẫu bên dưới."
    : "Kiểm tra ngày, giờ và tên bài trước khi sao chép.";
};
async function run() {
  scan.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (new URL(tab.url).hostname.endsWith(".sharepoint.com"))
      return openShare(tab.id);
    if (
      ![
        "https://teams.microsoft.com",
        "https://teams.cloud.microsoft",
      ].includes(new URL(tab.url).origin)
    )
      throw Error();
    const [{ result: r }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: collect,
    });
    if (r.lines.length) document.querySelector("#postsPanel").open = true;
    const added = r.lines.filter(
      (line) =>
        !area.value
          .trim()
          .split(/\n\s*\n/)
          .includes(line),
    );
    area.value = [area.value.trim(), ...added].filter(Boolean).join("\n\n");
    update();
    msg.textContent =
      (r.lines.length
        ? "Đọc được " + r.lines.length + " bài từ Posts. "
        : r.missing || r.invalid
          ? "Chưa đọc đủ thông tin. "
          : "Chưa thấy bài tập trong tab này. Cuộn đến thông báo gốc rồi mở lại tiện ích. ") +
      (r.missing ? r.missing + " bài thiếu giờ đăng rõ ràng. " : "") +
      (r.invalid
        ? r.invalid + " thẻ thiếu nút View assignment hoặc dòng Due. "
        : "") +
      (copy.disabled
        ? "Chưa có dữ liệu để sao chép."
        : "Nút bên dưới chỉ chép nội dung trong ô.");
  } catch {
    msg.textContent =
      "Không đọc được tab. Mở Teams Web → Posts rồi thử lại, hoặc nhập tay bên dưới.";
  } finally {
    scan.disabled = false;
    help.open = copy.disabled;
  }
}
scan.onclick = run;
copy.onclick = async () => {
  if (copy.disabled) return;
  area.select();
  try {
    await navigator.clipboard.writeText(area.value);
    msg.textContent =
      "Đã chép danh sách bài tập. Mở Tracker và nhấn Ctrl+V theo hướng dẫn bên dưới.";
  } catch {
    msg.textContent = "Nhấn Ctrl+C để chép danh sách đã chọn, rồi mở Tracker.";
  }
};
run();

function readGrades() {
  const roots = [document];
  const frames = [];
  for (const root of roots) {
    for (const el of root.querySelectorAll?.("*") || []) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
      if (el.tagName === "IFRAME" && el.src && el.getClientRects().length) {
        try {
          const u = new URL(el.src);
          if (
            u.protocol === "https:" &&
            u.origin !== location.origin &&
            /\.(microsoft\.com|cloud\.microsoft|onenote\.com|office\.com|office365\.com)$/i.test(
              u.hostname,
            )
          )
            frames.push(u.origin + "/*");
        } catch {}
      }
    }
  }
  function parse(text) {
    const lines = text
      .normalize("NFC")
      .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .replace(/[\u00a0\u202f]/g, " ")
      .replace(/\r/g, "\n")
      .replace(
        /Turned in\s+((?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)[\s,]*)+)late\b/gi,
        (_, v) => "Turned in " + v.trim().replace(/\s+/g, " ") + " late",
      )
      .replace(/(\d{1,2})\s*\n\s*(st|nd|rd|th)\b/gi, "$1$2")
      .replace(/Due\s+at\s+(\d{1,2}:\d\d)\s*([AP]M)/gi, "\nDue at $1 $2\n")
      .split(/[\n\t]+/)
      .map((x) => x.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    let group = "",
      last = "";
    const dates = [],
      rows = [];
    for (const line of lines) {
      const header = line.match(
        /^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s*(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?(?:,?\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))?$/i,
      );
      if (header) {
        group = header.slice(1).filter(Boolean).join(" ");
        last = "";
        continue;
      }
      if (
        /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(
          line,
        )
      )
        continue;
      if (/^Due at \d{1,2}:\d\d [AP]M$/i.test(line)) {
        if (group && last) dates.push(group, last, line);
        last = "";
        continue;
      }
      if (
        last &&
        /^(Not turned in|Viewed|Turned in(?: .+)? late|Turned in|Late|Excused|Reassigned)$/i.test(
          line,
        )
      )
        rows.push(last + "\t" + line);
      last = line;
    }
    return dates.length
      ? { kind: "hạn nộp", data: dates }
      : { kind: "Name và Status", data: rows };
  }
  const options = [parse(document.body?.innerText || "")];
  if (document.createTreeWalker) {
    for (const root of roots) {
      const walker = document.createTreeWalker(root, 4);
      const parts = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.data.trim() && node.parentElement?.getClientRects().length)
          parts.push(node.data);
      }
      options.push(parse(parts.join("\n")));
    }
  }
  const initial = {
    ...options.sort((a, b) => b.data.length - a.data.length)[0],
    frames,
  };
  if (!arguments[0] || !initial.data.length) return initial;
  return (async () => {
    const roster = initial.kind === "Name và Status";
    const expected = roster
      ? Number(
          document.body.innerText.match(/To return\s*\((\d+)\)/i)?.[1] || 0,
        )
      : 0;
    const markers = roster
      ? /^(?:not turned in|turned in(?: .+ late)?|viewed|late|excused|reassigned)$/i
      : /^Due at /i;
    const containers = new Map();
    for (const root of roots) {
      const walker = document.createTreeWalker(root, 4);
      while (walker.nextNode()) {
        if (!markers.test(walker.currentNode.data.trim())) continue;
        let el = walker.currentNode.parentElement;
        while (el) {
          if (
            el.clientHeight > 0 &&
            el.scrollHeight > el.clientHeight + 2 &&
            (el === document.scrollingElement ||
              /auto|scroll|overlay/.test(getComputedStyle(el).overflowY))
          ) {
            containers.set(el, (containers.get(el) || 0) + 1);
            break;
          }
          el = el.parentElement || el.getRootNode().host;
        }
      }
    }
    const box = [...containers].sort((a, b) => b[1] - a[1])[0]?.[0];
    const seen = new Map(),
      ambiguous = new Set();
    function add(result) {
      if (result.kind !== initial.kind) return;
      const step = roster ? 1 : 3;
      const local = new Set();
      for (let i = 0; i < result.data.length; i += step) {
        const chunk = result.data.slice(i, i + step);
        const key = (roster ? chunk[0].split("\t")[0] : chunk.join("\n"))
          .normalize("NFC")
          .toLowerCase();
        if (
          roster &&
          (local.has(key) || (seen.has(key) && seen.get(key)[0] !== chunk[0]))
        )
          ambiguous.add(key);
        local.add(key);
        seen.set(key, chunk);
      }
    }
    add(initial);
    let bottom = false;
    if (box) {
      const old = box.scrollTop;
      const start = location.href;
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      try {
        box.scrollTop = 0;
        let stable = 0;
        for (let i = 0; i < 140; i++) {
          await wait(stable ? 480 : 280);
          if (location.href !== start || !box.isConnected)
            throw Error("Trang đã đổi trong lúc quét.");
          const before = seen.size;
          add(readGrades());
          if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) {
            stable = before === seen.size ? stable + 1 : 0;
            if (stable >= 3) {
              bottom = true;
              break;
            }
          } else {
            stable = 0;
            box.scrollTop += Math.max(1, Math.floor(box.clientHeight * 0.55));
          }
        }
      } finally {
        box.scrollTop = old;
      }
    }
    for (const key of ambiguous) seen.delete(key);
    const warning = [
      box
        ? bottom
          ? "Đã cuộn tới cuối."
          : "Quét chưa tới cuối."
        : "Chỉ đọc được các dòng đang tải.",
      expected ? "Teams hiển thị To return (" + expected + ")." : "",
      expected && seen.size !== expected ? "Số lượng chưa khớp." : "",
      ambiguous.size
        ? "Đã loại " + ambiguous.size + " tên trùng hoặc xung đột."
        : "",
      roster ? "Đối chiếu sĩ số với Excel DUT." : "",
    ]
      .filter(Boolean)
      .join(" ");
    return { ...initial, data: [...seen.values()].flat(), warning };
  })();
}
const grades = document.querySelector("#grades"),
  preview = document.querySelector("#preview"),
  send = document.querySelector("#send"),
  feedback = document.querySelector("#feedback");
const grant = document.querySelector("#grant");
let origins = [];
grant.onclick = async () => {
  try {
    if (await chrome.permissions.request({ origins })) return grades.onclick();
    feedback.textContent =
      "Đã bỏ qua quyền đọc khung. Có thể nhập hạn thủ công trong mục 3.";
  } catch (e) {
    feedback.textContent = e.message;
  }
};
grades.onclick = async () => {
  grant.hidden = preview.hidden = send.hidden = true;
  feedback.textContent = "Đang quét và cuộn danh sách. Giữ cửa sổ tiện ích mở…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (
      !tab.url ||
      ![
        "https://teams.microsoft.com",
        "https://teams.cloud.microsoft",
      ].includes(new URL(tab.url).origin)
    )
      throw Error("Hãy mở Teams Web trong tab hiện tại.");
    const scan = (allFrames) =>
      chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames },
        func: readGrades,
        args: [allFrames],
      });
    const main = await scan(false);
    let results = main,
      reason = "";
    try {
      results = await scan(true);
    } catch (e) {
      reason = e.message;
    }
    const frames = [...main, ...results].flatMap((x) => x.result?.frames || []);
    origins = [];
    for (const origin of new Set(frames))
      if (!(await chrome.permissions.contains({ origins: [origin] })))
        origins.push(origin);
    const found = [
      ...new Map(
        results
          .map((x) => x.result)
          .filter((r) => r?.data?.length)
          .map((r) => [JSON.stringify(r.data), r]),
      ).values(),
    ];
    if (!found.length) {
      if (origins.length) {
        grant.hidden = false;
        grant.textContent =
          "Cho phép đọc khung " +
          origins.map((o) => new URL(o).hostname).join(", ");
      }
      throw Error(
        (reason ||
          "Không nhận ra ngày và giờ trong " +
            results.length +
            " khung đã đọc.") +
          " " +
          (origins.length ? "Bấm nút cấp quyền bên dưới rồi thử lại. " : "") +
          "Có thể nhập hạn trực tiếp tại mục 3 → tên bài.",
      );
    }
    if (found.length > 1)
      throw Error("Có nhiều bảng khác nhau. Chỉ mở một lớp rồi đọc lại.");
    const r = found[0];
    preview.value = r.data.join("\n");
    preview.hidden = send.hidden = false;
    feedback.textContent =
      "Đã đọc " +
      r.data.length / (r.kind === "hạn nộp" ? 3 : 1) +
      " dòng " +
      r.kind +
      ". " +
      (r.warning || reason) +
      " Kiểm tra rồi dán vào mục 3 → " +
      (r.kind === "hạn nộp" ? "ô dưới năm." : "tên bài tương ứng.");
  } catch (e) {
    feedback.textContent = e.message;
  }
};
send.onclick = async () => {
  preview.select();
  try {
    await navigator.clipboard.writeText(preview.value);
    feedback.textContent = "Đã sao chép. Nhấn Ctrl+V ở mục 3 trong Tracker.";
  } catch {
    feedback.textContent = "Nhấn Ctrl+C để chép phần đã chọn.";
  }
};

// Only open an unambiguous assignment card or the Assignments back control.
function moveGrade(title) {
  const clean = (s) => s?.replace(/\s+/g, " ").trim();
  const controls = Array.from(
    document.querySelectorAll("button,[role=button],a[href],[role=link]"),
  ).filter((el) => el.getClientRects().length && !el.disabled);
  const targets = controls.filter((el) => {
    if (!title)
      return /^back(?: to assignments| to ready to grade)?$/i.test(
        clean(el.getAttribute("aria-label") || el.innerText),
      );
    if (
      el.tagName === "A" &&
      (el.target === "_blank" || new URL(el.href).origin !== location.origin)
    )
      return false;
    const parts = el.innerText.split(/\n/).map(clean);
    return (
      parts.includes(title) &&
      parts.filter((v) => /^Due at /i.test(v)).length === 1
    );
  });
  if (targets.length !== 1) return false;
  targets[0].click();
  return true;
}
const batch = document.querySelector("#batch");
batch.onclick = async () => {
  batch.disabled = grades.disabled = true;
  preview.hidden = send.hidden = true;
  const tasks = [];
  let error = "";
  const group = document.querySelector("#groupName").value.trim();
  try {
    if (!group) throw Error("Điền tên lớp và học kỳ để đặt tên tệp.");
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (
      !tab.url ||
      ![
        "https://teams.microsoft.com",
        "https://teams.cloud.microsoft",
      ].includes(new URL(tab.url).origin)
    )
      throw Error("Mở trang Ready to grade trên Teams.");
    feedback.textContent = "Đang tìm bài. Giữ cửa sổ này mở.";
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: readGrades,
      args: [true],
    });
    const lists = results.filter(
      (r) => r.result?.kind === "hạn nộp" && r.result.data.length,
    );
    if (lists.length !== 1)
      throw Error(
        "Mở một lớp ở Ready to grade rồi bấm Quét và cuộn danh sách để kiểm tra quyền.",
      );
    const {
      frameId,
      result: { data },
    } = lists[0];
    const call = async (func, ...args) =>
      (
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, frameIds: [frameId] },
          func,
          args,
        })
      )[0]?.result;
    const waitFor = async (kind) => {
      for (let i = 0; i < 18; i++) {
        await new Promise((r) => setTimeout(r, 400));
        const r = await call(readGrades, false);
        if (r?.kind === kind && r.data.length) return;
      }
      throw Error("Trang chưa tải xong. Quét riêng bài còn thiếu.");
    };
    const titles = data.filter((_, i) => i % 3 === 1);
    if (new Set(titles).size !== titles.length)
      throw Error("Tên bài trùng. Hãy quét riêng từng bài.");
    for (let i = 0; i < titles.length; i++) {
      const title = titles[i];
      feedback.textContent =
        "Đang đọc " + (i + 1) + "/" + titles.length + " · " + title;
      if (!(await call(moveGrade, title)))
        throw Error(
          "Không xác định được thẻ " + title + ". Mở bài và quét riêng.",
        );
      await waitFor("Name và Status");
      const r = await call(readGrades, true);
      if (!r?.data.length || r.kind !== "Name và Status")
        throw Error("Chưa đọc được " + title);
      tasks.push({
        title,
        deadline: data.slice(i * 3, i * 3 + 3).join("\n"),
        rows: r.data,
        warning: r.warning,
      });
      if (!(await call(moveGrade, ""))) {
        if (i + 1 < titles.length)
          throw Error("Không thấy nút Back. Quét riêng các bài còn lại.");
        break;
      }
      await waitFor("hạn nộp");
    }
  } catch (e) {
    error = e.message;
  } finally {
    if (tasks.length) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify({ format: "Tracker-Teams1", group, tasks })], {
          type: "application/json",
        }),
      );
      a.download =
        group.replace(/[^\p{L}\d_-]+/gu, "_").slice(0, 95) + "_Teams.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    feedback.textContent =
      (tasks.length
        ? "Đã xuất " +
          tasks.length +
          " bài. Nhập vào mục 3 và đối chiếu sĩ số. "
        : "") + error;
    batch.disabled = grades.disabled = false;
  }
};
