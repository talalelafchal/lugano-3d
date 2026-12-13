// Residenza Pregassona, mappale 488. Misure dalle tavole SE032 (Arkigroup SA, 23/24.11.2026).
// Coordinate locali in metri: u lungo il lato nord verso est, v verso sud, dallo spigolo nord-ovest del mappale.
import * as THREE from 'three';

export const PROGETTO = { piani: 7, H: 3.0, quota0: 290.45 }; // H = altezza di piano (le tavole indicano 3.18)
const { piani: N, H, quota0: Q0 } = PROGETTO, ALT = N * H;
const A = [-1159.3, 691.4], L = 41.545, DN = [4.5 / L, 41.3 / L], RT = [41.3 / L, -4.5 / L];
// Ingombro = quadrato grigio del piano di situazione, terrazze comprese; il filo ovest è sulla linea di costruzione (8.00 m dal confine)
const U0 = 8.0, U1 = U0 + 24, C0 = U0 + 3, C1 = U1 - 3, V0 = 7.15, LUN = 25.34, V1 = V0 + LUN; // ingombro e corpo (senza terrazze)
const R = { u0: 9.4, u1: 31.6, v0: 2.75, v1: 7.0, giu: 3.0 };                                  // rampa autorimessa
const APERTURE = { // [inizio, fine] lungo la facciata, piano terra e piani 1-6
  N: [[5.9, 6.71], [8.41, 10.66], [12.44, 13.26]], S0: [[5.16, 5.97], [8.5, 10.75], [11.79, 12.6]], S: [[5.21, 6.92], [8.49, 10.74], [11.78, 12.59]],
  O0: [[1.1, 3.39], [4.89, 7.18], [7.9, 10.18], [11.16, 12.99], [17.65, 20.53], [22.04, 24.25]], O: [[1.1, 3.4], [4.9, 7.18], [8.78, 11.78], [13.37, 15.24], [16.62, 18.49], [20.2, 21.01], [22.04, 24.25]],
  E: [[1.1, 3.39], [4.89, 7.18], [8.77, 11.02], [12.53, 15.74], [17.32, 20.53], [22.04, 24.25]] };
export const mondo = (u, v) => [A[0] + RT[0] * u + DN[0] * v, A[1] + RT[1] * u + DN[1] * v];
export const locale = (x, z) => [(x - A[0]) * RT[0] + (z - A[1]) * RT[1], (x - A[0]) * DN[0] + (z - A[1]) * DN[1]];
export const BUCO = { a: new THREE.Vector4(A[0], A[1], RT[0], RT[1]), r: new THREE.Vector4(R.u0, R.v0, R.u1, R.v1) };

const tela = (w, h, f, rip) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rip) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
let seme = 7; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
const grana = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { const g = caso() < .5 ? 0 : 255, s = 1 + caso() * 3; x.fillStyle = `rgba(${g},${g},${g},${a * caso()})`; x.fillRect(caso() * w, caso() * h, s, s); } };

export function creaProgetto({ quotaT, anello, sole }) {
  const gruppo = new THREE.Group(), casa = new THREE.Group(); gruppo.add(casa);
  casa.matrixAutoUpdate = false; casa.matrix.makeBasis(new THREE.Vector3(RT[0], 0, RT[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(DN[0], 0, DN[1])).setPosition(A[0], Q0, A[1]);

  // ---- geometria per materiale
  const M = {}; const sec = n => M[n] ??= { p: [], n: [], t: [], c: [] };
  function quad(m, a, b, c, d, n, uv, col) { const o = sec(m); for (const i of [0, 1, 2, 0, 2, 3]) { o.p.push(...[a, b, c, d][i]); o.n.push(...n); o.t.push(...uv[i]); const k = col ? col[i] : 1; o.c.push(k, k, k); } }
  // parallelepipedo; ombra(y) scurisce le facce verticali secondo la quota
  function box(m, u0, u1, y0, y1, v0, v1, ombra) { const f = ombra || (() => 1), s = .5, a = f(y0), b = f(y1), w = [a, a, b, b];
    const U = [[u0 * s, y0 * s], [u1 * s, y0 * s], [u1 * s, y1 * s], [u0 * s, y1 * s]], V = [[v0 * s, y0 * s], [v1 * s, y0 * s], [v1 * s, y1 * s], [v0 * s, y1 * s]], P = [[u0 * s, v0 * s], [u1 * s, v0 * s], [u1 * s, v1 * s], [u0 * s, v1 * s]];
    quad(m, [u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], [0, 0, 1], U, w); quad(m, [u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0], [0, 0, -1], U, w);
    quad(m, [u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1], [1, 0, 0], V, w); quad(m, [u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], [-1, 0, 0], V, w);
    quad(m, [u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0], [0, 1, 0], P, [1, 1, 1, 1].map(() => b)); quad(m, [u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], [0, -1, 0], P, [1, 1, 1, 1].map(() => a)); }
  // facciata: asse 'u' (nord/sud) o 'v' (est/ovest); fuori = verso esterno; q = filo esterno
  const SP = .4, HF = 2.45;
  function facciata(asse, q, fuori, o, lun, ap, k, coperta) {
    const y = k * H, pez = (m, a, b, y0, y1, da, db, om) => { const e = [q - fuori * da, q - fuori * db].sort((x, z) => x - z); asse === 'u' ? box(m, o + a, o + b, y0, y1, e[0], e[1], om) : box(m, e[0], e[1], y0, y1, o + a, o + b, om); };
    const om = coperta ? h => .95 - .3 * Math.min(1, Math.max(0, (h - y) / H)) ** 1.5 : null; let p = 0;
    for (const [a, b] of [...ap, [lun, lun]]) { if (a > p) pez('intonaco', p, a, y, y + H, 0, SP, om); p = b; }
    for (const [a, b] of ap) { pez('intonaco', a, b, y + HF, y + H, 0, SP, om);
      const larga = b - a, ante = larga > 2.6 ? 3 : larga > 1.4 ? 2 : 1, f = .07; // telaio nero e ante
      pez('metallo', a, b, y, y + f, .13, .27); pez('metallo', a, b, y + HF - f, y + HF, .13, .27);
      for (let i = 0; i <= ante; i++) { const c = a + larga * i / ante; pez('metallo', Math.max(a, c - (i === ante ? f : f / 2)), Math.min(b, c + (i === 0 ? f : f / 2)), y, y + HF, .13, .27); }
      const g = q - fuori * .2, w = coperta ? [.8, .8, .62, .62] : [1, 1, 1, 1]; // vetro
      for (let i = 0; i < ante; i++) { const c = a + larga * i / ante, d = a + larga * (i + 1) / ante, inv = i % 2; const uv = [[inv, 0], [1 - inv, 0], [1 - inv, 1], [inv, 1]];
        asse === 'u' ? quad('vetro', [o + c, y, g], [o + d, y, g], [o + d, y + HF, g], [o + c, y + HF, g], [0, 0, fuori], uv, w) : quad('vetro', [g, y, o + c], [g, y, o + d], [g, y + HF, o + d], [g, y + HF, o + c], [fuori, 0, 0], uv, w); }
      if (!coperta) { const z = q + fuori * .04; ringhiera(asse, z, o + a, o + b, y + .05, .95); pez('cemento', a - .05, b + .05, y - .06, y + .02, -.06, .13); } } }
  function ringhiera(asse, q, a, b, y, h = 1.02) { const s = .022, uv = [[a / .11, 0], [b / .11, 0], [b / .11, 1], [a / .11, 1]];
    if (asse === 'u') { quad('sbarre', [a, y, q], [b, y, q], [b, y + h, q], [a, y + h, q], [0, 0, 1], uv); box('metallo', a, b, y + h - .04, y + h, q - s, q + s); box('metallo', a, b, y + .04, y + .07, q - s / 2, q + s / 2); }
    else { quad('sbarre', [q, y, a], [q, y, b], [q, y + h, b], [q, y + h, a], [1, 0, 0], uv); box('metallo', q - s, q + s, y + h - .04, y + h, a, b); box('metallo', q - s / 2, q + s / 2, y + .04, y + .07, a, b); } }

  box('cemento', C0, C1, -3.2, 0, V0, V1); // zoccolo
  for (let k = 0; k < N; k++) { const y = k * H, sol = k === N - 1 ? .4 : .28;
    facciata('u', V0, -1, C0, 18, APERTURE.N, k); facciata('u', V1, 1, C0, 18, k ? APERTURE.S : APERTURE.S0, k);
    facciata('v', C0, -1, V0, LUN, k ? APERTURE.O : APERTURE.O0, k, true); facciata('v', C1, 1, V0, LUN, APERTURE.E, k, true);
    // soletta sopra il piano k, con le terrazze a est e a ovest
    const top = y + H; if (k === N - 1) box('cemento', U0 - .04, U1 + .04, top - sol, top, V0 - .04, V1 + .04); else { box('cemento', U0, C0, top - sol, top, V0, V1); box('cemento', C1, U1, top - sol, top, V0, V1); }
    // setti tra le terrazze
    for (const v of k ? [12.57] : []) box('cemento', U0 + .06, C0, y, top - sol, V0 + v - .1, V0 + v + .1, h => 1 - .25 * (h - y) / H);
    for (const v of [7.97, 16.53]) box('cemento', C1, U1 - .06, y, top - sol, V0 + v - .1, V0 + v + .1, h => 1 - .25 * (h - y) / H);
    const tr = k ? [[0, LUN]] : [[0, 10.97], [13.17, LUN]];
    for (const [a, b] of tr) { ringhiera('v', U0 + .06, V0 + a + .05, V0 + b - .05, y); ringhiera('u', V0 + a + .05, U0 + .06, C0, y); ringhiera('u', V0 + b - .05, U0 + .06, C0, y); if (!k) box('cemento', U0, C0, -1.6, 0, V0 + a, V0 + b); }
    ringhiera('v', U1 - .06, V0 + .05, V1 - .05, y); ringhiera('u', V0 + .05, C1, U1 - .06, y); ringhiera('u', V1 - .05, C1, U1 - .06, y); if (!k) box('cemento', C1, U1, -1.6, 0, V0, V1); }
  quad('ghiaia', [U0 + .45, ALT + .03, V1 - .45], [U1 - .45, ALT + .03, V1 - .45], [U1 - .45, ALT + .03, V0 + .45], [U0 + .45, ALT + .03, V0 + .45], [0, 1, 0], [[0, 0], [12, 0], [12, 12], [0, 12]]);

  // ---- rampa: piano inclinato, muri, portone
  const yR = u => quotaT(...mondo(R.u0, (R.v0 + R.v1) / 2)) + .05 - Q0 - R.giu * Math.max(0, (u - R.u0) / (R.u1 - R.u0)), bordo = (u, v) => quota(...mondo(u, v)) - Q0 + .5;
  for (let i = 0; i < 12; i++) { const a = R.u0 + (R.u1 - R.u0) * i / 12, b = R.u0 + (R.u1 - R.u0) * (i + 1) / 12, l = 1 - .5 * i / 12, m = 1 - .5 * (i + 1) / 12;
    quad('asfalto', [a, yR(a), R.v1], [b, yR(b), R.v1], [b, yR(b), R.v0], [a, yR(a), R.v0], [0, 1, 0], [[a, 0], [b, 0], [b, 4], [a, 4]], [l, m, m, l]);
    for (const [v0, v1] of [[R.v0 - .2, R.v0], [R.v1 - .05, R.v1 + .13]]) box('cemento', a, b, yR(b) - .2, bordo((a + b) / 2, R.v0 - .3), v0, v1, h => h < 0 ? .75 : 1); }
  box('cemento', R.u1, R.u1 + .2, yR(R.u1) - .2, bordo(R.u1 + .3, 4.5), R.v0 - .2, R.v1 + .13); box('metallo', R.u1 - .06, R.u1, yR(R.u1), yR(R.u1) + 2.3, R.v0 + .4, R.v1 - .4);

  // ---- materiali
  const mat = {
    intonaco: new THREE.MeshLambertMaterial({ map: tela(256, 256, (x, w, h) => { x.fillStyle = '#d6d3cd'; x.fillRect(0, 0, w, h); grana(x, w, h, 5000, .05); }, true) }),
    cemento: new THREE.MeshLambertMaterial({ map: tela(512, 512, (x, w, h) => { x.fillStyle = '#dad4c8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 60); const k = caso() < .5 ? '90,85,78' : '235,230,222'; g.addColorStop(0, `rgba(${k},.1)`); g.addColorStop(1, `rgba(${k},0)`); x.setTransform(1 + caso() * 2, 0, 0, .6, caso() * w, caso() * h); x.fillStyle = g; x.fillRect(-60, -60, 120, 120); } x.setTransform(1, 0, 0, 1, 0, 0); grana(x, w, h, 6000, .09); }, true) }),
    metallo: new THREE.MeshLambertMaterial({ color: 0x1c1d1f }),
    asfalto: new THREE.MeshLambertMaterial({ map: tela(128, 128, (x, w, h) => { x.fillStyle = '#77787a'; x.fillRect(0, 0, w, h); grana(x, w, h, 2500, .12); }, true) }),
    ghiaia: new THREE.MeshLambertMaterial({ map: tela(256, 256, (x, w, h) => { x.fillStyle = '#9b9a97'; x.fillRect(0, 0, w, h); grana(x, w, h, 9000, .3); }, true) }),
    vetro: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: tela(128, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9db4c6'); g.addColorStop(.45, '#6d8494'); g.addColorStop(.75, '#3f4d46'); g.addColorStop(1, '#2c352f'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(232,230,224,${.5 - i * .04})`; x.fillRect(i * 8, 0, 6, h); } }) }),
    sbarre: new THREE.MeshBasicMaterial({ color: 0x1c1d1f, side: THREE.DoubleSide, transparent: true, depthWrite: false, map: tela(32, 32, x => { x.fillStyle = '#fff'; x.fillRect(12, 0, 6, 32); }, true) }) };
  for (const n in M) { const g = new THREE.BufferGeometry(), o = M[n]; for (const [k, a, s] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.t, 2], ['color', o.c, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); mat[n].vertexColors = true; const m = new THREE.Mesh(g, mat[n]); if (n === 'sbarre') m.renderOrder = 2; casa.add(m); }

  // ---- sistemazione esterna: un manto da 0,5 m che raccorda il terreno al piano terra
  const W = 52, D = 43, poli = []; for (let i = 0; i < anello.length; i += 2) poli.push(locale(anello[i] / 10, -anello[i + 1] / 10));
  function quota(x, z) { const [u, v] = locale(x, z), t = quotaT(x, z) + .07; const d = Math.hypot(Math.max(U0 - u, 0, u - U1), Math.max(V0 - v, 0, v - V1)), k = 1 - Math.min(1, Math.max(0, (d - .6) / 3.2)); return t + (Q0 - .3 - t) * k * k * (3 - 2 * k); }
  const inLotto = (u, v) => { let d = false; for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) { const [a, b] = poli[i], [c, e] = poli[j]; if ((b > v) !== (e > v) && u < (c - a) * (v - b) / (e - b) + a) d = !d; } return d; };
  const manto = (u0, v0, w, d, p, alza) => { const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / p), Math.ceil(d / p)), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = u0 + a.getX(i) + w / 2, v = v0 - a.getY(i) + d / 2, [x, z] = mondo(u, v); a.setXYZ(i, x, alza(x, z, u, v), z); } g.computeVertexNormals(); return g; };
  const PX = 2048 / W, disegno = tela(2048, Math.round(D * PX), (x, w, h) => { x.scale(PX, PX); x.beginPath(); poli.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.clip();
    x.fillStyle = '#5f7a3c'; x.fillRect(0, 0, W, D); for (let i = 0; i < 26000; i++) { x.fillStyle = `hsla(${78 + caso() * 22},${30 + caso() * 18}%,${22 + caso() * 22}%,.35)`; x.fillRect(caso() * W, caso() * D, .12, .2); }
    x.fillStyle = '#8b8c8c'; x.fillRect(0, 0, 4, D);
    x.beginPath(); x.moveTo(4, .9); x.quadraticCurveTo(4.6, R.v0, 6.6, R.v0); x.lineTo(R.u0 + .1, R.v0); x.lineTo(R.u0 + .1, R.v1); x.lineTo(6.6, R.v1); x.quadraticCurveTo(4.6, R.v1, 4, 8.7); x.fill();
    x.fillStyle = '#bdb9b0'; x.fillRect(4, V0 + 10.97, C0 - 4, 2.2); x.strokeStyle = '#a19d94'; x.lineWidth = .03; for (let u = 4.8; u < C0; u += .8) { x.beginPath(); x.moveTo(u, V0 + 10.97); x.lineTo(u, V0 + 13.17); x.stroke(); }
    x.fillStyle = '#a8a59d'; x.fillRect(U0 - .35, V0 - .35, U1 - U0 + .7, .35); x.fillRect(U0 - .35, V1, U1 - U0 + .7, .35); x.clearRect(R.u0, R.v0, R.u1 - R.u0, R.v1 - R.v0); });
  const gm = manto(0, 0, W, D, .5, (x, z) => quota(x, z)); // PlaneGeometry ha v della texture verso l'alto: combacia con v locale verso sud
  const sito = new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ map: disegno, alphaTest: .5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); gruppo.add(sito);

  // ---- ombra portata, con la stessa direzione del sole delle ortofoto
  const sx = -sole.x / sole.y * ALT, sz = -sole.z / sole.y * ALT, su = sx * RT[0] + sz * RT[1], sv = sx * DN[0] + sz * DN[1], o0 = Math.min(0, su) - 2, o1 = Math.min(0, sv) - 2, ow = U1 - U0 + Math.abs(su) + 4, od = LUN + Math.abs(sv) + 4;
  const omb = tela(512, 512, (x, w, h) => { x.filter = 'blur(3px)'; x.scale(w / ow, h / od); x.translate(-o0, -o1); x.fillStyle = '#000'; const q = [[0, 0], [U1 - U0, 0], [U1 - U0, LUN], [0, LUN]]; for (let t = 0; t <= 1; t += .02) { x.beginPath(); q.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a + su * t, b + sv * t)); x.fill(); } });
  const ombra = new THREE.Mesh(manto(U0 + o0, V0 + o1, ow, od, 1, (x, z, u, v) => (inLotto(u, v) ? quota(x, z) : quotaT(x, z)) + .12), new THREE.MeshBasicMaterial({ map: omb, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); ombra.renderOrder = 1; gruppo.add(ombra);

  // volume per clic e collisioni
  const volume = new THREE.Mesh(new THREE.BoxGeometry(U1 - U0, ALT + 1, LUN), new THREE.MeshBasicMaterial()); volume.visible = false; volume.position.set((U0 + U1) / 2, ALT / 2 - .5, (V0 + V1) / 2); volume.userData.progetto = true; casa.add(volume); gruppo.updateMatrixWorld(true);

  return { gruppo, sito, ombra, volume, inLotto: (x, z) => inLotto(...locale(x, z)), centro: mondo((U0 + U1) / 2, (V0 + V1) / 2), cima: Q0 + ALT,
    quota(x, z) { const [u, v] = locale(x, z); if (u < 0 || v < -1 || u > W || v > D || !inLotto(u, v)) return null; return u > R.u0 && u < R.u1 && v > R.v0 && v < R.v1 ? yR(u) + Q0 : quota(x, z); },
    // verde illustrativo, ispirato al rendering: siepe, alberi in giardino e vasi sulle terrazze
    verde(geo, materiale) { const I = [], c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
      const metti = (u, v, r, h, y, col) => { const [x, z] = mondo(u, v); I.push([x, y ?? quota(x, z) - .1, z, r, h, col ?? 0x4d6b2f]); };
      for (let v = 8.9; v < 40.6; v += .55) if (v < V0 + 10.6 || v > V0 + 13.5) metti(4.75, v, .5, 1.25 + caso() * .15, undefined, caso() < .5 ? 0x41602c : 0x4a6a30);
      for (const [u, v, r, h] of [[39.5, 5, 2.3, 6.5], [44.5, 12.5, 2.6, 7.5], [42.5, 22, 2.1, 6], [38.6, 31.5, 2.4, 6.8], [28, 37.4, 2, 5.6], [17, 37.6, 2.3, 6.4], [7.6, 36.5, 1.9, 5.4]]) metti(u, v, r, h);
      const vasi = [0x56753a, 0x6d8744, 0x7b3434, 0x4b6a3c, 0x8a8f52]; for (let k = 1; k < N; k++) for (const u of [U0 + .55, U1 - .55]) for (const v of [.7, 6.9, 9.2, 15.2, 17.8, 24.6]) if (caso() < .62) metti(u, V0 + v, .3 + caso() * .22, .9 + caso() * .7, Q0 + k * H, vasi[caso() * 5 | 0]);
      const T = new THREE.InstancedMesh(geo, materiale, I.length); I.forEach(([x, y, z, r, h, col], i) => { T.setMatrixAt(i, m.compose(P.set(x, y, z), q.setFromAxisAngle(Y, i * 1.9), S.set(r, h, r))); T.setColorAt(i, c.set(col).multiplyScalar(1.15)); }); T.computeBoundingSphere(); gruppo.add(T); } };
}
