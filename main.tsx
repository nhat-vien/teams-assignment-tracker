import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { day, demo, labels, tables, type Row } from "./core.ts";
import { read, save, colors } from "./files";
import { login } from "./graph";
import "./style.css";
const views = ["Bài nộp", "Bảng học kỳ", "Theo bài"];
function App() {
  const [all, set] = useState<Row[]>(demo),
    [source, src] = useState("Dữ liệu mẫu"),
    [cls, choose] = useState(all[0]?.cls || "");
  const [graph, connect] = useState<Awaited<ReturnType<typeof login>>>(),
    [index, pick] = useState(0);
  const [busy, wait] = useState(false),
    [msg, note] = useState(""),
    [dark, toggle] = useState(false),
    [tab, view] = useState(0);
  const [q, query] = useState(""),
    [name, search] = useState(""),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [by, field] = useState("due"),
    [k, filter] = useState(-1);
  const [late, point] = useState(8),
    [code, extract] = useState(false);
  const [tenant, org] = useState(import.meta.env.VITE_TENANT_ID || ""),
    [client, app] = useState(import.meta.env.VITE_CLIENT_ID || "");
  function reset() {
    query("");
    search("");
    from("");
    to("");
    filter(-1);
    field("due");
  }
  function show(a: Row[], s: string) {
    set(a);
    choose(a[0]?.cls || "");
    src(s);
    reset();
    view(0);
    note(a.length ? "" : "Chưa có bài đã giao.");
  }
  async function run(f: () => Promise<void>) {
    wait(true);
    note("Đang xử lý…");
    try {
      await f();
    } catch (e) {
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
  const rows = all.filter((r) => {
    const d = day(r[by]);
    return (
      r.cls === cls &&
      r.title.toLowerCase().includes(q.toLowerCase()) &&
      (r.name + " " + r.user).toLowerCase().includes(name.toLowerCase()) &&
      (!start || d >= start) &&
      (!end || (!!d && d <= end))
    );
  });
  const counts = labels.map((_, i) => rows.filter((r) => r.k === i).length);
  const selected = rows.filter((r) => k < 0 || r.k === k);
  const data = tables(rows, late, code),
    table = tab === 0 ? tables(selected, late, code)[0] : data[tab];
  const columns =
    tab === 0
      ? [1, 2, 3, 5, 6, 7, 8]
      : table[0].map((_, i) => i).filter((i) => tab !== 1 || code || i !== 1);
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
          <section className="bar">
            <details>
              <summary>Kết nối Microsoft</summary>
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
          <div role="status">{msg}</div>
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
          <div className="cards">
            {["Tất cả", ...labels].map((l, x) => {
              let i = x - 1,
                n = i < 0 ? rows.length : counts[i];
              return (
                <button
                  key={l}
                  className={k === i ? "active" : ""}
                  onClick={() => {
                    filter(i);
                    view(0);
                  }}
                >
                  {l}
                  <b>{n}</b>
                  <em
                    style={{
                      background: colors[i] || "#4087e9",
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
                    <tr key={j}>
                      {columns.map((i) => {
                        const c = colors[labels.indexOf(String(r[i]))];
                        return (
                          <td key={i}>
                            {c ? (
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
            Điểm nộp trễ{" "}
            <input
              type="number"
              min="0"
              max="10"
              value={late}
              onChange={(e) =>
                point(Math.min(10, Math.max(0, +e.target.value)))
              }
            />
            <p>
              Điểm tham khảo lấy trung bình các bài đúng giờ (10), trễ và không
              nộp (0). Các trạng thái khác được loại khỏi mẫu số. Không ghi điểm
              lên Teams.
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
