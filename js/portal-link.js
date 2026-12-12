// الربط مع بوابة الدرجات (https://majees.github.io/grades/)
// كل نشاط ودرجة في سجل المعلم تُنسخ تلقائياً إلى البوابة ليطّلع عليها الطالب وولي الأمر.
// الأنشطة المنسوخة رقمها في البوابة يبدأ بـ T_ ، والأنشطة التي تُضاف من البوابة مباشرة لا تُلمس.
import { store } from './store.js';
import { normDigits } from './util.js';

// إعدادات مشروع Firebase الخاص بالبوابة (نفس القيم الموجودة في grades/index.html)
const PORTAL_CONFIG = {
  apiKey: 'AIzaSyCWQAPEIyVMiQvwsTsjl3dQA4_ueswk-lc',
  authDomain: 'dirar-grades.firebaseapp.com',
  projectId: 'dirar-grades',
  appId: '1:1003090635059:web:178c24af3b0214c156b646'
};
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const PFX = 'T_';
const ALL = 'الكل';

// ---------- أدوات ----------
export const normName = s => normDigits(s).replace(/[ً-ْٰـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
export const normCls = s => normDigits(s).replace(/\s+/g, '').replace(/[\\\-_.]/g, '/').toLowerCase();
const appliesTo = (act, cls) => {
  const c = String(act.classes || ALL).trim();
  if (!c || c === ALL) return true;
  return c.split(/[,،]/).map(x => x.trim()).includes(String(cls).trim());
};
// نفس طريقة البوابة في تحويل الرقم السري إلى رقم صفحة الطالب
async function keyOf(pin) {
  const bytes = new TextEncoder().encode('dirar-portal:' + String(pin).trim());
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const ymdOf = t => { const d = new Date(t || Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sameScores = (a, b) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => Number(a[k]) === Number(b[k]));
};
function errText(e) {
  const c = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(c)) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
  if (/too-many-requests/.test(c)) return 'محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى';
  if (/permission-denied/.test(c)) return 'لا توجد صلاحية في البوابة (استخدم حساب المعلم نفسه في البوابة)';
  if (/unavailable|network/.test(c)) return 'تعذّر الاتصال بالبوابة. تحقق من الإنترنت';
  return (e && e.message) || String(e);
}

let F = null;
async function fb() {
  if (F) return F;
  const [appM, authM, fsM] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const app = appM.getApps().find(a => a.name === 'portal') || appM.initializeApp(PORTAL_CONFIG, 'portal');
  F = { authM, fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
  return F;
}

const linkCfg = () => store.state.settings.main?.portal || null;

export const portal = {
  user: null,          // بريد حساب المعلم في البوابة على هذا الجهاز
  ready: false,        // وصلت بيانات البوابة
  data: { students: null, activities: null, grades: null },
  status: 'idle',      // idle | wait | syncing | ok | error
  error: '',
  lastSync: 0,
  report: {},          // classId -> { cls, total, matched, unmatched: [students] }
  onChange: () => { },
  _init: null, _unsubs: [], _timer: 0, _running: false, _again: false, _force: new Set(),

  emit() { try { this.onChange(); } catch (e) { console.error(e); } },

  // يبدأ فقط إذا كان الربط مفعّلاً في الإعدادات
  init() {
    if (this._init) return this._init;
    this._init = (async () => {
      const { authM, auth } = await fb();
      authM.onAuthStateChanged(auth, u => {
        this._stop();
        this.user = u ? u.email : null;
        if (u) this._watch(); else { this.ready = false; this.emit(); }
      });
    })().catch(e => { console.error(e); this._init = null; });
    return this._init;
  },
  _stop() { this._unsubs.forEach(u => u()); this._unsubs = []; this.data = { students: null, activities: null, grades: null }; this.ready = false; },
  _watch() {
    const { fsM, db } = F;
    const fail = e => { this.status = 'error'; this.error = errText(e); this.emit(); };
    const on = (name, map) => this._unsubs.push(fsM.onSnapshot(fsM.collection(db, name), s => {
      this.data[name] = s.docs.map(map);
      this.ready = Object.values(this.data).every(Boolean);
      this.schedule(400);
      this.emit();
    }, fail));
    on('students', d => ({ id: d.id, ...d.data() }));
    on('activities', d => ({ id: d.id, ...d.data() }));
    on('grades', d => ({ id: d.id, scores: d.data().scores || {} }));
  },

  async login(email, password) {
    await this.init();
    const { authM, fsM, auth, db } = F;
    await authM.signInWithEmailAndPassword(auth, String(email).trim(), String(password));
    try { await fsM.getDoc(fsM.doc(db, 'config', 'sync')); }
    catch (e) { await authM.signOut(auth); throw new Error('هذا الحساب ليس حساب المعلم في بوابة الدرجات'); }
    return auth.currentUser.email;
  },
  async logout() { if (F) await F.authM.signOut(F.auth); },

  // صفوف البوابة (من أسماء صفوف الطلاب فيها)
  portalClasses() {
    return [...new Set((this.data.students || []).map(s => String(s.cls || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
  },
  // يقترح ربط الصف بصف البوابة الذي يحمل الاسم نفسه
  suggest(className) {
    const n = normCls(className);
    return this.portalClasses().find(c => normCls(c) === n) || '';
  },

  canRun() {
    return !!(linkCfg()?.email && this.user && this.ready && store.ready && store.fromServer('settings', 'classes', 'activities'));
  },
  schedule(ms = 2500) {
    clearTimeout(this._timer);
    if (!linkCfg()?.email) return;
    this._timer = setTimeout(() => this.run(), ms);
  },
  async syncNow() { clearTimeout(this._timer); return this.run(); },

  async run() {
    if (!this.canRun()) { if (this.user && linkCfg()?.email) { this.status = 'wait'; this.emit(); } return; }
    if (this._running) { this._again = true; return; }
    this._running = true;
    try {
      const ops = await this._plan();
      if (ops.length) {
        this.status = 'syncing'; this.emit();
        const { fsM, db } = F;
        for (let i = 0; i < ops.length; i += 400) {
          const b = fsM.writeBatch(db);
          ops.slice(i, i + 400).forEach(op => op(b));
          await b.commit();
        }
      }
      this.status = 'ok'; this.error = ''; this.lastSync = Date.now();
    } catch (e) {
      console.error('portal sync', e);
      this.status = 'error'; this.error = errText(e);
    } finally {
      this._running = false; this.emit();
      if (this._again) { this._again = false; this.schedule(500); }
    }
  },

  // يحسب الفرق بين سجل المعلم والبوابة ويُرجع عمليات الكتابة اللازمة فقط
  async _plan() {
    const { fsM, db } = F;
    const map = linkCfg()?.map || {};
    const pStudents = this.data.students;
    const pActs = Object.fromEntries(this.data.activities.map(a => [a.id, a]));
    const pScores = Object.fromEntries(this.data.grades.map(g => [g.id, g.scores || {}]));

    // فهرس طلاب البوابة: الصف ← الاسم ← الطالب (الاسم المكرر في الصف نفسه لا يُطابَق)
    const idx = {};
    for (const s of pStudents) {
      const k = normCls(s.cls), n = normName(s.name);
      const m = idx[k] || (idx[k] = {});
      m[n] = n in m ? null : s;
    }

    const desired = {}; const report = {};
    for (const [cid, c] of Object.entries(store.state.classes)) {
      const cls = map[cid]; if (!cls) continue;
      const ix = idx[normCls(cls)] || {};
      const sm = {}; const unmatched = [];
      for (const s of c.students || []) { const p = ix[normName(s.name)]; if (p) sm[s.id] = p.id; else unmatched.push(s); }
      report[cid] = { cls, total: (c.students || []).length, matched: Object.keys(sm).length, unmatched };
      for (const [aid, a] of Object.entries(store.state.activities)) {
        if (a.classId !== cid) continue;
        const max = Number(a.max);
        if (!(max > 0) || !String(a.name || '').trim()) continue;
        const scores = {};
        for (const [sid, g] of Object.entries(a.grades || {})) {
          const ps = sm[sid]; if (!ps || !g) continue;
          if (g.s) scores[ps] = 0;                       // غائب / متأخر / لا يستحق = صفر (مثل سجل المعلم)
          else if (g.v != null && g.v !== '') scores[ps] = Number(g.v);
        }
        desired[PFX + aid] = { meta: { name: String(a.name).trim(), max, classes: cls, date: a.date || ymdOf(a.created) }, scores, order: a.order ?? 0 };
      }
    }
    this.report = report;

    const ops = []; const touchedCls = new Set(); const changedStu = new Set();
    const newActs = { ...pActs }; const newScores = { ...pScores };
    for (const [pid, d] of Object.entries(desired)) {
      const cur = pActs[pid];
      if (!cur || cur.name !== d.meta.name || Number(cur.max) !== d.meta.max || cur.classes !== d.meta.classes || (cur.date || '') !== d.meta.date) {
        ops.push(b => b.set(fsM.doc(db, 'activities', pid), d.meta));
        touchedCls.add(d.meta.classes); if (cur) touchedCls.add(cur.classes);
        newActs[pid] = { id: pid, ...d.meta };
      }
      const cs = pScores[pid];
      if (!cs || !sameScores(cs, d.scores)) {
        ops.push(b => b.set(fsM.doc(db, 'grades', pid), { scores: d.scores }));
        const keys = new Set([...Object.keys(cs || {}), ...Object.keys(d.scores)]);
        keys.forEach(k => {
          const was = cs && k in cs ? Number(cs[k]) : null, now = k in d.scores ? Number(d.scores[k]) : null;
          if (was !== now) changedStu.add(k);
        });
        newScores[pid] = d.scores;
      }
    }
    // نشاط حُذف من سجل المعلم (أو أُلغي ربط صفه) يُحذف من البوابة
    for (const [pid, a] of Object.entries(pActs)) {
      if (!pid.startsWith(PFX) || desired[pid]) continue;
      ops.push(b => b.delete(fsM.doc(db, 'activities', pid)));
      ops.push(b => b.delete(fsM.doc(db, 'grades', pid)));
      touchedCls.add(a.classes); delete newActs[pid]; delete newScores[pid];
    }
    this._force.forEach(c => touchedCls.add(c)); this._force.clear();
    if (!ops.length && !touchedCls.size) return ops;

    // إعادة بناء صفحات الطلاب المتأثرين (ما يراه الطالب وولي الأمر)
    const ordered = Object.values(newActs).sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')) ||
      (desired[x.id]?.order ?? 0) - (desired[y.id]?.order ?? 0) || String(x.id).localeCompare(String(y.id)));
    const affected = pStudents.filter(s => s.pin && (changedStu.has(s.id) || [...touchedCls].some(c => appliesTo({ classes: c }, s.cls))));
    for (const s of affected) {
      const key = await keyOf(s.pin);
      const data = {
        sid: s.id, name: s.name, cls: s.cls,
        items: ordered.filter(a => appliesTo(a, s.cls)).map(a => {
          const v = (newScores[a.id] || {})[s.id];
          return { id: a.id, name: a.name, max: Number(a.max), date: a.date || '', score: v === undefined ? null : Number(v) };
        }),
        updated: fsM.serverTimestamp()
      };
      ops.push(b => b.set(fsM.doc(db, 'portal', key), data));
    }
    return ops;
  },

  // إضافة طلاب صف من سجل المعلم غير موجودين في البوابة (برقم سري جديد لكل طالب)
  async addStudents(cid) {
    const r = this.report[cid]; if (!r || !r.unmatched.length) return 0;
    const { fsM, db } = F;
    const used = {}; let next = 0;
    for (const s of this.data.students) {
      if (s.pin) used[s.pin] = true;
      const n = parseInt(String(s.id).replace('S', ''), 10); if (!isNaN(n) && n > next) next = n;
    }
    const b = fsM.writeBatch(db);
    for (const st of r.unmatched.slice(0, 200)) {
      let pin; do { pin = String(Math.floor(100000 + Math.random() * 900000)); } while (used[pin]); used[pin] = true;
      const id = 'S' + (++next); const name = String(st.name).replace(/\s+/g, ' ').trim();
      b.set(fsM.doc(db, 'students', id), { name, cls: r.cls, pin });
      b.set(fsM.doc(db, 'portal', await keyOf(pin)), { sid: id, name, cls: r.cls, items: [], updated: fsM.serverTimestamp() });
    }
    await b.commit();
    this._force.add(r.cls); // تُبنى صفحاتهم بكل أنشطة الصف في المزامنة التالية
    return Math.min(r.unmatched.length, 200);
  }
};

// ربط التغييرات: أي تعديل في سجل المعلم ← مزامنة بعد ثوانٍ قليلة
export function portalOnStoreChange() {
  const cfg = linkCfg();
  if (!cfg?.email) return;
  portal.init();
  portal.schedule();
}
