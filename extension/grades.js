function readGrades() {
  const report = arguments[1];
  function getRoots() {
    const list = [document];
    for (const root of list) {
      for (const el of root.querySelectorAll?.("*") || []) {
        if (el.shadowRoot && !list.includes(el.shadowRoot))
          list.push(el.shadowRoot);
      }
    }
    return list;
  }
  const frames = [];
  for (const root of getRoots()) {
    for (const el of root.querySelectorAll?.("iframe") || []) {
      if (el.src && el.getClientRects().length) {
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
  function normalizeLine(input) {
    const weekday =
      /^(?:thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s*nhật|cn|t[2-7])\s*,?\s*/i;
    const suffix =
      /[,\s]*(?:thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s*nhật|cn|t[2-7])$/i;
    const s = input
      .normalize("NFC")
      .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .replace(/[\u00a0\u202f]/g, " ")
      .trim()
      .replace(/\s+/g, " ");
    const stripped = s
      .replace(weekday, "")
      .replace(suffix, "")
      .replace(
        /^(?:tháng|thg\.?)\s*(\d{1,2})[ ,]+(?:ngày )?(\d{1,2})$/i,
        "$2 tháng $1",
      );
    if (!stripped) return "";
    const d = stripped.match(
      /^(?:ngày\s*)?(\d{1,2})\s*(?:tháng|thg\.?|th\.?|\/|-)\s*(\d{1,2})(?:\s*(?:năm|,|\/|-|\s)\s*(\d{4}))?$/i,
    );
    if (d && +d[2] >= 1 && +d[2] <= 12 && +d[1] >= 1 && +d[1] <= 31)
      return [
        "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[+d[2] - 1],
        +d[1],
        d[3],
      ]
        .filter(Boolean)
        .join(" ");
    if (
      /^(?:chưa|không|chưa được|không được) (?:nộp|gửi)(?: bài| bài tập)?$/i.test(
        s,
      )
    )
      return "Not turned in";
    if (/^đã (?:xem|xem bài|xem bài tập)$/i.test(s)) return "Viewed";
    if (
      /^(?:đã )?(?:nộp|gửi)(?: bài| bài tập)?(?: đúng (?:hạn|giờ))?$/i.test(s)
    )
      return "Turned in";
    if (/^(?:được )?miễn(?: nộp)?$/i.test(s)) return "Excused";
    if (/^(?:đã )?giao lại$/i.test(s)) return "Reassigned";
    const late =
      s.match(
        /^(?:(?:đã )?(?:nộp|gửi)(?: bài tập| bài)? )?\(?(?:trễ|muộn|chậm)(?: hạn)?[:]?(?: ([^)]+))?\)?\.?$/i,
      ) ||
      s.match(
        /^(?:đã )?(?:nộp|gửi)(?: bài tập| bài)? (.+) (?:trễ|muộn|chậm)\.?$/i,
      );
    if (late) {
      const rawDuration = (late[1] || "").toLowerCase().trim();
      if (/^(?:dưới|ít hơn)\s*1\s*phút|vài\s*giây/.test(rawDuration))
        return "Turned in 1 minutes late";
      const overLong = rawDuration.match(
        /^(?:hơn|trên)\s*(\d+)\s*(năm|tháng|tuần|ngày|giờ|tiếng)(?:\s|$|[.,)])/,
      );
      if (overLong) {
        const n = +overLong[1],
          u = overLong[2];
        if (u === "năm") return "Turned in " + n + " years late";
        if (u === "tháng") return "Turned in " + n + " months late";
        if (u === "tuần") return "Turned in " + n + " weeks late";
        if (u === "ngày") return "Turned in " + n + " days late";
        if ((u === "giờ" || u === "tiếng") && n >= 2)
          return "Turned in " + n + " hours 1 minutes late";
      }
      const duration = rawDuration
        .replace(/[().]/g, " ")
        .replace(/năm/g, "years")
        .replace(/tháng/g, "months")
        .replace(/tuần/g, "weeks")
        .replace(/ngày/g, "days")
        .replace(/giờ|tiếng/g, "hours")
        .replace(/phút/g, "minutes")
        .replace(/giây/g, "seconds")
        .replace(/ và /g, " ")
        .replace(/(\d)([a-z])/g, "$1 $2")
        .replace(/\s+/g, " ")
        .trim();
      return duration &&
        /^(?:\d+ (?:years|months|weeks|days|hours|minutes|seconds)[ ,]*)+$/.test(
          duration,
        )
        ? "Turned in " + duration + " late"
        : "Turned in late";
    }
    return s;
  }
  function parse(text) {
    const lines = text
      .normalize("NFC")
      .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .replace(/[\u00a0\u202f]/g, " ")
      .replace(/\r/g, "\n")
      .replace(/(đã (?:nộp|gửi)(?: bài)?)\s*\n\s*(trễ|muộn|chậm)/gi, "$1 $2")
      .replace(
        /(trễ|muộn|chậm)\s*\n\s*(\d+\s*(?:năm|tháng|tuần|ngày|giờ|tiếng|phút|giây))/gi,
        "$1 $2",
      )
      .replace(/(\d{1,2})\s*\n\s*(thg\.?|tháng)\s*(\d{1,2})/gi, "$1 $2 $3")
      .replace(
        /Turned in\s+((?:\d+\s*(?:years?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)[\s,]*)+)late\b/gi,
        (_, v) => "Turned in " + v.trim().replace(/\s+/g, " ") + " late",
      )
      .replace(/(\d{1,2})\s*\n\s*(st|nd|rd|th)\b/gi, "$1$2")
      .replace(/Due\s+at\s+(\d{1,2}:\d\d)\s*([AP]M)/gi, "\nDue at $1 $2\n")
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
      )
      .split(/[\n\t]+/)
      .map(normalizeLine)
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
      const nonName =
        /^(?:tên|name|trạng thái|status|phản hồi|feedback|điểm|points|tất cả|all|lọc|filter|tìm kiếm|search|cần trả|to return|đã trả|returned|chọn\b|select\b)/i;
      const statusRe =
        /^(Not turned in|Viewed|Turned in(?: .+)? late|Turned in|Late|Excused|Reassigned)$/i;
      if (statusRe.test(line)) {
        if (
          last &&
          !nonName.test(last) &&
          !statusRe.test(last) &&
          !/[(（]\s*\d+\s*[)）]/.test(last) &&
          /[\p{L}]/u.test(last) &&
          /[, ]/.test(last)
        )
          rows.push(last + "\t" + line);
        last = "";
        continue;
      }
      last = line;
    }
    return dates.length
      ? { kind: "hạn nộp", data: dates }
      : { kind: "Name và Status", data: rows };
  }
  function snapshot() {
    const roots = getRoots();
    const rosterLines = [];
    let visibleStatuses = 0;
    const unknown = [];
    const statusSelector = '[class*="status-text-"]';
    const uiLabel =
      /^(?:Tên|Name|Trạng thái|Status|Phản hồi|Feedback|Điểm|Points|Chọn\b|Select\b|Xem lịch sử|History|Chưa chấm điểm|Not graded|Không có tệp|No work attached|Nhập phản hồi|Enter feedback|Cần trả về|To return|Đã trả bài|Returned)$/i;
    const extractName = (row, el, state) => {
      const statusParts = new Set(
        (el.innerText || el.textContent || "")
          .split(/[\t\n]+/)
          .map((s) => normalizeLine(s))
          .filter(Boolean),
      );
      statusParts.add(state);
      const beforeNodes = Array.from(
        row.querySelectorAll("span,[role=gridcell],td,div"),
      )
        .filter(
          (n) =>
            !el.contains(n) &&
            !n.contains(el) &&
            (!n.compareDocumentPosition ||
              !!(n.compareDocumentPosition(el) & 4)),
        )
        .map((n) =>
          (n.innerText || n.textContent || "").trim().replace(/\s+/g, " "),
        )
        .filter(
          (v) =>
            v &&
            v.length < 100 &&
            !v.includes("\n") &&
            /[\p{L}]/u.test(v) &&
            !uiLabel.test(v) &&
            !statusParts.has(normalizeLine(v)),
        );
      const commaNames = beforeNodes.filter((v) =>
        /^[^,\n\t]{2,},\s*[^,\n\t]+$/.test(v),
      );
      if (commaNames.length)
        return commaNames.sort((a, b) => a.length - b.length)[0];
      const fields = (row.innerText || "")
        .split(/[\t\n]+/)
        .map((s) => s.trim().replace(/\s+/g, " "))
        .filter(Boolean);
      const pos = fields.findIndex((v) => normalizeLine(v) === state);
      const candidates = (pos >= 0 ? fields.slice(0, pos) : fields).filter(
        (v) =>
          /[\p{L}]/u.test(v) &&
          /[, ]/.test(v) &&
          v.length < 100 &&
          !uiLabel.test(v) &&
          !statusParts.has(normalizeLine(v)),
      );
      return (
        candidates.find((v) => /^[^,\n\t]{2,},\s*[^,\n\t]+$/.test(v)) ||
        candidates[0] ||
        ""
      );
    };
    for (const root of roots) {
      for (const el of root.querySelectorAll?.(statusSelector) || []) {
        if (
          !el.closest ||
          !el.getClientRects().length ||
          el.closest('[aria-hidden="true"]')
        )
          continue;
        visibleStatuses++;
        const rawState = (el.textContent || "").replace(/[\r\n]+/g, " ");
        const state = /^(?:đã )?trả(?: lại| bài| về)?$/i.test(rawState.trim())
          ? "Returned"
          : normalizeLine(rawState);
        if (
          !/^(not turned in|viewed|turned in(?:(?: .+)? late)?|late|excused|reassigned|returned)$/i.test(
            state,
          )
        ) {
          unknown.push(state.slice(0, 80));
          continue;
        }
        const semanticRow = el.closest('[role="row"], tr, [role="listitem"]');
        let studentName = "";
        if (
          semanticRow &&
          semanticRow.querySelectorAll(statusSelector).length === 1
        )
          studentName = extractName(semanticRow, el, state);
        if (!studentName) {
          for (
            let row = el.parentElement;
            row && row !== document.body;
            row = row.parentElement
          ) {
            if (row.querySelectorAll(statusSelector).length !== 1) break;
            studentName = extractName(row, el, state);
            if (studentName) break;
          }
        }
        if (studentName) rosterLines.push(studentName + "\t" + state);
      }
    }
    if (rosterLines.length)
      return {
        kind: "Name và Status",
        data: rosterLines,
        rosterDOM: true,
        visibleStatuses,
        unknown,
      };
    // Read the individual fields in DOM order, ignoring count badges and weekday labels.
    const cards = [];
    let titleCount = 0;
    for (const root of roots) {
      const selector = '[data-test="assignment-card-title-class-view"]';
      const titles = root.querySelectorAll?.(selector);
      if (!titles?.length) continue;
      let date = "",
        title = "";
      for (const el of root.querySelectorAll(
        '[class*="date-group-label-date__"],[id^="groupHeader_"],' +
          selector +
          ',[role="presentation"]',
      )) {
        if (!el.getClientRects().length) continue;
        const value = el.textContent
          .normalize("NFC")
          .replace(/[\u200b-\u200f\ufeff]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (
          el.matches('[class*="date-group-label-date__"],[id^="groupHeader_"]')
        ) {
          date = normalizeLine(value);
          title = "";
          continue;
        }
        if (el.matches(selector)) {
          titleCount++;
          title = value;
          continue;
        }
        if (!title || !date || !/^(?:đến hạn|hết hạn|hạn|due at)/i.test(value))
          continue;
        const parsed = parse([date, "TrackerTask", value].join("\n"));
        if (parsed.kind === "hạn nộp" && parsed.data.length === 3) {
          cards.push(parsed.data[0], title, parsed.data[2]);
          title = "";
        }
      }
    }
    if (cards.length)
      return { kind: "hạn nộp", data: cards, structured: true, titleCount };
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
    return {
      ...options.sort((a, b) => b.data.length - a.data.length)[0],
      titleCount,
    };
  }
  const initial = { ...snapshot(), frames };
  const target = arguments[2];
  const page = (document.body?.innerText || "")
    .normalize("NFC")
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/[\u00a0\u202f]/g, " ");
  if (target) {
    const clean = (v) =>
      v
        .normalize("NFC")
        .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
        .replace(/[\u00a0\u202f]/g, " ")
        .trim()
        .replace(/\s+/g, " ");
    const targets = Array.isArray(target) ? target : [target];
    const lines = page.split(/[\n\t]+/).map(clean);
    const header = lines.findIndex((v) =>
      /^(?:To return|Cần trả về|Cần trả lại|Để trả lại|Trả lại|Chờ trả lại|Cần trả|Để trả)(?:\s|$|[:：(（])/i.test(
        v,
      ),
    );
    initial.hasDetailHeader = header >= 0;
    const headingTexts = new Set();
    for (const root of getRoots()) {
      for (const h of root.querySelectorAll?.(
        'h1,h2,h3,[role="heading"],[data-test*="title"],[class*="assignment-title"],[class*="header-title"]',
      ) || []) {
        if (!h.getClientRects?.().length) continue;
        const t = clean(h.textContent || "");
        if (t) headingTexts.add(t);
      }
    }
    const headingMatches = targets.filter((t) => headingTexts.has(clean(t)));
    const labels = lines.slice(0, header >= 0 ? header : undefined);
    const possible =
      headingMatches.length === 1
        ? headingMatches
        : targets.filter((t) => labels.includes(clean(t)));
    initial.matchesTitle =
      possible.length === 1 &&
      initial.kind === "Name và Status" &&
      !!(initial.rosterDOM || initial.hasDetailHeader);
    if (initial.matchesTitle) initial.openTitle = possible[0];
  }
  if (!arguments[0] || !initial.data.length) return initial;
  return (async () => {
    const roots = getRoots();
    const roster = initial.kind === "Name và Status";
    const counts = [page];
    if (roster)
      for (const root of roots)
        for (const tab of root.querySelectorAll?.(
          '[role="tab"],[role="tablist"],[aria-selected="true"]',
        ) || []) {
          counts.push(
            tab.textContent || "",
            tab.getAttribute?.("aria-label") || "",
          );
        }
    const countText = counts
      .join("\n")
      .normalize("NFD")
      .replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
      .toLowerCase();
    const expected = roster
      ? Number(
          countText.match(
            /(?:can\s*tra\s*(?:ve|lai)|to\s*return|cho\s*tra\s*lai)[^\d\n]{0,12}(\d{1,5})(?=\s*[)）]|\s*$)/im,
          )?.[1] ||
            page.match(
              /(?:To return|Cần trả về|Cần trả lại|Để trả lại|Trả lại|Chờ trả lại|Cần trả|Để trả)\s*[:：]?\s*[(（]\s*(\d+)\s*[)）]/i,
            )?.[1] ||
            0,
        )
      : 0;
    const markers = roster
      ? /^(?:not turned in|turned in(?:(?: .+)? late)?|viewed|late|excused|reassigned|returned)$/i
      : /^Due at /i;
    const containers = new Map();
    const recordContainer = (startEl) => {
      let el = startEl;
      while (el) {
        if (
          el.clientHeight > 0 &&
          el.scrollHeight > el.clientHeight + 2 &&
          (el === document.scrollingElement ||
            (el.clientHeight >= 80 &&
              /auto|scroll|overlay/.test(getComputedStyle(el).overflowY)))
        ) {
          containers.set(el, (containers.get(el) || 0) + 1);
          break;
        }
        el = el.parentElement || el.getRootNode?.().host;
      }
    };
    for (const root of roots) {
      for (const el of root.querySelectorAll?.(
        roster
          ? '[class*="status-text-"]'
          : '[data-test="assignment-card-title-class-view"]',
      ) || []) {
        if (el.getClientRects?.().length) recordContainer(el.parentElement);
      }
      if (document.createTreeWalker) {
        const walker = document.createTreeWalker(root, 4);
        while (walker.nextNode()) {
          const value = walker.currentNode.data.trim();
          if (
            !markers.test(normalizeLine(value)) &&
            !(!roster && /^(?:đến hạn|hết hạn|hạn|đáo hạn|phải nộp)/i.test(value))
          )
            continue;
          recordContainer(walker.currentNode.parentElement);
        }
      }
    }
    const box = [...containers].sort((a, b) => b[1] - a[1])[0]?.[0];
    let maxTitles = initial.titleCount || 0;
    let partialRows = false;
    const unknown = new Set();
    const seen = new Map(),
      ambiguous = new Set();
    function add(result) {
      for (const value of result.unknown || []) unknown.add(value);
      maxTitles = Math.max(maxTitles, result.titleCount || 0);
      if (result.rosterDOM && result.visibleStatuses > result.data.length)
        partialRows = true;
      if (result.kind !== initial.kind) return;
      const step = roster ? 1 : 3;
      const local = new Set();
      for (let i = 0; i < result.data.length; i += step) {
        const chunk = result.data.slice(i, i + step);
        const key = (roster ? chunk[0].split("\t")[0] : chunk.join("\n"))
          .normalize("NFC")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
        const statusVal = roster
          ? (chunk[0].split("\t")[1] || "").trim().toLowerCase()
          : "";
        const prevStatus =
          roster && seen.has(key)
            ? (seen.get(key)[0].split("\t")[1] || "").trim().toLowerCase()
            : "";
        if (
          roster &&
          (local.has(key) || (seen.has(key) && prevStatus !== statusVal))
        )
          ambiguous.add(key);
        local.add(key);
        seen.set(key, chunk);
      }
    }
    add(initial);
    const allRendered =
      expected > 0 &&
      initial.rosterDOM &&
      seen.size === expected &&
      !ambiguous.size &&
      !partialRows;
    let bottom = !!allRendered;
    if (box && !allRendered) {
      const old = box.scrollTop;
      const start = location.href;
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      const reportProgress = async (before) => {
        if (
          report &&
          roster &&
          seen.size !== before &&
          typeof chrome !== "undefined" &&
          chrome.runtime?.sendMessage
        ) {
          const stop = await chrome.runtime
            .sendMessage({
              type: "tracker-progress",
              report,
              count: seen.size,
              expected,
            })
            .catch(() => true);
          if (stop) throw Error("Đã dừng quét.");
        }
      };
      try {
        box.scrollTop = 0;
        let stable = 0;
        for (let i = 0; i < 260; i++) {
          await wait(i === 0 ? 350 : stable ? 480 : 280);
          if (location.href !== start || !box.isConnected)
            throw Error("Trang đã đổi trong lúc quét.");
          const before = seen.size;
          add(snapshot());
          await reportProgress(before);
          if (expected > 0 && seen.size === expected && !ambiguous.size) {
            bottom = true;
            break;
          }
          if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) {
            stable = before === seen.size ? stable + 1 : 0;
            if (stable >= 3) {
              bottom = true;
              break;
            }
          } else {
            stable = 0;
            box.scrollTop += Math.max(
              40,
              Math.min(Math.floor(box.clientHeight * 0.35), 260),
            );
          }
        }
        if (bottom && roster && expected > 0 && seen.size < expected) {
          const backStep = Math.max(
            30,
            Math.min(Math.floor(box.clientHeight * 0.25), 180),
          );
          for (let i = 0; i < 200 && box.scrollTop > 0; i++) {
            box.scrollTop = Math.max(0, box.scrollTop - backStep);
            await wait(320);
            if (location.href !== start || !box.isConnected)
              throw Error("Trang đã đổi trong lúc quét.");
            const before = seen.size;
            add(snapshot());
            await reportProgress(before);
            if (seen.size === expected && !ambiguous.size) break;
          }
        }
      } finally {
        box.scrollTop = old;
      }
    }
    for (const key of ambiguous) seen.delete(key);
    const warning = [
      allRendered
        ? "Đã tải tất cả dòng."
        : box
          ? bottom
            ? "Đã cuộn tới cuối."
            : "Quét chưa tới cuối."
          : "Chỉ đọc được các dòng đang tải.",
      expected ? "Teams hiển thị Cần trả về (" + expected + ")." : "",
      expected && seen.size !== expected ? "Số lượng chưa khớp." : "",
      partialRows ? "Có dòng chưa ghép được tên hoặc trạng thái." : "",
      unknown.size
        ? "Trạng thái chưa nhận diện · " + [...unknown].slice(0, 4).join(", ")
        : "",
      ambiguous.size
        ? "Đã loại " + ambiguous.size + " tên trùng hoặc xung đột."
        : "",
      roster ? "Đối chiếu sĩ số với Excel DUT." : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      ...initial,
      data: [...seen.values()].flat(),
      warning,
      expected,
      ambiguous: [...ambiguous],
      bottomReached: !box || bottom,
      incomplete: !!(
        (partialRows && !expected) ||
        (roster && !initial.rosterDOM && !expected && seen.size <= 2) ||
        (!roster && maxTitles > seen.size) ||
        (box && !bottom) ||
        ambiguous.size ||
        (expected && seen.size !== expected)
      ),
    };
  })();
}
