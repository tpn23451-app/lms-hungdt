// Cấu hình mặc định của Hệ thống Quản trị - Luyện tập - Thi TBS
// Giáo viên/Admin có thể chỉnh trực tiếp trong mục "⚙️ Cài đặt hệ thống" trên web.
window.TBS_DEFAULT_CONFIG = {
  schoolName: "HỆ THỐNG HỌC TẬP & THI TRỰC TUYẾN TBS",
  authorName: "Math-IT TBS",
  // Firebase (dự án cosodulieutbs) - dán apiKey & appId từ Firebase Console -> Project Settings
  firebase: {
    enabled: false,
    apiKey: "",
    authDomain: "cosodulieutbs.firebaseapp.com",
    projectId: "cosodulieutbs",
    storageBucket: "cosodulieutbs.appspot.com",
    messagingSenderId: "",
    appId: ""
  },
  // Cloudinary tải ảnh câu hỏi (không cần backend)
  cloudinary: {
    cloudName: "drbxhjhur",
    uploadPreset: "TAILIEUTBS"
  },
  // Google Sheets + Apps Script (đã gắn sẵn bảng tính quan li diem)
  googleSheet: {
    enabled: true,
    sheetId: "1EGwDa8euC_pHLMNlvqzf4XNiMLR3df0bIwphvAnVTkU",
    sheetUrl: "https://docs.google.com/spreadsheets/d/1EGwDa8euC_pHLMNlvqzf4XNiMLR3df0bIwphvAnVTkU/edit?gid=0#gid=0",
    scriptUrl: "https://script.google.com/macros/s/AKfycbybnGDzypFo7NXmh9RZvOJAdzZd5UN7_-IoZEOI_PPsC1MCSXIC15z2c6shKqUNLABgCw/exec"
  },
  defaultTeacherPin: "Tbs@gv2026"
};

window.TBS_SEED_USERS = [
  { id: "u_admin", username: "admin", password: "Tbs@gv2026", name: "Thầy Hùng TBS (Quản trị)", role: "admin", cls: "Tổ Toán", subjects: ["Toán"], active: true },
  { id: "u_gv1", username: "gv.hung", password: "Tbs@gv2026", name: "Thầy Hùng TBS", role: "teacher", cls: "12A1, 12A2", subjects: ["Toán"], active: true },
  { id: "u_hs1", username: "hs.an", password: "123456", name: "Nguyễn Văn An", role: "student", cls: "12A1", extra: "SBD 001", active: true },
  { id: "u_hs2", username: "hs.binh", password: "123456", name: "Trần Thị Bình", role: "student", cls: "12A1", extra: "SBD 002", active: true },
  { id: "u_hs3", username: "hs.chi", password: "123456", name: "Lê Minh Chi", role: "student", cls: "12A2", extra: "SBD 003", active: true }
];
