// أدوات مساعدة عامة
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtD = s => (s ? s.split('-').reverse().join('/') : '');
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const dayName = s => DAYS[parseYmd(s).getDay()];
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const normDigits = s => String(s ?? '')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
export const num = v => {
  if (v === '' || v == null) return null;
  const n = Number(normDigits(v).replace('٫', '.').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
};
export const fmtN = n => (n == null || Number.isNaN(n) ? '' : String(Math.round(n * 100) / 100));
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };

const AV_COLORS = ['#0f766e', '#7c3aed', '#db2777', '#ea580c', '#2563eb', '#059669', '#9333ea', '#c2410c', '#0891b2', '#4f46e5'];
export function avatarColor(name) { let x = 0; for (const c of String(name)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return AV_COLORS[x % AV_COLORS.length]; }
export function initials(name) {
  const p = String(name).trim().split(/\s+/).filter(Boolean);
  return (p[0]?.[0] || '؟') + (p[1]?.[0] || '');
}

// ---------- أيقونات ----------
const I = {
  back: '<path d="M9 6l6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M8 11h8M8 15h6"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  tools: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wa: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 9.5c.3 1.8 1.7 3.6 3.6 4.4l1.3-1.1 2 1-.4 1.4c-3.7.3-7-3-6.8-6.8l1.4-.4 1 2z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  sort: '<path d="M3 6h13M3 12h9M3 18h5M17 8V20M14 17l3 3 3-3"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>'
};
export const icon = (n, w = 22) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n] || ''}</svg>`;

// ---------- رسائل ----------
let toastTimer;
export function toast(msg, opts = {}) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.className = 'toast' + (opts.err ? ' err' : '');
  el.innerHTML = `<span>${h(msg)}</span>${opts.action ? `<button>${h(opts.action)}</button>` : ''}`;
  if (opts.action) el.querySelector('button').onclick = () => { el.classList.remove('show'); opts.onAction?.(); };
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), opts.ms || (opts.action ? 4500 : 2400));
}

// ---------- سجل التنقل والتخزين الآمن ----------
let histOK = true;
export function hpush(st) { try { history.pushState(st, ''); } catch (e) { histOK = false; } }
export function hreplace(st) { try { history.replaceState(st, ''); } catch (e) { histOK = false; } }
export function hback() { if (histOK) history.back(); else window.dispatchEvent(new PopStateEvent('popstate', { state: null })); }
const mkStore = name => ({
  get: k => { try { return window[name].getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { window[name].setItem(k, v); } catch (e) { } },
  del: k => { try { window[name].removeItem(k); } catch (e) { } }
});
export const LS = mkStore('localStorage'), SS = mkStore('sessionStorage');

// ---------- النوافذ (مرتبطة بزر الرجوع في الجوال) ----------
export const modals = [];
export function openModal({ title, body, foot = '', cls = '', onClose, onMount }) {
  const el = document.createElement('div');
  el.className = 'modal-wrap';
  el.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${h(title)}</h3><button class="icon-btn" data-close aria-label="إغلاق">✕</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  document.body.appendChild(el);
  document.getElementById('toast')?.classList.remove('show');
  requestAnimationFrame(() => el.classList.add('show'));
  const m = { el, onClose };
  modals.push(m);
  hpush({ modal: modals.length });
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) closeModal(); });
  onMount?.(el, m);
  return m;
}
export function closeModal() { if (modals.length) hback(); }
export function popModal() {
  const m = modals.pop(); if (!m) return;
  m.el.classList.remove('show');
  setTimeout(() => m.el.remove(), 180);
  m.onClose?.();
}
// انتظار إغلاق النافذة الحالية قبل متابعة أمر آخر
export function closeModalThen(fn) {
  if (!modals.length) { fn(); return; }
  const top = modals[modals.length - 1];
  const prev = top.onClose;
  top.onClose = () => { prev?.(); setTimeout(fn, 0); };
  closeModal();
}

export function confirmBox({ title = 'تأكيد', msg, ok = 'تأكيد', danger = false }) {
  return new Promise(res => {
    let done = false;
    openModal({
      title, body: `<p style="margin:4px 0 8px">${msg}</p>`,
      foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn ${danger ? 'danger' : ''}" data-ok>${h(ok)}</button>`,
      onClose: () => { if (!done) res(false); },
      onMount: el => el.querySelector('[data-ok]').onclick = () => { done = true; closeModalThen(() => res(true)); }
    });
  });
}

// نموذج إدخال عام
export function formBox({ title, fields, submit = 'حفظ', danger = false, extra = '' }) {
  return new Promise(res => {
    let done = false;
    const body = fields.map(f => {
      const id = 'f_' + f.k;
      const req = f.required ? 'required' : '';
      let inp;
      if (f.type === 'select') inp = `<select id="${id}">${f.options.map(o => `<option value="${h(o.v)}" ${String(o.v) === String(f.value) ? 'selected' : ''}>${h(o.l)}</option>`).join('')}</select>`;
      else if (f.type === 'textarea') inp = `<textarea id="${id}" placeholder="${h(f.placeholder || '')}">${h(f.value || '')}</textarea>`;
      else if (f.type === 'check') return `<label class="check"><input type="checkbox" id="${id}" ${f.value ? 'checked' : ''}> ${h(f.label)}</label>`;
      else inp = `<input id="${id}" type="${f.type || 'text'}" value="${h(f.value ?? '')}" placeholder="${h(f.placeholder || '')}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : ''} ${req} autocomplete="off">`;
      return `<div class="field"><label for="${id}">${h(f.label)}</label>${inp}${f.hint ? `<div class="hint">${f.hint}</div>` : ''}</div>`;
    }).join('') + extra;
    openModal({
      title, body: `<form id="mf" onsubmit="return false">${body}<button type="submit" hidden></button></form>`,
      foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn ${danger ? 'danger' : ''}" data-ok>${h(submit)}</button>`,
      onClose: () => { if (!done) res(null); },
      onMount: el => {
        const go = () => {
          const out = {};
          for (const f of fields) {
            const e = el.querySelector('#f_' + f.k);
            out[f.k] = f.type === 'check' ? e.checked : e.value.trim();
            if (f.required && !out[f.k]) { e.focus(); toast('أكمل الحقول المطلوبة', { err: true }); return; }
          }
          done = true; closeModalThen(() => res(out));
        };
        el.querySelector('[data-ok]').onclick = go;
        el.querySelector('#mf').onsubmit = e => { e.preventDefault(); go(); };
        const first = el.querySelector('input:not([type=checkbox]),textarea');
        if (first && fields[0]?.autofocus !== false) setTimeout(() => first.focus(), 250);
      }
    });
  });
}

const LIBS = {
  xlsx: ['vendor/xlsx.full.min.js', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'],
  html2pdf: ['vendor/html2pdf.bundle.min.js', 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js']
};
export async function loadLib(name) {
  const test = { xlsx: () => window.XLSX, html2pdf: () => window.html2pdf }[name];
  if (test()) return;
  for (const src of LIBS[name]) { try { await loadScript(src); if (test()) return; } catch (e) { } }
  throw new Error('تعذّر تحميل المكتبة ' + name);
}
export function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) { res(); return; }
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src));
    document.head.appendChild(s);
  });
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// تصغير الصورة وقصّها مربعاً
export function resizeImage(file, size = 192) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = rej;
    img.src = url;
  });
}
