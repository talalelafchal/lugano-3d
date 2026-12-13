// Sole e ombre: posizione astronomica, ombre vicine (edifici, alberi) con una shadow map, ombre dei monti con una mappa calcolata sulle quote.
import * as THREE from 'three';
const G = Math.PI / 180, LAT = 46.01, LON = 8.96, MERIDIANI = 1.1; // il nord della griglia MN95 qui dista 1,1° dal nord vero

export function posizione(ms) { // algoritmo NOAA; azimut da nord, altezza con rifrazione, in gradi
  const T = (ms / 86400000 - 10957.5) / 36525, L = (280.46646 + T * (36000.76983 + T * .0003032)) % 360, A = 357.52911 + T * (35999.05029 - .0001537 * T), e = .016708634 - T * .000042037;
  const C = Math.sin(A * G) * (1.914602 - T * .004817) + Math.sin(2 * A * G) * .019993 + Math.sin(3 * A * G) * .000289, om = 125.04 - 1934.136 * T, la = L + C - .00569 - .00478 * Math.sin(om * G), ob = 23.439291 - T * .0130042 + .00256 * Math.cos(om * G);
  const dec = Math.asin(Math.sin(ob * G) * Math.sin(la * G)), y = Math.tan(ob * G / 2) ** 2, eq = 4 / G * (y * Math.sin(2 * L * G) - 2 * e * Math.sin(A * G) + 4 * e * y * Math.sin(A * G) * Math.cos(2 * L * G) - y * y / 2 * Math.sin(4 * L * G) - 1.25 * e * e * Math.sin(2 * A * G));
  const min = (ms / 60000) % 1440, H = ((min + eq + 4 * LON) / 4 - 180) * G, s = Math.sin(LAT * G) * Math.sin(dec) + Math.cos(LAT * G) * Math.cos(dec) * Math.cos(H); let alt = Math.asin(s) / G;
  const az = (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT * G) - Math.tan(dec) * Math.cos(LAT * G)) / G + 540) % 360; if (alt > -1) alt += 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * G) / 60; return { az, alt }; }
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hourCycle: 'h23', day: 'numeric', hour: 'numeric', minute: 'numeric' });
const fuso = ms => { const p = Object.fromEntries(fmt.formatToParts(ms).map(x => [x.type, +x.value])), u = new Date(ms); return (((p.hour * 60 + p.minute - u.getUTCHours() * 60 - u.getUTCMinutes()) % 1440) + 1440) % 1440; };
export const istante = (anno, g, min) => { const l = Date.UTC(anno, 0, g, 0, min); return l - fuso(l - fuso(l) * 60000) * 60000; };
export const verso = ({ az, alt }, v = new THREE.Vector3()) => { const a = (az - MERIDIANI) * G, h = alt * G; return v.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)); };
const liscio = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- innesto nei materiali. foto: 1 = suolo fotografico (a sole spento resta la foto com'è), 2 = tetti fotografici
const US = { uSole: { value: 0 }, uMonte: { value: null }, uMb: { value: new THREE.Vector4(0, 0, 1, 1) } };
export function soleggia(mat, nome, foto = 0) { const prima = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { prima.call(mat, s, r); Object.assign(s.uniforms, US);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 sw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nsw=instanceMatrix*sw;\n#endif\nvSw=(modelMatrix*sw).xyz;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw;uniform float uSole;uniform sampler2D uMonte;uniform vec4 uMb;')
      // schiarisce le ombre già impresse nella foto aerea, che hanno un'ora diversa da quella scelta
      .replace('#include <specularmap_fragment>', (foto ? 'if(uSole>.5){float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb*=1.+1.3*(1.-smoothstep(.01,.15,lu));}\n' : '') + '#include <specularmap_fragment>')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(uSole>.5){float H=texture2D(uMonte,(vSw.xz-uMb.xy)/uMb.zw).r+270.;reflectedLight.directDiffuse*=smoothstep(H-5.,H,vSw.y);}');
    if (foto === 1) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(uSole<.5)outgoingLight=diffuseColor.rgb;\n#include <opaque_fragment>'); };
  mat.customProgramCacheKey = () => nome + '|sole'; return mat; }

export function creaSole({ renderer, scena, sole, emi, cielo, quota, box, mobile }) { // box: [x0, z0, lato] dell'area con quote note
  const base = { dir: sole.position.clone(), col: sole.color.clone(), i: sole.intensity, emi: emi.intensity, neb: scena.fog.color.clone() };
  const N = 1041, MN = mobile ? 512 : 768, tutto = { uniforms: { t: { value: null }, d: { value: new THREE.Vector3(0, 1, 0) }, lato: { value: box[2] } } }; let alt = null, rt = null, pro = null;
  function prepara() { alt = new Float32Array(N * N); const h = new Uint16Array(N * N), p = box[2] / (N - 1); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { alt[k] = quota(box[0] + i * p, box[1] + j * p); h[k] = THREE.DataUtils.toHalfFloat(alt[k] - 270); }
    const t = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; tutto.uniforms.t.value = t;
    rt = new THREE.WebGLRenderTarget(MN, MN, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); US.uMonte.value = rt.texture; US.uMb.value.set(box[0], box[1], box[2], box[2]);
    pro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...tutto, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      // per ogni punto: quota sotto la quale un rilievo in direzione del sole lo tiene in ombra
      fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec3 d;uniform float lato;void main(){float l=length(d.xz),k=d.y/l,H=-600.;vec2 q=d.xz/l;for(int i=0;i<180;i++){float s=40.*exp(float(i)*.0335);vec2 p=u+q*s/lato;if(s*k>2300.||p.x<0.||p.y<0.||p.x>1.||p.y>1.)break;H=max(H,texture2D(t,p).r-s*k);}gl_FragColor=vec4(H,0.,0.,1.);}' })); pro.frustumCulled = false; }
  const sc = new THREE.Scene(), cm = new THREE.Camera(); const p3 = new THREE.Vector3();
  function quotaN(x, z) { const p = box[2] / (N - 1), u = (x - box[0]) / p, v = (z - box[1]) / p, i = u | 0, j = v | 0; if (u < 0 || v < 0 || i >= N - 1 || j >= N - 1) return null; const a = u - i, b = v - j, k = j * N + i; return (alt[k] * (1 - a) + alt[k + 1] * a) * (1 - b) + (alt[k + N] * (1 - a) + alt[k + N + 1] * a) * b; }
  const coperto = (x, y, z, d) => { const l = Math.hypot(d.x, d.z), k = d.y / l; for (let i = 0; i < 180; i++) { const s = 40 * Math.exp(i * .0335); if (s * k > 2300) return false; const h = quotaN(x + d.x / l * s, z + d.z / l * s); if (h == null) return false; if (h - s * k > y + 2) return true; } return false; };

  sole.shadow.mapSize.setScalar(mobile ? 2048 : 4096); sole.shadow.camera.near = 1; sole.shadow.camera.far = 5000; sole.shadow.bias = -.00002; scena.add(sole.target);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const S = { acceso: false, pos: { az: 0, alt: 0 }, dir: base.dir.clone(), giorno: 1, quadro: null, cielo: 1,
    regola(ms) { // ms = istante UTC
      if (!alt) prepara(); S.pos = posizione(ms); verso(S.pos, S.dir); const a = S.pos.alt, lu = liscio(-7, 10, a), caldo = 1 - liscio(1, 22, a), dr = liscio(-.8, 5, a);
      S.giorno = .13 + .87 * lu; US.uSole.value = 1; emi.intensity = Math.PI * (.07 + .31 * lu); sole.intensity = Math.PI * dr * Math.min(.98, .62 / Math.max(.3, Math.sin(Math.max(0, a) * G))); sole.color.setRGB(1, .95 - .36 * caldo ** 1.6, .88 - .62 * caldo ** 1.3);
      scena.fog.color.copy(base.neb).multiplyScalar(.05 + .95 * lu).lerp(p3c.setRGB(.75, .5, .36), .35 * caldo * liscio(-6, 2, a));
      const u = cielo.material.uniforms; u.uG.value = .04 + .96 * lu; u.uT.value = caldo * liscio(-8, 1, a); u.uS.value.copy(S.dir); u.uD.value = 1;
      if (a > -1) { tutto.uniforms.d.value.copy(S.dir); if (S.dir.y < .004) tutto.uniforms.d.value.y = .004; sc.add(pro); const v = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cm); renderer.setRenderTarget(v); }
      S.acceso = true; sole.castShadow = a > -.5; S.quadro = null; },
    spegni() { S.acceso = false; US.uSole.value = 0; sole.castShadow = false; sole.position.copy(base.dir); sole.target.position.set(0, 0, 0); sole.target.updateMatrixWorld(); sole.color.copy(base.col); sole.intensity = base.i; emi.intensity = base.emi; scena.fog.color.copy(base.neb); S.giorno = 1; const u = cielo.material.uniforms; u.uG.value = 1; u.uT.value = 0; u.uD.value = 0; },
    // riquadro delle ombre attorno al punto guardato
    inquadra(x, y, z, m, forza) { if (!S.acceso || !sole.castShadow) return; const q = S.quadro; if (!forza && q && Math.hypot(q.x - x, q.z - z) < q.m * .12 && m / q.m < 1.2 && m / q.m > .8) return;
      S.quadro = { x, z, m }; const c = sole.shadow.camera; c.left = c.bottom = -m; c.right = c.top = m; c.updateProjectionMatrix(); sole.target.position.set(x, y, z); sole.position.set(x, y, z).addScaledVector(S.dir, 2500); sole.target.updateMatrixWorld(); sole.updateMatrixWorld(); sole.shadow.normalBias = Math.max(.05, 2 * m / sole.shadow.mapSize.x * 1.4); renderer.shadowMap.needsUpdate = true; },
    // sorgere e tramonto: sull'orizzonte libero e sopra i monti, in minuti locali
    giornata(anno, g, x, y, z) { if (!alt) prepara(); const r = { su: null, giu: null, da: null, a: null }, d = new THREE.Vector3(); let vis = 0; for (let m = 0; m < 1440; m += 2) { const p = posizione(istante(anno, g, m)); if (p.alt < -.27) continue; r.su ??= m; r.giu = m; if (p.alt > .3 && !coperto(x, y, z, verso(p, d))) { r.da ??= m; r.a = m; vis += 2; } } r.vis = vis; return r; } };
  const p3c = new THREE.Color(); return S;
}
