// رسومات التطبيق (أصلية): وجوه الطلاب، الوسام، النجوم، حلقة النسبة، وأيقونات الأنشطة الملونة
const hash = s => { let x = 7; for (const c of String(s)) x = (x * 33 + c.charCodeAt(0)) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0; };
const SKIN = [['#f7d2ae', '#eebb90'], ['#efc093', '#e0a877'], ['#dfa678', '#cb8f60'], ['#c98d60', '#b3774b'], ['#a56c45', '#8f5a36']];
const HAIR = ['#2d1f1a', '#3d271c', '#211b1c', '#4b3021'];
const ROBE = ['#ffffff', '#ffffff', '#ffffff', '#cfe6ff', '#d5f3e3', '#ffe7c4', '#e6dcff', '#ffd9df'];
const TRIM = ['#7c5cff', '#2f9e7a', '#e0567f', '#2f7fd6', '#e58a1f', '#12a0a8'];
export const CIRCLE = ['#dcc9f7', '#bfdcfb', '#ffc9cf', '#cdd3f6', '#bfeeda', '#ffe0ad', '#b9ebf0', '#fbc9e6'];
const O = '#4a2a1c'; // لون الحدود

const HAIRS = [
  c => `<path d="M24 47C20 25 34 14 52 14c19 0 28 13 24 33-2-6-4-10-7-13-9 4-25 4-35-1-5 4-8 8-10 14z" fill="${c}"/>`,
  c => `<path d="M24 47c-5-18 5-32 26-33 8-5 20 0 24 8 5 8 4 17 2 25-2-7-4-10-6-13-12 3-22-1-30-8-2 8-9 12-16 21z" fill="${c}"/>`,
  c => `<path d="M24 46c-6-4-6-12-1-15-2-7 4-13 10-12 3-7 12-8 17-4 6-4 14-2 17 4 7 0 11 6 9 12 5 4 5 11 0 15-2-6-4-9-8-11-10 3-26 3-36 0-4 2-6 5-8 11z" fill="${c}"/>`,
  c => `<path d="M24 46c-3-9-2-15 1-20l3 2c2-6 6-10 11-12l1 3c5-5 14-6 20-3l-1 3c7 1 13 5 15 11l-3 0c5 5 7 10 5 17-2-5-4-8-7-11-10 2-28 3-37-1-4 3-6 6-8 11z" fill="${c}"/>`
];
const KUMMA = [
  t => [32, 41, 50, 59, 68].map(x => `<path d="M${x} 23.5l3 3.6-3 3.6-3-3.6z" fill="${t}"/>`).join('') + `<path d="M33 16.5c10-3.500 24-3.500 34 0" stroke="${t}" stroke-width="2" stroke-dasharray="2.500 3" fill="none"/>`,
  t => `<path d="M29 29l4-6 4.500 6 4.500-6 4.500 6 4.500-6 4.500 6 4.500-6 4.500 6 4-6 3 6" stroke="${t}" stroke-width="2" fill="none" stroke-linejoin="round"/>` + [38, 50, 62].map(x => `<circle cx="${x}" cy="16.500" r="2" fill="${t}"/>`).join(''),
  t => [34, 42, 50, 58, 66].map(x => `<circle cx="${x}" cy="26.500" r="2.600" fill="none" stroke="${t}" stroke-width="1.800"/>`).join('') + [38, 46, 54, 62].map(x => `<circle cx="${x}" cy="18" r="1.600" fill="${t}"/>`).join('')
];

// وجه ثابت لكل طالب حسب اسمه؛ grad: قبعة التخرج لصاحب الدرجة الكاملة
export function kid(name, { grad = false } = {}) {
  const x = hash(name); const pick = (a, s) => a[(x >>> s) % a.length];
  const [sk, sd] = pick(SKIN, 2), hc = pick(HAIR, 5), robe = pick(ROBE, 8), trim = pick(TRIM, 11), bg = pick(CIRCLE, 14);
  const cap = !grad && (x >>> 17) % 5 < 3, glasses = (x >>> 20) % 5 === 0, open = (x >>> 23) % 2;
  const hair = cap || grad ? `<path d="M24 47c-2-8-1-13 3-17h46c4 4 5 9 3 17-1-5-3-8-5-10H29c-2 2-4 5-5 10z" fill="${hc}"/>` : pick(HAIRS, 26)(hc);
  return `<svg class="kid" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" style="fill:var(--kc,${bg})"/><g stroke="${O}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<path d="M12 104c1-17 14-24 38-25 24 1 37 8 38 25z" fill="${grad ? '#34508f' : robe}"/><path d="M41 66v12c0 5 4 9 9 9s9-4 9-9V66z" fill="${sd}"/>
${grad ? '<path d="M39 80l11 13 11-13" fill="none" stroke="#f3b532" stroke-width="4"/>' : `<path d="M40 80c2 6 6 9 10 9s8-3 10-9" fill="none"/><path d="M50 89v12" stroke="${trim}" stroke-width="3"/><circle cx="50" cy="90" r="2.600" fill="${trim}" stroke="none"/>`}
<circle cx="25" cy="50" r="6" fill="${sk}"/><circle cx="75" cy="50" r="6" fill="${sk}"/><path d="M26 44c0-16 10-24 24-24s24 8 24 24c0 17-10 29-24 29S26 61 26 44z" fill="${sk}"/>${hair}
${cap ? `<path d="M26 35c-1-10 1-19 5-22 11-6 27-6 38 0 4 3 6 12 5 22-14-5-34-5-48 0z" fill="#fffdf6"/>` : ''}${grad ? `<path d="M30 33v-9h40v9c-12-4-28-4-40 0z" fill="#2c4580"/><path d="M50 6L14 19l36 13 36-13z" fill="#3f60a8"/><path d="M50 19l27 5v12" fill="none" stroke="#f3b532" stroke-width="2.500"/><circle cx="77" cy="38" r="3" fill="#f3b532" stroke="none"/>` : ''}</g>
${cap ? `<g stroke-linecap="round">${pick(KUMMA, 24)(trim)}</g>` : ''}
<ellipse cx="34" cy="57" rx="4.500" ry="3" fill="#ff7d7d" opacity=".38"/><ellipse cx="66" cy="57" rx="4.500" ry="3" fill="#ff7d7d" opacity=".38"/>
<g stroke="${hc}" stroke-width="2.200" stroke-linecap="round" fill="none"><path d="M36 42.500c2-1.800 5-1.800 7-.4"/><path d="M57 42.100c2-1.400 5-1.400 7 .4"/></g>
<g fill="#2a1a14"><ellipse cx="40" cy="50" rx="2.700" ry="3.500"/><ellipse cx="60" cy="50" rx="2.700" ry="3.500"/></g><g fill="#fff"><circle cx="41" cy="48.800" r="1"/><circle cx="61" cy="48.800" r="1"/></g>
<path d="M49 54.500c.6 1.200 1.800 1.300 2.600.6" stroke="${O}" stroke-width="1.600" fill="none" stroke-linecap="round"/>
${open ? `<path d="M42.500 60.500c4 1.600 11 1.600 15 0-1 5-4 7-7.500 7s-6.500-2-7.500-7z" fill="#8c2f2f" stroke="${O}" stroke-width="1.600" stroke-linejoin="round"/><path d="M44.500 61.600c3.500 1 7.500 1 11 0l-.6 1.700c-3 .8-6.800.8-9.800 0z" fill="#fff"/>` : `<path d="M43 61c3.500 4.500 10.500 4.500 14 0" stroke="${O}" stroke-width="2.200" fill="none" stroke-linecap="round"/>`}
${glasses ? '<g fill="rgba(255,255,255,.28)" stroke="#33415c" stroke-width="2.200"><circle cx="40" cy="50" r="7.500"/><circle cx="60" cy="50" r="7.500"/><path d="M47.500 49.500c1.500-1 3.500-1 5 0" fill="none"/></g>' : ''}</svg>`;
}

const STAR = 'M12 1.800l3 6.400 6.900.9-5.100 4.800 1.300 6.900L12 17.400l-6.100 3.400 1.300-6.900L2.100 9.100 9 8.200z';
export const star = (w = 18, off = false) => `<svg class="star" viewBox="0 0 24 23" width="${w}" height="${w}" aria-hidden="true"><path d="${STAR}" fill="${off ? '#e6ebf2' : 'url(#g-gold)'}" stroke="${off ? '#c9d2de' : '#c07a12'}" stroke-width="1.500" stroke-linejoin="round"/></svg>`;
export const stars = (n, w = 18) => `<span class="stars">${[1, 2, 3].map(i => star(w, i > n)).join('')}</span>`;
export const medal = (w = 46) => `<svg class="medal" viewBox="0 0 48 60" width="${w}" height="${w * 1.25}" aria-hidden="true"><g stroke-linejoin="round" stroke-width="1.600"><path d="M12 32L6 55l7-3 5 6 6-19z" fill="#ff8a7a" stroke="#c5503f"/><path d="M36 32l6 23-7-3-5 6-6-19z" fill="#ff8a7a" stroke="#c5503f"/>
<path d="M24 1l4.200 3.200 5.200-1 2.200 4.800 5 1.800-.2 5.300 3.800 3.700-2.600 4.600 1.500 5.100-4.500 2.800-1.100 5.200-5.300.2L28.500 40 24 37.400 19.500 40l-3.700-3.300-5.300-.2-1.100-5.200-4.500-2.800 1.500-5.100-2.600-4.600 3.800-3.700-.2-5.300 5-1.800 2.200-4.800 5.200 1z" fill="url(#g-gold)" stroke="#c07a12"/><circle cx="24" cy="21" r="12" fill="#ffd75e" stroke="#d8931c"/><g transform="translate(14.500 11.500) scale(.79)"><path d="${STAR}" fill="#fff3c2" stroke="#d8931c" stroke-width="1.600"/></g></g></svg>`;

// حلقة ثلاثة أرباع دائرة: f من 0 إلى 1
export function ring(f, inner, g = 'g') {
  const L = 2 * Math.PI * 26 * 0.75;
  return `<span class="ring"><svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke-width="7" stroke-linecap="round" transform="rotate(135 32 32)"><circle cx="32" cy="32" r="26" stroke="#dfe5ee" stroke-dasharray="${L} 400"/>${f > 0 ? `<circle cx="32" cy="32" r="26" stroke="url(#g-${g})" stroke-dasharray="${Math.max(.5, L * Math.min(1, f)).toFixed(1)} 400"/>` : ''}</g></svg><b>${inner}</b></span>`;
}

// أيقونات ملونة للأنشطة حسب اسمها
const P = {
  all: '<g stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></g><g fill="currentColor"><circle cx="9" cy="7" r="2.600"/><circle cx="15" cy="12" r="2.600"/><circle cx="8" cy="17" r="2.600"/></g>',
  quiz: '<path d="M3.500 20.500l1.200-5L15.500 4.700a2 2 0 0 1 2.800 0l1 1a2 2 0 0 1 0 2.800L8.500 19.300z" fill="#ffb84d" stroke="#9a5a12"/><path d="M14 6.200l3.800 3.800 1.500-1.500a2 2 0 0 0 0-2.800l-1-1a2 2 0 0 0-2.800 0z" fill="#8f7bea" stroke="#54439e"/><path d="M3.500 20.500l1.200-5 3.800 3.800z" fill="#ffe7c0" stroke="#9a5a12"/>',
  project: '<rect x="3" y="7.500" width="18" height="12.500" rx="2.500" fill="#e9a45b" stroke="#8a5220"/><path d="M8.500 7.500V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.500" fill="none" stroke="#8a5220"/><path d="M3 12.500h18" stroke="#8a5220"/><rect x="10" y="11" width="4" height="3.600" rx="1" fill="#ffd75e" stroke="#8a5220"/>',
  oral: '<path d="M4 5.500h16a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-8L7 20.500v-4H4A1.500 1.500 0 0 1 2.500 15V7A1.500 1.500 0 0 1 4 5.500z" fill="#6fb9ff" stroke="#2360a3"/><g fill="#fff"><circle cx="8" cy="11" r="1.400"/><circle cx="12" cy="11" r="1.400"/><circle cx="16" cy="11" r="1.400"/></g>',
  hw: '<rect x="4.500" y="3" width="15" height="18" rx="2" fill="#63cf9f" stroke="#1f7a55"/><path d="M8 3v18" stroke="#1f7a55"/><path d="M11 8h5.500M11 11.500h5.500M11 15h3" stroke="#fff" stroke-linecap="round" stroke-width="1.800"/>',
  read: '<path d="M12 6.500C9.500 4.500 6 4.200 2.800 4.800v13c3.200-.6 6.700-.3 9.200 1.700 2.500-2 6-2.300 9.200-1.700v-13C18 4.200 14.500 4.500 12 6.500z" fill="#fff6dd" stroke="#b1473f"/><path d="M12 6.500v13M5.500 8.500c1.500-.1 2.800.1 4 .6M5.500 12c1.500-.1 2.800.1 4 .6M18.500 8.500c-1.500-.1-2.800.1-4 .6M18.500 12c-1.500-.1-2.800.1-4 .6" stroke="#e57369" stroke-linecap="round"/>',
  trophy: '<path d="M7 5H3.500c0 4 1.500 6 4.500 6.500M17 5h3.500c0 4-1.500 6-4.500 6.500" fill="none" stroke="#b8750f" stroke-width="1.800"/><path d="M7 3.500h10V9a5 5 0 0 1-10 0z" fill="#ffcf4a" stroke="#b8750f"/><path d="M10.500 13.500h3V17h-3z" fill="#f3b532" stroke="#b8750f"/><rect x="7.500" y="17" width="9" height="3.500" rx="1.200" fill="#8f7bea" stroke="#54439e"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3" fill="#fff" stroke="#3a63a8"/><path d="M3 10V8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2z" fill="#ff7f93" stroke="#b03a56"/><path d="M8 3v4M16 3v4" stroke="#3a63a8" stroke-linecap="round" stroke-width="2"/><path d="M8 15.500l2.800 2.600L16 13" fill="none" stroke="#25a06e" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
  kids: '<circle cx="16.500" cy="8.500" r="3.200" fill="#ffc49a" stroke="#8a4c22"/><path d="M11.500 20c0-4 2-6.500 5-6.500s5.500 2.500 5.500 6.500z" fill="#63cf9f" stroke="#1f7a55"/><circle cx="8.500" cy="8" r="3.700" fill="#f2b88a" stroke="#8a4c22"/><path d="M2 20.500c0-4.500 2.500-7.500 6.500-7.500s6.500 3 6.500 7.500z" fill="#6fa8ff" stroke="#2360a3"/>'
};
export const pic = (n, w = 22) => `<svg class="pic" viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke-width="1.500" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
export const picFor = name => /مشروع|project/i.test(name) ? 'project' : /شفو|محادث|تحدث|مشارك|oral|speak/i.test(name) ? 'oral' : /واجب|تمرين|homework/i.test(name) ? 'hw' : /قراء|كتاب|قصة|read/i.test(name) ? 'read' : /مسابق|تحد|لعب/i.test(name) ? 'trophy' : 'quiz';

// تدرجات مشتركة تُضاف للصفحة مرة واحدة
export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="g-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#f7a928"/></linearGradient>
<linearGradient id="g-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2fb08c"/><stop offset="1" stop-color="#37b3c9"/></linearGradient>
<linearGradient id="g-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b8df0"/><stop offset="1" stop-color="#8a7be8"/></linearGradient>
<linearGradient id="g-o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9f43"/><stop offset="1" stop-color="#ffc93c"/></linearGradient>
<linearGradient id="g-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4557a"/><stop offset="1" stop-color="#ff9466"/></linearGradient></defs></svg>`;
