// Sei palazzine di Pregassona in dettaglio. Forma, piani e balconi dal rilievo laser (swissSURFACE3D) e da swissBUILDINGS3D;
// infissi, tende e facciate non rilevate sono illustrativi.
// Coordinate locali in metri: u lungo l'asse a, v lungo b (a destra di a), y sopra la quota di base g.
import * as THREE from 'three';

export const SOSTITUITE = { '2718_1097': [503, 673, 630, 697, 280, 284] }; // pareti generiche da non costruire
let seme = 11; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const grana = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { const g = caso() < .5 ? 0 : 255, s = 1 + caso() * 2.5; x.fillStyle = `rgba(${g},${g},${g},${a * caso()})`; x.fillRect(caso() * w, caso() * h, s, s); } };
const COL = {}; const tinta = h => COL[h] ??= new THREE.Color(h).toArray();

export function creaPalazzine() {
  const M = {}, sec = n => M[n] ??= { p: [], n: [], t: [], c: [], b: [] }; let E = null; // E: edificio corrente
  const punto = ([u, y, v]) => [E.o[0] + E.a[0] * u + E.b[0] * v, E.g + y, -(E.o[1] + E.a[1] * u + E.b[1] * v)];
  // quadrilatero con verso corretto: la normale decide l'ordine dei vertici
  function quad(m, P, n, uv, col, om) { const Q = P.map(punto), N = [E.a[0] * n[0] + E.b[0] * n[2], n[1], -(E.a[1] * n[0] + E.b[1] * n[2])], [a, b, c] = Q, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const d = (x[1] * y[2] - x[2] * y[1]) * N[0] + (x[2] * y[0] - x[0] * y[2]) * N[1] + (x[0] * y[1] - x[1] * y[0]) * N[2], o = sec(m), k = tinta(col);
    for (const i of P.length === 3 ? (d < 0 ? [0, 2, 1] : [0, 1, 2]) : d < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { o.p.push(...Q[i]); o.n.push(...N); o.t.push(...uv[i]); const s = om ? om[i] : 1; o.c.push(k[0] * s, k[1] * s, k[2] * s); } for (let i = 0; i < P.length - 2; i++) o.b.push(E.i); }
  const dentro = (R, u, v) => { let d = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [a, b] = R[i], [c, e] = R[j]; if ((b > v) !== (e > v) && u < (c - a) * (v - b) / (e - b) + a) d = !d; } return d; };

  // telaio di una parete da P a Q: s lungo la parete, n verso l'esterno
  function telaio(P, Q, fuori) { const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), t = [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L], n = fuori; return { L, t, n, p: (s, y, d = 0) => [P[0] + t[0] * s + n[0] * d, y, P[1] + t[1] * s + n[1] * d], N: [n[0], 0, n[1]], T: [t[0], 0, t[1]] }; }
  const neg = a => a.map(x => -x), U = .5;
  function box(m, W, s0, s1, y0, y1, n0, n1, col, om = 1, retro = true) { const p = W.p, r = (a, b, c, d) => [[a * U, c * U], [b * U, c * U], [b * U, d * U], [a * U, d * U]], k = [om, om, om, om];
    quad(m, [p(s0, y0, n1), p(s1, y0, n1), p(s1, y1, n1), p(s0, y1, n1)], W.N, r(s0, s1, y0, y1), col, k); if (retro) quad(m, [p(s0, y0, n0), p(s1, y0, n0), p(s1, y1, n0), p(s0, y1, n0)], neg(W.N), r(s0, s1, y0, y1), col, k);
    quad(m, [p(s0, y0, n0), p(s0, y0, n1), p(s0, y1, n1), p(s0, y1, n0)], neg(W.T), r(n0, n1, y0, y1), col, k); quad(m, [p(s1, y0, n0), p(s1, y0, n1), p(s1, y1, n1), p(s1, y1, n0)], W.T, r(n0, n1, y0, y1), col, k);
    quad(m, [p(s0, y1, n0), p(s1, y1, n0), p(s1, y1, n1), p(s0, y1, n1)], [0, 1, 0], r(s0, s1, n0, n1), col, k); quad(m, [p(s0, y0, n0), p(s1, y0, n0), p(s1, y0, n1), p(s0, y0, n1)], [0, -1, 0], r(s0, s1, n0, n1), col, k.map(x => x * .9)); }
  const ASSE = telaio([0, 0], [1, 0], [0, 1]); // box in coordinate u,v
  const cubo = (m, u0, u1, y0, y1, v0, v1, col, om) => box(m, ASSE, u0, u1, y0, y1, v0, v1, col, om);

  // parete con aperture rettangolari; fasce = tratti di colore diverso; sotto = ombreggiata sotto una soletta
  function parete(W, y0, y1, ap, col, { fasce = [], sotto = false, mat = 'intonaco', H = y1 - y0 } = {}) { const S = [...new Set([0, W.L, ...ap.flatMap(o => [o.a, o.b]), ...fasce.flatMap(f => [f[0], f[1]])].map(x => Math.min(W.L, Math.max(0, x))))].sort((a, b) => a - b);
    const om = y => sotto ? 1 - .3 * Math.min(1, Math.max(0, (y - y0) / H)) ** 1.4 : 1;
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1], c = (a + b) / 2; if (b - a < .005) continue; let y = y0; const k = fasce.find(f => f[0] < c && f[1] > c)?.[2] ?? col;
      for (const o of [...ap.filter(o => o.a < c && o.b > c).sort((x, z) => x.y0 - z.y0), { y0: y1, y1 }]) { if (o.y0 > y + .005) quad(mat, [W.p(a, y), W.p(b, y), W.p(b, o.y0), W.p(a, o.y0)], W.N, [[a * U, y * U], [b * U, y * U], [b * U, o.y0 * U], [a * U, o.y0 * U]], k, [om(y), om(y), om(o.y0), om(o.y0)]); y = Math.max(y, o.y1); } }
    for (const o of ap) infisso(W, o, sotto ? .78 : 1, fasce.find(f => f[0] < (o.a + o.b) / 2 && f[1] > (o.a + o.b) / 2)?.[2] ?? col); }
  // apertura: spallette, telaio, ante, vetro e, secondo i casi, avvolgibile, persiane o parapetto
  function infisso(W, o, om, muro) { const { a, b, y0, y1 } = o, d = o.d ?? .2, f = .06, tel = o.tel ?? '#e9e6df', k = [om, om, om, om].map(x => x * .72), r = [[0, 0], [1, 0], [1, 1], [0, 1]];
    quad('intonaco', [W.p(a, y0), W.p(a, y0, -d), W.p(a, y1, -d), W.p(a, y1)], W.T, r, muro, k); quad('intonaco', [W.p(b, y0), W.p(b, y0, -d), W.p(b, y1, -d), W.p(b, y1)], neg(W.T), r, muro, k);
    quad('intonaco', [W.p(a, y1), W.p(b, y1), W.p(b, y1, -d), W.p(a, y1, -d)], [0, -1, 0], r, muro, k.map(x => x * .8)); quad('intonaco', [W.p(a, y0), W.p(b, y0), W.p(b, y0, -d), W.p(a, y0, -d)], [0, 1, 0], r, '#bdb8ae', [om, om, om, om]);
    if (o.tipo === 'cieca') return quad('liscio', [W.p(a, y0, -d), W.p(b, y0, -d), W.p(b, y1, -d), W.p(a, y1, -d)], W.N, r, o.col ?? '#5a4a3c', [om, om, om, om]);
    const ante = o.ante ?? Math.max(1, Math.round((b - a) / .95)), L = b - a, barra = (s0, s1, h0, h1) => box('liscio', W, s0, s1, h0, h1, -d, -d + .05, tel, om, false);
    barra(a, b, y0, y0 + f); barra(a, b, y1 - f, y1); for (let i = 0; i <= ante; i++) { const c = a + L * i / ante; barra(i ? c - f / (i === ante ? 1 : 1.6) : c, i === ante ? c : c + f / (i ? 1.6 : 1), y0 + f, y1 - f); }
    for (const t of o.trav ?? []) barra(a, b, y0 + (y1 - y0) * t - .025, y0 + (y1 - y0) * t + .025);
    for (let i = 0; i < ante; i++) { const c = a + L * i / ante, e = a + L * (i + 1) / ante, q = i % 2; quad('vetro', [W.p(c, y0, -d + .01), W.p(e, y0, -d + .01), W.p(e, y1, -d + .01), W.p(c, y1, -d + .01)], W.N, [[q, 0], [1 - q, 0], [1 - q, 1], [q, 1]], '#ffffff', [om, om, om, om]); }
    if (o.avv) { const giu = [0, 0, .16, .35, .6, 1][caso() * 6 | 0] * (y1 - y0); if (giu) quad('avvolgibile', [W.p(a, y1 - giu, -.09), W.p(b, y1 - giu, -.09), W.p(b, y1, -.09), W.p(a, y1, -.09)], W.N, [[0, 0], [1, 0], [1, giu / .5], [0, giu / .5]], o.avv, [om, om, om, om]); }
    if (o.pers) for (const [s0, s1] of [[a - L / 2 - .02, a - .02], [b + .02, b + L / 2 + .02]]) { box('liscio', W, s0, s1, y0, y1, .01, .05, o.pers, .8, false); quad('avvolgibile', [W.p(s0 + .06, y0 + .08, .055), W.p(s1 - .06, y0 + .08, .055), W.p(s1 - .06, y1 - .08, .055), W.p(s0 + .06, y1 - .08, .055)], W.N, [[0, 0], [1, 0], [1, 3], [0, 3]], o.pers); }
    if (o.dav !== false) box('cemento', W, a - .05, b + .05, y0 - .05, y0 + .01, -.08, .07, o.dav ?? '#b9b4a9', om, false);
    if (o.rin) parapetto(W, a - .06, b + .06, .05, y0 + .02, 'sbarre', o.rin, 1); }

  // parapetti lungo un tratto di parete, alla distanza n; y = pavimento
  function parapetto(W, s0, s1, n, y, tipo, col, alt = 1.02) {
    if (tipo === 'pieno') return box('cemento', W, s0, s1, y - .22, y + alt, n - .1, n, col);
    if (tipo === 'assi') { box('cemento', W, s0, s1, y - .24, y + .22, n - .1, n, '#b4b0a6'); for (let h = .32; h < alt; h += .24) box('liscio', W, s0, s1, y + h, y + h + .16, n - .07, n - .03, col); for (let s = s0 + .05; s < s1; s += Math.max(.6, (s1 - s0 - .1) / Math.max(1, Math.round((s1 - s0) / 1.4)) - 1e-4)) box('liscio', W, s, s + .05, y, y + alt, n - .1, n - .06, '#4b4039'); return; }
    const z = n - .05; if (tipo === 'misto') { box('cemento', W, s0, s1, y - .2, y + .42, n - .12, n, '#ebdfc0'); y += .4; alt -= .4; }
    quad('sbarre', [W.p(s0, y, z), W.p(s1, y, z), W.p(s1, y + alt, z), W.p(s0, y + alt, z)], W.N, [[s0 / .11, 0], [s1 / .11, 0], [s1 / .11, 1], [s0 / .11, 1]], col);
    box('liscio', W, s0, s1, y + alt - .05, y + alt, z - .025, z + .025, col); box('liscio', W, s0, s1, y + .06, y + .09, z - .012, z + .012, col); }
  // balcone sporgente
  function balcone(W, a, b, d, y, tipo, col, { cem = '#b4b0a6', tenda } = {}) { box('cemento', W, a, b, y - .2, y, 0, d, cem); parapetto(W, a, b, d, y, tipo, col);
    for (const [s, f] of [[a, -1], [b, 1]]) { const P = W.p(s, 0, 0), Q = W.p(s, 0, d); parapetto(telaio([P[0], P[2]], [Q[0], Q[2]], [W.t[0] * f, W.t[1] * f]), 0, d - .1, 0, y, tipo, col); }
    if (tenda) tendone(W, a + .1, b - .1, y + 2.55, d, ...tenda); }
  function tendone(W, a, b, y, d, col, righe) { const n = d + .25, g = .75, uv = [[a / .5, 0], [b / .5, 0], [b / .5, 1], [a / .5, 1]], P = [W.p(a, y, .05), W.p(b, y, .05), W.p(b, y - g, n), W.p(a, y - g, n)], m = righe ? 'tessuto' : 'liscio', l = Math.hypot(g, n); quad(m, P, [W.n[0] * g / l, n / l, W.n[1] * g / l], uv, col); quad(m, P, [-W.n[0] * g / l, -n / l, -W.n[1] * g / l], uv, col, [.7, .7, .7, .7]); for (const f of [1, -1]) quad(m, [W.p(a, y - g, n), W.p(b, y - g, n), W.p(b, y - g - .2, n), W.p(a, y - g - .2, n)], W.N.map(x => x * f), uv, col, f < 0 ? [.7, .7, .7, .7] : null); }
  // soletta a contorno libero
  function soletta(R, y0, y1, col, m = 'cemento') { const V = R.map(p => new THREE.Vector2(...p)); for (const t of THREE.ShapeUtils.triangulateShape(V, [])) for (const [y, n] of [[y1, 1], [y0, -1]]) quad(m, t.map(i => [R[i][0], y, R[i][1]]), [0, n, 0], t.map(i => [R[i][0] * U, R[i][1] * U]), col, n < 0 ? [.8, .8, .8] : null);
    lati(R, (W) => parete(W, y0, y1, [], col, { mat: m })); }
  function lati(R, f) { R.forEach((P, i) => { const Q = R[(i + 1) % R.length], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]); if (L < .02) return; let n = [(Q[1] - P[1]) / L, (P[0] - Q[0]) / L]; if (dentro(R, (P[0] + Q[0]) / 2 + n[0] * .02, (P[1] + Q[1]) / 2 + n[1] * .02)) n = n.map(x => -x); f(telaio(P, Q, n), i); }); }
  const volume = (R, y0, y1, col, o = {}) => lati(R, (W, i) => parete(W, y0, y1, o.ap?.(W, i) ?? [], col, { mat: o.mat }));
  const cordolo = (R, y0, y1, sp, col, sb = 0) => lati(R, W => box('cemento', W, -sb, W.L + sb, y0, y1, -sp, sb, col));
  const tubo = (u, v, y0, y1, col = '#8d8f90') => cubo('liscio', u - .05, u + .05, y0, y1, v - .05, v + .05, col);
  function comignolo(u, v, y, h, l = .5, col = '#b9b6af') { cubo('cemento', u - l / 2, u + l / 2, y, y + h, v - l / 2, v + l / 2, col); cubo('liscio', u - l / 2 - .06, u + l / 2 + .06, y + h, y + h + .06, v - l / 2 - .06, v + l / 2 + .06, '#77797a'); }
  function edificio(i, o, a, g, f) { E = { i, o, a, b: [a[1], -a[0]], g }; f(); }
  const ap = (a, l, y, h, o = {}) => ({ a, b: a + l, y0: y, y1: y + h, ...o });

  // ================= 1139 e 1141, Via Ceresio 3d e 5b (1974): calcestruzzo, fasce arancio, balconi sporgenti
  const CLS = '#aeaca3', ARA = '#d8a07c', ASSI = '#8a5138', serr = { tel: '#6a5140', avv: '#cfc9ba' };
  function torre({ lu, lv, h, piani, F, vano, tubi }) { const R = [[0, 0], [lu, 0], [lu, lv], [0, lv]], lato = { N: [[0, 0], [lu, 0], [0, -1]], S: [[0, lv], [lu, lv], [0, 1]], O: [[0, 0], [0, lv], [-1, 0]], E: [[lu, 0], [lu, lv], [1, 0]] };
    for (const q in lato) { const W = telaio(...lato[q]), f = F[q], fasce = f.balc.map(([a, b, , l = .7]) => [a - .12, b + l, ARA]);
      parete(W, -2, piani[0], [], '#8f8d86', { mat: 'cemento' });
      for (let k = 0; k < piani.length - 1; k++) { const y = piani[k], y1 = piani[k + 1], A = [];
        for (const [a, b, d, , k0 = 1] of f.balc) if (k >= k0) { const L = b - a, p = L > 3 ? 1.9 : 1; A.push(ap(a + .35, p, y + .04, 2.2, { ...serr, dav: false })); if (L > 3.2) A.push(ap(b - .35 - Math.min(1, L - p - 1), Math.min(1, L - p - 1), y + .95, 1.29, serr)); } else if (k) A.push(ap((a + b) / 2 - .6, 1.2, y + .95, 1.3, serr));
        for (const [a, l, hh = 1.3] of f.fin) A.push(k ? ap(a, l, y + 2.24 - hh, hh, serr) : ap(a, l, y + 1.5, .65, { tel: '#4d4d4d' }));
        if (!k) for (const [a, l, t] of f.pt ?? []) A.push(ap(a, l, y + .02, 2.25, t === 'porta' ? { tel: '#4b3a2e', ante: 2, d: .5, dav: false } : { tipo: 'cieca', col: '#8f8b80', dav: false }));
        parete(W, y, y1, A.filter((o, i) => !A.some((q, j) => j < i && q.a < o.b + .05 && q.b > o.a - .05)), CLS, { fasce: k ? fasce : [], mat: 'cemento' });
        box('cemento', W, 0, W.L, y1 - .03, y1 + .0, 0, .015, '#7d7b74', 1, false);
        for (const [a, b, d, , k0 = 1] of f.balc) if (k >= k0) { const c = caso(); balcone(W, a, b, d, y, 'assi', ASSI, { tenda: f.tende && c < .34 ? [c < .14 ? '#2c6b52' : c < .24 ? '#2f5f9a' : '#b9553f', false] : null }); } }
      for (const [a, b, d] of f.balc) box('cemento', W, a - .05, b + .05, h - .22, h - .02, 0, d + .05, '#c1bdb2'); }
    cordolo(R, h - .3, h + .12, .25, '#9c9a93', .04); const [a, b, c, d, t] = vano; volume([[a, c], [b, c], [b, d], [a, d]], h, t, '#a5a39b', { mat: 'cemento', ap: (W, i) => i === 1 ? [ap(.6, .9, h + .05, 1.9, { tipo: 'cieca', col: '#6f7274', dav: false })] : [] }); soletta([[a - .15, c - .15], [b + .15, c - .15], [b + .15, d + .15], [a - .15, d + .15]], t - .02, t + .14, '#b4b1a8');
    for (const [a, b, c, d] of tubi) cubo('liscio', a, b, h + .15, h + .5, c, d, '#b9bbbb'); }
  edificio(503, [-1147.21, -737.67], [.99493, .10061], 288.1, () => { torre({ lu: 23.85, lv: 14.36, h: 20.39, piani: [.4, 3.25, 6.1, 8.97, 11.84, 14.7, 17.57, 20.39], vano: [11.2, 14.2, 4, 9.4, 23.3], tubi: [[6.2, 16.2, 9.6, 9.95], [6.2, 6.55, 6.8, 9.6], [15.85, 16.2, 5.3, 9.6]], F: {
    S: { balc: [[1.05, 5.15, 1.95], [9.85, 13.85, 1.95], [18.55, 23.1, 1.95, .5]], fin: [[6.9, 1.4], [15.6, 1.4]], pt: [[10.4, 2.2, 'porta']], tende: 1 }, O: { balc: [[6.2, 10.2, 1.1]], fin: [], tende: 1 }, N: { balc: [[11.3, 14.7, 1]], fin: [[1.8, 1.2], [4.6, 1.2], [8, .8, .9], [17.2, .8, .9], [20.4, 1.2]], pt: [[12, 1.9, 'porta']] }, E: { balc: [[5.8, 8, 1.15]], fin: [[10.4, 1.2]] } } });
    for (const [u, v] of [[6.4, 9.8], [11, 10.1], [16, 5.2]]) comignolo(u, v, 20.4, .7, .6); });
  edificio(673, [-1183.3, -743.73], [.99497, .10016], 288.4, () => { torre({ lu: 20.27, lv: 15.67, h: 20.21, piani: [.25, 2.95, 5.83, 8.7, 11.57, 14.44, 17.32, 20.21], vano: [5.1, 8.5, 5.4, 9.7, 22.4], tubi: [[10, 14.5, 8.9, 9.2], [10, 10.3, 4.4, 8.9], [14.2, 14.5, 9.2, 11.4]], F: {
    S: { balc: [[.6, 5.2, 1.85], [10.3, 13.8, 1.85], [15.3, 19.95, 1.85, .3]], fin: [[7.1, 1.4]], pt: [[11, 2.1, 'porta']], tende: 1 }, O: { balc: [[5.9, 10, 1.1]], fin: [], tende: 1 }, N: { balc: [[9.7, 11.5, 1]], fin: [[2, 1.2], [5.2, 1.2], [7.7, .8, .9], [13.4, .8, .9], [16.6, 1.2]] }, E: { balc: [], fin: [[5.6, 1.1], [9.4, 1.1]] } } });
    for (const [u, v] of [[9.8, 3.9], [14.3, 11.5]]) comignolo(u, v, 20.2, 1.1, .7); });

  // ================= 483, Via Ceresio 9 (2003): intonaco ocra, finestre alte, vano scala vetrato, logge curve a ovest
  edificio(630, [-1104.36, -753.41], [-.18245, .98321], 291.6, () => { const OCRA = '#ead9ae', P = [1.6, 4.9, 7.87, 10.84, 13.81, 16.78, 19.75, 22.6], GR = '#5c5f61', inf = { tel: '#6d6f70', avv: '#b9b7b0' };
    const arco = (u0, u1, v, f, n) => Array.from({ length: n }, (_, i) => { const t = i / n; return [u0 + (u1 - u0) * t, v - f * Math.sin(Math.PI * t)]; });
    const VO = [...arco(0, 6, 13.4, .42, 7), ...arco(6, 12.15, 13.4, .42, 7), ...arco(12.15, 17.2, 13.2, 1.65, 12), ...arco(17.2, 23.3, 13.4, .42, 7), ...arco(23.3, 29.5, 13.4, .42, 7), [29.5, 13.4]], ANELLO = [...VO, [29.5, 19.05], [29, 19.05], [29, 23.03], [27.7, 23.03], [27.7, 26.5], [16.4, 26.5], [16.4, 24.9], [13.3, 24.9], [13.3, 26.5], [2, 26.5], [1.8, 22.7], [.58, 22.65], [.58, 18.7], [0, 18.7]];
    const alto = (a, y, r) => ap(a, 1.05, y + .05, 2.3, { ...inf, ante: 1, dav: false, ...(r ? { rin: GR } : {}) });
    const pezzi = [ // pareti di un piano: [da, a, verso, aperture(y)]
      [[2, 26.5], [13.3, 26.5], [0, 1], y => [alto(1.3, y), alto(3.4, y), alto(5.5, y, 1), alto(7.5, y, 1), ap(9.7, .85, y + 1, .85, inf)]], [[16.4, 26.5], [27.7, 26.5], [0, 1], y => [alto(.8, y, 1), alto(2.9, y), alto(5, y, 1), alto(7.1, y), alto(9.2, y)]],
      [[13.3, 24.9], [16.4, 24.9], [0, 1], y => [ap(.35, 2.4, y + .35, 2.4, { tel: GR, ante: 3, dav: false, d: .08 })]], [[13.3, 24.9], [13.3, 26.5], [1, 0], () => []], [[16.4, 24.9], [16.4, 26.5], [-1, 0], () => []],
      [[27.7, 23.03], [27.7, 26.5], [1, 0], y => [alto(1.5, y)]], [[29, 23.03], [27.7, 23.03], [0, 1], () => []], [[29, 19.05], [29, 23.03], [1, 0], y => [alto(1.5, y)]], [[29.5, 15], [29.5, 19.05], [1, 0], y => [ap(1.4, 1.05, y + 1, 1.35, inf)]], [[29.5, 19.05], [29, 19.05], [0, 1], () => []],
      [[1.9, 22.7], [1.9, 26.5], [-1, 0], y => [alto(1.4, y)]], [[.58, 22.65], [1.9, 22.65], [0, 1], () => []], [[.58, 18.7], [.58, 22.65], [-1, 0], y => [alto(1.5, y)]], [[0, 15], [0, 18.7], [-1, 0], y => [ap(1.2, 1.05, y + 1, 1.35, inf)]], [[0, 18.7], [.58, 18.7], [0, 1], () => []]];
    const porte = [[1.2, 1.8], [4.1, 1], [7, 1.8], [10, 1], [13.1, 3.1], [18.3, 1], [20.5, 1.8], [24.2, 1.8], [27.2, 1]];
    for (let k = 0; k < 7; k++) { const y = P[k], y1 = P[k + 1];
      for (const [p, q, n, f] of pezzi) { const W = telaio(p, q, n); let A = f(y); if (!k && n[1] === 1 && W.L > 8) A = [0, 1, 2].map(i => ap(.6 + i * 3.55, 3, y + .5, 2.3, { tel: '#c9ccce', ante: 3, dav: false })); if (!k && p[0] === 13.3 && q[0] === 16.4) A = [ap(.5, 2.1, y + .1, 2.4, { tel: '#7a4328', ante: 2, dav: false })];
        parete(W, y, y1, A, k ? OCRA : '#d3cdbd'); parete(W, -2, P[0], [], '#b9b5aa', { mat: 'cemento' }); }
      parete(telaio([0, 15], [29.5, 15], [0, -1]), y, y1, porte.map(([a, l]) => ap(a, l, y + .04, 2.35, { ...inf, dav: false })), OCRA, { sotto: true });
      for (const u of [0, 29.3]) cubo('intonaco', u, u + .2, y, y1 - .2, 13.5, 15, OCRA, .95); for (const u of [6, 12.05, 17.1, 23.3]) cubo('intonaco', u, u + .16, y, y1 - .2, 13.5, 15, OCRA, .88);
      soletta([...VO, [29.5, 15], [0, 15]], y1 - .2, y1, '#e6dabb', 'intonaco'); if (k) VO.slice(0, -1).forEach((p, i) => { const q = VO[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), W = telaio(p, q, [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]); parapetto(W, 0, W.L, 0, y, 'misto', GR); }); }
    // gronda scura a est e alle testate, parapetto dell'attico
    for (const [p, q, n] of [[[2, 26.5], [13.3, 26.5], [0, 1]], [[16.4, 26.5], [27.7, 26.5], [0, 1]], [[27.7, 23.03], [27.7, 26.5], [1, 0]], [[1.9, 22.7], [1.9, 26.5], [-1, 0]]]) { const W = telaio(p, q, n); box('liscio', W, -.4, W.L + .4, 20.62, 20.82, -.05, .55, '#57524c'); }
    cordolo(ANELLO, 22.45, 22.85, .25, '#d8d4c8'); lati(ANELLO, W => W.L > .3 && parapetto(W, 0, W.L, -.08, 22.8, 'sbarre', GR, .7));
    const att = [[2.9, 17.2], [12, 17.2], [12, 20], [17, 20], [17, 17.2], [24.2, 17.2], [24.2, 23], [21.8, 23], [21.8, 23.5], [8.8, 23.5], [8.8, 23], [2.9, 23]]; // attico arretrato
    volume(att, 22.6, 25.5, '#e3d0a2', { ap: W => W.L > 2.6 ? Array.from({ length: Math.floor(W.L / 2.6) }, (_, i, n = Math.floor(W.L / 2.6)) => ap(W.L / n * (i + .5) - .8, 1.6, 22.7, 2.2, { ...inf, dav: false })) : [] }); cordolo(att, 25.35, 25.58, .3, '#6b665f', .25);
    comignolo(9.9, 19.9, 25.5, 1, 1, '#8e8f8d'); comignolo(5, 20.6, 25.5, .9, .6, '#8e8f8d');
    cubo('liscio', 13.1, 16.6, 4.35, 4.5, 24.9, 27.4, '#e8e6e0'); for (let i = 0; i < 4; i++) cubo('cemento', 13.6, 16.1, -.5, 1.45 - i * .3, 26.6 + i * .35, 26.95 + i * .35, '#bcb9b1'); cubo('cemento', 13.3, 16.4, -.5, 1.6, 24.9, 26.6, '#bcb9b1');
    // autorimessa verso ovest con giardini pensili
    const GA = [[.58, 0], [17.97, 0], [17.97, 1.88], [29, 1.88], [29, 14], [.58, 14]]; volume(GA, -3, 1.36, '#a9a79f', { mat: 'cemento' }); cordolo(GA, 1.3, 1.55, .2, '#b7b4ab');
    lati(GA, (W, i) => i !== 4 && parapetto(W, 0, W.L, -.1, 1.5, 'sbarre', GR, .95)); for (const [u, v] of [[6.4, 0], [12.4, 0], [17.97, 1.9], [23.4, 1.9]]) parapetto(telaio([u, v + .1], [u, 13.2], [1, 0]), 0, 13.1 - v, 0, 1.4, 'sbarre', GR, 1); });

  // ================= 969, Via Ceresio 11 (1965): intonaco arancio, logge a tutta larghezza con angoli smussati
  edificio(697, [-1098.53, -709.48], [-.16271, .98667], 292.2, () => { const AR = '#e7aa80', S = '#e2cfae', F = '#4a3832', P = Array.from({ length: 8 }, (_, k) => k < 7 ? 1.4 + 2.84 * k : 21.28), o = { tel: '#5b4436', avv: '#8b6f58' };
    const R = [[1.85, 0], [8.42, 0], [9.23, .93], [14.2, .93], [15.33, 0], [21.99, 0], [22.87, .8], [23.98, .8], [23.98, 4.93], [25.94, 4.94], [25.94, 13.01], [24.6, 13.01], [23.52, 14.28], [21.78, 12.95], [20.98, 12.95], [20.07, 14.01], [13.26, 14.01], [12.36, 13.19], [11.29, 13.2], [10.46, 14], [3.8, 14.01], [3.4, 13.3], [1.75, 13.3], [1.75, 9.17], [0, 9.17], [0, 1.01], [1.26, 1]];
    const porta = (a, l, y) => ap(a, l, y + .04, 2.15, { ...o, dav: false }), fin = (a, l, y) => ap(a, l, y + .9, 1.29, o);
    const muri = [[[-.02, 1.01], [-.02, 9.19], [-1, 0]], [[0, 9.19], [1.75, 9.19], [0, 1]], [[1.73, 9.19], [1.73, 13.3], [-1, 0]], [[25.96, 4.92], [25.96, 13.01], [1, 0]], [[23.98, 4.92], [25.94, 4.92], [0, -1]], [[24, .8], [24, 4.93], [1, 0]], [[9.23, .92], [14.2, .92], [0, -1]], [[9.23, .92], [9.23, 1.35], [-1, 0]], [[14.2, .92], [14.2, 1.35], [1, 0]]];
    for (const [a, b, n] of muri) { const W = telaio(a, b, n), scala = W.L > 4.9 && W.L < 5 && n[1] === -1; parete(W, -2.5, 1.4, scala ? [ap(1.8, 1.4, -.6, 1.9, { tel: F, ante: 2, dav: false })] : [], '#b9aa97', { mat: 'cemento' }); parete(W, 1.4, 21.28, scala ? P.slice(0, 6).map(y => ap(1.4, 2.2, y + 1.9, .95, { tel: F, ante: 2 })) : [], AR); }
    const E0 = telaio([1.75, 12.65], [25.94, 12.65], [0, 1]), O0 = telaio([0, 1.35], [9.23, 1.35], [0, -1]), O1 = telaio([14.2, 1.35], [23.98, 1.35], [0, -1]);
    for (const W of [E0, O0, O1]) parete(W, -2.5, 1.4, [], '#b9aa97', { mat: 'cemento' });
    for (let k = 0; k < 7; k++) { const y = P[k], y1 = P[k + 1];
      parete(E0, y, y1, k ? [porta(.9, 1.5, y), porta(3.7, 1.9, y), fin(7.2, .9, y), fin(11.5, .9, y), porta(13.4, 1.9, y), porta(16.7, 1.6, y), porta(20.6, 1.5, y)] : [fin(.9, 1.5, y), fin(3.7, 1.9, y), fin(7.2, .9, y), ap(11.4, 3.8, y - .05, 2.5, { tel: '#cfcac0', ante: 4, trav: [.35], dav: false }), fin(16.7, 1.6, y), fin(20.6, 1.5, y)], AR, { sotto: true });
      parete(O0, y, y1, [porta(2.4, 1.7, y), porta(5.6, 1.7, y)], AR, { sotto: true }); parete(O1, y, y1, [porta(1.9, 1.7, y), porta(5.4, 1.7, y), fin(8.2, .9, y)], AR, { sotto: true });
      soletta(R, y - .17, y, S); const giro = L => { for (let i = 0; i < L.length - 1; i++) { const p = L[i], q = L[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; if (dentro(R, (p[0] + q[0]) / 2 + n[0] * .03, (p[1] + q[1]) / 2 + n[1] * .03)) n = n.map(x => -x); const W = telaio(p, q, n); parapetto(W, 0, l, -.04, y, 'sbarre', F, 1); if (l > 5 && k < 7) { const c = caso(); if (c < .5) { const a = c < .2 ? .2 : l * .45, T = telaio(W.p(0, 0, -1.3).filter((_, i) => i !== 1), W.p(l, 0, -1.3).filter((_, i) => i !== 1), n); tendone(T, a, c < .2 ? l * .6 : l - .2, y + 2.55, 1.25, '#e9dcbd', true); } } } };
      if (k) { giro([[1.75, 13.3], [3.4, 13.3], [3.8, 14.01], [10.46, 14], [11.29, 13.2]]); giro([[12.36, 13.19], [13.26, 14.01], [20.07, 14.01], [20.98, 12.95]]); giro([[21.78, 12.95], [23.52, 14.28], [24.6, 13.01], [25.9, 13.01]]); } giro([[0, 1.01], [1.26, 1], [1.85, 0], [8.42, 0], [9.23, .93]]); giro([[14.2, .93], [15.33, 0], [21.99, 0], [22.87, .8], [23.98, .8]]); }
    for (const [a, b, v0, v1] of [[11.2, 12.45, 12.6, 13.24], [20.95, 21.8, 12.6, 13]]) cubo('intonaco', a, b, -1, 21.1, v0, v1, AR, .97); tubo(11.82, 13.3, .5, 21, '#c9b08d');
    soletta(R, 21.04, 21.29, S); cordolo(R, 21.2, 21.42, .18, '#b9b5ab', .06); const V = [[10.7, 2.9], [14.2, 2.9], [14.2, 7.35], [10.7, 7.35]]; volume(V, 21.2, 23.2, '#dca27a'); cordolo(V, 23.1, 23.36, .2, '#b9b5ab', .08); comignolo(19.8, 7.6, 21.3, .8, .9); comignolo(2.6, 11.4, 21.3, .7, .6);
    cubo('liscio', 12.6, 17, 4, 4.1, 14, 15.6, '#7d8c92'); });

  // ================= 968, Via Ceresio 13 (1966): intonaco grigio chiaro, parapetti pieni in calcestruzzo
  edificio(280, [-1100.52, -668.68], [-.16232, .98674], 292.8, () => { const GC = '#d2d3d0', LA = '#b1aea5', PA = '#8b8d8c', PT = '#63666a', P = [1, 3.85, 6.7, 9.55, 12.4, 15.25, 18.1, 21.4], o = { tel: '#e6e6e2', avv: '#dcdcd6' };
    const R = [[0, 0], [5.56, 0], [5.56, 1], [7.46, 1], [7.46, 0], [9.52, 0], [9.52, 1.02], [13.38, 1.02], [13.38, 0], [15.35, 0], [15.35, 1.1], [17.15, 1.1], [17.15, 0], [22.98, 0], [22.98, 5.37], [25, 5.37], [25, 13.26], [18.86, 13.26], [18.86, 12.2], [17.16, 12.2], [17.16, 13.26], [14.96, 13.26], [14.96, 12.15], [11.08, 12.15], [11.08, 13.26], [8.92, 13.26], [8.92, 12.2], [7.45, 12.2], [7.45, 13.26], [1.65, 13.26], [1.65, 7.91], [0, 7.91]];
    for (const [a, b, n] of [[[-.02, 0], [-.02, 7.93], [-1, 0]], [[0, 7.93], [1.65, 7.93], [0, 1]], [[1.63, 7.93], [1.63, 13.26], [-1, 0]], [[25.02, 5.35], [25.02, 13.26], [1, 0]], [[22.98, 5.35], [25, 5.35], [0, -1]], [[23, 0], [23, 5.37], [1, 0]]]) { const W = telaio(a, b, n); parete(W, -2.5, 1, [], '#a3a198', { mat: 'cemento' }); parete(W, 1, 21.4, [], LA); for (const y of P.slice(1, 7)) box('intonaco', W, 0, W.L, y - .02, y, 0, .008, '#96938a', 1, false); }
    const EE = telaio([1.65, 12.15], [25, 12.15], [0, 1]), OO = telaio([0, 1.05], [22.98, 1.05], [0, -1]), u = x => x - 1.65, EB = [[1.65, 7.45], [8.92, 11.08], [14.96, 17.16], [18.86, 25]], OB = [[0, 5.56], [7.46, 9.52], [13.38, 15.35], [17.15, 22.98]];
    parete(EE, -2.5, 1, [], '#dedcd6', { mat: 'cemento' }); parete(OO, -2.5, 1, [], '#a3a198', { mat: 'cemento' });
    const porta = (a, l, y) => ap(a, l, y + .04, 2.2, { ...o, dav: false });
    for (let k = 0; k < 7; k++) { const y = P[k], y1 = P[k + 1], fe = (a, l) => ap(a, l, y + .75, 1.45, o);
      parete(EE, y, y1, k ? [porta(u(2.3), 1.7, y), porta(u(5), 1.8, y), porta(u(9.3), 1.35, y), ap(u(11.5), 3.1, y + 1.35, .62, { tel: '#3b3f42', ante: 4, dav: false }), porta(u(15.35), 1.35, y), porta(u(19.6), 1.7, y), porta(u(22.4), 1.8, y)] : [fe(u(2.3), 1.2), fe(u(5), 1.4), fe(u(8.9), 1.7), ap(u(11.5), 3.1, y + .02, 2.4, { tel: '#2d2f31', ante: 4, dav: false, d: .45 }), fe(u(15.3), 1.5), fe(u(19.6), 1.5), fe(u(22.4), 1.5)], k ? GC : PT);
      parete(OO, y, y1, [porta(.8, 1.7, y), porta(3.3, 1.5, y), porta(7.8, 1.35, y), ap(10.1, 2.6, y + 1.35, .7, { tel: '#3b3f42', ante: 3, dav: false }), porta(13.7, 1.3, y), porta(17.9, 1.7, y), porta(20.6, 1.5, y)], GC);
      for (const [W, B, d, k0, s] of [[EE, EB, 1.11, 1, 1.65], [OO, OB, 1.05, 0, 0]]) for (const [a, b] of B) if (k >= k0) { const larga = b - a > 3; balcone(W, a - s, b - s, d, y, 'pieno', PA, { cem: '#9b9c9a' }); if (larga) box('liscio', W, (a + b) / 2 - s - .04, (a + b) / 2 - s + .04, y + 1, y1 - .25, .05, d - .15, '#c8ccca'); if (larga && caso() < .45) tendone(W, a - s + .15, (a + b) / 2 - s - .1, y + 2.5, d, '#d9d5c8', true); } }
    cubo('cemento', 8.9, 17.2, 3.5, 3.85, 12.15, 13.6, '#b9b9b5'); soletta(R, 21.1, 21.41, '#a9a8a3'); cordolo(R, 21.1, 22, .16, '#b5b4ae', .02); cordolo(R, 22, 22.05, .22, '#8c8f90', .05);
    const V = [[9.3, 2.5], [13.5, 2.5], [13.5, 6.8], [9.3, 6.8]]; volume(V, 21.3, 23.45, '#b5b3ab'); cordolo(V, 23.3, 23.58, .2, '#9a9993', .06); cubo('liscio', 11.4, 11.46, 23.5, 25.4, 4.5, 4.56, '#8d9091'); cubo('liscio', 11, 11.9, 25, 25.04, 4.5, 4.54, '#8d9091'); comignolo(5.7, 8.5, 21.4, .7, .7); comignolo(16.6, 6, 21.4, .7, .9); });

  // ================= 487, Via Fola 3a (1957): casa di tre piani con tetto a padiglione e corpo basso a est
  edificio(284, [-1153.24, -670.04], [.99556, .0941], 290.6, () => { const CR = '#eadbb8', VE = '#4c6350', LE = '#6b4c34', P = [.4, 3.35, 6.6, 10.05], C = [[.85, 4.15], [7.35, 4.15], [7.35, .85], [20.05, .85], [20.05, 9.4], [7.55, 9.4], [7.55, 13.15], [.85, 13.15]], G = [[.06, 3.36], [6.56, 3.36], [6.56, .06], [20.84, .06], [20.84, 10.18], [8.34, 10.18], [8.34, 13.94], [.06, 13.94]];
    const posti = [[1.3, 4.2], [.95], [1.6, 5.4, 9.6], [1.5, 5.6], [1.5, 4.9, 8.9], [.9], [1.6, 4.2], [1.6, 4.4, 7]];
    lati(C, (W, i) => { parete(W, -1.5, P[0], [], '#a39c8f', { mat: 'cemento' }); for (let k = 0; k < 3; k++) { const y = P[k]; let A = posti[i].map(a => ap(a, 1, y + .9, 1.35, { tel: '#efece4', pers: VE })); if (i === 2 && !k) A = []; if (i === 3 && k < 1) A = []; if (i === 4) { if (k === 1) A[2] = ap(8.9, 1, y + .04, 2.21, { tel: '#efece4', pers: VE, dav: false }); if (!k) A[1] = ap(4.9, 1.05, y + .02, 2.15, { tipo: 'cieca', col: '#5b4130', dav: false }); } parete(W, y, P[k + 1], A, CR); } box('cemento', W, 0, W.L, P[0] - .08, P[0], 0, .04, '#b9b1a2', 1, false); });
    const S = telaio([20.05, 9.4], [7.55, 9.4], [0, 1]); balcone(S, 8.15, 11.4, .95, 3.35, 'sbarre', '#3a3430', { cem: '#c3bcad' }); for (const s of [8.6, 10.9]) box('cemento', S, s, s + .18, 2.85, 3.16, 0, .7, '#b3ab9c');
    soletta(G, 9.74, 9.8, LE, 'liscio'); lati(G, W => box('liscio', W, -.05, W.L + .05, 9.76, 9.9, 0, .12, '#7a5238')); for (const [x, v] of [[.8, 13.2], [7.3, 4.05], [20.1, .8], [20.1, 9.45]]) tubo(x, v, -.5, 9.8, '#7a5238'); comignolo(6.25, 5.07, 9.6, 2.5, 1, '#c9a27e'); 
    const B = [[20.9, 5.9], [32.95, 5.9], [32.95, 14.1], [21.2, 14.1], [21.2, 9.95], [20.9, 9.95]]; volume(B, -1.5, 3.56, '#ddd0b2', { ap: W => W.L > 7 ? [1.4, 4.6].map(a => ap(a, 1.6, 1.3, 1.4, { tel: '#efece4' })).concat(W.L > 10 ? [ap(8.6, 2.3, .45, 2.25, { tipo: 'cieca', col: '#86786a', dav: false })] : []) : [] }); cordolo(B, 3.45, 3.74, .25, '#a8a49a', .12);
    volume([[32.95, 5.95], [38.5, 5.95], [38.5, 9.9], [32.95, 9.9]], -1.5, 3.4, '#cfc4ab', { ap: (W, i) => i === 1 ? [ap(.7, 2.5, .45, 2.2, { tipo: 'cieca', col: '#86786a', dav: false })] : [] }); });

  // ---- materiali e mesh: una per materiale, con l'edificio di ogni triangolo per i clic
  const chiaro = (n, a) => tela(256, 256, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); grana(x, w, h, n, a); });
  const mat = { intonaco: { map: chiaro(5000, .07) }, cemento: { map: tela(512, 512, (x, w, h) => { x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 60), k = caso() < .6 ? '70,66,60' : '255,255,255'; g.addColorStop(0, `rgba(${k},.045)`); g.addColorStop(1, `rgba(${k},0)`); x.setTransform(.7, 0, 0, 1.6, caso() * w, caso() * h); x.fillStyle = g; x.fillRect(-60, -60, 120, 120); } x.setTransform(1, 0, 0, 1, 0, 0); grana(x, w, h, 7000, .12); }) }, liscio: {},
    avvolgibile: { map: tela(8, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(0, i * 8, 0, i * 8 + 8); g.addColorStop(0, '#fff'); g.addColorStop(.7, '#e2e2e2'); g.addColorStop(1, '#8c8c8c'); x.fillStyle = g; x.fillRect(0, i * 8, w, 8); } }) }, tessuto: { map: tela(64, 8, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#b99f78'; for (let i = 0; i < 4; i++) x.fillRect(i * 16, 0, 5, h); }) },
    vetro: { map: tela(128, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fa6b8'); g.addColorStop(.4, '#5d7281'); g.addColorStop(.75, '#36423f'); g.addColorStop(1, '#262d2a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(236,232,222,${.42 - i * .05})`; x.fillRect(i * 9, 0, 6, h); } }) },
    sbarre: { side: THREE.DoubleSide, transparent: true, depthWrite: false, map: tela(32, 32, (x) => { x.fillStyle = '#fff'; x.fillRect(11, 0, 8, 32); }) } };
  return Object.entries(M).map(([n, o]) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.t, 2], ['color', o.c, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); g.computeBoundingSphere();
    if (n === 'cemento') mat[n].map.repeat.set(.4, .4); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, ...mat[n] })); m.name = n; m.userData = { b: new Int16Array(o.b) }; return m; });
}
