import * as THREE from 'three';
import { MapControls } from './lib/MapControls.js';
import { LineSegments2 } from './lib/LineSegments2.js';
import { LineSegmentsGeometry } from './lib/LineSegmentsGeometry.js';
import { LineMaterial } from './lib/LineMaterial.js';
import { creaProgetto, PROGETTO, BUCO } from './progetto488.js';
import { creaPalazzine, SOSTITUITE } from './palazzine.js';
import { creaSole, soleggia, istante } from './sole.js';
import { costruisci, apriZona, scarica, quotaGriglia, normali, nelFino, quotaFina, drappeggia, BORDO, TINTE, L, NZ } from './zona.js';

// Coordinate di scena: x = E - E0, y = quota, z = -(N - N0). Metri, MN95 / LN02.
// La città è divisa in zone da 1 km: un modello leggero è sempre presente, il dettaglio si carica attorno alla camera.
const E0 = 2719250, N0 = 1098000, QUI = 'TI79710';
const $ = id => document.getElementById(id);
const mobile = matchMedia('(pointer:coarse)').matches;
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const RAGGIO = mobile ? 700 : 1500, MAXZONE = mobile ? 5 : 14, MAXHI = mobile ? 2 : 6, LONTANO = 16000;

// ---------- caricamento dati
const PESI = { indice: .97e6, indirizzi: 1.43e6, medio: 1.9e6 };
const TOT = Object.values(PESI).reduce((a, b) => a + b); let letti = 0;
async function leggi(n) {
  const r = await fetch(`dati/${n}.json`); if (!r.ok) throw Error(n + ': ' + r.status);
  const rd = r.body.getReader(), pezzi = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; pezzi.push(value); letti += value.length; $('barra').style.width = Math.min(70, letti / TOT * 70) + '%'; }
  return JSON.parse(await new Blob(pezzi).text());
}

avvia().catch(e => { console.error(e); $('stato').textContent = location.protocol === 'file:' ? 'Apri la mappa con «Apri mappa.command»: dal file diretto il browser blocca i dati.' : 'Caricamento non riuscito: ' + e.message; });

async function avvia() {
const [ind, vie, med] = await Promise.all(Object.keys(PESI).map(leggi));
$('stato').textContent = 'Costruisco la città…';
const SEZ = Object.fromEntries(ind.sez), SQ = ind.sez.map(s => s[0]), COD = ind.cod, lug = p => SQ[ind.s[p]].startsWith('TI797');
const [mq, cq, oq] = await Promise.all([scarica(med.m), scarica(med.c), scarica(med.o)]); // oq: quote anche oltre confine, solo per le ombre dei monti
for (let j = 0, k = 0; j < 521; j++) for (let i = 0, s = 0; i < 521; i++, k++) oq[k] = s += oq[k];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); $('vista').append(renderer.domElement);
const scena = new THREE.Scene(), NEBBIA = 0xc6d8e4;
scena.fog = new THREE.FogExp2(NEBBIA, .000085);
const cam = new THREE.PerspectiveCamera(50, 1, 1, 60000);
// Sole da est-sudest, come nelle riprese aeree (le ombre sono già nelle ortofoto)
const dirSole = new THREE.Vector3(.62, .72, .3).normalize();
const emi = new THREE.HemisphereLight(0xe9f2ff, 0xb9b3a4, Math.PI * .62); scena.add(emi);
const sole = new THREE.DirectionalLight(0xfff2dc, Math.PI * .6); sole.position.copy(dirSole); scena.add(sole);
let sporco = true; const ridisegna = () => { sporco = true; };

// cielo
const cielo = new THREE.Mesh(new THREE.SphereGeometry(40000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uS: { value: new THREE.Vector3(0, 1, 0) }, uG: { value: 1 }, uT: { value: 0 }, uD: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;uniform vec3 uS;uniform float uG,uT,uD;void main(){vec3 n=normalize(p);float h=n.y;vec3 a=vec3(.565,.687,.775),b=vec3(.105,.29,.56);vec3 c=mix(a,b,pow(clamp(h,0.,1.),.55))*uG;float q=max(0.,dot(n,uS));c=mix(c,vec3(.95,.45,.16),uT*.75*exp(-max(h,0.)*7.)*(.25+.75*pow(q,3.)));c+=uD*(vec3(1.,.85,.6)*(smoothstep(.99985,.99993,q)*3.+pow(q,400.)*.5));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
cielo.renderOrder = -1; scena.add(cielo);

// ---------- zone e quote
const MN = 51, perKm = new Map(), zone = ind.km.map(([x, y], i) => { const q = new Float32Array(MN * MN); let a = 0; for (let k = 0; k < MN * MN; k++) { a = (a + mq[i * MN * MN + k]) << 16 >> 16; q[k] = a / 10; }
  const Z = { i, km: [x, y], X: x * 1000 - E0, Z: -((y + 1) * 1000 - N0), q, det: null, attesa: null, d: 1e9, par: [], tieni: 0, serve: 0 }; perKm.set(x * 10000 + y, Z); return Z; });
ind.z.forEach((z, p) => z >= 0 && zone[z].par.push(p));
const zonaDi = (x, z) => perKm.get(Math.floor((x + E0) / 1000) * 10000 + Math.floor((N0 - z) / 1000));
let PR = null; const quota = (x, z) => (PR?.gruppo.visible ? PR.quota(x, z) : null) ?? quotaT(x, z);
function quotaT(x, z) { const Z = zonaDi(x, z); return !Z ? quotaCtx(x, z) : Z.det ? nelFino(Z.det.fino, x, z) ? quotaFina(Z.det.fino, x, z) : quotaGriglia(Z.det.Q, NZ, 2, Z.X, Z.Z, x, z) : quotaGriglia(Z.q, MN, 20, Z.X, Z.Z, x, z); }
const CN = 521, CP = 50, CX = 2707000 - E0, CZ = -(1112000 - N0);
function quotaCtx(x, z) { const i = Math.round((x - CX) / CP), j = Math.round((z - CZ) / CP); return i < 0 || j < 0 || i >= CN || j >= CN ? 270 : Math.max(270, cq[j * CN + i]); }
const dentro = (x, z) => !!zonaDi(x, z);

// ---------- texture
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
async function ortofoto(n, opz = {}) { // opz: riduzione o ritaglio [x, y] di un quarto dell'immagine
  let f; if (opz.dati) { const b = atob(opz.dati), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); f = new Blob([u], { type: 'image/webp' }); } else { const r = await fetch(`dati/orto/${n}.webp`); if (!r.ok) throw Error(r.status); f = await r.blob(); } const o = { premultiplyAlpha: 'none', ...(opz.lato ? { resizeWidth: opz.lato, resizeHeight: opz.lato, resizeQuality: 'high' } : {}) };
  let b = await createImageBitmap(f, o); if (opz.taglio) { const m = b.width / 2; b = await createImageBitmap(b, opz.taglio[0] * m, opz.taglio[1] * m, m, m, { premultiplyAlpha: 'none' }); }
  const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
// porzione di una texture condivisa
function porzione(t, x, y, k) { const c = t.clone(); c.repeat.set(k, k); c.offset.set(x * k, y * k); c.needsUpdate = true; return c; }

// Le ortofoto da 4096 px arrivano a strisce da un worker: una striscia per fotogramma, senza scatti.
let lavoro = null; try { lavoro = new Worker('orto-worker.js'); } catch { /* senza worker uso il caricamento semplice */ }
const gl = renderer.getContext(), attese = new Map(), coda = [], libere = {}; let idOrto = 0;
if (lavoro) { lavoro.onmessage = ({ data: m }) => { coda.push(m); ridisegna(); };
  lavoro.onerror = () => { lavoro = null; for (const a of attese.values()) ortofoto(a.n, a).then(a.si, a.no); attese.clear(); }; }
const ortofotoGrande = (n, taglio) => !lavoro ? ortofoto(n, { taglio }) : new Promise((si, no) => { const id = ++idOrto; attese.set(id, { si, no, n, taglio }); lavoro.postMessage({ id, taglio, url: new URL(`dati/orto/${n}.webp`, location.href).href }); });
function striscia() {
  const m = coda.shift(); if (!m) return; const a = attese.get(m.id); if (!a) return;
  if (m.errore) { attese.delete(m.id); if (a.t) (libere[a.lato] ??= []).push(a.t); return a.no(Error(m.errore)); }
  if (m.fine) { attese.delete(m.id); const t = new THREE.ExternalTexture(a.t); t.colorSpace = THREE.SRGBColorSpace; t.userData.gl = a.t; t.userData.lato = a.lato; return a.si(t); }
  if (!a.t) { a.lato = m.lato; a.t = libere[m.lato]?.pop(); if (!a.t) { a.t = gl.createTexture(); renderer.state.bindTexture(gl.TEXTURE_2D, a.t); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(m.lato) + 1, gl.SRGB8_ALPHA8, m.lato, m.lato);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, aniso); } }
  renderer.state.bindTexture(gl.TEXTURE_2D, a.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.texSubImage2D(gl.TEXTURE_2D, m.liv, 0, m.y, m.n, m.h, gl.RGBA, gl.UNSIGNED_BYTE, m.d);
}


// ---------- dintorni (50 m)
const tCtx = await ortofoto('contesto');
{ const pos = new Float32Array(CN * CN * 3), uv = new Float32Array(CN * CN * 2), ix = [];
  for (let j = 0, k = 0; j < CN; j++) for (let i = 0; i < CN; i++, k++) { pos.set([CX + i * CP, cq[k], CZ + j * CP], k * 3); uv.set([i / (CN - 1), j / (CN - 1)], k * 2); }
  for (let j = 0; j < CN - 1; j++) for (let i = 0; i < CN - 1; i++) {
    const k = j * CN + i; if (dentro(CX + i * CP + 25, CZ + j * CP + 25) || Math.min(cq[k], cq[k + 1], cq[k + CN], cq[k + CN + 1]) < 0) continue;
    ix.push(k, k + CN, k + 1, k + 1, k + CN, k + CN + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.setAttribute('normal', new THREE.BufferAttribute(normali(cq.map(v => Math.max(270, v)), CN, CP), 4, true));
  scena.add(new THREE.Mesh(g, soleggia(new THREE.MeshLambertMaterial({ map: tCtx }), 'suolo', 1))); }

// ---------- modello leggero di ogni zona: terreno a 20 m ed edifici come blocchi
const gEdi = new THREE.Group(), gCon = new THREE.Group(), gQua = new THREE.Group(), gAlb = new THREE.Group(), gNum = new THREE.Group(); scena.add(gEdi, gCon, gQua, gAlb, gNum);
const risol = new THREE.Vector2(1, 1);
const linea = (col, w, op, off) => { const m = new LineMaterial({ color: col, linewidth: w, transparent: op < 1, opacity: op, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off * 4, fog: true }); m.resolution = risol; return m; };
function segmenti(a, mat) { const g = new LineSegmentsGeometry(); g.setPositions(a instanceof Float32Array ? a : new Float32Array(a)); return new LineSegments2(g, mat); }
const mp = linea(0xffffff, 1.6, .9, -4), ma = linea(0xffffff, 1, .38, -4), mComune = linea(0xe4002b, 4, 1, -8), mSezione = linea(0xff8a94, 2.4, .95, -8), quaSotto = linea(0xff5a6e, 3, .4, -8); quaSotto.depthTest = false;
function limiti(a, gruppo) { a.forEach((s, k) => { if (!s.length) return; const l = segmenti(s, k ? mSezione : mComune); l.renderOrder = 2; gruppo.add(l); if (!k) { const f = new LineSegments2(l.geometry, quaSotto); f.renderOrder = 1; gruppo.add(f); } }); }
{ const B = []; for (let i = 0; i < MN - 1; i++) B.push(i); for (let j = 0; j < MN - 1; j++) B.push(j * MN + MN - 1); for (let i = MN - 1; i > 0; i--) B.push((MN - 1) * MN + i); for (let j = MN - 1; j > 0; j--) B.push(j * MN);
  const ix = [], uv = new Float32Array((MN * MN + B.length) * 2); for (let j = 0, k = 0; j < MN; j++) for (let i = 0; i < MN; i++, k++) { uv[k * 2] = i / (MN - 1); uv[k * 2 + 1] = j / (MN - 1); if (i < MN - 1 && j < MN - 1) ix.push(k, k + MN, k + 1, k + 1, k + MN, k + MN + 1); }
  B.forEach((b, k) => { const q = MN * MN + k, n = (k + 1) % B.length; uv[q * 2] = uv[b * 2]; uv[q * 2 + 1] = uv[b * 2 + 1]; ix.push(b, B[n], q, B[n], MN * MN + n, q); });
  const IX = new THREE.BufferAttribute(new Uint32Array(ix), 1), UV = new THREE.BufferAttribute(uv, 2), cubo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const Z of zone) { const pos = new Float32Array((MN * MN + B.length) * 3); for (let j = 0, k = 0; j < MN; j++) for (let i = 0; i < MN; i++, k++) { pos[k * 3] = Z.X + i * 20; pos[k * 3 + 1] = Z.q[k]; pos[k * 3 + 2] = Z.Z + j * 20; }
    B.forEach((b, k) => { const q = (MN * MN + k) * 3; pos[q] = pos[b * 3]; pos[q + 1] = pos[b * 3 + 1] - 30; pos[q + 2] = pos[b * 3 + 2]; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', UV); g.setIndex(IX); { const n = new Int8Array((MN * MN + B.length) * 4); n.set(normali(Z.q, MN, 20)); B.forEach((b, k) => n.copyWithin((MN * MN + k) * 4, b * 4, b * 4 + 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); } g.computeBoundingSphere();
    const t = porzione(tCtx, Z.km[0] - 2707, 1111 - Z.km[1], 1 / 26);
    Z.suolo = new THREE.Mesh(g, soleggia(new THREE.MeshLambertMaterial({ map: t }), 'suolo', 1)); Z.suolo.receiveShadow = true; scena.add(Z.suolo); Z.cy = g.boundingSphere.center.y;
    const b = med.b[Z.i], n = b.length / 8; Z.blocchi = null; if (n) { const u = { uO: { value: new THREE.Vector2(Z.X, Z.Z) } }, mat = new THREE.MeshLambertMaterial({ map: t });
      mat.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uO;varying float vTop;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(mapTransform*vec3(((instanceMatrix*vec4(position,1.)).xz-uO)/1000.,1.)).xy;vTop=normal.y;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <map_fragment>', '').replace('#include <color_fragment>', 'diffuseColor.rgb=vTop>.5?texture2D(map,vMapUv).rgb:vColor;'); }; soleggia(mat, 'blocchi');
      const M = new THREE.InstancedMesh(cubo, mat, n); for (let i = 0; i < n; i++) { const [x, y, base, h, w, d, a, c] = b.slice(i * 8, i * 8 + 8); M.setMatrixAt(i, m4.compose(p4.set(x / 10, base / 10 - 6, -y / 10), q4.setFromAxisAngle(Y, a / 10 * Math.PI / 180), s4.set(w / 10, h / 10 + 6, d / 10))); const T = TINTE[c]; M.setColorAt(i, col.setRGB(T[0] ** 1.6 * .8, T[1] ** 1.6 * .8, T[2] ** 1.6 * .8)); }
      M.castShadow = M.receiveShadow = true; M.computeBoundingSphere(); gEdi.add(M); Z.blocchi = M; }
    Z.gLim = new THREE.Group(); limiti(ind.cf[Z.i].map(P => { const s = []; for (const p of P) drappeggia(p, 4, 20, (x, z) => quotaGriglia(Z.q, MN, 20, Z.X, Z.Z, x, z), (...v) => s.push(...v)); return s; }), Z.gLim); gQua.add(Z.gLim); } }
// nomi dei quartieri e dei paesi
const gNomi = new THREE.Group(); gQua.add(gNomi);
for (const [n, x, y, c] of ind.nomi) { const cv = document.createElement('canvas'), f = '700 44px "Helvetica Neue",Helvetica,Arial,sans-serif', k = cv.getContext('2d'); k.font = f; cv.width = Math.ceil(k.measureText(n).width) + 24; cv.height = 64; k.font = f; k.textBaseline = 'middle'; k.lineJoin = 'round'; k.lineWidth = 11; k.strokeStyle = '#000b'; k.strokeText(n, 12, 34); k.fillStyle = '#fff'; k.fillText(n, 12, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, transparent: true, depthTest: false, fog: false })); s.position.set(x, quotaT(x, -y) + 45, -y); s.userData = { r: cv.width / 64, c, n }; s.renderOrder = 6; gNomi.add(s); }

// ---------- terreno di dettaglio, riquadri da 500 m
function indici(p) { const a = [];
  for (let j = 0; j < 250; j += p) for (let i = 0; i < 250; i += p) { const k = j * L + i, r = k + p, g = k + p * L; a.push(k, g, r, r, g, g + p); }
  for (let k = 0; k < 1000; k++) { const a0 = BORDO[k], a1 = BORDO[(k + 1) % 1000], b0 = L * L + k, b1 = L * L + (k + 1) % 1000; a.push(a0, a1, b0, a1, b1, b0); }
  return new THREE.BufferAttribute(new Uint32Array(a), 1); }
const fine = indici(1), rado = indici(2), uvT = new THREE.BufferAttribute(new Float32Array((L * L + 1000) * 2), 2);
for (let j = 0, k = 0; j < L; j++) for (let i = 0; i < L; i++, k++) uvT.setXY(k, i / 250, j / 250); BORDO.forEach((b, k) => uvT.setXY(L * L + k, uvT.getX(b), uvT.getY(b)));
const selU = { uSel: { value: null }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uOn: { value: 0 }, uBuco: { value: 1 }, uBa: { value: BUCO.a }, uBr: { value: BUCO.r }, uLotto: { value: null }, uBf: { value: new THREE.Vector4(0, 0, 0, 0) } };
const selCanvas = document.createElement('canvas'); selCanvas.width = selCanvas.height = 1024;
selU.uSel.value = new THREE.CanvasTexture(selCanvas); selU.uSel.value.flipY = false;
// parte: 0 griglia da 2 m (forata dove c'è il riquadro fine), 1 riquadro fine, 2 sistemazione esterna del progetto
const terrenoShader = (parte = 0) => s => { Object.assign(s.uniforms, selU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;uniform sampler2D uSel;uniform vec4 uBox,uBa,uBr,uBf;uniform float uOn,uBuco;uniform sampler2D uLotto;' + (parte < 2 ? 'float lotto(vec2 l){vec2 q=vec2(l.x/52.,1.-l.y/43.);return q.x<0.||q.y<0.||q.x>1.||q.y>1.?0.:textureLod(uLotto,q,0.).a;}' : ''))
      .replace('#include <map_fragment>', 'if(uBuco>.5){vec2 d=vXZ-uBa.xy,l=vec2(dot(d,uBa.zw),dot(d,vec2(-uBa.w,uBa.z)));if(l.x>uBr.x&&l.y>uBr.y&&l.x<uBr.z&&l.y<uBr.w)discard;' + (parte < 2 ? 'if(min(min(lotto(l+vec2(.3,0.)),lotto(l-vec2(.3,0.))),min(lotto(l+vec2(0.,.3)),lotto(l-vec2(0.,.3))))>.5)discard;' : '') + '}' + (parte ? '' : 'if(vXZ.x>uBf.x&&vXZ.y>uBf.y&&vXZ.x<uBf.z&&vXZ.y<uBf.w)discard;') + '\n#include <map_fragment>\nif(uOn>.5){vec2 q=(vXZ-uBox.xy)/uBox.zw;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.02,.05),texture2D(uSel,q).a*.42);}');
    // a sole spento un'ombreggiatura leggera rende leggibili muri e scarpate del riquadro fine
    if (parte === 1) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(uSole<.5){vec2 e=min(vXZ-uBf.xy,uBf.zw-vXZ);float k=clamp(min(e.x,e.y)/12.,0.,1.);vec3 l=normalize((viewMatrix*vec4(.62,.72,.3,0.)).xyz),g=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);outgoingLight*=mix(1.,clamp(dot(normal,l)/dot(g,l),.5,1.2),k*.8);}\n#include <opaque_fragment>'); };

// ---------- materiali degli edifici
const va = new THREE.Vector3(), vb = new THREE.Vector3();
const fac = { uFin: { value: 1 } };
const matMuri = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
matMuri.onBeforeCompile = s => { Object.assign(s.uniforms, fac);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aW;attribute vec4 aF;varying vec3 vW;flat varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW;vF=aF;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;flat varying vec4 vF;uniform float uFin;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float band(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}`)
  .replace('#include <color_fragment>', `
if(uFin>.5){diffuseColor.rgb*=pow(vColor,vec3(1.6));
 float pers=step(3.5,vF.z),tipo=vF.z-pers*4.;
 float fl=vW.z/vF.x,nf=floor(fl),fy=fract(fl),wy=fwidth(fl)+.001;
 diffuseColor.rgb*=mix(.72,1.,smoothstep(-.4,1.6,vW.z));
 if(tipo>.5&&vW.y>2.2&&nf>=0.&&nf<vF.y){
  float n=max(1.,floor(vW.y/(tipo>1.5?2.:3.1))),cw=vW.y/n,uu=vW.x/cw,id=floor(uu),fx=(fract(uu)-.5)*cw,wx=fwidth(vW.x)+.001;
  float fade=1.-smoothstep(.25,.9,max(wx/1.2,wy));
  float ww=tipo>1.5?cw*.46:min(.62+.35*step(.55,fract(vF.w*13.)),cw*.36);
  float y0=tipo>1.5?.34:.28,y1=.79;
  float win=band(fx,-ww,ww,wx*.6)*band(fy,y0,y1,wy*.6);
  float fr=band(fx,-ww-.1,ww+.1,wx*.6)*band(fy,y0-.04,y1+.04,wy*.6);
  float r=h1(vec2(id+vF.w*91.,nf));
  vec3 glass=mix(vec3(.035,.05,.065),vec3(.16,.22,.28),r*r+.25*(fy-y0));
  glass=mix(glass,vec3(.3,.27,.22),step(.82,r));
  glass=mix(glass,vec3(.5),(1.-smoothstep(.02,.02+wx,abs(fx)))*.8);
  vec3 c0=diffuseColor.rgb;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.12,fr);
  if(pers>.5){float s=(band(fx,-ww*2.-.05,-ww,wx*.6)+band(fx,ww,ww*2.+.05,wx*.6))*band(fy,y0,y1,wy*.6);
   vec3 pc=fract(vF.w*37.)<.5?vec3(.055,.11,.075):(fract(vF.w*37.)<.8?vec3(.15,.075,.045):vec3(.22,.21,.2));
   if(cw>ww*4.+.3)diffuseColor.rgb=mix(diffuseColor.rgb,pc,s);}
  diffuseColor.rgb=mix(diffuseColor.rgb,glass,win);
  diffuseColor.rgb=mix(mix(c0,c0*.68,.8),diffuseColor.rgb,fade);
 }}else diffuseColor.rgb*=vec3(.8);`); };
soleggia(matMuri, 'muri');
const attr = (g, n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
const bersagli = [];
// gli edifici in costruzione hanno un tetto neutro: nell'ortofoto 2024 si vede ancora il cantiere
const neutro = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aG;varying float vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vG;').replace('#include <map_fragment>', '#include <map_fragment>\nif(vG>.5)diffuseColor.rgb=vec3(.5);'); };

// ---------- alberi
function chioma(det, tanti) {
  const lobi = tanti ? [[0, .66, 0, .74, .34], [.42, .5, .2, .56, .27], [-.38, .54, .3, .55, .28], [.05, .47, -.46, .56, .26], [-.2, .8, -.12, .46, .2]] : [[0, .62, 0, .95, .38]];
  const ico = new THREE.IcosahedronGeometry(1, det), tr = new THREE.CylinderGeometry(.06, .1, .5, det ? 5 : 3, 1, true).toNonIndexed(), p = [], n = [];
  const a = ico.attributes.position, b = tr.attributes.position, bn = tr.attributes.normal;
  for (const [lx, ly, lz, lr, lh] of lobi) for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + .16 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y * 2.1); p.push(lx + x * k * lr, ly + y * lh * k, lz + z * k * lr); const l = Math.hypot(x, y, z); const ex = lx + x / l * .8, ey = (ly - .55) * 1.2 + y / l * .9, ez = lz + z / l * .8, m = Math.hypot(ex, ey, ez); n.push(ex / m, ey / m, ez / m); }
  for (let i = 0; i < b.count; i++) { p.push(b.getX(i), b.getY(i) + .12, b.getZ(i)); n.push(bn.getX(i), bn.getY(i), bn.getZ(i)); }
  const g = new THREE.BufferGeometry(); attr(g, 'position', p, 3); attr(g, 'normal', n, 3); return g; }
const gVic = chioma(1, true), gMed = chioma(1), gLon = chioma(0);
const matAlb = new THREE.MeshLambertMaterial();
matAlb.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;vWp=(instanceMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp;varying float vY;
float hh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat nn=ns(vWp*1.1)*.6+ns(vWp*3.7)*.4;diffuseColor.rgb*=mix(.6,1.5,nn)*mix(.55,1.12,smoothstep(.25,.9,vY));'); };

soleggia(matAlb, 'alberi');

// ---------- numeri dei mappali: una cifra per istanza, dimensione costante a schermo
const matNum = (() => {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.font = '700 92px "Helvetica Neue",Helvetica,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (let i = 0; i < 10; i++) { const u = i * 102.4 + 51.2; x.lineWidth = 20; x.strokeStyle = '#000'; x.strokeText(i, u, 66); x.fillStyle = '#fff'; x.fillText(i, u, 66); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 1;
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: t }, res: { value: risol }, k: { value: 1 }, sel: { value: -1 }, cm: { value: 60 } },
    vertexShader: `attribute vec3 iA;attribute vec4 iG;attribute float iP;uniform vec2 res;uniform float k,sel;varying vec2 u;varying float al;varying float s;varying float pr;
void main(){u=vec2((iG.y+.5+(position.x)*.78)*.1,(.5+position.y*.92));vec4 c=projectionMatrix*viewMatrix*vec4(iA,1.);float d=c.w,m=clamp(iG.z*11.,80.,700.)*k;s=abs(iP-sel)<.5?1.:0.;pr=iG.w;if(s>.5)m=1e5;
al=1.-smoothstep(m*.8,m,d);float px=(iG.w>.5?21.:16.)*(1.+s*.5);c.xy+=vec2((iG.x+position.x)*px*.52,position.y*px)*2./res*c.w;c.z-=.0006*c.w*0.;gl_Position=al<=0.?vec4(2.,2.,2.,1.):c;}`,
    fragmentShader: 'uniform sampler2D t;varying vec2 u;varying float al,s,pr;void main(){vec4 c=texture2D(t,u);if(c.a<.02)discard;vec3 f=mix(mix(vec3(.82),vec3(1.),pr),vec3(1.,.86,.2),s);gl_FragColor=vec4(c.rgb*f,c.a*al);}' });
})();

const matSel = linea(0xe4002b, 5, 1, -10); let lineaSel = null;

// ---------- zone di dettaglio
let ombreVecchie = true;
let operaio = null; const zAttese = new Map(); let idZona = 0;
try { operaio = new Worker('zona-worker.js', { type: 'module' }); operaio.onmessage = ({ data: m }) => { const a = zAttese.get(m.id); zAttese.delete(m.id); if (a) m.errore ? a.no(Error(m.errore)) : a.si(m.out); };
  operaio.onerror = e => { e.preventDefault?.(); operaio = null; for (const a of zAttese.values()) qui(a).then(a.si, a.no); zAttese.clear(); }; } catch { operaio = null; }
async function qui({ url, p }) { const r = await fetch(url); if (!r.ok) throw Error(r.status); const d = await apriZona(await r.json()); p.numeri = d.m.map(m => p.num[m[0]] ?? ['0', 0, 0, 1, 0]); return (await costruisci(d, p)).out; }
const datiZona = Z => new Promise((si, no) => { const num = {}; for (const p of Z.par) num[p] = [ind.n[p], ind.x[p], ind.y[p], ind.a[p], +lug(p)];
  const a = { si, no, url: new URL(`dati/z/${Z.km[0]}_${Z.km[1]}.json`, location.href).href, p: { salta: SOSTITUITE[Z.km.join('_')], X: Z.X, Z: Z.Z, cf: ind.cf[Z.i], num } }; if (!operaio) return qui(a).then(si, no); const id = ++idZona; zAttese.set(id, a); operaio.postMessage({ id, url: a.url, p: a.p }); });
const riquadri = [];
function prendi(Z) { Z.tieni = performance.now() + 15000; if (Z.det) return Promise.resolve(Z.det);
  return Z.attesa ??= (ind.unito ? datiZona(Z).then(async d => [d, await ortofoto('', { dati: d.lo })]) : Promise.all([datiZona(Z), ortofoto(`lo/${Z.km[0]}_${Z.km[1]}`)])).then(([d, t]) => monta(Z, d, [0, 1, 2, 3].map(q => porzione(t, q & 1, q >> 1, .5)))).finally(() => { Z.attesa = null; }); }
function monta(Z, d, lo) { const D = Z.det = { Q: d.Q, fino: d.fino, mFino: null, e: d.e, rx: d.rx, g: d.g, m: new Map(d.m.map(m => [m[0], { egrid: m[1], g: m[3], ed: m[4], rg: m[5] }])), alb: d.boschi.map(b => b.r), boschi: [], lotto: [], riq: [], con: new THREE.Group(), edi: new THREE.Group(), alberi: new THREE.Group(), lim: new THREE.Group(), num: null, mesh: [] };
  D.e.forEach((b, i) => { b.zi = Z.i; b.i = i; });
  d.terreno.forEach((pos, q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', uvT); g.setAttribute('normal', new THREE.BufferAttribute(d.nor[q], 4, true)); g.setIndex(rado); g.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({ map: lo[q] }); mat.onBeforeCompile = terrenoShader(); soleggia(mat, 'terreno', 1); const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scena.add(mesh);
    const R = { km: `${Z.km[0]}_${Z.km[1]}`, q, n: `${2 * Z.km[0] + (q & 1)}_${2 * Z.km[1] + 1 - (q >> 1)}`, g, mat, mesh, cx: Z.X + (q & 1) * 500 + 250, cz: Z.Z + (q >> 1) * 500 + 250, tetti: null, lo: lo[q], hi: null, stato: 0, d: 1e9 }, o = d.corpi[q];
    const agg = (g, mat, b) => { g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.userData = { b, D }; m.castShadow = m.receiveShadow = true; D.edi.add(m); D.mesh.push(m); bersagli.push(m); };
    if (o.tp.length) { const g = new THREE.BufferGeometry(); attr(g, 'position', o.tp, 3); attr(g, 'normal', o.tn, 3); attr(g, 'uv', o.tu, 2); attr(g, 'aG', o.tg, 1); R.tetti = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: lo[q] }); R.tetti.onBeforeCompile = neutro; soleggia(R.tetti, 'tetti', 2); agg(g, R.tetti, o.tb); }
    if (o.mp.length) { const g = new THREE.BufferGeometry(); attr(g, 'position', o.mp, 3); attr(g, 'normal', o.mn, 3); attr(g, 'aW', o.mw, 3); attr(g, 'aF', o.mf, 4); attr(g, 'color', o.mc, 3); agg(g, matMuri, o.mb); }
    const f = D.fino; if (f && f.x >= R.cx - 250 && f.x + f.l <= R.cx + 250 && f.z >= R.cz - 250 && f.z + f.l <= R.cz + 250) R.fino = D.mFino = montaFino(f, R);
    D.riq.push(R); riquadri.push(R); });
  const bosco = (b, dove) => { const n = b.r.length / 3, A = new THREE.InstancedMesh(gLon, matAlb, n); A.instanceMatrix = new THREE.InstancedBufferAttribute(b.m, 16); A.instanceColor = new THREE.InstancedBufferAttribute(b.c, 3); A.userData.n = n; A.geometry = gVic; A.castShadow = A.receiveShadow = true; A.computeBoundingSphere(); dove.add(A); D.boschi.push(A); };
  for (const b of d.boschi) bosco(b, D.alberi); if (d.lotto) { for (const b of d.lotto) bosco(b, gPrima); }
  d.linee.forEach((a, k) => a.length && D.con.add(segmenti(a, k ? ma : mp))); limiti(d.limiti, D.lim);
  if (d.num.I.length) { const g = new THREE.InstancedBufferGeometry(); g.index = quadro.index; g.setAttribute('position', quadro.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(d.num.A, 3)); g.setAttribute('iG', new THREE.InstancedBufferAttribute(d.num.N, 4)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(d.num.I, 1)); g.instanceCount = d.num.I.length; D.num = new THREE.Mesh(g, matNum); D.num.frustumCulled = false; D.num.renderOrder = 5; gNum.add(D.num); }
  gEdi.add(D.edi); gAlb.add(D.alberi); gCon.add(D.con); gQua.add(D.lim); Z.suolo.visible = Z.gLim.visible = false; if (Z.blocchi) Z.blocchi.visible = false; ombreVecchie = true; ultimoLiv = 0; ridisegna(); return D; }
// riquadro a 0,5 m: stessa foto e stesse coordinate immagine del riquadro da 500 m che lo contiene
function montaFino(f, R) { const n = f.n, B = []; for (let i = 0; i < n - 1; i++) B.push(i); for (let j = 0; j < n - 1; j++) B.push(j * n + n - 1); for (let i = n - 1; i > 0; i--) B.push((n - 1) * n + i); for (let j = n - 1; j > 0; j--) B.push(j * n);
  const V = n * n + B.length, pos = new Float32Array(V * 3), uv = new Float32Array(V * 2), nn = new Int8Array(V * 4); nn.set(f.nor); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const x = f.x + i * f.p, z = f.z + j * f.p; pos[k * 3] = x; pos[k * 3 + 1] = f.Q[k]; pos[k * 3 + 2] = z; uv[k * 2] = (x - R.cx) / 500 + .5; uv[k * 2 + 1] = (z - R.cz) / 500 + .5; }
  B.forEach((b, k) => { const q = n * n + k; pos[q * 3] = pos[b * 3]; pos[q * 3 + 1] = pos[b * 3 + 1] - 1.5; pos[q * 3 + 2] = pos[b * 3 + 2]; uv[q * 2] = uv[b * 2]; uv[q * 2 + 1] = uv[b * 2 + 1]; nn.copyWithin(q * 4, b * 4, b * 4 + 3); });
  const maglia = p => { const a = []; for (let j = 0; j < n - 1; j += p) for (let i = 0; i < n - 1; i += p) { const k = j * n + i; a.push(k, k + p * n, k + p, k + p, k + p * n, k + p * n + p); } for (let k = 0; k < B.length; k++) { const m = (k + 1) % B.length; a.push(B[k], B[m], n * n + k, B[m], n * n + m, n * n + k); } return new THREE.BufferAttribute(new Uint32Array(a), 1); };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); const ix = { fine: maglia(1), rada: maglia(mobile ? 4 : 2) }; if (mobile) ix.fine = maglia(2); g.setIndex(ix.rada); g.computeBoundingSphere();
  const mat = new THREE.MeshLambertMaterial({ map: R.mat.map }); mat.onBeforeCompile = terrenoShader(1); soleggia(mat, 'fino', 1); const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = mesh.castShadow = true; scena.add(mesh); selU.uBf.value.set(f.x, f.z, f.x + f.l, f.z + f.l); return { mesh, mat, g, ix }; }
function smonta(Z) { const D = Z.det; Z.det = null; for (const R of D.riq) { togliHi(R); R.lo.dispose(); scena.remove(R.mesh); R.g.deleteAttribute('uv'); R.g.setIndex(null); R.g.dispose(); R.mat.dispose(); R.tetti?.dispose(); R.morto = true; riquadri.splice(riquadri.indexOf(R), 1); }
  for (const m of D.mesh) { bersagli.splice(bersagli.indexOf(m), 1); m.geometry.dispose(); } for (const A of D.boschi) A.dispose(); for (const g of [D.con, D.lim]) for (const l of g.children) l.geometry.dispose(); if (D.num) { gNum.remove(D.num); D.num.geometry.index = null; D.num.geometry.deleteAttribute('position'); D.num.geometry.dispose(); }
  gEdi.remove(D.edi); gAlb.remove(D.alberi); gCon.remove(D.con); gQua.remove(D.lim); Z.suolo.visible = Z.gLim.visible = true; if (Z.blocchi) Z.blocchi.visible = true; ridisegna(); }
const quadro = new THREE.PlaneGeometry(1, 1), gPrima = new THREE.Group(); gPrima.visible = false; scena.add(gPrima); // alberi oggi sul mappale 488

// ---------- progetto sul mappale 488: la sua zona resta sempre in memoria
let ultimoLiv = 0; const P488 = ind.n.findIndex((n, p) => n === '488' && SQ[ind.s[p]] === QUI), Z488 = zone[ind.z[P488]]; $('barra').style.width = '80%'; $('stato').textContent = 'Carico Pregassona…'; await prendi(Z488);
PR = creaProgetto({ quotaT, anello: Z488.det.m.get(P488).g[0][0], sole: dirSole }); scena.add(PR.gruppo); bersagli.push(PR.volume); selU.uLotto.value = PR.sito.material.map; PR.sito.material.onBeforeCompile = terrenoShader(2); soleggia(PR.sito.material, 'sito', 1); PR.sito.receiveShadow = true; PR.verde(gVic, matAlb);
PR.gruppo.traverse(m => { if (m.isMesh && m !== PR.sito && m !== PR.ombra && m !== PR.volume) { m.receiveShadow = true; m.castShadow = !m.material.transparent; if (m.material.isMeshLambertMaterial && m.material !== matAlb) soleggia(m.material, 'lambert'); } });
// sei palazzine vicine al progetto, modellate in dettaglio
const PAL = creaPalazzine(); for (const m of PAL) { m.userData.D = Z488.det; soleggia(m.material, 'lambert'); m.receiveShadow = true; m.castShadow = m.name !== 'sbarre'; if (m.name === 'sbarre') m.renderOrder = 2; else bersagli.push(m); gEdi.add(m); }

let volo = null, piedi = false, yaw = 0, pitch = 0, meta = null;

// ---------- livelli di dettaglio
function applica(R, t) { for (const m of [R.mat, R.tetti, R.fino?.mat]) if (m) m.map = t; ridisegna(); }
function togliHi(R) { if (!R.hi) return; const u = R.hi.userData; if (u.gl) (libere[u.lato] ??= []).push(u.gl); else R.hi.dispose(); R.hi = null; R.stato = 0; }
let inCorso = 0, zInCorso = 0, mInCorso = 0; const fogli = []; const dist = (Z, p, m) => Math.hypot(Math.max(0, Math.abs(p.x - Z.X - 500) - 500), Math.max(0, Math.abs(p.z - Z.Z - 500) - 500), Math.max(0, p.y - Z.cy) * .8);
function livelli() {
  const p = cam.position, meta = volo?.p ?? p, ora = performance.now(); let attese = false;
  for (const Z of zone) { Z.d = dist(Z, meta); Z.dv = dist(Z, p); }
  const ord = [...zone].sort((a, b) => a.d - b.d), vuole = new Set(ord.filter(Z => Z.d < RAGGIO).slice(0, MAXZONE)); vuole.add(Z488);
  for (const Z of zone) if (Z.det && !vuole.has(Z) && ora > Z.tieni && Z.dv > RAGGIO + 500) smonta(Z);
  for (const Z of vuole) if (!Z.det && !Z.attesa && zInCorso < 2 && !(Z.errori > 2)) { zInCorso++; prendi(Z).catch(e => { console.error(e); Z.errori = (Z.errori ?? 0) + 1; }).finally(() => { zInCorso--; ultimoLiv = 0; ridisegna(); }); Z.tieni = 0; }
  // foto a 2 m per pixel del modello leggero: quattro fogli da 36 zone
  for (const Z of ord) { const f = Z.i / 36 | 0; if (Z.d < (mobile ? 4500 : LONTANO) && !fogli[f] && mInCorso < 1) { fogli[f] = 1; mInCorso++; ortofoto(`me_${f}`, mobile ? { lato: 1536 } : {}).then(t => { for (const z of zone) if ((z.i / 36 | 0) === f) { const c = z.i % 36, p = porzione(t, c % 6, c / 6 | 0, 1 / 6); for (const m of [z.suolo, z.blocchi]) if (m) m.material.map = p; } }).catch(() => {}).finally(() => { mInCorso--; ultimoLiv = 0; ridisegna(); }); } }
  for (const R of riquadri) { const dx = Math.max(0, Math.abs(p.x - R.cx) - 250), dz = Math.max(0, Math.abs(p.z - R.cz) - 250); R.d = Math.hypot(dx, dz, Math.max(0, p.y - R.g.boundingSphere.center.y) * .8); R.g.setIndex(R.d < (mobile ? 350 : 650) ? fine : rado); if (R.fino) R.fino.g.setIndex(R.d < (mobile ? 250 : 450) ? R.fino.ix.fine : R.fino.ix.rada); }
  for (const Z of zone) if (Z.det) { Z.det.con.visible = Z.dv < (mobile ? 700 : 1400); if (Z.det.num) Z.det.num.visible = Z.dv < 800;
    for (const A of Z.det.boschi) { const d = A.boundingSphere.center.distanceTo(p) - A.boundingSphere.radius; A.geometry = d < (mobile ? 40 : 90) ? gVic : d < (mobile ? 250 : 550) ? gMed : gLon; A.count = Math.max(1, Math.round(A.userData.n * (d < 700 ? 1 : d < 1200 ? .7 : .45) * (mobile ? .6 : 1))); } }
  const vicini = riquadri.filter(R => R.d < 650).sort((a, b) => a.d - b.d).slice(0, MAXHI);
  for (const R of riquadri) if (R.hi && !vicini.includes(R) && (R.d > 800 || riquadri.filter(q => q.hi).length > MAXHI)) { applica(R, R.lo); togliHi(R); }
  for (const R of vicini) if (R.stato === 0 && inCorso < 1 && !volo) { R.stato = 1; inCorso++; (!ind.hi || ind.hi.includes(R.n) ? ortofotoGrande(`hi/${R.n}`) : ind.hk.includes(R.km) ? ortofotoGrande(`hk/${R.km}`, [R.q & 1, R.q >> 1]) : Promise.reject()).then(t => { R.hi = t; if (R.morto) return togliHi(R); R.stato = 2; applica(R, t); }).catch(() => { R.stato = 3; }).finally(() => { inCorso--; ultimoLiv = 0; ridisegna(); }); }
  for (const s of gNomi.children) { const d = s.position.distanceTo(p), { c, n } = s.userData, max = c > 900 ? 22000 : c > 400 ? 13000 : 7000; s.material.opacity = Math.min(1, Math.max(0, (d - 500) / 500), Math.max(0, (max - d) / 1500)); s.visible = !piedi && s.material.opacity > .02; }
  nomiLiberi();
}
// i nomi che si sovrappongono si nascondono, a vantaggio dei luoghi più grandi
function nomiLiberi() { const presi = []; cam.updateMatrixWorld(); for (const s of [...gNomi.children].sort((a, b) => b.userData.c - a.userData.c)) { if (!s.visible) continue; va.copy(s.position).project(cam); const x = va.x * innerWidth / 2, y = va.y * innerHeight / 2, w = s.userData.px * s.userData.r / 2; if (va.z > 1 || presi.some(q => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 24)) { s.visible = false; continue; } presi.push([x, y, w]); } }

// ---------- navigazione
const ctl = new MapControls(cam, renderer.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: .09, maxPolarAngle: 1.5, minDistance: 12, maxDistance: LONTANO, zoomToCursor: true, zoomSpeed: 1.2 });
ctl.addEventListener('change', ridisegna);
const CASA = { t: [-900, 300], d: 10500, az: 16, inc: 56 }, INIZIO = { t: [-1134, 704], d: 165, az: 140, inc: 60 };

function posa({ t, d, az, inc }) { // az: direzione di sguardo in gradi da nord
  const y = quota(t[0], t[1]), a = az * Math.PI / 180, i = inc * Math.PI / 180;
  const x = t[0] - Math.sin(a) * Math.sin(i) * d, z = t[1] + Math.cos(a) * Math.sin(i) * d; // sui pendii resto sopra le chiome
  return { t: new THREE.Vector3(t[0], y, t[1]), p: new THREE.Vector3(x, Math.max(y + Math.cos(i) * d, d > 100 ? quota(x, z) + Math.min(75, d * .5) : -1e9), z) }; }
function vola(o, subito) { if (piedi) cammina(false); const a = posa(o); if (subito || calmo) { cam.position.copy(a.p); ctl.target.copy(a.t); ctl.update(); ridisegna(); return; }
  const dist = cam.position.distanceTo(a.p); volo = { p0: cam.position.clone(), t0: ctl.target.clone(), ...a, t1: performance.now(), dur: Math.min(3600, 700 + dist * .9), su: dist < 2000 ? Math.min(260, dist * .12) : Math.min(2200, dist * .22) }; ctl.enabled = false; ridisegna(); }
const azimut = () => { cam.getWorldDirection(va); return Math.atan2(va.x, -va.z) * 180 / Math.PI; };
const AIUTO = mobile ? { v: 'Un dito per spostarti, due per ruotare e ingrandire. Tocca un edificio per i dati.', p: 'Trascina per guardarti attorno. Tocca il suolo per andare lì.' }
  : { v: 'Trascina per spostarti. Trackpad: due dita per ruotare e inclinare, pizzica per lo zoom. Mouse: tasto destro e rotella.', p: 'W A S D per camminare, Maiusc per correre, trascina per guardare. Esc per uscire.' };
let tAiuto; const aiuto = t => { $('aiuto').textContent = t; $('aiuto').classList.remove('via'); clearTimeout(tAiuto); tAiuto = setTimeout(() => $('aiuto').classList.add('via'), 7000); };
function cammina(si) { if (si && dentro(ctl.target.x, ctl.target.z)) { const Z = zonaDi(ctl.target.x, ctl.target.z); if (!Z.det) { aiuto('Carico questa zona…'); return prendi(Z).then(() => cammina(true), () => aiuto('Non riesco a caricare questa zona.')); } }
  piedi = si; meta = null; $('piedi').setAttribute('aria-pressed', si); volo = null; ctl.enabled = !si;  cam.fov = si ? 65 : 50; cam.updateProjectionMatrix();
  if (si) { const a = azimut() * Math.PI / 180; yaw = a; pitch = 0; let { x, z } = ctl.target; // parto dal punto libero da edifici più vicino
    if (!dentro(x, z)) { x = INIZIO.t[0]; z = INIZIO.t[1]; }
    let voto = -1, dove = null, verso = a; const R0 = 14;
    for (let r = 0; r < 90 && voto < 6; r += 6) for (let k = 0; k < (r ? R0 : 1); k++) { const X = x + r * Math.cos(k * 2 * Math.PI / R0), Z = z + r * Math.sin(k * 2 * Math.PI / R0);
      if (!dentro(X, Z) || !libero(X, Z) || Math.hypot(quota(X + 3, Z) - quota(X - 3, Z), quota(X, Z + 3) - quota(X, Z - 3)) > 1.6 || inAlbero(X, Z)) continue;
      const y = quota(X, Z) + 1.7; let min = 60, max = 0, mv = a; for (let j = 0; j < 16; j++) { const g = j * Math.PI / 8, D = new THREE.Vector3(Math.sin(g), 0, -Math.cos(g)); raggio.set(new THREE.Vector3(X, y, Z), D); raggio.far = 120; let d = raggio.intersectObjects(bersagli, false)[0]?.distance ?? 120; raggio.far = Infinity;
        for (let q = 4; q < d; q += 4) if (quota(X + D.x * q, Z + D.z * q) > y + .3 || inAlbero(X + D.x * q, Z + D.z * q)) d = q; min = Math.min(min, d); if (d > max) { max = d; mv = g; } }
      const v = Math.min(min, 6) + Math.min(max, 60) / 1000; if (v > voto) { voto = v; dove = [X, Z]; verso = mv; } }
    if (dove) { [x, z] = dove; yaw = verso; }
    cam.position.set(x, quota(x, z) + 1.7, z); aiuto(AIUTO.p); $('vista').focus({ preventScroll: true }); }
  else { cam.getWorldDirection(va); const x = cam.position.x, z = cam.position.z; posaDa(x, z); aiuto(AIUTO.v); }
  ridisegna(); }
function posaDa(x, z) { const o = posa({ t: [x, z], d: 220, az: yaw * 180 / Math.PI, inc: 60 }); cam.position.copy(o.p); ctl.target.copy(o.t); ctl.update(); }
const raggio = new THREE.Raycaster();
const avanza = m => { meta = { x: cam.position.x + Math.sin(yaw) * m, z: cam.position.z - Math.cos(yaw) * m }; ridisegna(); };
function inAlbero(x, z) { const D = zonaDi(x, z)?.det; if (!D) return false; for (const r of D.alb) for (let i = 0; i < r.length; i += 3) if (Math.abs(r[i] - x) < r[i + 2] && Math.abs(r[i + 1] - z) < r[i + 2]) return true; return false; }
function libero(x, z) { raggio.set(va.set(x, 1500, z), vb.set(0, -1, 0)); raggio.far = Infinity; return !raggio.intersectObjects(bersagli, false).length; }
const tasti = new Set(); const scrive = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox';
addEventListener('keydown', e => { if (e.key === 'Escape') { if (piedi) cammina(false); else chiudi(); return; } if (scrive() || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '-'].includes(k)) { if (k.startsWith('arrow')) e.preventDefault(); tasti.add(k); volo = null; if (!piedi) ctl.enabled = true; ridisegna(); } if (e.key === 'Shift') tasti.add('shift'); });
addEventListener('keyup', e => tasti.delete(e.key.toLowerCase())); addEventListener('blur', () => tasti.clear());
function muovi(dt) {
  const f = (tasti.has('w') || tasti.has('arrowup')) - (tasti.has('s') || tasti.has('arrowdown')), l = (tasti.has('d') || tasti.has('arrowright')) - (tasti.has('a') || tasti.has('arrowleft')), r = tasti.has('e') - tasti.has('q');
  if (piedi) { if (r) yaw += r * dt * 1.4;
    let dx = 0, dz = 0; const v = (tasti.has('shift') ? 16 : 5) * dt;
    if (f || l) { meta = null; dx = (Math.sin(yaw) * f + Math.cos(yaw) * l) * v; dz = (-Math.cos(yaw) * f + Math.sin(yaw) * l) * v; }
    else if (meta) { const X = meta.x - cam.position.x, Z = meta.z - cam.position.z, D = Math.hypot(X, Z), s = Math.min(D, Math.max(8, D * 1.6) * dt); if (D < .3) meta = null; else { dx = X / D * s; dz = Z / D * s; } }
    if (dx || dz) { let x = cam.position.x + dx, z = cam.position.z + dz;
      if (!meta) { const D = Math.hypot(dx, dz); raggio.set(cam.position, vb.set(dx / D, 0, dz / D)); raggio.far = D + .6; if (gEdi.visible && raggio.intersectObjects(bersagli, false).length) { x = cam.position.x; z = cam.position.z; } raggio.far = Infinity; }
      if (zonaDi(x, z)?.det) { cam.position.x = x; cam.position.z = z; } else meta = null; ridisegna(); }
    const y = quota(cam.position.x, cam.position.z) + 1.7; cam.position.y += (y - cam.position.y) * Math.min(1, dt * 12); if (Math.abs(y - cam.position.y) > .01) ridisegna();
    cam.rotation.set(pitch, -yaw, 0, 'YXZ'); if (r) ridisegna(); return; }
  if (f || l || r) { const D = cam.position.distanceTo(ctl.target), v = Math.max(15, D * .7) * dt * (tasti.has('shift') ? 2.5 : 1), a = azimut() * Math.PI / 180, dx = (Math.sin(a) * f + Math.cos(a) * l) * v, dz = (-Math.cos(a) * f + Math.sin(a) * l) * v;
    cam.position.x += dx; cam.position.z += dz; ctl.target.x += dx; ctl.target.z += dz; if (r) ruota(r * dt * 1.2); ridisegna(); }
  if (tasti.has('+')) zoom(1 - dt * 1.2); if (tasti.has('-')) zoom(1 + dt * 1.2);
}
function ruota(a) { const o = va.copy(cam.position).sub(ctl.target), c = Math.cos(a), s = Math.sin(a); cam.position.set(ctl.target.x + o.x * c - o.z * s, cam.position.y, ctl.target.z + o.x * s + o.z * c); }
function zoom(k) { va.copy(cam.position).sub(ctl.target); const d = Math.min(LONTANO, Math.max(12, va.length() * k)); cam.position.copy(ctl.target).add(va.setLength(d)); ridisegna(); }

// ---------- selezione
let sel = { b: null, p: null }, meshSel = null;
function evidenzia(e, p) {
  if (meshSel) { scena.remove(meshSel); meshSel.geometry.dispose(); meshSel = null; } if (lineaSel) { scena.remove(lineaSel); lineaSel.geometry.dispose(); lineaSel = null; } selU.uOn.value = 0; matNum.uniforms.sel.value = p ?? -1; sel = { b: e, p };
  if (e) { const a = [], metti = (b, I) => { for (const k of I) a.push(e.x + b.v[k * 3] / 100, b.v[k * 3 + 2] / 100, e.z - b.v[k * 3 + 1] / 100); }; metti(e, e.r); if (e.zi === Z488.i && SOSTITUITE[Z488.km.join('_')].includes(e.i)) { for (const m of PAL) if (['intonaco', 'cemento'].includes(m.name)) { const q = m.geometry.attributes.position.array; m.userData.b.forEach((i, t) => { if (i === e.i) for (let k = t * 9; k < t * 9 + 9; k++) a.push(q[k]); }); } } else metti(e, e.w); for (const Z of zone) if (Z.det) for (const [z, i, b] of Z.det.rx) if (z === e.zi && i === e.i) metti(b, b.r); const g = new THREE.BufferGeometry(); attr(g, 'position', a, 3); g.computeVertexNormals();
    meshSel = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xff2038, transparent: true, opacity: .55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false })); scena.add(meshSel); }
  const m = p != null && zone[ind.z[p]].det?.m.get(p); if (m) { const s = []; let a = 1e9, c = 1e9, d = -1e9, f = -1e9;
    for (const pol of m.g) for (const an of pol) { drappeggia(an, .6, 2, quota, (...q) => s.push(...q)); for (let i = 0; i < an.length; i += 2) { a = Math.min(a, an[i] / 10); d = Math.max(d, an[i] / 10); c = Math.min(c, -an[i + 1] / 10); f = Math.max(f, -an[i + 1] / 10); } }
    if (s.length) { lineaSel = segmenti(s, matSel); lineaSel.renderOrder = 3; scena.add(lineaSel); }
    const w = d - a, h = f - c, x = selCanvas.getContext('2d'); x.clearRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.beginPath();
    for (const pol of m.g) for (const an of pol) { for (let i = 0; i < an.length; i += 2) x[i ? 'lineTo' : 'moveTo']((an[i] / 10 - a) / w * 1024, (-an[i + 1] / 10 - c) / h * 1024); x.closePath(); } x.fill('evenodd');
    selU.uSel.value.needsUpdate = true; selU.uBox.value.set(a, c, w, h); selU.uOn.value = 1; }
  ridisegna();
}
function suolo(ray) { let t = 0; const o = ray.origin, d = ray.direction; for (let i = 0; i < 900 && t < 40000; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = y - quota(x, z);
    if (h < .05) { let a = Math.max(0, t - 320), b = t; for (let k = 0; k < 24; k++) { const c = (a + b) / 2; o.y + d.y * c < quota(o.x + d.x * c, o.z + d.z * c) ? b = c : a = c; } return { t: b, x: o.x + d.x * b, z: o.z + d.z * b }; } t += Math.min(300, Math.max(.4, h * .45)); } return null; }
function tocca(px, py) {
  const w = innerWidth, h = innerHeight; raggio.setFromCamera(new THREE.Vector2(px / w * 2 - 1, 1 - py / h * 2), cam); raggio.far = Infinity;
  const s = suolo(raggio.ray), hit = gEdi.visible ? raggio.intersectObjects(bersagli, false)[0] : null;
  if (hit && hit.distance <= (s?.t ?? 1e9) + 1) return hit.object.userData.progetto ? mostraProgetto() : toccaEdificio(hit.object.userData, hit.faceIndex);
  if (!s) return; if (piedi) { if (dentro(s.x, s.z)) { meta = s; ridisegna(); } return; }
  chiudi(); // il suolo non è selezionabile: i mappali si aprono dalla ricerca o dalla scheda di un edificio
}

function toccaEdificio({ b, D }, f) { const i = b[f]; if (i >= 0) return mostraEdificio(D.e[i]); const [z, k] = D.rx[-1 - i]; return prendi(zone[z]).then(d => mostraEdificio(d.e[k])); }

// ---------- scheda
const REA = b => zone[b.zi].det?.g[b.e]; let giro = 0; // giro: scarta le risposte di una richiesta superata
const el = (t, p = {}, ...f) => { const e = Object.assign(document.createElement(t), p); e.append(...f.filter(x => x != null)); return e; };
const num = (n, d = 0) => n.toLocaleString('it-CH', { maximumFractionDigits: d });
const cod = c => COD[c] ?? null, sez = p => SEZ[SQ[ind.s[p]]] ?? SQ[ind.s[p]];
function righe(l) { return el('dl', {}, ...l.filter(r => r[1] != null && r[1] !== '').flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])); }
function apri(...f) { const i = $('info'); i.replaceChildren(el('button', { id: 'chiudi', textContent: '×', ariaLabel: 'Chiudi', onclick: chiudi }), ...f.filter(Boolean)); i.hidden = false; i.scrollTop = 0; }
function chiudi() { giro++; $('info').hidden = true; evidenzia(null, null); }
const geo = (x, n) => el('a', { target: '_blank', rel: 'noopener', textContent: 'Apri in map.geo.admin.ch', href: `https://map.geo.admin.ch/#/map?lang=it&center=${(E0 + x).toFixed(1)},${(N0 + n).toFixed(1)}&z=11&topic=ech&bgLayer=ch.swisstopo.swissimage&layers=ch.kantone.cadastralwebmap-farbe;ch.bfs.gebaeude_wohnungs_register` });
const TIPI = { 'Gebaeude Einzelhaus': 'Edificio', Hochhaus: 'Edificio alto', 'Im Bau': 'In costruzione', 'Mauer gross': 'Grande muro', Treibhaus: 'Serra', 'Sakrales Gebaeude': 'Edificio sacro', Kapelle: 'Cappella', 'Sakraler Turm': 'Campanile', 'Unterirdisches Gebaeude': 'Edificio sotterraneo', Flugdach: 'Tettoia' };
const TIPO = b => TIPI[b.t] ?? 'Edificio';
const nomeEd = (g, b) => g?.ad?.[0] || g?.gbez || (b ? TIPO(b) : 'Edificio');
const bottoneMappale = p => el('button', { className: 'mapp', onclick: () => mostraMappale(p) }, el('span', { textContent: 'Mappale' }), el('b', { textContent: ind.n[p] }), el('span', { textContent: sez(p) }));
function datiREA(g, e) { const c = [cod(g.gwaerzh1), cod(g.genh1)].filter(Boolean).join(', '), w = [cod(g.gwaerzw1), cod(g.genw1)].filter(Boolean).join(', ');
  return righe([['EGID', e], ['Numero edificio', g.gebnr], ['Nome', g.gbez], ['Stato', cod(g.gstat)], ['Categoria', cod(g.gkat)], ['Classe', cod(g.gklas)], ['Anno', g.gbauj ?? cod(g.gbaup)], ['Piani', g.gastw], ['Abitazioni', g.ganzwhg], ['Superficie', g.garea && num(g.garea) + ' m²'], ['Volume', g.gvol && num(g.gvol) + ' m³'], ['Superficie energetica', g.gebf && num(g.gebf) + ' m²'], ['Riscaldamento', c], ['Acqua calda', w]]); }
function mostraEdificio(b) { giro++; const g = REA(b); evidenzia(b, b.p);
  apri(el('h2', { textContent: nomeEd(g, b) }), el('p', { textContent: g ? [g.ad.slice(1).join(', '), g.np].filter(Boolean).join(' · ') : 'Senza scheda nel Registro edifici' }), b.p != null && bottoneMappale(b.p),
    g && el('h3', { textContent: 'Registro edifici (REA)' }), g && datiREA(g, b.e), el('h3', { textContent: 'Modello swissBUILDINGS3D' }),
    righe([['Tipo', TIPO(b)], !g && ['EGID', b.e], ['Altezza', b.h && num(b.h, 1) + ' m'], ['Quota del terreno', b.gx && num(b.gx, 1) + ' m s.l.m.'], ['Quota del colmo', b.dx && num(b.dx, 1) + ' m s.l.m.'], ['Impronta al suolo', b.a && num(b.a) + ' m²'], ['Rilievo', b.y]].filter(Boolean)), b.zi === Z488.i && SOSTITUITE[Z488.km.join('_')].includes(b.i) && el('p', { className: 'nota', textContent: 'Palazzina modellata in dettaglio: volumi, piani e balconi dal rilievo laser swisstopo. Colori, infissi, tende e facciate poco visibili nel rilievo sono indicativi.' }), geo(b.x, -b.z)); }
function mostraRegistro(g, e) { giro++; evidenzia(null, g.p);
  apri(el('h2', { textContent: nomeEd(g) }), el('p', { textContent: g.np + ' · presente nel registro, non nel modello 3D' }), g.p != null && bottoneMappale(g.p), el('h3', { textContent: 'Registro edifici (REA)' }), datiREA(g, e), g.x && geo(...g.x)); }
function mostraProgetto() { giro++; evidenzia(null, P488); selU.uOn.value = 0; const m = (n, d = 2) => n.toLocaleString('it-CH', { minimumFractionDigits: d });
  apri(el('h2', { textContent: 'Residenza Pregassona' }), el('p', { textContent: 'In progetto · piano terra + 6 piani' }), el('img', { className: 'rend', src: 'dati/progetto/render.jpg', alt: 'Rendering della palazzina con terrazze in calcestruzzo e ringhiere nere' }), bottoneMappale(P488), el('h3', { textContent: 'Dati del progetto' }),
    righe([['Piani', `${PROGETTO.piani} (PT + ${PROGETTO.piani - 1})`], ['Altezza di piano', m(PROGETTO.H) + ' m'], ['Altezza totale', m(PROGETTO.H * PROGETTO.piani) + ' m'], ['Ingombro', '24.00 × 25.34 m, terrazze comprese'], ['Posizione', 'filo ovest sulla linea di costruzione, a 8.00 m dal confine'], ['Appartamenti', 35], ['Posteggi', 35], ['Cantine', 32], ['Superficie utile lorda', '3’097.29 m²'], ['Occupazione', '608.12 m² (0.29)'], ['Area verde', '1’094.67 m² (54%)'], ['Zona', 'Residenziale R7'], ['Progetto', 'Arkigroup SA, 24.11.2026']]),
    el('p', { className: 'nota', textContent: 'Quota del piano terra stimata dal terreno esistente. Siepi, alberi e vasi sono illustrativi.' })); }
async function mostraMappale(p) { const mio = ++giro, x = ind.x[p], n = ind.y[p], base = () => [el('h2', { textContent: 'Mappale ' + ind.n[p] }), el('p', { textContent: (lug(p) ? 'Lugano, sezione ' : 'Comune o sezione: ') + sez(p) })];
  const Z = zone[ind.z[p]]; if (!Z.det) { evidenzia(null, p); apri(...base(), el('p', { textContent: 'Carico i dati del mappale…' })); }
  let m, ed, rg; try { m = (await prendi(Z)).m.get(p); ed = await Promise.all(m.ed.map(async ([z, i]) => (await prendi(zone[z])).e[i])); rg = await Promise.all(m.rg.map(async ([z, e]) => [(await prendi(zone[z])).g[e], e])); }
  catch { if (mio === giro) apri(...base(), el('p', { textContent: 'Non riesco a caricare i dati. Riprova tra poco.' })); return; }
  if (mio !== giro) return; const prog = p === P488 && PR.gruppo.visible, tot = ed.length + rg.length + prog; evidenzia(null, p);
  const voce = (g, b, f, extra) => el('button', { className: 'ed', onclick: f }, nomeEd(g, b), el('small', { textContent: [g && (cod(g.gklas) ?? cod(g.gkat)), g?.gbauj, extra].filter(Boolean).join(' · ') }));
  apri(...base(), righe([['EGRID', m.egrid], ['Superficie', num(ind.a[p]) + ' m² (calcolata)'], ['Sezione', SQ[ind.s[p]]], ['Quota', num(quota(x, -n)) + ' m s.l.m.']]),
    el('h3', { textContent: tot ? `Edifici (${tot})` : 'Nessun edificio su questo mappale' }), prog && el('button', { className: 'ed', onclick: mostraProgetto }, 'Residenza Pregassona', el('small', { textContent: 'In progetto · PT + 6 piani · 35 appartamenti' })), ...ed.map(b => voce(REA(b), b, () => mostraEdificio(b), !REA(b) && 'senza scheda REA')), ...rg.map(([g, e]) => voce(g, null, () => mostraRegistro(g, e), g.gstat === 1004 ? 'solo nel registro' : cod(g.gstat))), geo(x, n)); }
const vaiMappale = p => { vola({ t: [ind.x[p], -ind.y[p]], d: Math.min(1500, Math.max(130, Math.sqrt(ind.a[p]) * 4.2)), az: azimut(), inc: 48 }); return mostraMappale(p); };

// ---------- ricerca
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// voci: [EGID, zona, indice nel modello 3D o -1, luogo, mappale o -1, x, y, nomi...]
const VOCI = vie.r.flatMap(r => { const l = vie.luoghi[r[3]].replace(/^\d+ /, ''), kl = norm(l), L = r[4] >= 0 && lug(r[4]); return r.slice(7).map(a => ({ a, k: norm(a), kl, l, r, L })); });
const LUOGHI = ind.nomi.map(([n, x, y, c]) => ({ n, x, y, c, k: norm(n) }));
let trovati = [], att = 0;
async function apriREA(r) { const mio = ++giro; vola({ t: [r[5], -r[6]], d: 170, az: azimut(), inc: 53 }); try { const D = await prendi(zone[r[1]]); if (mio !== giro) return; r[2] >= 0 ? mostraEdificio(D.e[r[2]]) : mostraRegistro(D.g[r[0]], r[0]); } catch { aiuto('Non riesco a caricare questa zona. Riprova tra poco.'); } }
const pref = p => SQ[ind.s[p]] === $('sez').value ? 0 : lug(p) ? 1 : 2, voceMapp = p => ({ t: 'Mappale ' + ind.n[p], s: sez(p), f: () => { $('nm').value = ind.n[p]; $('sez').value = SQ[ind.s[p]]; $('nmsg').textContent = ''; vaiMappale(p); } });
function cerca() { const q = norm($('q').value.trim()); trovati = [];
  if (/^\d+$/.test(q)) { const T = []; ind.n.forEach((n, p) => n.startsWith(q) && T.push(p)); trovati = T.sort((a, b) => (ind.n[a] !== q) - (ind.n[b] !== q) || pref(a) - pref(b) || ind.n[a] - ind.n[b]).slice(0, 30).map(voceMapp);
    if (q.length > 4) trovati.push(...vie.r.filter(r => String(r[0]).startsWith(q)).slice(0, 8).map(r => ({ t: 'EGID ' + r[0], s: (r[7] ?? 'Edificio') + ', ' + vie.luoghi[r[3]].replace(/^\d+ /, ''), f: () => apriREA(r) }))); }
  else if (q.length > 1) { const w = q.split(/[\s,]+/).filter(Boolean); trovati = LUOGHI.filter(l => l.k.startsWith(q)).map(l => ({ t: l.n, s: 'Quartiere o paese', f: () => { chiudi(); vola({ t: [l.x, -l.y], d: 650 + Math.min(900, l.c), az: azimut(), inc: 55 }); } }));
    const V = VOCI.filter(v => w.some(x => v.k.includes(x)) && w.every(x => v.k.includes(x) || v.kl.includes(x))); trovati.push(...V.sort((a, b) => !a.k.includes(w[0]) - !b.k.includes(w[0]) || !a.L - !b.L || !/\d/.test(a.a) - !/\d/.test(b.a) || a.a.localeCompare(b.a, 'it', { numeric: true })).slice(0, 40).map(v => ({ t: v.a, s: v.l + (v.r[4] >= 0 ? ' · mapp. ' + ind.n[v.r[4]] : ''), f: () => apriREA(v.r) }))); }
  if (q.length > 1 && 'residenza pregassona progetto'.includes(q)) trovati.unshift({ t: 'Residenza Pregassona', s: 'Progetto · mapp. 488', f: () => { $('l-progetto').checked || $('l-progetto').click(); vaiMappale(P488); mostraProgetto(); } });
  att = 0; disegna(q); }
function disegna(q) { $('ris').replaceChildren(...(trovati.length ? trovati.map((v, i) => el('li', { role: 'option', id: 'r' + i, ariaSelected: i === att, onclick: () => scegli(i) }, el('span', { textContent: v.t }), el('small', { textContent: v.s }))) : q && (q.length > 1) ? [el('li', {}, 'Nessun risultato')] : [])); $('q').setAttribute('aria-expanded', !!trovati.length); $('q').setAttribute('aria-activedescendant', trovati.length ? 'r' + att : ''); $('r' + att)?.scrollIntoView({ block: 'nearest' }); }
function scegli(i) { const v = trovati[i]; if (!v) return; pulisci(); $('q').value = v.t.replace(/^(Mappale|EGID) /, ''); trovati = []; disegna(''); $('q').blur(); v.f(); }
$('q').addEventListener('input', cerca); $('q').addEventListener('focus', () => $('q').value && cerca());
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') scegli(att); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); att = (att + (e.key === 'ArrowDown' ? 1 : -1) + trovati.length) % (trovati.length || 1); disegna('x'); } else if (e.key === 'Escape') { trovati = []; disegna(''); $('q').blur(); e.stopPropagation(); } });

// ---------- vai al mappale: lo stesso numero esiste in più sezioni, quindi si sceglie anche la sezione
{ const g = (t, f) => el('optgroup', { label: t }, ...ind.sez.filter(s => f(s[0]) && ind.s.includes(SQ.indexOf(s[0]))).sort((a, b) => a[1].localeCompare(b[1], 'it')).map(([s, n]) => el('option', { value: s, textContent: n }))); $('sez').replaceChildren(g('Sezioni di Lugano', s => s.startsWith('TI797')), g('Comuni vicini (solo parte)', s => !s.startsWith('TI797'))); $('sez').value = QUI; }
const pulisci = () => { $('nmsg').textContent = ''; $('nm').removeAttribute('aria-invalid'); };
$('vai').addEventListener('submit', e => { e.preventDefault(); const n = $('nm').value.trim().replace(/^0+(?=\d)/, ''), T = []; ind.n.forEach((k, p) => k === n && T.push(p)); const p = T.find(p => SQ[ind.s[p]] === $('sez').value), dove = SEZ[$('sez').value];
  trovati = []; disegna(''); pulisci(); if (p != null) { $('nm').blur(); return vaiMappale(p); }
  $('nm').setAttribute('aria-invalid', true); $('nmsg').textContent = !n ? 'Scrivi un numero di mappale.' : T.length ? `Il ${n} non c’è a ${dove}. Esiste qui:` : `Il mappale ${n} non esiste in quest’area.`;
  if (T.length) { trovati = T.sort((a, b) => pref(a) - pref(b)).map(voceMapp); att = 0; disegna(n); } else $('nm').select(); });
$('nm').addEventListener('input', pulisci); $('sez').addEventListener('change', pulisci);

// ---------- comandi
const spunta = (id, f) => $(id).addEventListener('change', e => { f(e.target.checked); ridisegna(); });
spunta('l-edifici', v => { gEdi.visible = v; ombreVecchie = true; });
spunta('l-progetto', v => { ombreVecchie = true; PR.gruppo.visible = v; gPrima.visible = !v && gAlb.visible; selU.uBuco.value = +v; const i = bersagli.indexOf(PR.volume); if (v && i < 0) bersagli.push(PR.volume); if (!v && i >= 0) bersagli.splice(i, 1); if (!v) chiudi(); });
 spunta('l-finestre', v => fac.uFin.value = +v); spunta('l-confini', v => gCon.visible = v); spunta('l-numeri', v => gNum.visible = v); spunta('l-quartiere', v => gQua.visible = v); spunta('l-alberi', v => { ombreVecchie = true; gAlb.visible = v; gPrima.visible = v && !PR.gruppo.visible; });
$('piedi').onclick = () => cammina(!piedi); $('casa').onclick = () => vola(CASA);
$('piu').onclick = () => piedi ? avanza(8) : zoom(.7); $('meno').onclick = () => piedi ? avanza(-8) : zoom(1.4);
$('nord').onclick = () => { if (piedi) { yaw = 0; ridisegna(); } else vola({ t: [ctl.target.x, ctl.target.z], d: cam.position.distanceTo(ctl.target), az: 0, inc: ctl.getPolarAngle() * 180 / Math.PI }); };
let giu = null; const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => { volo = null; if (!piedi) ctl.enabled = true; $('vista').focus({ preventScroll: true }); trovati = []; disegna(''); giu = e.isPrimary ? { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, b: e.button, mosso: false } : null; if (piedi) cv.setPointerCapture(e.pointerId); }, true);
cv.addEventListener('pointermove', e => { if (!giu || !e.isPrimary) return; if (Math.hypot(e.clientX - giu.x, e.clientY - giu.y) > 5) giu.mosso = true; if (piedi) { const k = 1.1 / innerHeight; yaw -= (e.clientX - giu.px) * k; pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - giu.py) * k)); giu.px = e.clientX; giu.py = e.clientY; ridisegna(); } });
cv.addEventListener('pointerup', e => { if (giu && !giu.mosso && giu.b === 0 && e.isPrimary) tocca(e.clientX, e.clientY); giu = null; });
cv.addEventListener('wheel', () => { if (volo) { volo = null; ctl.enabled = !piedi; } }, { passive: true, capture: true });
// Trackpad: due dita ruotano e inclinano, il pizzico ingrandisce (wheel con ctrlKey, gestito da MapControls).
// La rotella del mouse continua a ingrandire: si riconosce perché wheelDelta non è il triplo esatto di delta.
let gesto = { t: -1e9, pad: false };
function orbita(dAz, dInc) { const s = new THREE.Spherical().setFromVector3(va.copy(cam.position).sub(ctl.target)); s.theta += dAz; s.phi = Math.min(ctl.maxPolarAngle, Math.max(.02, s.phi + dInc)); cam.position.setFromSpherical(s).add(ctl.target); cam.lookAt(ctl.target); ridisegna(); }
const daTrackpad = e => e.deltaMode === 0 && (e.wheelDelta === undefined || (Math.abs(e.wheelDeltaY + 3 * e.deltaY) < 1 && Math.abs(e.wheelDeltaX + 3 * e.deltaX) < 1));
cv.addEventListener('wheel', e => {
  if (e.ctrlKey) { gesto.t = -1e9; if (piedi) e.preventDefault(); return; }
  if (e.timeStamp - gesto.t > 180) gesto.pad = daTrackpad(e); gesto.t = e.timeStamp; if (!gesto.pad) return;
  e.preventDefault(); e.stopImmediatePropagation(); const k = 2.6 / innerHeight;
  if (piedi) { yaw += e.deltaX * k * .6; pitch = Math.max(-1.3, Math.min(1.3, pitch - e.deltaY * k * .6)); ridisegna(); } else orbita(e.deltaX * k, e.deltaY * k);
}, { passive: false, capture: true });
// Safari segnala a parte pizzico e torsione delle dita
if (!mobile && 'ongesturestart' in window) { let sc = 1, ro = 0;
  cv.addEventListener('gesturestart', e => { e.preventDefault(); volo = null; ctl.enabled = !piedi; sc = 1; ro = 0; });
  cv.addEventListener('gesturechange', e => { e.preventDefault(); const a = (e.rotation - ro) * Math.PI / 180, z = sc / e.scale; sc = e.scale; ro = e.rotation; if (piedi) { yaw -= a; ridisegna(); } else { orbita(a, 0); zoom(z); } });
  cv.addEventListener('gestureend', e => e.preventDefault()); }
function misura() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); risol.set(w, h); for (const s of gNomi.children) { const px = s.userData.px = s.userData.c > 900 ? 34 : s.userData.c > 400 ? 29 : 25, H = px / h * .9326; s.scale.set(H * s.userData.r, H, 1); } ultimoLiv = 0; ridisegna(); } addEventListener('resize', misura); misura();

// ---------- sole e ombre
const quotaLarga = (x, z) => { const Z = zonaDi(x, z); if (Z) return quotaGriglia(Z.q, MN, 20, Z.X, Z.Z, x, z); return quotaGriglia(oq, CN, CP, CX, CZ, x, z); };
const LUCE = creaSole({ renderer, scena, sole, emi, cielo, quota: quotaLarga, box: [CX, CZ, (CN - 1) * CP], mobile }), ANNO = new Date().getFullYear();
const gg = (m, g) => Math.round((Date.UTC(ANNO, m - 1, g) - Date.UTC(ANNO, 0, 1)) / 864e5) + 1, ore = m => `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, VENTI = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'];
let film = null, tGiornata = 0, G0 = null; $('s-giorno').max = gg(12, 31); { const d = new Date(); $('s-giorno').value = gg(d.getMonth() + 1, d.getDate()); }
function illumina(daFilm) { if (!daFilm) ferma(); const si = $('s-on').checked; $('s-campi').disabled = !si; PR.ombra.visible = !si; $('s-stato').hidden = !si;
  if (!si) LUCE.spegni(); else { const g = +$('s-giorno').value, m = +$('s-ora').value; LUCE.regola(istante(ANNO, g, m)); const { az, alt } = LUCE.pos;
    const t = new Date(Date.UTC(ANNO, 0, g)).toLocaleDateString('it-CH', { day: 'numeric', month: 'long', timeZone: 'UTC' }); $('s-gt').textContent = t; $('s-ot').textContent = ore(m); $('s-giorno').setAttribute('aria-valuetext', t); $('s-ora').setAttribute('aria-valuetext', ore(m));
    $('s-sole').textContent = alt > -.3 ? `Sole a ${num(Math.max(0, alt))}° sull’orizzonte, verso ${VENTI[Math.round(az / 45) % 8]}.` : 'Il sole è sotto l’orizzonte.'; for (const b of $('s-date').children) b.setAttribute('aria-pressed', +b.value === g); clearTimeout(tGiornata); if (daFilm && film?.tipo === 'anno' && performance.now() - film.g > 200) { film.g = performance.now(); giornata(); } else tGiornata = setTimeout(giornata, 150); }
  PR.gruppo.traverse(o => { if (o.material?.isMeshBasicMaterial && o !== PR.volume && o !== PR.ombra) { o.material.userData.c ??= o.material.color.clone(); o.material.color.copy(o.material.userData.c).multiplyScalar(LUCE.giorno); } }); ombreVecchie = true; ridisegna(); }
function giornata() { if (!LUCE.acceso) return; const p = piedi ? cam.position : ctl.target, g = +$('s-giorno').value, r = LUCE.giornata(ANNO, g, p.x, quota(p.x, p.z), p.z); G0 = { g, x: p.x, z: p.z, r };
  $('s-monti').textContent = `Sorge alle ${ore(r.su)}, tramonta alle ${ore(r.giu)}. ` + (r.da == null ? 'Al centro della vista i monti coprono il sole tutto il giorno.' : `Al centro della vista i monti lo lasciano passare dalle ${ore(r.da)} alle ${ore(r.a)}${r.a - r.da - r.vis > 10 ? ', con interruzioni' : ''}.`); }
function ferma() { film = null; for (const b of ['s-dì', 's-anno']) $(b).setAttribute('aria-pressed', false); }
function avviaFilm(tipo) { const era = film?.tipo; ferma(); if (era === tipo) return; if (tipo === 'dì') giornata(); film = { tipo, da: tipo === 'dì' ? Math.max(0, G0.r.su - 20) : +$('s-giorno').value, a: tipo === 'dì' ? G0.r.giu + 20 : 0, t: performance.now(), g: 0 }; $('s-' + tipo).setAttribute('aria-pressed', true); ridisegna(); }
function fotogramma(ora) { const max = +$('s-giorno').max; let t = (ora - film.t) / (film.tipo === 'dì' ? 16000 : 24000), fine = t >= 1; t = Math.min(1, t); const c = $(film.tipo === 'dì' ? 's-ora' : 's-giorno'), v = film.tipo === 'dì' ? Math.round((film.da + (film.a - film.da) * t) / 2) * 2 : (film.da - 1 + Math.round(t * max)) % max + 1; if (+c.value !== v) { c.value = v; illumina(true); } if (fine) ferma(); else ridisegna(); }
$('s-on').addEventListener('change', () => illumina()); $('s-giorno').addEventListener('input', () => illumina()); $('s-ora').addEventListener('input', () => illumina()); $('s-dì').onclick = () => avviaFilm('dì'); $('s-anno').onclick = () => avviaFilm('anno');
for (const [t, m, g] of [['21 mar', 3, 21], ['21 giu', 6, 21], ['23 set', 9, 23], ['21 dic', 12, 21]]) $('s-date').append(el('button', { type: 'button', value: gg(m, g), textContent: t, onclick: e => { $('s-giorno').value = e.target.value; illumina(); } }));
$('luce').addEventListener('toggle', () => { if ($('luce').open && !$('luce').dataset.visto) { $('luce').dataset.visto = 1; $('s-on').checked = true; illumina(); } });
function aggiornaOmbre() { const p = piedi ? cam.position : ctl.target, D = piedi ? 0 : cam.position.distanceTo(p); if (G0 && Math.hypot(G0.x - p.x, G0.z - p.z) > 60 && !film) { G0.x = p.x; G0.z = p.z; clearTimeout(tGiornata); tGiornata = setTimeout(giornata, 400); }
  LUCE.inquadra(p.x, quota(p.x, p.z), p.z, piedi ? 170 : Math.min(mobile ? 700 : 1500, Math.max(150, D * .95)), ombreVecchie); ombreVecchie = false; }

// ---------- ciclo
let prima = performance.now();
function passo(ora) {
  requestAnimationFrame(passo); const dt = Math.min(.1, (ora - prima) / 1000); prima = ora;
  if (volo) { const t = Math.min(1, (ora - volo.t1) / volo.dur), k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; cam.position.lerpVectors(volo.p0, volo.p, k); cam.position.y += Math.sin(Math.PI * k) * volo.su; ctl.target.lerpVectors(volo.t0, volo.t, k); cam.lookAt(ctl.target); ridisegna(); if (t >= 1) { volo = null; ctl.enabled = true; ctl.update(); } }
  else { muovi(dt); if (!piedi) { ctl.update();
    const T = ctl.target; T.x = Math.min(8700, Math.max(-7200, T.x)); T.z = Math.min(10200, Math.max(-11000, T.z)); const dy = (quota(T.x, T.z) - T.y) * Math.min(1, dt * 6); if (Math.abs(dy) > .01) { T.y += dy; cam.position.y += dy; ridisegna(); }
    const min = quota(cam.position.x, cam.position.z) + 3; if (cam.position.y < min) { cam.position.y = min; ridisegna(); } } }
  if (film) fotogramma(ora);
  if (coda.length) { striscia(); ridisegna(); }
  if (!sporco) return; sporco = false;
  if (ora - ultimoLiv > 250) { ultimoLiv = ora; livelli(); } else setTimeout(ridisegna, 260);
  { const D = piedi ? 0 : cam.position.distanceTo(ctl.target), k = Math.min(1, Math.max(0, (D - 350) / 900)); mp.linewidth = 1.7 - .9 * k; mp.opacity = .9 - .45 * k; quaSotto.opacity = .45 * k; mComune.linewidth = 4 - 1.2 * k; mSezione.linewidth = 2.4 - .9 * k;
    const h = piedi ? 2 : Math.max(2, cam.position.y - quota(cam.position.x, cam.position.z)), v = piedi ? .25 : Math.min(40, Math.max(1, h / 25)); if (Math.abs(v - cam.near) > cam.near * .1) { cam.near = v; cam.updateProjectionMatrix(); } scena.fog.density = .000085 * Math.min(1, 3500 / Math.max(D, 1)); }
  cielo.position.copy(cam.position); $('ago').style.transform = `rotate(${-(piedi ? yaw * 180 / Math.PI : azimut())}deg)`;
  if (LUCE.acceso) aggiornaOmbre();
  renderer.render(scena, cam);
}
vola(INIZIO, true); livelli(); requestAnimationFrame(passo); aiuto(AIUTO.v);
$('barra').style.width = '100%'; setTimeout(() => $('carica').remove(), 250);
window.mappa = { PR, mostraProgetto, vola, cammina, cam, ctl, renderer, ind, zone, prendi, mostraEdificio, mostraMappale, vaiMappale, riquadri, quota, scena, LUCE, PAL };
}
