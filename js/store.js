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

const userToEmail = u => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

export const store = {
  mode: null,            // 'cloud' | 'demo'
  uid: null,
  username: '',
  ready: false,
  state: Object.fromEntries(COLLS.map(c => [c, {}])),
  sync: { online: navigator.onLine, pending: false },
  onChange: () => {},
  _unsubs: [],
  _pending: {},
  serverLoaded: new Set(),
  // هل وصلت البيانات من الخادم (وليس من ذاكرة الجهاز فقط)؟
  fromServer(...cs) { return this.mode === 'demo' || cs.every(c => this.serverLoaded.has(c)); },

  hasCloud() {
    return !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && !/^YOUR/.test(FIREBASE_CONFIG.apiKey));
  },

  emit() { try { this.onChange(); } catch (e) { console.error(e); } },

  // ---------- المصادقة ----------
  async watchAuth(cb) {
    if (!this.hasCloud()) { cb(null); return; }
    const { authM, auth } = await loadFirebase();
    authM.onAuthStateChanged(auth, user => cb(user));
  },
  async login(username, pass) {
    const { authM, auth } = await loadFirebase();
    return authM.signInWithEmailAndPassword(auth, userToEmail(username), pass);
  },
  async register(username, pass) {
    const { authM, auth } = await loadFirebase();
    return authM.createUserWithEmailAndPassword(auth, userToEmail(username), pass);
  },
  async verifyPassword(pass) {
    if (this.mode !== 'cloud') return true;
    const { authM, auth } = await loadFirebase();
    const email = auth.currentUser?.email;
    await authM.signInWithEmailAndPassword(auth, email, pass);
    return true;
  },
  async logout() {
    this._unsubs.forEach(u => u()); this._unsubs = [];
    if (this.mode === 'cloud') { const { authM, auth } = await loadFirebase(); await authM.signOut(auth); }
    if (this.mode === 'demo') { try { localStorage.removeItem('sijil_demo_on'); } catch (e) { } }
  },

  // ---------- بدء التشغيل ----------
  async startCloud(user) {
    const { fsM, db } = await loadFirebase();
    this.mode = 'cloud';
    this.uid = user.uid;
    this.username = (user.email || '').split('@')[0];
    this.state = Object.fromEntries(COLLS.map(c => [c, {}]));
    this.serverLoaded = new Set();
    const loaded = new Set();
    this.lastError = null;
    // لا ننتظر أكثر من 4 ثوانٍ: يظهر التطبيق بما وصل، والباقي يصل لاحقاً
    setTimeout(() => { if (!this.ready) { this.ready = true; this.emit(); } }, 4000);
    for (const c of COLLS) {
      const un = fsM.onSnapshot(
        fsM.collection(db, 'users', user.uid, c),
        { includeMetadataChanges: true },
        snap => {
          for (const ch of snap.docChanges()) {
            if (ch.type === 'removed') delete this.state[c][ch.doc.id];
            else this.state[c][ch.doc.id] = ch.doc.data();
          }
          this._pending[c] = snap.metadata.hasPendingWrites;
          if (c === 'settings' && !snap.metadata.fromCache) this.serverSettings = true;
          if (!snap.metadata.fromCache) this.serverLoaded.add(c);
          this.sync.pending = Object.values(this._pending).some(Boolean);
          loaded.add(c);
          if (!this.ready && loaded.size === COLLS.length) this.ready = true;
          this.emit();
        },
        err => {
          console.error('snapshot', c, err);
          this.lastError = err; loaded.add(c);
          if (!this.ready && loaded.size === COLLS.length) this.ready = true;
          this.emit();
        }
      );
      this._unsubs.push(un);
    }
  },
  startDemo() {
    this.mode = 'demo';
    this.uid = 'demo';
    this.username = 'تجريبي';
    try { localStorage.setItem('sijil_demo_on', '1'); } catch (e) { }
    try {
      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null');
      if (raw) for (const c of COLLS) this.state[c] = raw[c] || {};
    } catch (e) { console.warn(e); }
    this.ready = true;
    this.emit();
  },
  _saveDemo() {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(this.state)); }
    catch (e) { window.dispatchEvent(new CustomEvent('store-error', { detail: { code: 'quota' } })); }
  },
  _ref(c, id) { return fb.fsM.doc(fb.db, 'users', this.uid, c, id); },
  _toFs(o) {
    if (o === DEL) return fb.fsM.deleteField();
    if (isObj(o)) { const r = {}; for (const k of Object.keys(o)) r[k] = this._toFs(o[k]); return r; }
    return o;
  },
  _err(e) { console.error(e); window.dispatchEvent(new CustomEvent('store-error', { detail: e })); },

  // ---------- الكتابة ----------
  put(c, id, data) {
    if (this.mode === 'demo') { this.state[c][id] = stripDel(clone(data)); this._saveDemo(); this.emit(); return; }
    fb.fsM.setDoc(this._ref(c, id), data).catch(e => this._err(e));
  },
  // دمج عميق للحقول (المصفوفات تُستبدل كاملة، DEL يحذف الحقل)
  patch(c, id, obj) {
    if (this.mode === 'demo') {
      this.state[c][id] = deepMerge(this.state[c][id] || {}, obj);
      this._saveDemo(); this.emit(); return;
    }
    fb.fsM.setDoc(this._ref(c, id), this._toFs(obj), { merge: true }).catch(e => this._err(e));
  },
  remove(c, id) {
    if (this.mode === 'demo') { delete this.state[c][id]; this._saveDemo(); this.emit(); return; }
    fb.fsM.deleteDoc(this._ref(c, id)).catch(e => this._err(e));
  },
  removeMany(list) { // [[c,id],...]
    if (this.mode === 'demo') { list.forEach(([c, id]) => delete this.state[c][id]); this._saveDemo(); this.emit(); return; }
    this._batch(list.map(([c, id]) => ({ c, id, del: true })));
  },
  putMany(list) { // [{c,id,data}]
    if (this.mode === 'demo') { list.forEach(({ c, id, data }) => this.state[c][id] = clone(data)); this._saveDemo(); this.emit(); return; }
    this._batch(list);
  },
  _batch(ops) {
    const { fsM, db } = fb;
    const commits = [];
    for (let i = 0; i < ops.length; i += 400) {
      const b = fsM.writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        if (op.del) b.delete(this._ref(op.c, op.id)); else b.set(this._ref(op.c, op.id), op.data);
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
      classes: Object.keys(state.classes || {}).length,
      students: Object.values(state.classes || {}).reduce((n, c) => n + (c.students || []).length, 0),
      activities: Object.keys(state.activities || {}).length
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

  // ---------- النسخ الاحتياطي ----------
  dump() { return clone(this.state); },
  replaceAll(data) {
    const next = Object.fromEntries(COLLS.map(c => [c, (data && data[c]) || {}]));
    if (this.mode === 'demo') { this.state = next; this._saveDemo(); this.emit(); return Promise.resolve(); }
    const ops = [];
    for (const c of COLLS) {
      for (const id of Object.keys(this.state[c])) if (!next[c][id]) ops.push({ c, id, del: true });
      for (const [id, d] of Object.entries(next[c])) ops.push({ c, id, data: d });
    }
    // لا ننتظر تأكيد الخادم (قد يكون الجهاز غير متصل) — التغييرات تُطبَّق محلياً فوراً وتُرفع عند الاتصال
    const p = this._batch(ops);
    return Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
  }
};

window.addEventListener('online', () => { store.sync.online = true; store.emit(); });
window.addEventListener('offline', () => { store.sync.online = false; store.emit(); });
