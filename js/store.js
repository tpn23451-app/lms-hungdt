// Tầng lưu trữ hợp nhất: Firebase Firestore (realtime) + LocalStorage (fallback) + Google Sheet Sync + Cloudinary Upload
(function () {
  const LS_KEYS = {
    cfg: "tbs_lms_cfg_v1",
    users: "tbs_lms_users_v1",
    exams: "tbs_lms_exams_v1",
    results: "tbs_lms_results_v1",
    session: "tbs_lms_session_v1"
  };

  let db = null;
  let fbReady = false;
  let unsubs = [];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function getConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEYS.cfg) || "null");
      if (saved) {
        return {
          ...clone(window.TBS_DEFAULT_CONFIG),
          ...saved,
          firebase: { ...window.TBS_DEFAULT_CONFIG.firebase, ...(saved.firebase || {}) },
          cloudinary: { ...window.TBS_DEFAULT_CONFIG.cloudinary, ...(saved.cloudinary || {}) },
          googleSheet: { ...window.TBS_DEFAULT_CONFIG.googleSheet, ...(saved.googleSheet || {}) }
        };
      }
    } catch (_) {}
    return clone(window.TBS_DEFAULT_CONFIG);
  }

  function saveConfig(cfg) {
    localStorage.setItem(LS_KEYS.cfg, JSON.stringify(cfg));
  }

  function getLocal(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }

  function setLocal(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  // Khởi tạo dữ liệu mẫu lần đầu
  async function ensureSeedData() {
    if (!localStorage.getItem(LS_KEYS.users)) {
      setLocal(LS_KEYS.users, clone(window.TBS_SEED_USERS || []));
    }
    if (!localStorage.getItem(LS_KEYS.exams)) {
      let exams = [];
      try {
        const resp = await fetch("data/demo-de01-toan12.tbs.json");
        if (resp.ok) {
          const demo = await resp.json();
          exams.push({
            id: "exam_demo_hk1_12",
            exam_code: demo.exam_code || "TBS-HK12",
            title: demo.title || "ĐỀ SỐ 1 — ÔN KIỂM TRA HỌC KÌ 1 TOÁN 12",
            title_short: demo.title_short || "Đề 01 · Ôn KT HK1 Toán 12",
            author: demo.author || "Math-IT TBS",
            grade: demo.grade || "12",
            subject: demo.subject || "Toán",
            targetClasses: "12A1, 12A2",
            mode: "practice", // "practice" | "exam"
            status: "open",   // "draft" | "open" | "closed"
            time_limit_min: 45,
            open_at: "",
            close_at: "",
            exam_cfg: {
              max_tab_switch: 3,
              shuffle_questions: true,
              shuffle_options: true,
              one_attempt: true,
              lock_copy: true,
              allow_review: true,
              teacher_pin: "Tbs@gv2026"
            },
            createdBy: "gv.hung",
            createdAt: new Date().toISOString(),
            questions: demo.questions || []
          });
        }
      } catch (_) {}
      if (!exams.length && window.TBS_EMBEDDED_DEMO_EXAM) {
        exams.push(clone(window.TBS_EMBEDDED_DEMO_EXAM));
      }
      setLocal(LS_KEYS.exams, exams);
    }
    if (!localStorage.getItem(LS_KEYS.results)) {
      setLocal(LS_KEYS.results, []);
    }
    if (!localStorage.getItem("tbs_author_migrated_v1")) {
      try {
        const cfg = getLocal(LS_KEYS.cfg, null);
        if (cfg && cfg.authorName === "Thầy Hùng TBS") {
          cfg.authorName = "Math-IT TBS";
          saveConfig(cfg);
        }
        const exList = getLocal(LS_KEYS.exams, null);
        if (Array.isArray(exList)) {
          let changed = false;
          exList.forEach(ex => {
            if (ex && ex.author === "Thầy Hùng TBS") {
              ex.author = "Math-IT TBS";
              changed = true;
            }
          });
          if (changed) setLocal(LS_KEYS.exams, exList);
        }
        localStorage.setItem("tbs_author_migrated_v1", "1");
      } catch (_) {}
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function initFirebase(onSync) {
    unsubs.forEach(fn => { try { fn(); } catch (_) {} });
    unsubs = [];
    fbReady = false;
    db = null;
    const cfg = getConfig();
    if (!cfg.firebase || !cfg.firebase.enabled || !cfg.firebase.apiKey || !cfg.firebase.projectId) {
      return { connected: false, mode: "local" };
    }
    try {
      await loadScript("https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js");
      await loadScript("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js");
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(cfg.firebase);
      }
      db = window.firebase.firestore();
      fbReady = true;

      // Đồng bộ thời gian thực 3 collection: tbs_users, tbs_exams, tbs_results
      ["users", "exams", "results"].forEach(col => {
        const unsub = db.collection("tbs_" + col).onSnapshot(snap => {
          const arr = [];
          snap.forEach(doc => arr.push({ id: doc.id, ...doc.data() }));
          if (arr.length || col === "results") {
            setLocal(LS_KEYS[col], arr);
            if (typeof onSync === "function") onSync(col, arr);
          }
        }, err => console.warn("Firestore snapshot error:", col, err));
        unsubs.push(unsub);
      });
      return { connected: true, mode: "firebase" };
    } catch (e) {
      console.warn("Firebase init failed, fallback to local:", e);
      return { connected: false, mode: "local", error: String(e) };
    }
  }

  async function upsertDoc(col, item) {
    const arr = getLocal(LS_KEYS[col], []);
    const idx = arr.findIndex(x => x.id === item.id);
    if (idx >= 0) arr[idx] = item; else arr.unshift(item);
    setLocal(LS_KEYS[col], arr);
    if (fbReady && db) {
      try { await db.collection("tbs_" + col).doc(item.id).set(item, { merge: true }); }
      catch (e) { console.warn("Firestore upsert error:", e); }
    }
    return item;
  }

  async function deleteDoc(col, id) {
    const arr = getLocal(LS_KEYS[col], []).filter(x => x.id !== id);
    setLocal(LS_KEYS[col], arr);
    if (fbReady && db) {
      try { await db.collection("tbs_" + col).doc(id).delete(); }
      catch (e) { console.warn("Firestore delete error:", e); }
    }
  }

  async function pushLocalToFirebase() {
    if (!fbReady || !db) throw new Error("Firebase chưa được kết nối.");
    for (const col of ["users", "exams", "results"]) {
      const arr = getLocal(LS_KEYS[col], []);
      for (const item of arr) {
        await db.collection("tbs_" + col).doc(item.id).set(item, { merge: true });
      }
    }
  }

  async function sendResultToGoogleSheet(payload) {
    const cfg = getConfig();
    if (!cfg.googleSheet || !cfg.googleSheet.enabled || !cfg.googleSheet.scriptUrl) return false;
    try {
      await fetch(cfg.googleSheet.scriptUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (e) {
      console.warn("Google Sheet sync error:", e);
      return false;
    }
  }

  async function uploadImageToCloudinary(file) {
    const cfg = getConfig();
    const cn = cfg.cloudinary && cfg.cloudinary.cloudName;
    const preset = cfg.cloudinary && cfg.cloudinary.uploadPreset;
    if (cn && preset && navigator.onLine) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("upload_preset", preset);
        const res = await fetch(`https://api.cloudinary.com/v1_1/${cn}/image/upload`, { method: "POST", body: fd });
        if (res.ok) {
          const data = await res.json();
          if (data.secure_url) return data.secure_url;
        }
      } catch (e) { console.warn("Cloudinary fallback to Base64:", e); }
    }
    return new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onload = () => resolve(rd.result);
      rd.onerror = reject;
      rd.readAsDataURL(file);
    });
  }

  window.TBSStore = {
    getConfig,
    saveConfig,
    ensureSeedData,
    initFirebase,
    isFirebaseReady: () => fbReady,
    getUsers: () => getLocal(LS_KEYS.users, []),
    getExams: () => getLocal(LS_KEYS.exams, []),
    getResults: () => getLocal(LS_KEYS.results, []),
    saveUser: u => upsertDoc("users", u),
    deleteUser: id => deleteDoc("users", id),
    saveExam: ex => upsertDoc("exams", ex),
    deleteExam: id => deleteDoc("exams", id),
    saveResult: r => upsertDoc("results", r),
    deleteResult: id => deleteDoc("results", id),
    getSession: () => getLocal(LS_KEYS.session, null),
    setSession: s => s ? setLocal(LS_KEYS.session, s) : localStorage.removeItem(LS_KEYS.session),
    pushLocalToFirebase,
    sendResultToGoogleSheet,
    uploadImageToCloudinary,
    exportBackupJson: () => JSON.stringify({
      exportedAt: new Date().toISOString(),
      users: getLocal(LS_KEYS.users, []),
      exams: getLocal(LS_KEYS.exams, []),
      results: getLocal(LS_KEYS.results, [])
    }, null, 2),
    importBackupJson: raw => {
      const d = JSON.parse(raw);
      if (Array.isArray(d.users)) setLocal(LS_KEYS.users, d.users);
      if (Array.isArray(d.exams)) setLocal(LS_KEYS.exams, d.exams);
      if (Array.isArray(d.results)) setLocal(LS_KEYS.results, d.results);
    }
  };
})();
