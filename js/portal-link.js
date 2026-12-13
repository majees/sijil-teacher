// النشر التلقائي في «بوابة الدرجات» (https://majees.github.io/grades/)
// سجل المعلم هو المصدر الوحيد: صفوف الفصل الحالي وطلابها وأنشطتها ودرجاتها وملاحظاتها تُنشر في البوابة تلقائياً،
// وما يُعدَّل أو يُحذف هنا يُعدَّل أو يُحذف هناك. البوابة للعرض فقط (والرسائل والأرقام السرية).
//
// شكل البيانات في البوابة:
//   config/classes            { list: [{ id, name, order }] }
//   students/S_<id>           { name, cls, cid, tsid, order, notes: [{type,text,date}], pin, sig }
//   activities/T_<id>         { name, max, classes, date, order, cid }
//   grades/T_<id>             { scores: { S_<id>: number }, status: { S_<id>: 'A'|'L'|'E' } }
//   portal/<sha256(pin)>      ما يراه الطالب: { sid, name, cls, items: [...], notes: [...] }
import { store } from './store.js';

// إعدادات مشروع Firebase الخاص بالبوابة (نفس القيم الموجودة في grades/index.html)
const PORTAL_CONFIG = {
  apiKey: 'AIzaSyCWQAPEIyVMiQvwsTsjl3dQA4_ueswk-lc',
  authDomain: 'dirar-grades.firebaseapp.com',
  projectId: 'dirar-grades',
  appId: '1:1003090635059:web:178c24af3b0214c156b646'
};
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const SP = 'S_', AP = 'T_';
const MAX_AUTO_DELETE = 10; // حذف أكثر من هذا العدد من الطلاب دفعة واحدة يحتاج تأكيداً من المعلم
const STATUSES = ['A', 'L', 'E']; // غائب، متأخر، لا يستحق

// ---------- أدوات ----------
const enc = new TextEncoder();
async function sha(text) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const keyOf = pin => sha('dirar-portal:' + String(pin).trim()); // نفس طريقة البوابة
const ymdOf = t => { const d = new Date(t || Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// مقارنة لا تتأثر بترتيب المفاتيح (Firestore لا يحفظ ترتيبها)
const canon = v => Array.isArray(v) ? v.map(canon) : (v && typeof v === 'object') ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const same = (a, b) => JSON.stringify(canon(a ?? null)) === JSON.stringify(canon(b ?? null));
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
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
// كلمة مرور البوابة المحفوظة (اختياري) لدخول كل الأجهزة تلقائياً.
// تُحفظ في إعدادات حساب المعلم الخاصة في سجل الدرجات (لا يقرؤها غيره بحسب قواعد الحماية)، بترميز بسيط وليس تشفيراً.
export const packPw = pw => btoa(unescape(encodeURIComponent('sj:' + pw)));
const unpackPw = v => { try { const t = decodeURIComponent(escape(atob(v))); return t.startsWith('sj:') ? t.slice(3) : ''; } catch (e) { return ''; } };

// صفوف الفصل الحالي بترتيبها في السجل، مع أسماء لا تتكرر في البوابة
function currentClasses() {
  const cur = store.state.settings.main?.cur || {};
  const list = Object.entries(store.state.classes).map(([id, c]) => ({ id, ...c, students: c.students || [] }))
    .filter(c => c.y === cur.y && c.t === cur.t)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || 0) - (b.created || 0));
  const seen = {};
  for (const c of list) {
    const base = clean(c.name) || 'صف';
    seen[base] = (seen[base] || 0) + 1;
    c.pname = seen[base] > 1 ? `${base} (${seen[base]})` : base;
  }
  return list;
}

export const portal = {
  user: null,          // بريد حساب المعلم في البوابة على هذا الجهاز
  ready: false,        // وصلت بيانات البوابة
  data: { students: null, activities: null, grades: null, classes: null },
  status: 'idle',      // idle | wait | syncing | ok | error
  error: '',
  lastSync: 0,
  report: { classes: 0, students: 0, activities: 0 },
  pendingDeletes: [],
  authKnown: false,    // عرفنا حالة الدخول للبوابة على هذا الجهاز
  autoBusy: false,     // محاولة دخول تلقائي جارية
  autoError: '',       // سبب فشل الدخول التلقائي (مثلاً تغيّرت كلمة المرور)  // طلاب حُذفوا من السجل وينتظرون تأكيد الحذف من البوابة (عند حذف عدد كبير دفعة واحدة)
  _allowDelete: false,
  holdDeletes: false,  // بعد استرجاع نسخة في السجل: لا يُحذف أي طالب من البوابة إلا بتأكيد المعلم
  onChange: () => { },
  _init: null, _unsubs: [], _timer: 0, _running: false, _again: false, _swept: false, _mirrorTimer: 0,

  emit() { try { this.onChange(); } catch (e) { console.error(e); } },

  init() {
    if (this._init) return this._init;
    this._init = (async () => {
      const { authM, auth } = await fb();
      authM.onAuthStateChanged(auth, u => {
        this._stop();
        this.user = u ? u.email : null;
        this.authKnown = true;
        if (u) { this.autoError = ''; this._watch(); } else { this.ready = false; this.emit(); this.autoLogin(); }
      });
    })().catch(e => { console.error(e); this._init = null; });
    return this._init;
  },
  _stop() { this._unsubs.forEach(u => u()); this._unsubs = []; this.data = { students: null, activities: null, grades: null, classes: null }; this.ready = false; this._swept = false; },
  _watch() {
    const { fsM, db } = F;
    const fail = e => { this.status = 'error'; this.error = errText(e); this.emit(); };
    const done = () => { this.ready = Object.values(this.data).every(v => v !== null); this.schedule(400); this.emit(); };
    const on = (name, map) => this._unsubs.push(fsM.onSnapshot(fsM.collection(db, name), s => { this.data[name] = s.docs.map(map); done(); }, fail));
    on('students', d => ({ id: d.id, ...d.data() }));
    on('activities', d => ({ id: d.id, ...d.data() }));
    on('grades', d => ({ id: d.id, scores: d.data().scores || {}, status: d.data().status || {} }));
    this._unsubs.push(fsM.onSnapshot(fsM.doc(db, 'config', 'classes'), s => { this.data.classes = s.exists() ? (s.data().list || []) : []; done(); }, fail));
  },

  // دخول تلقائي على هذا الجهاز بكلمة المرور المحفوظة في إعدادات الحساب (مرة واحدة لكل كلمة مرور)
  async autoLogin() {
    const cfg = linkCfg();
    if (!cfg?.email || !cfg.pw || this.user || this.autoBusy || !this.authKnown) return;
    if (this._autoTried === cfg.pw) return;
    this._autoTried = cfg.pw;
    this.autoBusy = true; this.emit();
    try { await this.login(cfg.email, unpackPw(cfg.pw)); }
    catch (e) { this.autoError = /invalid-credential|wrong-password|user-not-found/.test(e.code || '') ? 'تغيّرت كلمة مرور البوابة. ادخل من جديد' : errText(e); }
    finally { this.autoBusy = false; this.emit(); }
  },
  // ما يحتاج انتباه المعلم في أعلى السجل (أو null)
  attention() {
    const cfg = linkCfg();
    if (!cfg?.email || store.mode !== 'cloud' || !store.ready || !this.authKnown || this.autoBusy) return null;
    if (!this.user) return { kind: 'login', text: this.autoError ? `النشر في بوابة الدرجات متوقف على هذا الجهاز: ${this.autoError}` : 'النشر في بوابة الدرجات متوقف على هذا الجهاز لأنه لم يسجّل الدخول للبوابة.' };
    if (this.status === 'error') return { kind: 'error', text: 'تعذّر النشر في بوابة الدرجات: ' + this.error };
    if (this.pendingDeletes.length) return { kind: 'deletes', text: `${this.pendingDeletes.length} طالباً في البوابة ينتظرون تأكيد الحذف.` };
    return null;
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

  canRun() {
    return !!(linkCfg()?.email && this.user && this.ready && store.ready && store.fromServer('settings', 'classes', 'activities', 'notes'));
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
        this._mirrorSoon();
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

  // يقارن ما في السجل بما في البوابة ويُرجع عمليات الكتابة اللازمة فقط
  async _plan() {
    const { fsM, db } = F;
    const ops = [];
    const classes = currentClasses();
    const notes = Object.values(store.state.notes || {});

    // ---------- الصفوف ----------
    const wantClasses = classes.map((c, i) => ({ id: c.id, name: c.pname, order: i }));
    if (!same(wantClasses, this.data.classes)) ops.push(b => b.set(fsM.doc(db, 'config', 'classes'), { list: wantClasses }));

    // ---------- الطلاب (مع ملاحظاتهم) ----------
    const want = {}; // pid -> بيانات الطالب في البوابة
    classes.forEach((c, ci) => {
      c.students.forEach((st, i) => {
        const pid = SP + st.id; const name = clean(st.name);
        if (!name || want[pid]) return;
        const myNotes = notes.filter(n => n.classId === c.id && n.sid === st.id && clean(n.text))
          .sort((a, b) => (b.ts || 0) - (a.ts || 0))
          .map(n => ({ type: n.type === 'pos' ? 'pos' : 'imp', text: clean(n.text), date: n.date || ymdOf(n.ts) }));
        want[pid] = { name, cls: c.pname, cid: c.id, tsid: st.id, order: ci * 1000 + i, notes: myNotes };
      });
    });

    // ---------- الأنشطة والدرجات والحالات ----------
    const wantActs = {}, wantGrades = {};
    classes.forEach((c, ci) => {
      const acts = Object.entries(store.state.activities).map(([id, a]) => ({ id, ...a }))
        .filter(a => a.classId === c.id && Number(a.max) > 0 && clean(a.name))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || 0) - (b.created || 0));
      acts.forEach((a, j) => {
        const aid = AP + a.id;
        wantActs[aid] = { name: clean(a.name), max: Number(a.max), classes: c.pname, date: a.date || ymdOf(a.created), order: ci * 1000 + j, cid: c.id };
        const scores = {}, status = {};
        for (const [sid, g] of Object.entries(a.grades || {})) {
          const pid = SP + sid;
          if (!g || !want[pid] || want[pid].cid !== c.id) continue;
          if (STATUSES.includes(g.s)) status[pid] = g.s;
          else if (g.v != null && g.v !== '' && !isNaN(Number(g.v))) scores[pid] = Number(g.v);
        }
        wantGrades[aid] = { scores, status };
      });
    });

    // ---------- كتابة الطلاب ----------
    const have = Object.fromEntries(this.data.students.map(s => [s.id, s]));
    const used = {};
    this.data.students.forEach(s => { if (s.pin) used[s.pin] = true; });
    const final = {}; // pid -> { ...بيانات, pin, sig }
    for (const [pid, d] of Object.entries(want)) {
      const ps = have[pid];
      if (!ps || !ps.pin) {
        let pin; do { pin = String(Math.floor(100000 + Math.random() * 900000)); } while (used[pin]); used[pin] = true;
        final[pid] = { ...d, pin, sig: '' };
        ops.push(b => b.set(fsM.doc(db, 'students', pid), { ...d, pin, sig: '' }));
      } else {
        final[pid] = { ...d, pin: ps.pin, sig: ps.sig || '' };
        const cur = { name: ps.name, cls: ps.cls, cid: ps.cid, tsid: ps.tsid, order: ps.order, notes: ps.notes || [] };
        if (!same(cur, d)) ops.push(b => b.set(fsM.doc(db, 'students', pid), d, { merge: true }));
      }
    }

    // ---------- الحذف: طلاب لم يعودوا في السجل (أو بيانات قديمة ليست منه) ----------
    const gone = this.data.students.filter(s => !want[s.id]);
    this.pendingDeletes = [];
    const keepGone = gone.length && (gone.length > MAX_AUTO_DELETE || this.holdDeletes) && !this._allowDelete;
    if (keepGone) this.pendingDeletes = gone.map(x => ({ id: x.id, name: x.name, cls: x.cls }));
    else {
      for (const ps of gone) {
        ops.push(b => b.delete(fsM.doc(db, 'students', ps.id)));
        if (ps.pin) await this._deletePage(ops, await keyOf(ps.pin));
      }
    }
    this._allowDelete = false;

    // ---------- كتابة الأنشطة والدرجات ----------
    const haveActs = Object.fromEntries(this.data.activities.map(a => [a.id, a]));
    const haveGrades = Object.fromEntries(this.data.grades.map(g => [g.id, g]));
    for (const [aid, meta] of Object.entries(wantActs)) {
      const cur = haveActs[aid];
      const curMeta = cur && { name: cur.name, max: Number(cur.max), classes: cur.classes, date: cur.date, order: cur.order, cid: cur.cid };
      if (!same(curMeta, meta)) ops.push(b => b.set(fsM.doc(db, 'activities', aid), meta));
      const g = haveGrades[aid];
      if (!g || !same({ scores: g.scores, status: g.status }, wantGrades[aid])) ops.push(b => b.set(fsM.doc(db, 'grades', aid), wantGrades[aid]));
    }
    for (const a of this.data.activities) if (!wantActs[a.id]) ops.push(b => b.delete(fsM.doc(db, 'activities', a.id)));
    for (const g of this.data.grades) if (!wantActs[g.id]) ops.push(b => b.delete(fsM.doc(db, 'grades', g.id)));

    // ---------- صفحات الطلاب (ما يراه الطالب وولي الأمر) ----------
    const actList = Object.entries(wantActs).sort(([, x], [, y]) => x.order - y.order);
    const keys = new Set();
    for (const [pid, s] of Object.entries(final)) {
      const items = actList.filter(([, a]) => a.cid === s.cid).map(([aid, a]) => {
        const gr = wantGrades[aid];
        return { id: aid, name: a.name, max: a.max, date: a.date, score: pid in gr.scores ? gr.scores[pid] : null, status: gr.status[pid] || null };
      });
      const page = { sid: pid, name: s.name, cls: s.cls, items, notes: s.notes };
      const sig = await sha(s.pin + '|' + JSON.stringify(page));
      const key = await keyOf(s.pin); keys.add(key);
      if (sig !== s.sig) {
        ops.push(b => b.set(fsM.doc(db, 'portal', key), { ...page, updated: fsM.serverTimestamp() }));
        ops.push(b => b.set(fsM.doc(db, 'students', pid), { sig }, { merge: true }));
      }
    }
    // مرة في كل جلسة: حذف صفحات قديمة لا تخص أي طالب حالي
    if (!this._swept) {
      for (const ps of gone) if (ps.pin && keepGone) keys.add(await keyOf(ps.pin));
      const pages = await fsM.getDocs(fsM.collection(db, 'portal'));
      for (const d of pages.docs) if (!keys.has(d.id)) await this._deletePage(ops, d.id);
      this._swept = true;
    }

    this.report = { classes: classes.length, students: Object.keys(final).length, activities: Object.keys(wantActs).length };
    return ops;
  },
  async _deletePage(ops, key) {
    const { fsM, db } = F;
    const ms = await fsM.getDocs(fsM.collection(db, 'portal', key, 'messages'));
    ms.docs.forEach(m => ops.push(b => b.delete(m.ref)));
    ops.push(b => b.delete(fsM.doc(db, 'portal', key)));
  },

  // نسخة في Google Sheets إذا كانت المزامنة مفعّلة في البوابة
  _mirrorSoon() {
    clearTimeout(this._mirrorTimer);
    this._mirrorTimer = setTimeout(() => this._mirror().catch(e => console.warn('sheets mirror', e)), 5000);
  },
  async _mirror() {
    const { fsM, db } = F;
    const cfg = await fsM.getDoc(fsM.doc(db, 'config', 'sync'));
    const sync = cfg.exists() ? cfg.data() : null;
    if (!sync || !sync.url) return;
    const grades = {};
    this.data.grades.forEach(g => Object.entries(g.scores || {}).forEach(([sid, v]) => { (grades[sid] = grades[sid] || {})[g.id] = Number(v); }));
    const ms = await fsM.getDocs(fsM.collectionGroup(db, 'messages'));
    const st = { new: 'جديدة', read: 'مقروءة', replied: 'تم الرد' };
    const fmt = v => v && v.toDate ? v.toDate().toISOString().slice(0, 16).replace('T', ' ') : '';
    const messages = ms.docs.map(d => { const m = d.data(); return { id: d.id, studentId: m.sid, name: m.name, cls: m.cls, text: m.text, date: fmt(m.date), status: st[m.status] || '', reply: m.reply || '', replyDate: fmt(m.replyDate) }; });
    await fetch(sync.url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'mirror', key: sync.key, data: {
          students: this.data.students.map(s => ({ id: s.id, name: s.name, cls: s.cls, password: s.pin || '' })),
          activities: this.data.activities.map(a => ({ id: a.id, name: a.name, max: a.max, classes: a.classes, date: a.date })),
          grades, messages
        }
      })
    });
  },

  // تأكيد حذف عدد كبير من الطلاب دفعة واحدة
  async confirmDeletes() { this._allowDelete = true; this.holdDeletes = false; return this.syncNow(); }
};

// أي تعديل في سجل المعلم ← نشر في البوابة بعد ثوانٍ قليلة
export function portalOnStoreChange() {
  const cfg = linkCfg();
  if (!cfg?.email) return;
  portal.init().then(() => portal.autoLogin());
  portal.schedule();
}
