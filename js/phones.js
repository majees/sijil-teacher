// تحديث أرقام أولياء الأمور دفعة واحدة: قراءة الأعمدة ومطابقة الأسماء (دوال بلا واجهة)
// القاعدة: لا يُربط رقم بطالب تلقائياً إلا إذا تطابق الاسم تماماً وكان وحيداً، حتى لا تصل رسالة لولي أمر آخر
import { normDigits } from './util.js';

const str = v => normDigits(v).replace(/[\u200e\u200f\u202a-\u202e\u00a0]/g, ' ').trim();

// توحيد كتابة الاسم: الهمزات والتشكيل والتاء المربوطة و«بن» و«عبد الله / عبدالله»
export function normName(s) {
  return str(s).replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/(^|\s)(بن|ابن)(?=\s)/g, ' ').replace(/(^|\s)عبد\s+(?=\S)/g, '$1عبد')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
const normClass = s => str(s).replace(/\s+/g, '').toLowerCase();

// أول رقم صالح في الخلية (قد تحوي رقمين)؛ أرقام عُمان تُحفظ من 8 خانات
export function parsePhone(v) {
  for (const part of str(v).split(/[\/،,;؛\n|]|\sأو\s/)) {
    let d = part.replace(/[\s\-().]/g, '');
    if (!/^\+?\d{8,15}$/.test(d)) continue;
    d = d.replace(/^\+/, '').replace(/^00/, '');
    if (/^968\d{8}$/.test(d)) d = d.slice(3);
    if (d.length >= 8) return d;
  }
  return '';
}
// أرقام الجوال في عُمان تبدأ بـ 7 أو 9
export const looksMobile = p => p.length !== 8 || /^[79]/.test(p);

const kindOf = v => {
  const s = str(v).replace(/[أإآ]/g, 'ا');
  if (!s || s.length > 40 || parsePhone(s)) return '';
  if (/هاتف|جوال|موبايل|واتس|نقال|phone|mobile|gsm/i.test(s)) return 'phone';
  if (/ولي|الاب$|الام$|guardian|parent/i.test(s)) return /رقم/.test(s) ? 'phone' : 'skip';
  if (/الصف|الشعبه|الشعبة|class|grade|section/i.test(s)) return 'cls';
  if (/اسم|الطالب|name|student/i.test(s)) return /رقم|id/i.test(s) ? 'skip' : 'name';
  return '';
};
// يبحث عن صف العناوين في أول 10 صفوف (قد يسبقه عنوان للورقة)
export function detectLayout(rows) {
  const n = Math.max(0, ...rows.map(r => r.length));
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const k = Array.from({ length: n }, (_, j) => kindOf(rows[i][j]));
    if (k.includes('name') && k.includes('phone')) return { start: i + 1, head: i, map: k.map(x => x || 'skip') };
  }
  const map = Array.from({ length: n }, (_, j) => {
    const vals = rows.map(r => r[j]).filter(v => str(v) !== '').slice(0, 40); if (!vals.length) return 'skip';
    const c = f => vals.filter(f).length >= vals.length * 0.6;
    if (c(v => parsePhone(v))) return 'phone';
    if (c(v => /^\d{1,2}\s*[\/\-]\s*\d{1,2}$/.test(str(v)))) return 'cls';
    return c(v => /^\p{L}+(\s+\p{L}+)+$/u.test(str(v))) ? 'name' : 'skip';
  });
  return { start: 0, head: -1, map };
}

// students: [{id, name, clsName, phone}] — scoped: النطاق صف واحد
export function matchPhones(rows, { start, map }, students, classNames) {
  const cols = k => map.map((m, j) => (m === k ? j : -1)).filter(j => j >= 0);
  const nameC = cols('name'), phoneC = cols('phone'), clsC = cols('cls');
  const known = new Set(classNames.map(normClass)), inScope = new Set(students.map(s => normClass(s.clsName)));
  const byName = new Map();
  for (const s of students) { const k = normName(s.name); byName.set(k, [...(byName.get(k) || []), s]); }
  const res = { hits: [], unmatched: [], badPhone: [], noPhone: 0, otherClass: 0 };
  const got = new Map(); // الطالب ← أرقامه في الملف
  for (const r of rows.slice(start)) {
    const name = nameC.map(j => str(r[j])).filter(Boolean).join(' ').replace(/\s+/g, ' '); if (!name) continue;
    const raw = phoneC.map(j => str(r[j])).filter(Boolean);
    const cls = clsC.length ? normClass(r[clsC[0]]) : ''; const hasCls = cls && known.has(cls);
    if (hasCls && !inScope.has(cls)) { res.otherClass++; continue; }
    if (!raw.length) { res.noPhone++; continue; }
    const phone = raw.map(parsePhone).find(Boolean);
    if (!phone) { res.badPhone.push({ name, raw: raw.join(' ') }); continue; }
    const all = byName.get(normName(name)) || []; const list = hasCls ? all.filter(s => normClass(s.clsName) === cls) : all;
    if (list.length === 1) { const id = list[0].id; if (!got.has(id)) got.set(id, { s: list[0], phones: new Set() }); got.get(id).phones.add(phone); continue; }
    // اقتراحات فقط: الاسم الأول نفسه مع كلمة أخرى مشتركة على الأقل
    const w = normName(name).split(' ');
    const cand = list.length ? list : all.length ? all : students.map(s => { const t = normName(s.name).split(' '); return { s, n: t[0] === w[0] ? t.slice(1).filter(x => w.slice(1).includes(x)).length : 0 }; })
      .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5).map(x => x.s);
    res.unmatched.push({ name, phone, cand, dupName: list.length > 1 });
  }
  for (const { s, phones } of got.values()) {
    if (phones.size > 1) { res.unmatched.push({ name: s.name, phone: [...phones][0], phones: [...phones], cand: [s], conflict: true }); continue; }
    const phone = [...phones][0]; const old = parsePhone(s.phone) || str(s.phone);
    res.hits.push({ s, phone, old, kind: !old ? 'new' : old === phone ? 'same' : 'change' });
  }
  return res;
}
