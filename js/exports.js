// تصدير PDF و Excel وحفظ/مشاركة الملفات
import { h, loadLib, openModal, closeModalThen, toast, fmtD, today, icon } from './util.js';

const PDF_CSS = `
.pdf-doc{font-family:Tajawal,Arial,sans-serif;color:#111;direction:rtl;font-size:12px;line-height:1.45;width:100%;box-sizing:border-box;padding:0 5mm;background:#fff;overflow-wrap:anywhere}
.pdf-doc table{max-width:100%}
.pdf-doc .cols{display:flex;gap:8px;align-items:flex-start}.pdf-doc .cols>table{flex:1;min-width:0}
.pdf-doc td.w{text-align:right;white-space:normal}
.pdf-doc *{letter-spacing:0!important}
.pdf-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:10px;gap:10px}
.pdf-head .c{text-align:center;flex:1}
.pdf-head .c b{font-size:17px;color:#0f766e;display:block}
.pdf-head .s{font-size:11px;min-width:150px}
.pdf-doc h4{margin:12px 0 6px;color:#0f766e;font-size:13px}
.pdf-doc table{width:100%;border-collapse:collapse;margin-bottom:8px}
.pdf-doc th,.pdf-doc td{border:1px solid #9aa6a3;padding:4px 5px;text-align:center}
.pdf-doc th{background:#e6f4f1;font-weight:700}
.pdf-doc td.n{text-align:right;white-space:nowrap}
.pdf-doc tr{page-break-inside:avoid}
.pdf-doc .tot{background:#f0fdfa;font-weight:700}
.pdf-doc .ga{color:#b91c1c;font-weight:700}.pdf-doc .gl{color:#b45309;font-weight:700}.pdf-doc .ge{color:#475569}
.pdf-doc .legend{font-size:10.5px;color:#444;margin-top:6px;display:flex;gap:18px;flex-wrap:wrap}
.pdf-doc .sign{display:flex;justify-content:space-between;margin-top:26px;font-size:11.5px}
.pdf-doc .kv td{text-align:right}
.pdf-doc .kv td:nth-child(odd){background:#f5f7f6;font-weight:700;width:16%;white-space:nowrap}
`;

export function pdfHeader(teacher, title, meta) {
  return `<div class="pdf-head">
    <div class="s">${teacher.school ? `<div><b>${h(teacher.school)}</b></div>` : ''}${teacher.subject ? `<div>المادة: ${h(teacher.subject)}</div>` : ''}${teacher.name ? `<div>المعلم: ${h(teacher.name)}</div>` : ''}</div>
    <div class="c"><b>${h(title)}</b>${meta.sub ? `<div>${h(meta.sub)}</div>` : ''}</div>
    <div class="s" style="text-align:left">${meta.year ? `<div>${h(meta.year)}</div>` : ''}${meta.term ? `<div>${h(meta.term)}</div>` : ''}<div>التاريخ: ${fmtD(today())}</div></div>
  </div>`;
}

// html2canvas يرسم النص العربي كلمةً كلمة ويخطئ في مواضع المسافات وعلامات الترقيم،
// لذلك نضع كل كلمة وكل علامة في عنصر مستقل فيأخذ موضعه الصحيح من تخطيط المتصفح
function splitForCanvas(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) {
    const t = n.nodeValue;
    if (!t.trim() || n.parentNode.nodeName === 'STYLE') continue;
    const parts = t.split(/(\s+|[()[\]:،؛,.\/%\-–—+«»"']+)/);
    if (parts.filter(Boolean).length <= 1) continue;
    const frag = document.createDocumentFragment();
    for (const p of parts) {
      if (!p) continue;
      if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
      else {
        const sp = document.createElement('span');
        // الأقواس تُعكس بصرياً داخل النص العربي، والرسم المنفصل لا يعكسها، فنبدّلها هنا
        sp.textContent = /^[()[\]«»]+$/.test(p) ? p.replace(/[()[\]«»]/g, c => ({ '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«' }[c])) : p;
        frag.appendChild(sp);
      }
    }
    n.parentNode.replaceChild(frag, n);
  }
}

// innerHtml: نص واحد، أو قائمة نصوص (تقرير لكل طالب) تُجمع في ملف واحد.
// كل عنصر في القائمة يُرسم وحده: رسم الصف كاملاً في صورة واحدة يتجاوز حد المتصفح فتخرج الصفحات بيضاء
export async function makePdf(innerHtml, filename, { landscape = false, onProgress } = {}) {
  await loadLib('html2pdf');
  if (document.fonts?.ready) await document.fonts.ready;
  const parts = Array.isArray(innerHtml) ? innerHtml : [innerHtml];
  const holderOf = html => {
    const el = document.createElement('div');
    el.innerHTML = `<style>${PDF_CSS}</style><div class="pdf-doc">${html}</div>`;
    splitForCanvas(el.querySelector('.pdf-doc'));
    return el;
  };
  const opt = {
    margin: [8, 3, 10, 3], // الهامش الجانبي داخل .pdf-doc نفسه (حماية من انزياح الرسم في الصفحات العربية)
    filename,
    image: { type: 'jpeg', quality: parts.length > 5 ? 0.82 : 0.96 }, // الملفات الكبيرة (صف كامل) بحجم أخف
    html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
    jsPDF: { unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' },
    pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' }
  };
  // شريط التمرير في الصفحات العربية يكون على اليسار، فيُزيح الرسم ويقص الجانب الأيمن؛ نخفيه أثناء الإنشاء
  const de = document.documentElement; const prev = [de.style.overflow, document.body.style.overflow, window.scrollX, window.scrollY];
  de.style.overflow = 'hidden'; document.body.style.overflow = 'hidden'; window.scrollTo(0, 0);
  try {
    const freeCanvas = function () { const c = this.prop.canvas; if (c) c.width = c.height = 0; }; // تحرير الذاكرة (مهم في الجوال)
    let w = window.html2pdf().set(opt);
    for (let i = 0; i < parts.length; i++) {
      onProgress?.(i + 1, parts.length);
      if (i) w = w.get('pdf').then(pdf => { pdf.addPage(); });
      w = w.from(holderOf(parts[i])).toContainer().toCanvas().toPdf().then(freeCanvas);
      await w;
    }
    const blob = await w.outputPdf('blob');
    return new File([blob], filename, { type: 'application/pdf' });
  } finally {
    de.style.overflow = prev[0]; document.body.style.overflow = prev[1]; window.scrollTo(prev[2], prev[3]);
  }
}

export async function makeXlsx(sheets, filename) { // sheets: [{name, rows:[[...]], cols:[widths]}]
  await loadLib('xlsx');
  const X = window.XLSX;
  const wb = X.utils.book_new();
  for (const s of sheets) {
    const ws = X.utils.aoa_to_sheet(s.rows);
    if (s.cols) ws['!cols'] = s.cols.map(w => ({ wch: w }));
    X.utils.book_append_sheet(wb, ws, s.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '));
  }
  wb.Workbook = { Views: [{ RTL: true }], Sheets: sheets.map(s => ({ Hidden: s.name.startsWith('_') ? 1 : 0 })) };
  const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
  return new File([out], filename, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// داخل claude.ai يُحفظ الملف عبر خاصية التنزيل في المنصة
let dlCap;
function claudeDownloads() {
  if (dlCap !== undefined) return Promise.resolve(dlCap);
  if (!(window.claude && typeof window.claude.use === 'function')) { dlCap = null; return Promise.resolve(null); }
  return Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 8000))])
    .then(d => (dlCap = d || null)).catch(() => (dlCap = null));
}
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');

// نافذة: تنزيل / مشاركة / معاينة
export async function fileReady(file) {
  const cd = inClaude() ? await claudeDownloads() : null;
  if (inClaude() && !cd) { toast('حفظ الملفات غير متاح في هذا العرض — افتح التطبيق من رابطه على GitHub', { err: true, ms: 4500 }); return; }
  const canShare = !cd && !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const isPdf = file.type === 'application/pdf' && !cd;
  openModal({
    title: 'الملف جاهز',
    body: `<div class="center" style="padding:6px 0 4px"><div class="pk-ic">${icon(file.type === 'application/pdf' ? 'file' : file.type.includes('json') ? 'save' : 'sheet', 40)}</div>
      <div class="name" style="word-break:break-all">${h(file.name)}</div><div class="muted small">${Math.max(1, Math.round(file.size / 1024))} KB</div></div>`,
    foot: `${canShare ? '<button class="btn sec" data-share>مشاركة</button>' : ''}${isPdf ? '<button class="btn sec" data-view>معاينة</button>' : ''}<button class="btn" data-dl>تنزيل</button>`,
    onMount: el => {
      el.querySelector('[data-dl]').onclick = async () => {
        if (cd) { try { await cd.save({ filename: file.name, data: file }); toast('تم الحفظ'); } catch (e) { if (e?.code !== 'declined') toast('تعذّر حفظ الملف', { err: true }); } return; }
        downloadFile(file); toast('تم التنزيل');
      };
      el.querySelector('[data-view]')?.addEventListener('click', () => { window.open(URL.createObjectURL(file), '_blank'); });
      el.querySelector('[data-share]')?.addEventListener('click', async () => {
        try { await navigator.share({ files: [file], title: file.name }); } catch (e) { if (e.name !== 'AbortError') toast('تعذّرت المشاركة', { err: true }); }
      });
    }
  });
}

export async function withBusy(label, fn, errMsg = 'حدث خطأ أثناء إنشاء الملف') {
  const m = openModal({ title: label, body: '<div class="spinner" style="margin:20px auto"></div><p class="center muted" data-busy>يرجى الانتظار…</p>' });
  const say = t => { const e = m.el.querySelector('[data-busy]'); if (e) e.textContent = t; };
  const close = () => new Promise(res => closeModalThen(res));
  try { const r = await fn(say); await close(); return r; }
  catch (e) { console.error(e); await close(); toast(errMsg, { err: true }); return null; }
}
