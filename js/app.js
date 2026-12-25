// سجل المعلم — التطبيق الرئيسي
import { store, DEL } from './store.js';
import {
  $, $$, h, rid, pad, ymd, today, parseYmd, fmtD, dayName, MONTHS, normDigits, num, fmtN, addDays,
  icon, toast, modals, openModal, closeModal, popModal, closeModalThen,
  confirmBox, formBox, loadLib, sha256, resizeImage, hpush, hreplace, hback, LS, SS
} from './util.js';
import { pdfHeader, makePdf, makeXlsx, fileReady, withBusy } from './exports.js';
import * as SC from './school.js';
import { pairId } from './store.js';
import { kid, star, stars, medal, ring, pic, picFor, DEFS } from './art.js';
import { detectLayout, matchPhones, looksMobile } from './phones.js';

// ============ وضع المدرسة ============
// SCH: السجل مربوط بالمدرسة (طلاب ومواد يديرها مدير النظام) — ADMIN: مدير النظام
const SCH = () => store.schoolMode();
const ADMIN = () => store.isAdmin();
const PORTAL_URL = 'https://majees.github.io/grades/';
const APP_VERSION = '4.0 (التصميم الملوّن)';

// ============ ثوابت ============
const ATT = {
  P: { l: 'حاضر', s: 'ح', c: 'p' }, A: { l: 'غائب', s: 'غ', c: 'a' },
  L: { l: 'متأخر', s: 'م', c: 'l' }, E: { l: 'بعذر', s: 'ع', c: 'e' }
};
const GS = { A: { s: 'غ', l: 'غائب' }, L: { s: 'م', l: 'متأخر' }, E: { s: 'مع', l: 'لا يستحق' } };

function defaultSettings() {
  const y = rid(), t1 = rid(), t2 = rid();
  return {
    teacher: { name: '', school: '', subject: '' },
    years: [{ id: y, name: '2026 / 2027', terms: [{ id: t1, name: 'الفصل الدراسي الأول' }, { id: t2, name: 'الفصل الدراسي الثاني' }] }],
    cur: { y, t: t1 },
    bdayDays: 3, bdayNotify: false,
    risk: { abs: 3, pct: 50 },
    notes: {
      pos: [{ t: 'مشاركة متميزة', p: 2 }, { t: 'أنجز الواجب', p: 1 }, { t: 'تعاون مع زملائه', p: 1 }, { t: 'سلوك ممتاز', p: 2 }, { t: 'تحسّن ملحوظ', p: 1 }, { t: 'إجابة رائعة', p: 1 }],
      imp: [{ t: 'لم يُحضر الكتاب', p: 1 }, { t: 'لم ينجز الواجب', p: 1 }, { t: 'كثير الحديث', p: 1 }, { t: 'يحتاج إلى تركيز', p: 1 }, { t: 'تأخر عن الحصة', p: 1 }, { t: 'لم يُحضر الأدوات', p: 1 }]
    },
    wa: {
      cc: '968',
      absent: 'السلام عليكم ورحمة الله، ولي أمر الطالب {الطالب} المحترم، نفيدكم بغياب ابنكم اليوم {اليوم} {التاريخ} عن حصة {المادة}. مع الشكر، {المعلم}',
      late: 'السلام عليكم ورحمة الله، ولي أمر الطالب {الطالب} المحترم، نفيدكم بتأخر ابنكم اليوم {اليوم} {التاريخ} عن حصة {المادة}. مع الشكر، {المعلم}',
      note: 'السلام عليكم ورحمة الله، ولي أمر الطالب {الطالب} المحترم، نود إفادتكم بالملاحظة التالية: {الملاحظة}. مع الشكر، {المعلم}'
    },
    pin: null, lockMin: 5
  };
}

// ============ الوصول للبيانات ============
const S = () => store.state.settings.main || {};
const setS = patch => store.patch('settings', 'main', patch);
const curYear = () => (S().years || []).find(y => y.id === S().cur?.y);
const curTerm = () => curYear()?.terms?.find(t => t.id === S().cur?.t);
const termLabel = (yId, tId) => {
  const y = (S().years || []).find(x => x.id === yId); const t = y?.terms?.find(x => x.id === tId);
  return { year: y ? 'العام الدراسي ' + y.name : '', term: t?.name || '' };
};

const classesNow = () => {
  const cur = S().cur || {};
  return Object.entries(store.state.classes).map(([id, c]) => ({ id, ...c, students: c.students || [] }))
    .filter(c => c.y === cur.y && c.t === cur.t)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || 0) - (b.created || 0));
};
const getClass = id => { const c = store.state.classes[id]; return c ? { id, ...c, students: c.students || [] } : null; };
const actsOf = cid => Object.entries(store.state.activities).map(([id, a]) => ({ id, ...a, grades: a.grades || {} }))
  .filter(a => a.classId === cid)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || 0) - (b.created || 0));
const getAct = id => { const a = store.state.activities[id]; return a ? { id, ...a, grades: a.grades || {} } : null; };
const studentOf = (c, sid) => c?.students.find(s => s.id === sid);
const photoOf = sid => store.state.photos[sid]?.d || '';
const notesOf = (cid, sid) => Object.entries(store.state.notes).map(([id, n]) => ({ id, ...n }))
  .filter(n => n.classId === cid && (!sid || n.sid === sid)).sort((a, b) => (b.ts || 0) - (a.ts || 0));

// ---- نقاط الملاحظات ----
// القوالب القديمة كانت نصوصاً فقط: تُعامل بنقطة واحدة
const tplItems = type => (S().notes?.[type] || []).map(x => typeof x === 'string' ? { t: x, p: 1 } : { t: x.t, p: Math.abs(Number(x.p) || 0) });
const signedPts = n => (n.type === 'pos' ? 1 : -1) * (n.pts != null ? Math.abs(Number(n.pts)) : 1);
const fmtSigned = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmtN(Math.abs(v));
const ptsChip = (v, pill = false) => `<span class="pts ${v > 0 ? 'pos' : v < 0 ? 'imp' : 'zero'}${pill ? ' pill' : ''}">${icon('star', 13)}${fmtSigned(v) || '0'}</span>`;
// ---- الحضور ----
const attKey = (cid, date) => `${cid}_${date.slice(0, 7)}`;
const attOn = (cid, date) => store.state.attendance[attKey(cid, date)]?.days?.[date.slice(8)] || null;
function attDays(cid) {
  const out = [];
  for (const d of Object.values(store.state.attendance)) {
    if (d.classId !== cid) continue;
    for (const [dd, recs] of Object.entries(d.days || {})) out.push({ date: `${d.m}-${dd}`, recs: recs || {} });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}
function attStats(cid) {
  const days = attDays(cid); const map = {};
  for (const { date, recs } of days) for (const [sid, v] of Object.entries(recs)) {
    const m = map[sid] || (map[sid] = { P: 0, A: 0, L: 0, E: 0, dates: { A: [], L: [], E: [] } });
    if (m[v] != null) m[v]++;
    if (m.dates[v]) m.dates[v].push(date);
  }
  return { days, map, get: sid => map[sid] || { P: 0, A: 0, L: 0, E: 0, dates: { A: [], L: [], E: [] } } };
}
function setAtt(cid, date, sid, val) {
  store.patch('attendance', attKey(cid, date), { classId: cid, m: date.slice(0, 7), days: { [date.slice(8)]: { [sid]: val } } });
}

// ---- الدرجات ----
function cellView(g) {
  if (!g) return { t: '', c: 'g-none' };
  if (g.s === 'A') return { t: 'غ', c: 'g-a' };
  if (g.s === 'E') return { t: 'مع', c: 'g-e' };
  if (g.s === 'L') return { t: 'م', c: 'g-l' };
  return { t: fmtN(g.v), c: '' };
}
// المجموع: كل الحالات (غائب، متأخر، لا يستحق) = صفر، وغير المرصود = صفر (أو يُستبعد عند countEmpty=false)
function totalOf(acts, sid, { countEmpty = true } = {}) {
  let sum = 0, mx = 0, graded = 0;
  for (const a of acts) {
    const g = a.grades[sid]; const max = Number(a.max) || 0;
    const has = g && (g.s || g.v != null);
    if (!has && !countEmpty) continue;
    mx += max;
    if (has) graded++;
    if (g && !g.s && g.v != null) sum += Number(g.v);
  }
  return { sum, mx, graded, pct: mx ? (sum / mx) * 100 : null };
}
function actStats(a, students) {
  const vals = []; let A = 0, E = 0, L = 0, empty = 0;
  for (const s of students) {
    const g = a.grades[s.id];
    if (!g) { empty++; continue; }
    if (g.s === 'A') { A++; continue; }
    if (g.s === 'E') { E++; continue; }
    if (g.s === 'L') { L++; continue; }
    if (g.v != null) vals.push(Number(g.v)); else empty++;
  }
  const avg = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
  return { avg, max: vals.length ? Math.max(...vals) : null, min: vals.length ? Math.min(...vals) : null, n: vals.length, A, E, L, empty };
}

// ---- أعياد الميلاد ----
const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
function nextBday(birth) {
  if (!birth || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  const [y, m, d] = birth.split('-').map(Number);
  const t = parseYmd(today());
  const mk = yy => new Date(yy, m - 1, (m === 2 && d === 29 && !isLeap(yy)) ? 28 : d);
  let ny = t.getFullYear(); let nb = mk(ny);
  if (nb < t) nb = mk(++ny);
  return { days: Math.round((nb - t) / 86400000), age: ny - y, date: ymd(nb) };
}
function ageOf(birth) {
  if (!birth) return null; const b = parseYmd(birth), t = new Date();
  let a = t.getFullYear() - b.getFullYear(); if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
}
function studentsNow() {
  const seen = new Map();
  for (const c of classesNow()) for (const s of c.students) if (!seen.has(s.id)) seen.set(s.id, { s, c });
  return [...seen.values()];
}
function upcomingBdays(limitDays = S().bdayDays ?? 3) {
  return studentsNow().map(x => ({ ...x, nb: nextBday(x.s.birth) }))
    .filter(x => x.nb && x.nb.days <= limitDays).sort((a, b) => a.nb.days - b.nb.days);
}
const daysText = n => n === 0 ? 'اليوم' : n === 1 ? 'غداً' : n === 2 ? 'بعد يومين' : n <= 10 ? `بعد ${n} أيام` : `بعد ${n} يوماً`;

// ---- المتابعة ----
function riskOfClass(c) {
  const r = S().risk || { abs: 3, pct: 50 }; const acts = actsOf(c.id); const st = attStats(c.id); const out = [];
  for (const s of c.students) {
    const a = st.get(s.id); const tot = totalOf(acts, s.id, { countEmpty: false }); const why = [];
    if (r.abs > 0 && a.A >= r.abs) why.push({ t: `غياب ${a.A} أيام`, c: 'a' });
    if (r.pct > 0 && tot.graded > 0 && tot.pct < r.pct) why.push({ t: `النسبة ${fmtN(tot.pct)}%`, c: 'l' });
    if (why.length) out.push({ s, why });
  }
  return out;
}

// ---- واتساب ----
function fillTpl(tpl, vars) { return String(tpl || '').replace(/\{([^}]+)\}/g, (m, k) => vars[k] ?? ''); }
function waOpen(phone, text) {
  let d = normDigits(phone).replace(/\D/g, '');
  if (!d) { toast('لا يوجد رقم هاتف لولي الأمر', { err: true }); return; }
  const cc = S().wa?.cc || '968';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.length <= 8) d = cc + d;
  else if (d.startsWith('0')) d = cc + d.slice(1);
  const a = document.createElement('a'); a.href = `https://wa.me/${d}?text=${encodeURIComponent(text)}`; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
const waVars = (s, extra = {}) => ({ 'الطالب': s.name, 'المعلم': S().teacher?.name || '', 'المادة': S().teacher?.subject || '', 'المدرسة': S().teacher?.school || '', ...extra });

// ============ التنقل والعرض ============
let view = { name: 'home' };
let phase = 'loading'; // loading | welcome | auth | app
let renderQueued = false;
const scheduleRender = () => { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); };

function nav(v, replace = false) {
  view = v;
  if (replace) hreplace({ v }); else hpush({ v });
  render(); window.scrollTo(0, 0);
}
function setView(patch) { view = { ...view, ...patch }; hreplace({ v: view }); render(); }
window.addEventListener('popstate', e => {
  if (modals.length) { popModal(); return; }
  if (e.state?.root) { askExit(); return; }
  view = e.state?.v || { name: 'home' };
  render();
});
// تأكيد قبل الخروج من التطبيق بزر الرجوع
let exiting = false;
async function askExit() {
  if (exiting) return;
  if (phase !== 'app' || !store.ready) { exiting = true; history.back(); return; }
  const ok = await confirmBox({ title: 'إغلاق التطبيق', msg: 'هل تريد إغلاق سجل المعلم؟', ok: 'إغلاق' });
  if (ok) { exiting = true; history.back(); setTimeout(() => { try { window.close(); } catch (e) { } }, 250); }
  else hpush({ v: view });
}
window.addEventListener('beforeunload', e => { if (phase === 'app' && store.mode === 'cloud' && store.sync.pending) { e.preventDefault(); e.returnValue = ''; } });

function render() {
  const app = $('#app');
  if (phase === 'loading' || (phase === 'app' && !store.ready)) {
    app.innerHTML = `<div class="spinner"></div><p class="center muted small" style="margin-top:14px">${phase === 'app' ? 'جارٍ تحميل البيانات…' : ''}</p>`; return;
  }
  if (phase === 'welcome') { app.innerHTML = vWelcome(); return; }
  if (phase === 'auth') { app.innerHTML = vAuth(); return; }
  if (store.mode === 'cloud') {
    if (store.staffMissing) { app.innerHTML = vNoStaff(); return; }
    const lr = store.lockReason(); if (lr) { app.innerHTML = vLocked(lr); return; }
  }
  ensureSettings();
  // حفظ التركيز والتمرير
  const ae = document.activeElement; const fk = ae?.dataset?.fk;
  const fval = fk ? ae.value : null; let fsel = null; try { fsel = fk ? ae.selectionStart : null; } catch (e) { }
  const scrolls = $$('[data-keep]').map(e => [e.dataset.keep, e.scrollLeft, e.scrollTop]);
  let html = '';
  try {
    switch (view.name) {
      case 'act': html = vAct(); break;
      case 'student': html = vStudent(); break;
      case 'settings': html = vSettings(); break;
      case 'risk': html = vRisk(); break;
      case 'bdays': html = vBdays(); break;
      case 'admin': html = ADMIN() ? vAdmin() : vHome(); break;
      default: html = vHome();
    }
  } catch (e) { console.error(e); html = vHome(); view = { name: 'home' }; }
  const pb = pubBanner();
  if (pb) html = html.includes('</header>') ? html.replace('</header>', '</header>' + pb) : pb + html;
  app.innerHTML = sideNav() + html;
  for (const [k, l, t] of scrolls) { const e = $(`[data-keep="${k}"]`); if (e) { e.scrollLeft = l; e.scrollTop = t; } }
  if (fk) {
    const e = $(`[data-fk="${CSS.escape(fk)}"]`);
    if (e) { e.focus({ preventScroll: true }); if (fval != null && e.value !== fval) e.value = fval; try { if (fsel != null) e.setSelectionRange(fsel, fsel); } catch (er) { } }
  }
  if (view.sec) { const e = $('#sec-' + view.sec); view.sec = null; if (e) setTimeout(() => e.scrollIntoView({ block: 'start' }), 0); }
  checkLock();
}

let settingsChecked = false;
function ensureSettings() {
  if (settingsChecked || store.raw.settings.main) return;
  if (store.mode === 'cloud' && !store.serverSettings) return; // ننتظر الخادم حتى لا نستبدل إعدادات موجودة
  settingsChecked = true;
  store.patch('settings', 'main', defaultSettings());
}

// ============ مكونات عامة ============
const top = ({ title, sub = '', back = false, right = '' }) =>
  `<header class="top">${back ? `<button class="icon-btn" data-a="back" aria-label="رجوع">${icon('back')}</button>` : ''}
  <h1>${h(title)}${sub ? `<span class="sub">${h(sub)}</span>` : ''}</h1>${right}</header>`;
// الصورة الحقيقية إن وُجدت، وإلا وجه مرسوم ثابت لكل طالب (grad: قبعة التخرج)
function avatar(s, cls = '', grad = false) {
  const p = photoOf(s.id);
  return `<div class="av ${cls}">${p ? `<img src="${p}" alt="">` : kid(s.name, { grad })}</div>`;
}
function cloudErrorText() {
  const e = store.lastError; if (!e) return '';
  const c = e.code || '';
  if (c === 'permission-denied') return 'قواعد الأمان في Firestore غير منشورة أو غير صحيحة. الصق محتوى ملف firestore.rules في تبويب Rules ثم اضغط Publish.';
  if (c === 'not-found' || c === 'failed-precondition' || /does not exist/i.test(e.message || '')) return 'قاعدة بيانات Firestore غير موجودة. أنشئها من Firebase: Build ← Firestore Database ← Create database.';
  if (c === 'unavailable') return 'تعذّر الوصول إلى Firestore — تحقق من الإنترنت.';
  return 'خطأ في الاتصال بقاعدة البيانات: ' + (c || e.message || '');
}
function syncBadge() {
  if (store.mode === 'demo') return '<span class="sync off"><i></i>وضع تجريبي (على هذا الجهاز فقط)</span>';
  if (!store.sync.online) return '<span class="sync off"><i></i>غير متصل — سيتم الرفع عند الاتصال</span>';
  if (store.sync.pending) return '<span class="sync pending"><i></i>جارٍ المزامنة…</span>';
  return '<span class="sync"><i></i>متزامن</span>';
}
const empty = (ic, text, btn = '') => `<div class="empty"><div class="big">${icon(ic, 30)}</div><p>${text}</p>${btn}</div>`;

// ---------- القائمة الجانبية (شاشات الحاسوب فقط؛ في الجوال يحل محلها الشريط السفلي) ----------
const TABS = [['att', 'الحضور', 'cal'], ['grades', 'الدرجات', 'trophy'], ['students', 'الطلاب', 'kids']];
// اسم الصف في وضع المدرسة «7/1 · اللغة الإنجليزية»: يُعرض الصف في مربع والمادة بجانبه
function classParts(c) {
  const i = c.name.indexOf(' · ');
  return i > 0 ? { tile: c.name.slice(0, i), text: c.name.slice(i + 3) } : { tile: '', text: c.name };
}
function sideNav() {
  const home = view.name === 'home'; const cls = classesNow(); const cid = home ? currentClassId() : view.cid;
  const bd = upcomingBdays().length; const risk = cls.reduce((n, x) => n + riskOfClass(x).length, 0);
  const n = (a, d, ic, label, on, cnt = 0) => `<button class="sn-i ${on ? 'on' : ''}" data-a="${a}" ${d} ${on ? 'aria-current="page"' : ''}>${ic.startsWith('*') ? pic(ic.slice(1), 24) : icon(ic, 20)}<span class="grow">${label}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ''}</button>`;
  const tab = home ? (view.tab || 'att') : view.name === 'act' ? 'grades' : view.name === 'student' ? 'students' : '';
  return `<aside class="side" aria-label="القائمة الرئيسية">
    <div class="side-brand"><img src="icons/icon-192.png" alt="" width="40" height="40"><div class="grow"><b>${SCH() ? 'سجل الدرجات' : 'سجل المعلم'}</b><span>${h((SCH() ? setupNow().school || SD().meta?.name : S().teacher?.school) || '')}</span></div></div>
    <nav>${TABS.map(([k, l, i]) => n('nav-tab', `data-t="${k}"`, '*' + i, l, tab === k)).join('')}</nav>
    ${cls.length ? `<div class="side-t">${h(curTerm()?.name || 'الصفوف')}</div><div class="side-cls">${cls.map(c => { const q = classParts(c);
      return `<button class="sn-c ${c.id === cid ? 'on' : ''}" data-a="nav-class" data-id="${c.id}">${q.tile ? `<b>${h(q.tile)}</b>` : ''}<span class="grow ellipsis">${h(q.text)}</span><small>${c.students.length}</small></button>`; }).join('')}</div>` : ''}
    <nav class="side-end">${n('go', 'data-v="risk"', 'alert', 'طلاب يحتاجون متابعة', view.name === 'risk', risk)}${n('go', 'data-v="bdays"', 'cake', 'أعياد الميلاد', view.name === 'bdays', bd)}
      ${SCH() && ADMIN() ? n('go', 'data-v="admin"', 'school', 'إدارة المدرسة', view.name === 'admin') : ''}${n('theme-flip', '', isDark() ? 'sun' : 'moon', isDark() ? 'الوضع النهاري' : 'الوضع الليلي', false)}${n('go', 'data-v="settings"', 'gear', 'الإعدادات', view.name === 'settings')}</nav>
    <div class="side-me">${SCH() && store.me?.name ? `<b class="ellipsis">${h(store.me.name)}</b>` : ''}${syncBadge()}</div></aside>`;
}

// ============ الشاشات ============
function vWelcome() {
  return `<div class="auth"><img class="logo" src="icons/icon-192.png" alt=""><h2>سجل المعلم</h2>
  <p class="center muted">لم يتم ربط التطبيق بـ Firebase بعد. يمكنك تجربة التطبيق كاملاً الآن، وتُحفظ البيانات على هذا الجهاز فقط.</p>
  <button class="btn block" data-a="demo">ابدأ الوضع التجريبي</button>
  <p class="center muted small" style="margin-top:18px">لتفعيل المزامنة اللحظية: ضع بيانات مشروعك في الملف <b dir="ltr">js/config.js</b></p></div>`;
}
let authTab = 'login';   // login | boot (إعداد النظام لأول مرة)
let schoolKnown = null;  // هل أُعدّ النظام؟
function vAuth() {
  const boot = authTab === 'boot';
  const sname = store.school.meta?.name || '';
  return `<div class="auth"><div class="crew">${['محمد بن علي', 'أحمد سالم', 'خالد بن ناصر الشبلي'].map((n, i) => `<div class="av lg">${kid(n, { grad: i === 1 })}</div>`).join('')}</div><h2>سجل الدرجات</h2>
  ${sname ? `<p class="center" style="margin:-6px 0 4px;font-weight:700">${h(sname)}</p>` : ''}
  <p class="center muted" style="margin-top:0">${boot ? 'إعداد النظام لأول مرة: إنشاء حساب مدير النظام' : 'تسجيل الدخول'}</p>
  <form id="authf" onsubmit="return false">
    ${boot ? `<div class="field"><label>اسم المدرسة</label><input id="as" value="مدرسة ضرار بن الخطاب للبنين" required></div>
      <div class="field"><label>اسمك (يظهر للمعلمين وفي التقارير)</label><input id="an" required></div>` : ''}
    <div class="field"><label for="au">اسم المستخدم (بالإنجليزية)</label><input id="au" autocomplete="username" dir="ltr" placeholder="mohammed" autocapitalize="none" required></div>
    <div class="field"><label for="ap">كلمة المرور</label><input id="ap" type="password" autocomplete="${boot ? 'new-password' : 'current-password'}" dir="ltr" required>
    ${boot ? '<div class="hint">6 أحرف أو أرقام على الأقل</div>' : ''}</div>
    ${boot ? '<div class="field"><label>تأكيد كلمة المرور</label><input id="ap2" type="password" dir="ltr" required></div>' : ''}
    <button class="btn block" type="submit" id="authbtn">${boot ? 'إنشاء حساب مدير النظام' : 'دخول'}</button>
  </form>
  ${boot ? '' : '<p class="center muted small" style="margin-top:12px">يُنشئ مدير النظام حسابات المعلمين. نسيت كلمة المرور؟ راجع مدير النظام.</p>'}
  <div id="autherr" class="center small" style="color:var(--a);min-height:1.5em;margin-top:6px"></div></div>`;
}
function vNoStaff() {
  return `<div class="auth"><img class="logo" src="icons/icon-192.png" alt=""><h2>الحساب غير مفعّل</h2>
  <p class="center muted">هذا الدخول غير مربوط بأي معلم في النظام، أو حُذف الحساب. ${store.lastError ? 'تأكد أيضاً من نشر قواعد الحماية في Firebase.' : ''}<br>راجع مدير النظام.</p>
  <button class="btn sec block" data-a="logout-now">تسجيل الخروج</button></div>`;
}
function vLocked(reason) {
  const m = store.me || {};
  const until = m.until?.toDate ? m.until.toDate() : null;
  return `<div class="auth"><div class="auth-ic">${icon('lock', 34)}</div><h2>${reason === 'expired' ? 'انتهت مدة الدخول' : 'الحساب موقوف'}</h2>
  <p class="center muted">${reason === 'expired' ? `انتهت صلاحية دخولك${until ? ` في ${fmtD(ymd(until))}` : ''}.` : 'أوقف مدير النظام هذا الحساب.'}<br>
  تُفتح صلاحياتك عندما يمددها مدير النظام، ويتحدّث السجل وحده عندها.<br>بياناتك محفوظة ولا تُحذف.</p>
  <p class="center" style="font-weight:700">${h(m.name || store.username)}</p>
  <button class="btn sec block" data-a="logout-now">تسجيل الخروج</button></div>`;
}
// شريط في أعلى السجل عند تعذّر النشر في البوابة
function pubBanner() {
  const P = SC.publisher;
  if (!SCH() || P.status !== 'error') return '';
  return `<div class="plink-banner" role="status"><span class="plink-ic">${icon('alert', 20)}</span><div class="grow small">تعذّر نشر الدرجات في بوابة الدرجات: ${h(P.error)}</div><button class="btn sm sec" data-a="pub-now">إعادة المحاولة</button></div>`;
}

// ---------- الشاشة الرئيسية: سجل الصف (على نمط التطبيق الأصلي) ----------
const lastKey = () => 'sj_last_' + (S().cur?.t || '');
function currentClassId() {
  const cls = classesNow();
  if (view.id && cls.some(c => c.id === view.id)) return view.id;
  const last = LS.get(lastKey());
  if (last && cls.some(c => c.id === last)) return last;
  return cls[0]?.id || null;
}
const ATT_CYCLE = ['P', 'A', 'L', 'E'];
const pctClass = p => p == null ? '' : p >= 85 ? 'q4' : p >= 70 ? 'q3' : p >= 50 ? 'q2' : 'q1';
function noteCounts(cid) {
  const nc = {};
  for (const n of notesOf(cid)) { const x = nc[n.sid] || (nc[n.sid] = { pos: 0, imp: 0, pts: 0 }); x[n.type]++; x.pts += signedPts(n); }
  return nc;
}
// خلية الاسم الثابتة في الجدول: الصورة (تفتح الكاميرا) + الاسم + المؤشرات
function nameCell(s, i, nc, extra = '') {
  const n = nc[s.id];
  const hands = n ? ptsChip(n.pts) : '';
  const camOk = !SCH() || ADMIN();
  return `<div class="nc"><button class="avb" data-a="${camOk ? 'cam' : 'st-open'}" data-sid="${s.id}" aria-label="${camOk ? 'تصوير' : 'فتح'} ${h(s.name)}">${avatar(s)}${photoOf(s.id) || !camOk ? '' : `<span class="camdot">${icon('camera', 12)}</span>`}</button>
    <div class="nmt" data-a="st-open" data-sid="${s.id}"><div class="sn"><span class="no">${i + 1}</span> ${h(s.name)}</div><div class="sm">${hands}${extra}</div></div></div>`;
}
function vHome() {
  const cid = currentClassId();
  view = { ...view, name: 'home', id: cid };
  if (cid) LS.set(lastKey(), cid);
  const c = cid ? getClass(cid) : null;
  const tab = view.tab || 'att';
  const bd = upcomingBdays(); const riskN = classesNow().reduce((n, x) => n + riskOfClass(x).length, 0);
  const badge = n => n ? `<span class="badge">${n}</span>` : '';
  const q = c ? classParts(c) : null;
  const go = (v, ic, label, n = 0) => `<button class="icon-btn only-m" data-a="go" data-v="${v}" aria-label="${label}">${icon(ic)}${badge(n)}</button>`;
  const head = `<header class="top home"><h1 class="vh">${SCH() ? 'سجل الدرجات' : 'سجل المعلم'}</h1>
    <button class="cls-btn" data-a="class-pick" aria-label="تغيير الصف">${q?.tile ? `<span class="cls-tile">${h(q.tile)}</span>` : ''}
      <span class="cls-tx"><span class="cls-nm"><b>${c ? h(q.text) : 'اختر صفاً'}</b>${icon('chev', 18)}</span><span class="cls-count">${c ? `${c.students.length} طالب` : ''}</span></span></button>
    ${go('bdays', 'cake', 'أعياد الميلاد', bd.length)}${go('risk', 'alert', 'طلاب يحتاجون متابعة', riskN)}
    ${SCH() ? (ADMIN() ? go('admin', 'school', 'إدارة المدرسة') : '')
      : c ? `<button class="icon-btn" data-a="st-add" aria-label="إضافة طالب">${icon('userplus')}</button>` : ''}
    ${go('settings', 'gear', 'الإعدادات')}</header>`;
  const bar = `<div class="classbar">
    <button class="term-btn" ${SCH() ? '' : 'data-a="term-pick"'}>${icon('calendar', 16)}${h(curTerm()?.name?.replace('الفصل الدراسي', 'الفصل') || 'اختر الفصل')}</button>
    <span class="only-m">${syncBadge()}</span><span class="grow"></span>
    <span class="only-m">${themeBtn()}</span>
    ${c ? `<button class="bar-btn" data-a="picker" aria-label="اختيار طالب عشوائي">${icon('dice', 20)}<span>اختيار عشوائي</span></button><button class="bar-btn" data-a="class-tools" aria-label="خيارات الصف">${icon('more', 20)}<span>خيارات الصف</span></button>` : ''}
  </div>`;
  const err = cloudErrorText() ? `<div class="strip err">${icon('alert', 18)}<span class="grow">${h(cloudErrorText())}</span></div>` : '';
  const bdc = c ? bd.filter(x => c.students.some(s => s.id === x.s.id)) : [];
  const strip = bdc.length ? `<div class="strip bday" data-a="go" data-v="bdays">${icon('cake', 18)}<span class="grow">${bdc.slice(0, 2).map(x => `${h(x.s.name)} <b>${daysText(x.nb.days)}</b>`).join(' · ')}${bdc.length > 2 ? ` · +${bdc.length - 2}` : ''}</span></div>` : '';
  let body;
  if (!curTerm()) body = empty('calendar', 'أنشئ سنة وفصلاً دراسياً من الإعدادات أولاً.', '<button class="btn" data-a="go" data-v="settings">الإعدادات</button>');
  else if (!c && SCH()) body = empty('school', ADMIN() ? 'لم تُسند إليك صفوف بعد.<br>أنشئ الصفوف والمواد والطلاب، ثم أسند الصفوف للمعلمين (ولنفسك إن كنت تدرّس) من إدارة المدرسة.' : 'لم يُسند إليك مدير النظام أي صف بعد.',
    ADMIN() ? `<button class="btn" data-a="go" data-v="admin">${icon('school', 18)} إدارة المدرسة</button>` : '');
  else if (!c) body = empty('school', 'لا توجد صفوف في هذا الفصل الدراسي بعد.', '<button class="btn" data-a="class-add">إنشاء أول صف</button>');
  else if (tab === 'grades') body = gradeGrid(c);
  else if (tab === 'students') body = tabStudents(c);
  else body = attGrid(c);
  let fab = c ? { att: ['att-add-day', 'رصد حضور يوم'], grades: ['act-add', 'نشاط أو اختبار جديد'], students: ['st-add', 'إضافة طالب'] }[tab] : null;
  if (SCH() && (tab === 'students' || (tab === 'grades' && gradeKind() === 'ca'))) fab = null;
  // في عرض البطاقات زر الإضافة ضمن الشريط العلوي حتى لا يغطي البطاقات
  if (fab && viewMode() === 'cards' && body.includes('class="fchip add"')) fab = null;
  return `<div class="screen">${head}${bar}${err}${strip}<main class="main">${body}</main>
    ${fab ? `<button class="fab" data-a="${fab[0]}" aria-label="${fab[1]}">${icon('plus', 26)}<span>${fab[1]}</span></button>` : ''}
    <nav class="tabs" aria-label="أقسام السجل"><div class="in">${TABS.map(([k, l, i]) => `<button class="${tab === k ? 'on' : ''}" ${tab === k ? 'aria-current="page"' : ''} data-a="tab" data-t="${k}"><span class="ti">${pic(i, 26)}</span><span>${l}</span></button>`).join('')}</div></nav></div>`;
}
const noStudents = () => SCH() ? empty('grad', 'لا يوجد طلاب في هذا الصف بعد.<br>' + (ADMIN() ? 'أضف الطلاب من إدارة المدرسة.' : 'يُدخل مدير النظام أسماء الطلاب.'), ADMIN() ? `<button class="btn" data-a="adm-cls-open">${icon('school', 18)} طلاب هذا الصف</button>` : '')
  : empty('grad', 'لا يوجد طلاب في هذا الصف بعد.<br>استورد الأسماء من Excel أو بالنسخ واللصق.', `<button class="btn" data-a="st-import">${icon('imp', 18)} استيراد الطلاب</button>`);

// جدول الحضور: الأيام أعمدة (الأحدث أولاً) والضغط على الخانة يغيّر الحالة
const dt2 = d => `${dayName(d)} ${parseYmd(d).getDate()}`;
// طريقة العرض: بطاقات ملونة (الأصل) أو جدول كامل — تُحفظ على الجهاز
const viewMode = () => LS.get('sj_vm') === 'table' ? 'table' : 'cards';
const modeBtn = () => { const t = viewMode() === 'table'; return `<button class="bar-btn" data-a="view-mode" aria-label="${t ? 'عرض البطاقات' : 'عرض الجدول'}">${icon(t ? 'cards' : 'table', 20)}<span>${t ? 'بطاقات' : 'جدول'}</span></button>`; };
const bar = f => `<span class="pbar"><i style="width:${(Math.max(0, Math.min(1, f)) * 100).toFixed(0)}%"></i></span>`;
const camBtn = (s, grad = false) => { const ok = !SCH() || ADMIN(); const a = avatar(s, 'md', grad);
  return ok ? `<button class="avb" data-a="cam" data-sid="${s.id}" aria-label="صورة ${h(s.name)}">${a}${photoOf(s.id) ? '' : `<span class="camdot">${icon('camera', 13)}</span>`}</button>` : `<div class="avb" data-a="st-open" data-sid="${s.id}">${a}</div>`; };

// الحضور كبطاقات: شريط الأيام، ثم بطاقة لكل طالب وزر كبير يغيّر الحالة
function attCards(c, days) {
  const d = days.find(x => x.date === view.ad) || days[0]; const st = attStats(c.id); const nc = noteCounts(c.id);
  const n = k => c.students.filter(s => d.recs[s.id] === k).length;
  return `<div class="feed" data-keep="attc-${c.id}"><div class="gridbar"><div class="tally grow">${['P', 'A', 'L', 'E'].map(k => `<span class="at-${k}"><b>${n(k)}</b> ${ATT[k].l}</span>`).join('')}</div>${modeBtn()}</div>
    <div class="fchips" data-keep="attd-${c.id}"><button class="fchip add" data-a="att-add-day" aria-label="رصد حضور يوم">${icon('plus', 20)}يوم</button>${days.map(x => { const on = x.date === d.date; const dt = parseYmd(x.date);
      return `<button class="fchip day ${on ? 'on' : ''}" data-a="${on ? 'att-day' : 'att-sel'}" data-d="${x.date}" aria-pressed="${on}"><b>${dt.getDate()}</b><span>${dayName(x.date)}<small>${MONTHS[dt.getMonth()]}</small></span>${on ? icon('more', 16) : ''}</button>`; }).join('')}</div>
    <div class="gcards">${c.students.map((s, i) => { const a = st.get(s.id); const v = d.recs[s.id]; const all = a.P + a.A + a.L + a.E; const pts = nc[s.id];
      return `<div class="gcard k${i % 5 + 1}">${camBtn(s)}<div class="gc-m" data-a="st-open" data-sid="${s.id}"><div class="gc-n">${h(s.name)}</div>
        <div class="gc-s">${pts ? ptsChip(pts.pts) : ''}<span>حضر ${a.P} من ${all}</span>${a.A ? `<span class="tag a">غ ${a.A}</span>` : ''}${a.L ? `<span class="tag l">م ${a.L}</span>` : ''}</div>${bar(all ? a.P / all : 0)}</div>
        <button class="stamp at-${v || 'none'}" data-a="att-cell" data-d="${d.date}" data-sid="${s.id}" aria-label="${h(s.name)}، ${dt2(d.date)}: ${v ? ATT[v].l : 'غير مرصود'}"><b>${v ? ATT[v].s : '—'}</b><span>${v ? ATT[v].l : 'رصد'}</span></button></div>`; }).join('')}</div></div>`;
}
function attGrid(c) {
  if (!c.students.length) return noStudents();
  const days = attDays(c.id).reverse();
  if (!days.length) return empty('list', 'لم يُرصد أي يوم بعد.<br>اضغط <b>+</b> لرصد حضور اليوم: يُسجَّل الجميع حاضرين، ثم اضغط على خانة الغائب أو المتأخر لتغييرها.');
  if (viewMode() === 'cards') return attCards(c, days);
  const st = attStats(c.id); const nc = noteCounts(c.id);
  return `<div class="gridbar"><span class="grow small muted">كل الأيام</span>${modeBtn()}</div><div class="gwrap has-bar" data-keep="att-${c.id}"><table class="sheet"><thead><tr>
    <th class="nm hd"><div class="hd-in"><span>الطالب</span><span class="muted tiny">اضغط الخانة لتغيير الحالة</span></div></th>
    ${days.map(d => { const dt = parseYmd(d.date); return `<th class="colh" data-a="att-day" data-d="${d.date}"><span class="m">${MONTHS[dt.getMonth()]}</span><b>${dt.getDate()}</b><span class="dn">${dayName(d.date)}</span></th>`; }).join('')}
    </tr></thead><tbody>${c.students.map((s, i) => {
      const a = st.get(s.id);
      const extra = (a.A ? `<span class="tag a">غ ${a.A}</span>` : '') + (a.L ? `<span class="tag l">م ${a.L}</span>` : '');
      return `<tr><th class="nm">${nameCell(s, i, nc, extra)}</th>${days.map(d => { const v = d.recs[s.id];
        return `<td><button class="cellb at-${v || 'none'}" data-a="att-cell" data-d="${d.date}" data-sid="${s.id}" aria-label="${h(s.name)}، ${dt2(d.date)}: ${v ? ATT[v].l : 'غير مرصود'}">${v ? ATT[v].s : '—'}</button></td>`; }).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
}

// جدول الدرجات: الأنشطة أعمدة، والخانة ملونة حسب النسبة
// في وضع المدرسة: تبويب «التقويم المستمر» (أنشطة يحددها مدير النظام + المجموع) وتبويب «الأنشطة الإضافية» (يضيفها المعلم)
const gradeKind = () => view.gk === 'ex' ? 'ex' : 'ca';
const actsOfKind = (cid, kind) => actsOf(cid).filter(a => SCH() ? (kind === 'ca' ? a.kind === 'ca' : a.kind !== 'ca') : true);
// زر سريع: نهاري / ليلي
const isDark = () => document.documentElement.dataset.theme === 'dark';
const themeBtn = (cls = 'bar-btn') => `<button class="${cls}" data-a="theme-flip" aria-label="${isDark() ? 'الوضع النهاري' : 'الوضع الليلي'}">${icon(isDark() ? 'sun' : 'moon', 20)}<span>${isDark() ? 'الوضع النهاري' : 'الوضع الليلي'}</span></button>`;
// لون الحلقة حسب الأداء، والنجوم من 75% فأكثر
const ringCol = f => f >= .85 ? 'g' : f >= .7 ? 'b' : f >= .5 ? 'o' : 'r';
// بطاقة درجة: f نسبة الدرجة (null = لم تُرصد)، st حالة (غائب…)، big النص داخل الحلقة
function scoreCard(s, i, o) {
  const perfect = !o.st && o.perfect; let side;
  if (o.st) side = `<span class="stamp flat st-${o.st}"><b>${GS[o.st].s}</b><span>${GS[o.st].l}</span></span>`;
  else if (o.f == null) side = `<span class="stamp flat none"><b>${icon('plus', 20)}</b><span>رصد</span></span>`;
  else if (perfect) side = `<span class="perf"><b dir="ltr">${o.txt}</b><em>درجة كاملة!</em></span>`;
  else side = `<span class="score">${ring(o.f, o.big, ringCol(o.perf ?? o.f))}${o.foot || ((o.perf ?? o.f) >= .75 ? stars((o.perf ?? o.f) >= .9 ? 3 : 2, 17) : '')}</span>`;
  return `<div class="gcard k${perfect ? 0 : i % 5 + 1} ${perfect ? 'win' : ''}">${perfect ? medal(38) : ''}${camBtn(s, perfect)}<button class="gc-b" ${o.act} aria-label="${h(s.name)}، ${h(o.sub)}: ${o.st ? GS[o.st].l : o.f == null ? 'لم تُرصد' : o.txt}"><span class="gc-m"><span class="gc-n">${h(s.name)}</span>
    <span class="gc-s"><span class="ellipsis">${h(o.sub)}</span>${o.f != null && !perfect && !o.st ? `<span class="gc-x" dir="ltr">${o.txt}</span>` : ''}${o.pts ? ptsChip(o.pts) : ''}</span>
    <span class="pwrap">${bar(o.st ? 0 : o.f || 0)}${perfect ? star(26) : ''}</span></span>${side}</button></div>`;
}
function gradeCards(c, acts, isCA, sub) {
  const sel = acts.find(a => a.id === view.ga) || null; const nc = noteCounts(c.id);
  const chips = `<div class="fchips" data-keep="grc-${c.id}-${isCA}">${isCA && SCH() ? '' : `<button class="fchip add" data-a="act-add" aria-label="نشاط أو اختبار جديد">${icon('plus', 20)}نشاط</button>`}<button class="fchip ${sel ? '' : 'on'}" data-a="act-sel" data-aid="" aria-pressed="${!sel}">${pic('all', 18)}كل الأنشطة</button>${acts.map(a => `<button class="fchip ${sel?.id === a.id ? 'on' : ''}" data-a="act-sel" data-aid="${a.id}" aria-pressed="${sel?.id === a.id}">${pic(picFor(a.name), 20)}${h(a.name)}</button>`).join('')}</div>`;
  let info = '', cards;
  if (sel) {
    const max = Number(sel.max) || 0; const st = actStats(sel, c.students);
    info = `<div class="actbar"><div class="grow"><b>${h(sel.name)}</b><span>من ${fmtN(max)}${sel.date ? ' · ' + fmtD(sel.date) : ''}${st.avg == null ? '' : ` · المتوسط ${fmtN(st.avg)}`}</span></div><button class="btn sm" data-a="act-open" data-aid="${sel.id}">${icon('edit', 17)} رصد سريع</button></div>`;
    cards = c.students.map((s, i) => { const g = sel.grades[s.id]; const v = g && !g.s && g.v != null ? Number(g.v) : null; const f = v == null ? null : max ? v / max : 0;
      return scoreCard(s, i, { f, st: g?.s, sub: sel.name, txt: `${fmtN(v)}/${fmtN(max)}`, big: f == null ? '' : Math.round(f * 100) + '%', perfect: v != null && max > 0 && v === max, pts: nc[s.id]?.pts,
        act: `data-a="cell" data-sid="${s.id}" data-aid="${sel.id}" data-r="${i}" data-c="0"` }); });
  } else {
    const mx = acts.reduce((n, a) => n + (Number(a.max) || 0), 0);
    cards = c.students.map((s, i) => { const t = totalOf(acts, s.id); const p = totalOf(acts, s.id, { countEmpty: false }); const done = t.graded === acts.length;
      return scoreCard(s, i, { f: t.graded ? (mx ? t.sum / mx : 0) : null, perf: p.pct == null ? null : p.pct / 100, sub: isCA ? 'مجموع التقويم المستمر' : 'مجموع الأنشطة', txt: `${fmtN(t.sum)}/${fmtN(mx)}`, big: fmtN(t.sum), perfect: done && mx > 0 && t.sum === mx,
        foot: done ? '' : `<span class="xp">رُصد ${t.graded} من ${acts.length}</span>`, pts: nc[s.id]?.pts, act: `data-a="st-open" data-sid="${s.id}"` }); });
  }
  return `<div class="feed" data-keep="grf-${c.id}-${isCA}">${sub}${chips}${info}<div class="gcards">${cards.join('')}</div></div>`;
}
function gradeGrid(c) {
  if (!c.students.length) return noStudents();
  const kind = gradeKind();
  const seg = SCH() ? `<div class="seg-tabs gk"><button class="${kind === 'ca' ? 'on' : ''}" data-a="gk" data-k="ca">التقويم المستمر</button><button class="${kind === 'ex' ? 'on' : ''}" data-a="gk" data-k="ex">الأنشطة الإضافية</button></div>` : '';
  const acts = actsOfKind(c.id, kind);
  const sub = `<div class="gridbar">${seg || '<span class="grow"></span>'}${acts.length ? `${modeBtn()}<button class="bar-btn" data-a="grades-export" aria-label="تصدير الدرجات">${icon('download', 20)}<span>تصدير</span></button><button class="bar-btn" data-a="grades-xl" aria-label="Excel">${icon('sheet', 20)}<span>Excel</span></button>` : ''}</div>`;
  if (!acts.length) return sub + (SCH() && kind === 'ca'
    ? empty('list', 'لم يحدد مدير النظام أنشطة التقويم المستمر لهذه المادة بعد.')
    : empty('clipboard', 'لا توجد أنشطة أو اختبارات بعد.<br>اضغط <b>+</b> لإضافة نشاط ثم ارصد الدرجات، أو استوردها من Excel.', `<button class="btn sec" data-a="grades-import">${icon('imp', 18)} استيراد الدرجات من Excel</button>`));
  const nc = noteCounts(c.id);
  const isCA = SCH() && kind === 'ca';
  if (viewMode() === 'cards') return gradeCards(c, acts, isCA, sub);
  const caMax = acts.reduce((n, a) => n + (Number(a.max) || 0), 0);
  return sub + `<div class="gwrap has-bar" data-keep="gr-${c.id}-${kind}"><table class="sheet"><thead><tr>
    <th class="nm hd"><div class="hd-in"><span>الطالب</span></div></th>
    ${acts.map(a => `<th class="colh act" data-a="act-open" data-aid="${a.id}"><b class="an">${h(a.name)}</b><span class="m">من ${fmtN(Number(a.max))}</span><span class="dn">${isCA ? icon('lock', 12) : a.date ? fmtD(a.date).slice(0, 5) : ''}</span></th>`).join('')}
    ${isCA ? `<th class="colh tot-h"><b class="an">المجموع</b><span class="m">من ${fmtN(caMax)}</span></th>` : ''}
    </tr></thead><tbody>${c.students.map((s, i) => {
      const t = totalOf(acts, s.id);
      const extra = t.graded ? `<span class="tot ${pctClass(t.pct)}">${fmtN(t.sum)}/${fmtN(t.mx)}</span>${t.pct == null ? '' : `<span class="pct ${pctClass(t.pct)}">${fmtN(t.pct)}%</span>`}` : '<span class="tot">لم يُرصد بعد</span>';
      return `<tr><th class="nm">${nameCell(s, i, nc, extra)}</th>${acts.map(a => {
        const g = a.grades[s.id]; let cls = 'none', txt = '—', lbl = 'لم تُرصد', f = 0;
        if (g?.s) { cls = 'st-' + g.s; txt = GS[g.s].s; lbl = GS[g.s].l; }
        else if (g?.v != null) { const max = Number(a.max) || 0; cls = pctClass(max ? (g.v / max) * 100 : 0) + (Number(g.v) > max ? ' over' : ''); f = max ? Math.min(1, g.v / max) : 0; txt = fmtN(g.v); lbl = `${fmtN(g.v)} من ${fmtN(max)}`; }
        return `<td><button class="cellb gr ${cls}" data-a="cell" data-sid="${s.id}" data-aid="${a.id}" data-r="${i}" data-c="${acts.indexOf(a)}" style="--f:${f.toFixed(2)}" aria-label="${h(s.name)}، ${h(a.name)}: ${lbl}">${txt}</button></td>`; }).join('')}
      ${isCA ? `<td class="tot-td"><div class="cellb gr tot-c ${t.graded ? pctClass(caMax ? t.sum / caMax * 100 : 0) : 'none'}" style="--f:${caMax ? Math.min(1, t.sum / caMax).toFixed(2) : 0}">${t.graded ? fmtN(t.sum) : '—'}</div></td>` : ''}</tr>`;
    }).join('')}</tbody></table></div>`;
}

// تبويب الطلاب: الإدارة والترتيب والملاحظات السريعة
function tabStudents(c) {
  const edit = SCH() ? false : !!view.edit; const nc = noteCounts(c.id);
  const bdays = new Map(upcomingBdays().map(x => [x.s.id, x.nb]));
  const tb = SCH() ? (ADMIN() ? `<div class="toolbar"><button class="btn sm sec" data-a="adm-cls-open">${icon('school', 18)} إدارة طلاب الصف وصورهم</button></div>`
      : `<p class="small muted" style="margin:0 4px 10px">أسماء الطلاب وصورهم يُدخلها مدير النظام.</p>`) : `<div class="toolbar">
    <button class="btn sm sec" data-a="st-import">${icon('imp', 18)} استيراد</button>
    <button class="btn sm ${edit ? '' : 'sec'}" data-a="st-edit-mode">${icon('sort', 18)} ${edit ? 'تم' : 'ترتيب وتعديل'}</button>
    ${edit ? '<button class="btn sm sec" data-a="st-sort-az">ترتيب أبجدي</button>' : ''}</div>`;
  if (!c.students.length) return `<div class="pad">${tb}${noStudents()}</div>`;
  return `<div class="pad" data-keep="st-${c.id}">${tb}<div class="gcards">${c.students.map((s, i) => {
    const n = nc[s.id]; const bd = bdays.get(s.id);
    const meta = [bd ? `<span class="pill bd">${icon('cake', 13)}${daysText(bd.days)}</span>` : '', n ? ptsChip(n.pts, true) : '', n?.pos ? `<span class="pill pos">${icon('thumb', 13)}${n.pos}</span>` : '', n?.imp ? `<span class="pill imp">${icon('hand', 13)}${n.imp}</span>` : ''].join('');
    return `<div class="gcard k${i % 5 + 1} st">${camBtn(s)}
      <div class="grow" ${edit ? '' : `data-a="st-open" data-sid="${s.id}" style="cursor:pointer"`}><div class="gc-n"><span class="no">${i + 1}</span> ${h(s.name)}</div>${meta ? `<div class="row wrap" style="gap:4px;margin-top:2px">${meta}</div>` : ''}</div>
      ${edit ? `<button class="mini-btn" data-a="st-up" data-sid="${s.id}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="أعلى">${icon('up', 18)}</button>
        <button class="mini-btn" data-a="st-down" data-sid="${s.id}" ${i === c.students.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="أسفل">${icon('down', 18)}</button>
        <button class="mini-btn" data-a="st-edit" data-sid="${s.id}" aria-label="تعديل">${icon('edit', 18)}</button>
        <button class="mini-btn" data-a="st-del" data-sid="${s.id}" style="color:var(--a)" aria-label="حذف">${icon('trash', 18)}</button>`
        : `<button class="mini-btn pos" data-a="note-q" data-sid="${s.id}" data-type="pos" aria-label="ملاحظة إيجابية">${icon('thumb', 20)}</button>
        <button class="mini-btn imp" data-a="note-q" data-sid="${s.id}" data-type="imp" aria-label="ملاحظة تحتاج تحسين">${icon('hand', 20)}</button>`}
    </div>`;
  }).join('')}</div></div>`;
}

// ---------- الرصد السريع لنشاط ----------
function vAct() {
  const c = getClass(view.cid); const a = getAct(view.aid);
  // نشاط أُنشئ للتو ولم يصل بعد من قاعدة البيانات: ننتظره قليلاً
  if (c && !a && view.wait && Date.now() - view.wait < 4000) { setTimeout(scheduleRender, 150); return top({ title: '…', back: true }) + '<div class="spinner"></div>'; }
  if (!c || !a) { view = { name: 'home', id: view.cid, tab: 'grades', gk: view.gk }; return vHome(); }
  const st = actStats(a, c.students); const max = Number(a.max) || 0;
  const locked = SCH() && a.kind === 'ca';
  return top({ title: a.name, sub: `من ${fmtN(max)}${a.date ? ' · ' + fmtD(a.date) : ''}${locked ? ' · تقويم مستمر' : ''} · ${c.name}`, back: true,
    right: locked ? '' : `<button class="icon-btn" data-a="act-menu" aria-label="خيارات">${icon('more')}</button>` }) +
  `<div class="page act"><div class="card"><div class="stats six">
    <div class="stat"><b>${st.avg == null ? '—' : fmtN(st.avg)}</b><span>المتوسط</span></div>
    <div class="stat"><b>${st.max == null ? '—' : fmtN(st.max)}</b><span>الأعلى</span></div>
    <div class="stat"><b>${st.min == null ? '—' : fmtN(st.min)}</b><span>الأدنى</span></div>
    <div class="stat"><b>${st.n}/${c.students.length}</b><span>مرصود</span></div>
    <div class="stat"><b>${st.A}</b><span>غائب</span></div>
    <div class="stat"><b>${st.L} · ${st.E}</b><span>متأخر · لا يستحق</span></div></div>
    ${st.empty ? `<button class="btn sm sec block" style="margin-top:10px" data-a="act-fill">تعبئة الخانات الفارغة (${st.empty})</button>` : ''}</div>
  <div class="card tight list entry">${c.students.map((s, i) => {
    const g = a.grades[s.id] || {}; const bad = g.v != null && (Number(g.v) > max || Number(g.v) < 0);
    const dis = !!g.s;
    return `<div class="item"><span class="idx">${i + 1}</span>${avatar(s)}<div class="grow name wrapname">${h(s.name)}</div>
      <input class="gin ${bad ? 'bad' : ''}" data-fk="g-${s.id}" data-ch="g-in" data-sid="${s.id}" inputmode="decimal" enterkeyhint="next" autocomplete="off"
        value="${dis ? '' : h(fmtN(g.v))}" placeholder="${dis ? GS[g.s].s : '—'}" aria-label="درجة ${h(s.name)}">
      <div class="st-set" role="group" aria-label="حالة ${h(s.name)}">${['A', 'L', 'E'].map(k => `<button class="st-btn ${k} ${g.s === k ? 'on' : ''}" data-a="g-st" data-sid="${s.id}" data-s="${k}" title="${GS[k].l}" aria-label="${GS[k].l}" aria-pressed="${g.s === k}">${GS[k].s}</button>`).join('')}</div></div>`;
  }).join('')}</div>
  <div class="legend"><span>غ غائب</span><span>م متأخر</span><span>مع لا يستحق</span><span>كل الحالات تُحسب صفراً</span></div></div>`;
}

// ---------- ملف الطالب ----------
function vStudent() {
  const c = getClass(view.cid); const s = studentOf(c, view.sid);
  if (!c || !s) { view = { name: 'home', id: view.cid, tab: 'students' }; return vHome(); }
  const acts = actsOf(c.id); const tot = totalOf(acts, s.id); const att = attStats(c.id).get(s.id);
  const nb = nextBday(s.birth); const notes = notesOf(c.id, s.id); const T = { pos: tplItems('pos'), imp: tplItems('imp') };
  const myPts = notes.reduce((n, x) => n + signedPts(x), 0);
  const canEdit = !SCH() || ADMIN();
  return top({ title: s.name, sub: c.name, back: true, right: (SCH() && ADMIN() ? `<button class="icon-btn" data-a="adm-st-report" data-sid="${s.id}" aria-label="التقرير الشامل">${icon('file')}</button>` : '') + (canEdit ? `<button class="icon-btn" data-a="${SCH() ? 'adm-st-edit' : 'st-edit'}" data-sid="${s.id}" aria-label="تعديل">${icon('edit')}</button>` : '') }) +
  `<div class="page student"><div class="col">
    <div class="card hero"><div class="profile-head">
      ${canEdit ? `<button class="avb" data-a="photo" aria-label="تغيير الصورة">${avatar(s, 'lg')}<span class="camdot lg">${icon('camera', 16)}</span></button>` : avatar(s, 'lg')}
      <div class="grow"><dl class="kv">
        <dt>تاريخ الميلاد</dt><dd>${s.birth ? `${fmtD(s.birth)} <span class="muted small">(${ageOf(s.birth)} سنة)</span>` : '<span class="muted">—</span>'}</dd>
        ${nb ? `<dt>عيد الميلاد</dt><dd>${daysText(nb.days)}</dd>` : ''}
        <dt>ولي الأمر</dt><dd dir="ltr" style="text-align:right">${h(s.phone || '—')}</dd></dl>
        ${s.phone ? `<div class="row" style="margin-top:8px"><a class="btn sm sec" href="tel:${h(normDigits(s.phone).replace(/[^\d+]/g, ''))}">${icon('phone', 16)} اتصال</a><button class="btn sm sec" data-a="wa-free">${icon('wa', 16)} واتساب</button></div>` : ''}
      </div></div>${s.info ? `<p class="small info">${h(s.info)}</p>` : ''}</div>

    <div class="card"><div class="stats">
      <div class="stat"><b style="color:var(--p)">${att.P}</b><span>حضور</span></div><div class="stat"><b style="color:var(--a)">${att.A}</b><span>غياب</span></div>
      <div class="stat"><b style="color:var(--l)">${att.L}</b><span>تأخر</span></div><div class="stat"><b>${att.E}</b><span>بعذر</span></div>
      <div class="stat"><b>${fmtN(tot.sum)}<small class="muted">/${fmtN(tot.mx)}</small></b><span>المجموع</span></div><div class="stat"><b>${tot.pct == null ? '—' : fmtN(tot.pct) + '%'}</b><span>النسبة</span></div></div>
      <button class="btn sec block" style="margin-top:10px" data-a="st-report">${icon('file', 18)} تقرير الطالب PDF</button></div>

    <div class="card row" style="justify-content:space-between"><div><b>نقاط السلوك</b><div class="muted small">${notes.filter(n => n.type === 'pos').length} إيجابية · ${notes.filter(n => n.type === 'imp').length} تحتاج تحسين</div></div><span class="pts big ${myPts > 0 ? 'pos' : myPts < 0 ? 'imp' : 'zero'}">${icon('star', 18)}${fmtSigned(myPts) || '0'}</span></div>
    ${att.A + att.L ? `<div class="sec-title"><span>أيام الغياب والتأخر</span></div><div class="card small">
      ${att.dates.A.length ? `<div><b style="color:var(--a)">غياب:</b> ${att.dates.A.map(fmtD).join('، ')}</div>` : ''}
      ${att.dates.L.length ? `<div style="margin-top:4px"><b style="color:var(--l)">تأخر:</b> ${att.dates.L.map(fmtD).join('، ')}</div>` : ''}</div>` : ''}</div><div class="col">
    <div class="sec-title"><span>ملاحظة سريعة</span><button class="btn sm ghost" data-a="go" data-v="settings" data-sec="notes">تخصيص الملاحظات والنقاط</button></div>
    <div class="card"><div class="small muted" style="margin-bottom:6px">إيجابية</div><div class="chips">${T.pos.map((t, i) => `<button class="chip pos" data-a="note-add" data-type="pos" data-i="${i}">${h(t.t)} <b>+${fmtN(t.p)}</b></button>`).join('')}</div>
      <div class="small muted" style="margin:10px 0 6px">تحتاج تحسين</div><div class="chips">${T.imp.map((t, i) => `<button class="chip imp" data-a="note-add" data-type="imp" data-i="${i}">${h(t.t)} <b>−${fmtN(t.p)}</b></button>`).join('')}</div>
      <div class="row" style="margin-top:12px;background:var(--card2);border-radius:12px;padding:8px 10px"><div class="grow small"><b>عدد النقاط</b><div class="muted tiny">اتركه فارغاً لاستخدام نقاط الملاحظة</div></div>
        <input class="inp" id="pf-ov" inputmode="decimal" placeholder="تلقائي" style="width:86px;text-align:center;min-height:38px;padding:4px"></div>
      <div class="chips" style="margin-top:10px"><button class="chip add" data-a="note-custom">${icon('edit', 16)} ملاحظة مخصصة</button></div></div>

    ${notes.length ? `<div class="sec-title"><span>سجل الملاحظات (${notes.length})</span></div><div class="card">${notes.map(n => `<div class="note"><span class="dot ${n.type}"></span>
      <div class="grow"><div>${h(n.text)} <span class="pts ${n.type}">${fmtSigned(signedPts(n))}</span></div><div class="tiny muted">${dayName(n.date)} ${fmtD(n.date)}</div></div>
      ${s.phone ? `<button class="mini-btn wa" data-a="note-wa" data-nid="${n.id}" aria-label="إرسال لولي الأمر">${icon('wa', 16)}</button>` : ''}
      <button class="mini-btn" data-a="note-del" data-nid="${n.id}" aria-label="حذف">${icon('trash', 16)}</button></div>`).join('')}</div>` : ''}

    ${SCH() && acts.some(a => a.kind === 'ca') ? (() => { const ca = acts.filter(a => a.kind === 'ca'); const t = totalOf(ca, s.id); const mx = ca.reduce((n, a) => n + (Number(a.max) || 0), 0);
      return `<div class="card row" style="justify-content:space-between"><b>مجموع التقويم المستمر</b><span class="pts big zero">${fmtN(t.sum)} / ${fmtN(mx)}</span></div>`; })() : ''}
    ${acts.length ? `<div class="sec-title"><span>الدرجات</span></div><div class="acards">${acts.map((a, i) => { const v = cellView(a.grades[s.id]);
      const g = a.grades[s.id]; const mx = Number(a.max) || 0; const f = g && !g.s && g.v != null && mx ? g.v / mx : null; const win = f === 1;
      return `<div class="acard k${win ? 0 : i % 5 + 1}" data-a="cell" data-sid="${s.id}" data-aid="${a.id}" role="button" tabindex="0">${pic(picFor(a.name), 30)}<div class="grow"><div class="row"><b class="grow">${h(a.name)} <span class="muted tiny">${a.date ? fmtD(a.date) : ''}</span></b><span class="ac-v"><b class="${v.c}">${h(v.t) || '—'}</b><small>/ ${fmtN(mx)}</small></span></div><span class="pwrap">${bar(f || 0)}${win ? star(22) : ''}</span></div></div>`; }).join('')}</div>` : ''}

  </div></div>`;
}

// ---------- المتابعة ----------
function vRisk() {
  const r = S().risk || {}; const groups = classesNow().map(c => ({ c, list: riskOfClass(c) })).filter(g => g.list.length);
  return top({ title: 'طلاب يحتاجون متابعة', back: true }) + `<div class="page">
    <div class="card row"><div class="grow small">المعايير: غياب <b>${r.abs ?? 3}</b> أيام فأكثر، أو نسبة الدرجات المرصودة أقل من <b>${r.pct ?? 50}%</b></div><button class="btn sm sec" data-a="risk-edit">تعديل</button></div>
    ${groups.length ? groups.map(g => `<div class="sec-title"><span>${h(g.c.name)}</span><span class="pill">${g.list.length}</span></div>
      <div class="card tight list">${g.list.map(x => `<div class="item click" data-a="st-open" data-cid="${g.c.id}" data-sid="${x.s.id}">${avatar(x.s)}<div class="grow"><div class="name wrapname">${h(x.s.name)}</div>
      <div class="row wrap" style="gap:4px">${x.why.map(w => `<span class="pill ${w.c}">${h(w.t)}</span>`).join('')}</div></div>
      ${x.s.phone ? `<button class="mini-btn wa" data-a="risk-wa" data-cid="${g.c.id}" data-sid="${x.s.id}">${icon('wa', 18)}</button>` : ''}</div>`).join('')}</div>`).join('')
      : empty('sparkles', 'لا يوجد طلاب ضمن معايير المتابعة حالياً.')}</div>`;
}

// ---------- أعياد الميلاد ----------
function vBdays() {
  const all = studentsNow().map(x => ({ ...x, nb: nextBday(x.s.birth) }));
  const withB = all.filter(x => x.nb).sort((a, b) => a.nb.days - b.nb.days);
  const without = all.filter(x => !x.nb);
  let lastM = -1;
  return top({ title: 'أعياد الميلاد', sub: `التنبيه قبل ${S().bdayDays ?? 3} أيام`, back: true, right: `<button class="icon-btn" data-a="go" data-v="settings" aria-label="الإعدادات">${icon('gear')}</button>` }) +
  `<div class="page">${withB.length ? `<div class="card tight list">${withB.map(x => {
    const m = parseYmd(x.nb.date).getMonth(); const hdr = m !== lastM ? `<div class="item month">${MONTHS[m]}</div>` : ''; lastM = m;
    const soon = x.nb.days <= (S().bdayDays ?? 3);
    return hdr + `<div class="item click" data-a="st-open" data-cid="${x.c.id}" data-sid="${x.s.id}">${avatar(x.s)}<div class="grow"><div class="name wrapname">${h(x.s.name)}</div><div class="tiny muted">${h(x.c.name)} · ${fmtD(x.s.birth)} · يكمل ${x.nb.age} سنة</div></div>
      <span class="pill ${soon ? 'bd' : ''}">${daysText(x.nb.days)}</span></div>`;
  }).join('')}</div>` : empty('cake', 'لم تُسجَّل تواريخ ميلاد بعد. أضفها عند الاستيراد أو من ملف الطالب.')}
  ${without.length ? `<p class="muted small center">${without.length} طالب بدون تاريخ ميلاد</p>` : ''}</div>`;
}

// ---------- الإعدادات ----------
function vSettings() {
  const s = S(); const t = s.teacher || {}; const T = s.notes || { pos: [], imp: [] }; const wa = s.wa || {};
  const fld = (label, k, val, opt = {}) => `<div class="field"><label>${label}</label><input class="inp" data-ch="set" data-k="${k}" ${opt.num ? 'inputmode="numeric" data-num="1"' : ''} ${opt.dir ? `dir="${opt.dir}"` : ''} value="${h(val ?? '')}" placeholder="${h(opt.ph || '')}"></div>`;
  const area = (label, k, val) => `<div class="field"><label>${label}</label><textarea class="inp" style="min-height:96px" data-ch="set" data-k="${k}">${h(val || '')}</textarea></div>`;
  const tplList = type => `<div class="card tight list">${tplItems(type).map((x, i) => `<div class="item"><span class="g-ic ${type}">${icon(type === 'pos' ? 'thumb' : 'hand', 18)}</span><div class="grow">${h(x.t)}</div><span class="pts ${type}">${type === 'pos' ? '+' : '−'}${fmtN(x.p)}</span>
    <button class="mini-btn" data-a="tpl-edit" data-type="${type}" data-i="${i}" aria-label="تعديل">${icon('edit', 16)}</button><button class="mini-btn" data-a="tpl-del" data-type="${type}" data-i="${i}" aria-label="حذف">${icon('trash', 16)}</button></div>`).join('')}
    <button class="item click" style="width:100%;color:var(--pr-d);font-weight:700" data-a="tpl-add" data-type="${type}">${icon('plus', 18)} إضافة ملاحظة ${type === 'pos' ? 'إيجابية' : 'تحتاج تحسين'}</button></div>`;
  const anyClass = (y, tid) => Object.values(store.state.classes).some(c => c.y === y && (!tid || c.t === tid));
  return top({ title: 'الإعدادات', back: true }) + `<div class="page settings">
  ${SCH() ? accountSection() : `<div class="sec-title">بيانات المعلم</div><div class="card">${fld('اسم المعلم', 'teacher.name', t.name)}${fld('المدرسة', 'teacher.school', t.school)}${fld('المادة', 'teacher.subject', t.subject)}
    <div class="muted small">تظهر في رأس ملفات PDF وفي رسائل أولياء الأمور.</div></div>`}

  ${SCH() ? '' : `<div class="sec-title"><span>السنوات والفصول الدراسية</span><button class="btn sm sec" data-a="year-add">${icon('plus', 16)} سنة</button></div>`}
  ${(SCH() ? [] : s.years || []).map(y => `<div class="card tight list"><div class="item" style="background:var(--pr-xl)"><b class="grow">العام ${h(y.name)}</b>
     <button class="mini-btn" data-a="year-rename" data-y="${y.id}" aria-label="تعديل">${icon('edit', 16)}</button>
     <button class="mini-btn" data-a="year-del" data-y="${y.id}" aria-label="حذف" ${anyClass(y.id) ? 'style="opacity:.35"' : ''}>${icon('trash', 16)}</button></div>
     ${(y.terms || []).map(tm => { const cur = s.cur?.y === y.id && s.cur?.t === tm.id; return `<div class="item"><div class="grow">${h(tm.name)} ${cur ? '<span class="pill p">الحالي</span>' : ''}</div>
       ${cur ? '' : `<button class="btn sm sec" data-a="term-cur" data-y="${y.id}" data-t="${tm.id}">تفعيل</button>`}
       <button class="mini-btn" data-a="term-rename" data-y="${y.id}" data-t="${tm.id}" aria-label="تعديل">${icon('edit', 16)}</button>
       <button class="mini-btn" data-a="term-del" data-y="${y.id}" data-t="${tm.id}" aria-label="حذف" ${anyClass(y.id, tm.id) ? 'style="opacity:.35"' : ''}>${icon('trash', 16)}</button></div>`; }).join('')}
     <button class="item click" style="width:100%;color:var(--pr-d);font-weight:700" data-a="term-add" data-y="${y.id}">${icon('plus', 18)} إضافة فصل دراسي</button></div>`).join('')}

  <div class="sec-title">المظهر</div><div class="card"><div class="seg-tabs" style="margin:0">${[['light', 'نهاري'], ['dark', 'ليلي'], ['auto', 'حسب الجهاز']].map(([k, l]) => `<button class="${themeMode() === k ? 'on' : ''}" data-a="theme" data-k="${k}" aria-pressed="${themeMode() === k}">${l}</button>`).join('')}</div></div>

  <div class="sec-title">أعياد الميلاد</div><div class="card">${fld('التنبيه قبل عيد الميلاد بـ (عدد الأيام)', 'bdayDays', s.bdayDays ?? 3, { num: 1 })}
    <label class="check"><input type="checkbox" data-ch="bday-notify" ${s.bdayNotify ? 'checked' : ''}> إشعار على الجهاز مرة يومياً عند فتح التطبيق</label></div>

  <div class="sec-title">معايير الطلاب الذين يحتاجون متابعة</div><div class="card">${fld('عدد أيام الغياب (فأكثر)', 'risk.abs', s.risk?.abs ?? 3, { num: 1 })}${fld('نسبة الدرجات الأدنى (%)', 'risk.pct', s.risk?.pct ?? 50, { num: 1 })}
    <div class="muted small">ضع 0 لإيقاف أي معيار. النسبة تُحسب من الأنشطة المرصودة فقط.</div></div>

  <div class="sec-title" id="sec-notes">الملاحظات السريعة ونقاطها</div>
  <p class="small muted" style="margin:-4px 4px 8px">نقاط الملاحظة الإيجابية تُضاف إلى رصيد الطالب، ونقاط الملاحظة التي تحتاج تحسين تُخصم منه. تغيير النقاط هنا لا يغيّر الملاحظات المسجلة سابقاً.</p>
  <div class="small muted" style="margin:0 4px 6px">إيجابية</div>${tplList('pos')}
  <div class="small muted" style="margin:10px 4px 6px">تحتاج تحسين</div>${tplList('imp')}

  <div class="sec-title">رسائل واتساب لأولياء الأمور</div><div class="card">${fld('رمز الدولة', 'wa.cc', wa.cc || '968', { num: 1, dir: 'ltr' })}
    ${area('رسالة الغياب', 'wa.absent', wa.absent)}${area('رسالة التأخر', 'wa.late', wa.late)}${area('رسالة الملاحظة', 'wa.note', wa.note)}
    <div class="muted small">يمكن استخدام: {الطالب} {المعلم} {المادة} {المدرسة} {التاريخ} {اليوم} {الملاحظة}</div></div>

  <div class="sec-title">الأمان</div><div class="card">
    <div class="row"><div class="grow"><b>رمز قفل التطبيق</b><div class="muted small">${s.pin?.hash ? 'مفعّل' : 'غير مفعّل'} — يُطلب عند فتح التطبيق</div></div>
    ${s.pin?.hash ? '<button class="btn sm sec" data-a="pin-set">تغيير</button><button class="btn sm ghost" style="color:var(--a)" data-a="pin-del">إيقاف</button>' : '<button class="btn sm" data-a="pin-set">تفعيل</button>'}</div>
    ${s.pin?.hash ? `<div class="field" style="margin:12px 0 0"><label>القفل بعد الخروج من التطبيق بـ</label><select class="inp" data-ch="set" data-k="lockMin" data-num="1">
      ${[[0, 'فوراً'], [1, 'دقيقة'], [5, '5 دقائق'], [15, '15 دقيقة'], [60, 'ساعة']].map(([v, l]) => `<option value="${v}" ${Number(s.lockMin ?? 5) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}</div>

  ${SCH() ? publishSection() : ''}

  <div class="sec-title" id="sec-backup">النسخ الاحتياطي</div>${backupSection()}

  ${SCH() ? '' : `<div class="sec-title" style="color:var(--a)">البدء من جديد</div><div class="card" style="border:1.5px solid var(--a)">
    <p class="small" style="margin-top:0">عند الانتقال إلى مدرسة أخرى: يحذف <b>جميع</b> الصفوف والطلاب والحضور والدرجات والملاحظات والصور والإعدادات، ويبقى حسابك والنسخ الاحتياطية كما هي. تُحفظ نسخة تلقائياً قبل الحذف، فتستطيع التراجع من قسم النسخ الاحتياطي.</p>
    <div class="row"><button class="btn sec grow" data-a="cbk-save">${icon('cloud', 18)} حفظ نسخة أولاً</button><button class="btn danger grow" data-a="wipe-all">${icon('trash', 18)} حذف جميع البيانات</button></div></div>`}

  <div class="sec-title">الحساب والتطبيق</div><div class="card">
    <div class="row"><div class="grow"><b>${store.mode === 'demo' ? 'الوضع التجريبي' : h(store.username)}</b><div class="small">${syncBadge()}</div></div>
    <button class="btn sm sec" data-a="logout">${store.mode === 'demo' ? 'خروج' : 'تسجيل الخروج'}</button></div>
    <button class="btn sec block" style="margin-top:12px" data-a="install">${icon('mobile', 18)} تثبيت التطبيق على الجوال</button>
    <p class="muted tiny center" style="margin:10px 0 0">سجل الدرجات · الإصدار ${APP_VERSION}</p></div>
  </div>`;
}

// ---------- الحساب والنشر (وضع المدرسة) ----------
function untilText(m) {
  if (m.role === 'admin') return 'مدير النظام — بلا انتهاء';
  const u = m.until?.toDate ? m.until.toDate() : null;
  if (!u) return 'الدخول مفتوح بلا تاريخ انتهاء';
  const days = Math.ceil((u - Date.now()) / 86400000);
  return `ينتهي الدخول ${fmtD(ymd(u))}${days >= 0 && days <= 14 ? ` (بعد ${days} يوم)` : ''}`;
}
function accountSection() {
  const m = store.me || {}; const cls = classesNow();
  return `<div class="sec-title">حسابي</div><div class="card">
    <div class="row"><div class="grow"><b>${h(m.name || '')}</b><div class="small muted" dir="ltr" style="text-align:right">${h(m.username || store.username)}</div></div>
      <span class="pill ${m.role === 'admin' ? 'p' : ''}">${m.role === 'admin' ? 'مدير النظام' : 'معلم'}</span></div>
    <div class="small row" style="margin-top:8px;gap:6px">${icon('clock', 16)} ${untilText(m)}</div>
    <div class="small muted" style="margin-top:6px">${cls.length ? 'صفوفي: ' + cls.map(c => h(c.name)).join('، ') : 'لا توجد صفوف مسندة'}</div>
    <div class="small muted" style="margin-top:4px">المدرسة: ${h(S().teacher?.school || '')} · ${h(curTerm()?.name || '')}</div>
    <div class="row" style="margin-top:12px">${ADMIN() ? `<button class="btn grow" data-a="go" data-v="admin">${icon('school', 18)} إدارة المدرسة</button>` : ''}<button class="btn sec grow" data-a="pw-change">${icon('key', 18)} تغيير كلمة المرور</button></div>
    <button class="btn ghost sm block" style="margin-top:8px" data-a="migrate-now">${icon('refresh', 16)} نقل درجاتي السابقة إلى السجل المشترك</button></div>`;
}
function publishSection() {
  const P = SC.publisher;
  const st = P.status === 'error' ? `<span class="st-l a">${icon('alert', 18)} ${h(P.error)}</span>`
    : P.status === 'syncing' ? `<span class="st-l">${icon('refresh', 18)} جارٍ النشر…</span>`
    : P.status === 'ok' ? (() => { const d = new Date(P.last); return `<span class="st-l p">${icon('ok', 18)} البوابة محدّثة (${pad(d.getHours())}:${pad(d.getMinutes())})</span>`; })()
    : `<span class="st-l">${icon('hourglass', 18)} ينتظر تحميل البيانات</span>`;
  return `<div class="sec-title">بوابة الدرجات</div><div class="card">
    <p class="small muted" style="margin-top:0">درجات التقويم المستمر ومجموعها، والأنشطة الإضافية، والملاحظات السريعة (نصاً بلا نقاط) تُنشر تلقائياً في <a href="${PORTAL_URL}" target="_blank" rel="noopener">بوابة الدرجات</a>، في تبويب مادتك. يطّلع عليها الطالب وولي الأمر بالرقم السري نفسه لكل المواد. الحضور والغياب لا يُنشر.</p>
    <div class="row"><div class="grow small">${st}</div><button class="btn sm sec" data-a="pub-now">نشر الآن</button></div></div>`;
}
async function changePassword() {
  const r = await formBox({ title: 'تغيير كلمة المرور', fields: [
    { k: 'o', label: 'كلمة المرور الحالية', type: 'password', required: true },
    { k: 'a', label: 'كلمة المرور الجديدة (6 أحرف على الأقل)', type: 'password', required: true },
    { k: 'b', label: 'تأكيد كلمة المرور الجديدة', type: 'password', required: true }] });
  if (!r) return;
  if (r.a.length < 6) { toast('كلمة المرور قصيرة', { err: true }); return; }
  if (r.a !== r.b) { toast('كلمتا المرور غير متطابقتين', { err: true }); return; }
  try { await store.changePassword(r.o, r.a); toast('تم تغيير كلمة المرور'); }
  catch (e) { toast(AUTH_ERR[e.code] || 'تعذّر التغيير: ' + (e.code || e.message), { err: true }); }
}


// ============ إدارة المدرسة (مدير النظام) ============
const SD = () => store.school;
const setupNow = () => SD().setup || { classes: [], subjects: [], term: {} };
const studentsOfClass = cid => Object.entries(SD().students).map(([id, x]) => ({ id, ...x })).filter(x => x.classId === cid)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'ar'));
const staffList = () => Object.entries(SD().staff).map(([id, x]) => ({ id, ...x }))
  .sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || String(a.name).localeCompare(String(b.name), 'ar'));
const staffOf = id => SD().staff[id] ? { id, ...SD().staff[id] } : null;
const pairLabel = p => { const [c, x] = p.split('~'); const st = setupNow(); return `${st.classes.find(k => k.id === c)?.name || '?'} ${st.subjects.find(k => k.id === x)?.name || '?'}`; };
function staffState(m) {
  if (m.active !== true) return ['off', 'موقوف'];
  if (m.role !== 'admin' && m.until?.toDate && m.until.toDate() <= new Date()) return ['exp', 'انتهت المدة'];
  return ['on', 'نشط'];
}
// تنفيذ عملية مع نافذة انتظار ورسالة خطأ واضحة (يُرجع null عند الفشل)
async function run(label, fn, okMsg) {
  const m = label ? openModal({ title: label, body: '<div class="spinner" style="margin:20px auto"></div><p class="center muted">يرجى الانتظار…</p>' }) : null;
  const close = () => m ? new Promise(res => closeModalThen(res)) : Promise.resolve();
  try { const r = await fn(); await close(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, { ms: 3500 }); return r ?? true; }
  catch (e) { console.error(e); await close(); toast(AUTH_ERR[e.code] || e.message || 'تعذّرت العملية', { err: true, ms: 4500 }); return null; }
}

function vAdmin() {
  const at = view.at || 'classes';
  if (at === 'classes' && view.cls) return vAdminClass(view.cls);
  const tabs = [['classes', 'الصفوف والطلاب'], ['subjects', 'المواد والتقويم'], ['staff', 'المعلمون'], ['school', 'المدرسة']];
  const body = at === 'subjects' ? admSubjects() : at === 'staff' ? admStaff() : at === 'school' ? admSchool() : admClasses();
  return top({ title: 'إدارة المدرسة', sub: setupNow().school || SD().meta?.name || '', back: true }) +
    `<div class="page"><div class="seg-tabs adm">${tabs.map(([k, l]) => `<button class="${at === k ? 'on' : ''}" data-a="adm-tab" data-t="${k}">${l}</button>`).join('')}</div>${body}</div>`;
}
function admClasses() {
  const st = setupNow(); const staff = staffList();
  const rows = st.classes.map((c, i) => {
    const n = studentsOfClass(c.id).length;
    const t = staff.filter(m => (m.classes || []).includes(c.id)).length;
    return `<div class="item click" data-a="adm-cls" data-id="${c.id}"><span class="class-ic">${h(c.name.slice(0, 4))}</span>
      <div class="grow"><b>${h(c.name)}</b><div class="tiny muted">${n} طالب · ${t} معلم</div></div>
      <button class="mini-btn" data-a="adm-cls-move" data-id="${c.id}" data-d="-1" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="أعلى">${icon('up', 16)}</button>
      <button class="mini-btn" data-a="adm-cls-move" data-id="${c.id}" data-d="1" ${i === st.classes.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="أسفل">${icon('down', 16)}</button>
      <button class="mini-btn" data-a="adm-cls-rename" data-id="${c.id}" aria-label="تعديل">${icon('edit', 16)}</button>
      <button class="mini-btn" data-a="adm-cls-del" data-id="${c.id}" style="color:var(--a)" aria-label="حذف">${icon('trash', 16)}</button></div>`;
  }).join('');
  const total = Object.keys(SD().students).length;
  return `<p class="small muted">أنشئ صفوف المدرسة، ثم افتح كل صف لإدخال طلابه وصورهم. كل طالب يحصل على رقم سري واحد لكل المواد في البوابة.</p>
    <div class="card tight list">${rows || '<div class="item muted">لا توجد صفوف بعد</div>'}
    <button class="item click" style="width:100%;color:var(--pr-d);font-weight:700" data-a="adm-cls-add">${icon('plus', 18)} صف جديد</button></div>
    ${total ? `<div class="small muted" style="margin:4px 4px 8px">مجموع الطلاب: ${total} · بلا رقم ولي أمر: ${Object.values(SD().students).filter(s => !s.phone).length}</div>
    <div class="row wrap" style="gap:6px"><button class="btn sm sec" data-a="adm-cards" data-id="">${icon('print', 18)} بطاقات الدخول لكل الطلاب</button><button class="btn sm sec" data-a="adm-phones" data-id="">${icon('phone', 18)} أرقام أولياء الأمور</button></div>` : ''}`;
}
function vAdminClass(cid) {
  const c = setupNow().classes.find(x => x.id === cid);
  if (!c) { view.cls = null; return vAdmin(); }
  const list = studentsOfClass(cid);
  const teach = staffList().flatMap(m => (m.pairs || []).filter(p => p.startsWith(cid + '~')).map(p => `${setupNow().subjects.find(x => x.id === p.split('~')[1])?.name || ''}: ${m.name}`));
  return top({ title: `طلاب الصف ${c.name}`, sub: `${list.length} طالب`, back: true }) + `<div class="page">
    <div class="toolbar"><button class="btn sm" data-a="adm-st-add">${icon('plus', 18)} طالب</button><button class="btn sm sec" data-a="adm-st-import">${icon('imp', 18)} استيراد</button>
      <button class="btn sm sec" data-a="adm-st-az">${icon('az', 18)} ترتيب أبجدي</button><button class="btn sm sec" data-a="adm-cards" data-id="${cid}">${icon('print', 18)} بطاقات الدخول</button>
      <button class="btn sm sec" data-a="adm-reports">${icon('file', 18)} تقارير الطلاب</button>
      ${list.length ? `<button class="btn sm sec" data-a="adm-phones" data-id="${cid}">${icon('phone', 18)} أرقام أولياء الأمور</button>` : ''}</div>
    ${teach.length ? `<p class="tiny muted" style="margin:0 4px 8px">المعلمون: ${teach.map(h).join(' · ')}</p>` : '<p class="tiny muted" style="margin:0 4px 8px">لم يُسند هذا الصف لأي معلم بعد (من تبويب المعلمين).</p>'}
    ${list.length ? `<div class="card tight list">${list.map((x, i) => `<div class="item"><span class="idx">${i + 1}</span>
      <button class="avb" data-a="cam" data-sid="${x.id}" aria-label="صورة ${h(x.name)}">${avatar(x)}${photoOf(x.id) ? '' : `<span class="camdot">${icon('camera', 12)}</span>`}</button>
      <div class="grow"><div class="name wrapname">${h(x.name)}</div><div class="tiny muted">الرقم السري: <b dir="ltr" style="letter-spacing:1px">${h(SD().pins[x.id]?.pin || '—')}</b></div></div>
      <button class="mini-btn" data-a="adm-st-menu" data-sid="${x.id}" aria-label="خيارات ${h(x.name)}">${icon('more', 18)}</button></div>`).join('')}</div>`
    : empty('grad', 'لا يوجد طلاب في هذا الصف بعد.', `<button class="btn" data-a="adm-st-import">${icon('imp', 18)} استيراد الطلاب</button>`)}</div>`;
}
function admSubjects() {
  const subs = setupNow().subjects;
  return `<p class="small muted">لكل مادة أنشطة التقويم المستمر الخاصة بها (مجموعها 60). يرصد المعلم الدرجات فيها ولا يستطيع تغيير أسمائها أو درجاتها، ويضيف ما يشاء في الأنشطة الإضافية.</p>
    <div class="cards">${subs.map((x, i) => { const tot = (x.ca || []).reduce((n, a) => n + (Number(a.max) || 0), 0);
      return `<div class="card"><div class="row sub-h"><b class="grow" style="font-size:1.05rem">${h(x.name)}</b>
        <span class="pill ${tot === 60 ? 'p' : 'l'}">${fmtN(tot)} / 60</span>
        <button class="mini-btn" data-a="adm-sub-move" data-id="${x.id}" data-d="-1" aria-label="أعلى" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>${icon('up', 16)}</button>
        <button class="mini-btn" data-a="adm-sub-move" data-id="${x.id}" data-d="1" aria-label="أسفل" ${i === subs.length - 1 ? 'disabled style="opacity:.3"' : ''}>${icon('down', 16)}</button>
        <button class="mini-btn" data-a="adm-sub-edit" data-id="${x.id}" aria-label="تعديل">${icon('edit', 16)}</button>
        <button class="mini-btn" data-a="adm-sub-del" data-id="${x.id}" style="color:var(--a)" aria-label="حذف">${icon('trash', 16)}</button></div>
        <div class="tags" style="margin-top:8px">${(x.ca || []).map(a => `<span class="tag">${h(a.name)} <b>${fmtN(a.max)}</b></span>`).join('') || '<span class="muted small">لا توجد أنشطة تقويم بعد</span>'}</div></div>`; }).join('')}</div>
    <button class="btn block" data-a="adm-sub-edit" data-id="">${icon('plus', 18)} مادة جديدة</button>`;
}
// إسنادات المعلم مجمّعة حسب المادة: «اللغة العربية: 7/1 · 7/2 · 7/3»
function pairsSummary(pairs) {
  if (!pairs.length) return '<div class="small muted" style="margin-top:6px">لا توجد صفوف مسندة</div>';
  const st = setupNow(); const by = new Map();
  for (const p of pairs) {
    const [c, x] = p.split('~'); const ci = st.classes.findIndex(k => k.id === c), xi = st.subjects.findIndex(k => k.id === x);
    if (ci < 0 || xi < 0) continue;
    if (!by.has(xi)) by.set(xi, []); by.get(xi).push(ci);
  }
  return `<div class="assign">${[...by.entries()].sort((a, b) => a[0] - b[0]).map(([xi, cis]) =>
    `<div><b>${h(st.subjects[xi].name)}:</b> <span>${cis.sort((a, b) => a - b).map(ci => `<span class="tag">${h(st.classes[ci].name)}</span>`).join(' ')}</span></div>`).join('')}</div>`;
}
function admStaff() {
  const list = staffList();
  return `<p class="small muted">كل معلم يدخل باسم مستخدم وكلمة مرور خاصة، ويرى الصفوف والمواد المسندة إليه فقط. بعد تاريخ الانتهاء تُقفل كل صلاحياته حتى تمددها.</p>
    <div class="cards">${list.map(m => { const [k, l] = staffState(m);
      return `<div class="card"><div class="row"><div class="grow"><b>${h(m.name)}</b> <span class="tiny muted" dir="ltr">${h(m.username)}</span>
          <div class="tiny muted">${untilText(m)}</div></div>
        <span class="pill ${k === 'on' ? 'p' : 'a'}">${l}</span>${m.role === 'admin' ? '<span class="pill">مدير</span>' : ''}</div>
        ${pairsSummary(m.pairs || [])}
        <div class="row wrap" style="margin-top:10px;gap:6px">
          <button class="btn sm" data-a="adm-staff-edit" data-id="${m.id}">${icon('edit', 16)} الصفوف والمدة</button>
          <button class="btn sm sec" data-a="adm-staff-show" data-id="${m.id}">${icon('eye', 16)} بيانات الدخول</button>
          <button class="btn sm sec" data-a="adm-staff-pw" data-id="${m.id}">${icon('key', 16)} كلمة مرور جديدة</button>
          ${m.id === store.uid ? '' : `<button class="btn sm sec" data-a="adm-staff-toggle" data-id="${m.id}">${m.active === true ? icon('pause', 16) + ' إيقاف' : icon('play', 16) + ' تفعيل'}</button>
          <button class="btn sm ghost" style="color:var(--a)" data-a="adm-staff-del" data-id="${m.id}" aria-label="حذف الحساب">${icon('trash', 16)}</button>`}</div></div>`; }).join('')}</div>
    <button class="btn block" data-a="adm-staff-edit" data-id="">${icon('plus', 18)} حساب معلم جديد</button>`;
}
function admSchool() {
  const st = setupNow();
  return `<div class="card"><div class="field"><label>اسم المدرسة</label><input class="inp" id="sc-name" value="${h(st.school || SD().meta?.name || '')}"></div>
    <div class="field"><label>العام الدراسي</label><input class="inp" id="sc-year" value="${h(st.year || '')}"></div>
    <div class="field"><label>اسم الفصل الدراسي الحالي</label><input class="inp" id="sc-term" value="${h(st.term?.name || '')}"></div>
    <button class="btn block" data-a="adm-school-save">حفظ</button></div>
  <div class="sec-title">بدء فصل دراسي جديد</div><div class="card">
    <p class="small muted" style="margin-top:0">يبدأ كل المعلمين صفحة جديدة: درجات تقويم مستمر وأنشطة إضافية فارغة، وتعرض البوابة الفصل الجديد. الطلاب والأرقام السرية والحسابات تبقى كما هي، ودرجات الفصل السابق تبقى محفوظة.</p>
    <button class="btn sec block" data-a="adm-term-new">${icon('calendar', 18)} بدء فصل دراسي جديد</button></div>
  <div class="sec-title">البوابة</div><div class="card">
    <p class="small" style="margin-top:0">رابط أولياء الأمور: <a href="${PORTAL_URL}" target="_blank" rel="noopener" dir="ltr">${PORTAL_URL}</a></p>
    <div class="row wrap" style="gap:6px"><button class="btn sm sec" data-a="adm-cards" data-id="">${icon('print', 18)} بطاقات الدخول</button><button class="btn sm sec" data-a="adm-repair">${icon('wrench', 18)} إصلاح صفحات الطلاب</button></div></div>
  <div class="sec-title">الدرجات المرصودة قبل السجل المشترك</div><div class="card">
    <p class="small muted" style="margin-top:0">تُنقل تلقائياً عند أول دخول لكل حساب. هذا الزر يعيد نقل ما في حسابك أنت يدوياً دون الكتابة فوق أي درجة موجودة. يضغطه كل معلم من حسابه عند الحاجة (من الإعدادات).</p>
    <button class="btn sec block" data-a="migrate-now">${icon('refresh', 16)} نقل درجاتي السابقة إلى السجل المشترك</button></div>
  <div class="sec-title">نسخة من بيانات المدرسة</div><div class="card">
    <p class="small muted" style="margin-top:0">الصفوف والمواد والطلاب والأرقام السرية والحسابات في ملف واحد. (درجات كل معلم محفوظة في حسابه ونسخه الاحتياطية.)</p>
    <button class="btn sec block" data-a="adm-dump">${icon('download', 18)} تنزيل نسخة</button></div>`;
}

// ---------- محررات مدير النظام ----------
async function admStudentForm(sid, cid) {
  const x = sid ? SD().students[sid] : null;
  const r = await formBox({ title: x ? 'تعديل بيانات الطالب' : 'إضافة طالب', fields: [
    { k: 'name', label: 'اسم الطالب', value: x?.name, required: true },
    { k: 'classId', label: 'الصف', type: 'select', value: x?.classId || cid, options: setupNow().classes.map(c => ({ v: c.id, l: c.name })) },
    { k: 'birth', label: 'تاريخ الميلاد', type: 'date', value: x?.birth },
    { k: 'phone', label: 'هاتف ولي الأمر', type: 'tel', inputmode: 'tel', value: x?.phone, placeholder: '9xxxxxxx' },
    { k: 'info', label: 'ملاحظات عامة (اختياري)', type: 'textarea', value: x?.info }] });
  if (!r) return;
  const data = { name: r.name, classId: r.classId, birth: r.birth || '', phone: normDigits(r.phone).replace(/[^\d+]/g, ''), info: r.info || '' };
  if (x) await run('جارٍ الحفظ', () => SC.updateStudent(sid, data), 'تم الحفظ');
  else await run('جارٍ الإضافة', () => SC.addStudents(r.classId, [data]), res => res.dup ? 'الطالب موجود بالاسم نفسه في الصف' : 'تمت إضافة الطالب');
}
function subjectEditor(id) {
  const cur = id ? setupNow().subjects.find(x => x.id === id) : null;
  let rows = (cur?.ca || []).map(a => ({ ...a }));
  if (!rows.length) rows = [{ name: 'اختبار قصير 1', max: 10 }, { name: 'اختبار قصير 2', max: 10 }, { name: 'الواجبات والمشاركة', max: 10 }, { name: 'المشروع', max: 10 }, { name: 'الاختبار الشفهي', max: 10 }, { name: 'اختبار نهاية الوحدة', max: 10 }];
  openModal({
    title: cur ? `تعديل مادة ${cur.name}` : 'مادة جديدة',
    body: `<div class="field"><label>اسم المادة</label><input class="inp" id="sb-name" value="${h(cur?.name || '')}" placeholder="مثال: اللغة الإنجليزية"></div>
      <div class="row" style="justify-content:space-between"><b class="small">أنشطة التقويم المستمر</b><span id="sb-tot" class="pill"></span></div>
      <div id="sb-rows"></div><button class="btn sm sec" id="sb-add" style="margin-top:6px">${icon('plus', 16)} نشاط</button>
      <p class="tiny muted">تغيير اسم نشاط أو درجته لا يحذف الدرجات المرصودة. حذف نشاط يخفي درجاته من السجل والبوابة.</p>`,
    foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn" id="sb-save">حفظ</button>`,
    onMount: el => {
      const box = el.querySelector('#sb-rows'), tot = el.querySelector('#sb-tot');
      const read = () => { rows = [...box.querySelectorAll('.sb-r')].map((r, i) => ({ ...rows[i], name: r.querySelector('.n').value, max: num(r.querySelector('.m').value) ?? 0 })); };
      const total = () => { const t = rows.reduce((n, a) => n + (Number(a.max) || 0), 0); tot.textContent = `المجموع ${fmtN(t)} / 60`; tot.className = 'pill ' + (t === 60 ? 'p' : 'l'); };
      const draw = () => {
        box.innerHTML = rows.map((a, i) => `<div class="row sb-r" style="gap:6px;margin-bottom:6px"><input class="inp grow n" value="${h(a.name)}" placeholder="اسم النشاط">
          <input class="inp m" value="${h(fmtN(a.max))}" inputmode="decimal" style="width:70px;text-align:center"><button class="mini-btn" data-rm="${i}" style="color:var(--a)">${icon('trash', 16)}</button></div>`).join('');
        box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { read(); rows.splice(+b.dataset.rm, 1); draw(); });
        box.querySelectorAll('input').forEach(i => i.oninput = () => { read(); total(); });
        total();
      };
      draw();
      el.querySelector('#sb-add').onclick = () => { read(); rows.push({ name: '', max: 10 }); draw(); box.querySelector('.sb-r:last-child .n')?.focus(); };
      el.querySelector('#sb-save').onclick = async () => {
        read(); const name = el.querySelector('#sb-name').value.trim();
        if (!name) { toast('اكتب اسم المادة', { err: true }); return; }
        const ca = rows.filter(a => String(a.name).trim());
        if (ca.some(a => !(Number(a.max) > 0))) { toast('الدرجة العظمى لكل نشاط يجب أن تكون أكبر من صفر', { err: true }); return; }
        const t = ca.reduce((n, a) => n + Number(a.max), 0);
        if (t !== 60 && !await confirmBox({ title: 'المجموع ليس 60', msg: `مجموع أنشطة التقويم المستمر ${fmtN(t)}. هل تريد الحفظ هكذا؟`, ok: 'حفظ' })) return;
        const ok = await run('جارٍ الحفظ', () => SC.saveSubject({ id: cur?.id, name, ca }), 'تم حفظ المادة');
        if (ok) closeModal();
      };
    }
  });
}
function staffEditor(id) {
  const m = id ? SD().staff[id] : null; const st = setupNow();
  const others = {}; staffList().forEach(o => { if (o.id !== id) (o.pairs || []).forEach(p => (others[p] = others[p] || []).push(o.name)); });
  const sel = new Set(m?.pairs || []);
  const until = m?.until?.toDate ? ymd(m.until.toDate()) : (m ? '' : addDays(today(), 120));
  openModal({
    title: m ? `حساب ${m.name}` : 'حساب معلم جديد',
    body: `<div class="field"><label>اسم المعلم</label><input class="inp" id="sf-name" value="${h(m?.name || '')}"></div>
      ${m ? '' : `<div class="field"><label>اسم المستخدم (بالإنجليزية، للدخول)</label><input class="inp" id="sf-user" dir="ltr" autocapitalize="none" placeholder="ahmed"></div>
      <div class="field"><label>كلمة المرور (6 أحرف على الأقل)</label><input class="inp" id="sf-pass" dir="ltr" value="${Math.random().toString(36).slice(2, 8)}"><div class="hint">أعطها للمعلم، ويستطيع تغييرها من إعداداته.</div></div>`}
      <div class="field"><label>نوع الحساب</label><select class="inp" id="sf-role" ${m && id === store.uid ? 'disabled' : ''}><option value="teacher" ${m?.role !== 'admin' ? 'selected' : ''}>معلم</option><option value="admin" ${m?.role === 'admin' ? 'selected' : ''}>مدير النظام (صلاحيات كاملة)</option></select></div>
      <div class="field" id="sf-until-f"><label>آخر يوم للدخول</label><input class="inp" type="date" id="sf-until" value="${h(until)}">
        <div class="row wrap" style="gap:4px;margin-top:6px">${[[7, 'أسبوع'], [30, 'شهر'], [120, 'فصل'], [300, 'سنة']].map(([d, l]) => `<button type="button" class="btn sm ghost" data-add="${d}">+${l}</button>`).join('')}<button type="button" class="btn sm ghost" data-add="0">بلا انتهاء</button></div>
        <div class="hint">بعد هذا اليوم تُقفل كل صلاحيات المعلم في التطبيق حتى تمددها.</div></div>
      <div class="field"><label>الصفوف والمواد التي يدرّسها</label>
        ${st.classes.length && st.subjects.length ? `<div style="overflow:auto"><table class="preview"><thead><tr><th></th>${st.subjects.map(x => `<th>${h(x.name)}</th>`).join('')}</tr></thead><tbody>
        ${st.classes.map(c => `<tr><th>${h(c.name)}</th>${st.subjects.map(x => { const p = pairId(c.id, x.id); const o = others[p];
          return `<td style="text-align:center"><input type="checkbox" class="sf-p" value="${p}" ${sel.has(p) ? 'checked' : ''}>${o ? `<div class="tiny muted">${h(o.join('، '))}</div>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`
        : '<p class="small muted">أنشئ الصفوف والمواد أولاً.</p>'}</div>`,
    foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn" id="sf-save">${m ? 'حفظ' : 'إنشاء الحساب'}</button>`,
    onMount: el => {
      const u = el.querySelector('#sf-until'), role = el.querySelector('#sf-role'), uf = el.querySelector('#sf-until-f');
      const syncRole = () => uf.classList.toggle('hidden', role.value === 'admin'); role.onchange = syncRole; syncRole();
      el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const d = +b.dataset.add; u.value = d ? addDays(u.value && u.value > today() ? u.value : today(), d) : ''; });
      el.querySelector('#sf-save').onclick = async () => {
        const name = el.querySelector('#sf-name').value.trim(); if (!name) { toast('اكتب اسم المعلم', { err: true }); return; }
        const pairs = [...el.querySelectorAll('.sf-p:checked')].map(i => i.value);
        const data = { name, role: role.value, until: role.value === 'admin' ? '' : u.value, pairs };
        let ok;
        if (m) ok = await run('جارٍ الحفظ', () => SC.updateStaff(id, data), 'تم الحفظ');
        else {
          const user = el.querySelector('#sf-user').value.trim().toLowerCase(), pass = el.querySelector('#sf-pass').value.trim();
          ok = await run('جارٍ إنشاء الحساب', () => SC.createStaff({ ...data, username: user, pass }));
          if (ok) { closeModal(); setTimeout(() => credsBox(name, user, pass), 300); return; }
        }
        if (ok) closeModal();
      };
    }
  });
}
function credsBox(name, user, pass, note = '') {
  const text = `السلام عليكم ${name}\nبيانات دخولك إلى سجل الدرجات:\nالرابط: ${location.origin + location.pathname}\nاسم المستخدم: ${user}\nكلمة المرور: ${pass}`;
  openModal({ title: 'بيانات الدخول', body: `<p class="small">${note ? h(note) + '. ' : ''}أرسلها للمعلم، ويمكنك الرجوع إليها لاحقاً من «بيانات الدخول».</p><pre style="white-space:pre-wrap;background:var(--card2);padding:12px;border-radius:12px;direction:rtl">${h(text)}</pre>`,
    foot: `<button class="btn sec" data-copy>نسخ</button><a class="btn"  target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">واتساب</a>`,
    onMount: el => el.querySelector('[data-copy]').onclick = () => { navigator.clipboard?.writeText(text); toast('تم النسخ'); } });
}
function printCards(cid) {
  const st = setupNow(); const school = st.school || SD().meta?.name || '';
  const classes = cid ? st.classes.filter(c => c.id === cid) : st.classes;
  const cards = classes.flatMap(c => studentsOfClass(c.id).map(x => ({ x, c }))).filter(o => SD().pins[o.x.id]);
  if (!cards.length) { toast('لا يوجد طلاب', { err: true }); return; }
  const w = window.open('', '_blank'); if (!w) { toast('اسمح بالنوافذ المنبثقة للطباعة', { err: true }); return; }
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>بطاقات الدخول</title><style>
    body{font-family:Tajawal,Arial,sans-serif;margin:10px}.g{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .c{border:1.5px dashed #888;border-radius:10px;padding:10px 12px;break-inside:avoid;font-size:13px}.c b.p{font-size:22px;letter-spacing:3px;font-family:monospace}
    .s{color:#555;font-size:11px}.n{font-size:15px;font-weight:700;margin:4px 0}@media print{button{display:none}}</style></head><body>
    <button onclick="print()" style="margin-bottom:10px;padding:8px 16px">طباعة</button><div class="g">${cards.map(({ x, c }) => `<div class="c"><div class="s">${h(school)} — بوابة الدرجات</div>
    <div class="n">${h(x.name)}</div><div>الصف: ${h(c.name)}</div><div>الرقم السري: <b class="p">${h(SD().pins[x.id].pin)}</b></div>
    <div class="s" dir="ltr" style="text-align:right">${PORTAL_URL}</div></div>`).join('')}</div></body></html>`);
  w.document.close();
}

// ---------- تقرير الطالب الشامل (كل المواد) — لمدير النظام ----------
// يُبنى من صفحات المواد المنشورة في البوابة، فيطابق ما يراه ولي الأمر
const RPT_ST = { A: ['غائب', 'ga'], L: ['متأخر', 'gl'], E: ['لا يستحق', 'ge'] };
async function loadStudentSubjects(sid) {
  const { fsM, db } = store.fb(); const term = store.term().id;
  const snap = await fsM.getDocs(fsM.collection(db, 'pub', sid, 'subj'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !x.term || x.term === term)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.subject).localeCompare(String(b.subject), 'ar'));
}
function rptCell(x) {
  if (x.s) { const [t, c] = RPT_ST[x.s] || [x.s, '']; return `<td class="${c}">${t}</td>`; }
  return `<td>${x.v == null ? '—' : fmtN(x.v)}</td>`;
}
function studentReportHtml(sid, subs) {
  const st = setupNow(); const x = SD().students[sid];
  const cls = st.classes.find(c => c.id === x.classId)?.name || '';
  const photo = SD().photos[sid]?.d;
  const head = pdfHeader({ school: st.school || SD().meta?.name || '' }, 'تقرير الطالب الشامل', { sub: x.name, year: st.year, term: st.term?.name });
  const info = `<table class="kv"><tr>${photo ? `<td rowspan="2" style="width:70px;background:#fff;padding:3px"><img src="${photo}" style="width:62px;height:62px;border-radius:50%;object-fit:cover"></td>` : ''}
    <td>اسم الطالب</td><td>${h(x.name)}</td><td>الصف</td><td>${h(cls)}</td></tr>
    <tr><td>عدد المواد</td><td>${subs.length}</td><td>هاتف ولي الأمر</td><td dir="ltr">${h(x.phone || '—')}</td></tr></table>`;
  if (!subs.length) return head + info + '<p style="text-align:center;color:#666;margin:30px 0">لم تُرصد درجات لهذا الطالب بعد.</p>';
  const summary = `<h4>ملخص التقويم المستمر</h4><table><thead><tr><th>المادة</th><th>المعلم</th><th>المرصود</th><th>المجموع</th></tr></thead><tbody>
    ${subs.map(m => { const n = (m.ca || []).filter(a => a.v != null || a.s).length;
      return `<tr><td class="w">${h(m.subject)}</td><td class="w">${h(m.teacher || '')}</td><td>${n} من ${(m.ca || []).length}</td><td class="tot">${m.caGraded ? fmtN(m.caTotal) : '—'} / ${fmtN(m.caMax)}</td></tr>`; }).join('')}</tbody></table>`;
  // كل مادة: جدولان عموديان متجاوران (لا يتجاوزان عرض الصفحة مهما كثرت الأنشطة)
  const vt = (title, list, total) => `<table><thead><tr><th>${title}</th><th style="width:22%">الدرجة</th><th style="width:15%">من</th></tr></thead><tbody>
    ${list.map(a => `<tr><td class="w">${h(a.n)}</td>${rptCell(a)}<td>${fmtN(a.max)}</td></tr>`).join('')}${total || ''}</tbody></table>`;
  const detail = subs.map(m => {
    const notes = new Map();
    for (const n of m.notes || []) { const k = n.t + '|' + n.x; const g = notes.get(k) || { t: n.t, x: n.x, c: 0 }; g.c++; notes.set(k, g); }
    const ca = (m.ca || []).length ? vt('التقويم المستمر', m.ca, `<tr class="tot"><td class="w">المجموع</td><td>${m.caGraded ? fmtN(m.caTotal) : '—'}</td><td>${fmtN(m.caMax)}</td></tr>`) : '';
    const ex = (m.ex || []).length ? vt('الأنشطة الإضافية', m.ex) : '';
    return `<div style="page-break-inside:avoid"><h4>${h(m.subject)}${m.teacher ? ` <span style="color:#555;font-weight:400;font-size:11px">— المعلم: ${h(m.teacher)}</span>` : ''}</h4>
      <div class="cols">${ca}${ex}</div>
      ${notes.size ? `<div style="font-size:11px;margin:-2px 0 6px"><b>الملاحظات:</b> ${[...notes.values()].map(n => `${n.t === 'imp' ? '✋' : '👍'} ${h(n.x)}${n.c > 1 ? ` (×${n.c})` : ''}`).join(' · ')}</div>` : ''}</div>`;
  }).join('');
  return head + info + summary + detail +
    `<div class="legend"><span>الغياب والتأخر و«لا يستحق» تُحسب صفراً في المجموع</span></div>
    <div class="sign"><div>مربي الصف: ....................</div><div>مدير المدرسة: ....................</div><div>ولي الأمر: ....................</div></div>`;
}
async function studentReports(sids, filename) {
  sids = sids.filter(id => SD().students[id]);
  if (!sids.length) { toast('لا يوجد طلاب', { err: true }); return; }
  const f = await withBusy(sids.length > 1 ? `جارٍ إعداد ${sids.length} تقريراً` : 'جارٍ إعداد التقرير', async say => {
    const parts = await Promise.all(sids.map(async sid => studentReportHtml(sid, await loadStudentSubjects(sid))));
    return makePdf(parts, safeName(filename) + '.pdf', { onProgress: (i, n) => { if (n > 1) say(`التقرير ${i} من ${n}…`); } });
  });
  if (f) fileReady(f);
}
const ADM = {
  'adm-tab': el => setView({ at: el.dataset.t, cls: null }),
  'adm-cls': el => nav({ name: 'admin', at: 'classes', cls: el.dataset.id }),
  'adm-cls-open': () => { const c = getClass(CID()); if (c?.school) nav({ name: 'admin', at: 'classes', cls: c.school.classId }); },
  'adm-cls-add': async () => { const r = await formBox({ title: 'صف جديد', fields: [{ k: 'name', label: 'اسم الصف', placeholder: 'مثال: 7/1', required: true }] }); if (r) run('جارٍ الحفظ', () => SC.addClass(r.name), 'تمت إضافة الصف'); },
  'adm-cls-rename': async el => { const c = setupNow().classes.find(x => x.id === el.dataset.id); const r = await formBox({ title: 'تعديل اسم الصف', fields: [{ k: 'name', label: 'اسم الصف', value: c.name, required: true }] }); if (r) run('جارٍ الحفظ', () => SC.renameClass(c.id, r.name), 'تم الحفظ'); },
  'adm-cls-move': el => run('', () => SC.moveClass(el.dataset.id, +el.dataset.d)),
  'adm-cls-del': async el => { const c = setupNow().classes.find(x => x.id === el.dataset.id);
    if (await confirmBox({ title: 'حذف الصف', msg: `حذف الصف <b>${h(c.name)}</b>؟ يجب أن يكون بلا طلاب، ويُلغى إسناده للمعلمين.`, ok: 'حذف', danger: true })) run('جارٍ الحذف', () => SC.deleteClass(c.id), 'تم حذف الصف'); },
  'adm-st-add': () => admStudentForm(null, view.cls),
  'adm-st-edit': el => admStudentForm(el.dataset.sid, view.cls),
  'adm-st-import': () => { const cid = view.cls; openImport(cid, list => run('جارٍ إضافة الطلاب', () => SC.addStudents(cid, list), r => `تمت إضافة الطلاب: ${r.added}${r.dup ? ` — تم تجاهل المكرر: ${r.dup}` : ''}`)); },
  'adm-phones': el => openPhones(el.dataset.id || null),
  'adm-st-az': async () => { const list = studentsOfClass(view.cls).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    if (await confirmBox({ title: 'ترتيب أبجدي', msg: 'ترتيب طلاب الصف أبجدياً؟ يظهر الترتيب نفسه عند كل المعلمين.', ok: 'ترتيب' })) run('جارٍ الترتيب', () => SC.reorderStudents(view.cls, list.map(x => x.id))); },
  'adm-st-move': el => { const list = studentsOfClass(view.cls).map(x => x.id); const i = list.indexOf(el.dataset.sid), j = i + +el.dataset.d;
    if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; run('', () => SC.reorderStudents(view.cls, list)); },
  'adm-st-menu': el => { const sid = el.dataset.sid; const x = SD().students[sid]; const fake = { dataset: { sid } };
    menu(x.name, [
      { ic: 'edit', t: 'تعديل البيانات أو نقله لصف آخر', fn: () => admStudentForm(sid, view.cls) },
      { ic: 'print', t: 'تقرير الطالب الشامل (كل المواد)', fn: () => studentReports([sid], `تقرير ${x.name}`) },
      { ic: 'camera', t: 'الصورة', fn: () => { view.sid = sid; A.photo(); } },
      { ic: 'refresh', t: 'رقم سري جديد', fn: () => ADM['adm-pin'](fake) },
      { ic: 'up', t: 'تحريك لأعلى', fn: () => ADM['adm-st-move']({ dataset: { sid, d: '-1' } }) },
      { ic: 'down', t: 'تحريك لأسفل', fn: () => ADM['adm-st-move']({ dataset: { sid, d: '1' } }) },
      { ic: 'trash', t: 'حذف الطالب', danger: true, fn: () => ADM['adm-st-del'](fake) }], `الرقم السري: <b dir="ltr">${h(SD().pins[sid]?.pin || '—')}</b>`); },
  'adm-st-report': el => studentReports([el.dataset.sid], `تقرير ${SD().students[el.dataset.sid]?.name || ''}`),
  'adm-st-del': async el => { const x = SD().students[el.dataset.sid];
    if (await confirmBox({ title: 'حذف طالب', msg: `حذف <b>${h(x.name)}</b> من المدرسة؟ يُحذف من سجلات كل المعلمين ومن البوابة، ويتوقف رقمه السري.`, ok: 'حذف', danger: true })) run('جارٍ الحذف', () => SC.deleteStudent(el.dataset.sid), 'تم حذف الطالب'); },
  'adm-pin': async el => { const x = SD().students[el.dataset.sid];
    if (await confirmBox({ title: 'رقم سري جديد', msg: `إصدار رقم سري جديد لـ <b>${h(x.name)}</b>؟ يتوقف الرقم القديم فوراً.`, ok: 'إصدار' })) run('جارٍ الإصدار', () => SC.regenPin(el.dataset.sid), pin => `الرقم السري الجديد: ${pin}`); },
  'adm-cards': el => printCards(el.dataset.id || null),
  'adm-reports': () => { const c = setupNow().classes.find(x => x.id === view.cls); const list = studentsOfClass(view.cls);
    menu('تقارير الطلاب الشاملة', [
      { ic: 'copy', t: `كل طلاب الصف ${c?.name || ''} في ملف واحد (${list.length})`, fn: () => studentReports(list.map(x => x.id), `تقارير الصف ${c?.name || ''}`) },
      ...list.map(x => ({ ic: 'print', t: x.name, fn: () => studentReports([x.id], `تقرير ${x.name}`) }))],
      'كل تقرير يشمل جميع المواد: التقويم المستمر ومجموعه، والأنشطة الإضافية، والملاحظات'); },
  'adm-sub-edit': el => subjectEditor(el.dataset.id || null),
  'adm-sub-move': el => run('', () => SC.moveSubject(el.dataset.id, +el.dataset.d)),
  'adm-sub-del': async el => { const x = setupNow().subjects.find(k => k.id === el.dataset.id);
    if (await confirmBox({ title: 'حذف المادة', msg: `حذف مادة <b>${h(x.name)}</b>؟ يُلغى إسنادها للمعلمين وتختفي أنشطة تقويمها من سجلاتهم.`, ok: 'حذف', danger: true })) run('جارٍ الحذف', () => SC.deleteSubject(x.id), 'تم حذف المادة'); },
  'adm-staff-edit': el => staffEditor(el.dataset.id || null),
  'adm-staff-pw': async el => { const m = staffOf(el.dataset.id);
    const r = await formBox({ title: `كلمة مرور جديدة — ${m.name}`, fields: [{ k: 'p', label: 'كلمة المرور الجديدة', value: Math.random().toString(36).slice(2, 8), required: true }], extra: '<p class="tiny muted">يبقى اسم المستخدم كما هو وتبقى كل بيانات المعلم، وتتوقف كلمة المرور القديمة.</p>' });
    if (r && await run('جارٍ التغيير', () => SC.resetPassword(m.id, r.p))) credsBox(m.name, m.username, r.p); },
  'adm-staff-show': async el => {
    const m = staffOf(el.dataset.id);
    const c = await run('جارٍ التحميل', () => SC.getCred(m.id));
    if (c === null) return; // تعذّر التحميل (ظهرت رسالة الخطأ)
    if (c === true || !c.pass) {
      const ok = await confirmBox({ title: 'كلمة المرور غير محفوظة', msg: `لم تُحفظ كلمة مرور <b>${h(m.name)}</b> (الحساب أُنشئ قبل إضافة هذه الخاصية). هل تريد تعيين كلمة مرور جديدة الآن؟`, ok: 'تعيين كلمة جديدة' });
      if (ok) ADM['adm-staff-pw'](el); return;
    }
    credsBox(m.name, m.username, c.pass, `${c.by === 'self' ? 'غيّرها المعلم بنفسه' : 'عيّنها مدير النظام'} — ${fmtD(ymd(new Date(c.at)))}`);
  },
  'adm-staff-toggle': el => { const m = staffOf(el.dataset.id); run('جارٍ الحفظ', () => SC.updateStaff(m.id, { active: m.active !== true }), m.active === true ? 'تم إيقاف الحساب' : 'تم تفعيل الحساب'); },
  'adm-staff-del': async el => { const m = staffOf(el.dataset.id);
    if (await confirmBox({ title: 'حذف الحساب', msg: `حذف حساب <b>${h(m.name)}</b>؟ لن يستطيع الدخول. (للإيقاف المؤقت استخدم «إيقاف» بدلاً من ذلك.)`, ok: 'حذف', danger: true })) run('جارٍ الحذف', () => SC.deleteStaff(m.id), 'تم حذف الحساب'); },
  'adm-school-save': () => { const st = setupNow();
    run('جارٍ الحفظ', () => SC.saveSetup({ school: $('#sc-name').value.trim(), year: $('#sc-year').value.trim(), term: { ...st.term, name: $('#sc-term').value.trim() } }), 'تم الحفظ'); },
  'adm-term-new': async () => { const r = await formBox({ title: 'بدء فصل دراسي جديد', submit: 'بدء', danger: true, fields: [{ k: 'n', label: 'اسم الفصل الجديد', value: 'الفصل الدراسي الثاني', required: true }],
      extra: '<p class="small" style="color:var(--a)">تبدأ درجات التقويم المستمر والأنشطة الإضافية من جديد عند كل المعلمين، وتعرض البوابة الفصل الجديد.</p>' });
    if (r) run('جارٍ البدء', () => SC.newTerm(r.n), 'بدأ الفصل الدراسي الجديد'); },
  'adm-repair': () => run('جارٍ الإصلاح', () => SC.repairStudents(), n => n ? `أُصدرت أرقام سرية لـ ${n} طالب` : 'تم — كل صفحات الطلاب سليمة'),
  'adm-dump': () => fileReady(new File([JSON.stringify(SC.schoolDump())], `نسخة-المدرسة-${today()}.json`, { type: 'application/json' }))
};

// ============ أدوات الإجراءات ============
const CID = () => (view.name === 'home' || view.name === 'class' ? (view.id || currentClassId()) : view.cid);
function menu(title, items, sub = '') {
  openModal({
    title, body: `${sub ? `<div class="muted small" style="margin:-2px 0 6px">${sub}</div>` : ''}<div class="list">${items.map((it, i) => `<button class="item click" style="width:100%;text-align:right${it.danger ? ';color:var(--a)' : ''}" data-i="${i}">
      <span class="m-ic">${it.ic ? icon(it.ic, 20) : ''}</span><span class="grow">${h(it.t)}</span></button>`).join('')}</div>`,
    onMount: el => el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => closeModalThen(items[+b.dataset.i].fn))
  });
}
const safeName = s => String(s).replace(/[\\/:*?"<>|]+/g, ' ').trim();
const setGrade = (aid, sid, g) => store.patch('activities', aid, { grades: { [sid]: g ? { v: g.v ?? null, s: g.s ?? null } : DEL } });
function shiftDay(d, dir) { let x = addDays(d, dir); for (let i = 0; i < 3 && [5, 6].includes(parseYmd(x).getDay()); i++) x = addDays(x, dir); return x; }
function pickFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}


function pickFileCam(accept, capture) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    if (capture) i.setAttribute('capture', capture);
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}
// الصورة: كاميرا أو معرض، أو حذفها والعودة إلى الوجه المرسوم
function photoMenu(sid) {
  const items = [{ ic: 'camera', t: 'التقاط صورة بالكاميرا', fn: () => takePhoto(sid) }, { ic: 'image', t: 'اختيار صورة من المعرض', fn: () => takePhoto(sid, true) }];
  if (photoOf(sid)) items.push({ ic: 'trash', t: 'حذف الصورة والعودة إلى الرسم', danger: true, fn: () => SCH() ? SC.setPhoto(sid, '') : store.remove('photos', sid) });
  menu('صورة الطالب', items);
}
async function takePhoto(sid, fromGallery = false) {
  const f = await pickFileCam('image/*', fromGallery ? null : 'environment'); if (!f) return;
  try {
    const d = await resizeImage(f);
    if (SCH()) { if (!ADMIN()) return; await SC.setPhoto(sid, d); } else store.put('photos', sid, { d });
    toast('تم حفظ الصورة');
  } catch (e) { console.error(e); toast('تعذّر حفظ الصورة', { err: true }); }
}
function openClassPicker() {
  const cls = classesNow(); const cur = CID();
  openModal({
    title: `الصفوف — ${curTerm()?.name || ''}`,
    body: `<div class="list">${cls.map(c => `<div class="item"><button class="grow row" style="text-align:right" data-pick="${c.id}">
        <span class="class-ic">${h(c.name.slice(0, 4))}</span><span class="grow"><b>${h(c.name)}</b><div class="muted small">${c.students.length} طالب</div></span>${c.id === cur ? '<span class="pill p">الحالي</span>' : ''}</button>
        ${SCH() ? '' : `<button class="mini-btn" data-menu="${c.id}" aria-label="خيارات">${icon('more', 18)}</button>`}</div>`).join('')}</div>
      ${cls.length ? '' : `<p class="muted center">${SCH() ? 'لم تُسند إليك صفوف بعد' : 'لا توجد صفوف بعد'}</p>`}`,
    foot: SCH() ? '' : `<button class="btn sec" data-term>تغيير الفصل الدراسي</button><button class="btn" data-add>${icon('plus', 18)} صف جديد</button>`,
    onMount: el => {
      el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { const id = b.dataset.pick; closeModalThen(() => setView({ name: 'home', id })); });
      el.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => { const id = b.dataset.menu; closeModalThen(() => classMenu(id)); });
      el.querySelector('[data-add]')?.addEventListener('click', () => closeModalThen(addClass));
      el.querySelector('[data-term]')?.addEventListener('click', () => closeModalThen(openTermPicker));
    }
  });
}
function attDayMenu(cid, d) {
  const c = getClass(cid); const recs = attOn(cid, d) || {};
  const absent = c.students.filter(s => recs[s.id] === 'A' || recs[s.id] === 'L');
  const unrec = c.students.filter(s => !recs[s.id]);
  const items = [
    { ic: 'ok', t: 'تغيير الكل إلى حاضر', fn: () => store.patch('attendance', attKey(cid, d), { days: { [d.slice(8)]: Object.fromEntries(c.students.map(s => [s.id, 'P'])) } }) }];
  if (unrec.length) items.push({ ic: 'plus', t: `تسجيل غير المرصودين حاضرين (${unrec.length})`, fn: () => store.patch('attendance', attKey(cid, d), { days: { [d.slice(8)]: Object.fromEntries(unrec.map(s => [s.id, 'P'])) } }) });
  if (absent.length) items.push({ ic: 'wa', t: `رسائل واتساب للغائبين والمتأخرين (${absent.length})`, fn: () => waList(c, d, absent, recs) });
  items.push({ ic: 'trash', t: 'حذف هذا اليوم', danger: true, fn: async () => {
    if (await confirmBox({ title: 'حذف اليوم', msg: `حذف رصد ${dayName(d)} ${fmtD(d)}؟`, ok: 'حذف', danger: true })) store.patch('attendance', attKey(cid, d), { days: { [d.slice(8)]: DEL } });
  } });
  const cnt = k => c.students.filter(s => recs[s.id] === k).length;
  menu(`${dayName(d)} ${fmtD(d)}`, items, `<span class="pill p">حاضر ${cnt('P')}</span> <span class="pill a">غائب ${cnt('A')}</span> <span class="pill l">متأخر ${cnt('L')}</span> <span class="pill e">بعذر ${cnt('E')}</span>`);
}
function waList(c, d, list, recs) {
  openModal({
    title: 'رسائل أولياء الأمور',
    body: `<p class="muted small" style="margin-top:0">اضغط على اسم الطالب لفتح واتساب برسالة جاهزة.</p><div class="list">${list.map(s => `<button class="item click" style="width:100%;text-align:right" data-s="${s.id}" ${s.phone ? '' : 'disabled'}>
      <span class="pill ${recs[s.id] === 'A' ? 'a' : 'l'}">${recs[s.id] === 'A' ? 'غائب' : 'متأخر'}</span><span class="grow">${h(s.name)}</span>${s.phone ? `<span class="mini-btn wa">${icon('wa', 18)}</span>` : '<span class="muted tiny">لا يوجد رقم</span>'}</button>`).join('')}</div>`,
    onMount: el => el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
      const s = studentOf(c, b.dataset.s); b.style.opacity = .5;
      waOpen(s.phone, fillTpl(recs[s.id] === 'L' ? S().wa?.late : S().wa?.absent, waVars(s, { 'التاريخ': fmtD(d), 'اليوم': dayName(d) })));
    })
  });
}

// ---------- الصفوف ----------
async function addClass() {
  const s = S(); if (!curTerm()) { toast('اختر سنة وفصلاً دراسياً أولاً', { err: true }); return; }
  const r = await formBox({ title: 'صف جديد', fields: [{ k: 'name', label: 'اسم الصف', placeholder: 'مثال: 7/1', required: true }] });
  if (!r) return;
  const order = Math.max(0, ...classesNow().map(c => c.order ?? 0)) + 1;
  const id = rid();
  store.put('classes', id, { name: r.name, y: s.cur.y, t: s.cur.t, order, created: Date.now(), students: [] });
  LS.set(lastKey(), id); view = { name: 'home', id, tab: 'students' }; hreplace({ v: view }); render();
}
async function renameClass(id) {
  const c = getClass(id);
  const r = await formBox({ title: 'تعديل اسم الصف', fields: [{ k: 'name', label: 'اسم الصف', value: c.name, required: true }] });
  if (r) store.patch('classes', id, { name: r.name });
}
function moveClass(id, dir) {
  const list = classesNow(); const i = list.findIndex(c => c.id === id); const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((c, k) => { if (c.order !== k) store.patch('classes', c.id, { order: k }); });
}
function cleanupPhotos(sids) {
  const used = new Set(); Object.values(store.state.classes).forEach(c => (c.students || []).forEach(s => used.add(s.id)));
  const rm = sids.filter(sid => !used.has(sid) && store.state.photos[sid]).map(sid => ['photos', sid]);
  if (rm.length) store.removeMany(rm);
}
async function deleteClass(id) {
  const c = getClass(id);
  if (!await confirmBox({ title: 'حذف الصف', msg: `سيتم حذف الصف <b>${h(c.name)}</b> مع جميع الطلاب والدرجات والحضور والملاحظات الخاصة به. لا يمكن التراجع إلا من نسخة احتياطية.`, ok: 'حذف نهائي', danger: true })) return;
  const rm = [['classes', id]];
  for (const [aid, a] of Object.entries(store.state.activities)) if (a.classId === id) rm.push(['activities', aid]);
  for (const [k, d] of Object.entries(store.state.attendance)) if (d.classId === id) rm.push(['attendance', k]);
  for (const [nid, n] of Object.entries(store.state.notes)) if (n.classId === id) rm.push(['notes', nid]);
  store.removeMany(rm);
  setTimeout(() => cleanupPhotos(c.students.map(s => s.id)), 300);
  if (view.name !== 'home') nav({ name: 'home' }, true);
  toast('تم حذف الصف');
}
async function copyClass(id) {
  const c = getClass(id); const opts = [];
  for (const y of S().years || []) for (const t of y.terms || []) if (!(y.id === c.y && t.id === c.t)) opts.push({ v: `${y.id}|${t.id}`, l: `${t.name} — ${y.name}` });
  if (!opts.length) { toast('أضف فصلاً دراسياً آخر من الإعدادات أولاً', { err: true }); return; }
  const r = await formBox({ title: 'نسخ الصف إلى فصل آخر', submit: 'نسخ', fields: [
    { k: 'to', label: 'إلى', type: 'select', options: opts, value: opts[0].v },
    { k: 'name', label: 'اسم الصف الجديد', value: c.name, required: true },
    { k: 'acts', label: 'نسخ أسماء الأنشطة والاختبارات (بدون درجات)', type: 'check', value: false }] });
  if (!r) return;
  const [y, t] = r.to.split('|'); const nid = rid();
  const order = Math.max(0, ...Object.values(store.state.classes).filter(x => x.y === y && x.t === t).map(x => x.order ?? 0)) + 1;
  const ops = [{ c: 'classes', id: nid, data: { name: r.name, y, t, order, created: Date.now(), students: c.students.map(s => ({ ...s })) } }];
  if (r.acts) actsOf(id).forEach((a, i) => ops.push({ c: 'activities', id: rid(), data: { classId: nid, name: a.name, max: a.max, date: '', order: i, created: Date.now() + i, grades: {} } }));
  store.putMany(ops);
  toast('تم نسخ الصف — بدّل الفصل الدراسي لرؤيته');
}
function classMenu(id) {
  const c = getClass(id);
  menu(c.name, [
    { ic: 'edit', t: 'تعديل الاسم', fn: () => renameClass(id) },
    { ic: 'up', t: 'تحريك لأعلى', fn: () => moveClass(id, -1) },
    { ic: 'down', t: 'تحريك لأسفل', fn: () => moveClass(id, 1) },
    { ic: 'copy', t: 'نسخ إلى فصل دراسي آخر', fn: () => copyClass(id) },
    { ic: 'trash', t: 'حذف الصف', danger: true, fn: () => deleteClass(id) }
  ]);
}

// ---------- الطلاب ----------
async function studentForm(cid, sid) {
  const c = getClass(cid); const s = sid ? studentOf(c, sid) : null;
  const r = await formBox({ title: s ? 'تعديل بيانات الطالب' : 'إضافة طالب', fields: [
    { k: 'name', label: 'اسم الطالب', value: s?.name, required: true },
    { k: 'birth', label: 'تاريخ الميلاد', type: 'date', value: s?.birth },
    { k: 'phone', label: 'هاتف ولي الأمر', type: 'tel', inputmode: 'tel', value: s?.phone, placeholder: '9xxxxxxx' },
    { k: 'info', label: 'ملاحظات عامة (اختياري)', type: 'textarea', value: s?.info }] });
  if (!r) return;
  const data = { name: r.name.replace(/\s+/g, ' '), birth: r.birth || '', phone: normDigits(r.phone).replace(/[^\d+]/g, ''), info: r.info || '' };
  const list = s ? c.students.map(x => x.id === sid ? { ...x, ...data } : x) : [...c.students, { id: rid(), ...data }];
  store.patch('classes', cid, { students: list });
  toast(s ? 'تم الحفظ' : 'تمت إضافة الطالب');
}
function moveStudent(sid, dir) {
  const c = getClass(CID()); const list = [...c.students]; const i = list.findIndex(s => s.id === sid); const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  store.patch('classes', c.id, { students: list });
}
async function sortAZ() {
  const c = getClass(CID());
  if (!await confirmBox({ title: 'ترتيب أبجدي', msg: 'سيتم ترتيب الطلاب أبجدياً حسب الاسم. هل تريد المتابعة؟', ok: 'ترتيب' })) return;
  store.patch('classes', c.id, { students: [...c.students].sort((a, b) => a.name.localeCompare(b.name, 'ar')) });
}
async function deleteStudent(cid, sid) {
  const c = getClass(cid); const s = studentOf(c, sid);
  if (!await confirmBox({ title: 'حذف طالب', msg: `حذف <b>${h(s.name)}</b> من الصف مع درجاته وملاحظاته؟`, ok: 'حذف', danger: true })) return;
  store.patch('classes', cid, { students: c.students.filter(x => x.id !== sid) });
  actsOf(cid).forEach(a => { if (a.grades[sid]) store.patch('activities', a.id, { grades: { [sid]: DEL } }); });
  const rm = notesOf(cid, sid).map(n => ['notes', n.id]); if (rm.length) store.removeMany(rm);
  setTimeout(() => cleanupPhotos([sid]), 300);
  if (view.name === 'student') hback();
  toast('تم حذف الطالب');
}

// ---------- الاستيراد ----------
function excelSerialToYmd(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function validYmd(y, m, d) {
  y = +y; m = +m; d = +d;
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}
function parseDateAny(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return ymd(v);
  if (typeof v === 'number') return v > 18000 && v < 80000 ? excelSerialToYmd(v) : '';
  const s = normDigits(v).trim(); let m;
  if (/^\d{5}$/.test(s)) { const n = +s; return n > 18000 && n < 80000 ? excelSerialToYmd(n) : ''; }
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return validYmd(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { let y = m[3]; if (y.length === 2) y = (+y > 50 ? '19' : '20') + y; return validYmd(y, m[2], m[1]); }
  return '';
}
const cleanPhone = v => normDigits(v).replace(/[\s\-()]/g, '');
function parsePasted(text) {
  const lines = String(text).split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  let delim = null;
  if (lines.some(l => l.includes('\t'))) delim = '\t';
  else { for (const d of [',', '؛', ';', '،']) if (lines.filter(l => l.includes(d)).length >= Math.ceil(lines.length * 0.6)) { delim = d; break; } }
  return lines.map(l => (delim ? l.split(delim) : [l]).map(x => x.trim()));
}
async function readSheetFile(f) {
  await loadLib('xlsx'); const X = window.XLSX;
  const wb = /\.csv$/i.test(f.name) ? X.read(await f.text(), { type: 'string', raw: true }) : X.read(await f.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
}
const looksHeader = row => row.some(v => /اسم|الاسم|الطالب|name|تاريخ|ميلاد|birth|هاتف|جوال|phone|mobile|رقم|ولي/i.test(String(v)));
function detectCols(rows, ncol) {
  const map = [];
  for (let j = 0; j < ncol; j++) {
    const vals = rows.map(r => r[j]).filter(v => v !== '' && v != null).slice(0, 40);
    if (!vals.length) { map.push('skip'); continue; }
    const k = vals.length * 0.6;
    const dateN = vals.filter(v => parseDateAny(v)).length;
    const phoneN = vals.filter(v => /^\+?\d{7,15}$/.test(cleanPhone(String(v)))).length;
    const smallN = vals.filter(v => /^\d{1,4}$/.test(normDigits(String(v)).trim())).length;
    map.push(dateN >= k ? 'birth' : phoneN >= k ? 'phone' : smallN >= k ? 'skip' : 'name');
  }
  if (!map.includes('name')) { const j = map.indexOf('skip'); if (j >= 0) map[j] = 'name'; }
  return map;
}
function openImport(cid, onDone) {
  let rows = [], map = [], header = false;
  const OPTS = [['name', 'الاسم'], ['birth', 'تاريخ الميلاد'], ['phone', 'هاتف ولي الأمر'], ['skip', 'تجاهل']];
  openModal({
    title: 'استيراد الطلاب',
    body: `<div class="seg-tabs"><button class="on" data-m="paste">نسخ ولصق</button><button data-m="file">ملف Excel / CSV</button></div>
      <div data-pane="paste"><div class="field"><label>الصق الأسماء هنا — اسم في كل سطر، أو انسخ الأعمدة من Excel مباشرة (الاسم، تاريخ الميلاد، هاتف ولي الأمر)</label>
      <textarea id="imp-txt" placeholder="أحمد سالم الحارثي&#9;12/05/2014&#9;99123456&#10;محمد علي البلوشي&#9;03/11/2013&#9;92123456"></textarea></div>
      <button class="btn sec block" id="imp-parse">معاينة</button></div>
      <div data-pane="file" class="hidden"><input type="file" id="imp-file" class="inp" accept=".xlsx,.xls,.csv,.ods"><p class="muted small">تُقرأ الورقة الأولى من الملف. حدّد نوع كل عمود في المعاينة.</p></div>
      <div id="imp-prev"></div>`,
    foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn" id="imp-go" disabled>إضافة الطلاب</button>`,
    onMount: el => {
      const prev = el.querySelector('#imp-prev'), go = el.querySelector('#imp-go');
      const tabs = el.querySelectorAll('.seg-tabs button');
      tabs.forEach(b => b.onclick = () => { tabs.forEach(x => x.classList.toggle('on', x === b)); el.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== b.dataset.m)); });
      el.querySelector('#imp-parse').onclick = () => { rows = parsePasted(el.querySelector('#imp-txt').value); prep(); };
      el.querySelector('#imp-file').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        prev.innerHTML = '<div class="spinner" style="margin:20px auto"></div>';
        try { rows = await readSheetFile(f); prep(); } catch (er) { console.error(er); prev.innerHTML = ''; toast('تعذّرت قراءة الملف', { err: true }); }
      };
      function prep() {
        rows = rows.map(r => r.map(v => (typeof v === 'string' ? v.trim() : v))).filter(r => r.some(v => v !== '' && v != null));
        if (!rows.length) { prev.innerHTML = '<p class="muted center">لا توجد بيانات</p>'; go.disabled = true; return; }
        const n = Math.max(...rows.map(r => r.length)); rows = rows.map(r => { const x = [...r]; while (x.length < n) x.push(''); return x; });
        header = looksHeader(rows[0]); map = detectCols(rows.slice(header ? 1 : 0), n); draw();
      }
      function built() {
        const data = rows.slice(header ? 1 : 0); const out = [];
        for (const r of data) {
          const name = map.map((m, j) => (m === 'name' ? String(r[j] ?? '').trim() : '')).filter(Boolean).join(' ').replace(/\s+/g, ' ');
          if (!name) continue;
          const bj = map.indexOf('birth'), pj = map.indexOf('phone');
          out.push({ name, birth: bj >= 0 ? parseDateAny(r[bj]) : '', phone: pj >= 0 ? cleanPhone(String(r[pj] ?? '')).replace(/[^\d+]/g, '') : '' });
        }
        return out;
      }
      function draw() {
        const list = built(); const show = rows.slice(header ? 1 : 0).slice(0, 6);
        prev.innerHTML = `<label class="check"><input type="checkbox" id="imp-h" ${header ? 'checked' : ''}> الصف الأول عناوين أعمدة (لا يُستورد)</label>
          <div style="overflow:auto"><table class="preview"><thead><tr>${map.map((m, j) => `<th><select data-j="${j}">${OPTS.map(([v, l]) => `<option value="${v}" ${m === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${header ? `<div class="tiny muted ellipsis">${h(rows[0][j])}</div>` : ''}</th>`).join('')}</tr></thead>
          <tbody>${show.map(r => `<tr>${r.map((v, j) => `<td class="${map[j] === 'skip' ? 'muted' : ''}">${h(map[j] === 'birth' ? (fmtD(parseDateAny(v)) || v) : v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <p class="small" style="margin:8px 0 0">سيتم استيراد <b>${list.length}</b> طالب${list.filter(x => x.birth).length ? ` · ${list.filter(x => x.birth).length} بتاريخ ميلاد` : ''}${list.filter(x => x.phone).length ? ` · ${list.filter(x => x.phone).length} برقم هاتف` : ''}</p>`;
        go.disabled = !list.length;
        prev.querySelector('#imp-h').onchange = e => { header = e.target.checked; draw(); };
        prev.querySelectorAll('select[data-j]').forEach(s => s.onchange = () => { map[+s.dataset.j] = s.value; draw(); });
      }
      go.onclick = () => {
        if (onDone) { const list = built(); closeModalThen(() => onDone(list)); return; }
        const c = getClass(cid); const have = new Set(c.students.map(s => s.name.replace(/\s+/g, ' ').trim()));
        const add = []; let dup = 0;
        for (const s of built()) { if (have.has(s.name)) { dup++; continue; } have.add(s.name); add.push({ id: rid(), ...s, info: '' }); }
        if (add.length) store.patch('classes', cid, { students: [...c.students, ...add] });
        closeModalThen(() => toast(`تمت إضافة الطلاب: ${add.length}${dup ? ` — تم تجاهل المكرر: ${dup}` : ''}`));
      };
    }
  });
}

// ---------- أرقام أولياء الأمور من Excel (مدير النظام) ----------
// cid: صف واحد، أو null لكل المدرسة
function openPhones(cid) {
  const classes = setupNow().classes; const clsName = id => classes.find(c => c.id === id)?.name || '';
  const students = (cid ? [cid] : classes.map(c => c.id)).flatMap(id => studentsOfClass(id)).map(s => ({ id: s.id, name: s.name, phone: s.phone || '', clsName: clsName(s.classId) }));
  const scope = cid ? `الصف ${clsName(cid)}` : 'كل المدرسة';
  const OPTS = [['name', 'اسم الطالب'], ['phone', 'هاتف ولي الأمر'], ['cls', 'الصف'], ['skip', 'تجاهل']];
  let rows = [], lay = null, res = null, replace = true; let picks = {};
  openModal({
    title: `أرقام أولياء الأمور — ${h(scope)}`,
    body: `<p class="small muted" style="margin-top:0">${students.length} طالب، منهم ${students.filter(s => !s.phone).length} بلا رقم. لا يتغير شيء قبل أن تراجع النتيجة وتضغط «حفظ».</p>
      <button class="btn sec block" id="ph-tpl">${icon('download', 18)} 1. تنزيل ملف بأسماء الطلاب</button>
      <p class="tiny muted" style="margin:6px 4px 12px">اكتب الأرقام في عمود «هاتف ولي الأمر» ثم ارفع الملف نفسه. يمكنك أيضاً رفع أي ملف فيه الاسم والهاتف.</p>
      <div class="field"><label>2. رفع الملف (Excel / CSV)</label><input type="file" id="ph-file" class="inp" accept=".xlsx,.xls,.csv,.ods"></div><div id="ph-prev"></div>`,
    foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn" id="ph-go" disabled>حفظ</button>`,
    onMount: el => {
      const prev = el.querySelector('#ph-prev'), go = el.querySelector('#ph-go');
      el.querySelector('#ph-tpl').onclick = async () => {
        try { fileReady(await makeXlsx([{ name: 'أرقام أولياء الأمور', cols: [10, 42, 20], rows: [['الصف', 'اسم الطالب', 'هاتف ولي الأمر'], ...students.map(s => [s.clsName, s.name, s.phone])] }], safeName(`أرقام أولياء الأمور ${cid ? clsName(cid) : ''}`.trim()) + '.xlsx')); }
        catch (e) { console.error(e); toast('تعذّر إنشاء الملف', { err: true }); }
      };
      el.querySelector('#ph-file').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        go.disabled = true; prev.innerHTML = '<div class="spinner" style="margin:20px auto"></div>';
        try { rows = (await readSheetFile(f)).filter(r => r.some(v => v !== '' && v != null)); }
        catch (er) { console.error(er); prev.innerHTML = ''; toast('تعذّرت قراءة الملف', { err: true }); return; }
        if (!rows.length) { prev.innerHTML = '<p class="muted center">لا توجد بيانات في الورقة الأولى</p>'; return; }
        lay = detectLayout(rows); calc();
      };
      function calc() { res = matchPhones(rows, lay, students, classes.map(c => c.name)); picks = {}; draw(); }
      // ما سيُحفظ فعلاً: المطابق تماماً + ما اختاره المدير بنفسه (وله الأولوية)
      function chosen() {
        const out = new Map(); for (const x of res.hits) if (x.kind === 'new' || (x.kind === 'change' && replace)) out.set(x.s.id, x.phone);
        for (const [i, v] of Object.entries(picks)) { const [sid, p] = v.split('|'); if (sid) out.set(sid, p || res.unmatched[i].phone); }
        return [...out].map(([sid, phone]) => ({ sid, phone }));
      }
      const upd = () => { const n = chosen().length; go.disabled = !n; go.textContent = n ? `حفظ ${n} رقم` : 'حفظ'; };
      function draw() {
        const has = k => lay.map.includes(k); const of = k => res.hits.filter(x => x.kind === k); const ch = of('change');
        const land = res.hits.filter(x => x.kind !== 'same' && !looksMobile(x.phone));
        const more = (t, list, f) => list.length ? `<details style="margin:8px 0"><summary class="small"><b>${t}: ${list.length}</b></summary><div class="small" style="padding:4px 8px">${list.map(f).join('')}</div></details>` : '';
        const line = (a, b) => `<div class="row" style="padding:3px 0"><span class="grow">${h(a)}</span><span dir="ltr">${b}</span></div>`;
        const show = rows.slice(lay.start, lay.start + 3);
        prev.innerHTML = `<div style="overflow:auto"><table class="preview"><thead><tr>${lay.map.map((m, j) => `<th><select data-j="${j}">${OPTS.map(([v, l]) => `<option value="${v}" ${m === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${lay.head >= 0 ? `<div class="tiny muted ellipsis">${h(rows[lay.head][j] ?? '')}</div>` : ''}</th>`).join('')}</tr></thead>
          <tbody>${show.map(r => `<tr>${lay.map.map((m, j) => `<td class="${m === 'skip' ? 'muted' : ''}">${h(r[j] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          ${has('name') && has('phone') ? '' : '<p class="small" style="color:var(--a)">حدّد من القوائم أعلاه عمود اسم الطالب وعمود الهاتف.</p>'}
          <div class="card" style="margin:10px 0;padding:10px 12px"><div>أرقام جديدة: <b>${of('new').length}</b></div><div>أرقام ستتغير: <b>${ch.length}</b></div><div>مطابقة للمسجل: <b>${of('same').length}</b></div>
            ${res.unmatched.length ? `<div style="color:var(--a)">تحتاج مراجعتك: <b>${res.unmatched.length}</b></div>` : ''}${res.noPhone ? `<div class="muted small">صفوف بلا رقم في الملف: ${res.noPhone} (يبقى المسجل كما هو)</div>` : ''}${res.otherClass ? `<div class="muted small">طلاب من صفوف أخرى في الملف: ${res.otherClass}</div>` : ''}</div>
          ${ch.length ? `<label class="check"><input type="checkbox" id="ph-rep" ${replace ? 'checked' : ''}> استبدال الأرقام المسجلة بأرقام الملف</label>` : ''}
          ${more('الأرقام التي ستتغير', ch, x => line(x.s.name, `${h(x.old)} → <b>${h(x.phone)}</b>`))}
          ${more('لا تبدو أرقام جوال (قد لا يعمل عليها واتساب)', land, x => line(x.s.name, h(x.phone)))}
          ${more('أرقام غير صحيحة في الملف (لن تُحفظ)', res.badPhone, x => line(x.name, h(x.raw)))}
          ${res.unmatched.length ? `<div class="sec-title">تحتاج مراجعتك</div><p class="small muted" style="margin:-4px 4px 8px">لم يتطابق الاسم تماماً، أو تكرر. لن يُحفظ الرقم إلا إذا اخترت الطالب بنفسك.</p>
            ${res.unmatched.map((u, i) => `<div style="padding:8px 0;border-top:1px solid var(--ln)"><div class="row small"><b class="grow">${h(u.name)}</b><span dir="ltr">${h((u.phones || [u.phone]).join(' / '))}</span></div>
              ${u.cand.length ? `<select class="inp" data-pick="${i}" style="margin-top:4px"><option value="">${u.conflict ? 'له أكثر من رقم في الملف — اختر' : u.dupName ? 'اسم مكرر — اختر الطالب' : 'لا تحفظ'}</option>${u.conflict ? u.phones.map(p => `<option value="${u.cand[0].id}|${p}">${p}</option>`).join('')
                : u.cand.map(s => `<option value="${s.id}">${h(s.name)} (${h(s.clsName)})${s.phone ? ' — ' + h(s.phone) : ''}</option>`).join('')}</select>` : '<div class="tiny muted">لا يوجد طالب باسم قريب</div>'}</div>`).join('')}` : ''}`;
        prev.querySelectorAll('select[data-j]').forEach(s => s.onchange = () => { lay.map[+s.dataset.j] = s.value; calc(); });
        prev.querySelectorAll('select[data-pick]').forEach(s => s.onchange = () => { picks[s.dataset.pick] = s.value; upd(); });
        const rep = prev.querySelector('#ph-rep'); if (rep) rep.onchange = () => { replace = rep.checked; upd(); };
        upd();
      }
      go.onclick = () => { const list = chosen(); if (list.length) closeModalThen(() => run('جارٍ حفظ الأرقام', () => SC.updatePhones(list), n => `تم حفظ ${n} رقم`)); };
    }
  });
}

// ---------- الملاحظات ----------
function addNote(cid, sid, type, text, pts = 1) {
  const id = rid(); pts = Math.abs(Number(pts) || 0);
  store.put('notes', id, { classId: cid, sid, type, text, pts, date: today(), ts: Date.now() });
  toast(`${text} (${type === 'pos' ? '+' : '−'}${fmtN(pts)})`, { action: 'تراجع', onAction: () => store.remove('notes', id) });
  return id;
}
function quickNote(cid, sid, type) {
  const c = getClass(cid); const s = studentOf(c, sid); const T = { pos: tplItems('pos'), imp: tplItems('imp') };
  const other = type === 'pos' ? 'imp' : 'pos';
  const chips = (tp) => T[tp].map((t, i) => `<button class="chip ${tp}" data-tp="${tp}" data-i="${i}">${h(t.t)} <b>${tp === 'pos' ? '+' : '−'}${fmtN(t.p)}</b></button>`).join('');
  openModal({
    title: s.name,
    body: `<div class="row" style="background:var(--card2);border-radius:12px;padding:8px 10px;margin-bottom:12px"><div class="grow small"><b>عدد النقاط</b><div class="muted tiny">اتركه فارغاً لاستخدام نقاط الملاحظة</div></div>
      <button class="mini-btn" data-step="-1" aria-label="أقل">−</button><input class="inp" id="qn-ov" inputmode="decimal" placeholder="تلقائي" style="width:76px;text-align:center;min-height:38px;padding:4px"><button class="mini-btn" data-step="1" aria-label="أكثر">+</button></div>
      <div class="small muted" style="margin-bottom:6px">${type === 'pos' ? 'ملاحظة إيجابية' : 'ملاحظة تحتاج تحسين'}</div><div class="chips">${chips(type)}</div>
      <div class="small muted" style="margin:14px 0 6px">${other === 'pos' ? 'إيجابية' : 'تحتاج تحسين'}</div><div class="chips">${chips(other)}</div>
      <div class="field" style="margin-top:14px"><label>ملاحظة مخصصة</label><div class="row"><input class="inp grow" id="qn-txt" placeholder="اكتب ملاحظة…"><button class="btn sm" id="qn-add">إضافة</button></div></div>`,
    onMount: el => {
      el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { const tp = b.dataset.tp; const it = T[tp][+b.dataset.i]; const ov = num(el.querySelector('#qn-ov').value); closeModalThen(() => addNote(cid, sid, tp, it.t, ov ?? it.p)); });
      const ov = el.querySelector('#qn-ov');
      el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { const v = Math.max(0, (num(ov.value) ?? 0) + Number(b.dataset.step)); ov.value = v || ''; });
      el.querySelector('#qn-add').onclick = () => { const v = el.querySelector('#qn-txt').value.trim(); if (!v) return; const pv = num(el.querySelector('#qn-ov').value) ?? 1; closeModalThen(() => addNote(cid, sid, type, v, pv)); };
    }
  });
}

// ---------- الحضور ----------
function attReport(cid) {
  const c = getClass(cid); const st = attStats(cid);
  openModal({
    title: `سجل الحضور — ${c.name}`,
    body: `<p class="small muted" style="margin-top:0">عدد الأيام المرصودة: <b>${st.days.length}</b></p>
      <div style="overflow:auto"><table class="preview"><thead><tr><th>الطالب</th><th>ح</th><th>غ</th><th>م</th><th>ع</th></tr></thead>
      <tbody>${c.students.map(s => { const a = st.get(s.id); return `<tr><td>${h(s.name)}</td><td>${a.P}</td><td style="color:var(--a);font-weight:700">${a.A || ''}</td><td style="color:var(--l)">${a.L || ''}</td><td>${a.E || ''}</td></tr>`; }).join('')}</tbody></table></div>`,
    foot: `<button class="btn sec" data-x="xlsx">${icon('sheet', 18)} Excel</button><button class="btn" data-x="pdf">${icon('file', 18)} PDF</button>`,
    onMount: el => el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
      if (!st.days.length) { toast('لا توجد أيام مرصودة بعد', { err: true }); return; }
      closeModalThen(async () => { const f = await withBusy('جارٍ إنشاء الملف', () => b.dataset.x === 'pdf' ? attPdf(c) : attXlsx(c)); if (f) fileReady(f); });
    })
  });
}
function attPdf(c) {
  const st = attStats(c.id); const tl = termLabel(c.y, c.t);
  const body = pdfHeader(S().teacher || {}, `سجل الحضور والغياب`, { sub: `الصف ${c.name} · عدد الأيام المرصودة ${st.days.length}`, ...tl }) +
    `<table><thead><tr><th>م</th><th>اسم الطالب</th><th>حاضر</th><th>غائب</th><th>متأخر</th><th>بعذر</th><th>أيام الغياب</th></tr></thead><tbody>
    ${c.students.map((s, i) => { const a = st.get(s.id); return `<tr><td>${i + 1}</td><td class="n">${h(s.name)}</td><td>${a.P}</td><td class="ga">${a.A || ''}</td><td class="gl">${a.L || ''}</td><td>${a.E || ''}</td>
      <td style="font-size:10px;text-align:right">${a.dates.A.map(d => fmtD(d).slice(0, 5)).join('، ')}</td></tr>`; }).join('')}</tbody></table>`;
  return makePdf(body, safeName(`سجل الحضور ${c.name}`) + '.pdf');
}
function attXlsx(c) {
  const st = attStats(c.id);
  const sum = [['م', 'اسم الطالب', 'حاضر', 'غائب', 'متأخر', 'بعذر']].concat(c.students.map((s, i) => { const a = st.get(s.id); return [i + 1, s.name, a.P, a.A, a.L, a.E]; }));
  const mat = [['م', 'اسم الطالب', ...st.days.map(d => fmtD(d.date))]].concat(c.students.map((s, i) => [i + 1, s.name, ...st.days.map(d => ATT[d.recs[s.id]]?.s || '')]));
  return makeXlsx([{ name: 'ملخص الحضور', rows: sum, cols: [5, 30, 8, 8, 8, 8] }, { name: 'سجل الأيام', rows: mat, cols: [5, 30, ...st.days.map(() => 11)] }], safeName(`الحضور ${c.name}`) + '.xlsx');
}

// ---------- الأنشطة والدرجات ----------
async function activityForm(cid, aid) {
  const a = aid ? getAct(aid) : null;
  const others = a ? [] : classesNow().filter(c => c.id !== cid);
  const fields = [
    { k: 'name', label: 'اسم النشاط أو الاختبار', value: a?.name, placeholder: 'مثال: اختبار قصير 1', required: true },
    { k: 'max', label: 'الدرجة العظمى', value: a?.max ?? 10, inputmode: 'decimal', required: true },
    { k: 'date', label: 'التاريخ', type: 'date', value: a?.date || today() }];
  const extra = others.length ? `<div class="field"><label>إضافة النشاط نفسه إلى صفوف أخرى (اختياري)</label>
    <div class="card" style="padding:4px 12px;margin:0;background:var(--card2);box-shadow:none">${others.map(c => `<label class="check"><input type="checkbox" class="cp-cls" value="${c.id}"> ${h(c.name)} <span class="muted small">(${c.students.length} طالب)</span></label>`).join('')}
    <button type="button" class="btn sm ghost" onclick="this.parentNode.querySelectorAll('.cp-cls').forEach(i=>i.checked=true)">تحديد كل الصفوف</button></div></div>` : '';
  let picked = [];
  const capture = () => { picked = $$('.cp-cls:checked').map(i => i.value); };
  document.addEventListener('click', capture, true);
  const r = await formBox({ title: a ? 'تعديل النشاط' : 'نشاط / اختبار جديد', fields, extra });
  document.removeEventListener('click', capture, true);
  if (!r) return;
  const max = num(r.max); if (max == null || max <= 0) { toast('الدرجة العظمى غير صحيحة', { err: true }); return; }
  if (a) { store.patch('activities', aid, { name: r.name, max, date: r.date || '' }); return; }
  const id = rid(); const order = Math.max(0, ...actsOfKind(cid, 'ex').map(x => x.order ?? 0)) + 1;
  store.put('activities', id, { classId: cid, name: r.name, max, date: r.date || '', order, created: Date.now(), grades: {} });
  if (SCH()) view.gk = 'ex';
  copyActTo({ name: r.name, max, date: r.date || '' }, picked);
  nav({ name: 'act', cid, aid: id, wait: Date.now(), gk: view.gk });
}
function copyActTo(a, classIds) {
  if (!classIds.length) return;
  const ops = classIds.map((c, i) => ({ c: 'activities', id: rid(), data: { classId: c, name: a.name, max: a.max, date: a.date || '', order: Math.max(0, ...actsOfKind(c, 'ex').map(x => x.order ?? 0)) + 1, created: Date.now() + i, grades: {} } }));
  store.putMany(ops);
  toast(`أُضيف النشاط أيضاً إلى: ${classIds.map(id => getClass(id)?.name).join('، ')}`, { ms: 3500 });
}
async function copyActDialog(aid) {
  const a = getAct(aid); const others = classesNow().filter(c => c.id !== a.classId);
  if (!others.length) { toast('لا توجد صفوف أخرى في هذا الفصل الدراسي', { err: true }); return; }
  const r = await formBox({ title: `نسخ «${a.name}» إلى صفوف أخرى`, submit: 'نسخ', fields: others.map(c => ({ k: 'c' + c.id, label: `${c.name} (${c.students.length} طالب)`, type: 'check', value: false })) });
  if (!r) return;
  copyActTo(a, others.filter(c => r['c' + c.id]).map(c => c.id));
}
function moveAct(aid, dir) {
  const a = getAct(aid); const list = actsOf(a.classId).filter(x => !SCH() || x.kind === a.kind); const i = list.findIndex(x => x.id === aid); const j = i + dir;
  if (j < 0 || j >= list.length) { toast(dir < 0 ? 'هذا أول نشاط' : 'هذا آخر نشاط'); return; }
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((x, k) => { if (x.order !== k) store.patch('activities', x.id, { order: k }); });
  toast('تم تغيير الترتيب');
}
async function deleteAct(aid) {
  const a = getAct(aid);
  if (!await confirmBox({ title: 'حذف النشاط', msg: `حذف <b>${h(a.name)}</b> وجميع درجاته؟`, ok: 'حذف', danger: true })) return;
  store.remove('activities', aid);
  if (view.name === 'act') hback();
}
async function fillEmpty() {
  const a = getAct(view.aid); const c = getClass(view.cid);
  const r = await formBox({ title: 'تعبئة الخانات الفارغة', submit: 'تعبئة', fields: [{ k: 'v', label: `الدرجة (من ${fmtN(Number(a.max))})`, value: fmtN(Number(a.max)), inputmode: 'decimal', required: true }] });
  if (!r) return; const v = num(r.v); if (v == null || v < 0) { toast('قيمة غير صحيحة', { err: true }); return; }
  const g = {}; for (const s of c.students) if (!a.grades[s.id]) g[s.id] = { v, s: null };
  store.patch('activities', a.id, { grades: g }); toast(`تمت تعبئة الخانات الفارغة: ${Object.keys(g).length}`);
}
function commitGradeInput(el) {
  const a = getAct(view.aid); if (!a) return;
  const sid = el.dataset.sid; const cur = a.grades[sid] || null; const raw = el.value.trim();
  if (raw === '') { if (cur && cur.v != null && !cur.s) setGrade(a.id, sid, null); return; }
  const v = num(raw);
  if (v == null || v < 0) { toast('أدخل رقماً صحيحاً', { err: true }); el.classList.add('bad'); return; }
  if (v > Number(a.max)) toast(`تنبيه: الدرجة أكبر من العظمى (${fmtN(Number(a.max))})`, { err: true });
  if (cur && cur.v === v && !cur.s) return;
  setGrade(a.id, sid, { v, s: null });
}
function gradeCell(cid, aid, sid) {
  const c = getClass(cid), a = getAct(aid), s = studentOf(c, sid); if (!a || !s) return;
  const g = a.grades[sid] || {}; let st = g.s || null;
  openModal({
    title: s.name,
    body: `<div class="muted small" style="margin-bottom:8px">${h(a.name)} — الدرجة العظمى ${fmtN(Number(a.max))}</div>
      <div class="field"><input id="gv" class="inp" inputmode="decimal" enterkeyhint="done" value="${st ? '' : h(fmtN(g.v))}" placeholder="الدرجة" style="font-size:1.4rem;text-align:center;font-weight:700"></div>
      <div class="row" style="gap:6px">${['A', 'L', 'E'].map(k => `<button class="st-btn ${k} ${st === k ? 'on' : ''}" data-k="${k}" style="flex:1">${GS[k].s} · ${GS[k].l}</button>`).join('')}</div>
      <p class="tiny muted kb-hint" style="margin:10px 0 0">لوحة المفاتيح: ↓ أو Enter حفظ والانتقال للطالب التالي · ↑ السابق · غ غائب · م متأخر · ع لا يستحق</p>`,
    foot: `<button class="btn sec" data-clear>مسح</button><button class="btn" data-save>حفظ</button>`,
    onMount: el => {
      const inp = el.querySelector('#gv'); setTimeout(() => inp.focus(), 250);
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        st = st === b.dataset.k ? null : b.dataset.k;
        el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x.dataset.k === st));
        if (st) inp.value = '';
      });
      // dir: 0 حفظ فقط، 1 حفظ والانتقال للطالب التالي، -1 للسابق
      const save = (dir = 0) => {
        const v = num(inp.value);
        if (inp.value.trim() && (v == null || v < 0)) { toast('أدخل رقماً صحيحاً', { err: true }); return; }
        if (v != null && st) st = null;
        if (v != null && v > Number(a.max)) toast('تنبيه: الدرجة أكبر من العظمى', { err: true });
        const next = st ? { v: null, s: st } : v != null ? { v, s: null } : null;
        const old = g.s ? { v: null, s: g.s } : g.v != null ? { v: g.v, s: null } : null;
        if (JSON.stringify(next) !== JSON.stringify(old)) setGrade(aid, sid, next);
        const i = c.students.findIndex(x => x.id === sid); const ns = dir ? c.students[i + dir] : null;
        if (ns) closeModalThen(() => gradeCell(cid, aid, ns.id)); else { closeModal(); if (dir) setTimeout(() => focusCell(aid, sid), 350); }
      };
      el.querySelector('[data-save]').onclick = () => save();
      inp.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); save(e.shiftKey ? -1 : 1); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); save(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); save(-1); }
        else if (/^[aAغ]$/.test(e.key) || /^[lLم]$/.test(e.key) || /^[eEع]$/.test(e.key)) {
          // اختصارات: غ/A غائب، م/L متأخر، ع/E لا يستحق
          e.preventDefault(); const k = /^[aAغ]$/.test(e.key) ? 'A' : /^[lLم]$/.test(e.key) ? 'L' : 'E';
          st = k; inp.value = ''; el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x.dataset.k === st));
        }
      };
      el.querySelector('[data-clear]').onclick = () => { setGrade(aid, sid, null); closeModal(); };
    }
  });
}

// ---------- نموذج الدرجات في Excel (تنزيل واستيراد) ----------
const XL_ST = { A: 'غ', L: 'م', E: 'مع' };
const normNm = x => normDigits(String(x || '')).replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
// «اسم النشاط (من 10)» ← { name, max }
function parseActHead(x) {
  const t = String(x || '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(.*?)\s*[(（]\s*(?:من|out of|\/)?\s*([\d٠-٩.,]+)\s*(?:درجات|درجة)?\s*[)）]\s*$/i);
  return m ? { name: m[1].trim(), max: num(m[2]) } : { name: t, max: null };
}
// قيمة خانة ← درجة | حالة | فارغ | خطأ
function parseCellVal(v) {
  if (v == null || String(v).trim() === '') return { empty: true };
  if (typeof v === 'number') return { v };
  const t = normDigits(String(v)).trim();
  if (/^(غ|غائب|غياب|a|abs|absent)$/i.test(t)) return { s: 'A' };
  if (/^(م|متأخر|متاخر|تأخر|l|late)$/i.test(t)) return { s: 'L' };
  if (/^(مع|ع|لا يستحق|لايستحق|e|ex|exempt)$/i.test(t)) return { s: 'E' };
  if (/^[-—–ـ]+$/.test(t)) return { empty: true };
  const n = num(t); return n == null || n < 0 ? { bad: String(v) } : { v: n };
}
function xlActs(cid) { return SCH() ? actsOfKind(cid, gradeKind()) : actsOf(cid); }
async function gradesTemplate(cid) {
  const c = getClass(cid); const acts = xlActs(cid);
  if (!c.students.length) { toast('لا يوجد طلاب في هذا الصف', { err: true }); return; }
  const kindName = SCH() ? (gradeKind() === 'ca' ? 'التقويم المستمر' : 'الأنشطة الإضافية') : 'الدرجات';
  const head = ['م', 'اسم الطالب', ...acts.map(a => `${a.name} (من ${fmtN(Number(a.max))})`)];
  if (!SCH() || gradeKind() === 'ex') head.push('نشاط جديد (من 10)');
  const rows = [head, ...c.students.map((s, i) => [i + 1, s.name, ...acts.map(a => { const g = a.grades[s.id]; return !g ? '' : g.s ? XL_ST[g.s] : g.v != null ? Number(g.v) : ''; })])];
  const help = [['طريقة الاستخدام'], [''],
    ['1. اكتب الدرجات في ورقة «' + kindName + '» تحت كل نشاط، ولا تغيّر أسماء الطلاب.'],
    ['2. الحالات: غ = غائب، م = متأخر، مع = لا يستحق (تُحسب صفراً).'],
    ['3. الخانة الفارغة لا تغيّر شيئاً (إلا إذا اخترت مسح الفارغ عند الاستيراد).'],
    [SCH() && gradeKind() === 'ca' ? '4. أنشطة التقويم المستمر ثابتة: لا تضف أعمدة جديدة.' : '4. لإضافة نشاط جديد اكتب اسمه في رأس عمود فارغ هكذا: اسم النشاط (من 10)'],
    ['5. ثم من السجل: جدول الدرجات ← Excel ← استيراد الدرجات.']];
  // ورقة مخفية بأرقام الطلاب والأنشطة لمطابقة دقيقة عند الاستيراد
  const ids = [['sijil-grades', cid, ...acts.map(a => a.id)], ...c.students.map(s => [s.id, s.name])];
  const f = await withBusy('جارٍ إنشاء الملف', () => makeXlsx([
    { name: kindName, rows, cols: [5, 32, ...acts.map(() => 14), 16] },
    { name: 'تعليمات', rows: help, cols: [90] },
    { name: '_ids', rows: ids, cols: [24, 30] }], safeName(`نموذج ${kindName} ${c.name}`) + '.xlsx'));
  if (f) fileReady(f);
}
async function gradesImport(cid) {
  const f = await pickFile('.xlsx,.xls,.csv,.ods'); if (!f) return;
  let wb;
  try { await loadLib('xlsx'); const X = window.XLSX;
    wb = /\.csv$/i.test(f.name) ? X.read(await f.text(), { type: 'string', raw: true }) : X.read(await f.arrayBuffer(), { type: 'array' });
  } catch (e) { toast('تعذّرت قراءة الملف', { err: true }); return; }
  const X = window.XLSX; const sheetRows = n => X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
  const c = getClass(cid); const acts = xlActs(cid);
  const canCreate = !SCH() || gradeKind() === 'ex';
  // أرقام مخفية (إن كان الملف من نموذج السجل)
  const idSheet = wb.SheetNames.includes('_ids') ? sheetRows('_ids') : null;
  const idActs = idSheet && idSheet[0]?.[0] === 'sijil-grades' ? idSheet[0].slice(2) : null;
  const idStud = idSheet ? Object.fromEntries(idSheet.slice(1).filter(r => r[0]).map(r => [normNm(r[1]), String(r[0])])) : {};
  // أول ورقة فيها عمود «اسم الطالب»
  let rows = null, hr = -1;
  for (const n of wb.SheetNames.filter(n => n !== '_ids' && n !== 'تعليمات')) {
    const r = sheetRows(n); const i = r.slice(0, 15).findIndex(row => row.some(v => /اسم|الطالب|name/i.test(String(v))));
    if (i >= 0) { rows = r; hr = i; break; }
  }
  if (!rows) { toast('لم أجد عمود «اسم الطالب» في الملف', { err: true, ms: 4000 }); return; }
  const head = rows[hr]; const nameCol = head.findIndex(v => /اسم|الطالب|name/i.test(String(v)));
  // مطابقة الأعمدة بالأنشطة
  const byName = new Map(acts.map(a => [normNm(a.name), a]));
  const cols = []; const newCols = []; const skipped = [];
  head.forEach((v, j) => {
    if (j === nameCol || String(v).trim() === '' || /^(م$|#|رقم|المجموع|النسبة|total)/i.test(String(v).trim())) return;
    const p = parseActHead(v);
    const byId = idActs && head === rows[hr] && idActs[j - 2] && acts.find(a => a.id === idActs[j - 2]) && normNm(acts.find(a => a.id === idActs[j - 2]).name) === normNm(p.name) ? acts.find(a => a.id === idActs[j - 2]) : null;
    const a = byId || byName.get(normNm(p.name));
    if (a) cols.push({ j, a });
    else if (canCreate && p.name && p.max > 0 && rows.slice(hr + 1).some(r => !parseCellVal(r[j]).empty)) newCols.push({ j, name: p.name, max: p.max });
    else skipped.push(String(v).trim());
  });
  // مطابقة الطلاب
  const sByName = new Map(c.students.map(s => [normNm(s.name), s]));
  const matched = []; const unknown = [];
  for (const r of rows.slice(hr + 1)) {
    const nm = String(r[nameCol] ?? '').trim(); if (!nm) continue;
    const s = c.students.find(x => x.id === idStud[normNm(nm)]) || sByName.get(normNm(nm));
    if (s) matched.push({ s, r }); else unknown.push(nm);
  }
  if (!cols.length && !newCols.length) { toast('لم أجد أعمدة أنشطة مطابقة في الملف', { err: true, ms: 4000 }); return; }
  // حساب التغييرات
  const plan = (clearEmpty) => {
    const upd = {}; let n = 0; const bad = []; const over = [];
    const add = (key, sid, g) => { (upd[key] = upd[key] || {})[sid] = g; n++; };
    for (const { s, r } of matched) {
      for (const { j, a } of cols) {
        const x = parseCellVal(r[j]); const cur = a.grades[s.id];
        if (x.bad) { bad.push(`${s.name}: ${x.bad}`); continue; }
        if (x.empty) { if (clearEmpty && cur) add(a.id, s.id, DEL); continue; }
        const g = x.s ? { v: null, s: x.s } : { v: x.v, s: null };
        if (x.v != null && x.v > Number(a.max)) over.push(`${s.name} — ${a.name}: ${fmtN(x.v)}`);
        if (cur && (cur.s || null) === g.s && (cur.s ? true : Number(cur.v) === g.v)) continue;
        add(a.id, s.id, g);
      }
      for (const { j, name } of newCols) {
        const x = parseCellVal(r[j]); if (x.bad) { bad.push(`${s.name}: ${x.bad}`); continue; } if (x.empty) continue;
        add('new:' + j + ':' + name, s.id, x.s ? { v: null, s: x.s } : { v: x.v, s: null });
      }
    }
    return { upd, n, bad, over };
  };
  const list = (t, arr) => arr.length ? `<details style="margin-top:6px"><summary class="small" style="color:var(--a)">${t} (${arr.length})</summary><div class="tiny muted">${arr.slice(0, 40).map(h).join('<br>')}${arr.length > 40 ? '<br>…' : ''}</div></details>` : '';
  openModal({
    title: 'استيراد الدرجات',
    body: `<div class="small"><div class="muted">${h(f.name)}</div>
      <div>الطلاب المطابقون: <b>${matched.length}</b> من ${c.students.length}</div>
      <div>الأنشطة: ${cols.map(x => `<span class="tag">${h(x.a.name)}</span>`).join(' ') || '—'}</div>
      ${newCols.length ? `<div style="margin-top:4px">أنشطة جديدة ستُنشأ: ${newCols.map(x => `<span class="tag">${h(x.name)} (${fmtN(x.max)})</span>`).join(' ')}</div>` : ''}</div>
      ${list('طلاب في الملف غير موجودين في الصف (سيُتجاهلون)', unknown)}
      ${list('أعمدة غير مطابقة (ستُتجاهل)', skipped)}
      <label class="check" style="margin-top:10px"><input type="checkbox" id="xi-clear"> مسح الدرجات المرصودة التي تركتها فارغة في الملف</label>
      <div id="xi-sum" class="card tight" style="margin:10px 0 0;padding:10px"></div>`,
    foot: `<button class="btn sec" data-close>إلغاء</button><button class="btn" id="xi-go">استيراد</button>`,
    onMount: el => {
      const sum = el.querySelector('#xi-sum'), go = el.querySelector('#xi-go'), clr = el.querySelector('#xi-clear');
      const show = () => { const p = plan(clr.checked);
        sum.innerHTML = `<b>${p.n ? `سيتم تحديث ${p.n} من الدرجات` : 'لا توجد تغييرات — الدرجات في الملف مطابقة للسجل'}</b>${list('قيم غير مفهومة (ستُتجاهل)', p.bad)}${list('درجات أكبر من العظمى (ستُرصد كما هي)', p.over)}`;
        go.disabled = !p.n; };
      clr.onchange = show; show();
      go.onclick = () => {
        const p = plan(clr.checked); const puts = [];
        let order = Math.max(0, ...actsOfKind(cid, 'ex').map(x => x.order ?? 0));
        for (const [key, g] of Object.entries(p.upd)) {
          if (key.startsWith('new:')) {
            const nc = newCols.find(x => key === 'new:' + x.j + ':' + x.name);
            puts.push({ c: 'activities', id: rid(), data: { classId: cid, name: nc.name, max: nc.max, date: today(), order: ++order, created: Date.now(), grades: Object.fromEntries(Object.entries(g).filter(([, v]) => v !== DEL)) } });
          } else store.patch('activities', key, { grades: g });
        }
        if (puts.length) store.putMany(puts);
        closeModal(); toast(`تم استيراد ${p.n} من الدرجات`, { ms: 3500 });
      };
    }
  });
}
function exportGrades(cid) {
  const c = getClass(cid); const acts = actsOf(cid);
  if (!acts.length) { toast('لا توجد أنشطة للتصدير', { err: true }); return; }
  openModal({
    title: 'تصدير الدرجات',
    body: `<div class="field"><label>عنوان الكشف</label><input class="inp" id="ex-title" value="${h('كشف درجات الصف ' + c.name)}"></div>
      <div class="row" style="justify-content:space-between"><b class="small">اختر الأنشطة والاختبارات</b><span><button class="btn sm ghost" data-all="1">الكل</button><button class="btn sm ghost" data-all="0">لا شيء</button></span></div>
      <div id="ex-acts">${acts.map(a => `<label class="check"><input type="checkbox" value="${a.id}" checked> <span class="grow">${h(a.name)}</span> <span class="muted small">من ${fmtN(Number(a.max))}</span></label>`).join('')}</div>
      <hr style="border:0;border-top:1px solid var(--ln)">
      <label class="check"><input type="checkbox" id="ex-tot" checked> إضافة المجموع</label>
      <label class="check"><input type="checkbox" id="ex-pct" checked> إضافة النسبة المئوية</label>
      <label class="check"><input type="checkbox" id="ex-avg"> إضافة صف متوسط كل نشاط</label>
      <label class="check"><input type="checkbox" id="ex-sign"> خانات التوقيع (PDF)</label>`,
    foot: `<button class="btn sec" data-x="xlsx">${icon('sheet', 18)} Excel</button><button class="btn" data-x="pdf">${icon('file', 18)} PDF</button>`,
    onMount: el => {
      el.querySelectorAll('[data-all]').forEach(b => b.onclick = () => el.querySelectorAll('#ex-acts input').forEach(i => i.checked = b.dataset.all === '1'));
      el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
        const ids = new Set($$('#ex-acts input:checked', el).map(i => i.value));
        const sel = acts.filter(a => ids.has(a.id));
        if (!sel.length) { toast('اختر نشاطاً واحداً على الأقل', { err: true }); return; }
        const o = { title: el.querySelector('#ex-title').value.trim() || 'كشف الدرجات', tot: el.querySelector('#ex-tot').checked, pct: el.querySelector('#ex-pct').checked, avg: el.querySelector('#ex-avg').checked, sign: el.querySelector('#ex-sign').checked };
        closeModalThen(async () => { const f = await withBusy('جارٍ إنشاء الملف', () => b.dataset.x === 'pdf' ? gradesPdf(c, sel, o) : gradesXlsx(c, sel, o)); if (f) fileReady(f); });
      });
    }
  });
}
function gradesPdf(c, acts, o) {
  const tl = termLabel(c.y, c.t); const maxSum = acts.reduce((n, a) => n + (Number(a.max) || 0), 0);
  const cls = { 'g-a': 'ga', 'g-l': 'gl', 'g-e': 'ge' };
  const avgRow = o.avg ? `<tr class="tot"><td></td><td class="n">المتوسط</td>${acts.map(a => { const s = actStats(a, c.students); return `<td>${s.avg == null ? '' : fmtN(s.avg)}</td>`; }).join('')}${o.tot ? '<td></td>' : ''}${o.pct ? '<td></td>' : ''}</tr>` : '';
  const body = pdfHeader(S().teacher || {}, o.title, { sub: `الصف ${c.name}`, ...tl }) +
    `<table><thead><tr><th>م</th><th>اسم الطالب</th>${acts.map(a => `<th>${h(a.name)}<br><small>(${fmtN(Number(a.max))})</small></th>`).join('')}
    ${o.tot ? `<th>المجموع<br><small>(${fmtN(maxSum)})</small></th>` : ''}${o.pct ? '<th>النسبة</th>' : ''}</tr></thead><tbody>
    ${c.students.map((s, i) => { const t = totalOf(acts, s.id);
      return `<tr><td>${i + 1}</td><td class="n">${h(s.name)}</td>${acts.map(a => { const v = cellView(a.grades[s.id]); return `<td class="${cls[v.c] || ''}">${h(v.t)}</td>`; }).join('')}
      ${o.tot ? `<td class="tot">${fmtN(t.sum)}${t.mx !== maxSum ? ` / ${fmtN(t.mx)}` : ''}</td>` : ''}${o.pct ? `<td class="tot">${t.pct == null ? '' : fmtN(t.pct) + '%'}</td>` : ''}</tr>`; }).join('')}
    ${avgRow}</tbody></table>
    <div class="legend"><span>غ = غائب</span><span>م = متأخر</span><span>مع = لا يستحق</span><span>كل الحالات تُحسب صفراً في المجموع</span></div>
    ${o.sign ? `<div class="sign"><div>توقيع المعلم: ....................</div><div>توقيع مدير المدرسة: ....................</div></div>` : ''}`;
  return makePdf(body, safeName(o.title) + '.pdf', { landscape: acts.length > 6 });
}
function gradesXlsx(c, acts, o) {
  const maxSum = acts.reduce((n, a) => n + (Number(a.max) || 0), 0);
  const head = ['م', 'اسم الطالب', ...acts.map(a => `${a.name} (${fmtN(Number(a.max))})`)];
  if (o.tot) head.push(`المجموع (${fmtN(maxSum)})`); if (o.pct) head.push('النسبة %');
  const rows = [head];
  c.students.forEach((s, i) => {
    const t = totalOf(acts, s.id);
    const r = [i + 1, s.name, ...acts.map(a => { const g = a.grades[s.id]; if (!g) return ''; if (!g.s && g.v != null) return Number(g.v); return cellView(g).t; })];
    if (o.tot) r.push(t.sum); if (o.pct) r.push(t.pct == null ? '' : Math.round(t.pct * 100) / 100);
    rows.push(r);
  });
  if (o.avg) rows.push(['', 'المتوسط', ...acts.map(a => { const s = actStats(a, c.students); return s.avg == null ? '' : Math.round(s.avg * 100) / 100; })]);
  return makeXlsx([{ name: 'الدرجات', rows, cols: [5, 30, ...acts.map(() => 12), 12, 10] }], safeName(o.title) + '.xlsx');
}

// ---------- تقرير الطالب ----------
// جدول درجات بمجموعه الخاص (التقويم المستمر بلا عمود تاريخ لأن أنشطته بلا تواريخ)
function reportGradesTable(title, list, sid, { dates = true } = {}) {
  if (!list.length) return '';
  const t = totalOf(list, sid); const cls = { 'g-a': 'ga', 'g-l': 'gl', 'g-e': 'ge' };
  return `<div style="page-break-inside:avoid"><h4>${title}</h4><table><thead><tr><th>النشاط / الاختبار</th>${dates ? '<th style="width:18%">التاريخ</th>' : ''}<th style="width:18%">الدرجة العظمى</th><th style="width:22%">درجة الطالب</th></tr></thead><tbody>
    ${list.map(x => { const v = cellView(x.grades[sid]); return `<tr><td class="w">${h(x.name)}</td>${dates ? `<td>${x.date ? fmtD(x.date) : ''}</td>` : ''}<td>${fmtN(Number(x.max))}</td><td class="${cls[v.c] || ''}">${h(v.t) || '—'}</td></tr>`; }).join('')}
    <tr class="tot"><td class="w">المجموع</td>${dates ? '<td></td>' : ''}<td>${fmtN(t.mx)}</td><td>${t.graded ? `${fmtN(t.sum)}${t.pct == null ? '' : ` — ${fmtN(t.pct)}%`}` : '—'}</td></tr></tbody></table></div>`;
}
// الملاحظات المتشابهة في سطر واحد: عددها وتاريخ آخرها ومجموع نقاطها (الإيجابية أولاً ثم التي تحتاج تحسين)
function reportNotesTable(notes) {
  if (!notes.length) return '';
  const groups = new Map();
  for (const n of notes) {
    const type = n.type === 'pos' ? 'pos' : 'imp'; const text = String(n.text || '').replace(/\s+/g, ' ').trim(); const key = type + '|' + text;
    const g = groups.get(key) || { type, text, count: 0, pts: 0, last: '' };
    g.count++; g.pts += signedPts(n); if ((n.date || '') > g.last) g.last = n.date;
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((x, y) => (x.type === y.type ? 0 : x.type === 'pos' ? -1 : 1) || (x.last < y.last ? 1 : x.last > y.last ? -1 : 0));
  return `<h4>الملاحظات والنقاط</h4><table><thead><tr><th>الملاحظة</th><th style="width:16%">النوع</th><th style="width:10%">العدد</th><th style="width:18%">تاريخ آخر ملاحظة</th><th style="width:12%">النقاط</th></tr></thead><tbody>
    ${list.map(g => `<tr><td class="w">${h(g.text)}</td><td>${g.type === 'pos' ? 'إيجابية' : 'تحتاج تحسين'}</td><td>${g.count}</td><td>${fmtD(g.last)}</td><td class="${g.type === 'pos' ? '' : 'ga'}" dir="ltr">${fmtSigned(g.pts) || '0'}</td></tr>`).join('')}
    <tr class="tot"><td class="w">المجموع</td><td></td><td>${notes.length}</td><td></td><td dir="ltr">${fmtSigned(notes.reduce((x, n) => x + signedPts(n), 0)) || '0'}</td></tr></tbody></table>`;
}
function studentPdf(cid, sid) {
  const c = getClass(cid); const s = studentOf(c, sid); const acts = actsOf(cid);
  const a = attStats(cid).get(sid); const notes = notesOf(cid, sid); const tl = termLabel(c.y, c.t);
  // في وضع المدرسة: التقويم المستمر منفصل عن الأنشطة الإضافية، ولكل منهما مجموعه
  const gradesHtml = SCH()
    ? reportGradesTable('التقويم المستمر', actsOfKind(cid, 'ca'), sid, { dates: false }) + reportGradesTable('الأنشطة الإضافية', actsOfKind(cid, 'ex'), sid)
    : reportGradesTable('الدرجات', acts, sid);
  const body = pdfHeader(S().teacher || {}, 'تقرير الطالب', { sub: s.name, ...tl }) +
    `<table class="kv"><tr><td>اسم الطالب</td><td>${h(s.name)}</td><td>الصف</td><td>${h(c.name)}</td></tr>
     <tr><td>تاريخ الميلاد</td><td>${s.birth ? fmtD(s.birth) : '—'}</td><td>هاتف ولي الأمر</td><td dir="ltr">${h(s.phone || '—')}</td></tr></table>
    <h4>الحضور</h4><table><tr><th>حاضر</th><th>غائب</th><th>متأخر</th><th>غياب بعذر</th></tr><tr><td>${a.P}</td><td class="ga">${a.A}</td><td class="gl">${a.L}</td><td>${a.E}</td></tr></table>
    ${a.dates.A.length ? `<div style="font-size:11px">أيام الغياب: ${a.dates.A.map(fmtD).join('، ')}</div>` : ''}
    ${gradesHtml}
    ${reportNotesTable(notes)}
    <div class="sign"><div>توقيع المعلم: ....................</div><div>توقيع ولي الأمر: ....................</div></div>`;
  return makePdf(body, safeName(`تقرير ${s.name}`) + '.pdf');
}

// ---------- القرعة ----------
function openPicker(cid) {
  let excl = true, spinning = false, shown = null, timer = null;
  const m = openModal({ title: 'اختيار طالب عشوائي', body: '<div id="pk"></div>', onClose: () => clearInterval(timer), onMount: el => draw(el) });
  m.refresh = () => { if (!spinning) draw(m.el); };
  function eligible(c) { const recs = attOn(c.id, today()); return c.students.filter(s => !(excl && recs && (recs[s.id] === 'A' || recs[s.id] === 'E'))); }
  function draw(el) {
    const c = getClass(cid); if (!c) return; const counts = c.picker || {}; const s = shown ? studentOf(c, shown) : null;
    const list = [...c.students].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
    el.querySelector('#pk').innerHTML = `<div class="picker-stage">${s ? avatar(s, 'lg') : `<div class="pk-ic">${icon('dice', 44)}</div>`}
      <div class="picker-name ${s ? 'win' : ''}" id="pk-name">${s ? h(s.name) : 'جاهز للاختيار'}</div>${s ? `<div class="muted small">اختير ${counts[s.id] || 0} مرة</div>` : `<div class="muted small">${eligible(c).length} طالب مشارك</div>`}</div>
      <button class="btn block" id="pk-go" style="min-height:54px;font-size:1.15rem">${icon('dice', 22)} اختر طالباً</button>
      <label class="check"><input type="checkbox" id="pk-ex" ${excl ? 'checked' : ''}> استبعاد الغائبين اليوم</label>
      <div class="row" style="justify-content:space-between"><b class="small">العدّاد (يُختار الأقل حظاً أولاً)</b><span>
        <button class="btn sm ghost" id="pk-undo" ${c.pickLast ? '' : 'disabled'}>تراجع</button><button class="btn sm ghost" id="pk-reset" style="color:var(--a)">تصفير العداد</button></span></div>
      <div class="chips" style="margin-top:6px">${list.map(x => `<span class="pill ${counts[x.id] ? 'p' : ''}">${h(x.name)} · ${counts[x.id] || 0}</span>`).join('')}</div>`;
    el.querySelector('#pk-ex').onchange = e => { excl = e.target.checked; draw(el); };
    el.querySelector('#pk-go').onclick = () => go(el);
    el.querySelector('#pk-undo').onclick = () => {
      const c2 = getClass(cid); const last = c2.pickLast; if (!last) return; const n = (c2.picker || {})[last] || 0;
      store.patch('classes', cid, { picker: { [last]: n > 1 ? n - 1 : DEL }, pickLast: DEL }); shown = null; draw(el);
    };
    el.querySelector('#pk-reset').onclick = async () => {
      if (!await confirmBox({ title: 'تصفير العداد', msg: 'سيتم تصفير عدد مرات الاختيار لجميع طلاب الصف.', ok: 'تصفير', danger: true })) return;
      store.patch('classes', cid, { picker: DEL, pickLast: DEL }); shown = null; draw(m.el); toast('تم تصفير العداد');
    };
  }
  function go(el) {
    if (spinning) return; const c = getClass(cid); const pool = eligible(c);
    if (!pool.length) { toast('لا يوجد طلاب للاختيار', { err: true }); return; }
    const counts = c.picker || {}; const minC = Math.min(...pool.map(s => counts[s.id] || 0));
    let cand = pool.filter(s => (counts[s.id] || 0) === minC);
    if (cand.length > 1 && c.pickLast) cand = cand.filter(s => s.id !== c.pickLast);
    const win = cand[Math.floor(Math.random() * cand.length)];
    spinning = true; const nameEl = el.querySelector('#pk-name'); el.querySelector('#pk-go').disabled = true;
    nameEl.classList.remove('win'); nameEl.classList.add('spin'); let t = 0;
    timer = setInterval(() => {
      nameEl.textContent = pool[Math.floor(Math.random() * pool.length)].name; t += 70;
      if (t >= 1400) {
        clearInterval(timer); spinning = false; shown = win.id;
        store.patch('classes', cid, { picker: { [win.id]: (counts[win.id] || 0) + 1 }, pickLast: win.id });
        navigator.vibrate?.(60); draw(el);
      }
    }, 70);
  }
}

// ---------- السنوات والفصول ----------
const yearsCopy = () => JSON.parse(JSON.stringify(S().years || []));
async function yearAdd() {
  const last = (S().years || []).at(-1)?.name || '2026 / 2027'; const m = last.match(/(\d{4})\D+(\d{4})/);
  const def = m ? `${+m[1] + 1} / ${+m[2] + 1}` : '';
  const r = await formBox({ title: 'سنة دراسية جديدة', fields: [{ k: 'name', label: 'السنة الدراسية', value: def, required: true }, { k: 'cur', label: 'اجعلها الحالية (الفصل الأول)', type: 'check', value: true }] });
  if (!r) return; const y = { id: rid(), name: r.name, terms: [{ id: rid(), name: 'الفصل الدراسي الأول' }, { id: rid(), name: 'الفصل الدراسي الثاني' }] };
  const p = { years: [...yearsCopy(), y] }; if (r.cur) p.cur = { y: y.id, t: y.terms[0].id };
  setS(p);
}
async function yearRename(yid) {
  const ys = yearsCopy(); const y = ys.find(x => x.id === yid);
  const r = await formBox({ title: 'تعديل السنة', fields: [{ k: 'name', label: 'السنة الدراسية', value: y.name, required: true }] });
  if (r) { y.name = r.name; setS({ years: ys }); }
}
async function yearDel(yid) {
  if (Object.values(store.state.classes).some(c => c.y === yid)) { toast('لا يمكن حذف سنة تحتوي صفوفاً. احذف الصفوف أولاً.', { err: true }); return; }
  const ys = yearsCopy().filter(y => y.id !== yid);
  if (!await confirmBox({ title: 'حذف السنة', msg: 'حذف هذه السنة الدراسية وفصولها؟', ok: 'حذف', danger: true })) return;
  const p = { years: ys }; if (S().cur?.y === yid) p.cur = ys[0] ? { y: ys[0].id, t: ys[0].terms?.[0]?.id || '' } : { y: '', t: '' };
  setS(p);
}
async function termAdd(yid) {
  const ys = yearsCopy(); const y = ys.find(x => x.id === yid);
  const r = await formBox({ title: 'فصل دراسي جديد', fields: [{ k: 'name', label: 'اسم الفصل', value: `الفصل الدراسي ${['الأول', 'الثاني', 'الثالث', 'الرابع'][y.terms.length] || ''}`, required: true }] });
  if (r) { y.terms.push({ id: rid(), name: r.name }); setS({ years: ys }); }
}
async function termRename(yid, tid) {
  const ys = yearsCopy(); const t = ys.find(x => x.id === yid).terms.find(x => x.id === tid);
  const r = await formBox({ title: 'تعديل الفصل', fields: [{ k: 'name', label: 'اسم الفصل', value: t.name, required: true }] });
  if (r) { t.name = r.name; setS({ years: ys }); }
}
async function termDel(yid, tid) {
  if (Object.values(store.state.classes).some(c => c.y === yid && c.t === tid)) { toast('لا يمكن حذف فصل يحتوي صفوفاً. احذف الصفوف أولاً.', { err: true }); return; }
  if (!await confirmBox({ title: 'حذف الفصل', msg: 'حذف هذا الفصل الدراسي؟', ok: 'حذف', danger: true })) return;
  const ys = yearsCopy(); const y = ys.find(x => x.id === yid); y.terms = y.terms.filter(t => t.id !== tid);
  const p = { years: ys }; if (S().cur?.t === tid) p.cur = { y: yid, t: y.terms[0]?.id || '' };
  setS(p);
}
function openTermPicker() {
  const s = S();
  openModal({
    title: 'السنة والفصل الدراسي',
    body: (s.years || []).map(y => `<div class="small muted" style="margin:10px 0 2px;font-weight:700">العام الدراسي ${h(y.name)}</div>
      ${(y.terms || []).map(t => `<label class="check"><input type="radio" name="tp" value="${y.id}|${t.id}" ${s.cur?.y === y.id && s.cur?.t === t.id ? 'checked' : ''}> ${h(t.name)}</label>`).join('')}`).join('') +
      `<button class="btn sec block" style="margin-top:12px" data-manage>إدارة السنوات والفصول</button>`,
    onMount: el => {
      el.querySelectorAll('input[name=tp]').forEach(r => r.onchange = () => { const [y, t] = r.value.split('|'); setS({ cur: { y, t } }); closeModalThen(() => toast('تم التبديل')); });
      el.querySelector('[data-manage]').onclick = () => closeModalThen(() => nav({ name: 'settings' }));
    }
  });
}

// ---------- قوالب الملاحظات ----------
async function tplEdit(type, i) {
  const T = JSON.parse(JSON.stringify(S().notes || { pos: [], imp: [] })); T[type] = T[type] || [];
  const items = tplItems(type); const cur = i == null ? { t: '', p: 1 } : items[i];
  const r = await formBox({ title: i == null ? 'ملاحظة جديدة' : 'تعديل الملاحظة', fields: [
    { k: 't', label: type === 'pos' ? 'ملاحظة إيجابية' : 'ملاحظة تحتاج تحسين', value: cur.t, required: true },
    { k: 'p', label: type === 'pos' ? 'النقاط التي تُضاف للطالب' : 'النقاط التي تُخصم من الطالب', value: fmtN(cur.p), inputmode: 'decimal', required: true }] });
  if (!r) return; const pv = Math.abs(num(r.p) ?? 1);
  if (i == null) items.push({ t: r.t, p: pv }); else items[i] = { t: r.t, p: pv };
  setS({ notes: { [type]: items } });
}

// ---------- الأمان ----------
let unlocked = SS.get('sj_unlock') === '1';
let lockEl = null;
const pinHash = pin => sha256(`${store.uid}:${pin}`);
async function pinSet() {
  const r = await formBox({ title: 'رمز قفل التطبيق', fields: [
    { k: 'a', label: 'الرمز الجديد (4 إلى 6 أرقام)', type: 'password', inputmode: 'numeric', maxlength: 6, required: true },
    { k: 'b', label: 'تأكيد الرمز', type: 'password', inputmode: 'numeric', maxlength: 6, required: true }] });
  if (!r) return; const a = normDigits(r.a), b = normDigits(r.b);
  if (!/^\d{4,6}$/.test(a)) { toast('الرمز يجب أن يكون من 4 إلى 6 أرقام', { err: true }); return; }
  if (a !== b) { toast('الرمزان غير متطابقين', { err: true }); return; }
  setS({ pin: { hash: await pinHash(a) } }); unlocked = true; SS.set('sj_unlock', '1');
  toast('تم تفعيل رمز القفل');
}
async function pinDel() {
  const r = await formBox({ title: 'إيقاف رمز القفل', submit: 'إيقاف', fields: [{ k: 'a', label: 'أدخل الرمز الحالي', type: 'password', inputmode: 'numeric', maxlength: 6, required: true }] });
  if (!r) return;
  if (await pinHash(normDigits(r.a)) !== S().pin?.hash) { toast('الرمز غير صحيح', { err: true }); return; }
  setS({ pin: null }); toast('تم إيقاف رمز القفل');
}
function checkLock() {
  if (phase !== 'app' || !store.ready || lockEl) return;
  if (S().pin?.hash && !unlocked) showLock();
}
function showLock() {
  let pin = '';
  lockEl = document.createElement('div'); lockEl.className = 'lock';
  lockEl.innerHTML = `<img class="logo" src="icons/icon-192.png" alt="" style="width:64px;height:64px;margin:0"><div style="font-weight:700;font-size:1.15rem">أدخل رمز القفل</div>
    <div class="pin-dots">${'<i></i>'.repeat(6)}</div>
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="forgot" style="font-size:.85rem">نسيت؟</button><button data-k="0">0</button><button data-k="del" aria-label="حذف رقم">${icon('erase', 26)}</button></div>`;
  document.body.appendChild(lockEl);
  const dots = lockEl.querySelector('.pin-dots');
  const paint = () => dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const unlock = () => { unlocked = true; SS.set('sj_unlock', '1'); lockEl.remove(); lockEl = null; };
  const fail = () => { dots.classList.remove('err'); void dots.offsetWidth; dots.classList.add('err'); navigator.vibrate?.(120); pin = ''; paint(); };
  lockEl.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'del') { pin = pin.slice(0, -1); paint(); return; }
    if (k === 'forgot') { forgotPin(unlock); return; }
    if (pin.length >= 6) return;
    pin += k; paint();
    if (pin.length >= 4) {
      const ok = (await pinHash(pin)) === S().pin?.hash;
      if (ok) unlock(); else if (pin.length === 6) fail();
    }
  });
}
async function forgotPin(unlock) {
  if (store.mode === 'cloud') {
    const r = await formBox({ title: 'إعادة تعيين رمز القفل', submit: 'تحقق', fields: [{ k: 'p', label: 'أدخل رمز الدخول لحسابك', type: 'password', required: true }] });
    if (!r) return;
    try { await store.verifyPassword(r.p); setS({ pin: null }); unlock(); toast('تم إيقاف رمز القفل — يمكنك تفعيله من جديد من الإعدادات'); }
    catch (e) { toast('رمز الدخول غير صحيح', { err: true }); }
  } else if (await confirmBox({ title: 'إعادة تعيين', msg: 'في الوضع التجريبي سيتم إيقاف رمز القفل مباشرة.', ok: 'إيقاف الرمز' })) { setS({ pin: null }); unlock(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { SS.set('sj_hidden', String(Date.now())); return; }
  const t = +SS.get('sj_hidden') || 0;
  if (t && S().pin?.hash && Date.now() - t >= (Number(S().lockMin ?? 5) * 60000)) { unlocked = false; SS.del('sj_unlock'); checkLock(); }
});

// ---------- النسخ الاحتياطي ----------
function backupExport() {
  const data = { app: 'sijil', v: 1, exportedAt: new Date().toISOString(), data: store.dump() };
  const f = new File([JSON.stringify(data)], `نسخة-سجل-المعلم-${today()}.json`, { type: 'application/json' });
  fileReady(f);
}
async function backupImport() {
  const f = await pickFile('.json,application/json'); if (!f) return;
  let obj; try { obj = JSON.parse(await f.text()); } catch (e) { toast('الملف غير صالح', { err: true }); return; }
  if (obj?.app !== 'sijil' || !obj.data) { toast('هذا الملف ليس نسخة احتياطية من سجل المعلم', { err: true }); return; }
  const n = Object.keys(obj.data.classes || {}).length;
  const when = obj.exportedAt ? new Date(obj.exportedAt).toLocaleString('ar-OM') : '';
  if (!await confirmBox({ title: 'استيراد نسخة احتياطية', msg: `النسخة بتاريخ <b>${h(when)}</b> وتحتوي <b>${n}</b> صف.<br>سيتم <b>استبدال جميع البيانات الحالية</b> بمحتوى النسخة. يُنصح بحفظ نسخة من بياناتك الحالية أولاً.`, ok: 'استبدال البيانات', danger: true })) return;
  settingsChecked = true; unlocked = true; SS.set('sj_unlock', '1');
  await withBusy('جارٍ استيراد البيانات', () => store.replaceAll(obj.data));
  nav({ name: 'home' }, true); toast('تم استيراد النسخة بنجاح');
}

// ---------- النسخ الاحتياطية السحابية ----------
const bk = { list: null, loading: false, err: '' };
const BK_KIND = { manual: ['pin', 'يدوية'], auto: ['refresh', 'تلقائية'], safety: ['buoy', 'احتياطية'] };
const AUTO_KEEP = 7, SAFETY_KEEP = 5;
function fmtDT(ms) {
  const d = new Date(ms); let hh = d.getHours(); const ap = hh < 12 ? 'ص' : 'م'; hh = hh % 12 || 12;
  return `${dayName(ymd(d))} ${fmtD(ymd(d))} — الساعة ${hh}:${pad(d.getMinutes())} ${ap}`;
}
async function loadBackups() {
  if (bk.loading) return; bk.loading = true; bk.err = '';
  try { bk.list = await store.backupList(); } catch (e) { console.error(e); bk.err = 'تعذّر تحميل قائمة النسخ — تحقق من الاتصال'; bk.list = []; }
  bk.loading = false; if (view.name === 'settings') scheduleRender();
}
function backupSection() {
  if (bk.list === null && !bk.loading) setTimeout(loadBackups, 0);
  const auto = S().autoBackup !== false;
  const rows = (bk.list || []).map(b => {
    const [ic, kl] = BK_KIND[b.kind] || BK_KIND.manual; const c = b.counts || {};
    return `<div class="item" style="align-items:flex-start"><span class="g-ic">${icon(ic, 18)}</span>
      <div class="grow"><b class="small">${fmtDT(b.at)}</b>
        <div class="tiny muted">نسخة ${kl}${b.note ? ' · ' + h(b.note) : ''} · ${c.classes ?? 0} صف · ${c.students ?? 0} طالب · ${c.activities ?? 0} نشاط</div></div>
      <button class="btn sm sec" data-a="cbk-restore" data-id="${b.id}">استرجاع</button>
      <button class="mini-btn" data-a="cbk-del" data-id="${b.id}" aria-label="حذف النسخة">${icon('trash', 16)}</button></div>`;
  }).join('');
  return `<div class="card">
    <p class="small muted" style="margin-top:0">نسخة كاملة من كل البيانات (الصفوف، الطلاب، الحضور، الدرجات، الملاحظات، الصور والإعدادات) تُحفظ ${store.mode === 'demo' ? 'على هذا الجهاز (الوضع التجريبي)' : 'في حسابك على السحابة، وتستطيع استرجاعها من أي جهاز'}. حذف جميع البيانات لا يحذف هذه النسخ.</p>
    <button class="btn block" data-a="cbk-save">${icon('cloud', 18)} حفظ نسخة الآن</button>
    ${store.mode === 'cloud' ? `<label class="check"><input type="checkbox" data-ch="auto-bk" ${auto ? 'checked' : ''}> نسخة تلقائية يومياً عند فتح التطبيق (يُحتفظ بآخر ${AUTO_KEEP})</label>` : ''}
    <div class="row" style="justify-content:space-between;margin:10px 0 6px"><b class="small">النسخ المحفوظة ${bk.list ? `(${bk.list.length})` : ''}</b><button class="btn sm ghost" data-a="cbk-reload">تحديث</button></div>
    ${bk.loading || bk.list === null ? '<div class="muted small center" style="padding:10px">جارٍ التحميل…</div>'
      : bk.err ? `<div class="small" style="color:var(--a)">${h(bk.err)}</div>`
      : rows ? `<div class="card tight list" style="margin:0;background:var(--card2);box-shadow:none">${rows}</div>` : '<div class="muted small center" style="padding:10px">لا توجد نسخ محفوظة بعد</div>'}
    <details style="margin-top:12px"><summary class="small" style="cursor:pointer;color:var(--pr-d);font-weight:700">ملف على الجهاز (تصدير / استيراد)</summary>
      <div class="row" style="margin-top:8px"><button class="btn sec grow" data-a="backup-export">${icon('download', 18)} حفظ في ملف</button><button class="btn sec grow" data-a="backup-import">${icon('up', 18)} استيراد من ملف</button></div></details>
  </div>`;
}
async function cloudBackupSave() {
  const r = await formBox({ title: 'حفظ نسخة احتياطية', submit: 'حفظ', fields: [{ k: 'note', label: 'ملاحظة للنسخة (اختياري)', placeholder: 'مثال: نهاية الفصل الأول' }] });
  if (!r) return;
  const res = await withBusy('جارٍ حفظ النسخة', () => store.backupSave({ kind: 'manual', note: r.note }), 'تعذّر حفظ النسخة');
  if (!res) return;
  bk.list = null; render();
  toast(res.queued ? 'حُفظت النسخة على الجهاز وستُرفع عند الاتصال' : `تم حفظ النسخة — ${fmtDT(res.at)}`, { ms: 3500 });
}
async function cloudBackupRestore(id) {
  const b = (bk.list || []).find(x => x.id === id); if (!b) return;
  const c = b.counts || {};
  if (!await confirmBox({ title: 'استرجاع نسخة احتياطية', ok: 'استرجاع', danger: true,
    msg: `النسخة المحفوظة <b>${fmtDT(b.at)}</b><br>${c.classes ?? 0} صف · ${c.students ?? 0} طالب · ${c.activities ?? 0} نشاط${b.note ? `<br>ملاحظة: ${h(b.note)}` : ''}<br><br>سيتم <b>استبدال جميع البيانات الحالية</b> بمحتوى هذه النسخة. ستُحفظ نسخة من بياناتك الحالية تلقائياً قبل الاسترجاع.` })) return;
  const ok = await withBusy('جارٍ استرجاع النسخة', async () => {
    const data = await store.backupLoad(id);
    if (Object.keys(store.state.classes).length) await store.backupSave({ kind: 'safety', note: 'قبل الاسترجاع' });
    settingsChecked = true; unlocked = true; SS.set('sj_unlock', '1');
    await store.replaceAll(data); return true;
  }, 'تعذّر استرجاع النسخة — تحقق من الاتصال');
  if (!ok) return;
  bk.list = null; nav({ name: 'home' }, true);
  toast(`تم استرجاع نسخة ${fmtDT(b.at)}`, { ms: 3500 });
}
async function cloudBackupDelete(id) {
  const b = (bk.list || []).find(x => x.id === id); if (!b) return;
  if (!await confirmBox({ title: 'حذف النسخة', msg: `حذف النسخة المحفوظة ${fmtDT(b.at)}؟`, ok: 'حذف', danger: true })) return;
  await store.backupDelete(id, b.parts || 1);
  bk.list = (bk.list || []).filter(x => x.id !== id); render(); toast('تم حذف النسخة');
}
// نسخة تلقائية يومية: مرة واحدة لكل جلسة بعد وصول كل البيانات من الخادم
let autoBkChecked = false;
async function maybeAutoBackup() {
  if (autoBkChecked || store.mode !== 'cloud' || !store.ready || S().autoBackup === false) return;
  if (!store.fromServer('settings', 'classes', 'activities', 'attendance', 'notes', 'photos')) return;
  autoBkChecked = true;
  if (!Object.keys(store.state.classes).length) return;
  try {
    const list = await store.backupList();
    const lastAuto = list.find(b => b.kind === 'auto');
    if (!lastAuto || Date.now() - lastAuto.at > 20 * 3600000) {
      const res = await store.backupSave({ kind: 'auto' }); list.unshift(res);
    }
    // الإبقاء على آخر 7 نسخ تلقائية و5 احتياطية
    for (const [kind, keep] of [['auto', AUTO_KEEP], ['safety', SAFETY_KEEP]])
      for (const old of list.filter(b => b.kind === kind).slice(keep)) await store.backupDelete(old.id, old.parts || 1);
    bk.list = null; if (view.name === 'settings') scheduleRender();
  } catch (e) { console.warn('auto backup', e); }
}

// ---------- حذف جميع البيانات ----------
async function wipeAll() {
  const st = store.state;
  const counts = `${Object.keys(st.classes).length} صف، ${Object.values(st.classes).reduce((n, c) => n + (c.students || []).length, 0)} طالب، ${Object.keys(st.activities).length} نشاط`;
  const r = await formBox({ title: 'حذف جميع البيانات', submit: 'حذف نهائي', danger: true, fields: [
    { k: 'w', label: 'للتأكيد اكتب كلمة: حذف', required: true, placeholder: 'حذف' }],
    extra: `<p class="small" style="color:var(--a);margin:0">سيتم حذف: ${counts}، مع الحضور والملاحظات والصور والإعدادات من كل أجهزتك${S().portal?.email ? '، ويُلغى الربط مع بوابة الدرجات (ما نُشر فيها يبقى)' : ''}.</p>
      <p class="small muted" style="margin:6px 0 0">تُحفظ نسخة احتياطية تلقائياً قبل الحذف، وتبقى النسخ المحفوظة كما هي فتستطيع الاسترجاع لاحقاً.</p>` });
  if (!r) return;
  if (r.w.replace(/\s/g, '') !== 'حذف') { toast('لم يتم الحذف: الكلمة غير مطابقة', { err: true }); return; }
  const ok = await withBusy('جارٍ حفظ نسخة ثم حذف البيانات', async () => {
    try { await store.backupSave({ kind: 'safety', note: 'قبل حذف جميع البيانات' }); }
    catch (e) { if (!await confirmBox({ title: 'تعذّر حفظ نسخة', msg: 'لم أستطع حفظ نسخة احتياطية قبل الحذف. هل تريد الحذف بدون نسخة؟', ok: 'حذف بدون نسخة', danger: true })) return false; }
    await store.replaceAll({}); return true;
  }, 'تعذّر حذف البيانات');
  if (!ok) return;
  bk.list = null;
  try { Object.keys(localStorage).filter(k => k.startsWith('sj_last_') || k.startsWith('sj_bday_')).forEach(k => localStorage.removeItem(k)); } catch (e) { }
  settingsChecked = false; unlocked = true; SS.set('sj_unlock', '1');
  view = { name: 'home' }; hreplace({ v: view }); render();
  toast('تم حذف جميع البيانات — يمكنك البدء من جديد', { ms: 3500 });
}

// ---------- التثبيت ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function install() {
  if (installEvt) { installEvt.prompt(); installEvt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  openModal({ title: 'تثبيت التطبيق', body: ios
    ? '<p>في Safari: اضغط زر <b>المشاركة</b> ثم اختر <b>إضافة إلى الشاشة الرئيسية</b>.</p>'
    : '<p>في Chrome: افتح القائمة ⋮ ثم اختر <b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b>.</p><p class="muted small">إذا كان التطبيق مثبتاً بالفعل فلن يظهر الخيار.</p>' });
}

// ---------- إشعار أعياد الميلاد ----------
let notifiedOnce = false;
async function maybeNotify() {
  const s = S(); if (!s.bdayNotify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const key = 'sj_bday_' + today(); if (LS.get(key)) return;
  const list = upcomingBdays(); if (!list.length) return;
  LS.set(key, '1');
  const body = list.slice(0, 5).map(x => `${x.s.name}: ${daysText(x.nb.days)}`).join('\n');
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification('🎂 أعياد ميلاد قريبة', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'ar', dir: 'rtl' });
    else new Notification('🎂 أعياد ميلاد قريبة', { body });
  } catch (e) { console.warn(e); }
}

// ============ ربط الأحداث ============
const A = {
  back: () => hback(),
  go: el => nav({ name: el.dataset.v, sec: el.dataset.sec }),
  // القائمة الجانبية: من أي شاشة إلى تبويب أو صف
  'nav-tab': el => { const t = el.dataset.t; if (view.name === 'home') A.tab(el); else nav({ name: 'home', id: view.cid, tab: t, gk: view.gk }); },
  'nav-class': el => { const id = el.dataset.id; if (view.name === 'home') setView({ id, edit: false }); else nav({ name: 'home', id, tab: view.name === 'act' ? 'grades' : view.name === 'student' ? 'students' : undefined }); },
  demo: () => { phase = 'app'; store.startDemo(); },
  'auth-tab': () => { authTab = authTab === 'reg' ? 'login' : 'reg'; render(); },
  'term-pick': openTermPicker,
  'class-add': addClass,
  'class-open': el => setView({ name: 'home', id: el.dataset.id }),
  'class-pick': openClassPicker,
  'class-tools': () => { const id = CID(); const c = getClass(id); if (!c) return; menu(c.name, [
    { ic: 'download', t: 'تصدير الدرجات (PDF / Excel)', fn: () => exportGrades(id) },
    { ic: 'list', t: 'سجل الحضور وتصديره', fn: () => attReport(id) },
    { ic: 'alert', t: 'طلاب يحتاجون متابعة', fn: () => nav({ name: 'risk' }) },
    ...(SCH() ? (ADMIN() ? [{ ic: 'school', t: 'إدارة طلاب الصف وصورهم', fn: () => A['adm-cls-open']() }] : []) : [
    { ic: 'imp', t: 'استيراد طلاب', fn: () => openImport(id) },
    { ic: 'copy', t: 'نسخ الصف إلى فصل دراسي آخر', fn: () => copyClass(id) },
    { ic: 'edit', t: 'تعديل اسم الصف', fn: () => renameClass(id) },
    { ic: 'trash', t: 'حذف الصف', danger: true, fn: () => deleteClass(id) }])]); },
  cam: el => photoMenu(el.dataset.sid),
  'view-mode': () => { LS.set('sj_vm', viewMode() === 'table' ? 'cards' : 'table'); render(); },
  'att-sel': el => setView({ ad: el.dataset.d }),
  'act-sel': el => setView({ ga: el.dataset.aid }),
  'theme-flip': () => { LS.set('sj_theme', isDark() ? 'light' : 'dark'); applyTheme(); render(); },
  theme: el => { LS.set('sj_theme', el.dataset.k); applyTheme(); render(); },
  'att-cell': el => {
    const c = getClass(CID()); const d = el.dataset.d, sid = el.dataset.sid; const cur = attOn(c.id, d)?.[sid];
    const next = cur ? ATT_CYCLE[(ATT_CYCLE.indexOf(cur) + 1) % ATT_CYCLE.length] : 'P';
    navigator.vibrate?.(15); setAtt(c.id, d, sid, next);
  },
  'att-add-day': async () => {
    const c = getClass(CID()); let d = today();
    if (attOn(c.id, d)) {
      const r = await formBox({ title: 'رصد حضور يوم آخر', submit: 'رصد', fields: [{ k: 'd', label: 'التاريخ', type: 'date', value: today(), required: true }] });
      if (!r) return; d = r.d;
      if (attOn(c.id, d)) { toast('هذا اليوم مرصود بالفعل'); return; }
    }
    store.patch('attendance', attKey(c.id, d), { classId: c.id, m: d.slice(0, 7), days: { [d.slice(8)]: Object.fromEntries(c.students.map(s => [s.id, 'P'])) } });
    view.ad = d; render();
    toast(`أُضيف ${dayName(d)} ${fmtD(d)} — الكل حاضر، اضغط الخانة للتغيير`, { ms: 3500 });
  },
  'att-day': el => attDayMenu(CID(), el.dataset.d),
  'class-menu': el => classMenu(el.dataset.id),
  tab: el => { view = { ...view, tab: el.dataset.t, edit: false }; hreplace({ v: view }); render(); window.scrollTo(0, 0); },
  'st-add': () => studentForm(CID()),
  'st-import': () => openImport(CID()),
  'st-edit-mode': () => setView({ edit: !view.edit }),
  'st-sort-az': sortAZ,
  'st-up': el => moveStudent(el.dataset.sid, -1),
  'st-down': el => moveStudent(el.dataset.sid, 1),
  'st-edit': el => studentForm(CID(), el.dataset.sid),
  'st-del': el => deleteStudent(CID(), el.dataset.sid),
  'st-open': el => nav({ name: 'student', cid: el.dataset.cid || CID(), sid: el.dataset.sid }),
  'note-q': el => quickNote(CID(), el.dataset.sid, el.dataset.type),
  // الحضور
  'att-prev': () => setView({ date: shiftDay(view.date || today(), -1) }),
  'att-next': () => setView({ date: shiftDay(view.date || today(), 1) }),
  'att-today': () => setView({ date: today() }),
  'att-all': () => { const c = getClass(CID()); const d = view.date || today();
    store.patch('attendance', attKey(c.id, d), { classId: c.id, m: d.slice(0, 7), days: { [d.slice(8)]: Object.fromEntries(c.students.map(s => [s.id, 'P'])) } }); },
  'att-fill': () => { const c = getClass(CID()); const d = view.date || today(); const recs = attOn(c.id, d) || {};
    const add = Object.fromEntries(c.students.filter(s => !recs[s.id]).map(s => [s.id, 'P']));
    store.patch('attendance', attKey(c.id, d), { classId: c.id, m: d.slice(0, 7), days: { [d.slice(8)]: add } }); },
  'att-set': el => {
    const c = getClass(CID()); const d = view.date || today(); const sid = el.dataset.sid, v = el.dataset.v;
    if (!attOn(c.id, d)) { const all = Object.fromEntries(c.students.map(s => [s.id, 'P'])); all[sid] = v;
      store.patch('attendance', attKey(c.id, d), { classId: c.id, m: d.slice(0, 7), days: { [d.slice(8)]: all } }); }
    else setAtt(c.id, d, sid, v);
  },
  'att-clear': async () => { const c = getClass(CID()); const d = view.date || today();
    if (await confirmBox({ title: 'حذف رصد اليوم', msg: `حذف رصد الحضور ليوم ${dayName(d)} ${fmtD(d)}؟`, ok: 'حذف', danger: true }))
      store.patch('attendance', attKey(c.id, d), { days: { [d.slice(8)]: DEL } }); },
  'att-wa': el => { const c = getClass(CID()); const s = studentOf(c, el.dataset.sid); const d = view.date || today(); const v = attOn(c.id, d)?.[s.id];
    waOpen(s.phone, fillTpl(v === 'L' ? S().wa?.late : S().wa?.absent, waVars(s, { 'التاريخ': fmtD(d), 'اليوم': dayName(d) }))); },
  'att-report': () => attReport(CID()),
  // الدرجات
  'act-add': () => activityForm(CID()),
  'act-open': el => nav({ name: 'act', cid: CID(), aid: el.dataset.aid }),
  cell: el => gradeCell(CID(), el.dataset.aid, el.dataset.sid),
  'grades-export': () => exportGrades(CID()),
  'grades-import': () => gradesImport(CID()),
  'grades-xl': () => menu('Excel', [
    { ic: 'sheet', t: 'تنزيل نموذج الدرجات (لتعبئته في Excel)', fn: () => gradesTemplate(CID()) },
    { ic: 'imp', t: 'استيراد الدرجات من ملف Excel', fn: () => gradesImport(CID()) }],
    SCH() ? `تبويب ${gradeKind() === 'ca' ? 'التقويم المستمر' : 'الأنشطة الإضافية'}` : ''),
  'g-st': el => {
    const a = getAct(view.aid); const sid = el.dataset.sid, k = el.dataset.s; const cur = a.grades[sid] || {};
    setGrade(a.id, sid, cur.s === k ? null : { v: null, s: k });
  },
  'act-menu': () => { const aid = view.aid; menu(getAct(aid)?.name || '', [
    { ic: 'edit', t: 'تعديل الاسم والدرجة العظمى والتاريخ', fn: () => activityForm(view.cid, aid) },
    { ic: 'copy', t: 'نسخ هذا النشاط إلى صفوف أخرى', fn: () => copyActDialog(aid) },
    { ic: 'aright', t: 'نقل قبل (يميناً في الجدول)', fn: () => moveAct(aid, -1) },
    { ic: 'aleft', t: 'نقل بعد (يساراً في الجدول)', fn: () => moveAct(aid, 1) },
    { ic: 'trash', t: 'حذف النشاط', danger: true, fn: () => deleteAct(aid) }]); },
  'act-fill': fillEmpty,
  // الأدوات
  picker: () => openPicker(CID()),
  'copy-class': () => copyClass(CID()),
  'class-rename': () => renameClass(CID()),
  'class-del': () => deleteClass(CID()),
  'class-risk': () => nav({ name: 'risk' }),
  // ملف الطالب
  photo: () => photoMenu(view.sid),
  'wa-free': () => { const s = studentOf(getClass(view.cid), view.sid); waOpen(s.phone, `السلام عليكم ورحمة الله، ولي أمر الطالب ${s.name} المحترم، `); },
  'note-add': el => { const t = tplItems(el.dataset.type)[+el.dataset.i]; const ovEl = $('#pf-ov'); const ov = num(ovEl?.value);
    if (t) { addNote(view.cid, view.sid, el.dataset.type, t.t, ov ?? t.p); if (ovEl) ovEl.value = ''; } },
  'note-custom': async () => {
    const r = await formBox({ title: 'ملاحظة مخصصة', fields: [{ k: 'type', label: 'النوع', type: 'select', value: 'pos', options: [{ v: 'pos', l: 'إيجابية' }, { v: 'imp', l: 'تحتاج تحسين' }], autofocus: false }, { k: 'text', label: 'الملاحظة', type: 'textarea', required: true }, { k: 'p', label: 'النقاط', value: '1', inputmode: 'decimal' }] });
    if (r) addNote(view.cid, view.sid, r.type, r.text, num(r.p) ?? 1);
  },
  'note-del': el => { const id = el.dataset.nid; const n = store.state.notes[id]; if (!n) return; store.remove('notes', id);
    toast('تم حذف الملاحظة', { action: 'تراجع', onAction: () => store.put('notes', id, n) }); },
  'note-wa': el => { const n = store.state.notes[el.dataset.nid]; const s = studentOf(getClass(view.cid), view.sid);
    waOpen(s.phone, fillTpl(S().wa?.note, waVars(s, { 'الملاحظة': n.text, 'التاريخ': fmtD(n.date), 'اليوم': dayName(n.date) }))); },
  'st-report': async () => { const f = await withBusy('جارٍ إنشاء التقرير', () => studentPdf(view.cid, view.sid)); if (f) fileReady(f); },
  // المتابعة
  'risk-edit': async () => { const r0 = S().risk || {};
    const r = await formBox({ title: 'معايير المتابعة', fields: [{ k: 'abs', label: 'عدد أيام الغياب (فأكثر)', value: r0.abs ?? 3, inputmode: 'numeric' }, { k: 'pct', label: 'نسبة الدرجات الأدنى %', value: r0.pct ?? 50, inputmode: 'numeric' }] });
    if (r) setS({ risk: { abs: Math.max(0, num(r.abs) ?? 0), pct: Math.max(0, num(r.pct) ?? 0) } }); },
  'risk-wa': el => { const s = studentOf(getClass(el.dataset.cid), el.dataset.sid);
    waOpen(s.phone, `السلام عليكم ورحمة الله، ولي أمر الطالب ${s.name} المحترم، نود التواصل معكم بخصوص متابعة مستوى ابنكم في مادة ${S().teacher?.subject || ''}. مع الشكر، ${S().teacher?.name || ''}`); },
  // الإعدادات
  'year-add': yearAdd, 'year-rename': el => yearRename(el.dataset.y), 'year-del': el => yearDel(el.dataset.y),
  'term-add': el => termAdd(el.dataset.y), 'term-rename': el => termRename(el.dataset.y, el.dataset.t), 'term-del': el => termDel(el.dataset.y, el.dataset.t),
  'term-cur': el => { setS({ cur: { y: el.dataset.y, t: el.dataset.t } }); toast('تم تفعيل الفصل الدراسي'); },
  'tpl-add': el => tplEdit(el.dataset.type, null), 'tpl-edit': el => tplEdit(el.dataset.type, +el.dataset.i),
  'tpl-del': el => { const items = tplItems(el.dataset.type); items.splice(+el.dataset.i, 1); setS({ notes: { [el.dataset.type]: items } }); },
  'pin-set': pinSet, 'pin-del': pinDel,
  'backup-export': backupExport, 'backup-import': backupImport,
  'wipe-all': wipeAll,
  'cbk-save': cloudBackupSave, 'cbk-restore': el => cloudBackupRestore(el.dataset.id), 'cbk-del': el => cloudBackupDelete(el.dataset.id), 'cbk-reload': () => { bk.list = null; render(); },
  'pub-now': async () => { await SC.publisher.run(); toast(SC.publisher.status === 'error' ? SC.publisher.error : 'تم النشر في البوابة', { err: SC.publisher.status === 'error' }); render(); },
  'pw-change': changePassword,
  'migrate-now': () => run('جارٍ نقل الدرجات', () => store.migrateNow(), n => n ? `تم نقل ${n} من السجلات إلى السجل المشترك` : 'لا توجد درجات سابقة تحتاج النقل — كل شيء في السجل المشترك'),
  'logout-now': async () => { SS.del('sj_unlock'); await store.logout(); location.reload(); },
  gk: el => setView({ gk: el.dataset.k }),
  ...ADM,
  install,
  logout: async () => {
    if (!await confirmBox({ title: store.mode === 'demo' ? 'الخروج' : 'تسجيل الخروج', msg: store.mode === 'demo' ? 'ستبقى البيانات التجريبية محفوظة على هذا الجهاز.' : 'ستبقى بياناتك محفوظة في حسابك ويمكنك الدخول من أي جهاز.', ok: 'خروج' })) return;
    SS.del('sj_unlock'); await store.logout(); location.reload();
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.closest('.modal-wrap') || el.disabled) return;
  const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-ch]'); if (!el || el.closest('.modal-wrap')) return;
  const k = el.dataset.ch;
  if (k === 'att-date') setView({ date: el.value || today() });
  else if (k === 'g-in') commitGradeInput(el);
  else if (k === 'auto-bk') { setS({ autoBackup: el.checked }); toast(el.checked ? 'تم تفعيل النسخ التلقائي' : 'تم إيقاف النسخ التلقائي', { ms: 1400 }); }
  else if (k === 'set') {
    let v = el.value; if (el.dataset.num) { v = num(v); if (v == null) v = 0; }
    const parts = el.dataset.k.split('.'); const obj = {}; let o = obj;
    parts.slice(0, -1).forEach(p => { o[p] = {}; o = o[p]; }); o[parts.at(-1)] = v;
    setS(obj); toast('تم الحفظ', { ms: 1200 });
  } else if (k === 'bday-notify') {
    if (el.checked) {
      if (!('Notification' in window)) { el.checked = false; toast('الإشعارات غير مدعومة في هذا المتصفح', { err: true }); return; }
      Notification.requestPermission().then(p => { if (p === 'granted') { setS({ bdayNotify: true }); toast('تم تفعيل الإشعارات'); } else { el.checked = false; toast('لم يتم السماح بالإشعارات', { err: true }); } });
    } else setS({ bdayNotify: false });
  }
});
// التنقل بلوحة المفاتيح في الحاسوب
function focusCell(aid, sid) { const b = $(`.sheet [data-a="cell"][data-aid="${aid}"][data-sid="${sid}"]`); if (b) { b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
document.addEventListener('keydown', e => {
  const t = e.target;
  // صفحة النشاط: Enter أو ↓ للطالب التالي، ↑ للسابق (الدرجة تُحفظ عند مغادرة الخانة)
  if (t.classList?.contains('gin') && ['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const all = $$('input.gin'); const i = all.indexOf(t); const j = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? i - 1 : i + 1;
    if (all[j]) { all[j].focus(); all[j].select(); all[j].scrollIntoView({ block: 'nearest' }); } else t.blur();
    return;
  }
  // جدول الدرجات: الأسهم تتنقل بين الخانات، وEnter يفتح الخانة للرصد
  if (t.dataset?.a === 'cell' && t.dataset.r != null && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const r = +t.dataset.r + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0);
    const c = +t.dataset.c + (e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0); // الجدول من اليمين لليسار
    const b = $(`.sheet [data-a="cell"][data-r="${r}"][data-c="${c}"]`);
    if (b) { b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
});
document.addEventListener('focusin', e => { if (e.target.classList?.contains('gin')) setTimeout(() => e.target.select(), 0); });
const AUTH_ERR = {
  'auth/invalid-credential': 'اسم المستخدم أو كلمة المرور غير صحيحة', 'auth/wrong-password': 'كلمة المرور غير صحيحة', 'auth/user-not-found': 'اسم المستخدم غير موجود',
  'auth/invalid-email': 'اسم المستخدم غير صحيح', 'auth/email-already-in-use': 'اسم المستخدم مستخدم من قبل', 'auth/weak-password': 'كلمة المرور ضعيفة (6 أحرف على الأقل)',
  'auth/network-request-failed': 'تحقق من اتصال الإنترنت', 'auth/too-many-requests': 'محاولات كثيرة — حاول لاحقاً',
  'auth/operation-not-allowed': 'فعّل تسجيل الدخول بالبريد وكلمة المرور في Firebase', 'auth/admin-restricted-operation': 'إنشاء الحسابات متوقف في Firebase (فعّل Enable create)',
  'permission-denied': 'لا توجد صلاحية — انشر قواعد الحماية (firestore.rules) في Firebase أولاً'
};
document.addEventListener('submit', async e => {
  if (e.target.id !== 'authf') return; e.preventDefault();
  const u = $('#au').value.trim().toLowerCase(), p = $('#ap').value; const err = $('#autherr'); const btn = $('#authbtn'); err.textContent = '';
  if (!/^[a-z0-9_-]{3,30}$/.test(u)) { err.textContent = 'اسم المستخدم: 3 أحرف إنجليزية أو أرقام على الأقل، بدون مسافات'; return; }
  if (authTab === 'boot') {
    if (p.length < 6) { err.textContent = 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل'; return; }
    if (p !== $('#ap2').value) { err.textContent = 'كلمتا المرور غير متطابقتين'; return; }
  }
  btn.disabled = true;
  try {
    if (authTab === 'boot') await store.bootstrap({ username: u, pass: p, name: $('#an').value.trim(), school: $('#as').value.trim() });
    else await store.login(u, p);
  } catch (ex) {
    console.error(ex); btn.disabled = false;
    err.textContent = AUTH_ERR[ex.code] || ('تعذّر الدخول: ' + (ex.code || ex.message));
  }
});
window.addEventListener('store-error', e => {
  const c = e.detail?.code;
  toast(c === 'permission-denied' ? 'لا توجد صلاحية — تأكد من نشر قواعد Firestore' : c === 'quota' ? 'امتلأت مساحة الوضع التجريبي — احذف بعض الصور' : 'تعذّر حفظ بعض البيانات', { err: true, ms: 4000 });
});

// ============ التشغيل ============
SC.publisher.onChange = () => { if (view.name === 'settings' || SC.publisher.status === 'error') scheduleRender(); };
store.onChange = () => {
  scheduleRender();
  SC.publisher.schedule();
  for (const m of modals) m.refresh?.();
  if (!notifiedOnce && store.ready && S().years) { notifiedOnce = true; setTimeout(maybeNotify, 1500); }
  if (!autoBkChecked) setTimeout(maybeAutoBackup, 3000);
};
// التحديثات: نتحقق عند الفتح وعند العودة إلى التطبيق، ونعرض زر «تحديث» دون مقاطعة المعلم
// المظهر: ملوّن فاتح (الأصل)، أو داكن، أو حسب إعداد الجهاز — يُحفظ على هذا الجهاز فقط
const themeMode = () => LS.get('sj_theme') || 'light';
function applyTheme() {
  const dark = themeMode() === 'dark' || (themeMode() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#161a2b' : '#f4f8fd';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
function watchUpdates() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const had = !!navigator.serviceWorker.controller; let last = Date.now();
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 60000) { last = Date.now(); reg.update().catch(() => { }); }
    });
  }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) toast('يتوفر إصدار جديد من التطبيق', { action: 'تحديث', onAction: () => location.reload(), ms: 60000 });
  });
}
async function boot() {
  applyTheme(); document.body.insertAdjacentHTML('afterbegin', DEFS);
  watchUpdates();
  hreplace({ root: true }); hpush({ v: view });
  render();
  if (store.hasCloud()) {
    try {
      await store.watchAuth(async user => {
        if (user) {
          phase = 'app'; render();
          if (store.bootPromise) await store.bootPromise.catch(() => { });
          await store.startCloud(user);
        } else {
          phase = 'auth'; render();
          schoolKnown = await store.schoolExists();
          authTab = schoolKnown === false ? 'boot' : 'login'; render();
        }
      });
    } catch (e) {
      console.error(e); phase = 'auth'; render();
      $('#autherr') && ($('#autherr').textContent = 'تعذّر الاتصال بـ Firebase. تحقق من الإنترنت ومن ملف config.js');
    }
  } else if (LS.get('sijil_demo_on')) { phase = 'app'; store.startDemo(); }
  else { phase = 'welcome'; render(); }
}
boot();
