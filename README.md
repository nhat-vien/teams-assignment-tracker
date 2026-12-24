# Teams Assignment Tracker V2

Sổ bài tập tiếng Việt chạy trong trình duyệt. Mở ứng dụng để thử dữ liệu mẫu hoặc nhập XLSX, CSV UTF-8. Chọn **Kết nối Microsoft** để đọc dữ liệu Teams Education của tài khoản trường.

## Cloudflare Pages qua GitHub

1. Trên Cloudflare Dashboard vào Workers & Pages, tạo ứng dụng Pages, chọn kết nối Git và cấp quyền cho riêng repo nhat-vien/teams-assignment-tracker.
2. Chọn nhánh main, thư mục gốc repo, build command `npm run build`, output `dist`. Đặt NODE_VERSION là 22.16.0 hoặc Node 24. Lưu và triển khai. Các lần đẩy tiếp theo lên main sẽ kích hoạt build nếu bật tự động.
3. Sao chép URL HTTPS thực tế. Ở Microsoft Entra → App registrations, đăng ký ứng dụng single tenant của trường. Authentication → Add a platform → Single-page application. Thêm URL gốc kèm dấu / cuối, ví dụ https://ten-du-an.pages.dev/ và http://localhost:5173/ nếu cần. Nếu đã có cấu hình desktop hãy thêm nền tảng SPA riêng.
4. API permissions → Microsoft Graph → Delegated permissions → EduRoster.ReadBasic và EduAssignments.ReadBasic. Xin quản trị viên trường cấp admin consent. Không tạo client secret.
5. Nhập Directory (tenant) ID và Application (client) ID từ Overview trong ứng dụng. Có thể cấu hình VITE_TENANT_ID và VITE_CLIENT_ID lúc build để điền sẵn. Hai giá trị này công khai trong bundle. Không lưu bí mật trong biến VITE_.
6. Cho phép cửa sổ đăng nhập Microsoft, chọn lớp rồi tải bài. Nếu gặp AADSTS50011 kiểm tra chính xác redirect URI. Với 403 kiểm tra quyền và vai trò giáo viên. Kiểm tra số người nhận và vài trường hợp nộp trễ trên Teams trước khi sử dụng chính thức.

## Phát triển

Node 24, chạy `npm ci`, `npm test`, `npm run dev`. Build bằng `npm run build`. Thư mục dist chỉ chứa trang tĩnh. Xóa phiên sẽ tải lại trang, xóa dữ liệu trong RAM nhưng không đăng xuất tài khoản Microsoft toàn trình duyệt.

## Dữ liệu và giới hạn

- Trình duyệt gọi Microsoft Graph v1.0 và xử lý bảng tại chỗ. Không gửi bài nộp lên máy chủ ứng dụng. Không đưa bảng sinh viên lên repo công khai. Bảo vệ tệp tải xuống.
- Khi kết nối Microsoft trực tiếp, Tracker đọc `submission/resources` của các bài còn `working`. Chỉ tệp do sinh viên thêm (không trỏ về tài nguyên bài giáo viên) được tính là tệp chưa nộp; lấy giờ tạo của tệp mới nhất để tính mức điểm theo hạn rồi trừ 1. Không cần mở SharePoint cho luồng này. Nếu thiếu giờ tạo thì để trống điểm để xác minh.
- Tải các bài assigned của một lớp và các đối tượng submission Microsoft trả về. Không tính sinh viên không có trong danh sách người nhận. Kiểm tra bài nhóm, gia hạn cá nhân, bài trả lại và các lần rút/nộp lại trên Teams. Sử dụng hạn chung và thời điểm hiện có, không truy vết lần đầu. Thời gian Việt Nam, độ chính xác tới mili giây.
- Nhập trang đầu của XLSX hoặc CSV dạng mỗi hàng một lượt giao. Dùng Xuất Excel ở chế độ mẫu để xem tiêu đề. Hỗ trợ các tên cột như Student Name, Email, Assignment, Due Date, Submitted Date, Status. Nếu không có cột bài, ứng dụng hỏi tên chung. Bảng điểm dạng nhiều bài ngang cần chuyển về dạng từng dòng. Không suy ra người không nộp từ hàng bị thiếu.
- Thời gian dùng dd/mm/yyyy HH:mm:ss hoặc ISO có múi giờ. Nên cung cấp cả giờ và phút. Cột Phân loại theo nhãn ứng dụng được ưu tiên. Để tự tính, bỏ nhãn và giữ hai mốc giờ. Ghi working cho trường hợp chưa nộp, excused khi miễn. Thiếu căn cứ sẽ ghi Cần kiểm tra. Tệp nhập là ảnh chụp trạng thái tại lúc xuất.
- Excel có Chi tiết, Theo sinh viên và Theo bài. Điểm tham khảo chỉ xét đúng giờ, trễ, không nộp. Bộ lọc ngày nộp loại các hàng thiếu giờ nộp nên dùng hạn nộp để thống kê toàn lớp.

## Hạn nộp ước tính

Nhập Excel/CSV có tên sinh viên, tên bài và thời gian nộp hoặc trạng thái. Với bài có hạn chỉ ghi ngày, dùng cột Ngày giao có giờ Việt Nam để tính thêm 75 phút khi hai ngày trùng nhau. Nếu thiếu giờ giao, mở Ghép giờ giao từ Teams Posts và dán văn bản sao chép từ kênh (mẫu tiếng Anh, tháng/ngày, giờ AM/PM). Chọn đúng năm. Chỉ ghép theo tên duy nhất trong lớp và ngày trùng khớp. Khi thiếu cả hạn lẫn giờ giao, có thể lấy cả hai từ thông báo cùng ngày. Thời điểm đăng chỉ là đại diện cho giờ giao.

Trong mục Hạn nộp, điều chỉnh thời lượng, gia hạn và mốc thủ công theo bài. Cấu hình lưu tại trình duyệt theo nguồn và tên lớp, dùng tên lớp riêng cho mỗi học kỳ. Hạn có giờ trong tệp hoặc Teams được giữ nguyên. Thời gian ước tính vượt ngày hoặc thiếu dữ liệu cần kiểm tra. Nhãn trạng thái đã cung cấp được ưu tiên. Khi đổi hạn, dùng thời điểm nộp và trạng thái thô submitted hoặc working để tính lại. Không suy ra thời điểm nộp từ ngày sửa file. Xác minh các kết quả ước tính trước khi dùng điểm.

## Nhập lớp từ Teams và SharePoint

1. Tải tiện ích từ liên kết TeamsPosts.zip trên trang chủ, giải nén. Trong edge://extensions hoặc chrome://extensions, nếu trường cho phép, bật Developer mode và Load unpacked thư mục có manifest.json. Có thể bỏ qua tiện ích và sao chép thủ công.
2. Mở Posts của lớp trong Teams Web tiếng Anh, định dạng M/D h:mm AM, múi giờ Việt Nam. Nhấn tiện ích, kiểm tra và sao chép các thông báo đã tải. Chỉ đọc DOM tab Teams đang chọn khi bấm. Không tự cuộn, không lấy cookie, không chuyển dữ liệu qua mạng. Nếu cuộn nhiều đợt, dán nối tiếp và bỏ các bản trùng.
3. Trong SharePoint tải ZIP từ Student Work / Submitted files. Chọn danh sách XLSX hoặc CSV một dòng mỗi sinh viên với Họ tên, MSSV, Email. Đặt MSSV kiểu văn bản để giữ số 0 đầu. Dán bài đăng, chọn năm rồi Đối chiếu lớp.
4. Chỉ nhận thông báo có ngày giao và hạn cùng ngày. Các bài không khớp mẫu bị bỏ qua, cần so số lượng. Nếu tên bài có dấu / thì quy ước tên thư mục dùng _. Ghép duy nhất theo tên, tài khoản hoặc mã và tên bài. Kiểm tra tệp chưa ghép. Bảng tạo mọi cặp sinh viên và bài nên có thể gồm người không được giao bài.
5. ZIP không cung cấp bằng chứng về giờ nộp. Trang Chi tiết ghi tình trạng tệp, Bảng học kỳ dùng tình trạng tệp khi đối chiếu ZIP. Xuất Excel để lưu. Nếu có giờ nộp thật, nhập vào cột Nộp lúc và đặt Trạng thái gốc thành submitted trước khi nhập lại. Không sử dụng thời gian chỉnh sửa tệp để tính điểm.

## SharePoint • Tiện ích 2.0

Giải nén TeamsPosts.zip, cập nhật tiện ích trên Edge hoặc Chrome. Mở thư mục Student Work → Submitted files trên SharePoint của lớp, bấm tiện ích → Đọc cả lớp. Giữ popup mở đến khi hoàn tất. Thao tác này chỉ yêu cầu tên thư mục, tên tệp và TimeLastModified qua SharePoint REST bằng phiên đang có của người dùng. Chỉ hỗ trợ đường dẫn /sites/ hoặc /teams/ và cấu trúc Submitted files / sinh viên / bài / tệp trực tiếp. Không tải bài làm hay ghi dữ liệu lên SharePoint. Nếu thiếu quyền, dùng ZIP. Đọc bài đang mở chỉ đọc các dòng tệp đã tải trong giao diện, cần UTC+7 và giờ Mỹ dạng M/D/YYYY h:mm AM. Có thể bỏ sót các dòng chưa tải.

Tải JSON, giữ riêng trên máy và chọn trong ô SharePoint ở mục 2 cùng danh sách lớp và nội dung Posts. Cột Sửa cuối (VN) lấy giờ sửa muộn nhất của các tệp ghép được. Không dùng để xác định Turn in hay tự động tính điểm. Kiểm tra các mục chưa ghép trước khi kết luận.

## 2.1 • Điểm theo tệp
Dùng tiện ích tại Submitted files rồi Working files, tải hai JSON riêng. JSON Submitted v2.0 vẫn dùng được. Chọn đúng hai ô khi đối chiếu. Với tệp chỉ có trong Working và trạng thái Teams chưa nộp, dùng giờ tạo tệp để tính mức điểm theo hạn rồi trừ 1: đúng hạn 8, trễ hạn theo thang 9/7/5/3/2 trừ 1. Nếu tệp JSON cũ thiếu giờ tạo thì để trống điểm để xác minh. Kiểm tra danh sách chưa ghép và tệp mẫu do hệ thống tạo trước khi chốt điểm. Không dùng thời gian Modified để tính điểm.

## 2.2 • Student Work
Mở thư viện Student Work tại nơi hiển thị Submitted files và Working files. Chọn Đọc cả hai thư mục và tải JSON, giữ popup mở. Tracker chỉ tạo StudentWork.json khi đọc xong cả hai nguồn. Nếu đã chọn _Teams.json ở Tệp nguồn, chọn StudentWork.json ở ô Bổ sung SharePoint; nếu chưa có _Teams.json, có thể chọn StudentWork.json làm tệp nguồn chính. Bỏ qua ô Working riêng khi dùng StudentWork.json. Vẫn hỗ trợ hai tệp cũ. Tệp chỉ có trong Working được chấm theo giờ tạo trừ 1 điểm khi đã ghép trạng thái Teams chưa nộp; không có tệp khớp là 0 nếu đã đọc đủ hai nguồn. Thiếu nguồn không tự quy thành 0. Chỉ kiểm tra tệp trực tiếp trong thư mục từng bài. Kiểm tra tên chưa ghép và các bài không giao cho cả lớp trước khi sử dụng.

Mở đúng SharePoint của lớp từ Teams → Tệp → Mở trong SharePoint, hoặc dùng nút Mở SharePoint trong Tracker để tìm lớp. Tại thư viện Student Work, bấm tiện ích → Đọc cả hai thư mục và tải JSON. Trong Tracker, chọn danh sách lớp DUT và _Teams.json ở ô Tệp nguồn. Ô Bổ sung SharePoint sẽ xuất hiện: chọn StudentWork.json tại đây rồi bấm Cập nhật từ Teams + SharePoint. Trạng thái và hạn từ Teams được giữ lại; tệp và giờ tạo từ SharePoint được ghép để tính điểm cho các dòng Đã xem. JSON mới giữ liên kết thư viện để nút Mở Student Work dẫn về đúng trang sau khi chọn tệp. Nếu chưa có _Teams.json, vẫn có thể chọn StudentWork.json làm tệp nguồn chính.

Với bài đã quá hạn và StudentWork.json xác nhận đã đọc đủ cả Submitted files lẫn Working files, sinh viên không có tệp ở cả hai nguồn được 0 điểm, kể cả khi tên sinh viên không ghép được với dòng trạng thái Teams. Nếu thiếu một nguồn hoặc bài chưa đến hạn, điểm vẫn để trống để xác minh. Chỉ áp dụng cho bài thực sự giao cho sinh viên; bỏ chọn bài không giao cho cả lớp.

Nút Mở SharePoint ở phía trên mở thư viện đã ghi trong JSON gần nhất, hoặc trang SharePoint chung nếu chưa có liên kết. Khi cần làm mới, quét lại bằng tiện ích rồi chọn JSON mới tại ô Bổ sung SharePoint.

## 2.3 • Bảng điểm DUT
Từ Student Work, dùng tiện ích 2.3 đọc cả hai nguồn. Chọn bảng điểm DUT gốc và StudentWork.json. Tên bài lấy từ các thư mục của cả hai nguồn, kể cả thư mục không chứa tệp. Tệp 2.2 chỉ có tên bài xuất hiện trong đường dẫn tệp. Không cần Teams Posts trừ khi muốn lấy ngày hạn. Kiểm tra danh sách, bỏ chọn bài không tính điểm hoặc không giao cho toàn lớp. Hai bài cùng tên thư mục được coi là một bài.

Sau Đối chiếu lớp, Xuất Excel tạo báo cáo. Xuất mẫu DUT tạo bản sao cùng tên của file gốc với cột BT ghi số trung bình cộng tất cả bài đã chọn, gồm điểm 0, theo MSSV, không áp dụng bộ lọc xem. Nhập số bài tính BT theo danh sách gốc. Nếu một bài đã chọn bị thiếu, quét chưa đủ hoặc còn điểm chưa xác minh thì không xuất được mẫu chính thức; vẫn có thể tải báo cáo Excel để đối chiếu. Mặc định một chữ số thập phân, có thể chọn 0 hoặc 2. Mẫu yêu cầu MSSV cột B, BT cột F, sinh viên từ hàng 5. Kiểm tra đúng lớp, tệp chưa ghép và điểm trước khi nhập lên hệ thống.

Với _Teams.json, `Turned in late` không kèm thời lượng nhận 9 điểm mặc định, không suy ra số phút. Khi chỉ dùng Teams, `Viewed` hoặc `Not turned in` không tự nhận 0; chọn «Đã xác minh: 0 điểm» sau khi kiểm tra. Tệp tạm từ tiện ích 2.7.12 ghi cả danh sách bài dự kiến; tệp tạm cũ thiếu tên bài cần được quét tiếp đến khi đủ hoặc xuất lại bằng phiên bản mới.
