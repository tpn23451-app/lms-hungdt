# Hệ thống Học tập & Thi trực tuyến TBS (Web tĩnh thuần HTML/CSS/JS)

## 1. Kiến trúc tách lõi Engine dùng chung
- `runner.html` + `engine/katex-offline.js`: Chứa **duy nhất 1 lần** toàn bộ lõi hiển thị đề thi (`KaTeX` offline, đồ thị động 2D `FX.plot`, hình không gian 3D xoay `FX.solid`, bảng biến thiên `tkzTab`, bảng số liệu `tabular`, gợi ý theo bậc, lời giải toàn màn hình có cây viết, bảng trắng, chế độ luyện tập và chế độ thi nghiêm túc chống gian lận).
- Mỗi đề thi chỉ là một file **`.tbs.json`** nhẹ (15–80 KB) sinh ra từ skill **`soande-web`** rồi kéo-thả vào mục **Kho đề & Phát hành**.

## 2. Triển khai miễn phí trong 1 phút
- **Netlify Drop**: Giải nén gói `TBS_LMS_Web_Platform.zip` và kéo cả thư mục vào [app.netlify.com/drop](https://app.netlify.com/drop).
- **GitHub Pages**: Đẩy toàn bộ các tệp lên nhánh `main` của repository và bật Pages.

## 3. Tài khoản mặc định
- **Admin**: `admin` / `Tbs@gv2026`
- **Giáo viên**: `gv.hung` / `Tbs@gv2026`
- **Học sinh mẫu**: `hs.an` / `123456`, `hs.binh` / `123456`, `hs.chi` / `123456`

## 4. Kết nối Firebase (`cosodulieutbs`), Cloudinary & Google Sheets
1. Đăng nhập bằng tài khoản **Admin** -> vào **⚙️ Cài đặt hệ thống**.
2. Dán `apiKey` và `appId` của dự án Firebase `cosodulieutbs` (lấy từ Firebase Console -> Project Settings -> Web App), tick **Bật đồng bộ Firebase Firestore**, bấm **💾 Lưu & Kết nối lại**, sau đó bấm **☁️ Đẩy toàn bộ dữ liệu hiện tại lên Firebase** (1 lần đầu).
3. Link gửi điểm Google Sheets (`quan li diem`) và Cloudinary (`drbxhjhur` / preset `TAILIEUTBS`) đã được gắn sẵn.
