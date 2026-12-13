// Costruisce una zona da 1 km: terreno a 2 m, edifici, alberi, mappali. Funziona nel worker e, in mancanza, nel thread principale.
export const L = 251, NZ = 501;
export const TINTE = [[.93, .91, .86], [.9, .86, .77], [.88, .8, .67], [.86, .84, .82], [.95, .94, .92], [.87, .74, .63], [.8, .8, .78], [.91, .84, .72], [.72, .72, .71]];
const sgonfia = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))); };
export const scarica = async b => new Int16Array(await sgonfia(b).arrayBuffer());
// la copia online ha le zone compresse, con la foto di base accanto
export const apriZona = async d => d.gz ? { ...await sgonfia(d.gz).json(), lo: d.lo } : d;
export const BORDO = (() => { const b = []; for (let i = 0; i < 250; i++) b.push(i); for (let j = 0; j < 250; j++) b.push(j * L + 250); for (let i = 250; i > 0; i--) b.push(250 * L + i); for (let j = 250; j > 0; j--) b.push(j * L); return b; })();
export function quotaGriglia(Q, n, passo, x0, z0, x, z) { const u = Math.min(n - 1.0001, Math.max(0, (x - x0) / passo)), v = Math.min(n - 1.0001, Math.max(0, (z - z0) / passo)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
  return (Q[k] * (1 - a) + Q[k + 1] * a) * (1 - b) + (Q[k + n] * (1 - a) + Q[k + n + 1] * a) * b; }
export const nelFino = (f, x, z) => !!f && x >= f.x && z >= f.z && x <= f.x + f.l && z <= f.z + f.l;
export const quotaFina = (f, x, z) => quotaGriglia(f.Q, f.n, f.p, f.x, f.z, x, z);
export function drappeggia(an, su, passo, quota, emetti) { // anello in dm [E,N,...]
  for (let i = 0; i + 3 < an.length; i += 2) { const x0 = an[i] / 10, z0 = -an[i + 1] / 10, x1 = an[i + 2] / 10, z1 = -an[i + 3] / 10, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / passo));
    let px = x0, pz = z0; for (let k = 1; k <= n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; emetti(px, quota(px, pz) + su, pz, x, quota(x, z) + su, z); px = x; pz = z; } } }
// normali di una griglia di quote, 4 byte per punto
export function normali(Q, n, passo) { const N = new Int8Array(n * n * 4); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const a = i ? k - 1 : k, b = i < n - 1 ? k + 1 : k, c = j ? k - n : k, d = j < n - 1 ? k + n : k, x = (Q[a] - Q[b]) / ((b - a) * passo), z = (Q[c] - Q[d]) / ((d - c) / n * passo), l = 127 / Math.hypot(x, 1, z); N[k * 4] = x * l; N[k * 4 + 1] = l; N[k * 4 + 2] = z * l; } return N; }
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;

export async function costruisci(d, { X, Z, cf, numeri, salta = [] }) {
  const D = await scarica(d.t), Q = new Float32Array(NZ * NZ); { let riga = 0; for (let j = 0, k = 0; j < NZ; j++) { riga += D[k]; let a = riga; Q[k++] = a / 10; for (let i = 1; i < NZ; i++) { a += D[k]; Q[k++] = a / 10; } } }
  // riquadro fine (swissALTI3D 0,5 m), dove il file di zona lo contiene
  let fino = null; if (d.f) { const { n, p, o } = d.f, D = await scarica(d.f.t), H = new Float32Array(n * n); let riga = 0; for (let j = 0, k = 0; j < n; j++) { riga += D[k]; let a = riga; H[k++] = o + a / 100; for (let i = 1; i < n; i++) { a += D[k]; H[k++] = o + a / 100; } } fino = { x: d.f.x, z: d.f.z, n, p, l: (n - 1) * p, Q: H, nor: normali(H, n, p) }; }
  const quota = (x, z) => nelFino(fino, x, z) ? quotaFina(fino, x, z) : quotaGriglia(Q, NZ, 2, X, Z, x, z), f32 = a => new Float32Array(a);
  const terreno = [], nor = [], NQ = normali(Q, NZ, 2); for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const ox = X + c * 500, oz = Z + r * 500, pos = new Float32Array((L * L + 1000) * 3), nn = new Int8Array((L * L + 1000) * 4); nor.push(nn);
    for (let j = 0, k = 0; j < L; j++) for (let i = 0; i < L; i++, k += 3) { pos[k] = ox + i * 2; pos[k + 1] = Q[(r * 250 + j) * NZ + c * 250 + i]; pos[k + 2] = oz + j * 2; const s = ((r * 250 + j) * NZ + c * 250 + i) * 4, t = k / 3 * 4; nn[t] = NQ[s]; nn[t + 1] = NQ[s + 1]; nn[t + 2] = NQ[s + 2]; }
    BORDO.forEach((b, k) => { const q = (L * L + k) * 3; pos[q] = pos[b * 3]; pos[q + 1] = pos[b * 3 + 1] - 18; pos[q + 2] = pos[b * 3 + 2]; for (let m = 0; m < 3; m++) nn[(L * L + k) * 4 + m] = nn[b * 4 + m]; }); terreno.push(pos); }

  // ---- edifici
  const per = terreno.map(() => ({ tp: [], tn: [], tu: [], tg: [], tb: [], mp: [], mn: [], mw: [], mf: [], mc: [], mb: [] }));
  const indice = (x, z) => (z >= Z + 500 ? 2 : 0) + (x >= X + 500 ? 1 : 0);
  function tetto(P, r, id, cant) { for (let i = 0; i < r.length; i += 3) { const a = P(r[i]), c = P(r[i + 1]), e = P(r[i + 2]), ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = e[0] - a[0], wy = e[1] - a[1], wz = e[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = indice((a[0] + c[0] + e[0]) / 3, (a[2] + c[2] + e[2]) / 3), o = per[q], ox = X + (q & 1) * 500, oz = Z + (q >> 1) * 500;
    for (const p of [a, c, e]) { o.tp.push(p[0], p[1], p[2]); o.tn.push(nx, ny, nz); o.tu.push((p[0] - ox) / 500, (p[2] - oz) / 500); o.tg.push(cant); } o.tb.push(id); } }
  d.e.forEach((b, bi) => {
    b.x = b.c[0] / 100; b.z = -b.c[1] / 100; const P = k => [b.x + b.v[k * 3] / 100, b.v[k * 3 + 2] / 100, b.z - b.v[k * 3 + 1] / 100], g = d.g[b.e];
    let mx = -1e9; for (let i = 2; i < b.v.length; i += 3) if (b.v[i] > mx) mx = b.v[i]; const top = b.dx ?? mx / 100; b.top = top; b.base = b.gx ?? quota(b.x, b.z);
    // gronda = quota inferiore del tetto principale (mediana pesata per area), così pensiline e annessi non contano
    const falde = []; let at = 0; for (let i = 0; i < b.r.length; i += 3) { const p = P(b.r[i]), q = P(b.r[i + 1]), t = P(b.r[i + 2]), a = Math.abs((q[0] - p[0]) * (t[2] - p[2]) - (t[0] - p[0]) * (q[2] - p[2])); falde.push([Math.min(p[1], q[1], t[1]), a]); at += a; }
    falde.sort((x, y) => x[0] - y[0]); let gronda = top, som = 0; for (const [q, a] of falde) if ((som += a) >= at / 2) { gronda = q; break; }
    const alt = gronda - b.base, cls = g?.gklas; let piani = g?.gastw || Math.round(alt / 3), hp = alt / piani; if (!(hp > 2.4 && hp < 4.2)) { piani = Math.max(1, Math.round(alt / 3)); hp = alt / piani; }
    let tipo = 1; // 0 cieco, 1 abitazione, 2 a nastro
    if (b.t === 'Im Bau' || alt < 2.2 || (b.a ?? 0) < 32 || [1242, 1252, 1271, 1278, 1272].includes(cls) || ['Mauer gross', 'Flugdach', 'Sakraler Turm', 'Kapelle', 'Sakrales Gebaeude'].includes(b.t)) tipo = 0;
    else if ([1220, 1230, 1251, 1263, 1264, 1265, 1261].includes(cls) || b.t === 'Treibhaus') tipo = 2;
    const seme = (Math.imul(b.e || bi + 7, 2654435761) >>> 0) / 4294967296, tinta = TINTE[b.t === 'Im Bau' ? 8 : (seme * 997 | 0) % 8];
    const persiane = tipo === 1 && piani <= 4 && (g?.gbauj ?? (g?.gbaup < 8015 ? 1950 : 1990)) < 1985 ? 1 : 0, cant = b.t === 'Im Bau' ? 1 : 0;
    tetto(P, b.r, bi, cant);
    // pareti: raggruppo i triangoli complanari per centrare le finestre
    const piane = [], o = per[indice(b.x, b.z)];
    if (!salta.includes(bi)) for (let i = 0; i < b.w.length; i += 3) { const t = [P(b.w[i]), P(b.w[i + 1]), P(b.w[i + 2])], [a, c, e] = t, ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = e[0] - a[0], wy = e[1] - a[1], wz = e[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-4) continue; nx /= l; ny /= l; nz /= l;
      let tx = nz, tz = -nx; const m = Math.hypot(tx, tz); if (m < .01) { tx = 1; tz = 0; } else { tx /= m; tz /= m; }
      const dd = nx * (a[0] - b.x) + nz * (a[2] - b.z); let pi = piane.find(p => p.nx * nx + p.ny * ny + p.nz * nz > .9995 && Math.abs(p.d - dd) < .12); if (!pi) piane.push(pi = { nx, ny, nz, tx, tz, d: dd, a: 1e9, b: -1e9, tri: [] });
      for (const p of t) { const u = (p[0] - b.x) * pi.tx + (p[2] - b.z) * pi.tz; if (u < pi.a) pi.a = u; if (u > pi.b) pi.b = u; } pi.tri.push(t); }
    for (const p of piane) for (const t of p.tri) { for (const q of t) { o.mp.push(q[0], q[1], q[2]); o.mn.push(p.nx, p.ny, p.nz); o.mw.push((q[0] - b.x) * p.tx + (q[2] - b.z) * p.tz - p.a, p.b - p.a, q[1] - b.base); o.mf.push(hp, piani, tipo + persiane * 4, seme); o.mc.push(tinta[0], tinta[1], tinta[2]); } o.mb.push(bi); }
    b.v = new Int32Array(b.v); b.r = new Uint16Array(b.r); b.w = new Uint16Array(b.w);
  });
  // falde di edifici della zona accanto che sporgono in questa
  d.rx.forEach((b, j) => { const x = b.c[0] / 100, z = -b.c[1] / 100; tetto(k => [x + b.v[k * 3] / 100, b.v[k * 3 + 2] / 100, z - b.v[k * 3 + 1] / 100], b.r, -1 - j, b.t ? 1 : 0); });
  const corpi = per.map(o => ({ tp: f32(o.tp), tn: f32(o.tn), tu: f32(o.tu), tg: f32(o.tg), tb: o.tb, mp: f32(o.mp), mn: f32(o.mn), mw: f32(o.mw), mf: f32(o.mf), mc: f32(o.mc), mb: o.mb }));

  // ---- alberi: gruppi da 250 m, in ordine casuale per poterli sfoltire con la distanza
  async function alberi(b) { const a = await scarica(b), G = Array.from({ length: 16 }, () => ({ m: [], c: [], r: [] }));
    for (let i = 0; i < a.length; i += 5) { const dx = a[i] / 10, dz = a[i + 1] / 10, h = a[i + 2] / 10, r = a[i + 3] / 10, x = X + dx, z = Z + dz, g = G[Math.min(3, dz / 250 | 0) * 4 + Math.min(3, dx / 250 | 0)], s = Math.max(r * 1.28 + .3, h * .29), w = i * 1.7, c = Math.cos(w), n = Math.sin(w), k = a[i + 4];
      g.m.push(s * c, 0, -s * n, 0, 0, h, 0, 0, s * n, 0, s * c, 0, x, quota(x, z) - .2, z, 1); g.r.push(x, z, r * 1.3 + .8);
      g.c.push(lin((k >> 10 & 31) / 31) * 1.5, lin((k >> 5 & 31) / 31) * 1.65, lin((k & 31) / 31) * 1.17); }
    return G.filter(g => g.r.length).map(g => ({ m: f32(g.m), c: f32(g.c), r: f32(g.r) })); }
  const boschi = await alberi(d.a), lotto = d.as ? await alberi(d.as) : null;

  // ---- confini (ogni polilinea: punto iniziale e scarti) e numeri
  const linee = [d.l, d.lx].map(P => { const s = []; for (const p of P) { const q = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) q.push(q[i - 2] + p[i], q[i - 1] + p[i + 1]); drappeggia(q, .35, fino && [0, q.length - 2].some(i => nelFino(fino, q[i] / 10, -q[i + 1] / 10)) ? .5 : 4, quota, (...v) => s.push(...v)); } return f32(s); });
  const limiti = cf.map(P => { const s = []; for (const p of P) drappeggia(p, .7, 4, quota, (...v) => s.push(...v)); return f32(s); });
  const A = [], N = [], I = []; d.m.forEach((m, j) => { const [n, x, y, a, lug] = numeri[j]; for (let c = 0; c < n.length; c++) { A.push(x, m[2], -y); N.push(c - (n.length - 1) / 2, +n[c], Math.sqrt(a) * (lug ? 1 : .6), lug); I.push(m[0]); } });
  const out = { Q, terreno, nor, fino, corpi, boschi, lotto, linee, limiti, num: { A: f32(A), N: f32(N), I: f32(I) }, e: d.e, rx: d.rx.map(b => [b.z, b.i, b]), g: d.g, m: d.m, lo: d.lo };
  const tr = new Set([Q.buffer]); for (const t of [...terreno, ...nor, ...(fino ? [fino.Q, fino.nor] : [])]) tr.add(t.buffer); for (const o of corpi) for (const k in o) if (o[k].buffer) tr.add(o[k].buffer); for (const g of [...boschi, ...(lotto ?? [])]) for (const k in g) tr.add(g[k].buffer);
  for (const a of [...linee, ...limiti, out.num.A, out.num.N, out.num.I]) tr.add(a.buffer); for (const b of d.e) { tr.add(b.v.buffer); tr.add(b.r.buffer); tr.add(b.w.buffer); }
  return { out, tr: [...tr] };
}
