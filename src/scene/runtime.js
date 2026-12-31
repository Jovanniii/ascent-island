// Moteur de rendu de l'île : renderer, ciel, lumières, particules, sons doux, caméra libre, toucher.
// Repris du prototype validé. L'interface React lui envoie l'état à afficher (sync) et des
// commandes (focus, célébrations) ; il lui renvoie les touchers (callbacks). Interface typée dans runtime.d.ts.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import TH from './island.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export function createIslandScene(cvs, tagsEl, cb, opts = {}) {
  const reduce = !!opts.reduceMotion;
  const rnd = rng(11);
  let sound = opts.sound ?? true;

  /* ---------- rendu ---------- */
  const R = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  const DPR = Math.min(1.75, devicePixelRatio || 1);
  R.setPixelRatio(DPR); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = TH.exposure ?? 1.05;
  const S = new THREE.Scene(), sky = TH.sky;
  S.fog = new THREE.Fog(new THREE.Color(sky.fog), sky.fogNear, sky.fogFar);
  const cam = new THREE.PerspectiveCamera(42, 1, .5, 2000);
  const SUN = new THREE.Vector3(...sky.sunDir).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(sky.top) }, mid: { value: new THREE.Color(sky.mid) }, hor: { value: new THREE.Color(sky.hor) }, low: { value: new THREE.Color(sky.low ?? sky.hor) }, sun: { value: SUN }, T: { value: 0 } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,mid,hor,low,sun;uniform float T;varying vec3 v;
    float h1(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){float h=v.y;vec3 c=mix(low,hor,smoothstep(-.3,0.,h));c=mix(c,mid,smoothstep(-.02,.3,h));c=mix(c,top,smoothstep(.28,.9,h));
    float s=max(dot(v,sun),0.);c+=vec3(1.,.72,.42)*pow(s,6.)*.55+vec3(1.,.9,.7)*pow(s,60.)*.6+vec3(1.,.97,.88)*smoothstep(.9993,.9997,s)*3.;
    vec3 q=floor(v*380.);float st=h1(q);float tw=.6+.4*sin(T*2.+st*40.);c+=step(.9982,st)*smoothstep(.3,.8,h)*tw*1.1;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }`,
  });
  S.add(new THREE.Mesh(new THREE.SphereGeometry(1400, 40, 20), skyMat));
  S.add(new THREE.HemisphereLight(sky.hemi[0], sky.hemi[1], sky.hemi[2]));
  const sunL = new THREE.DirectionalLight(sky.sunColor, sky.sunPower);
  const sc = TH.shadow;
  sunL.position.copy(SUN).multiplyScalar(220).add(new THREE.Vector3(...sc.center)); sunL.target.position.set(...sc.center);
  sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048);
  Object.assign(sunL.shadow.camera, { left: -sc.size, right: sc.size, top: sc.size, bottom: -sc.size, near: 10, far: 600 }); sunL.shadow.bias = -.0006; sunL.shadow.normalBias = .4;
  S.add(sunL, sunL.target);
  const rim = new THREE.DirectionalLight(sky.rim, .7); rim.position.set(80, 40, 120); S.add(rim);

  const composer = new EffectComposer(R);
  composer.addPass(new RenderPass(S, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), TH.bloom?.[0] ?? .55, TH.bloom?.[1] ?? .55, TH.bloom?.[2] ?? .82);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .9, metalness: 0, ...o });
  const G = (c, i = 2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, flatShading: true });
  const shadowed = (o, cast = true) => { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true } }); return o };
  function textSprite(txt, w = 7) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = 'rgba(40,26,80,.6)'; x.beginPath(); x.roundRect(8, 14, 304, 68, 34); x.fill();
    x.fillStyle = '#fff'; x.font = '700 38px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = txt.length > 18 ? txt.slice(0, 17) + '…' : txt; x.fillText(t, 160, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, transparent: true, fog: false }));
    sp.scale.set(w, w * .3, 1); sp.renderOrder = 10; return sp;
  }

  /* ---------- particules ---------- */
  const PN = 1400, pg = new THREE.BufferGeometry(), pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pv = [];
  for (let i = 0; i < PN; i++) { pv.push({ l: 0 }); pPos[i * 3 + 1] = -9999 }
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  { const x = dot.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64) }
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: TH.particleSize ?? 1, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  pts.frustumCulled = false; S.add(pts);
  let pi = 0;
  function burst(p, n, cols, speed = 8, grav = 6, life = 1) {
    if (reduce) return; const cc = cols.map(c => new THREE.Color(c));
    for (let k = 0; k < n; k++) {
      const i = pi = (pi + 1) % PN, o = pv[i], u = rnd() * 2 - 1, t = rnd() * 6.283, s = Math.sqrt(1 - u * u), v = speed * (.4 + rnd() * .6);
      o.vx = s * Math.cos(t) * v; o.vy = u * v + speed * .3; o.vz = s * Math.sin(t) * v; o.l = 1; o.g = grav; o.d = (.5 + rnd() * .7) / life;
      pPos.set([p.x, p.y, p.z], i * 3); const c = cc[k % cc.length]; pCol.set([c.r, c.g, c.b], i * 3);
    }
  }

  /* ---------- sons doux (les orages restent silencieux) ---------- */
  let AC = null;
  function ac() { if (!sound) return null; try { AC = AC || new AudioContext(); if (AC.state === 'suspended') AC.resume() } catch { return null } return AC }
  function tone(f, t0, d, v = .1, type = 'sine') { const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, a.currentTime + t0); g.gain.linearRampToValueAtTime(v, a.currentTime + t0 + .015); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t0 + d); o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + d + .05) }
  function noise(f0, f1, dur = .9, vol = .2, q = .8) { const a = ac(); if (!a) return; const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, a.currentTime); f.frequency.exponentialRampToValueAtTime(f1, a.currentTime + dur * .6); const g = a.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(a.destination); s.start() }
  const SFX = {
    grow: () => { [523, 659, 784].forEach((f, i) => tone(f, i * .07, .5, .08, 'triangle')); tone(1568, .25, .6, .04) },
    chime: () => { tone(784, 0, .5); tone(1175, .08, .7, .07) },
    fanfare: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .1, .9, .09, 'triangle')),
    pop: () => { tone(660, 0, .12, .09, 'triangle'); tone(990, .05, .2, .06) },
    wind: () => noise(200, 900, 1.4, .14, .6),
  };

  const kit = { THREE, S, M, G, shadowed, rng, rnd, lerp, clamp, textSprite, burst, reduce, SFX, tone };
  const W = TH.build(kit);

  /* ---------- grosses récompenses communes ---------- */
  const globalRw = [];
  function makeAurora() {
    const g = new THREE.Group(), c = W.overview(1).t, mats = [];
    ['#5dffb0', '#6ad8ff', '#c08aff'].forEach((col, i) => {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { T: { value: 0 }, c1: { value: new THREE.Color(col) } },
        vertexShader: `uniform float T;varying vec2 u;void main(){u=uv;vec3 p=position;p.z+=sin(p.x*.02+T*.5+${i}.0)*30.;p.y+=sin(p.x*.04+T*.8)*6.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `uniform vec3 c1;uniform float T;varying vec2 u;void main(){float a=smoothstep(0.,.3,u.y)*pow(1.-u.y,1.5)*(.55+.45*sin(u.x*50.+T*1.6));gl_FragColor=vec4(c1*a*1.6,a*.9);}`,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(520, 90, 80, 1), m); mesh.position.set(c.x, c.y + 170 + i * 16, c.z - 330 - i * 40); g.add(mesh); mats.push(m);
    });
    g.userData.tick = T => mats.forEach(m => m.uniforms.T.value = T); S.add(g); return g;
  }
  function makeFestival() {
    const g = new THREE.Group(), c = W.overview(1).t, prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * Math.PI; prof.push(new THREE.Vector2(Math.max(.05, Math.sin(a * .92 + .12)) * 2.6, -Math.cos(a) * 3.2)) }
    const cols = ['#ff6f61', '#ffc23d', '#36c9b8', '#9b7bff', '#ff8ac0', '#5cc8ff'], bs = [];
    cols.forEach((col, i) => {
      const b = new THREE.Group(); const env = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), M(col)); env.position.y = 3.2; const bk = new THREE.Mesh(new THREE.CylinderGeometry(.7, .55, .8, 6), M('#9a6a44')); bk.position.y = -1.2; const fl = new THREE.Mesh(new THREE.ConeGeometry(.3, 1, 5), G('#ffd36b', 3)); fl.position.y = .4; b.add(env, bk, fl); b.scale.setScalar(1.6);
      g.add(b); bs.push({ b, a: i / cols.length * 6.283, r: 60 + (i % 3) * 25, y: 55 + (i % 2) * 18 });
    });
    g.position.copy(c); S.add(g); g.userData.tick = T => bs.forEach((o, i) => { o.b.position.set(Math.cos(o.a + T * .04) * o.r, o.y + Math.sin(T * .5 + i) * 3, Math.sin(o.a + T * .04) * o.r) }); return g;
  }
  const specialsDone = new Set();
  function spawnReward(kind, anim) {
    if (kind === 'aurore' || kind === 'montgolfieres') { if (specialsDone.has(kind)) return; specialsDone.add(kind); globalRw.push(kind === 'aurore' ? makeAurora() : makeFestival()); return }
    W.addItem(kind, anim);
  }

  /* ---------- étiquettes au-dessus des habitants et des moutons ---------- */
  const tagEls = new Map();
  function tag(key, cls) { let e = tagEls.get(key); if (!e) { e = document.createElement('div'); e.className = cls; tagsEl.appendChild(e); tagEls.set(key, e) } return e }
  function dropTags(keep) { for (const [k, e] of tagEls) if (!keep.has(k)) { e.remove(); tagEls.delete(k) } }

  /* ---------- état reçu de l'interface ---------- */
  let view = { residents: [], goals: [], tasks: [], items: [], refugeColors: [], visitorColor: null, flame: { state: 'eteint', streak: 0, full: false } };
  const spawned = new Map(); let firstSync = true;
  function sync(v) {
    view = v;
    W.syncResidents(v.residents.map(r => ({ id: r.id, role: r.role, n: r.name, c: r.color })));
    W.syncGoals(v.goals);
    for (const x of v.goals) { const g = W.goals.get(x.id); if (g && g.stage !== x.reached) g.setStage(x.reached, false) }
    W.syncTasks(v.tasks);
    // décor : chaque élément n'apparaît qu'une fois ; au premier affichage, sans animation
    const count = new Map(); v.items.forEach(k => count.set(k, (count.get(k) ?? 0) + 1));
    for (const [k, n] of count) { const have = spawned.get(k) ?? 0; for (let i = have; i < Math.min(n, 12); i++) spawnReward(k, !firstSync); spawned.set(k, Math.max(have, n)) }
    W.setRefuge(v.refugeColors);
    W.setVisitor(v.visitorColor);
    const keep = new Set();
    v.residents.forEach(r => { const k = 'r' + r.id; keep.add(k); tag(k, 'tag').innerHTML = `<i style="background:${r.dotColor}"></i>${esc(r.who)} · ${esc(r.status)}` });
    v.tasks.forEach(t => { const k = 't' + t.id; keep.add(k); tag(k, 'tag task').textContent = (t.urgent ? '⚡ ' : '') + t.name });
    dropTags(keep);
    if (!flameInit || v.flame.state !== lastFlame.state || v.flame.streak !== lastFlame.streak || v.flame.full !== lastFlame.full) {
      const grew = flameInit && (v.flame.state !== lastFlame.state || v.flame.streak > lastFlame.streak);
      W.setFlame(v.flame.state, v.flame.streak, v.flame.full, grew); lastFlame = v.flame; flameInit = true;
    }
    firstSync = false;
  }
  let lastFlame = view.flame, flameInit = false;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- caméra libre : un doigt pour se déplacer, deux doigts pour tourner (torsion ou glissement) et incliner, pincer pour zoomer ---------- */
  // Souris : clic gauche pour se déplacer, clic droit ou Maj pour tourner ; molette pour zoomer.
  const B = W.bounds;
  const ov0 = W.start(innerWidth / innerHeight);
  const camV = { theta: ov0.theta, el: ov0.el, R: ov0.R, t: ov0.t.clone() };
  const camS = { theta: camV.theta, el: camV.el, R: camV.R * 1.25, t: camV.t.clone() };
  let followGround = true;
  function focusOn(f) { if (!f) return; followGround = false; camV.t.copy(f.t); camV.R = clamp(f.R, B.minR, B.maxR); if (f.el !== undefined) camV.el = f.el; if (f.theta !== undefined) camV.theta = f.theta }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null; const ptrs = new Map(); let pinch = null;
  const right = new THREE.Vector3(), fwd = new THREE.Vector3();
  function pan(dx, dy) {
    right.set(Math.cos(camS.theta), 0, -Math.sin(camS.theta)); fwd.set(-Math.sin(camS.theta), 0, -Math.cos(camS.theta));
    followGround = true; const k = camS.R * .0022; camV.t.addScaledVector(right, -dx * k).addScaledVector(fwd, dy * k);
    const d = Math.hypot(camV.t.x - B.x, camV.t.z - B.z); if (d > B.r) { camV.t.x = B.x + (camV.t.x - B.x) * B.r / d; camV.t.z = B.z + (camV.t.z - B.z) * B.r / d }
  }
  const mid = () => { const [a, b] = [...ptrs.values()]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), a: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) } };
  const orbit = (dx, dy) => { camV.theta -= dx * .0065; camV.el = clamp(camV.el + dy * .0045, .1, 1.38) };
  const onDown = e => { ptrs.set(e.pointerId, e); cvs.setPointerCapture?.(e.pointerId); if (ptrs.size === 2) { pinch = mid(); down = { drag: true } } else down = { x: e.clientX, y: e.clientY, drag: false, rotateMode: e.button === 2 || e.shiftKey } };
  const onMove = e => {
    if (!down) return; const prev = ptrs.get(e.pointerId); if (!prev) return; ptrs.set(e.pointerId, e);
    if (ptrs.size >= 2) { const m = mid(); if (pinch) {
        // deux doigts : pincer pour zoomer, tourner les doigts ou glisser de côté pour pivoter, glisser en haut ou en bas pour incliner
        camV.R = clamp(camV.R * pinch.d / Math.max(1, m.d), B.minR, B.maxR);
        let da = m.a - pinch.a; if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
        camV.theta += da; orbit(m.x - pinch.x, m.y - pinch.y)
      } pinch = m; return }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || down.drag) {
      down.drag = true; const dx = e.clientX - prev.clientX, dy = e.clientY - prev.clientY;
      if (down.rotateMode) orbit(dx, dy); else pan(dx, dy)
    }
  };
  const onWheel = e => { e.preventDefault(); camV.R = clamp(camV.R * (1 + e.deltaY * .001), B.minR, B.maxR) };
  const onKey = e => { const m = { ArrowLeft: () => camV.theta += .15, ArrowRight: () => camV.theta -= .15, ArrowUp: () => camV.el = clamp(camV.el + .08, .1, 1.38), ArrowDown: () => camV.el = clamp(camV.el - .08, .1, 1.38), '+': () => camV.R = clamp(camV.R * .85, B.minR, B.maxR), '-': () => camV.R = clamp(camV.R * 1.18, B.minR, B.maxR) }[e.key]; if (m) { e.preventDefault(); m() } };
  const onUp = e => {
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!down) return; const wasDrag = down.drag; if (ptrs.size === 0) down = null; if (wasDrag) return;
    const r = cvs.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, cam);
    const targets = [...[...W.lanterns.values()].map(h => h.hit), ...[...W.tasks.values()].filter(t => !t.gone).map(t => t.hit), ...[...W.domains.values()].map(d => d.hit), W.refugeHit, ...[...W.goals.values()].map(g => g.hit)];
    const hit = ray.intersectObjects(targets, true)[0]; const u = hit ? hit.object.userData : {};
    if (u.h !== undefined) cb.onLantern?.(u.h);
    else if (u.p !== undefined) { focusOn(W.focusDomain(u.p, cam.aspect)); cb.onResident?.(u.p) }
    else if (u.refuge) { focusOn(W.focusRefuge(cam.aspect)); cb.onRefuge?.() }
    else if (u.t !== undefined) cb.onTask?.(u.t);
    else if (u.g !== undefined) { focusOn(W.focusGoal(u.g, cam.aspect)); cb.onGoal?.(u.g) }
  };
  const onCancel = e => { ptrs.delete(e.pointerId); pinch = null; down = null };
  const noMenu = e => e.preventDefault();
  cvs.addEventListener('pointerdown', onDown); cvs.addEventListener('pointermove', onMove); cvs.addEventListener('pointerup', onUp); cvs.addEventListener('pointercancel', onCancel);
  cvs.addEventListener('wheel', onWheel, { passive: false }); cvs.addEventListener('keydown', onKey); cvs.addEventListener('contextmenu', noMenu);
  function resize() { const r = cvs.getBoundingClientRect(); if (!r.width || !r.height) return; R.setSize(r.width, r.height, false); composer.setSize(r.width, r.height); composer.setPixelRatio(DPR); bloom.resolution.set(r.width * .5, r.height * .5); cam.aspect = r.width / r.height; cam.updateProjectionMatrix() }
  const ro = new ResizeObserver(resize); ro.observe(cvs); resize();

  /* ---------- boucle ---------- */
  const fireworks = [];
  const clock = new THREE.Clock(); let T = 0, raf = 0, running = true;
  const tmp = new THREE.Vector3();
  function step(dt) {
    if (!reduce) T += dt;
    skyMat.uniforms.T.value = T;
    globalRw.forEach(g => g.userData.tick?.(T, dt));
    const byId = new Map(view.residents.map(r => [r.id, r]));
    for (const [id, l] of W.lanterns) l.update(T, dt, { done: !!byId.get(id)?.done });
    for (const [id, d] of W.domains) { const r = byId.get(id); if (r) d.update(T, dt, r) }
    for (const g of W.goals.values()) g.update(T, dt);
    W.update(T, dt);
    for (let k = fireworks.length - 1; k >= 0; k--) { const f = fireworks[k]; f.t -= dt; if (f.t <= 0) { const p = f.p ? f.p.clone().add(new THREE.Vector3((rnd() - .5) * 14, rnd() * 8, (rnd() - .5) * 14)) : W.fireworksAt(rnd); burst(p, 130, [['#ffd46b', '#fff'], ['#ff7a8a', '#ffd0d8'], ['#7ad8ff', '#ffffff'], ['#b79bff', '#ffe9a8']][f.k % 4], 12 * (TH.fx ?? 1), 4 * (TH.fx ?? 1), 1.4); tone(392 + rnd() * 300, 0, .5, .03); fireworks.splice(k, 1) } }
    for (let i = 0; i < PN; i++) { const o = pv[i]; if (o.l <= 0) continue; o.l -= dt * o.d; o.vy -= o.g * dt; o.vx *= .985; o.vz *= .985; pPos[i * 3] += o.vx * dt; pPos[i * 3 + 1] += o.vy * dt; pPos[i * 3 + 2] += o.vz * dt; if (o.l <= 0) pPos[i * 3 + 1] = -9999; else { pCol[i * 3] *= .993; pCol[i * 3 + 1] *= .99; pCol[i * 3 + 2] *= .985 } }
    pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true;
    // la cible suit le sol, la caméra glisse doucement vers ce que veut l'utilisateur
    if (followGround) camV.t.y = lerp(camV.t.y, W.ground(camV.t.x, camV.t.z) + 2, Math.min(1, dt * 3));
    const k = reduce ? 1 : 1 - Math.exp(-dt * 4);
    camS.t.lerp(camV.t, k); camS.R = lerp(camS.R, camV.R, k); camS.el = lerp(camS.el, camV.el, k); camS.theta = lerp(camS.theta, camV.theta, k);
    cam.position.set(camS.t.x + camS.R * Math.cos(camS.el) * Math.sin(camS.theta), camS.t.y + camS.R * Math.sin(camS.el), camS.t.z + camS.R * Math.cos(camS.el) * Math.cos(camS.theta));
    cam.position.y = Math.max(cam.position.y, W.floor(cam.position.x, cam.position.z) + 3);
    cam.lookAt(camS.t);
    composer.render();
    const rr = cvs.getBoundingClientRect();
    const place = (el, p, maxD) => { if (!el) return; const dist = cam.position.distanceTo(p); tmp.copy(p).project(cam); const show = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1 && dist < maxD; el.style.opacity = show ? 1 : 0; if (show) el.style.transform = `translate(${(tmp.x * .5 + .5) * rr.width}px,${(-tmp.y * .5 + .5) * rr.height}px) translate(-50%,-100%)` };
    for (const [id, d] of W.domains) place(tagEls.get('r' + id), d.anchor(), 340);
    for (const [id, t] of W.tasks) { const el = tagEls.get('t' + id); if (t.gone) { if (el) el.style.opacity = 0 } else place(el, t.anchor(), 150) }
  }
  function frame() { if (!running) return; step(Math.min(.05, clock.getDelta())); raf = requestAnimationFrame(frame) }
  frame();

  const asp = () => cam.aspect;
  return {
    sync,
    /** Rend une image immédiatement (captures, tests). */
    renderNow(dt = 1 / 60) { step(dt) },
    home() { focusOn(W.home(asp())); SFX.pop() },
    overview() { const o = W.overview(asp()); focusOn({ ...o, theta: camV.theta }); SFX.pop() },
    focusResident(id) { focusOn(W.focusDomain(id, asp())) },
    focusGoal(id) { focusOn(W.focusGoal(id, asp())) },
    focusTask(id) { focusOn(W.focusTask(id, asp())) },
    focusRefuge() { focusOn(W.focusRefuge(asp())) },
    focusFlame() { focusOn(W.focusFlame(asp())) },
    focusLastItem() { setTimeout(() => focusOn(W.focusItem(asp())), 80) },
    habitDone(id, color) {
      W.lanterns.get(id)?.celebrate(); SFX.grow(); try { navigator.vibrate?.([15, 40, 25]) } catch { /* pas de vibreur */ }
      const d = W.domains.get(id); focusOn(W.focusDomain(id, asp())); if (d) burst(d.anchor(), 70, ['#ffd46b', '#ffffff', color], 7, 3);
    },
    taskDone(id) { const t = W.clearTask(id); if (!t) return; SFX.pop(); setTimeout(() => tone(1320, 0, .3, .05), 90) },
    goalStep(id, reached) { const g = W.goals.get(id); if (!g) return; g.setStage(reached, true); focusOn(W.focusGoal(id, asp())); SFX.wind(); setTimeout(SFX.chime, 900); if (reached >= 4) setTimeout(() => { SFX.fanfare(); for (let k = 0; k < 5; k++) fireworks.push({ t: k * .35, k, p: g.anchor().add(new THREE.Vector3(0, 10, 0)) }) }, 3000) },
    celebrate() { SFX.fanfare(); for (let k = 0; k < 6; k++) fireworks.push({ t: k * .4, k, p: null }) },
    fanfare() { SFX.fanfare() },
    pop() { SFX.pop() },
    setSound(on) { sound = on },
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect();
      cvs.removeEventListener('pointerdown', onDown); cvs.removeEventListener('pointermove', onMove); cvs.removeEventListener('pointerup', onUp); cvs.removeEventListener('pointercancel', onCancel);
      cvs.removeEventListener('wheel', onWheel); cvs.removeEventListener('keydown', onKey); cvs.removeEventListener('contextmenu', noMenu);
      for (const e of tagEls.values()) e.remove(); tagEls.clear();
      R.dispose(); AC?.close?.();
    },
  };
}
