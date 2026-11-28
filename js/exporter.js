// Bộ xuất đề thi từ gói JSON sang Word (.doc tương thích Word/MathType), LaTeX (.tex) và PDF (chế độ in chuẩn A4)
(function () {
  const PART_TITLES = {
    I: "PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn",
    II: "PHẦN II. Câu trắc nghiệm đúng sai",
    III: "PHẦN III. Câu trắc nghiệm trả lời ngắn",
    IV: "PHẦN IV. Tự luận"
  };

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br>");
  }

  function safeFile(name) {
    return String(name || "de-thi-tbs").replace(/[^\w\u00C0-\u1EF9-]+/g, "_").slice(0, 60);
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // 1. XUẤT LATEX (.tex) — hỗ trợ dạng đề chuẩn article hoặc gói ex_test
  function exportLaTeX(exam, opts = {}) {
    const includeSol = opts.includeSol !== false;
    const useExTest = !!opts.exTest;
    const qs = exam.questions || [];
    const lines = [];
    lines.push("% Xuất từ Hệ thống Học tập & Thi trực tuyến TBS");
    lines.push("\\documentclass[12pt,a4paper]{article}");
    lines.push("\\usepackage[utf8]{inputenc}");
    lines.push("\\usepackage[vietnamese]{babel}");
    lines.push("\\usepackage{amsmath,amssymb,tkz-tab,graphicx}");
    lines.push("\\usepackage[top=2cm,bottom=2cm,left=2cm,right=2cm]{geometry}");
    if (useExTest) lines.push("% Lưu ý: biên dịch bằng gói ex_test nếu dùng môi trường \\begin{ex}");
    lines.push("\\begin{document}");
    lines.push(`\\begin{center}\\textbf{\\Large ${exam.title || "ĐỀ KIỂM TRA"}}\\\\[4pt]`);
    lines.push(`\\textit{Mã đề: ${exam.exam_code || "TBS"} --- Tác giả: ${exam.author || "Math-IT TBS"} --- Thời gian: ${exam.time_limit_min || 45} phút}\\end{center}\\vspace{6pt}`);

    let curPart = null;
    const cnt = { I: 0, II: 0, III: 0, IV: 0 };
    const ansSummary = { I: [], II: [], III: [] };

    qs.forEach(q => {
      if (q.part !== curPart) {
        curPart = q.part;
        lines.push(`\n\\section*{${PART_TITLES[curPart] || ("PHẦN " + curPart)}}`);
      }
      cnt[q.part] = (cnt[q.part] || 0) + 1;
      const n = cnt[q.part];
      if (useExTest) {
        lines.push(`\\begin{ex} % Câu ${q.part}.${n}`);
        lines.push(q.text || "");
        if (q.part === "I" && Array.isArray(q.opts)) {
          const letters = ["A", "B", "C", "D"];
          lines.push("\\choice");
          q.opts.forEach((o, i) => {
            const mark = letters[i] === q.ans ? "\\True " : "";
            lines.push(`{${mark}${o}}`);
          });
          ansSummary.I.push(`${n}.${q.ans}`);
        } else if (q.part === "II" && Array.isArray(q.items)) {
          lines.push("\\choiceTF");
          q.items.forEach(it => lines.push(`{${it.ans ? "\\True " : ""}${it.t}}`));
          ansSummary.II.push(`${n}: ` + q.items.map((it, idx) => `${"abcd"[idx]}-${it.ans ? "Đ" : "S"}`).join(" "));
        } else if (q.part === "III") {
          lines.push(`\\shortans{${q.ans || ""}}`);
          ansSummary.III.push(`${n}: ${q.ans || ""}`);
        }
        if (includeSol && q.sol) lines.push(`\\loigiai{\n${q.sol}\n}`);
        lines.push("\\end{ex}\n");
      } else {
        lines.push(`\\noindent\\textbf{Câu ${n}.} ${q.text || ""}`);
        if (q.part === "I" && Array.isArray(q.opts)) {
          lines.push("\\begin{itemize}");
          q.opts.forEach((o, i) => lines.push(`  \\item[\\textbf{${"ABCD"[i]}.}] ${o}`));
          lines.push("\\end{itemize}");
          ansSummary.I.push(`${n}.${q.ans}`);
        } else if (q.part === "II" && Array.isArray(q.items)) {
          lines.push("\\begin{enumerate}");
          q.items.forEach((it, i) => lines.push(`  \\item[\\textbf{${"abcd"[i]})}] ${it.t}`));
          lines.push("\\end{enumerate}");
          ansSummary.II.push(`${n}: ` + q.items.map((it, idx) => `${"abcd"[idx]}-${it.ans ? "Đ" : "S"}`).join(" "));
        } else if (q.part === "III") {
          lines.push("\\par\\noindent\\textit{Đáp số:} \\underline{\\hspace{3cm}}\\par");
          ansSummary.III.push(`${n}: ${q.ans || ""}`);
        }
        if (includeSol && q.sol) {
          lines.push(`\\par\\noindent\\textit{Lời giải:} ${String(q.sol).replace(/\n/g, " \\\\ ")}\\par\\vspace{4pt}`);
        }
        lines.push("");
      }
    });

    lines.push("\\section*{BẢNG ĐÁP ÁN}");
    if (ansSummary.I.length) lines.push(`\\noindent\\textbf{Phần I:} ${ansSummary.I.join(" \\quad ")}\\\\`);
    if (ansSummary.II.length) lines.push(`\\noindent\\textbf{Phần II:} ${ansSummary.II.join(" \\quad | \\quad ")}\\\\`);
    if (ansSummary.III.length) lines.push(`\\noindent\\textbf{Phần III:} ${ansSummary.III.join(" \\quad | \\quad ")}\\\\`);
    lines.push("\\end{document}");

    downloadBlob(lines.join("\n"), `${safeFile(exam.title)}_${exam.exam_code || "TBS"}.tex`, "application/x-tex;charset=utf-8");
  }

  // 2. XUẤT WORD (.doc — mở trực tiếp bằng Microsoft Word, giữ nguyên $...$ cho MathType & nhúng ảnh minh họa)
  function exportWord(exam, opts = {}) {
    const includeSol = opts.includeSol !== false;
    const qs = exam.questions || [];
    let body = `
      <div style="text-align:center;margin-bottom:14pt">
        <div style="font-size:14pt;font-weight:bold;text-transform:uppercase">${escHtml(exam.title || "ĐỀ KIỂM TRA")}</div>
        <div style="font-size:11pt;font-style:italic">Mã đề: <b>${escHtml(exam.exam_code || "TBS")}</b> &nbsp;|&nbsp; Tác giả: ${escHtml(exam.author || "Math-IT TBS")} &nbsp;|&nbsp; Thời gian: ${exam.time_limit_min || 45} phút</div>
      </div>`;

    let curPart = null;
    const cnt = { I: 0, II: 0, III: 0, IV: 0 };
    const ansI = [], ansII = [], ansIII = [];

    qs.forEach(q => {
      if (q.part !== curPart) {
        curPart = q.part;
        body += `<h3 style="font-size:12pt;color:#0d47a1;border-bottom:1pt solid #0d47a1;padding-bottom:2pt;margin-top:12pt">${PART_TITLES[curPart] || ("PHẦN " + curPart)}</h3>`;
      }
      cnt[q.part] = (cnt[q.part] || 0) + 1;
      const n = cnt[q.part];
      body += `<p style="margin:6pt 0"><b>Câu ${n}.</b> ${escHtml(q.text)}</p>`;
      if (q.img && String(q.img).startsWith("data:image")) {
        body += `<p style="text-align:center;margin:4pt 0"><img src="${q.img}" style="max-width:360px;height:auto"></p>`;
      } else if (q.img && String(q.img).startsWith("http")) {
        body += `<p style="text-align:center;margin:4pt 0"><img src="${q.img}" style="max-width:360px;height:auto"></p>`;
      }
      if (q.part === "I" && Array.isArray(q.opts)) {
        body += `<table style="width:100%;border-collapse:collapse;margin:4pt 0"><tr>` +
          `<td style="width:50%;padding:2pt 4pt"><b>A.</b> ${escHtml(q.opts[0] || "")}</td>` +
          `<td style="width:50%;padding:2pt 4pt"><b>B.</b> ${escHtml(q.opts[1] || "")}</td></tr><tr>` +
          `<td style="width:50%;padding:2pt 4pt"><b>C.</b> ${escHtml(q.opts[2] || "")}</td>` +
          `<td style="width:50%;padding:2pt 4pt"><b>D.</b> ${escHtml(q.opts[3] || "")}</td></tr></table>`;
        ansI.push(`<td><b>${n}</b></td><td>${escHtml(q.ans)}</td>`);
      } else if (q.part === "II" && Array.isArray(q.items)) {
        q.items.forEach((it, idx) => {
          body += `<p style="margin:2pt 0 2pt 16pt"><b>${"abcd"[idx]})</b> ${escHtml(it.t)}</p>`;
        });
        ansII.push(`<b>Câu ${n}:</b> ` + q.items.map((it, idx) => `${"abcd"[idx]}-${it.ans ? "Đ" : "S"}`).join(", "));
      } else if (q.part === "III") {
        body += `<p style="margin:3pt 0 3pt 16pt"><i>Đáp số:</i> ....................</p>`;
        ansIII.push(`<b>Câu ${n}:</b> ${escHtml(q.ans)}`);
      }
      if (includeSol && q.sol) {
        body += `<div style="margin:4pt 0 8pt 12pt;padding:5pt 8pt;background:#f4f7fb;border-left:2.5pt solid #1565c0;font-size:10.5pt"><b>Lời giải:</b><br>${escHtml(q.sol)}</div>`;
      }
    });

    body += `<h3 style="font-size:12pt;color:#0d47a1;margin-top:16pt">BẢNG ĐÁP ÁN</h3>`;
    if (ansI.length) {
      body += `<p><b>Phần I:</b></p><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-size:10.5pt"><tr>${ansI.join("")}</tr></table>`;
    }
    if (ansII.length) body += `<p><b>Phần II:</b> ${ansII.join(" &nbsp;|&nbsp; ")}</p>`;
    if (ansIII.length) body += `<p><b>Phần III:</b> ${ansIII.join(" &nbsp;|&nbsp; ")}</p>`;

    const docHtml = `\ufeff<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escHtml(exam.title)}</title>
<style>
@page { size: A4; margin: 1.8cm 1.8cm 1.8cm 2cm; }
body { font-family: "Times New Roman", serif; font-size: 12pt; line-height: 1.45; color: #111; }
</style></head><body>${body}</body></html>`;

    downloadBlob(docHtml, `${safeFile(exam.title)}_${exam.exam_code || "TBS"}.doc`, "application/msword;charset=utf-8");
  }

  // 3. XUẤT PDF (Mở cửa sổ dàn trang A4 có render KaTeX + ảnh -> window.print() lưu PDF sắc nét)
  function exportPDF(exam, opts = {}) {
    const includeSol = opts.includeSol !== false;
    const qs = exam.questions || [];
    const renderMathStr = str => {
      let s = escHtml(str || "");
      if (typeof window.katex !== "undefined") {
        s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => {
          try { return window.katex.renderToString(m.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"), { displayMode: true, throwOnError: false }); } catch (_) { return m; }
        });
        s = s.replace(/\$([^$]+)\$/g, (_, m) => {
          try { return window.katex.renderToString(m.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"), { displayMode: false, throwOnError: false }); } catch (_) { return m; }
        });
      }
      return s;
    };

    let body = `
      <div class="hdr">
        <div class="h-title">${escHtml(exam.title || "ĐỀ KIỂM TRA")}</div>
        <div class="h-sub">Mã đề: <b>${escHtml(exam.exam_code || "TBS")}</b> &nbsp;·&nbsp; Tác giả: ${escHtml(exam.author || "Math-IT TBS")} &nbsp;·&nbsp; Thời gian: ${exam.time_limit_min || 45} phút</div>
        <div class="h-stu">Họ và tên: ........................................................................ &nbsp;&nbsp; Lớp: ....................</div>
      </div>`;

    let curPart = null;
    const cnt = { I: 0, II: 0, III: 0, IV: 0 };
    const ansI = [], ansII = [], ansIII = [];
    qs.forEach(q => {
      if (q.part !== curPart) {
        curPart = q.part;
        body += `<h3>${PART_TITLES[curPart] || ("PHẦN " + curPart)}</h3>`;
      }
      cnt[q.part] = (cnt[q.part] || 0) + 1;
      const n = cnt[q.part];
      body += `<div class="q"><b>Câu ${n}.</b> ${renderMathStr(q.text)}`;
      if (q.img) body += `<div class="qimg"><img src="${q.img}"></div>`;
      if (q.fig && String(q.fig).trim().startsWith("<svg")) body += `<div class="qimg">${q.fig}</div>`;
      if (q.part === "I" && Array.isArray(q.opts)) {
        body += `<div class="opts">${q.opts.map((o, i) => `<div><b>${"ABCD"[i]}.</b> ${renderMathStr(o)}</div>`).join("")}</div>`;
        ansI.push(`${n}.${q.ans}`);
      } else if (q.part === "II" && Array.isArray(q.items)) {
        body += `<div class="ds">${q.items.map((it, i) => `<div><b>${"abcd"[i]})</b> ${renderMathStr(it.t)}</div>`).join("")}</div>`;
        ansII.push(`<b>Câu ${n}:</b> ` + q.items.map((it, i) => `${"abcd"[i]}-${it.ans ? "Đ" : "S"}`).join(", "));
      } else if (q.part === "III") {
        body += `<div class="sa">Đáp số: ………………</div>`;
        ansIII.push(`<b>Câu ${n}:</b> ${escHtml(q.ans)}`);
      }
      if (includeSol && q.sol) {
        body += `<div class="sol"><b>Lời giải:</b><br>${renderMathStr(q.sol)}</div>`;
      }
      body += `</div>`;
    });

    if (includeSol) {
      body += `<h3>BẢNG ĐÁP ÁN</h3>`;
      if (ansI.length) body += `<p><b>Phần I:</b> ${ansI.join(" &nbsp;·&nbsp; ")}</p>`;
      if (ansII.length) body += `<p><b>Phần II:</b> ${ansII.join(" &nbsp;|&nbsp; ")}</p>`;
      if (ansIII.length) body += `<p><b>Phần III:</b> ${ansIII.join(" &nbsp;|&nbsp; ")}</p>`;
    }

    const w = window.open("", "_blank");
    if (!w) { alert("Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để xuất PDF."); return; }
    w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${escHtml(exam.title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<style>
@page{size:A4;margin:16mm 16mm 16mm 18mm}
body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.45;color:#111;max-width:210mm;margin:0 auto;padding:12px}
.hdr{text-align:center;border-bottom:1.5px solid #111;padding-bottom:8px;margin-bottom:12px}
.h-title{font-size:14.5pt;font-weight:bold;text-transform:uppercase}
.h-sub{font-size:10.5pt;font-style:italic;margin-top:3px}
.h-stu{text-align:left;margin-top:8px;font-size:11.5pt}
h3{font-size:12pt;color:#0d47a1;border-bottom:1px solid #cbd5e1;padding-bottom:2px;margin:14px 0 8px}
.q{margin-bottom:9px;page-break-inside:avoid}
.qimg{text-align:center;margin:6px 0}.qimg img,.qimg svg{max-width:340px;max-height:220px}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:3px 16px;margin:4px 0 0 12px}
.ds{margin:4px 0 0 14px}.sa{margin:4px 0 0 14px;font-style:italic}
.sol{margin:5px 0 0 10px;padding:5px 9px;background:#f8fafc;border-left:3px solid #1565c0;font-size:10.8pt}
.noprint{position:sticky;top:0;background:#0d47a1;color:#fff;padding:8px 14px;border-radius:8px;display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-family:sans-serif;font-size:13px}
.noprint button{background:#fff;color:#0d47a1;border:none;padding:6px 14px;border-radius:6px;font-weight:bold;cursor:pointer}
@media print{.noprint{display:none}}
</style></head><body>
<div class="noprint"><span>🖨️ Bản dàn trang chuẩn A4 — bấm <b>In / Lưu PDF</b> để xuất tệp PDF</span><button onclick="window.print()">🖨️ In / Lưu PDF</button></div>
${body}
</body></html>`);
    w.document.close();
  }

  window.TBSExporter = { exportLaTeX, exportWord, exportPDF };
})();
