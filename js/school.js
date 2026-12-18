// عمليات مدير النظام (الصفوف، الطلاب، الصور، الأرقام السرية، المواد، المعلمون)
// والنشر التلقائي لصفحات المواد في بوابة الدرجات.
import { store, loadFirebase, emailOf, normUser, pairId } from './store.js';
import { FIREBASE_CONFIG } from './config.js';

const enc = new TextEncoder();
async function sha(text) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// نفس طريقة البوابة: الرقم السري ← مفتاح صفحة الطالب
export const keyOf = pin => sha('dirar-portal:' + String(pin).trim());
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const rid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const F = () => store.fb();
const ref = (...p) => F().fsM.doc(F().db, ...p);
async function commit(ops) {
  const { fsM, db } = F();
  for (let i = 0; i < ops.length; i += 400) {
    const b = fsM.writeBatch(db);
    ops.slice(i, i + 400).forEach(op => op(b));
    await b.commit();
  }
}
const setup = () => store.school.setup || { classes: [], subjects: [], term: { id: 't0', name: '' } };
const className = cid => setup().classes.find(c => c.id === cid)?.name || '';

// ================= إعدادات المدرسة =================
export async function saveSetup(patch) {
  await F().fsM.setDoc(ref('school', 'setup'), patch, { merge: true });
  if (patch.school != null || patch.term) {
    const m = {}; if (patch.school != null) m.name = patch.school; if (patch.term) { m.term = patch.term.id; m.termName = patch.term.name || ''; }
    await F().fsM.setDoc(ref('school', 'meta'), m, { merge: true });
  }
}
export async function newTerm(name) {
  const term = { id: 't' + Date.now().toString(36), name: clean(name) };
  await saveSetup({ term });
  return term;
}

// ================= الصفوف =================
export async function addClass(name) {
  const list = [...setup().classes, { id: 'c' + rid(), name: clean(name) }];
  await saveSetup({ classes: list });
}
export async function renameClass(id, name) {
  const list = setup().classes.map(c => c.id === id ? { ...c, name: clean(name) } : c);
  await saveSetup({ classes: list });
  // اسم الصف يظهر في البوابة
  const ops = Object.entries(store.school.students).filter(([, s]) => s.classId === id)
    .map(([sid]) => b => b.set(ref('pub', sid), { cls: clean(name) }, { merge: true }));
  await commit(ops);
}
export async function moveClass(id, dir) {
  const list = [...setup().classes]; const i = list.findIndex(c => c.id === id); const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await saveSetup({ classes: list });
}
export async function deleteClass(id) {
  if (Object.values(store.school.students).some(s => s.classId === id)) throw new Error('انقل طلاب الصف أو احذفهم أولاً');
  await saveSetup({ classes: setup().classes.filter(c => c.id !== id) });
  await stripPairs(p => p.split('~')[0] === id);
}

// ================= المواد وأنشطة التقويم المستمر =================
export async function saveSubject(sub) {
  const list = [...setup().subjects]; const i = list.findIndex(x => x.id === sub.id);
  const item = { id: sub.id || 'm' + rid(), name: clean(sub.name), ca: (sub.ca || []).map(x => ({ id: x.id || 'a' + rid(), name: clean(x.name), max: Number(x.max) || 0 })) };
  if (i >= 0) list[i] = item; else list.push(item);
  await saveSetup({ subjects: list });
  return item;
}
export async function moveSubject(id, dir) {
  const list = [...setup().subjects]; const i = list.findIndex(c => c.id === id); const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await saveSetup({ subjects: list });
}
export async function deleteSubject(id) {
  await saveSetup({ subjects: setup().subjects.filter(x => x.id !== id) });
  await stripPairs(p => p.split('~')[1] === id);
}
// إزالة إسنادات لم تعد موجودة من حسابات المعلمين
async function stripPairs(drop) {
  const ops = [];
  for (const [id, st] of Object.entries(store.school.staff)) {
    const pairs = (st.pairs || []).filter(p => !drop(p));
    if (pairs.length !== (st.pairs || []).length) ops.push(b => b.update(ref('staff', id), { pairs, classes: classesOf(pairs) }));
  }
  await commit(ops);
}
const classesOf = pairs => [...new Set(pairs.map(p => p.split('~')[0]))];

// ================= الطلاب =================
function newPin(used) {
  let p; do { p = String(Math.floor(100000 + Math.random() * 900000)); } while (used.has(p));
  used.add(p); return p;
}
const usedPins = () => new Set(Object.values(store.school.pins).map(x => x.pin));

export async function addStudents(classId, list) {
  const { fsM, db } = F();
  const have = new Set(Object.values(store.school.students).filter(s => s.classId === classId).map(s => clean(s.name)));
  let order = Math.max(0, ...Object.values(store.school.students).filter(s => s.classId === classId).map(s => s.order ?? 0)) + 1;
  const used = usedPins(); const ops = []; let added = 0, dup = 0;
  for (const s of list) {
    const name = clean(s.name); if (!name) continue;
    if (have.has(name)) { dup++; continue; } have.add(name);
    const sid = fsM.doc(fsM.collection(db, 'sstudents')).id;   // رقم عشوائي لا يمكن تخمينه
    const pin = newPin(used); const key = await keyOf(pin);
    const data = { name, classId, order: order++, birth: s.birth || '', phone: s.phone || '', info: s.info || '', created: Date.now() };
    ops.push(b => b.set(ref('sstudents', sid), data));
    ops.push(b => b.set(ref('pins', sid), { pin }));
    ops.push(b => b.set(ref('keys', key), { sid }));
    ops.push(b => b.set(ref('pub', sid), { name, cls: className(classId), photo: '' }));
    added++;
  }
  await commit(ops);
  return { added, dup };
}
export async function updateStudent(sid, data) {
  const cur = store.school.students[sid]; if (!cur) throw new Error('الطالب غير موجود');
  const upd = { name: clean(data.name ?? cur.name), birth: data.birth ?? cur.birth ?? '', phone: data.phone ?? cur.phone ?? '', info: data.info ?? cur.info ?? '' };
  const ops = [];
  if (data.classId && data.classId !== cur.classId) {
    upd.classId = data.classId;
    upd.order = Math.max(0, ...Object.values(store.school.students).filter(s => s.classId === data.classId).map(s => s.order ?? 0)) + 1;
    if (store.school.photos[sid]) ops.push(b => b.update(ref('photos', sid), { classId: data.classId }));
    // صفحات مواد الصف القديم تُحذف، وينشر معلمو الصف الجديد صفحاتهم
    const subs = await F().fsM.getDocs(F().fsM.collection(F().db, 'pub', sid, 'subj'));
    subs.docs.forEach(d => ops.push(b => b.delete(d.ref)));
  }
  ops.push(b => b.update(ref('sstudents', sid), upd));
  ops.push(b => b.set(ref('pub', sid), { name: upd.name, cls: className(upd.classId || cur.classId) }, { merge: true }));
  await commit(ops);
}
// أرقام أولياء الأمور دفعة واحدة: [{sid, phone}] — لا يمس أي بيان آخر للطالب
export async function updatePhones(list) {
  const ops = list.filter(x => x.phone && store.school.students[x.sid]).map(x => b => b.update(ref('sstudents', x.sid), { phone: x.phone }));
  await commit(ops);
  return ops.length;
}
export async function reorderStudents(classId, ids) {
  const ops = ids.map((sid, i) => store.school.students[sid]?.order === i ? null : (b => b.update(ref('sstudents', sid), { order: i }))).filter(Boolean);
  await commit(ops);
}
export async function deleteStudent(sid) {
  const { fsM, db } = F();
  const pin = store.school.pins[sid]?.pin;
  const ops = [b => b.delete(ref('sstudents', sid)), b => b.delete(ref('pins', sid)), b => b.delete(ref('photos', sid)), b => b.delete(ref('pub', sid))];
  if (pin) { const key = await keyOf(pin); ops.push(b => b.delete(ref('keys', key))); }
  const subs = await fsM.getDocs(fsM.collection(db, 'pub', sid, 'subj'));
  subs.docs.forEach(d => ops.push(b => b.delete(d.ref)));
  await commit(ops);
}
export async function setPhoto(sid, dataUrl) {
  const s = store.school.students[sid]; if (!s) return;
  await commit([
    b => dataUrl ? b.set(ref('photos', sid), { d: dataUrl, classId: s.classId }) : b.delete(ref('photos', sid)),
    b => b.set(ref('pub', sid), { photo: dataUrl || '' }, { merge: true })
  ]);
}
export async function regenPin(sid) {
  const old = store.school.pins[sid]?.pin; const used = usedPins();
  const pin = newPin(used); const key = await keyOf(pin);
  const ops = [b => b.set(ref('pins', sid), { pin }), b => b.set(ref('keys', key), { sid })];
  if (old) { const ok = await keyOf(old); ops.push(b => b.delete(ref('keys', ok))); }
  await commit(ops);
  return pin;
}
// يصلح الطلاب الذين ينقصهم رقم سري أو صفحة في البوابة (مثلاً بعد استيراد قديم)
export async function repairStudents() {
  const used = usedPins(); const ops = []; let n = 0;
  for (const [sid, s] of Object.entries(store.school.students)) {
    if (!store.school.pins[sid]) {
      const pin = newPin(used); const key = await keyOf(pin);
      ops.push(b => b.set(ref('pins', sid), { pin }), b => b.set(ref('keys', key), { sid })); n++;
    }
    ops.push(b => b.set(ref('pub', sid), { name: s.name, cls: className(s.classId), photo: store.school.photos[sid]?.d || '' }, { merge: true }));
  }
  await commit(ops);
  return n;
}

// ================= المعلمون =================
// إنشاء حساب دخول من جهاز مدير النظام دون الخروج من حسابه (نسخة ثانية من Firebase في الذاكرة)
async function createLogin(username, pass, startV = 0) {
  const { appM, authM } = await loadFirebase();
  const sec = appM.initializeApp(FIREBASE_CONFIG, 'acct-' + Date.now());
  try {
    const auth = authM.initializeAuth(sec, { persistence: authM.inMemoryPersistence });
    for (let v = startV; v < startV + 20; v++) {
      try {
        const cred = await authM.createUserWithEmailAndPassword(auth, emailOf(username, v), pass);
        const uid = cred.user.uid; await authM.signOut(auth);
        return { uid, v };
      } catch (e) {
        if (e.code === 'auth/email-already-in-use') continue;
        throw e;
      }
    }
    throw new Error('تعذّر إنشاء الحساب');
  } finally { appM.deleteApp(sec).catch(() => { }); }
}
export const validUsername = u => /^[a-z0-9_-]{3,30}$/.test(normUser(u));
// تاريخ (YYYY-MM-DD) ← نهاية ذلك اليوم
export const untilTs = ymd => {
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return F().fsM.Timestamp.fromDate(new Date(y, m - 1, d, 23, 59, 59));
};
export async function createStaff({ name, username, pass, role = 'teacher', until = '', pairs = [] }) {
  const u = normUser(username);
  if (!validUsername(u)) throw new Error('اسم المستخدم: 3 أحرف إنجليزية صغيرة أو أرقام على الأقل، بدون مسافات');
  if (Object.values(store.school.staff).some(s => s.username === u)) throw new Error('اسم المستخدم مستخدم من قبل');
  if (String(pass).length < 6) throw new Error('كلمة المرور 6 أحرف على الأقل');
  const start = store.school.logins[u]?.v != null ? store.school.logins[u].v + 1 : 0;
  const { uid, v } = await createLogin(u, pass, start);
  await commit([
    b => b.set(ref('staff', uid), { uid, username: u, name: clean(name), role, active: true, until: role === 'admin' ? null : untilTs(until), pairs, classes: classesOf(pairs), created: Date.now() }),
    b => b.set(ref('uidmap', uid), { staff: uid }),
    b => b.set(ref('logins', u), { v }),
    b => b.set(ref('users', uid, 'secret', 'cred'), { pass: String(pass), by: 'admin', at: Date.now() })
  ]);
  return uid;
}
export async function updateStaff(id, patch) {
  const p = { ...patch };
  if (p.name != null) p.name = clean(p.name);
  if (p.pairs) p.classes = classesOf(p.pairs);
  if ('until' in p) p.until = untilTs(p.until);
  await F().fsM.updateDoc(ref('staff', id), p);
}
export async function resetPassword(id, pass) {
  const st = store.school.staff[id]; if (!st) throw new Error('الحساب غير موجود');
  if (String(pass).length < 6) throw new Error('كلمة المرور 6 أحرف على الأقل');
  const v0 = (store.school.logins[st.username]?.v || 0) + 1;
  const { uid, v } = await createLogin(st.username, pass, v0);
  // الدخول القديم يتوقف تلقائياً لأن الحساب صار مربوطاً بالدخول الجديد
  await commit([
    b => b.set(ref('uidmap', uid), { staff: id }),
    b => b.set(ref('logins', st.username), { v }),
    b => b.update(ref('staff', id), { uid }),
    b => b.set(ref('users', id, 'secret', 'cred'), { pass: String(pass), by: 'admin', at: Date.now() })
  ]);
}
export async function deleteStaff(id) {
  const st = store.school.staff[id]; if (!st) return;
  if (id === store.uid) throw new Error('لا يمكن حذف حسابك أنت');
  await commit([b => b.delete(ref('staff', id))]);
}

// كلمة المرور الحالية المحفوظة لحساب (null إن لم تُحفظ)
export async function getCred(id) {
  const d = await F().fsM.getDoc(ref('users', id, 'secret', 'cred'));
  return d.exists() ? d.data() : null;
}

// ================= تنزيل نسخة من بيانات المدرسة =================
export function schoolDump() {
  const S = store.school;
  return { app: 'sijil-school', v: 1, exportedAt: new Date().toISOString(), setup: S.setup, students: S.students, pins: S.pins,
    staff: Object.fromEntries(Object.entries(S.staff).map(([k, v]) => [k, { ...v, until: v.until?.toDate ? v.until.toDate().toISOString() : v.until }])) };
}

// ================= النشر في البوابة (كل معلم ينشر مواده) =================
const PUB_SIG = 'pubsig';
export const publisher = {
  status: 'idle', error: '', last: 0, count: 0,
  _timer: 0, _running: false, _again: false,
  onChange: () => { },
  schedule(ms = 2500) { clearTimeout(this._timer); this._timer = setTimeout(() => this.run(), ms); },
  canRun() {
    if (!store.schoolMode() || store.lockReason() || !store.ready) return false;
    if (!store.fromServer('settings', 'activities', 'notes') || !store.school.setup) return false;
    const classes = store.school.me?.classes || [];
    const L = store.school.loaded;
    return store.isAdmin() ? L.has('students') : classes.every(c => L.has('st_' + c));
  },
  build() {
    const st = store.state; const term = store.term(); const me = store.school.me;
    // اسم معلم المادة في البوابة: عند نشر مدير النظام لصف أُسند لمعلم آخر يظهر اسم ذلك المعلم
    const teacherOf = pid => {
      if (store.isAdmin()) { const t = Object.values(store.school.staff).find(x => x.role !== 'admin' && x.active === true && (x.pairs || []).includes(pid)); if (t) return t.name; }
      return me.name || '';
    };
    const subs = Object.fromEntries((setup().subjects || []).map((x, i) => [x.id, { ...x, order: i }]));
    const out = [];
    for (const [pid, c] of Object.entries(st.classes)) {
      const sc = c.school; if (!sc) continue;
      const acts = Object.entries(st.activities).map(([id, a]) => ({ id, ...a })).filter(a => a.classId === pid)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || 0) - (b.created || 0));
      const ca = acts.filter(a => a.kind === 'ca'), ex = acts.filter(a => a.kind !== 'ca');
      const caMax = ca.reduce((n, a) => n + (Number(a.max) || 0), 0);
      const cell = (a, sid) => { const g = a.grades?.[sid]; return { v: g && !g.s && g.v != null ? Number(g.v) : null, s: g?.s || null }; };
      for (const s of c.students) {
        const caItems = ca.map(a => ({ n: a.name, max: Number(a.max) || 0, ...cell(a, s.id) }));
        const notes = Object.values(st.notes).filter(n => n.classId === pid && n.sid === s.id)
          .sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(n => ({ t: n.type, x: n.text, d: n.date }));
        out.push({
          sid: s.id, subId: sc.subjectId, key: `${s.id}~${sc.subjectId}`,
          data: {
            subject: sc.subjectName, order: subs[sc.subjectId]?.order ?? 0, teacher: teacherOf(pid), cls: sc.className, term: term.id,
            ca: caItems, caMax, caTotal: caItems.reduce((n, x) => n + (x.v || 0), 0), caGraded: caItems.some(x => x.v != null || x.s),
            ex: ex.map(a => ({ n: a.name, max: Number(a.max) || 0, date: a.date || '', ...cell(a, s.id) })),
            notes
          }
        });
      }
    }
    return out;
  },
  async run() {
    if (!this.canRun()) return;
    if (this._running) { this._again = true; return; }
    this._running = true;
    try {
      const sigs = store.raw.settings[PUB_SIG]?.m || {};
      const todo = [];
      for (const it of this.build()) {
        const sig = await sha(JSON.stringify(it.data));
        if (sigs[it.key] !== sig) todo.push({ ...it, sig });
      }
      if (todo.length) {
        this.status = 'syncing'; this.onChange();
        const { fsM } = F();
        // كل كتابة تتحقق من صف الطالب في قواعد الحماية، وحدّ القراءات في الدفعة الواحدة 20، فننشر 15 صفحة في كل دفعة
        for (let i = 0; i < todo.length; i += 15) {
          const part = todo.slice(i, i + 15);
          await commit(part.map(it => b => b.set(ref('pub', it.sid, 'subj', it.subId), { ...it.data, at: fsM.serverTimestamp() })));
          store.patch('settings', PUB_SIG, { m: Object.fromEntries(part.map(it => [it.key, it.sig])) });
        }
        this.count = todo.length;
      }
      this.status = 'ok'; this.error = ''; this.last = Date.now();
    } catch (e) {
      console.error('publish', e);
      this.status = 'error';
      this.error = e.code === 'permission-denied' ? 'لا توجد صلاحية للنشر (راجع مدير النظام)' : /unavailable|network/.test(e.code || '') ? 'تعذّر الاتصال' : (e.message || String(e));
    } finally {
      this._running = false; this.onChange();
      if (this._again) { this._again = false; this.schedule(800); }
    }
  }
};
export { pairId };
