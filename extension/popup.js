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
  const lines = document.body.innerText
    .split(/[\n\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const dates = [],
    rows = [];
  let group = "";
  lines.forEach((line, i) => {
    if (
      /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* +\d{1,2}(st|nd|rd|th)?(,? +\d{4})?( *(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))?$/i.test(
        line,
      )
    )
      group = line;
    if (group && i && /^Due at \d{1,2}:\d\d *[AP]M$/i.test(line))
      dates.push(group, lines[i - 1], line);
    if (
      i &&
      /^(Not turned in|Viewed|Turned in late|Turned in|Late|Excused|Reassigned)$/i.test(
        line,
      )
    )
      rows.push(lines[i - 1] + "\t" + line);
  });
  return rows.length
    ? { kind: "Name và Status", data: rows }
    : { kind: "hạn nộp", data: dates };
}
const grades = document.querySelector("#grades"),
  preview = document.querySelector("#preview"),
  send = document.querySelector("#send"),
  feedback = document.querySelector("#feedback");
grades.onclick = async () => {
  preview.hidden = send.hidden = true;
  feedback.textContent = "Đang đọc…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (
      ![
        "https://teams.microsoft.com",
        "https://teams.cloud.microsoft",
      ].includes(new URL(tab.url).origin)
    )
      throw Error();
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: readGrades,
    });
    const found = results.map((x) => x.result).filter((r) => r?.data?.length);
    if (found.length !== 1) throw Error();
    const r = found[0];
    preview.value = r.data.join("\n");
    preview.hidden = send.hidden = false;
    feedback.textContent =
      "Kiểm tra " +
      r.kind +
      " rồi dán vào Tracker → mục 3 → " +
      (r.kind === "hạn nộp" ? "ô dưới năm." : "tên bài tương ứng.");
  } catch {
    feedback.textContent =
      "Chưa đọc được. Trên Teams Web, bôi chọn danh sách từ ngày đến giờ hạn hoặc hai cột Name và Status, nhấn Ctrl+C và dán vào mục 3 của Tracker.";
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
