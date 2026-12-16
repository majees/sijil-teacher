// طبقة البيانات: Firebase (مزامنة لحظية + عمل بدون إنترنت) أو وضع تجريبي محلي
import { FIREBASE_CONFIG, LOGIN_DOMAIN } from './config.js';

export const DEL = Object.freeze({ __del: true });
export const COLLS = ['settings', 'classes', 'activities', 'attendance', 'notes', 'photos'];
const FB_VER = '10.12.2';
const DEMO_KEY = 'sijil_demo_v1';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && v !== DEL;
const clone = v => JSON.parse(JSON.stringify(v));

function stripDel(o) {
  for (const k of Object.keys(o)) {
    if (o[k] === DEL) delete o[k];
    else if (isObj(o[k])) stripDel(o[k]);
  }
  return o;
}
function deepMerge(target, patch) {
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (v === DEL) { delete target[k]; continue; }
    if (isObj(v) && isObj(target[k])) deepMerge(target[k], v);
    else target[k] = isObj(v) ? stripDel(clone(v)) : (Array.isArray(v) ? clone(v) : v);
  }
  return target;
}

let fb = null;
async function loadFirebase() {
  if (fb) return fb;
  const B = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [appM, authM, fsM] = await Promise.all([
    import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')
  ]);
  const app = appM.initializeApp(FIREBASE_CONFIG);
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, {
      localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() })
    });
  } catch (e) {
    console.warn('offline cache unavailable', e);
    db = fsM.getFirestore(app);
  }
  fb = { appM, authM, fsM, app, auth, db };
  return fb;
}


export { loadFirebase };
// اسم المستخدم ← البريد الداخلي. عند إعادة تعيين كلمة المرور من مدير النظام يزيد رقم الإصدار v
export const normUser = u => String(u || '').trim().toLowerCase();
export const emailOf = (u, v = 0) => v ? `${normUser(u)}+r${v}@${LOGIN_DOMAIN}` : `${normUser(u)}@${LOGIN_DOMAIN}`;
const userToEmail = u => emailOf(u, 0);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name || '').localeCompare(String(b.name || ''), 'ar', { numeric: true });
export const pairId = (classId, subjectId) => `${classId}~${subjectId}`;
export const caId = (termId, pid, itemId) => `ca~${termId}~${pid}~${itemId}`;

// سجل كل (صف · مادة) مشترك بين معلمه ومدير النظام: الدرجات والحضور والملاحظات في مجموعات عامة
// كل وثيقة فيها الحقل pair (= رقم الصف·المادة) وتسمح قواعد الحماية بها لمن أُسند إليه ذلك فقط
export const SHARED = { activities: 'bacts', attendance: 'batt', notes: 'bnotes' };
const emptyColls = () => Object.fromEntries(COLLS.map(c => [c, {}]));
const emptySchool = () => ({ meta: null, me: null, setup: null, students: {}, photos: {}, pins: {}, staff: {}, logins: {}, loaded: new Set() });

export const store = {
  mode: null,            // 'cloud' | 'demo'
  uid: null,             // رقم المعلم (مسار بياناته الخاصة users/{uid})
  authUid: null,         // رقم الدخول الحالي في Firebase
  username: '',
  ready: false,
  raw: emptyColls(),     // بيانات المعلم الخاصة كما هي في Firestore
  state: emptyColls(),   // ما تعرضه الشاشات (مبني من بيانات المدرسة + بيانات المعلم)
  school: emptySchool(),
  staffMissing: false,   // حساب دخول غير مربوط بمعلم
  sync: { online: navigator.onLine, pending: false },
  onChange: () => {},
  _unsubs: [],
  _schoolUnsubs: {},
  _pending: {},
  serverLoaded: new Set(),
  // هل وصلت البيانات من الخادم (وليس من ذاكرة الجهاز فقط)؟
  fromServer(...cs) { return this.mode === 'demo' || cs.every(c => this.serverLoaded.has(c)); },

  hasCloud() {
    return !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && !/^YOUR/.test(FIREBASE_CONFIG.apiKey));
  },
  fb() { return fb; },

  emit() { try { this.derive(); this.onChange(); } catch (e) { console.error(e); } },

  // ---------- الأدوار والصلاحيات ----------
  get me() { return this.school.me; },
  isAdmin() { return this.mode === 'cloud' && this.school.me?.role === 'admin' && this.school.me?.active === true; },
  schoolMode() { return this.mode === 'cloud' && !!this.school.me; },
  term() { return this.school.setup?.term || { id: 't0', name: '' }; },
  // سبب قفل الحساب (أو null): موقوف، أو انتهت مدة الدخول
  lockReason() {
    const m = this.school.me; if (this.mode !== 'cloud' || !m) return null;
    if (m.active !== true) return 'off';
    if (m.role !== 'admin' && m.until && (m.until.toMillis ? m.until.toMillis() : +new Date(m.until)) <= Date.now()) return 'expired';
    return null;
  },

  // ---------- المصادقة ----------
  async watchAuth(cb) {
    if (!this.hasCloud()) { cb(null); return; }
    const { authM, auth } = await loadFirebase();
    authM.onAuthStateChanged(auth, user => cb(user));
  },
  // هل أُعدّ النظام (يوجد مدير نظام)؟ null = تعذّر التحقق
  async schoolExists() {
    const { fsM, db } = await loadFirebase();
    try { const s = await fsM.getDoc(fsM.doc(db, 'school', 'meta')); this.school.meta = s.exists() ? s.data() : null; return s.exists(); }
    catch (e) { console.warn(e); return null; }
  },
  async login(username, pass) {
    const { authM, auth, fsM, db } = await loadFirebase();
    let v = 0;
    try { const s = await fsM.getDoc(fsM.doc(db, 'logins', normUser(username))); if (s.exists()) v = s.data().v || 0; } catch (e) { console.warn(e); }
    return authM.signInWithEmailAndPassword(auth, emailOf(username, v), pass);
  },
  // إنشاء حساب مدير النظام الأول (مرة واحدة)
  async bootstrap(o) {
    this.bootPromise = this._bootstrap(o);
    try { return await this.bootPromise; } finally { this.bootPromise = null; }
  },
  async _bootstrap({ username, pass, name, school }) {
    const { authM, auth, fsM, db } = await loadFirebase();
    const u = normUser(username);
    const cred = await authM.createUserWithEmailAndPassword(auth, userToEmail(u), pass);
    const uid = cred.user.uid;
    const y = new Date().getFullYear(); const m = new Date().getMonth();
    const year = m >= 7 ? `${y} / ${y + 1}` : `${y - 1} / ${y}`;
    const term = { id: 't' + Date.now().toString(36), name: m >= 7 || m === 0 ? 'الفصل الدراسي الأول' : 'الفصل الدراسي الثاني' };
    const b = fsM.writeBatch(db);
    b.set(fsM.doc(db, 'school', 'meta'), { name: school, adminStaff: uid, created: Date.now(), term: term.id, termName: term.name });
    b.set(fsM.doc(db, 'staff', uid), { uid, username: u, name, role: 'admin', active: true, until: null, pairs: [], classes: [], created: Date.now() });
    b.set(fsM.doc(db, 'uidmap', uid), { staff: uid });
    b.set(fsM.doc(db, 'logins', u), { v: 0 });
    await b.commit();
    await fsM.setDoc(fsM.doc(db, 'school', 'setup'), { school, year, term, classes: [], subjects: [] });
    await fsM.setDoc(fsM.doc(db, 'users', uid, 'secret', 'cred'), { pass, by: 'self', at: Date.now() }).catch(() => { });
    return uid;
  },
  async verifyPassword(pass) {
    if (this.mode !== 'cloud') return true;
    const { authM, auth } = await loadFirebase();
    const email = auth.currentUser?.email;
    await authM.signInWithEmailAndPassword(auth, email, pass);
    return true;
  },
  async changePassword(oldPass, newPass) {
    const { authM, auth } = await loadFirebase();
    const user = auth.currentUser;
    await authM.reauthenticateWithCredential(user, authM.EmailAuthProvider.credential(user.email, oldPass));
    await authM.updatePassword(user, newPass);
    await this.saveCred(this.uid, newPass, 'self').catch(e => console.warn(e));
  },
  // نسخة من كلمة المرور يقرؤها مدير النظام فقط (Firebase لا يسمح باسترجاع كلمات المرور)
  // مكانها خارج البيانات التي تُزامن وتُنسخ احتياطياً
  async saveCred(staffId, pass, by) {
    const { fsM, db } = await loadFirebase();
    await fsM.setDoc(fsM.doc(db, 'users', staffId, 'secret', 'cred'), { pass: String(pass), by, at: Date.now() });
  },
  async logout() {
    this._unsubs.forEach(u => u()); this._unsubs = [];
    Object.values(this._schoolUnsubs).forEach(u => u()); this._schoolUnsubs = {};
    if (this.mode === 'cloud') { const { authM, auth } = await loadFirebase(); await authM.signOut(auth); }
    if (this.mode === 'demo') { try { localStorage.removeItem('sijil_demo_on'); } catch (e) { } }
  },

  // ---------- بدء التشغيل ----------
  async startCloud(user) {
    const { fsM, db } = await loadFirebase();
    this.mode = 'cloud';
    this.authUid = user.uid;
    this.username = (user.email || '').split('@')[0].replace(/\+r\d+$/, '');
    this.raw = emptyColls(); this.school = emptySchool();
    this.serverLoaded = new Set();
    this.lastError = null; this.staffMissing = false;
    // من هو المعلم المرتبط بهذا الدخول؟
    let staffId = null;
    try {
      const m = await fsM.getDoc(fsM.doc(db, 'uidmap', user.uid));
      if (m.exists()) staffId = m.data().staff;
    } catch (e) { console.error(e); this.lastError = e; }
    if (!staffId) { this.staffMissing = true; this.ready = true; this.emit(); return; }
    this.uid = staffId;
    const S = this.school;
    const need = new Set(['me', 'setup', ...COLLS]);
    const loaded = new Set();
    const mark = k => { loaded.add(k); if (!this.ready && [...need].every(x => loaded.has(x))) this.ready = true; };
    // لا ننتظر أكثر من 5 ثوانٍ: يظهر التطبيق بما وصل، والباقي يصل لاحقاً
    setTimeout(() => { if (!this.ready) { this.ready = true; this.emit(); } }, 5000);
    const fail = (k, e) => { console.error('snapshot', k, e); if (k !== 'setup' || !this.lockReason()) this.lastError = e; mark(k); this.emit(); };

    this._unsubs.push(fsM.onSnapshot(fsM.doc(db, 'staff', staffId), snap => {
      const prev = S.me;
      S.me = snap.exists() ? snap.data() : null;
      if (S.me && S.me.uid !== user.uid) S.me = { ...S.me, active: false }; // دخول قديم بعد إعادة تعيين كلمة المرور
      mark('me');
      this._watchSchool(prev);
      this.emit();
    }, e => fail('me', e)));
    this._unsubs.push(fsM.onSnapshot(fsM.doc(db, 'school', 'setup'), snap => {
      S.setup = snap.exists() ? snap.data() : { classes: [], subjects: [], term: { id: 't0', name: '' } };
      S.loaded.add('setup'); mark('setup'); this.emit();
    }, e => fail('setup', e)));
    fsM.getDoc(fsM.doc(db, 'school', 'meta')).then(s => { S.meta = s.exists() ? s.data() : null; this.emit(); }).catch(() => { });

    this.priv = Object.fromEntries(Object.keys(SHARED).map(c => [c, {}])); this.privLoaded = new Set();
    for (const c of COLLS) {
      const shared = !!SHARED[c];
      this._unsubs.push(fsM.onSnapshot(
        fsM.collection(db, 'users', staffId, c),
        { includeMetadataChanges: true },
        snap => {
          const target = shared ? this.priv[c] : this.raw[c];
          for (const ch of snap.docChanges()) {
            if (ch.type === 'removed') delete target[ch.doc.id];
            else target[ch.doc.id] = ch.doc.data();
          }
          if (shared) { if (!snap.metadata.fromCache) this.privLoaded.add(c); mark(c); this._migrate(); this.emit(); return; }
          this._pending[c] = snap.metadata.hasPendingWrites;
          if (c === 'settings' && !snap.metadata.fromCache) this.serverSettings = true;
          if (!snap.metadata.fromCache) { this.serverLoaded.add(c); if (c === 'settings') this._migrate(); }
          this.sync.pending = Object.values(this._pending).some(Boolean);
          mark(c); this.emit();
        },
        e => fail(c, e)
      ));
    }
  },
  // بيانات المدرسة المشتركة: مدير النظام يرى الكل، والمعلم يرى طلاب صفوفه فقط
  _watchSchool(prev) {
    const { fsM, db } = fb; const S = this.school; const me = S.me;
    const U = this._schoolUnsubs;
    const stop = k => { if (U[k]) { U[k](); delete U[k]; } };
    const admin = me?.role === 'admin' && me?.active === true;
    const wasAdmin = prev?.role === 'admin' && prev?.active === true;
    const locked = !!this.lockReason();
    // أعِد الاشتراك عند تغيّر الدور أو الصفوف أو القفل
    const sig = JSON.stringify([admin, locked, admin ? [] : (me?.classes || []).slice().sort(), admin ? [] : (me?.pairs || []).slice().sort()]);
    if (sig === this._schoolSig) return;
    this._schoolSig = sig;
    Object.keys(U).forEach(stop);
    S.students = {}; S.photos = {}; S.pins = {}; S.staff = {}; S.logins = {};
    for (const c of Object.keys(SHARED)) { this.raw[c] = {}; this.serverLoaded.delete(c); }
    if (!me || locked) return;
    // السجلات المشتركة: مدير النظام يقرأ الكل، والمعلم يقرأ (صفوفه · مواده) فقط
    for (const [c, coll] of Object.entries(SHARED)) {
      const qs = admin ? [[c, fsM.collection(db, coll)]] : (me.pairs || []).map(p => [c + '_' + p, fsM.query(fsM.collection(db, coll), fsM.where('pair', '==', p))]);
      const got = new Set();
      if (!qs.length) this.serverLoaded.add(c);
      for (const [key, q] of qs) {
        U['sh_' + key] = fsM.onSnapshot(q, { includeMetadataChanges: true }, snap => {
          for (const ch of snap.docChanges()) {
            if (ch.type === 'removed') delete this.raw[c][ch.doc.id]; else this.raw[c][ch.doc.id] = ch.doc.data();
          }
          this._pending['sh_' + key] = snap.metadata.hasPendingWrites;
          this.sync.pending = Object.values(this._pending).some(Boolean);
          if (!snap.metadata.fromCache) { got.add(key); if (got.size === qs.length) { this.serverLoaded.add(c); this._migrate(); } }
          this.emit();
        }, e => { console.error('shared', key, e); this.lastError = e; this.emit(); });
      }
    }
    const coll = (key, name, target, q) => {
      U[key] = fsM.onSnapshot(q || fsM.collection(db, name), snap => {
        for (const ch of snap.docChanges()) {
          if (ch.type === 'removed') delete S[target][ch.doc.id]; else S[target][ch.doc.id] = ch.doc.data();
        }
        S.loaded.add(key); this.emit();
      }, e => { console.error('school', key, e); this.emit(); });
    };
    if (admin) {
      coll('students', 'sstudents', 'students');
      coll('photos', 'photos', 'photos');
      coll('pins', 'pins', 'pins');
      coll('staff', 'staff', 'staff');
      coll('logins', 'logins', 'logins');
    } else {
      for (const cid of me.classes || []) {
        coll('st_' + cid, null, 'students', fsM.query(fsM.collection(db, 'sstudents'), fsM.where('classId', '==', cid)));
        coll('ph_' + cid, null, 'photos', fsM.query(fsM.collection(db, 'photos'), fsM.where('classId', '==', cid)));
      }
    }
  },

  // رقم (الصف · المادة) لوثيقة في السجل المشترك
  _pairOf(c, id, data) {
    if (data && data.classId) return data.classId;
    const cur = this.raw[c]?.[id]; if (cur?.pair || cur?.classId) return cur.pair || cur.classId;
    if (c === 'activities' && String(id).startsWith('ca~')) return String(id).split('~').slice(2, 4).join('~');
    if (c === 'attendance') return String(id).split('_')[0];
    return null;
  },
  _isShared(c) { return this.mode === 'cloud' && !!SHARED[c]; },
  // نقل لمرة واحدة: ما رُصد سابقاً في سجل المعلم الخاص ← السجل المشترك (دون الكتابة فوق درجات موجودة)
  _migrate() {
    if (this._migrating || this.mode !== 'cloud' || !this.school.me || this.lockReason()) return;
    if (!this.serverLoaded.has('settings') || (this.raw.settings.migr?.books && !this._forceMigrate)) return;
    if (!Object.keys(SHARED).every(c => this.privLoaded?.has(c) && this.serverLoaded.has(c))) return;
    this._migrating = true;
    const pairs = new Set(this.school.me.pairs || []); const ops = [];
    for (const c of Object.keys(SHARED)) {
      for (const [id, d] of Object.entries(this.priv[c])) {
        const p = d.classId || this._pairOf(c, id, null); if (!p || !pairs.has(p)) continue;
        const cur = this.raw[c][id];
        if (!cur) ops.push({ c, id, data: { ...d, pair: p, classId: p } });
        else if (c === 'activities' && d.grades) {
          const add = Object.fromEntries(Object.entries(d.grades).filter(([sid]) => !(sid in (cur.grades || {}))));
          if (Object.keys(add).length) ops.push({ c, id, data: { ...cur, grades: { ...(cur.grades || {}), ...add } } });
        } else if (c === 'attendance' && d.days) {
          const days = { ...(cur.days || {}) };
          for (const [dd, m] of Object.entries(d.days)) days[dd] = { ...m, ...(days[dd] || {}) };
          ops.push({ c, id, data: { ...cur, days } });
        }
      }
    }
    const done = () => { this.patch('settings', 'migr', { books: Date.now(), moved: ops.length }); this._forceMigrate = false; this._migrateResult?.(ops.length); };
    if (!ops.length) { done(); this._migrating = false; return; }
    this._batch(ops).then(done).finally(() => { this._migrating = false; });
  },
  // إعادة النقل يدوياً (آمنة: لا تكتب فوق درجات موجودة في السجل المشترك)
  migrateNow() {
    return new Promise((res, rej) => {
      if (!Object.keys(SHARED).every(c => this.privLoaded?.has(c) && this.serverLoaded.has(c))) { rej(new Error('البيانات لم تُحمَّل بعد، انتظر قليلاً ثم حاول')); return; }
      this._forceMigrate = true; this._migrateResult = res; this._migrating = false; this._migrate();
      setTimeout(() => rej(new Error('تعذّر النقل — تحقق من الاتصال ومن نشر قواعد الحماية الجديدة')), 20000);
    });
  },

  // ---------- ما تعرضه الشاشات ----------
  // كل (صف + مادة) يدرّسها المعلم = «صف» في السجل، طلابه من قائمة المدرسة،
  // وأنشطة التقويم المستمر من قالب المادة (لا يغيّرها المعلم)، والأنشطة الإضافية من سجله الخاص.
  derive() {
    const R = this.raw, S = this.school;
    if (this.mode !== 'cloud' || !S.me) { this.state = R; return; }
    const setup = S.setup || {}; const term = setup.term || { id: 't0', name: '' };
    const clsMap = Object.fromEntries((setup.classes || []).map((c, i) => [c.id, { order: i, ...c }]));
    const subMap = Object.fromEntries((setup.subjects || []).map((x, i) => [x.id, { order: i, ...x }]));
    const byClass = {};
    for (const [id, s] of Object.entries(S.students)) (byClass[s.classId] || (byClass[s.classId] = [])).push({ id, name: s.name, birth: s.birth || '', phone: s.phone || '', info: s.info || '', order: s.order ?? 0 });
    Object.values(byClass).forEach(l => l.sort(byOrder));
    const pairs = (S.me.pairs || []).map(p => { const [c, x] = String(p).split('~'); return { p, c: clsMap[c], x: subMap[x] }; })
      .filter(o => o.c && o.x).sort((a, b) => a.c.order - b.c.order || a.x.order - b.x.order);
    const classes = {}; const activities = {};
    pairs.forEach(({ p, c, x }, i) => {
      const r = R.classes[p] || {};
      classes[p] = { picker: r.picker, pickLast: r.pickLast, name: `${c.name} · ${x.name}`, y: 'school', t: term.id, order: i, created: 0,
        students: byClass[c.id] || [], school: { classId: c.id, subjectId: x.id, className: c.name, subjectName: x.name } };
      (x.ca || []).forEach((it, k) => {
        const id = caId(term.id, p, it.id); const rr = R.activities[id];
        activities[id] = { classId: p, name: it.name, max: Number(it.max) || 0, date: '', order: k, created: 0, kind: 'ca', grades: rr?.grades || {} };
      });
    });
    for (const [id, a] of Object.entries(R.activities)) {
      if (id.startsWith('ca~') || !classes[a.classId] || (a.term && a.term !== term.id)) continue;
      activities[id] = { ...a, kind: 'ex', grades: a.grades || {} };
    }
    const main = { ...(R.settings.main || {}) };
    main.years = [{ id: 'school', name: setup.year || '', terms: [{ id: term.id, name: term.name || 'الفصل الحالي' }] }];
    main.cur = { y: 'school', t: term.id };
    const subjNames = [...new Set(pairs.map(o => o.x.name))].join('، ');
    main.teacher = { ...(main.teacher || {}), name: S.me.name || '', school: setup.school || S.meta?.name || '', subject: subjNames };
    const photos = {}; for (const [k, v] of Object.entries(S.photos)) photos[k] = { d: v.d };
    this.state = { settings: { ...R.settings, main }, classes, activities, attendance: R.attendance, notes: R.notes, photos };
  },

  startDemo() {
    this.mode = 'demo';
    this.uid = 'demo';
    this.username = 'تجريبي';
    try { localStorage.setItem('sijil_demo_on', '1'); } catch (e) { }
    try {
      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null');
      if (raw) for (const c of COLLS) this.raw[c] = raw[c] || {};
    } catch (e) { console.warn(e); }
    this.ready = true;
    this.emit();
  },
  _saveDemo() {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(this.raw)); }
    catch (e) { window.dispatchEvent(new CustomEvent('store-error', { detail: { code: 'quota' } })); }
  },
  _ref(c, id) { return this._isShared(c) ? fb.fsM.doc(fb.db, SHARED[c], id) : fb.fsM.doc(fb.db, 'users', this.uid, c, id); },
  // كل كتابة في السجل المشترك تحمل رقم (الصف · المادة) لتتحقق منه قواعد الحماية
  _withPair(c, id, data) {
    if (!this._isShared(c) || !data) return data;
    const p = this._pairOf(c, id, data); return p ? { ...data, pair: p, classId: data.classId || p } : data;
  },
  _toFs(o) {
    if (o === DEL) return fb.fsM.deleteField();
    if (isObj(o)) { const r = {}; for (const k of Object.keys(o)) r[k] = this._toFs(o[k]); return r; }
    return o;
  },
  _err(e) { console.error(e); window.dispatchEvent(new CustomEvent('store-error', { detail: e })); },
  // الأنشطة الإضافية تُربط بالفصل الدراسي الحالي للمدرسة
  _tag(c, id, data) {
    if (this.schoolMode() && c === 'activities' && !String(id).startsWith('ca~') && data && !data.term) return { ...data, term: this.term().id };
    return data;
  },

  // ---------- الكتابة (في بيانات المعلم الخاصة) ----------
  put(c, id, data) {
    data = this._withPair(c, id, this._tag(c, id, data));
    if (this.mode === 'demo') { this.raw[c][id] = stripDel(clone(data)); this._saveDemo(); this.emit(); return; }
    fb.fsM.setDoc(this._ref(c, id), data).catch(e => this._err(e));
  },
  // دمج عميق للحقول (المصفوفات تُستبدل كاملة، DEL يحذف الحقل)
  patch(c, id, obj) {
    if (this.mode === 'demo') {
      this.raw[c][id] = deepMerge(this.raw[c][id] || {}, obj);
      this._saveDemo(); this.emit(); return;
    }
    fb.fsM.setDoc(this._ref(c, id), this._toFs(this._withPair(c, id, obj)), { merge: true }).catch(e => this._err(e));
  },
  remove(c, id) {
    if (this.mode === 'demo') { delete this.raw[c][id]; this._saveDemo(); this.emit(); return; }
    fb.fsM.deleteDoc(this._ref(c, id)).catch(e => this._err(e));
  },
  removeMany(list) { // [[c,id],...]
    if (this.mode === 'demo') { list.forEach(([c, id]) => delete this.raw[c][id]); this._saveDemo(); this.emit(); return; }
    this._batch(list.map(([c, id]) => ({ c, id, del: true })));
  },
  putMany(list) { // [{c,id,data}]
    list = list.map(o => o.del ? o : { ...o, data: this._withPair(o.c, o.id, this._tag(o.c, o.id, o.data)) });
    if (this.mode === 'demo') { list.forEach(({ c, id, data }) => this.raw[c][id] = clone(data)); this._saveDemo(); this.emit(); return; }
    this._batch(list);
  },
  _batch(ops) {
    const { fsM, db } = fb;
    const commits = [];
    for (let i = 0; i < ops.length; i += 400) {
      const b = fsM.writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        if (op.del) b.delete(this._ref(op.c, op.id)); else b.set(this._ref(op.c, op.id), this._withPair(op.c, op.id, op.data));
      }
      commits.push(b.commit().catch(e => this._err(e)));
    }
    return Promise.all(commits);
  },

  // ---------- النسخ الاحتياطية السحابية ----------
  // تُحفظ في users/{uid}/backups (البيانات الوصفية) و users/{uid}/backupParts (المحتوى مقسّماً)
  // ولا تتأثر بحذف جميع البيانات ولا باسترجاع نسخة.
  _demoBk() { try { return JSON.parse(localStorage.getItem('sijil_demo_backups') || '[]'); } catch (e) { return []; } },
  _demoBkSave(list) { localStorage.setItem('sijil_demo_backups', JSON.stringify(list)); },
  async backupList() {
    if (this.mode === 'demo') return this._demoBk().map(({ data, ...m }) => m).sort((a, b) => b.at - a.at);
    const { fsM, db } = fb;
    const snap = await fsM.getDocs(fsM.collection(db, 'users', this.uid, 'backups'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at);
  },
  async backupSave(meta = {}) {
    const state = this.dump();
    const json = JSON.stringify(state);
    const counts = {
      classes: Object.keys(this.state.classes || {}).length,
      students: Object.values(this.state.classes || {}).reduce((n, c) => n + (c.students || []).length, 0),
      activities: Object.keys(this.state.activities || {}).length
    };
    const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const CH = 200000; const parts = [];
    for (let i = 0; i < json.length; i += CH) parts.push(json.slice(i, i + CH));
    const m = { kind: meta.kind || 'manual', note: meta.note || '', at: Date.now(), parts: parts.length, size: json.length, counts };
    if (this.mode === 'demo') {
      const list = this._demoBk(); list.push({ id, ...m, data: json });
      this._demoBkSave(list); return { id, ...m };
    }
    const ops = parts.map((d, i) => ({ c: 'backupParts', id: `${id}_${i}`, data: { bid: id, i, d } }));
    ops.push({ c: 'backups', id, data: m });
    const done = this._batch(ops).then(() => 'saved');
    const r = await Promise.race([done, new Promise(res => setTimeout(() => res('queued'), 8000))]);
    return { id, ...m, queued: r === 'queued' };
  },
  async backupLoad(id) {
    if (this.mode === 'demo') { const b = this._demoBk().find(x => x.id === id); if (!b) throw new Error('not-found'); return JSON.parse(b.data); }
    const { fsM } = fb;
    const meta = await fsM.getDoc(this._ref('backups', id));
    if (!meta.exists()) throw new Error('not-found');
    const n = meta.data().parts || 1;
    const docs = await Promise.all(Array.from({ length: n }, (_, i) => fsM.getDoc(this._ref('backupParts', `${id}_${i}`))));
    if (docs.some(d => !d.exists())) throw new Error('incomplete');
    return JSON.parse(docs.map(d => d.data().d).join(''));
  },
  async backupDelete(id, parts = 1) {
    if (this.mode === 'demo') { this._demoBkSave(this._demoBk().filter(x => x.id !== id)); return; }
    const ops = Array.from({ length: parts }, (_, i) => ({ c: 'backupParts', id: `${id}_${i}`, del: true }));
    ops.push({ c: 'backups', id, del: true });
    await Promise.race([this._batch(ops), new Promise(res => setTimeout(res, 6000))]);
  },

  // ---------- النسخ الاحتياطي (بيانات المعلم الخاصة فقط) ----------
  dump() { return clone(this.raw); },
  replaceAll(data) {
    const next = Object.fromEntries(COLLS.map(c => [c, (data && data[c]) || {}]));
    if (this.mode === 'demo') { this.raw = next; this._saveDemo(); this.emit(); return Promise.resolve(); }
    const ops = [];
    for (const c of COLLS) {
      if (!this._isShared(c)) for (const id of Object.keys(this.raw[c])) if (!next[c][id]) ops.push({ c, id, del: true });
      for (const [id, d] of Object.entries(next[c])) ops.push({ c, id, data: d });
    }
    // لا ننتظر تأكيد الخادم (قد يكون الجهاز غير متصل) — التغييرات تُطبَّق محلياً فوراً وتُرفع عند الاتصال
    const p = this._batch(ops);
    return Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
  }
};

window.addEventListener('online', () => { store.sync.online = true; store.emit(); });
window.addEventListener('offline', () => { store.sync.online = false; store.emit(); });
