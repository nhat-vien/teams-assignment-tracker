function collect() {
  const lines = [];
  for (const card of document.querySelectorAll(".ac-adaptiveCard")) {
    if (!card.querySelector('button[aria-label="View assignment"]')) continue;
    const texts = Array.from(card.querySelectorAll(".ac-textBlock p"), (p) =>
      p.innerText.trim(),
    );
    const due = texts.find((t) => /^Due [a-z]{3} \d{1,2}$/i.test(t));
    if (!due || !texts[0]) continue;
    let parent = card.parentElement;
    for (let i = 0; parent && i < 12; i++, parent = parent.parentElement) {
      if (parent.querySelectorAll(".ac-adaptiveCard").length > 1) break;
      const times = Array.from(
        parent.querySelectorAll(
          '[data-tid="post-message-subheader"] time[data-tid="timestamp"]',
        ),
        (t) => t.textContent.trim(),
      );
      if (!times.length) continue;
      if (
        new Set(times).size === 1 &&
        /^\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}\s*[AP]M$/i.test(times[0])
      )
        lines.push([times[0], texts[0], due].join("\n"));
      break;
    }
  }
  return lines;
}
const msg = document.querySelector("#msg"),
  area = document.querySelector("textarea");
async function run() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (
    !["https://teams.microsoft.com", "https://teams.cloud.microsoft"].includes(
      new URL(tab.url).origin,
    )
  )
    throw Error();
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: collect,
  });
  area.value = result.join("\n\n");
  msg.textContent = result.length
    ? "Đã đọc " +
      result.length +
      " thẻ. Kiểm tra trước khi sao chép. Chỉ gồm các bài đã tải."
    : "Không thấy thẻ phù hợp. Hãy mở Posts tiếng Anh hoặc sao chép thủ công.";
}
run().catch(() => (msg.textContent = "Mở tab Teams Web và bấm lại tiện ích."));
document.querySelector("button").onclick = async () => {
  area.select();
  try {
    await navigator.clipboard.writeText(area.value);
    msg.textContent = "Đã sao chép. Dán vào Tracker.";
  } catch {
    msg.textContent = "Nhấn Ctrl+C để sao chép.";
  }
};
