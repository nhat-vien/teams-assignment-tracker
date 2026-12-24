import { type DutScope } from "./coverage.ts";
import { exportDut } from "./dut.ts";
import Import from "./Import";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  resolveDeadline,
  points,
  needsMissingCheck,
  tiers,
  draft,
  posts,
  type Rule,
  day,
  demo,
  labels,
  tables,
  type Row,
} from "./core.ts";
import { read, save, colors, tint } from "./files";
import { login } from "./graph";
import "./style.css";
const views = ["Bài nộp", "Bảng học kỳ", "Theo bài"];
function DelayInput({
  value,
  label,
  onCommit,
}: {
  value: number | undefined;
  label: string;
  onCommit: (next: number | undefined) => void;
}) {
  const [draftValue, setDraftValue] = useState(
    value === undefined ? "" : String(value),
  );
  React.useEffect(() => {
    setDraftValue(value === undefined ? "" : String(value));
  }, [value]);
  const commit = () => {
    const trimmed = draftValue.trim();
    if (!trimmed) {
      if (value !== undefined) onCommit(undefined);
      return;
    }
    const n = Number(trimmed);
    if (Number.isFinite(n) && n >= 0) {
      if (n !== value) onCommit(n);
    } else {
      setDraftValue(value === undefined ? "" : String(value));
    }
  };
  return (
    <input
      style={{ width: 92 }}
      type="number"
      min="0"
      step="any"
      placeholder="Phút trễ"
      aria-label={label}
      value={draftValue}
      onChange={(e) => setDraftValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
function App() {
  const [all, set] = useState<Row[]>(demo),
    [source, src] = useState("Dữ liệu mẫu"),
    [cls, choose] = useState(all[0]?.cls || "");
  const [graph, connect] = useState<Awaited<ReturnType<typeof login>>>(),
    [index, pick] = useState(0);
  const [busy, wait] = useState(false),
    [msg, note] = useState(""),
    [isError, setIsError] = useState(false),
    [dark, toggle] = useState(false),
    [tab, view] = useState(0);
  const [q, query] = useState(""),
    [name, search] = useState(""),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [by, field] = useState("due"),
    [k, filter] = useState(-1);
  const [drafts, setDrafts] = useState<Record<string, number>>({}),
    [verifiedMissing, setVerifiedMissing] = useState<Record<string, boolean>>(
      {},
    ),
    [onlyVerify, setOnlyVerify] = useState(false);
  const [proxy, useProxy] = useState(false),
    [delays, setDelays] = useState<Record<string, number>>({}),
    [code, extract] = useState(false);
  const [tenant, org] = useState(import.meta.env.VITE_TENANT_ID || ""),
    [client, app] = useState(import.meta.env.VITE_CLIENT_ID || "");
  function reset() {
    query("");
    search("");
    from("");
    to("");
    filter(-1);
    setOnlyVerify(false);
    field("due");
  }
  const [template, setTemplate] = useState<File>(),
    [scope, setScope] = useState<DutScope>(),
    [expectedCount, setExpectedCount] = useState(""),
    [digits, roundTo] = useState(1),
    [unmatched, reportCount] = useState(0);
  function show(a: Row[], s: string) {
    useProxy(false);
    setDelays({});
    setDrafts({});
    setVerifiedMissing({});
    setScope(undefined);
    setExpectedCount("");
    setTemplate(undefined);
    set(a);
    choose(a[0]?.cls || "");
    src(s);
    reset();
    view(0);
    setIsError(false);
    note(a.length ? "" : "Chưa có bài đã giao.");
  }
  async function run(f: () => Promise<void>) {
    wait(true);
    setIsError(false);
    note("Đang xử lý…");
    try {
      await f();
    } catch (e) {
      setIsError(true);
      note(e.message || "Không thể đọc dữ liệu.");
    } finally {
      wait(false);
    }
  }
  async function load(i: number) {
    show([], "Teams");
    note("Đang tải danh sách lớp…");
    show(await graph.load(i, note), "Teams");
  }
  const [rules, change] = useState<Record<string, Rule>>(() => {
    try {
      return JSON.parse(localStorage.getItem("deadline-v3") || "{}") || {};
    } catch {
      return {};
    }
  });
  const key = JSON.stringify([source, cls]),
    rule = rules[key] || {};
  function configure(patch: Rule) {
    const next = { ...rules, [key]: { ...rule, ...patch } };
    change(next);
    try {
      localStorage.setItem("deadline-v3", JSON.stringify(next));
    } catch {
      note("Không thể lưu thiết lập trên trình duyệt.");
    }
  }
  const [postYear, setYear] = useState(new Date().getFullYear());
  const [postText, setText] = useState("");
  function applyPosts() {
    const found = posts(postText, postYear);
    const matches = new Set<string>();
    const updated = all.map((r) => {
      const stamp = found.get(r.title.trim());
      if (
        r.cls !== cls ||
        !r.pending ||
        !isFinite(stamp) ||
        (r.pending !== "?" && day(stamp) !== r.pending) ||
        all.some(
          (a) =>
            a.cls === cls &&
            a.title.trim() === r.title.trim() &&
            a.aid !== r.aid,
        )
      )
        return r;
      if (isFinite(r.given) && day(r.given) !== day(stamp)) return r;
      matches.add(r.aid);
      return {
        ...r,
        given: isFinite(r.given) ? r.given : stamp,
        pending: day(stamp),
      };
    });
    set(updated);
    setText("");
    note(
      "Đã ghép " +
        matches.size +
        " bài cùng ngày. Kiểm tra giờ giao trong bảng.",
    );
  }
  const rowKey = (r: Row) => JSON.stringify([r.cls, r.id, r.aid]);
  const resolved = all
    .filter((r) => r.cls === cls)
    .map((r) => ({
      ...resolveDeadline(r, rule),
      proxy,
      draftScore: drafts[rowKey(r)],
      verifiedMissing: verifiedMissing[rowKey(r)],
      delayMinutes: delays[rowKey(r)],
    }));
  const pending = [
    ...new Map(
      resolved.filter((r) => r.pending).map((r) => [r.aid, r]),
    ).values(),
  ];
  const rows = resolved.filter((r) => {
    const d =
      day(r[by]) || (by === "due" && r.pending !== "?" ? r.pending : "");
    return (
      r.cls === cls &&
      r.title.toLowerCase().includes(q.toLowerCase()) &&
      (r.name + " " + r.user + " " + (r.student || ""))
        .toLowerCase()
        .includes(name.toLowerCase()) &&
      (!start || d >= start) &&
      (!end || (!!d && d <= end))
    );
  });
  const counts = labels.map((_, i) => rows.filter((r) => r.k === i).length);
  const verifyRows = rows.filter((r) => points(r) === "");
  const selected = rows.filter((r) =>
    onlyVerify ? points(r) === "" : k < 0 || r.k === k,
  );
  const data = tables(rows, 0, code),
    table = tab === 0 ? tables(selected, 0, code)[0] : data[tab];
  const hasFiles = resolved.some((r) => r.evidence);
  const columns =
    tab === 0
      ? [
          1,
          ...(hasFiles ? [11] : []),
          2,
          3,
          20,
          21,
          22,
          ...(hasFiles ? [15, 16, 17, 18, 19] : []),
          4,
          5,
          12,
          13,
          6,
          7,
          8,
        ]
      : table[0]
          .map((_, i) => i)
          .filter((i) => tab !== 1 || hasFiles || code || i !== 1);
  return (
    <div className={dark ? "dark" : ""}>
      <div className="wrap">
        <header>
          <strong>
            <i>✓</i> Teams Tracker
          </strong>
          <div>
            <button onClick={() => toggle(!dark)}>
              {dark ? "☀ Sáng" : "☾ Tối"}
            </button>{" "}
            <button onClick={() => location.reload()}>Xóa phiên</button>
          </div>
        </header>
        <fieldset disabled={busy}>
          <Import
            invalidate={() => {
              if (template) show([], "Đã đổi đầu vào · Hãy đối chiếu lại");
            }}
            accept={(a, file, count, expected) => {
              connect(undefined);
              show(
                a,
                a[0]?.origin === "Thư mục SharePoint"
                  ? "Student Work"
                  : a[0]?.origin?.startsWith("Teams")
                    ? "Teams · Ready to grade"
                    : "Teams Posts",
              );
              setTemplate(file);
              setScope(expected);
              setExpectedCount(String(expected.titles.length));
              reportCount(count);
            }}
          />
          <section className="bar">
            <details>
              <summary>Cài đặt · Kết nối Microsoft</summary>
              <p>
                Nhập hai ID trên trang Overview của ứng dụng Entra. Redirect URI
                loại SPA là <b>{location.origin}/</b>
              </p>
              <div className="flex">
                <input
                  placeholder="Tenant ID"
                  value={tenant}
                  onChange={(e) => org(e.target.value)}
                />
                <input
                  placeholder="Client ID"
                  value={client}
                  onChange={(e) => app(e.target.value)}
                />
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const g = await login(client.trim(), tenant.trim());
                      connect(g);
                      pick(0);
                      show([], "Teams");
                      note(
                        g.classes.length
                          ? "Chọn lớp rồi tải bài."
                          : "Tài khoản không có lớp.",
                      );
                    })
                  }
                >
                  Đăng nhập Microsoft
                </button>
              </div>
            </details>
            <label className="button">
              ↑ Nhập Excel / CSV
              <input
                hidden
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  const f = e.target.files[0];
                  e.target.value = "";
                  if (f)
                    run(async () => {
                      const a = await read(f);
                      connect(undefined);
                      show(a, "Tệp đã nhập");
                    });
                }}
              />
            </label>
            <button
              onClick={() => {
                connect(undefined);
                show(demo(), "Dữ liệu mẫu");
              }}
            >
              Xem mẫu
            </button>
          </section>
          {graph?.classes.length > 0 && (
            <section className="flex">
              <select
                value={index}
                onChange={(e) => {
                  pick(+e.target.value);
                  show([], "Teams");
                }}
              >
                {graph.classes.map((c, i) => (
                  <option key={i} value={i}>
                    {c.displayName}
                  </option>
                ))}
              </select>
              <button onClick={() => run(() => load(index))}>
                Tải bài của lớp
              </button>
            </section>
          )}
          <div
            role={isError ? "alert" : "status"}
            className={isError ? "notice-error" : ""}
          >
            {msg}
          </div>
          <header>
            <div>
              <small>{source} &nbsp; / &nbsp; UTC+7</small>
              <h1>Theo dõi bài nộp</h1>
            </div>
            <button
              className="primary"
              disabled={!rows.length}
              onClick={() =>
                run(async () => {
                  await save(data, source === "Dữ liệu mẫu" ? "Demo" : cls);
                  note(
                    "Đã xuất cả 3 trang tính với tất cả trạng thái trong bộ lọc lớp, bài, ngày và sinh viên.",
                  );
                })
              }
            >
              ↓ Xuất Excel
            </button>
          </header>
          {template && scope && (
            <section>
              <div className="flex">
                <label>
                  Số bài tính BT theo danh sách gốc
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={expectedCount}
                    onChange={(e) => setExpectedCount(e.target.value)}
                  />
                </label>
                <label>
                  Điểm BT · Làm tròn
                  <select
                    value={digits}
                    onChange={(e) => roundTo(+e.target.value)}
                  >
                    <option value={0}>Số nguyên</option>
                    <option value={1}>1 chữ số thập phân</option>
                    <option value={2}>2 chữ số thập phân</option>
                  </select>
                </label>
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      note(
                        await exportDut(
                          template,
                          resolved,
                          digits,
                          scope,
                          Number(expectedCount),
                        ),
                      );
                    })
                  }
                >
                  ↓ Xuất mẫu DUT (.xlsx)
                </button>
              </div>
              {msg && (
                <p
                  role={isError ? "alert" : "status"}
                  className={isError ? "notice-error" : ""}
                >
                  <strong>{msg}</strong>
                </p>
              )}
              <p>
                {template.name} · {new Set(resolved.map((r) => r.id)).size} sinh
                viên · BT = trung bình {scope.titles.length} bài đã chọn, gồm cả
                điểm 0. Xuất toàn lớp, bỏ qua bộ lọc. Giữ nguyên mẫu và tên tệp.
              </p>
              {scope.blockers.map((message) => (
                <p role="alert" key={message}>
                  {message}
                </p>
              ))}
              {unmatched > 0 && (
                <p role="alert">
                  Có {unmatched} tệp chưa ghép. Kiểm tra trước khi nhập điểm vào
                  hệ thống.
                </p>
              )}
            </section>
          )}
          <section className="flex">
            <label>
              Lớp học phần
              <select
                value={cls}
                onChange={(e) => {
                  choose(e.target.value);
                  reset();
                }}
              >
                {[...new Set(all.map((r) => r.cls))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Tên bài tập
              <input
                value={q}
                placeholder="Tất cả bài"
                onChange={(e) => query(e.target.value)}
              />
            </label>
            <label>
              Lọc theo
              <select value={by} onChange={(e) => field(e.target.value)}>
                <option value="due">Hạn nộp</option>
                <option value="given">Ngày giao</option>
                <option value="sub">Ngày nộp</option>
              </select>
            </label>
            <label>
              Từ ngày
              <input
                type="date"
                value={start}
                onChange={(e) => from(e.target.value)}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={end}
                onChange={(e) => to(e.target.value)}
              />
            </label>
            <button onClick={reset}>Đặt lại</button>
          </section>
          {start && end && start > end && <p>Khoảng ngày không hợp lệ.</p>}
          <section
            hidden={
              source === "Student Work" || source === "Teams · Ready to grade"
            }
          >
            <details>
              <summary>
                Hạn nộp · {rule.minutes ?? 75} phút từ giờ giao ·{" "}
                {pending.length} bài thiếu giờ chính thức
              </summary>
              <p>
                Chỉ ước tính khi ngày giao trùng ngày hết hạn. Hạn có đủ ngày
                giờ được giữ nguyên. Cấu hình lưu trên trình duyệt theo nguồn và
                tên lớp.
              </p>
              <div className="flex">
                <label>
                  Thời lượng (phút)
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    defaultValue={rule.minutes ?? 75}
                    key={key}
                    onBlur={(e) => {
                      const n = +e.target.value;
                      if (Number.isInteger(n) && n > 0 && n <= 1440)
                        configure({ minutes: n });
                      else e.target.value = String(rule.minutes ?? 75);
                    }}
                  />
                </label>
                <label>
                  Gia hạn cho bài thiếu giờ (phút)
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    defaultValue={rule.grace ?? 0}
                    key={key + "g"}
                    onBlur={(e) => {
                      const n = +e.target.value;
                      if (Number.isInteger(n) && n >= 0 && n <= 1440)
                        configure({ grace: n });
                      else e.target.value = String(rule.grace ?? 0);
                    }}
                  />
                </label>
              </div>
              {pending.map((r) => (
                <label key={r.aid} style={{ display: "block", marginTop: 10 }}>
                  {r.title} · {r.pending} · {r.origin}{" "}
                  <input
                    type="datetime-local"
                    value={rule.manual?.[r.aid] || ""}
                    onChange={(e) =>
                      configure({
                        manual: { ...rule.manual, [r.aid]: e.target.value },
                      })
                    }
                  />
                </label>
              ))}
            </details>
            {pending.length > 0 && (
              <p>
                Kiểm tra hạn ước tính trước khi dùng điểm. Xóa giờ thủ công để
                quay lại quy tắc mặc định.
              </p>
            )}
          </section>
          {pending.length > 0 && (
            <section>
              <details>
                <summary>Ghép giờ giao từ Teams Posts</summary>
                <p>
                  Dán văn bản các thông báo của lớp này theo mẫu tiếng Anh bên
                  dưới. Dùng giờ Việt Nam. Chỉ ghép tên duy nhất, cùng ngày và
                  thiếu giờ hạn. Văn bản dán chỉ xử lý trong phiên.
                </p>
                <label>
                  Năm giao bài{" "}
                  <input
                    type="number"
                    value={postYear}
                    onChange={(e) => setYear(+e.target.value)}
                  />
                </label>
                <textarea
                  style={{ display: "block", width: "100%", margin: "10px 0" }}
                  rows={5}
                  placeholder={
                    "Assignments 9/21 8:44 AM\nBai tap 21/09\nDue Sep 21"
                  }
                  value={postText}
                  onChange={(e) => setText(e.target.value)}
                />
                <button
                  disabled={
                    !postText.trim() || postYear < 2000 || postYear > 2100
                  }
                  onClick={applyPosts}
                >
                  Ghép với lớp đang chọn
                </button>
              </details>
            </section>
          )}

          <section>
            <b>
              {tiers
                .map(
                  (v) =>
                    rows.filter((r) => points(r) === v).length +
                    " lượt " +
                    (v === "" ? "cần xác minh" : v + " điểm"),
                )
                .join(" · ")}
            </b>
            <p>
              Đến 30 phút 9đ · trên 30 phút 7đ · trên 60 phút 5đ · trên 100 phút
              3đ · trên 120 phút 2đ. Tệp Working chưa bấm Nộp được trừ 1 điểm
              sau khi tính mức trễ theo giờ tệp được tạo. Tệp thiếu giờ tạo cần
              kiểm tra. Turned in late không kèm số phút được 9 điểm mặc định.
              Nếu đã quét đủ Submitted và Working, bài quá hạn không có tệp được
              0 điểm. Nếu chỉ có Teams, hãy xác minh bài chưa nộp trước khi cho 0. Nhập
              phút trễ ở bảng Bài nộp để sửa điểm, nhập 0 nếu đúng hạn.
            </p>
            {hasFiles && (
              <p>
                <b>
                  {resolved.filter((r) => r.missingTeams).length} dòng thiếu
                  Teams ·{" "}
                  {resolved.filter((r) => draft(r) && points(r) === "").length}{" "}
                  tệp nháp cần chấm · {verifyRows.length} dòng cần xác minh.
                </b>{" "}
                {verifyRows.length > 0 && (
                  <button
                    type="button"
                    className={onlyVerify ? "verify-btn active" : "verify-btn"}
                    onClick={() => {
                      setOnlyVerify(!onlyVerify);
                      filter(-1);
                      view(0);
                    }}
                  >
                    {onlyVerify
                      ? "✓ Hiện tất cả dòng"
                      : "⚠ Chỉ xem cần xác minh (" + verifyRows.length + ")"}
                  </button>
                )}{" "}
                Nếu thiếu dòng, quét lại rồi dán bổ sung vào đúng bài trước khi
                xuất DUT.
              </p>
            )}
            {resolved.some((r) => r.evidence === "Submitted") && (
              <label>
                <input
                  type="checkbox"
                  checked={proxy}
                  onChange={(e) => useProxy(e.target.checked)}
                />{" "}
                Ước tính cho Submitted thiếu trạng thái Teams bằng giờ sửa cuối
                của tệp. Giờ sửa có thể khác giờ nộp. Kết quả áp dụng cả khi
                xuất DUT.
              </label>
            )}
          </section>
          <div className="cards">
            {["Tất cả", ...labels].map((l, x) => {
              let i = x - 1,
                n = i < 0 ? rows.length : counts[i];
              return (
                <button
                  key={l}
                  className={!onlyVerify && k === i ? "active" : ""}
                  onClick={() => {
                    setOnlyVerify(false);
                    filter(i);
                    view(0);
                  }}
                >
                  {l}
                  <b>{n}</b>
                  <em
                    style={{
                      background: colors[i] ? "#" + colors[i] : "#4087e9",
                      width: (100 * n) / (rows.length || 1) + "%",
                    }}
                  />
                </button>
              );
            })}
          </div>
          <section>
            <header>
              <nav>
                {views.map((v, i) => (
                  <button
                    key={v}
                    className={tab === i ? "active" : ""}
                    onClick={() => {
                      view(i);
                      filter(-1);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </nav>
              <input
                placeholder="Tìm sinh viên, email…"
                value={name}
                onChange={(e) => search(e.target.value)}
              />
            </header>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {columns.map((i) => (
                      <th key={i}>{table[0][i]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.slice(1).map((r, j) => (
                    <tr key={tab === 0 ? rowKey(selected[j]) : j}>
                      {columns.map((i) => {
                        const color = tint(r[i]);
                        const c = color ? "#" + color : "";
                        return (
                          <td key={i}>
                            {tab === 0 &&
                            i === 22 &&
                            selected[j].missingTeams ? (
                              "Quét lại"
                            ) : tab === 0 && i === 20 && draft(selected[j]) && !Number.isFinite(selected[j].uploadAt) ? (
                              <select
                                aria-label={"Điểm nháp " + r[1]}
                                value={selected[j].draftScore ?? ""}
                                onChange={(e) => {
                                  const next = { ...drafts };
                                  const key = rowKey(selected[j]);
                                  if (e.target.value === "") delete next[key];
                                  else next[key] = +e.target.value;
                                  setDrafts(next);
                                }}
                              >
                                <option value="">Thiếu giờ tải</option>
                                <option value="0">0 điểm nếu không phải bài</option>
                              </select>
                            ) : tab === 0 &&
                              i === 20 &&
                              needsMissingCheck(selected[j]) &&
                              selected[j].delayMinutes === undefined ? (
                              <select
                                aria-label={
                                  "Xác minh chưa nộp " + r[1] + " " + r[3]
                                }
                                value={selected[j].verifiedMissing ? "0" : ""}
                                onChange={(e) =>
                                  setVerifiedMissing({
                                    ...verifiedMissing,
                                    [rowKey(selected[j])]:
                                      e.target.value === "0",
                                  })
                                }
                              >
                                <option value="">Cần xác minh</option>
                                <option value="0">Đã xác minh: 0 điểm</option>
                              </select>
                            ) : tab === 0 && i === 22 && draft(selected[j]) && !Number.isFinite(selected[j].uploadAt) ? (
                              "—"
                            ) : tab === 0 && i === 22 ? (
                              <>
                                <div>
                                  {r[i] === "" ? "—" : Number(r[i]).toFixed(2)}
                                </div>
                                <DelayInput
                                  label={
                                    "Nhập phút trễ " + r[1] + " " + r[3]
                                  }
                                  value={delays[rowKey(selected[j])]}
                                  onCommit={(n) => {
                                    const key = rowKey(selected[j]);
                                    const next = { ...delays };
                                    if (n === undefined) delete next[key];
                                    else next[key] = n;
                                    setDelays(next);
                                  }}
                                />
                              </>
                            ) : c ? (
                              <span style={{ background: c }}>{r[i]}</span>
                            ) : r[i] === "" ? (
                              "—"
                            ) : (
                              r[i]
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {table.length === 1 && <p>Không có dữ liệu phù hợp.</p>}
            <p>
              {table.length - 1} dòng · Thẻ trạng thái chỉ lọc bảng Bài nộp.
              Excel gồm mọi trạng thái.
            </p>
          </section>
          <details>
            <summary>Thiết lập bảng học kỳ và hướng dẫn nhập tệp</summary>
            <p>
              <label>
                <input
                  type="checkbox"
                  checked={code}
                  onChange={(e) => extract(e.target.checked)}
                />{" "}
                Dùng phần trước @ của tài khoản làm MSSV
              </label>
            </p>
            <p>
              Xuất Excel từ dữ liệu mẫu để lấy khuôn nhập. Dùng trang đầu tiên,
              mỗi dòng một sinh viên và một bài. Xóa cột Phân loại nếu muốn tự
              tính từ thời gian, giữ trạng thái “working” cho bài chưa nộp. Kiểm
              tra riêng các trường hợp gia hạn và giao lại.
            </p>
          </details>
        </fieldset>
      </div>
    </div>
  );
}
if (window === window.top && !(window.opener && location.hash))
  createRoot(document.getElementById("root")).render(<App />);
