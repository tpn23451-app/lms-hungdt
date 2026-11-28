// Ứng dụng Quản trị - Biên tập - Luyện tập - Thi trực tuyến TBS
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const uid = p => p + "_" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const genCode = () => {
    const ab = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "TBS-";
    for (let i = 0; i < 4; i++) s += ab[Math.floor(Math.random() * ab.length)];
    return s;
  };

  const THEME_KEY = "tbs_color_scheme";
  const darkMql = window.matchMedia("(prefers-color-scheme: dark)");

  const state = {
    user: null,
    tab: "dashboard",
    filterExam: "",
    filterClass: "",
    searchExam: "",
    filterExamMode: "",
    searchUser: "",
    editingExamId: null
  };

  function getStoredTheme() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return v === "light" || v === "dark" ? v : null;
    } catch (_) { return null; }
  }

  function getEffectiveTheme() {
    return getStoredTheme() || (darkMql.matches ? "dark" : "light");
  }

  function applyTheme(mode) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (mode === "light" || mode === "dark") {
      try { localStorage.setItem(THEME_KEY, mode); } catch (_) {}
      if (meta) meta.content = mode;
      document.documentElement.dataset.theme = mode;
    } else {
      try { localStorage.removeItem(THEME_KEY); } catch (_) {}
      if (meta) meta.content = "light dark";
      delete document.documentElement.dataset.theme;
    }
    syncThemeButton();
    syncRunnerTheme();
  }

  function syncThemeButton() {
    const btn = $("#btn-dark");
    if (!btn) return;
    const eff = getEffectiveTheme();
    const isDark = eff === "dark";
    btn.textContent = isDark ? "☀️" : "🌙";
    btn.title = isDark ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối";
    btn.setAttribute("aria-label", btn.title);
  }

  function toggleTheme() {
    const current = getEffectiveTheme();
    const target = current === "dark" ? "light" : "dark";
    const sys = darkMql.matches ? "dark" : "light";
    applyTheme(target === sys ? null : target);
  }

  function syncRunnerTheme() {
    const fr = $("#runner-frame");
    if (!fr || !fr.contentWindow) return;
    try {
      fr.contentWindow.postMessage({ type: "TBS_THEME", dark: getEffectiveTheme() === "dark" }, "*");
    } catch (_) {}
  }

  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("on"), 3200);
  }

  function parseDt(s) {
    if (!s) return 0;
    const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!m) return 0;
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  }

  function fmtDt(s) {
    const ms = parseDt(s);
    if (!ms) return "Không giới hạn";
    const d = new Date(ms);
    const p = n => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function examWindowStatus(ex) {
    if (ex.status === "draft") return { ok: false, cls: "warn", ico: "📝", label: "Bản nháp" };
    if (ex.status === "closed") return { ok: false, cls: "bad", ico: "🔴", label: "Đã đóng" };
    const now = Date.now(), op = parseDt(ex.open_at), cl = parseDt(ex.close_at);
    if (op && now < op) return { ok: false, cls: "warn", ico: "⏳", label: "Chưa mở · " + fmtDt(ex.open_at) };
    if (cl && now >= cl) return { ok: false, cls: "bad", ico: "⛔", label: "Đã hết hạn · " + fmtDt(ex.close_at) };
    return { ok: true, cls: "ok", ico: "🟢", label: cl ? ("Đang mở · đến " + fmtDt(ex.close_at)) : "Đang mở" };
  }

  function isAdmin() { return state.user && state.user.role === "admin"; }

  function openModal(title, html) {
    const dlg = $("#modal-dlg");
    if (!dlg) return;
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = html;
    if (!dlg.open) dlg.showModal();
  }

  function closeModal() {
    const dlg = $("#modal-dlg");
    if (dlg && dlg.open) dlg.close();
  }

  function setupDialogFallback() {
    const dlg = $("#modal-dlg");
    if (!dlg || ("closedBy" in HTMLDialogElement.prototype)) return;
    const outside = e => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener("pointerdown", e => { pressedOutside = outside(e); });
    dlg.addEventListener("pointerup", e => { if (pressedOutside && outside(e)) closeModal(); });
  }

  function setDrawerOpen(open) {
    $("#sidebar").classList.toggle("open", open);
    $("#sb-backdrop").classList.toggle("open", open);
  }

  // Khởi chạy bài thi trong Engine dùng chung (runner.html)
  function launchExam(exam, asPreview) {
    const cfg = TBSStore.getConfig();
    if (!asPreview && state.user.role === "student") {
      const ws = examWindowStatus(exam);
      if (!ws.ok) { toast("⛔ " + ws.label); return; }
      if (exam.mode === "exam" && exam.exam_cfg && exam.exam_cfg.one_attempt !== false) {
        const done = TBSStore.getResults().some(r => r.examId === exam.id && r.username === state.user.username && r.mode === "exam");
        if (done) { toast("🔒 Bạn đã nộp bài cho đề thi nghiêm túc này rồi!"); return; }
      }
    }
    const pkg = {
      id: exam.id,
      exam_code: exam.exam_code,
      title: exam.title,
      title_short: exam.title_short || exam.title.slice(0, 40),
      author: exam.author || cfg.authorName,
      mode: asPreview ? "practice" : (exam.mode || "practice"),
      time_limit_min: exam.time_limit_min || 0,
      exam_cfg: exam.exam_cfg || {},
      sheet_id: cfg.googleSheet.sheetId,
      sheet_url: cfg.googleSheet.sheetUrl,
      script_url: cfg.googleSheet.enabled ? cfg.googleSheet.scriptUrl : "",
      auto_send: exam.mode === "exam",
      theme: getEffectiveTheme(),
      student: {
        name: state.user.name,
        cls: state.user.cls || "",
        username: state.user.username,
        extra: state.user.extra || state.user.username,
        role: asPreview ? "teacher" : state.user.role
      },
      questions: exam.questions || []
    };
    localStorage.setItem("tbs_lms_active_run", JSON.stringify(pkg));
    const ov = $("#runner-overlay");
    const fr = $("#runner-frame");
    if (window.TBS_INLINE_RUNNER_HTML) {
      fr.srcdoc = window.TBS_INLINE_RUNNER_HTML;
    } else {
      fr.src = `runner.html?theme=${getEffectiveTheme()}&t=${Date.now()}`;
    }
    ov.classList.add("open");
  }

  async function ingestExamPayload(p) {
    if (!p || typeof p !== "object") return;
    const uname = p.username || (state.user && state.user.username) || "";
    const exId = p.examId || "";
    const ts = p.timestamp || new Date().toLocaleString("vi-VN");
    const existing = TBSStore.getResults().find(r =>
      r.examId === exId && r.username === uname && r.timestamp === ts
    );
    const rec = {
      id: existing ? existing.id : uid("res"),
      examId: exId,
      examCode: p.examCode || "",
      examTitle: p.examTitle || "",
      mode: p.mode || "practice",
      username: uname,
      studentName: p.studentName || (state.user && state.user.name) || "",
      studentClass: p.studentClass || (state.user && state.user.cls) || "",
      duration: p.duration || "",
      scoreTotal: Number(p.scoreTotal || 0),
      scoreMax: Number(p.scoreMax || 10),
      scoreP1: Number(p.scoreP1 || 0),
      scoreP2: Number(p.scoreP2 || 0),
      scoreP3: Number(p.scoreP3 || 0),
      doneCount: p.doneCount || "",
      tabSwitches: Number(p.tabSwitches || 0),
      detail: p.detail || "",
      timestamp: ts
    };
    await TBSStore.saveResult(rec);
    try { localStorage.removeItem("tbs_lms_pending_result"); } catch (_) {}
    toast(`✅ Đã cập nhật điểm ${rec.scoreTotal}/${rec.scoreMax} của ${rec.studentName}!`);
    if (state.user) renderMain();
  }

  async function closeRunner() {
    try {
      const pend = localStorage.getItem("tbs_lms_pending_result");
      if (pend) await ingestExamPayload(JSON.parse(pend));
    } catch (_) {}
    $("#runner-overlay").classList.remove("open");
    $("#runner-frame").src = "about:blank";
    $("#runner-frame").removeAttribute("srcdoc");
    renderMain();
  }

  window.addEventListener("message", async e => {
    if (!e.data || typeof e.data !== "object") return;
    if (e.data.type === "TBS_EXAM_CLOSE") { await closeRunner(); return; }
    if (e.data.type === "TBS_EXAM_RESULT" && e.data.payload) {
      await ingestExamPayload(e.data.payload);
      return;
    }
    if (e.data.type === "TBS_AUTHOR_CHANGE" && e.data.author) {
      const ex = TBSStore.getExams().find(x => x.id === e.data.examId);
      if (ex) {
        ex.author = String(e.data.author).trim();
        await TBSStore.saveExam(ex);
        toast(`✅ Đã cập nhật tác giả đề "${ex.exam_code}" thành "${ex.author}"!`);
      }
    }
  });

  // ---------------- ĐĂNG NHẬP ----------------
  function renderLogin() {
    $("#login-screen").classList.remove("hidden");
    $("#app-shell").classList.add("hidden");
    const cfg = TBSStore.getConfig();
    $("#login-school").textContent = cfg.schoolName;
    $("#login-err").textContent = "";
  }

  function doLogin(u, p) {
    const users = TBSStore.getUsers();
    const found = users.find(x => x.username.toLowerCase() === u.trim().toLowerCase() && x.password === p);
    if (!found) { $("#login-err").textContent = "❌ Sai tên đăng nhập hoặc mật khẩu."; return; }
    if (found.active === false) { $("#login-err").textContent = "🔒 Tài khoản này đang bị khóa."; return; }
    state.user = found;
    TBSStore.setSession({ id: found.id, username: found.username });
    state.tab = found.role === "student" ? "student_exams" : "dashboard";
    $("#login-screen").classList.add("hidden");
    $("#app-shell").classList.remove("hidden");
    renderShell();
  }

  function logout() {
    state.user = null;
    state.editingExamId = null;
    TBSStore.setSession(null);
    setDrawerOpen(false);
    renderLogin();
  }

  // ---------------- KHUNG ĐIỀU HƯỚNG ----------------
  function getNavItems() {
    if (state.user.role === "student") {
      return [
        { id: "student_exams", ico: "📝", lbl: "Đề luyện tập & Thi" },
        { id: "leaderboard", ico: "🏆", lbl: "Bảng xếp hạng" },
        { id: "student_history", ico: "📊", lbl: "Lịch sử bài làm" }
      ];
    }
    const items = [
      { id: "dashboard", ico: "🏠", lbl: "Tổng quan" },
      { id: "exams", ico: "📚", lbl: "Kho đề & Phát hành" },
      { id: "students", ico: "🧑‍🎓", lbl: "Quản lý Học sinh" },
      { id: "scores", ico: "📈", lbl: "Điểm & Xếp hạng" }
    ];
    if (isAdmin()) items.push({ id: "teachers", ico: "👩‍🏫", lbl: "Phân quyền Giáo viên" });
    items.push({ id: "settings", ico: "⚙️", lbl: "Cài đặt hệ thống" });
    return items;
  }

  function renderShell() {
    const cfg = TBSStore.getConfig();
    $("#sb-school").textContent = cfg.schoolName;
    $("#u-name").textContent = state.user.name;
    $("#u-role").textContent = state.user.role === "admin" ? "Quản trị viên" : state.user.role === "teacher" ? "Giáo viên" : ("Học sinh · " + (state.user.cls || ""));
    $("#u-av").textContent = (state.user.name || "U").trim().slice(0, 1).toUpperCase();
    const syncEl = $("#sync-pill");
    syncEl.textContent = TBSStore.isFirebaseReady() ? "Firebase Realtime" : "Lưu cục bộ (Local)";
    syncEl.className = "sync-pill" + (TBSStore.isFirebaseReady() ? " fb" : "");
    syncThemeButton();

    const nav = $("#nav-list");
    nav.innerHTML = getNavItems().map(it =>
      `<button type="button" class="nav-btn ${state.tab === it.id ? "active" : ""}" data-tab="${it.id}">
        <span class="nav-ico" aria-hidden="true">${it.ico}</span>
        <span>${it.lbl}</span>
      </button>`
    ).join("");
    nav.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => {
      state.tab = b.dataset.tab;
      state.editingExamId = null;
      setDrawerOpen(false);
      renderShell();
    }));
    renderMain();
  }

  function renderMain() {
    const items = getNavItems();
    const cur = items.find(x => x.id === state.tab) || items[0];
    $("#page-title").innerHTML = `<span aria-hidden="true">${cur.ico}</span><span>${cur.lbl}</span>`;
    const el = $("#content");
    if (state.editingExamId) { renderExamEditor(el); return; }
    switch (state.tab) {
      case "dashboard": renderDashboard(el); break;
      case "exams": renderExamsManager(el); break;
      case "students": renderUsersManager(el, "student"); break;
      case "teachers": renderUsersManager(el, "teacher"); break;
      case "scores": renderScoresAndRank(el, false); break;
      case "leaderboard": renderScoresAndRank(el, true); break;
      case "student_exams": renderStudentExams(el); break;
      case "student_history": renderStudentHistory(el); break;
      case "settings": renderSettings(el); break;
    }
  }

  // ---------------- 1. TỔNG QUAN (GV/ADMIN) ----------------
  function renderDashboard(el) {
    const users = TBSStore.getUsers();
    const exams = TBSStore.getExams();
    const results = TBSStore.getResults();
    const stuCount = users.filter(u => u.role === "student").length;
    const gvCount = users.filter(u => u.role === "teacher" || u.role === "admin").length;
    const openCount = exams.filter(e => examWindowStatus(e).ok).length;
    const avg = results.length ? (results.reduce((s, r) => s + r.scoreTotal, 0) / results.length).toFixed(2) : "—";

    el.innerHTML = `
      <section class="hero-banner">
        <div>
          <h3>Xin chào, ${esc(state.user.name)} 👋</h3>
          <p>Lõi hiển thị đề thi (KaTeX offline, đồ thị động 2D, hình 3D xoay, bảng biến thiên, bảng trắng &amp; giám sát thi) được nạp duy nhất 1 lần trong <code>runner.html</code>.</p>
        </div>
        <div class="hero-actions">
          <button type="button" class="hero-btn solid" id="qa-import">📥 Nhập đề .tbs.json</button>
          <button type="button" class="hero-btn" id="qa-new">＋ Tạo đề mới</button>
          <button type="button" class="hero-btn" id="qa-stu">🧑‍🎓 Học sinh</button>
        </div>
      </section>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-ico" aria-hidden="true">📚</div>
          <div class="stat-body">
            <div class="stat-lbl">Tổng số đề thi</div>
            <div class="stat-val">${exams.length}</div>
            <div class="stat-sub">${openCount} đề đang mở</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-ico ok" aria-hidden="true">🧑‍🎓</div>
          <div class="stat-body">
            <div class="stat-lbl">Học sinh</div>
            <div class="stat-val">${stuCount}</div>
            <div class="stat-sub">Tài khoản đang hoạt động</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-ico warn" aria-hidden="true">👩‍🏫</div>
          <div class="stat-body">
            <div class="stat-lbl">Giáo viên / Quản trị</div>
            <div class="stat-val">${gvCount}</div>
            <div class="stat-sub">Nhân sự quản lý đề</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-ico bad" aria-hidden="true">📈</div>
          <div class="stat-body">
            <div class="stat-lbl">Lượt nộp bài</div>
            <div class="stat-val">${results.length}</div>
            <div class="stat-sub">Điểm TB: <b class="num">${avg}</b></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>📋 Bài nộp gần đây</h3>
            <p class="panel-sub">Cập nhật tự động khi học sinh hoàn thành bài luyện tập hoặc bài thi.</p>
          </div>
          ${results.length ? `<button type="button" class="btn sm" id="qa-scores">Xem tất cả →</button>` : ""}
        </div>
        ${results.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Bảng bài nộp gần đây"><table class="dt"><thead><tr><th>Thời gian</th><th>Học sinh</th><th>Lớp</th><th>Mã đề</th><th>Điểm</th><th>Chế độ</th></tr></thead><tbody>
          ${results.slice(0, 8).map(r => `<tr>
            <td class="num">${esc(r.timestamp)}</td>
            <td><b>${esc(r.studentName)}</b></td>
            <td>${esc(r.studentClass || "—")}</td>
            <td><span class="badge pri code">${esc(r.examCode)}</span></td>
            <td class="num"><b>${r.scoreTotal}</b><span style="color:var(--mut)">/${r.scoreMax}</span></td>
            <td>${r.mode === "exam" ? '<span class="badge bad">🔒 Thi nghiêm túc</span>' : '<span class="badge ok">📖 Luyện tập</span>'}</td>
          </tr>`).join("")}
        </tbody></table></div>` : `<p style="color:var(--mut);margin:0">Chưa có bài nộp nào. Hãy phát hành đề trong <b>Kho đề &amp; Phát hành</b> để học sinh bắt đầu làm bài.</p>`}
      </div>`;

    $("#qa-import").onclick = () => { state.tab = "exams"; renderShell(); setTimeout(() => { const inp = $("#import-json-inp"); if (inp) inp.click(); }, 50); };
    $("#qa-new").onclick = () => openExamMetaModal(null);
    $("#qa-stu").onclick = () => { state.tab = "students"; renderShell(); };
    if ($("#qa-scores")) $("#qa-scores").onclick = () => { state.tab = "scores"; renderShell(); };
  }

  // ---------------- 2. KHO ĐỀ & PHÁT HÀNH (GV/ADMIN) ----------------
  function renderExamCardsHtml(exams) {
    const q = state.searchExam.trim().toLowerCase();
    const fm = state.filterExamMode;
    const filtered = exams.filter(ex => {
      if (q && !(ex.title || "").toLowerCase().includes(q) && !(ex.exam_code || "").toLowerCase().includes(q) && !(ex.subject || "").toLowerCase().includes(q)) return false;
      if (fm === "practice" && ex.mode !== "practice") return false;
      if (fm === "exam" && ex.mode !== "exam") return false;
      if (fm === "open" && !examWindowStatus(ex).ok) return false;
      if (fm === "draft" && ex.status !== "draft") return false;
      return true;
    });
    if (!filtered.length) {
      return `<div class="panel" style="grid-column:1/-1;text-align:center;color:var(--mut)">Không tìm thấy đề thi nào phù hợp bộ lọc hiện tại.</div>`;
    }
    return filtered.map(ex => {
      const ws = examWindowStatus(ex);
      const nq = (ex.questions || []).length;
      return `<article class="exam-card ${ex.mode === "exam" ? "mode-exam" : ""}">
        <div class="exam-meta">
          <span class="badge pri code">🏷️ ${esc(ex.exam_code)}</span>
          <span class="badge ${ex.mode === "exam" ? "bad" : "ok"}">${ex.mode === "exam" ? "🔒 Thi nghiêm túc" : "📖 Luyện tập"}</span>
          <span class="badge ${ws.cls}">${ws.ico} ${ws.label}</span>
        </div>
        <div class="exam-title">${esc(ex.title)}</div>
        <div class="exam-info">
          <div class="exam-specs">
            <span>🎓 Khối ${esc(ex.grade || "12")} · ${esc(ex.subject || "Toán")}</span>
            <span class="num">📝 <b>${nq}</b> câu</span>
            <span class="num">⏱️ ${ex.time_limit_min ? ex.time_limit_min + " phút" : "Tự do"}</span>
          </div>
          <div>👥 Lớp áp dụng: <b>${esc(ex.targetClasses || "Tất cả")}</b></div>
        </div>
        <div class="exam-acts">
          <button type="button" class="btn sm pri" data-act="preview" data-id="${ex.id}">👁️ Chạy thử</button>
          <button type="button" class="btn sm" data-act="editq" data-id="${ex.id}">✏️ Soạn (${nq})</button>
          <button type="button" class="btn sm" data-act="publish" data-id="${ex.id}">⚙️ Phát hành</button>
          <button type="button" class="btn sm" data-act="export" data-id="${ex.id}">📄 Xuất</button>
          <button type="button" class="btn sm" data-act="dljson" data-id="${ex.id}" title="Tải file .tbs.json">⬇️</button>
          <button type="button" class="btn sm ghost-danger act-end" data-act="del" data-id="${ex.id}" aria-label="Xóa đề ${esc(ex.title)}">🗑️</button>
        </div>
      </article>`;
    }).join("");
  }

  function bindExamCardActions(rootEl) {
    rootEl.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", async () => {
      const ex = TBSStore.getExams().find(x => x.id === b.dataset.id);
      if (!ex) return;
      const act = b.dataset.act;
      if (act === "preview") launchExam(ex, true);
      else if (act === "editq") { state.editingExamId = ex.id; renderMain(); }
      else if (act === "publish") openExamMetaModal(ex);
      else if (act === "export") openExportModal(ex);
      else if (act === "dljson") {
        const blob = new Blob([JSON.stringify(ex, null, 2)], { type: "application/json;charset=utf-8" });
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${ex.exam_code || "de-tbs"}.tbs.json`; a.click();
      } else if (act === "del") {
        if (confirm(`Xóa đề "${ex.title}"?`)) { await TBSStore.deleteExam(ex.id); toast("Đã xóa đề."); renderMain(); }
      }
    }));
  }

  function renderExamsManager(el) {
    const exams = TBSStore.getExams();
    el.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>📥 Nhập đề từ skill <code>soande-web</code> hoặc tạo mới</h3>
            <p class="panel-sub">Giữ nguyên toàn bộ hình động 2D/3D, ảnh cắt, bảng biến thiên, gợi ý theo bậc &amp; lời giải chi tiết.</p>
          </div>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap">
            <label class="btn pri" style="cursor:pointer">📂 Chọn file .tbs.json<input id="import-json-inp" type="file" accept=".json" style="display:none"></label>
            <button type="button" class="btn" id="btn-new-exam">➕ Tạo đề trắng mới</button>
          </div>
        </div>
        <div class="dropzone" id="exam-dropzone" tabindex="0" role="button" aria-label="Kéo thả hoặc bấm để nạp file đề .tbs.json">
          <span class="dropzone-ico" aria-hidden="true">☁️</span>
          <b>Kéo thả file <code>.tbs.json</code> vào đây</b> hoặc bấm vào khung để nạp đề ngay vào hệ thống.
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-group">
          <input id="ex-search" class="search-input" type="search" placeholder="🔍 Tìm theo tên đề, mã đề hoặc môn..." value="${esc(state.searchExam)}">
          <select id="ex-mode-filter" class="filter-select" aria-label="Lọc theo chế độ hoặc trạng thái">
            <option value="" ${!state.filterExamMode ? "selected" : ""}>Tất cả đề (${exams.length})</option>
            <option value="open" ${state.filterExamMode === "open" ? "selected" : ""}>🟢 Đang mở</option>
            <option value="practice" ${state.filterExamMode === "practice" ? "selected" : ""}>📖 Luyện tập</option>
            <option value="exam" ${state.filterExamMode === "exam" ? "selected" : ""}>🔒 Thi nghiêm túc</option>
            <option value="draft" ${state.filterExamMode === "draft" ? "selected" : ""}>📝 Bản nháp</option>
          </select>
        </div>
      </div>

      <div class="exam-grid" id="exam-cards">${renderExamCardsHtml(exams)}</div>`;

    const handleFile = file => {
      if (!file) return;
      const rd = new FileReader();
      rd.onload = async () => {
        try {
          const d = JSON.parse(rd.result);
          if (!Array.isArray(d.questions)) throw new Error("Thiếu mảng 'questions' trong file JSON.");
          const ex = {
            id: uid("exam"),
            exam_code: (d.exam_code || (d.exam_cfg && d.exam_cfg.exam_code) || genCode()).toUpperCase(),
            title: d.title || file.name.replace(/\.json$/i, ""),
            title_short: d.title_short || (d.title || "").slice(0, 40),
            author: d.author || TBSStore.getConfig().authorName || "Math-IT TBS",
            grade: String(d.grade || "12"),
            subject: d.subject || "Toán",
            targetClasses: d.targetClasses || "Tất cả",
            mode: d.mode === "exam" ? "exam" : "practice",
            status: "open",
            time_limit_min: Number(d.time_limit_min || (d.exam_cfg && d.exam_cfg.time_limit_min) || 45),
            open_at: d.open_at || "",
            close_at: d.close_at || "",
            exam_cfg: {
              max_tab_switch: 3, shuffle_questions: true, shuffle_options: true,
              one_attempt: true, lock_copy: true, allow_review: true,
              teacher_pin: TBSStore.getConfig().defaultTeacherPin,
              ...(d.exam_cfg || {})
            },
            createdBy: state.user.username,
            createdAt: new Date().toISOString(),
            questions: d.questions
          };
          await TBSStore.saveExam(ex);
          toast(`✅ Đã nhập đề "${ex.title}" (${ex.questions.length} câu, mã ${ex.exam_code})!`);
          renderMain();
        } catch (err) { toast("❌ Lỗi đọc JSON: " + err.message); }
      };
      rd.readAsText(file, "utf-8");
    };

    $("#import-json-inp").onchange = e => handleFile(e.target.files[0]);
    const dz = $("#exam-dropzone");
    dz.onclick = () => $("#import-json-inp").click();
    dz.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#import-json-inp").click(); } };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add("drag"); };
    dz.ondragleave = () => dz.classList.remove("drag");
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove("drag"); handleFile(e.dataTransfer.files[0]); };
    $("#btn-new-exam").onclick = () => openExamMetaModal(null);

    const refreshCards = () => {
      const grid = $("#exam-cards");
      grid.innerHTML = renderExamCardsHtml(TBSStore.getExams());
      bindExamCardActions(grid);
    };
    $("#ex-search").oninput = e => { state.searchExam = e.target.value; refreshCards(); };
    $("#ex-mode-filter").onchange = e => { state.filterExamMode = e.target.value; refreshCards(); };
    bindExamCardActions($("#exam-cards"));
  }

  function openExamMetaModal(ex) {
    const isNew = !ex;
    const ec = (ex && ex.exam_cfg) || {};
    openModal(isNew ? "➕ Tạo đề mới" : "⚙️ Cài đặt phát hành đề", `
      <div class="form-grid">
        <div class="field"><label for="em-title">Tên đề thi</label><input id="em-title" autofocus value="${esc(ex ? ex.title : "")}" placeholder="VD: Đề kiểm tra Giữa kì 1 Toán 12"></div>
        <div class="field"><label for="em-code">Mã đề</label><input id="em-code" class="mono" value="${esc(ex ? ex.exam_code : genCode())}" style="text-transform:uppercase;font-weight:700"></div>
        <div class="field"><label for="em-grade">Khối</label><select id="em-grade">${["6","7","8","9","10","11","12"].map(g => `<option ${(ex && ex.grade == g) || (!ex && g === "12") ? "selected" : ""}>${g}</option>`).join("")}</select></div>
        <div class="field"><label for="em-subj">Môn học</label><input id="em-subj" value="${esc(ex ? ex.subject : "Toán")}"></div>
        <div class="field"><label for="em-author">Tác giả hiển thị</label><input id="em-author" value="${esc((ex && ex.author) || TBSStore.getConfig().authorName || "Math-IT TBS")}"></div>
        <div class="field"><label for="em-cls">Lớp áp dụng (phân cách dấu phẩy, hoặc "Tất cả")</label><input id="em-cls" value="${esc(ex ? ex.targetClasses : "Tất cả")}"></div>
        <div class="field"><label for="em-mode">Chế độ</label><select id="em-mode">
          <option value="practice" ${(!ex || ex.mode === "practice") ? "selected" : ""}>📖 Luyện tập (xem gợi ý, chấm từng câu)</option>
          <option value="exam" ${(ex && ex.mode === "exam") ? "selected" : ""}>🔒 Thi nghiêm túc (khóa đáp án, đếm ngược, chống rời tab)</option>
        </select></div>
        <div class="field"><label for="em-status">Trạng thái phát hành</label><select id="em-status">
          <option value="open" ${(!ex || ex.status === "open") ? "selected" : ""}>🟢 Đang mở</option>
          <option value="draft" ${(ex && ex.status === "draft") ? "selected" : ""}>📝 Bản nháp (ẩn với HS)</option>
          <option value="closed" ${(ex && ex.status === "closed") ? "selected" : ""}>🔴 Đã đóng</option>
        </select></div>
        <div class="field"><label for="em-time">Thời gian làm bài (phút, 0 = tự do)</label><input id="em-time" type="number" min="0" value="${ex ? (ex.time_limit_min || 0) : 45}"></div>
        <div class="field"><label for="em-open">Giờ mở đề</label><input id="em-open" type="datetime-local" value="${esc(ex ? ex.open_at : "")}"></div>
        <div class="field"><label for="em-close">Giờ đóng đề</label><input id="em-close" type="datetime-local" value="${esc(ex ? ex.close_at : "")}"></div>
        <div class="field"><label for="em-tab">Số lần rời tab tối đa (Thi nghiêm túc)</label><input id="em-tab" type="number" min="0" value="${ec.max_tab_switch !== undefined ? ec.max_tab_switch : 3}"></div>
        <div class="field"><label for="em-pin">Mã PIN Giáo viên</label><input id="em-pin" class="mono" value="${esc(ec.teacher_pin || TBSStore.getConfig().defaultTeacherPin)}"></div>
      </div>
      <div class="chk-row">
        <label><input id="em-shufq" type="checkbox" ${ec.shuffle_questions !== false ? "checked" : ""}> Xáo câu hỏi</label>
        <label><input id="em-shufo" type="checkbox" ${ec.shuffle_options !== false ? "checked" : ""}> Xáo phương án A/B/C/D</label>
        <label><input id="em-one" type="checkbox" ${ec.one_attempt !== false ? "checked" : ""}> Khóa 1 lần nộp</label>
        <label><input id="em-copy" type="checkbox" ${ec.lock_copy !== false ? "checked" : ""}> Khóa copy/chuột phải</label>
        <label><input id="em-rev" type="checkbox" ${ec.allow_review !== false ? "checked" : ""}> Cho xem lại đáp án sau khi nộp</label>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" id="em-cancel">Hủy</button>
        <button type="button" class="btn pri" id="em-save">💾 Lưu cài đặt</button>
      </div>`);
    $("#em-cancel").onclick = closeModal;
    $("#em-save").onclick = async () => {
      const title = $("#em-title").value.trim();
      if (!title) { toast("Vui lòng nhập tên đề thi."); return; }
      const updated = {
        ...(ex || { id: uid("exam"), questions: [], createdBy: state.user.username, createdAt: new Date().toISOString() }),
        title,
        title_short: title.slice(0, 40),
        author: $("#em-author").value.trim() || TBSStore.getConfig().authorName || "Math-IT TBS",
        exam_code: ($("#em-code").value.trim() || genCode()).toUpperCase(),
        grade: $("#em-grade").value,
        subject: $("#em-subj").value.trim() || "Toán",
        targetClasses: $("#em-cls").value.trim() || "Tất cả",
        mode: $("#em-mode").value,
        status: $("#em-status").value,
        time_limit_min: Math.max(0, parseInt($("#em-time").value, 10) || 0),
        open_at: $("#em-open").value,
        close_at: $("#em-close").value,
        exam_cfg: {
          max_tab_switch: Math.max(0, parseInt($("#em-tab").value, 10) || 0),
          shuffle_questions: $("#em-shufq").checked,
          shuffle_options: $("#em-shufo").checked,
          one_attempt: $("#em-one").checked,
          lock_copy: $("#em-copy").checked,
          allow_review: $("#em-rev").checked,
          teacher_pin: $("#em-pin").value.trim() || "Tbs@gv2026"
        }
      };
      await TBSStore.saveExam(updated);
      closeModal();
      toast("✅ Đã lưu thông tin phát hành đề!");
      if (isNew) state.editingExamId = updated.id;
      renderMain();
    };
  }

  function openExportModal(ex) {
    openModal("📄 Xuất đề ra Word / LaTeX / PDF", `
      <p style="margin-top:0;color:var(--mut)">Đề: <b>${esc(ex.title)}</b> (${(ex.questions || []).length} câu · Mã <code class="mono">${esc(ex.exam_code)}</code>)</p>
      <div class="chk-row" style="margin-bottom:1rem">
        <label><input id="exp-sol" type="checkbox" checked> Kèm đáp án &amp; lời giải chi tiết</label>
        <label><input id="exp-extest" type="checkbox"> Định dạng LaTeX <code>ex_test</code> (<code>\\begin{ex}</code>)</label>
      </div>
      <div class="form-grid">
        <button type="button" class="btn pri" id="exp-word">📝 Xuất Word (.doc)</button>
        <button type="button" class="btn ok" id="exp-tex">📐 Xuất LaTeX (.tex)</button>
        <button type="button" class="btn warn" id="exp-pdf">🖨️ Xuất PDF (In A4)</button>
      </div>`);
    const opts = () => ({ includeSol: $("#exp-sol").checked, exTest: $("#exp-extest").checked });
    $("#exp-word").onclick = () => { TBSExporter.exportWord(ex, opts()); toast("✅ Đã tải file Word (.doc)!"); };
    $("#exp-tex").onclick = () => { TBSExporter.exportLaTeX(ex, opts()); toast("✅ Đã tải file LaTeX (.tex)!"); };
    $("#exp-pdf").onclick = () => { TBSExporter.exportPDF(ex, opts()); };
  }

  // ---------------- 3. BIÊN TẬP CÂU HỎI TRỰC QUAN ----------------
  function renderExamEditor(el) {
    const ex = TBSStore.getExams().find(x => x.id === state.editingExamId);
    if (!ex) { state.editingExamId = null; renderMain(); return; }
    const qs = ex.questions || [];
    el.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap">
            <button type="button" class="btn sm" id="ed-back">← Kho đề</button>
            <strong>${esc(ex.title)}</strong>
            <span class="badge pri code">${esc(ex.exam_code)}</span>
            <span class="badge num">${qs.length} câu</span>
          </div>
          <div style="display:flex;gap:.45rem;flex-wrap:wrap">
            <button type="button" class="btn sm pri" id="ed-add">➕ Thêm câu hỏi</button>
            <button type="button" class="btn sm ok" id="ed-preview">👁️ Chạy thử đề</button>
            <button type="button" class="btn sm" id="ed-export">📄 Xuất Word/TeX/PDF</button>
          </div>
        </div>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="Danh sách câu hỏi trong đề"><table class="dt">
          <thead><tr><th>#</th><th>Phần</th><th>Nội dung tóm tắt</th><th>Đáp án</th><th>Hình / Đồ thị</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${qs.map((q, i) => `<tr>
              <td class="num"><b>${i + 1}</b></td>
              <td><span class="badge pri">Phần ${esc(q.part)}</span></td>
              <td style="max-width:460px">${esc(String(q.text || "").slice(0, 115))}${String(q.text || "").length > 115 ? "…" : ""}</td>
              <td class="mono"><b>${q.part === "II" ? (q.items || []).map(it => it.ans ? "Đ" : "S").join("") : esc(q.ans || "—")}</b></td>
              <td>${q.plot ? '<span class="badge">📈 Plot 2D</span>' : q.solid ? '<span class="badge">🧊 3D</span>' : q.img ? '<span class="badge ok">🖼️ Ảnh</span>' : q.fig ? '<span class="badge">🎨 SVG</span>' : "—"}</td>
              <td style="white-space:nowrap">
                <button type="button" class="btn sm" data-qedit="${i}">✏️ Sửa</button>
                <button type="button" class="btn sm ghost-danger" data-qdel="${i}" aria-label="Xóa câu ${i + 1}">🗑️</button>
              </td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--mut)">Chưa có câu hỏi nào. Bấm <b>➕ Thêm câu hỏi</b> để bắt đầu.</td></tr>`}
          </tbody>
        </table></div>
      </div>`;

    $("#ed-back").onclick = () => { state.editingExamId = null; renderMain(); };
    $("#ed-preview").onclick = () => launchExam(ex, true);
    $("#ed-export").onclick = () => openExportModal(ex);
    $("#ed-add").onclick = () => openQuestionModal(ex, -1);
    el.querySelectorAll("[data-qedit]").forEach(b => b.onclick = () => openQuestionModal(ex, +b.dataset.qedit));
    el.querySelectorAll("[data-qdel]").forEach(b => b.onclick = async () => {
      if (!confirm("Xóa câu hỏi này?")) return;
      ex.questions.splice(+b.dataset.qdel, 1);
      await TBSStore.saveExam(ex);
      toast("Đã xóa câu hỏi.");
      renderMain();
    });
  }

  function openQuestionModal(ex, idx) {
    const q = idx >= 0 ? JSON.parse(JSON.stringify(ex.questions[idx])) : { part: "I", text: "", opts: ["", "", "", ""], ans: "A", items: [{ t: "", ans: true }, { t: "", ans: true }, { t: "", ans: false }, { t: "", ans: false }], hints: [], sol: "" };
    openModal(idx >= 0 ? `✏️ Sửa câu #${idx + 1}` : "➕ Thêm câu hỏi mới", `
      <div class="form-grid">
        <div class="field"><label for="q-part">Loại câu hỏi</label><select id="q-part">
          <option value="I" ${q.part === "I" ? "selected" : ""}>Phần I · Trắc nghiệm 4 lựa chọn</option>
          <option value="II" ${q.part === "II" ? "selected" : ""}>Phần II · Đúng / Sai (4 ý a,b,c,d)</option>
          <option value="III" ${q.part === "III" ? "selected" : ""}>Phần III · Trả lời ngắn</option>
          <option value="IV" ${q.part === "IV" ? "selected" : ""}>Phần IV · Tự luận</option>
        </select></div>
        <div class="field"><label for="q-img-file">Ảnh minh họa (Cloudinary / Base64)</label><input id="q-img-file" type="file" accept="image/*"></div>
      </div>
      <div id="q-img-preview"></div>
      <div class="field"><label for="q-text">Đề bài (dùng <code>$...$</code> cho công thức Toán, hỗ trợ <code>\\begin{tkztab}</code> và <code>\\begin{tabular}</code>)</label>
        <textarea id="q-text" rows="3" autofocus>${esc(q.text)}</textarea>
      </div>
      <div id="q-part-box"></div>
      <div class="field"><label for="q-hints">Gợi ý theo bậc (mỗi dòng 1 gợi ý)</label>
        <textarea id="q-hints" rows="2">${esc((q.hints || []).join("\n"))}</textarea>
      </div>
      <div class="field"><label for="q-sol">Lời giải chi tiết (mỗi dòng 1 bước)</label>
        <textarea id="q-sol" rows="3">${esc(q.sol || "")}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" id="q-cancel">Hủy</button>
        <button type="button" class="btn pri" id="q-save">💾 Lưu câu hỏi</button>
      </div>`);

    let uploadedImg = q.img || "";
    const renderImgPreview = () => {
      const box = $("#q-img-preview");
      if (!uploadedImg) { box.innerHTML = ""; return; }
      box.innerHTML = `<div class="img-preview-box">
        <img src="${esc(uploadedImg)}" alt="Ảnh minh họa câu hỏi">
        <div style="flex:1;min-width:0;font-size:.82rem;color:var(--mut);word-break:break-all">${String(uploadedImg).startsWith("http") ? "☁️ Đã lưu trên Cloudinary" : "💾 Ảnh nhúng Base64"}</div>
        <button type="button" class="btn sm ghost-danger" id="q-img-rm">🗑️ Gỡ ảnh</button>
      </div>`;
      $("#q-img-rm").onclick = () => { uploadedImg = ""; $("#q-img-file").value = ""; renderImgPreview(); };
    };
    renderImgPreview();

    $("#q-img-file").onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      toast("⏳ Đang tải ảnh lên...");
      uploadedImg = await TBSStore.uploadImageToCloudinary(f);
      renderImgPreview();
      toast("✅ Đã gắn ảnh vào câu hỏi!");
    };

    const renderPartFields = () => {
      const p = $("#q-part").value;
      const box = $("#q-part-box");
      if (p === "I") {
        const opts = q.opts || ["", "", "", ""];
        box.innerHTML = `<div class="form-grid">
          ${["A","B","C","D"].map((L, i) => `<div class="field"><label for="q-opt-${i}">Phương án ${L}</label><input id="q-opt-${i}" value="${esc(opts[i] || "")}"></div>`).join("")}
        </div><div class="field"><label for="q-ans-1">Đáp án đúng</label><select id="q-ans-1">${["A","B","C","D"].map(L => `<option ${q.ans === L ? "selected" : ""}>${L}</option>`).join("")}</select></div>`;
      } else if (p === "II") {
        const items = q.items || [{ t: "", ans: true }, { t: "", ans: true }, { t: "", ans: false }, { t: "", ans: false }];
        box.innerHTML = items.map((it, i) => `<div style="display:flex;gap:.5rem;align-items:center;margin-bottom:.5rem">
          <b>${"abcd"[i]})</b>
          <input id="q-ds-t-${i}" value="${esc(it.t)}" style="flex:1;padding:.48rem .7rem;border:1.5px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink)">
          <select id="q-ds-a-${i}" style="padding:.48rem .6rem;border-radius:10px;border:1.5px solid var(--line);background:var(--card);color:var(--ink)">
            <option value="1" ${it.ans ? "selected" : ""}>Đúng</option><option value="0" ${!it.ans ? "selected" : ""}>Sai</option>
          </select>
        </div>`).join("");
      } else {
        box.innerHTML = `<div class="field"><label for="q-ans-3">Đáp số (dùng dấu phẩy cho số thập phân, VD: 3,09)</label><input id="q-ans-3" value="${esc(q.ans || "")}"></div>`;
      }
    };
    $("#q-part").onchange = renderPartFields;
    renderPartFields();
    $("#q-cancel").onclick = closeModal;
    $("#q-save").onclick = async () => {
      const p = $("#q-part").value;
      const nq = { ...q, part: p, text: $("#q-text").value.trim(), sol: $("#q-sol").value.trim() };
      const hints = $("#q-hints").value.split("\n").map(s => s.trim()).filter(Boolean);
      if (hints.length) nq.hints = hints; else delete nq.hints;
      if (uploadedImg) nq.img = uploadedImg; else delete nq.img;
      if (p === "I") {
        nq.opts = [0, 1, 2, 3].map(i => $("#q-opt-" + i).value.trim());
        nq.ans = $("#q-ans-1").value;
        delete nq.items;
      } else if (p === "II") {
        nq.items = [0, 1, 2, 3].map(i => ({ t: $("#q-ds-t-" + i).value.trim(), ans: $("#q-ds-a-" + i).value === "1" }));
        delete nq.opts; delete nq.ans;
      } else {
        nq.ans = $("#q-ans-3").value.trim();
        delete nq.opts; delete nq.items;
      }
      if (idx >= 0) ex.questions[idx] = nq; else ex.questions.push(nq);
      await TBSStore.saveExam(ex);
      closeModal();
      toast("✅ Đã lưu câu hỏi!");
      renderMain();
    };
  }

  // ---------------- 4. QUẢN LÝ HỌC SINH & PHÂN QUYỀN GIÁO VIÊN ----------------
  function renderUsersRows(list, isStu) {
    const q = state.searchUser.trim().toLowerCase();
    const filtered = q
      ? list.filter(u => (u.name || "").toLowerCase().includes(q) || (u.username || "").toLowerCase().includes(q) || (u.cls || "").toLowerCase().includes(q))
      : list;
    return filtered.map(u => `<tr>
      <td><b>${esc(u.name)}</b></td>
      <td><code>${esc(u.username)}</code></td>
      <td><code>${esc(u.password)}</code></td>
      <td>${isStu ? `${esc(u.cls || "—")} ${u.extra ? "· " + esc(u.extra) : ""}` : `<span class="badge ${u.role === "admin" ? "bad" : "pri"}">${u.role === "admin" ? "👑 Admin" : "👩‍🏫 Giáo viên"}</span> ${esc(u.cls || "")}`}</td>
      <td>${u.active === false ? '<span class="badge bad">🔒 Đã khóa</span>' : '<span class="badge ok">● Hoạt động</span>'}</td>
      <td style="white-space:nowrap">
        <button type="button" class="btn sm" data-uedit="${u.id}">✏️ Sửa</button>
        <button type="button" class="btn sm ghost-danger" data-udel="${u.id}" ${u.id === state.user.id ? "disabled" : ""} aria-label="Xóa tài khoản ${esc(u.username)}">🗑️</button>
      </td>
    </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--mut)">Không có tài khoản nào khớp tìm kiếm.</td></tr>`;
  }

  function bindUserTableActions(el, roleType) {
    el.querySelectorAll("[data-uedit]").forEach(b => b.onclick = () => {
      const u = TBSStore.getUsers().find(x => x.id === b.dataset.uedit);
      if (u) openUserModal(u, roleType);
    });
    el.querySelectorAll("[data-udel]").forEach(b => b.onclick = async () => {
      if (!confirm("Xóa tài khoản này?")) return;
      await TBSStore.deleteUser(b.dataset.udel);
      toast("Đã xóa tài khoản.");
      renderMain();
    });
  }

  function renderUsersManager(el, roleType) {
    const isStu = roleType === "student";
    const list = TBSStore.getUsers().filter(u => isStu ? u.role === "student" : (u.role === "teacher" || u.role === "admin"));
    el.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>${isStu ? "🧑‍🎓 Danh sách tài khoản Học sinh" : "👩‍🏫 Danh sách Giáo viên & Phân quyền"} (${list.length})</h3>
            ${isStu ? `<p class="panel-sub">Định dạng nhập CSV: <code>Họ và tên,Lớp,Tên đăng nhập,Mật khẩu,SBD</code> (VD: <code>Phạm Gia Huy,12A1,hs.huy,123456,SBD 004</code>).</p>` : ""}
          </div>
          <div style="display:flex;gap:.45rem;flex-wrap:wrap">
            <button type="button" class="btn pri sm" id="u-add">➕ Thêm ${isStu ? "học sinh" : "giáo viên"}</button>
            ${isStu ? `<label class="btn sm" style="cursor:pointer">📥 Nhập CSV hàng loạt<input id="u-csv-in" type="file" accept=".csv,.txt" style="display:none"></label>` : ""}
            <button type="button" class="btn sm" id="u-csv-out">⬇️ Xuất CSV</button>
          </div>
        </div>
        <div class="toolbar">
          <div class="toolbar-group">
            <input id="u-search" class="search-input" type="search" placeholder="🔍 Tìm theo họ tên, tài khoản hoặc lớp..." value="${esc(state.searchUser)}">
          </div>
        </div>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="${isStu ? "Danh sách học sinh" : "Danh sách giáo viên"}"><table class="dt">
          <thead><tr><th>Họ và tên</th><th>Tài khoản</th><th>Mật khẩu</th><th>${isStu ? "Lớp / SBD" : "Quyền / Phụ trách"}</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody id="u-tbody">${renderUsersRows(list, isStu)}</tbody>
        </table></div>
      </div>`;

    $("#u-add").onclick = () => openUserModal(null, roleType);
    $("#u-search").oninput = e => {
      state.searchUser = e.target.value;
      const tb = $("#u-tbody");
      tb.innerHTML = renderUsersRows(list, isStu);
      bindUserTableActions(tb, roleType);
    };
    if ($("#u-csv-in")) {
      $("#u-csv-in").onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = async () => {
          const rows = rd.result.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
          let added = 0;
          for (const row of rows) {
            const cols = row.split(/[,;]/).map(s => s.trim());
            if (cols.length < 3 || cols[0].toLowerCase().includes("họ")) continue;
            await TBSStore.saveUser({
              id: uid("u_hs"), name: cols[0], cls: cols[1] || "", username: cols[2],
              password: cols[3] || "123456", extra: cols[4] || "", role: "student", active: true
            });
            added++;
          }
          toast(`✅ Đã nhập ${added} tài khoản học sinh!`);
          renderMain();
        };
        rd.readAsText(f, "utf-8");
      };
    }
    $("#u-csv-out").onclick = () => {
      const csv = "\ufeffHoTen,Lop,Username,Password,VaiTro\n" + list.map(u => `"${u.name}","${u.cls || ""}","${u.username}","${u.password}","${u.role}"`).join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = isStu ? "danh_sach_hoc_sinh.csv" : "danh_sach_giao_vien.csv"; a.click();
    };
    bindUserTableActions(el, roleType);
  }

  function openUserModal(u, roleType) {
    const isStu = roleType === "student";
    openModal(u ? "✏️ Cập nhật tài khoản" : (isStu ? "➕ Thêm Học sinh" : "➕ Thêm Giáo viên"), `
      <div class="form-grid">
        <div class="field"><label for="um-name">Họ và tên</label><input id="um-name" autofocus value="${esc(u ? u.name : "")}"></div>
        <div class="field"><label for="um-user">Tên đăng nhập</label><input id="um-user" class="mono" value="${esc(u ? u.username : "")}"></div>
        <div class="field"><label for="um-pass">Mật khẩu</label><input id="um-pass" class="mono" value="${esc(u ? u.password : (isStu ? "123456" : "Tbs@gv2026"))}"></div>
        <div class="field"><label for="um-cls">${isStu ? "Lớp" : "Lớp / Tổ phụ trách"}</label><input id="um-cls" value="${esc(u ? u.cls : "")}" placeholder="${isStu ? "VD: 12A1" : "VD: 12A1, 12A2"}"></div>
        ${isStu ? `<div class="field"><label for="um-extra">SBD / Ghi chú</label><input id="um-extra" value="${esc(u ? u.extra : "")}"></div>`
          : `<div class="field"><label for="um-role">Phân quyền</label><select id="um-role"><option value="teacher" ${(!u || u.role === "teacher") ? "selected" : ""}>Giáo viên (soạn đề, quản lý HS &amp; điểm)</option><option value="admin" ${(u && u.role === "admin") ? "selected" : ""}>Quản trị viên (toàn quyền)</option></select></div>`}
        <div class="field"><label for="um-act">Trạng thái</label><select id="um-act"><option value="1" ${(!u || u.active !== false) ? "selected" : ""}>Hoạt động</option><option value="0" ${(u && u.active === false) ? "selected" : ""}>Khóa tài khoản</option></select></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" id="um-cancel">Hủy</button>
        <button type="button" class="btn pri" id="um-save">💾 Lưu tài khoản</button>
      </div>`);
    $("#um-cancel").onclick = closeModal;
    $("#um-save").onclick = async () => {
      const name = $("#um-name").value.trim(), username = $("#um-user").value.trim(), password = $("#um-pass").value.trim();
      if (!name || !username || !password) { toast("Vui lòng điền đủ Họ tên, Tài khoản và Mật khẩu."); return; }
      const item = {
        ...(u || { id: uid(isStu ? "u_hs" : "u_gv") }),
        name, username, password,
        cls: $("#um-cls").value.trim(),
        extra: isStu ? $("#um-extra").value.trim() : "",
        role: isStu ? "student" : $("#um-role").value,
        active: $("#um-act").value === "1"
      };
      await TBSStore.saveUser(item);
      closeModal();
      toast("✅ Đã lưu tài khoản!");
      renderMain();
    };
  }

  // ---------------- 5. QUẢN LÝ ĐIỂM & BẢNG XẾP HẠNG ----------------
  function computeFilteredScores() {
    const allRes = TBSStore.getResults();
    const filtered = allRes.filter(r =>
      (!state.filterExam || r.examCode === state.filterExam || r.examId === state.filterExam) &&
      (!state.filterClass || (r.studentClass || "").toLowerCase().includes(state.filterClass.toLowerCase()))
    );
    const bestMap = new Map();
    filtered.forEach(r => {
      const key = (r.username || r.studentName) + "|" + r.examCode;
      const prev = bestMap.get(key);
      if (!prev || r.scoreTotal > prev.scoreTotal) bestMap.set(key, r);
    });
    const ranked = Array.from(bestMap.values()).sort((a, b) => b.scoreTotal - a.scoreTotal);
    return { filtered, ranked };
  }

  function renderScoresAndRank(el, rankOnly) {
    const exams = TBSStore.getExams();
    const cfg = TBSStore.getConfig();
    const { filtered, ranked } = computeFilteredScores();

    const rankRows = list => list.slice(0, 30).map((r, i) => `<tr>
      <td><span class="rank-pill ${i === 0 ? "rank-1" : i === 1 ? "rank-2" : i === 2 ? "rank-3" : ""}">${i === 0 ? "🥇 1" : i === 1 ? "🥈 2" : i === 2 ? "🥉 3" : (i + 1)}</span></td>
      <td><b>${esc(r.studentName)}</b></td>
      <td>${esc(r.studentClass || "—")}</td>
      <td><span class="badge pri code">${esc(r.examCode)}</span></td>
      <td class="num"><b>${r.scoreTotal}</b><span style="color:var(--mut)"> / ${r.scoreMax}</span></td>
      <td class="num">${esc(r.duration)}</td>
    </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--mut)">Chưa có dữ liệu xếp hạng.</td></tr>`;

    const detailRows = list => list.map(r => `<tr>
      <td class="num">${esc(r.timestamp)}</td>
      <td><b>${esc(r.studentName)}</b></td>
      <td>${esc(r.studentClass || "—")}</td>
      <td><span class="badge pri code">${esc(r.examCode)}</span></td>
      <td class="num"><b>${r.scoreTotal}</b> <span style="color:var(--mut);font-size:.8rem">(${r.scoreP1} / ${r.scoreP2} / ${r.scoreP3})</span></td>
      <td class="num">${r.tabSwitches || 0}</td>
      <td><button type="button" class="btn sm ghost-danger" data-rdel="${r.id}" aria-label="Xóa bản ghi điểm">🗑️</button></td>
    </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--mut)">Chưa có lượt nộp nào.</td></tr>`;

    el.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h3>🏆 Bảng xếp hạng (<span id="rank-cnt" class="num">${ranked.length}</span> học sinh)</h3>
          <div style="display:flex;gap:.45rem;flex-wrap:wrap;align-items:center">
            <select id="f-exam" class="filter-select" aria-label="Lọc theo đề thi">
              <option value="">Tất cả các đề</option>
              ${exams.map(ex => `<option value="${esc(ex.exam_code)}" ${state.filterExam === ex.exam_code ? "selected" : ""}>[${esc(ex.exam_code)}] ${esc(ex.title_short || ex.title)}</option>`).join("")}
            </select>
            <input id="f-cls" class="search-input" style="max-inline-size:170px" placeholder="Lọc lớp (VD: 12A1)" value="${esc(state.filterClass)}">
            ${!rankOnly ? `<button type="button" class="btn sm ok" id="btn-exp-csv">⬇️ Xuất CSV</button>
            <a class="btn sm pri" href="${esc(cfg.googleSheet.sheetUrl)}" target="_blank" rel="noopener" style="text-decoration:none">📊 Mở Google Sheet</a>` : ""}
          </div>
        </div>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="Bảng xếp hạng học sinh"><table class="dt">
          <thead><tr><th>Hạng</th><th>Học sinh</th><th>Lớp</th><th>Mã đề</th><th>Điểm cao nhất</th><th>Thời gian</th></tr></thead>
          <tbody id="rank-tbody">${rankRows(ranked)}</tbody>
        </table></div>
      </div>
      ${!rankOnly ? `<div class="panel">
        <div class="panel-head"><h3>📋 Chi tiết toàn bộ lượt nộp (<span id="res-cnt" class="num">${filtered.length}</span>)</h3></div>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="Bảng chi tiết lượt nộp"><table class="dt">
          <thead><tr><th>Thời gian</th><th>Học sinh</th><th>Lớp</th><th>Mã đề</th><th>Điểm (I / II / III)</th><th>Rời tab</th><th>Thao tác</th></tr></thead>
          <tbody id="res-tbody">${detailRows(filtered)}</tbody>
        </table></div>
      </div>` : ""}`;

    const bindDel = () => {
      el.querySelectorAll("[data-rdel]").forEach(b => b.onclick = async () => {
        if (!confirm("Xóa bản ghi điểm này?")) return;
        await TBSStore.deleteResult(b.dataset.rdel);
        updateTables();
      });
    };
    const updateTables = () => {
      const next = computeFilteredScores();
      $("#rank-cnt").textContent = next.ranked.length;
      $("#rank-tbody").innerHTML = rankRows(next.ranked);
      if ($("#res-cnt")) {
        $("#res-cnt").textContent = next.filtered.length;
        $("#res-tbody").innerHTML = detailRows(next.filtered);
        bindDel();
      }
    };

    $("#f-exam").onchange = e => { state.filterExam = e.target.value; updateTables(); };
    $("#f-cls").oninput = e => { state.filterClass = e.target.value; updateTables(); };
    if ($("#btn-exp-csv")) {
      $("#btn-exp-csv").onclick = () => {
        const cur = computeFilteredScores().filtered;
        const csv = "\ufeffThoiGian,MaDe,TenDe,HoTen,Lop,ThoiGianLam,TongDiem,P1,P2,P3,RoiTab,ChiTiet\n" +
          cur.map(r => `"${r.timestamp}","${r.examCode}","${r.examTitle}","${r.studentName}","${r.studentClass}","${r.duration}",${r.scoreTotal},${r.scoreP1},${r.scoreP2},${r.scoreP3},${r.tabSwitches || 0},"${String(r.detail || "").replace(/"/g, '""')}"`).join("\n");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "bang_diem_tbs.csv"; a.click();
      };
    }
    bindDel();
  }

  // ---------------- 6. GIAO DIỆN HỌC SINH ----------------
  function renderStudentExams(el) {
    const stuCls = (state.user.cls || "").toLowerCase();
    const exams = TBSStore.getExams().filter(ex => {
      if (ex.status === "draft") return false;
      const tc = (ex.targetClasses || "Tất cả").toLowerCase();
      return tc.includes("tất cả") || !stuCls || tc.includes(stuCls);
    });
    el.innerHTML = `<div class="exam-grid">
      ${exams.map(ex => {
        const ws = examWindowStatus(ex);
        const myRes = TBSStore.getResults().filter(r => (r.examId === ex.id || r.examCode === ex.exam_code) && r.username === state.user.username);
        const bestBadge = myRes.length
          ? `<div style="margin-top:.35rem"><span class="badge ok num">✅ Điểm cao nhất: ${Math.max(...myRes.map(r => r.scoreTotal))}/${myRes[0].scoreMax || 10} (${myRes.length} lượt)</span></div>`
          : "";
        return `<article class="exam-card ${ex.mode === "exam" ? "mode-exam" : ""}">
          <div class="exam-meta">
            <span class="badge pri code">🏷️ ${esc(ex.exam_code)}</span>
            <span class="badge ${ex.mode === "exam" ? "bad" : "ok"}">${ex.mode === "exam" ? "🔒 Thi nghiêm túc" : "📖 Luyện tập"}</span>
            <span class="badge ${ws.cls}">${ws.ico} ${ws.label}</span>
          </div>
          <div class="exam-title">${esc(ex.title)}</div>
          <div class="exam-info">
            <div class="exam-specs">
              <span>📘 Môn ${esc(ex.subject || "Toán")}</span>
              <span class="num">📝 ${(ex.questions || []).length} câu</span>
              <span class="num">⏱️ ${ex.time_limit_min ? ex.time_limit_min + " phút" : "Không giới hạn"}</span>
            </div>
            ${bestBadge}
          </div>
          <div class="exam-acts">
            <button type="button" class="btn full ${ex.mode === "exam" ? "bad" : "pri"}" data-go="${ex.id}" ${ws.ok ? "" : "disabled"}>
              ${ws.ok ? (ex.mode === "exam" ? "🔒 Bắt đầu thi nghiêm túc" : "🚀 Vào luyện tập ngay") : "⏳ " + ws.label}
            </button>
          </div>
        </article>`;
      }).join("") || `<div class="panel">Hiện chưa có đề nào được giao cho lớp ${esc(state.user.cls)}.</div>`}
    </div>`;
    el.querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
      const ex = TBSStore.getExams().find(x => x.id === b.dataset.go);
      if (ex) launchExam(ex, false);
    });
  }

  function renderStudentHistory(el) {
    const mine = TBSStore.getResults().filter(r => r.username === state.user.username || r.studentName === state.user.name);
    el.innerHTML = `<div class="panel">
      <div class="panel-head"><h3>📊 Lịch sử làm bài của ${esc(state.user.name)} (<span class="num">${mine.length}</span> lượt)</h3></div>
      <div class="tbl-wrap" tabindex="0" role="region" aria-label="Lịch sử làm bài"><table class="dt">
        <thead><tr><th>Thời gian</th><th>Mã đề</th><th>Tên đề</th><th>Điểm</th><th>Thời gian làm</th><th>Chế độ</th></tr></thead>
        <tbody>
          ${mine.map(r => `<tr>
            <td class="num">${esc(r.timestamp)}</td>
            <td><span class="badge pri code">${esc(r.examCode)}</span></td>
            <td>${esc(r.examTitle)}</td>
            <td class="num"><b>${r.scoreTotal}/${r.scoreMax}</b></td>
            <td class="num">${esc(r.duration)}</td>
            <td>${r.mode === "exam" ? '<span class="badge bad">🔒 Thi nghiêm túc</span>' : '<span class="badge ok">📖 Luyện tập</span>'}</td>
          </tr>`).join("")
            || `<tr><td colspan="6" style="text-align:center;color:var(--mut)">Em chưa nộp bài nào.</td></tr>`}
        </tbody>
      </table></div>
    </div>`;
  }

  // ---------------- 7. CÀI ĐẶT HỆ THỐNG (FIREBASE + CLOUDINARY + GOOGLE SHEET + THEME) ----------------
  function renderSettings(el) {
    const cfg = TBSStore.getConfig();
    const curTheme = getStoredTheme() || "system";
    const sysLabel = darkMql.matches ? "đang Tối" : "đang Sáng";
    el.innerHTML = `
      <div class="settings-grid">
        <div class="panel">
          <div class="panel-head">
            <h3>🔥 Kết nối Firebase (<code>${esc(cfg.firebase.projectId || "cosodulieutbs")}</code>)</h3>
            <span class="badge ${TBSStore.isFirebaseReady() ? "ok" : ""}">${TBSStore.isFirebaseReady() ? "🟢 Đã kết nối" : "💾 Cục bộ"}</span>
          </div>
          <div class="chk-row"><label><input id="st-fb-on" type="checkbox" ${cfg.firebase.enabled ? "checked" : ""}> Bật đồng bộ Firebase Firestore thời gian thực</label></div>
          <div class="form-grid">
            <div class="field"><label for="st-fb-key">API Key</label><input id="st-fb-key" class="mono" value="${esc(cfg.firebase.apiKey)}" placeholder="AIzaSy..."></div>
            <div class="field"><label for="st-fb-pid">Project ID</label><input id="st-fb-pid" class="mono" value="${esc(cfg.firebase.projectId)}"></div>
            <div class="field"><label for="st-fb-auth">Auth Domain</label><input id="st-fb-auth" class="mono" value="${esc(cfg.firebase.authDomain)}"></div>
            <div class="field"><label for="st-fb-app">App ID</label><input id="st-fb-app" class="mono" value="${esc(cfg.firebase.appId)}" placeholder="1:...:web:..."></div>
          </div>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap">
            <button type="button" class="btn pri" id="st-save">💾 Lưu &amp; Kết nối lại</button>
            <button type="button" class="btn ok" id="st-push-fb">☁️ Đẩy toàn bộ dữ liệu lên Firebase</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>📊 Google Sheets, Cloudinary &amp; Giao diện</h3></div>
          <div class="form-grid">
            <div class="field"><label for="st-school">Tên hệ thống / Trường</label><input id="st-school" value="${esc(cfg.schoolName)}"></div>
            <div class="field"><label for="st-author">Tên tác giả mặc định</label><input id="st-author" value="${esc(cfg.authorName || "Math-IT TBS")}"></div>
            <div class="field"><label for="st-pin">Mã PIN Giáo viên mặc định</label><input id="st-pin" class="mono" value="${esc(cfg.defaultTeacherPin)}"></div>
            <div class="field"><label for="st-cl-name">Cloudinary Cloud Name</label><input id="st-cl-name" class="mono" value="${esc(cfg.cloudinary.cloudName)}"></div>
            <div class="field"><label for="st-cl-pre">Cloudinary Unsigned Preset</label><input id="st-cl-pre" class="mono" value="${esc(cfg.cloudinary.uploadPreset)}"></div>
          </div>
          <div class="chk-row"><label><input id="st-gs-on" type="checkbox" ${cfg.googleSheet.enabled ? "checked" : ""}> Tự động gửi bản sao điểm về Google Sheet (<code>quan li diem</code>)</label></div>
          <div class="field"><label for="st-gs-url">Google Apps Script Web App URL</label><input id="st-gs-url" class="mono" value="${esc(cfg.googleSheet.scriptUrl)}"></div>
          <div class="field">
            <label for="st-theme">Chế độ giao diện (Sáng / Tối)</label>
            <select id="st-theme">
              <option value="system" ${curTheme === "system" ? "selected" : ""}>🖥️ Theo hệ thống (${sysLabel})</option>
              <option value="light" ${curTheme === "light" ? "selected" : ""}>☀️ Luôn Sáng</option>
              <option value="dark" ${curTheme === "dark" ? "selected" : ""}>🌙 Luôn Tối</option>
            </select>
          </div>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap">
            <button type="button" class="btn pri" id="st-save-2">💾 Lưu cài đặt chung</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>💾 Sao lưu &amp; Khôi phục dữ liệu</h3>
            <p class="panel-sub">Xuất toàn bộ tài khoản, đề thi và điểm ra tệp JSON dự phòng hoặc khôi phục lại trên máy khác.</p>
          </div>
        </div>
        <div style="display:flex;gap:.55rem;flex-wrap:wrap">
          <button type="button" class="btn" id="st-bk-out">⬇️ Tải file sao lưu (.json)</button>
          <label class="btn" style="cursor:pointer">⬆️ Khôi phục từ file sao lưu<input id="st-bk-in" type="file" accept=".json" style="display:none"></label>
        </div>
      </div>`;

    $("#st-theme").onchange = e => {
      const v = e.target.value;
      applyTheme(v === "system" ? null : v);
      toast("✅ Đã cập nhật chế độ giao diện!");
    };
    const saveAllSettings = async () => {
      cfg.schoolName = $("#st-school").value.trim() || cfg.schoolName;
      cfg.authorName = $("#st-author").value.trim() || "Math-IT TBS";
      cfg.defaultTeacherPin = $("#st-pin").value.trim() || "Tbs@gv2026";
      cfg.firebase.enabled = $("#st-fb-on").checked;
      cfg.firebase.apiKey = $("#st-fb-key").value.trim();
      cfg.firebase.projectId = $("#st-fb-pid").value.trim();
      cfg.firebase.authDomain = $("#st-fb-auth").value.trim();
      cfg.firebase.appId = $("#st-fb-app").value.trim();
      cfg.cloudinary.cloudName = $("#st-cl-name").value.trim();
      cfg.cloudinary.uploadPreset = $("#st-cl-pre").value.trim();
      cfg.googleSheet.enabled = $("#st-gs-on").checked;
      cfg.googleSheet.scriptUrl = $("#st-gs-url").value.trim();
      TBSStore.saveConfig(cfg);
      const res = await TBSStore.initFirebase(() => renderMain());
      toast(res.connected ? "✅ Đã kết nối Firebase Firestore realtime!" : "✅ Đã lưu cấu hình (đang dùng chế độ Local).");
      renderShell();
    };
    $("#st-save").onclick = saveAllSettings;
    $("#st-save-2").onclick = saveAllSettings;
    $("#st-push-fb").onclick = async () => {
      try { await TBSStore.pushLocalToFirebase(); toast("✅ Đã đồng bộ toàn bộ tài khoản, đề thi & điểm lên Firebase!"); }
      catch (e) { toast("❌ " + e.message); }
    };
    $("#st-bk-out").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([TBSStore.exportBackupJson()], { type: "application/json" }));
      a.download = "tbs_lms_backup.json"; a.click();
    };
    $("#st-bk-in").onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { try { TBSStore.importBackupJson(rd.result); toast("✅ Đã khôi phục dữ liệu!"); renderShell(); } catch (err) { toast("❌ File không hợp lệ."); } };
      rd.readAsText(f, "utf-8");
    };
  }

  // ---------------- KHỞI ĐỘNG ỨNG DỤNG ----------------
  async function boot() {
    setupDialogFallback();
    syncThemeButton();

    darkMql.addEventListener("change", () => {
      syncThemeButton();
      syncRunnerTheme();
    });
    window.addEventListener("storage", e => {
      if (e.key === THEME_KEY) applyTheme(getStoredTheme());
    });

    await TBSStore.ensureSeedData();
    await TBSStore.initFirebase(() => { if (state.user) renderMain(); });

    $("#login-form").onsubmit = e => { e.preventDefault(); doLogin($("#l-user").value, $("#l-pass").value); };
    const passToggle = $("#l-pass-toggle");
    if (passToggle) {
      passToggle.onclick = () => {
        const inp = $("#l-pass");
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        passToggle.textContent = show ? "🙈" : "👁️";
      };
    }
    document.querySelectorAll("[data-demo]").forEach(b => b.onclick = () => {
      const [u, p] = b.dataset.demo.split("|");
      $("#l-user").value = u; $("#l-pass").value = p;
      doLogin(u, p);
    });
    $("#btn-logout").onclick = logout;
    $("#btn-dark").onclick = toggleTheme;
    $("#btn-mob-menu").onclick = () => setDrawerOpen(!$("#sidebar").classList.contains("open"));
    $("#sb-backdrop").onclick = () => setDrawerOpen(false);
    $("#modal-close").onclick = closeModal;

    const sess = TBSStore.getSession();
    if (sess) {
      const u = TBSStore.getUsers().find(x => x.id === sess.id || x.username === sess.username);
      if (u && u.active !== false) {
        state.user = u;
        state.tab = u.role === "student" ? "student_exams" : "dashboard";
        $("#login-screen").classList.add("hidden");
        $("#app-shell").classList.remove("hidden");
        renderShell();
        return;
      }
    }
    renderLogin();
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
