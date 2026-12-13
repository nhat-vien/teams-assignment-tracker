import React, { useState } from "react";
import JSZip from "jszip";
import { posts, type Row } from "./core.ts";
import { read } from "./files";
import { match } from "./match.ts";
export default function Import({ accept }: { accept: (rows: Row[]) => void }) {
  const [cls, set] = useState(""),
    [year, y] = useState(new Date().getFullYear()),
    [text, paste] = useState(""),
    [roster, list] = useState<File>(),
    [archive, zip] = useState<File>(),
    [msg, note] = useState(""),
    [other, warn] = useState<string[]>([]),
    [busy, wait] = useState(false);
  async function go() {
    wait(true);
    note("Đang đọc…");
    warn([]);
    try {
      if (!roster || !cls.trim())
        throw Error("Nhập tên lớp và chọn danh sách sinh viên.");
      const times = posts(text, year);
      if (!times.size || year < 2000 || year > 2100)
        throw Error("Kiểm tra năm và mẫu bài đăng cùng ngày.");
      const people = await read(roster, true);
      if (people.length * times.size > 30000)
        throw Error("Chia nhỏ theo nhóm bài, tối đa 30.000 dòng.");
      if (archive?.size > 300 * 1024 * 1024)
        throw Error("Chọn ZIP dưới 300 MB.");
      const files = archive
        ? Object.values(
            (await JSZip.loadAsync(await archive.arrayBuffer())).files,
          )
            .filter((f) => !f.dir)
            .map((f) => f.name)
        : [];
      if (archive && !files.length)
        throw Error("Không tìm thấy tệp trong ZIP.");
      const { rows, other } = match(people, files, times, cls.trim());
      accept(rows);
      warn(other);
      note(
        people.length +
          " sinh viên • " +
          times.size +
          " bài cùng ngày • " +
          rows.filter((r) => r.evidence === "Có tệp").length +
          " lượt có tệp • " +
          other.length +
          " tệp chưa ghép. Kiểm tra số bài và thư mục trước khi xuất.",
      );
    } catch (e) {
      note("Chưa thay báo cáo. " + e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <details open>
        <summary>Nhập lớp từ Teams và SharePoint</summary>
        <fieldset disabled={busy}>
          <div className="flex">
            <label>
              Tên lớp và học kỳ
              <input
                value={cls}
                placeholder="Linux 24A • HK1"
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <label>
              Danh sách lớp (.xlsx, .csv)
              <input
                id="roster"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => list(e.target.files[0])}
              />
            </label>
            <label>
              Submitted files (.zip, tùy chọn)
              <input
                id="archive"
                type="file"
                accept=".zip"
                onChange={(e) => zip(e.target.files[0])}
              />
            </label>
            <label>
              Năm giao
              <input
                type="number"
                value={year}
                onChange={(e) => y(+e.target.value)}
              />
            </label>
          </div>
          <p>
            Danh sách có cột Họ tên, MSSV, Email. ZIP theo cấu trúc Sinh viên /
            Bài tập / Tệp. Dán thông báo cùng ngày từ Posts tiếng Anh theo giờ
            Việt Nam, mỗi bài một lần.
          </p>
          <textarea
            aria-label="Thông báo Teams"
            style={{ width: "100%" }}
            rows={4}
            value={text}
            placeholder={"9/21 8:44 AM\nBai tap 21/09\nDue Sep 21"}
            onChange={(e) => paste(e.target.value)}
          />
          <button className="primary" onClick={go}>
            Đối chiếu lớp
          </button>{" "}
          <a href="/TeamsPosts.zip" download>
            Tải tiện ích Edge / Chrome
          </a>
          <p>
            Chỉ đọc tên tệp trong ZIP. Thiếu tệp chưa đủ kết luận không nộp. Mọi
            cặp sinh viên và bài đều cần đối chiếu với Teams trước khi tính
            điểm.
          </p>
          <strong style={{ fontSize: 14 }}>{msg}</strong>
          {!!other.length && (
            <details>
              <summary>Tệp chưa ghép (tối đa 100)</summary>
              {other.slice(0, 100).map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </details>
          )}
        </fieldset>
      </details>
    </section>
  );
}
