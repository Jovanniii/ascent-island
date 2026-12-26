import * as THREE from 'three';
// L'île vivante : scène 3D reprise du prototype validé par Victor, rendue dynamique.
// - Une île montagneuse dans la mer, une seule vallée, un seul village.
// - Habitants : chaque habitude a un domaine (ferme, boulangerie, piste, port, ruches, potager)
//   qui vit selon la forme et le niveau de l'habitant, et une lanterne autour du feu du village.
// - Flamme de série : le feu de joie au centre du village (feu, braise ou éteint).
// - Objectifs : jusqu'à trois sommets, la cordée monte de camp en camp (4 étapes).
// - Tâches : des moutons égarés ; un orage silencieux si c'est urgent.
// - Achats et récompenses : rejoignent le village (ou la baie, le cap, la montagne).
// Les entités se créent et disparaissent à la volée (syncResidents, syncGoals, syncTasks).
// Fichier JavaScript volontairement proche du prototype ; son interface est typée dans island.d.ts.

// Contour du monde : 'ile' (mer tout autour) ou 'ouvert' (paysage sans bord, montagnes au loin).
export const CONTOUR = 'ile';

/* ---------- relief ---------- */
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) };
const sm = t => t * t * (3 - 2 * t);
const sat = t => Math.max(0, Math.min(1, t));
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi); const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf }
const fbm = (x, y) => vnoise(x, y) * .5 + vnoise(x * 2.1, y * 2.1) * .25 + vnoise(x * 4.3, y * 4.3) * .125 + vnoise(x * 8.7, y * 8.7) * .0625;
const ridge = (x, y) => { let s = 0, a = .5, f = 1; for (let o = 0; o < 4; o++) { const n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1); s += n * n * a; a *= .5; f *= 2.2 } return s };
const PEAKS = [
  { x: -40, z: -58, h: 74, r: 48 },  // objectif 1
  { x: 42, z: -46, h: 62, r: 42 },   // objectif 2
  { x: 0, z: -84, h: 92, r: 52 },   // grand sommet (téléphérique)
  { x: -88, z: -8, h: 32, r: 40 }, { x: 86, z: 14, h: 26, r: 38 }, { x: 64, z: 78, h: 20, r: 24 }, // collines et cap
];
const V = { x: -14, z: 34 };               // le village
const CAPE = { x: 70, z: 84 };              // le cap du phare
const BAY = { x: 24, z: 104 };              // la baie, à l'embouchure
const FARM = { x: -50, z: 56 };             // la ferme (Marius)
const BAKERY = { x: -14, z: 18 };           // la boulangerie (Rose), au bord de la place
const SKI = { top: { x: 4, z: -72 }, base: { x: -2, z: -44 } }; // la piste (Léo)
const REFUGE = { x: 4, z: 20 };             // le refuge des souvenirs
const PORT = { x: 8, z: 80 };               // la cabane du pêcheur, au bord de la baie
const HIVES = { x: -66, z: -26 };           // les ruches, sur la colline ouest
const GARDEN = { x: 34, z: 66 };            // le potager, au bord de la rivière
// emplacements possibles des moutons égarés (tâches) : prairies et alpages
const TASK_SPOTS = [[-30, 74], [-4, -28], [52, 6], [-40, 4], [34, 20], [-62, 8], [44, 40], [-22, 58], [6, 50], [-44, -12], [58, 30], [-8, -10], [-74, 40], [38, -6], [54, 48], [-50, 22]];
// tâches : moutons égarés ; orage silencieux si c'est urgent
const riverX = z => 20 + Math.sin(z * .05) * 5;
const ISL = { cx: 0, cz: -4, rx: 122, rz: 110 };
function coast(x, z) { // > 1 : mer
  let e = Math.hypot((x - ISL.cx) / ISL.rx, (z - ISL.cz) / ISL.rz) + (fbm(x * .018 + 3, z * .018) - .5) * .32;
  e += .2 * Math.exp(-((x - BAY.x) ** 2 / 700 + (z - BAY.z) ** 2 / 420));
  e -= .1 * Math.exp(-((x - CAPE.x) ** 2 / 500 + (z - CAPE.z) ** 2 / 500));
  return e;
}
function rawH(x, z) {
  let mx = 0, sum = 0;
  for (const p of PEAKS) { const d = Math.hypot((x - p.x) / p.r, (z - p.z) / p.r); const v = p.h * Math.pow(Math.max(0, 1 - d), 1.45); sum += v; if (v > mx) mx = v }
  let h = mx + .18 * (sum - mx);
  h += ridge(x * .02, z * .02) * (4 + h * .3) - h * .1;
  h += fbm(x * .03 + 7, z * .03) * 2.4 + 2.2;
  return h;
}
const vBase = rawH(V.x, V.z);
function H(x, z) {
  let h = rawH(x, z);
  const dv = Math.hypot(x - V.x, z - V.z); if (dv < 38) h = h + (vBase + .2 - h) * sm(sat((38 - dv) / 16));
  if (z > -40) { const d = Math.abs(x - riverX(z)); if (d < 6) h -= 1.8 * sm((6 - d) / 6) }
  if (CONTOUR === 'ile') { const e = coast(x, z), m = sm(sat((1.03 - e) / .17)); h = h * m + (-12 - (e - 1) * 30) * (1 - m) }
  return h;
}

export { H };

export default {
  title: 'L\u2019île', loading: 'Le soleil se lève sur l\u2019île…', loadBg: 'linear-gradient(#3d78c9,#9cc9ee 55%,#ffe0b0)',
  goalIcon: '⛰', stageWord: 'Camp', exposure: 1.02, bloom: [.45, .5, .86],
  sky: { top: '#3b6fc4', mid: '#8fc2ee', hor: '#ffe3bd', low: '#a6d4e6', sunDir: [-.55, .52, .62], fog: '#cfe3ee', fogNear: 360, fogFar: 1300, hemi: ['#d8ecff', '#d6b48c', 1.1], sunColor: '#fff0d6', sunPower: 3.1, rim: '#9fc4ff' },
  shadow: { center: [0, 15, -10], size: 150 },
  popY: 6, tagY: 7, fx: 1.2, particleSize: 1.3,

  build(k) {
    const { S, M, G, shadowed, rng, rnd, textSprite, burst, reduce, SFX } = k;
    const d3 = new THREE.Object3D();
    /* terrain */
    const SIZE = CONTOUR === 'ile' ? 360 : 620, N = CONTOUR === 'ile' ? 170 : 210, CX = 0, CZ = -2;
    const pos = new Float32Array(N * N * 6 * 3), col = new Float32Array(N * N * 6 * 3);
    const hg = []; for (let j = 0; j <= N; j++) { hg.push([]); for (let i = 0; i <= N; i++) { const x = CX - SIZE / 2 + i / N * SIZE, z = CZ - SIZE / 2 + j / N * SIZE; hg[j].push([x, H(x, z), z]) } }
    const C = h => new THREE.Color(h);
    const cMeadow = C('#8fc76a'), cMeadow2 = C('#b4d27a'), cForest = C('#5a9256'), cRock = C('#bcae9e'), cRock2 = C('#9a948f'), cSnow = C('#fffdf8'), cSand = C('#f2deb0'), cWet = C('#d9c79a'), cShal = C('#8fe0d2'), cDeep = C('#2f86a6'), c = new THREE.Color();
    const nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    let q = 0;
    for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) {
      const a = hg[j][i], b = hg[j][i + 1], cc = hg[j + 1][i + 1], d = hg[j + 1][i];
      for (const tri of (i + j) % 2 ? [[a, d, b], [b, d, cc]] : [[a, d, cc], [a, cc, b]]) {
        e1.set(tri[1][0] - tri[0][0], tri[1][1] - tri[0][1], tri[1][2] - tri[0][2]); e2.set(tri[2][0] - tri[0][0], tri[2][1] - tri[0][1], tri[2][2] - tri[0][2]); nrm.crossVectors(e1, e2).normalize(); if (nrm.y < 0) nrm.negate();
        const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, z = (tri[0][2] + tri[1][2] + tri[2][2]) / 3, sl = nrm.y;
        const n = fbm(x * .05, z * .05), snowLine = 54 + n * 14 - (1 - sl) * 6;
        if (y < -4) c.copy(cDeep).lerp(cShal, sat((y + 12) / 8));
        else if (y < -.4) c.copy(cShal).lerp(cWet, sat((y + 4) / 3.6));
        else if (y < 1.8 && sl > .6) c.copy(cSand).lerp(cMeadow2, sat((y - .9) / .9));
        else if (y > snowLine && sl > .3) c.copy(cSnow);
        else if (sl < .72 || y > 50) c.copy(cRock).lerp(cRock2, sat(n * 1.4 - .2 + (1 - sl) * .5));
        else if (y > 12 + n * 8) c.copy(cForest).lerp(cMeadow, Math.max(0, .45 - (y - 12) / 60));
        else c.copy(cMeadow).lerp(cMeadow2, n);
        for (const v of tri) { pos.set(v, q * 3); col.set([c.r, c.g, c.b], q * 3); q++ }
      }
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, M('#fff', { vertexColors: true })); terrain.receiveShadow = true; terrain.castShadow = true; S.add(terrain);

    /* mer (ou montagnes lointaines si le contour est ouvert) */
    let seaU = null;
    if (CONTOUR === 'ile') {
      const seaG = new THREE.PlaneGeometry(2400, 2400, 120, 120);
      const seaM = new THREE.MeshStandardMaterial({ color: '#3fb0c8', emissive: '#0f5c78', emissiveIntensity: .25, roughness: .2, metalness: .15, flatShading: true, transparent: true, opacity: .8 });
      seaM.onBeforeCompile = sh => { sh.uniforms.T = { value: 0 }; seaU = sh.uniforms; sh.vertexShader = 'uniform float T;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat dd=length(position.xy);float ww=smoothstep(40.,200.,dd);transformed.z+=(sin(position.x*.045+T*.9)*.55+sin(position.y*.06+T*1.2)*.4+sin((position.x+position.y)*.11+T*1.7)*.18)*ww;') };
      const sea = new THREE.Mesh(seaG, seaM); sea.rotation.x = -Math.PI / 2; sea.position.y = -.25; sea.receiveShadow = true; S.add(sea);
      // îlots au large
      const ir = rng(21); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + ir(), r = 230 + ir() * 120, s = 6 + ir() * 12; const g = new THREE.Group(); const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M('#a89a90')); rk.scale.y = .55; g.add(rk); const top = new THREE.Mesh(new THREE.ConeGeometry(s * .8, s * .5, 6), M('#7fb466')); top.position.y = s * .5; g.add(top); for (let t = 0; t < 3; t++) { const tr = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.5, 6), M('#4f8a56')); tr.position.set((ir() - .5) * s * .6, s * .75 + 1.8, (ir() - .5) * s * .6); g.add(tr) } g.position.set(Math.cos(a) * r, -s * .1, Math.sin(a) * r); S.add(g) }
    } else {
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = 420 + rnd() * 140, h = 90 + rnd() * 140; const pk = new THREE.Mesh(new THREE.ConeGeometry(80 + rnd() * 60, h, 6), M('#9fa8c4')); pk.position.set(Math.cos(a) * r, h / 2 - 10, Math.sin(a) * r); pk.rotation.y = rnd() * 3; S.add(pk) }
    }

    /* rivière, de la montagne à la baie */
    const water = new THREE.MeshStandardMaterial({ color: '#7fd4ec', emissive: '#2f8fb8', emissiveIntensity: .35, roughness: .08, metalness: .3, flatShading: true });
    const rv = [], ri = []; let rn = 0;
    for (let z = -38; z <= 112; z += 2) { const x = riverX(z), y = Math.max(-.1, H(x, z) + .3); const dx = Math.cos(z * .05) * .25; rv.push(x - 1.7, y, z - dx, x + 1.7, y, z + dx); if (rn) ri.push(rn * 2 - 2, rn * 2, rn * 2 - 1, rn * 2 - 1, rn * 2, rn * 2 + 1); rn++ }
    const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rgeo.setIndex(ri); rgeo.computeVertexNormals(); S.add(new THREE.Mesh(rgeo, water));
    const wfall = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 14), new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: .7 })); wfall.position.set(riverX(-40), H(riverX(-40), -42) - 4, -40); S.add(wfall);

    /* forêt, plus clairsemée */
    const pineG = new THREE.ConeGeometry(1.9, 4.2, 7); pineG.translate(0, 4.6, 0); const pineG2 = new THREE.ConeGeometry(1.4, 3.4, 7); pineG2.translate(0, 7, 0); const trunkG = new THREE.CylinderGeometry(.25, .3, 2.6, 5); trunkG.translate(0, 1.3, 0);
    const MAXT = 900, pinesA = new THREE.InstancedMesh(pineG, M('#3f7a56'), MAXT), pinesB = new THREE.InstancedMesh(pineG2, M('#4e8c5f'), MAXT), trunks = new THREE.InstancedMesh(trunkG, M('#6e4a36'), MAXT);
    let nt = 0; const tr = rng(5);
    for (let a = 0; a < 9000 && nt < MAXT; a++) {
      const x = CX - SIZE / 2 + tr() * SIZE, z = CZ - SIZE / 2 + tr() * SIZE, y = H(x, z);
      if (y < 3 || y > 48) continue; if (fbm(x * .03, z * .03) < .5) continue; if (Math.hypot(x - V.x, z - V.z) < 44 || Math.hypot(x - FARM.x, z - FARM.z) < 22 || Math.hypot(x - PORT.x, z - PORT.z) < 16 || Math.hypot(x - HIVES.x, z - HIVES.z) < 14 || Math.hypot(x - GARDEN.x, z - GARDEN.z) < 16 || TASK_SPOTS.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 5) || (Math.abs(x - SKI.base.x) < 16 && z > SKI.top.z - 4 && z < SKI.base.z + 8)) continue; if (Math.abs(x - riverX(z)) < 6) continue;
      const yx = H(x + 1, z) - y, yz = H(x, z + 1) - y; if (Math.hypot(yx, yz) > 1.1) continue;
      d3.position.set(x, y - .2, z); d3.rotation.y = tr() * 6; d3.scale.setScalar(.7 + tr() * .8); d3.updateMatrix();
      pinesA.setMatrixAt(nt, d3.matrix); pinesB.setMatrixAt(nt, d3.matrix); trunks.setMatrixAt(nt, d3.matrix); nt++;
    }
    [pinesA, pinesB, trunks].forEach(m => { m.count = nt; m.castShadow = true; m.receiveShadow = true; S.add(m) });
    const rockI = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M('#9a8a88'), 160); let nr = 0;
    for (let a = 0; a < 3000 && nr < 160; a++) { const x = CX - SIZE / 2 + tr() * SIZE, z = CZ - SIZE / 2 + tr() * SIZE, y = H(x, z); if (y < -1 || y > 70 || Math.hypot(x - V.x, z - V.z) < 40 || Math.hypot(x - FARM.x, z - FARM.z) < 20 || Math.hypot(x - PORT.x, z - PORT.z) < 14 || Math.hypot(x - HIVES.x, z - HIVES.z) < 12 || Math.hypot(x - GARDEN.x, z - GARDEN.z) < 14) continue; d3.position.set(x, y, z); d3.rotation.set(tr() * 3, tr() * 3, 0); d3.scale.set(1 + tr() * 2.5, .6 + tr(), 1 + tr() * 2); d3.updateMatrix(); rockI.setMatrixAt(nr++, d3.matrix) }
    rockI.count = nr; rockI.castShadow = rockI.receiveShadow = true; S.add(rockI);

    /* nuages accrochés aux sommets */
    const cgeo = new THREE.IcosahedronGeometry(1, 2), cmat = M('#ffffff', { emissive: '#fff1e6', emissiveIntensity: .3, roughness: 1 }), clouds = [];
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group(), pk = PEAKS[i % 3], a = rnd() * 6.283, r = pk.r * (.6 + rnd() * .4), y = pk.h * (.55 + rnd() * .3);
      for (let j = 0; j < 6; j++) { const m = new THREE.Mesh(cgeo, cmat), s = 3 + rnd() * 4; m.scale.set(s * 1.3, s * .55, s); m.position.set((j - 2.5) * 5, rnd() * 1.5, (rnd() - .5) * 4); m.castShadow = true; g.add(m) }
      g.position.set(pk.x + Math.cos(a) * r, y, pk.z + Math.sin(a) * r); S.add(g); clouds.push({ g, pk, a, r, y, sp: (.02 + rnd() * .02) * (rnd() < .5 ? 1 : -1) });
    }

    /* vie : aigles, mouettes, bouquetins */
    const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.5, 0, 0, .6, 2.6, .1, -.1, 0, 0, .6, 2.6, .1, -.1, 2.2, 0, .4], 3)); wingG.computeVertexNormals();
    const bird = (cl, s) => { const m = new THREE.MeshStandardMaterial({ color: cl, side: THREE.DoubleSide, flatShading: true }); const g = new THREE.Group(), b = new THREE.Mesh(new THREE.ConeGeometry(.35, 2, 5), m); b.rotation.x = Math.PI / 2; const L = new THREE.Mesh(wingG, m), R2 = new THREE.Mesh(wingG, m); R2.scale.x = -1; g.add(b, L, R2); g.scale.setScalar(s); S.add(g); return { g, L, R: R2 } };
    const eagles = [0, 1, 2].map(j => ({ ...bird('#4a3646', 1.6), c: PEAKS[j], a: j * 2, r: 26 + j * 8, y: PEAKS[j].h * .75 + j * 6, sp: .2 + j * .03 }));
    const gulls = CONTOUR === 'ile' ? [0, 1, 2, 3].map(j => ({ ...bird('#ffffff', .9), c: { x: BAY.x, z: BAY.z }, a: j * 1.6, r: 14 + j * 5, y: 10 + j * 2.5, sp: .45 + j * .05 })) : [];
    const ibexM = M('#b08a68'), ibexes = [[-52, -40], [50, -30]].map(([x, z]) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(.8, .7, 1.6), ibexM); b.position.y = 1.1; const h = new THREE.Mesh(new THREE.BoxGeometry(.4, .5, .6), ibexM); h.position.set(0, 1.6, -.9); const horn = new THREE.Mesh(new THREE.TorusGeometry(.5, .08, 3, 8, Math.PI), M('#5a4636')); horn.position.set(0, 2, -.6); horn.rotation.y = Math.PI / 2; g.add(b, h, horn); for (const [lx, lz] of [[-.25, -.6], [.25, -.6], [-.25, .6], [.25, .6]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.15, .8, .15), ibexM); l.position.set(lx, .4, lz); g.add(l) } g.position.set(x, H(x, z), z); g.scale.setScalar(1.4); shadowed(g); S.add(g); return { g } });

    /* ---------- objectifs : sommets, cordée, camps ---------- */
    function makeGoal(gi, name, color) {
      const GG = new THREE.Group(); S.add(GG); const pk = PEAKS[gi];
      let best = { y: -1 }; for (let a = 0; a < 400; a++) { const x = pk.x + (hash2(a, gi) - .5) * 30, z = pk.z + (hash2(gi, a) - .5) * 30, y = H(x, z); if (y > best.y) best = { x, y, z } }
      const base = [{ x: -30, z: 6 }, { x: 30, z: 2 }, { x: 14, z: -14 }][gi];
      const path = []; const NP = 90;
      for (let s = 0; s <= NP; s++) { const t = s / NP, e = Math.pow(t, .9); let x = base.x + (best.x - base.x) * e, z = base.z + (best.z - base.z) * e; const px = -(best.z - base.z), pz = best.x - base.x, pl = Math.hypot(px, pz); const zig = Math.sin(t * Math.PI * 9) * 7 * (1 - t * .8); x += px / pl * zig; z += pz / pl * zig; path.push(new THREE.Vector3(x, H(x, z) + .3, z)) }
      path[NP].set(best.x, best.y + .2, best.z);
      const curve = new THREE.CatmullRomCurve3(path);
      // balises de la trace (lumières quand le chemin est parcouru)
      const NM = 70, marks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.32, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0, flatShading: true }), NM);
      for (let m = 0; m < NM; m++) { const p = curve.getPoint(m / (NM - 1)); d3.position.set(p.x, H(p.x, p.z) + .45, p.z); d3.scale.setScalar(1); d3.rotation.set(0, 0, 0); d3.updateMatrix(); marks.setMatrixAt(m, d3.matrix); marks.setColorAt(m, new THREE.Color('#f3e6da')) }
      GG.add(marks);
      // camps : 3 camps + sommet
      const camps = [.25, .5, .75, 1].map((t, ci) => {
        const p = curve.getPoint(t), g = new THREE.Group(); g.position.set(p.x, H(p.x, p.z), p.z); GG.add(g);
        if (ci < 3) {
          const tent = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.2, 4), M(color)); tent.position.set(1.5, 1.1, 0); tent.rotation.y = Math.PI / 4; g.add(tent);
          const glowT = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.3, 4), G('#ffcf7a', 0)); glowT.position.set(1.5, .65, .9); glowT.rotation.y = Math.PI / 4; g.add(glowT);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 3.4, 4), M('#4a3a48')); pole.position.set(-1, 1.7, 0); g.add(pole);
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .8), new THREE.MeshStandardMaterial({ color: color, side: THREE.DoubleSide })); flag.position.set(-.3, 3, 0); flag.visible = false; g.add(flag);
          const l = new THREE.PointLight('#ffb867', 0, 14, 1.6); l.position.set(1.5, 2, 1.5); g.add(l);
          shadowed(g); return { g, glowT, flag, l };
        }
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 8, 5), M('#4a3a48')); pole.position.y = 4; g.add(pole);
        const fg = new THREE.PlaneGeometry(4.4, 2.5, 8, 2); fg.translate(2.2, 0, 0); const fbase = Float32Array.from(fg.attributes.position.array);
        const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: color, side: THREE.DoubleSide, flatShading: true })); flag.position.set(.1, 6.8, 0); g.add(flag);
        const fire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), G('#ffbf5a', 0)); fire.position.set(-2, 1.2, 1); g.add(fire);
        const l = new THREE.PointLight('#ffb050', 0, 30, 1.4); l.position.set(-2, 3, 1); g.add(l);
        const sp = textSprite(name, 15); sp.position.set(0, 13, 0); g.add(sp);
        shadowed(g); return { g, flag, fg, fbase, fire, l, summit: true };
      });
      // cordée : trois alpinistes encordés
      const jackets = [color, '#ffd166', '#7bd389'];
      const climbers = jackets.map(cl => {
        const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(1.2);
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.42, .7, 3, 8), M(cl)); torso.position.y = 1.5; body.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(.36, 8, 6), M('#f2c4a0')); head.position.y = 2.42; body.add(head);
        const hat = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M('#fff3e4')); hat.position.y = 2.48; body.add(hat);
        const pack = new THREE.Mesh(new THREE.BoxGeometry(.7, .9, .45), M('#6a4a3a')); pack.position.set(0, 1.65, .45); body.add(pack);
        const legs = [-.2, .2].map(x => { const lg = new THREE.BoxGeometry(.26, .9, .3); lg.translate(0, -.45, 0); const l = new THREE.Mesh(lg, M('#3a3550')); l.position.set(x, 1.05, 0); body.add(l); return l });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 4), G('#fff3c0', 3)); lamp.position.set(0, 2.55, -.36); body.add(lamp);
        shadowed(g); GG.add(g); return { g, body, legs, step: 0 };
      });
      const ropeG = new THREE.BufferGeometry(); ropeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      const rope = new THREE.Line(ropeG, new THREE.LineBasicMaterial({ color: '#ff5a5a' })); rope.frustumCulled = false; GG.add(rope);
      const hit = new THREE.Group(); const hs = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.add(hs); GG.add(hit);
      const hs2 = new THREE.Mesh(new THREE.SphereGeometry(12, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hs2.position.copy(camps[3].g.position).add(new THREE.Vector3(0, 6, 0)); hit.add(hs2);
      const o = {
        root: GG, hit, s: 0, target: 0, stage: 0, curve, camps, climbers, marks, NM,
        anchor() { return curve.getPoint(Math.max(0, Math.min(1, this.s))).clone() },
        setStage(n, anim) { this.stage = n; this.target = n / 4; if (!anim) this.s = this.target; this.paint() },
        paint() {
          const lit = this.target; for (let m = 0; m < NM; m++) { marks.setColorAt(m, new THREE.Color(m / (NM - 1) <= lit + .001 ? '#ffd27a' : '#e9dcd4')) } marks.instanceColor.needsUpdate = true;
          marks.material.emissiveIntensity = .0;
          camps.forEach((cp, ci) => { const on = ci < this.stage; if (cp.summit) { cp.fire.material.emissiveIntensity = on ? 3 : 0; cp.l.intensity = on ? 60 : 0; cp.flag.material.color.set(on ? color : '#d8cfd8') } else { cp.glowT.material.emissiveIntensity = on ? 2.8 : 0; cp.l.intensity = on ? 22 : 0; cp.flag.visible = on } });
        },
        update(T, dt) {
          const moving = Math.abs(this.target - this.s) > .0005;
          if (moving) { const dir = Math.sign(this.target - this.s); this.s += dir * Math.min(Math.abs(this.target - this.s), dt * .055); if (Math.abs(this.target - this.s) < .0005) { this.s = this.target; const p = this.anchor(); burst(p.clone().add(new THREE.Vector3(0, 3, 0)), 90, ['#ffd46b', '#ffffff', color], 10, 6) } }
          const rp = ropeG.attributes.position.array;
          climbers.forEach((c, ci) => {
            const t = Math.max(0, Math.min(1, this.s - ci * .012)), p = curve.getPoint(t), p2 = curve.getPoint(Math.min(1, t + .01));
            c.g.position.set(p.x + (ci === 0 ? 0 : (ci - 1.5) * .3), H(p.x, p.z) + .05, p.z); c.g.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z) + Math.PI;
            c.step += dt * (moving ? 9 : 0); const s = Math.sin(c.step + ci) * .5; c.legs[0].rotation.x = s; c.legs[1].rotation.x = -s;
            c.body.position.y = moving ? Math.abs(Math.sin(c.step + ci)) * .12 : 0; c.body.rotation.x = moving ? -.22 : 0;
            rp[ci * 3] = c.g.position.x; rp[ci * 3 + 1] = c.g.position.y + 1.7; rp[ci * 3 + 2] = c.g.position.z;
          });
          ropeG.attributes.position.needsUpdate = true;
          hs.position.copy(climbers[0].g.position);
          const sc = camps[3]; const fa = sc.fg.attributes.position.array; for (let i = 0; i < fa.length; i += 3) fa[i + 2] = Math.sin(sc.fbase[i] * 1.6 - T * 5) * sc.fbase[i] * .12; sc.fg.attributes.position.needsUpdate = true;
          if (this.stage >= 4) { sc.fire.scale.setScalar(1 + Math.sin(T * 12) * .15); sc.l.intensity = 55 + Math.sin(T * 9) * 10 }
          camps.forEach(cp => { if (!cp.summit && cp.flag.visible) cp.flag.rotation.y = Math.sin(T * 3) * .3 });
        },
      };
      return o;
    }


    /* ---------- le village : feu de joie (la flamme), lanternes des habitudes, achats ---------- */
    const wood = M('#c98a5a'), wood2 = M('#a86e46'), stone = M('#cbbdb2'), white = M('#fbf1e6'), dark = M('#3a3550'), win = G('#ffd58a', 1.8);
    const roofM = ['#c94f3d', '#ff8fb0', '#2f7fd6', '#2fa39a', '#e9a53c', '#5aa04a', '#d4554a', '#c9634a', '#5f7fb8'].map(c => M(c)), green = M('#4f9a5c');
    const MAKERS = {
      chalet(h, big) { const g = new THREE.Group(), s = big ? 1.35 : 1; const base = new THREE.Mesh(new THREE.BoxGeometry(3.6 * s, .8, 3 * s), stone); base.position.y = .4; const b = new THREE.Mesh(new THREE.BoxGeometry(3.4 * s, 2.4 * s, 2.8 * s), wood); b.position.y = .8 + 1.2 * s; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 2.7 * s, 1.8 * s, 4, 1), roofM[h]); r.rotation.y = Math.PI / 4; r.scale.z = .75; r.position.y = .8 + 2.4 * s + .9 * s; const w1 = new THREE.Mesh(new THREE.BoxGeometry(.7, .6, .1), win); w1.position.set(-.7 * s, 1.9 * s, 1.42 * s); const w2 = w1.clone(); w2.position.x = .7 * s; const ch = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.4, .5), stone); ch.position.set(.9 * s, .8 + 3.2 * s, -.4 * s); const bal = new THREE.Mesh(new THREE.BoxGeometry(3.6 * s, .15, .7), wood2); bal.position.set(0, 1.3 * s, 1.65 * s); g.add(base, b, r, w1, w2, ch, bal); g.userData.chimney = new THREE.Vector3(.9 * s, .8 + 4 * s, -.4 * s); return g },
      cloture() { const g = new THREE.Group(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 1.6 + 2.6, p = new THREE.Mesh(new THREE.BoxGeometry(.18, 1, .18), wood2); p.position.set(Math.cos(a) * 5, .5, Math.sin(a) * 5); g.add(p); if (i) { const r = new THREE.Mesh(new THREE.BoxGeometry(.1, .12, 2.3), wood2); r.position.set(Math.cos(a - .057) * 5, .75, Math.sin(a - .057) * 5); r.rotation.y = -a + .06; g.add(r) } } return g },
      banc() { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, .15, .5), wood2); s.position.y = .55; const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, .5, .1), wood2); b.position.set(0, .9, -.22); g.add(s, b); return g },
      chevre() { return animal('#f4efe6', .8, true) }, vache() { return animal('#fbf6f0', 1.25, false, '#7a4a32') }, cerf() { return animal('#a8744e', 1.15, true) },
      moutons() { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const s = animal('#ffffff', .75, false); s.position.set((i % 3) * 1.6 - 1.6, 0, Math.floor(i / 3) * 1.6); g.add(s) } return g },
      marmottes() { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.25, .35, 3, 6), M('#b0855a')); m.position.set(i * .7, .45, 0); g.add(m) } return g },
      lanternes() { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 4), dark); p.position.set(i * 1.8 - 1.8, 1.2, 0); const l = new THREE.Mesh(new THREE.IcosahedronGeometry(.28, 0), G('#ffc46b', 2.6)); l.position.set(i * 1.8 - 1.8, 2.5, 0); g.add(p, l) } return g },
      potager() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(3.2, .3, .6), M('#8a5a3a')); r.position.set(0, .15, i * .9); g.add(r); for (let j = 0; j < 5; j++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(.25, 0), i % 2 ? green : M('#ff8a4c')); p.position.set(j * .7 - 1.4, .45, i * .9); g.add(p) } } return g },
      fontaine() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, .7, 10), stone); b.position.y = .35; const w = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .1, 10), G('#8fe0ff', .6)); w.position.y = .66; const c = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, 1.6, 6), stone); c.position.y = 1.2; g.add(b, w, c); g.userData.spout = new THREE.Vector3(0, 2, 0); return g },
      ruches() { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.45, .55, .9, 8), M('#e9b44c')); r.position.set(i * 1.1 - 1.1, .45, 0); const t = new THREE.Mesh(new THREE.ConeGeometry(.55, .4, 8), M('#c98a3a')); t.position.set(i * 1.1 - 1.1, 1.1, 0); g.add(r, t) } return g },
      moulin() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.4), stone); b.position.y = 1.3; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 2.2, 1.5, 4), roofM[0]); r.rotation.y = Math.PI / 4; r.position.y = 3.35; const wheel = new THREE.Group(); wheel.position.set(1.6, 1.4, 0); const rim = new THREE.Mesh(new THREE.TorusGeometry(1.3, .12, 4, 14), wood2); rim.rotation.y = Math.PI / 2; wheel.add(rim); for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.5, .3), wood2); sp.rotation.x = i * Math.PI / 6; wheel.add(sp) } g.add(b, r, wheel); g.userData.spin = wheel; return g },
      verger() { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const t = tree('#6faa5a', true); t.position.set((i % 3) * 2.4 - 2.4, 0, Math.floor(i / 3) * 2.4); g.add(t) } return g },
      cerisier() { return tree('#ffb3c7', false, 1.4) },
      chapelle() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 4), white); b.position.y = 1.4; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 2.3, 1.6, 4), M('#7a6a8a')); r.rotation.y = Math.PI / 4; r.scale.z = 1.5; r.position.y = 3.6; const t = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 1.1), white); t.position.set(0, 2.8, -1.8); const sp = new THREE.Mesh(new THREE.ConeGeometry(.9, 2.2, 4), M('#7a6a8a')); sp.position.set(0, 5.7, -1.8); sp.rotation.y = Math.PI / 4; const bell = new THREE.Mesh(new THREE.SphereGeometry(.3, 6, 4), G('#ffd46b', 1.4)); bell.position.set(0, 4.1, -1.25); const w = new THREE.Mesh(new THREE.CircleGeometry(.4, 8), win); w.position.set(0, 2.2, 2.01); g.add(b, r, t, sp, bell, w); return g },
      grange() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3, 3.4), M('#a8503f')); b.position.y = 1.5; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 3.4, 2, 4), M('#5a4a52')); r.rotation.y = Math.PI / 4; r.scale.z = .8; r.position.y = 4; const d = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2, .1), white); d.position.set(0, 1, 1.71); g.add(b, r, d); return g },
      four() { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), stone); const m = new THREE.Mesh(new THREE.CircleGeometry(.4, 8, 0, Math.PI), G('#ff9a3d', 2.5)); m.position.set(0, 0, 1.08); g.add(d, m); return g },
      kiosque() { const g = new THREE.Group(); const f = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, .3, 8), wood2); f.position.y = .15; g.add(f); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 2.2, 4), white); p.position.set(Math.cos(a) * 1.8, 1.3, Math.sin(a) * 1.8); g.add(p); const l = new THREE.Mesh(new THREE.SphereGeometry(.12, 5, 4), G(['#ffd46b', '#ff8a8a', '#8ad8ff'][i % 3], 3)); l.position.set(Math.cos(a) * 2.1, 2.4, Math.sin(a) * 2.1); g.add(l) } const r = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 8), roofM[1]); r.position.y = 3; g.add(r); return g },
      balancoire() { const g = new THREE.Group(); [-1, 1].forEach(x => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 2.6, 4), wood2); p.position.set(x, 1.3, 0); g.add(p) }); const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, .12, .12), wood2); b.position.y = 2.6; const s = new THREE.Group(); s.position.y = 2.6; const seat = new THREE.Mesh(new THREE.BoxGeometry(.7, .08, .3), roofM[2]); seat.position.y = -1.8; s.add(seat); g.add(b, s); g.userData.swing = s; return g },
      observatoire() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 2.4, 10), white); b.position.y = 1.2; const d = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#9aa8c8', { metalness: .4, roughness: .4 })); d.position.y = 2.4; const t = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 1.8, 6), dark); t.position.set(.5, 3.2, 0); t.rotation.z = -.8; g.add(b, d, t); return g },
      clocher() { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7, 1.8), white); t.position.y = 3.5; const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3, 4), roofM[3]); top.rotation.y = Math.PI / 4; top.position.y = 8.5; const bell = new THREE.Mesh(new THREE.SphereGeometry(.45, 6, 4), G('#ffd46b', 2)); bell.position.y = 6; g.add(t, top, bell); for (let i = 0; i < 10; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.14, 5, 4), G(['#ffd46b', '#ff8a8a', '#8ad8ff', '#b79bff'][i % 4], 3)); const a = i / 10 * 6.283; l.position.set(Math.cos(a) * 3.5, 4 - Math.abs(Math.sin(a * 2)) * .6, Math.sin(a) * 3.5); g.add(l) } return g },
    };
    function animal(cl, s, horns, spots) { const g = new THREE.Group(), m = M(cl); const b = new THREE.Mesh(new THREE.BoxGeometry(.8, .7, 1.4), m); b.position.y = .85; const h = new THREE.Mesh(new THREE.BoxGeometry(.45, .45, .55), m); h.position.set(0, 1.2, -.85); g.add(b, h); if (spots) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.82, .4, .5), M(spots)); sp.position.set(0, .95, .2); g.add(sp) } if (horns) { const ho = new THREE.Mesh(new THREE.ConeGeometry(.08, .5, 4), M('#5a4636')); ho.position.set(.15, 1.55, -.8); const h2 = ho.clone(); h2.position.x = -.15; g.add(ho, h2) } for (const [x, z] of [[-.25, -.5], [.25, -.5], [-.25, .5], [.25, .5]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.15, .55, .15), m); l.position.set(x, .28, z); g.add(l) } g.scale.setScalar(s); g.userData.wander = true; return g }
    function tree(cl, fruit, s = 1) { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 1.4, 5), wood2); t.position.y = .7; const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), M(cl)); c.position.y = 2; g.add(t, c); if (fruit) for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.13, 5, 4), M('#e8463c')); const a = i * 1.3; f.position.set(Math.cos(a) * .9, 1.8 + (i % 2) * .5, Math.sin(a) * .9); g.add(f) } g.scale.setScalar(s); return g }


    // place du village
    const vroot = new THREE.Group(); vroot.position.set(V.x, vBase + .2, V.z); S.add(vroot);
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, .25, 16), M('#d9c7a6')); plaza.position.y = .05; plaza.receiveShadow = true; vroot.add(plaza);
    // feu de joie
    const fire = new THREE.Group(); vroot.add(fire);
    const ringS = new THREE.Group(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, st = new THREE.Mesh(new THREE.DodecahedronGeometry(.45, 0), stone); st.position.set(Math.cos(a) * 1.6, .3, Math.sin(a) * 1.6); ringS.add(st) } fire.add(ringS);
    const logM = new THREE.MeshStandardMaterial({ color: '#6a4030', emissive: '#ff4a14', emissiveIntensity: 0, flatShading: true });
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, 2.4, 6), logM); l.rotation.z = Math.PI / 2 - .5; l.rotation.y = i * Math.PI / 4 * 2 + .4; l.position.y = .55; fire.add(l) }
    const flames = new THREE.Group(); flames.position.y = .6; fire.add(flames);
    const fl = []; [['#ff4a10', 1, 2.8, 1.2, 0, 0], ['#ff7a1a', .7, 2.2, 1.3, .55, .3], ['#ff7a1a', .65, 2, 1.3, -.5, -.35], ['#ffa02a', .6, 2.4, 1.4, .1, -.55], ['#ffa02a', .55, 1.9, 1.4, -.2, .55], ['#ffe27a', .42, 1.6, 1.8, 0, 0]].forEach(([cl, r, h, e, x, z], i) => { const g = new THREE.ConeGeometry(r, h, 5); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, G(cl, e)); m.position.set(x, 0, z); m.userData.h = h; flames.add(m); fl.push(m) });
    const fireL = new THREE.PointLight('#ffa24a', 0, 34, 1.5); fireL.position.y = 3; fire.add(fireL);
    shadowed(ringS);
    const flameS = { state: 'feu', streak: 0, k: 0, full: false };
    // lanternes des habitudes, autour du feu
    // une lanterne par habitant, réparties autour du feu
    function makeLantern(hb, hi, count) {
      const a = hi / count * 6.283 + .4, g = new THREE.Group(); g.position.set(Math.cos(a) * 6.2, 0, Math.sin(a) * 6.2); vroot.add(g);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .14, 3.2, 5), dark); post.position.y = 1.6; g.add(post);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.55, .45, 4), dark); cap.position.y = 3.95; cap.rotation.y = Math.PI / 4; g.add(cap);
      const lampM = new THREE.MeshStandardMaterial({ color: hb.c, emissive: hb.c, emissiveIntensity: 0, flatShading: true }); const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(.62, 0), lampM); lamp.position.y = 3.35; g.add(lamp);
      shadowed(g);
      const hit = new THREE.Group(); const hs = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 5, 6), new THREE.MeshBasicMaterial({ visible: false })); hs.position.y = 2.5; hit.add(hs); g.add(hit);
      let glow = 0;
      return {
        hit, root: g, id: hb.id,
        anchor() { return vroot.position.clone().add(g.position).add(new THREE.Vector3(0, 3.5, 0)) },
        setDays() { },
        celebrate() { burst(this.anchor(), 60, [hb.c, '#ffffff', '#ffd46b'], 6, 3) },
        update(T, dt, h) { glow += ((h.done ? 1 : 0) - glow) * Math.min(1, dt * 4); lampM.emissiveIntensity = glow * (2.6 + Math.sin(T * 3 + hi) * .3); lamp.rotation.y = T * .6 + hi },
      };
    }
    // emplacements : spirale autour de la place, à l'écart de la rivière
    const slots = []; for (let i = 0; slots.length < 170 && i < 900; i++) { const a = i * 2.39996, r = 12.5 + 2.55 * Math.sqrt(i); const x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r; if (Math.abs(x - riverX(z)) < 7) continue; if (Math.hypot(x - BAKERY.x, z - BAKERY.z) < 8 || Math.hypot(x - REFUGE.x, z - REFUGE.z) < 8 || Math.hypot(x - FARM.x, z - FARM.z) < 20) continue; const y = H(x, z); if (y < 1.5) continue; if (Math.hypot(H(x + 1.5, z) - y, H(x, z + 1.5) - y) > 1.6) continue; slots.push([x, z]) }
    const vr = rng(77), items = [];
    function place(obj, x, z, faceCenter = true) { obj.position.set(x, H(x, z), z); if (faceCenter) obj.rotation.y = Math.atan2(V.x - x, V.z - z) + (vr() - .5) * .5; obj.userData.base = obj.position.clone(); S.add(obj); items.push(obj); return obj }
    function pop(obj, anim, bs = 1.35) { obj.userData.bs = bs; obj.userData.pop = anim ? 0 : 1; obj.scale.setScalar(anim ? .01 : bs); shadowed(obj); if (anim) burst(obj.position.clone().add(new THREE.Vector3(0, 3, 0)), 70, ['#ffd46b', '#ffffff', '#ffb3c7'], 8, 4) }
    let si = 0;
    // le cœur du village : trois chalets
    for (let i = 0; i < 3; i++) { const [x, z] = slots[si++]; pop(place(MAKERS.chalet(4 + (i % 3), i === 0), x, z), false) }

    /* achats spéciaux : barque, voilier, phare, téléphérique */
    const boats = [], specials = {};
    function makeBarque() { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.BoxGeometry(1.4, .5, 3.4), wood2); h.position.y = .2; const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, .1, .5), wood); s.position.y = .5; g.add(h, s); return g }
    function makeVoilier() { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(.2, 1.4, 6, 4, 1), white); h.rotation.x = Math.PI / 2; h.rotation.y = Math.PI / 4; h.scale.set(1, .5, 1); h.position.y = .3; const m = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 7, 5), wood2); m.position.y = 3.8; const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, .3, 0, 7, .3, 0, 1.2, -2.6], 3)); sg.computeVertexNormals(); const sail = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: '#fff7ee', side: THREE.DoubleSide, flatShading: true })); const jg = new THREE.BufferGeometry(); jg.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, .6, 0, 6.4, .4, 0, 1, 2.8], 3)); jg.computeVertexNormals(); const jib = new THREE.Mesh(jg, new THREE.MeshStandardMaterial({ color: '#ff8a6b', side: THREE.DoubleSide, flatShading: true })); g.add(h, m, sail, jib); return g }
    function makePhare() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(1.5 - i * .2, 1.7 - i * .2, 2.4, 10), i % 2 ? M('#e24f4f') : white); t.position.y = 1.2 + i * 2.4; g.add(t) } const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1.2, 8), G('#fff2b0', 3)); lamp.position.y = 10.4; const top = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.2, 8), M('#e24f4f')); top.position.y = 11.6; g.add(lamp, top); const beam = new THREE.Mesh(new THREE.ConeGeometry(4, 40, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); beam.geometry.translate(0, -20, 0); beam.rotation.z = Math.PI / 2; const piv = new THREE.Group(); piv.position.y = 10.4; piv.add(beam); g.add(piv); g.userData.spinY = piv; return g }
    function makeTelepherique() {
      const g = new THREE.Group(); const a = new THREE.Vector3(V.x + 4, H(V.x + 4, V.z - 16), V.z - 16), pk = PEAKS[2]; let best = { y: -1 }; for (let i = 0; i < 300; i++) { const x = pk.x + (hash2(i, 9) - .5) * 30, z = pk.z + 18 + (hash2(9, i) - .5) * 20, y = H(x, z); if (y > best.y && y < 80) best = { x, y, z } } const b = new THREE.Vector3(best.x, best.y, best.z);
      const st = p => { const s = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), white); base.position.y = 1.5; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 3.4, 1.6, 4), roofM[4]); r.rotation.y = Math.PI / 4; r.position.y = 3.8; s.add(base, r); s.position.copy(p); return s };
      g.add(st(a), st(b)); const pa = a.clone().add(new THREE.Vector3(0, 4.5, 0)), pb = b.clone().add(new THREE.Vector3(0, 4.5, 0));
      const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30, p = pa.clone().lerp(pb, t); p.y -= Math.sin(t * Math.PI) * 6; pts.push(p) } const curve = new THREE.CatmullRomCurve3(pts);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .08, 4), dark));
      for (const t of [.33, .66]) { const p = curve.getPoint(t), gy = H(p.x, p.z), py = new THREE.Mesh(new THREE.CylinderGeometry(.25, .45, p.y - gy, 5), dark); py.position.set(p.x, (p.y + gy) / 2, p.z); g.add(py) }
      const cab = new THREE.Group(); const bx = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 2.2), M('#e24f4f')); bx.position.y = -1.6; const wn = new THREE.Mesh(new THREE.BoxGeometry(1.85, .6, 1.8), win); wn.position.y = -1.4; const hg2 = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1, 4), dark); hg2.position.y = -.5; cab.add(bx, wn, hg2); g.add(cab);
      g.userData.cable = { curve, cab }; return g;
    }
    function addItem(kind, anim) {
      if (kind === 'barque' && CONTOUR === 'ile') { if (boats.length > 5) return; const b = makeBarque(); const a = boats.length * 1.1; b.position.set(BAY.x - 6 + Math.cos(a) * 7, -.1, BAY.z - 4 + Math.sin(a) * 5); b.rotation.y = a; S.add(b); pop(b, anim, 1.4); b.userData.boat = boats.length; items.push(b); boats.push(b); return }
      if (kind === 'voilier' && CONTOUR === 'ile') { if (specials.voilier) return; const v = makeVoilier(); S.add(v); pop(v, false, 1.6); v.userData.sail = 1; items.push(v); specials.voilier = v; if (anim) { burst(new THREE.Vector3(BAY.x, 4, BAY.z + 20), 80, ['#ffffff', '#8fe0ff', '#ffd46b'], 8, 3) } return }
      if (kind === 'phare') { if (specials.phare) return; let best = { y: -1 }; for (let i = 0; i < 200; i++) { const x = CAPE.x + (hash2(i, 3) - .5) * 24, z = CAPE.z + (hash2(3, i) - .5) * 24, y = H(x, z); if (y > best.y) best = { x, y, z } } const p = makePhare(); p.position.set(best.x, best.y - .2, best.z); S.add(p); pop(p, anim, 1.3); items.push(p); specials.phare = p; return }
      if (kind === 'telepherique') { if (specials.tele) return; const t = makeTelepherique(); S.add(t); shadowed(t); items.push(t); t.userData.pop = 1; t.userData.bs = 1; specials.tele = t; if (anim) burst(t.userData.cable.curve.getPoint(.5), 120, ['#ffd46b', '#ffffff', '#ff8a6b'], 10, 3); return }
      if (si >= slots.length) return; const [x, z] = slots[si++];
      const mk = MAKERS[kind] || MAKERS.chalet, obj = place(mk(si % 7), x, z); pop(obj, anim);
      if (kind === 'grange') { addItem('vache', anim); addItem('vache', anim) }
    }

    /* ---------- habitants : un domaine et un personnage par habitude ---------- */
    function person(jacket, hat = '#fff3e4', s = 1.15) {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(s);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.42, .7, 3, 8), M(jacket)); torso.position.y = 1.5; body.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.36, 8, 6), M('#f2c4a0')); head.position.y = 2.42; body.add(head);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M(hat)); cap.position.y = 2.48; body.add(cap);
      const legs = [-.2, .2].map(x => { const lg = new THREE.BoxGeometry(.26, .9, .3); lg.translate(0, -.45, 0); const l = new THREE.Mesh(lg, M('#3a3550')); l.position.set(x, 1.05, 0); body.add(l); return l });
      shadowed(g); g.userData = { body, legs, step: 0 }; return g;
    }
    function walk(p, dt, moving, speed = 9) { const u = p.userData; u.step += dt * (moving ? speed : 0); const s = Math.sin(u.step) * .5; u.legs[0].rotation.x = s; u.legs[1].rotation.x = -s; u.body.position.y = moving ? Math.abs(Math.sin(u.step)) * .1 : 0 }
    function tomb(cross = true) { const g = new THREE.Group(); const st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, .4), M('#a8a2a8')); st.position.y = .75; const top = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .4, 10, 1, false, 0, Math.PI), M('#a8a2a8')); top.rotation.z = Math.PI / 2; top.rotation.y = Math.PI / 2; top.position.y = 1.5; g.add(st, top); if (cross) { const c1 = new THREE.Mesh(new THREE.BoxGeometry(.12, .6, .05), dark); c1.position.set(0, 1.1, .23); const c2 = new THREE.Mesh(new THREE.BoxGeometry(.4, .12, .05), dark); c2.position.set(0, 1.2, .23); g.add(c1, c2) } const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(.18, 0), G('#ffb3c7', .6)); fl.position.set(.5, .15, .5); g.add(fl); shadowed(g); g.visible = false; return g }
    const hitSphere = (r, y = 2) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); m.position.y = y; g.add(m); return g };
    const at = (x, z, dy = 0) => new THREE.Vector3(x, H(x, z) + dy, z);
    const tierOf = f => f >= 55 ? 2 : f >= 30 ? 1 : 0; // 2 : va bien, 1 : fatigué, 0 : va mal

    // la ferme de Marius
    function makeFarm(hb) {
      const C = FARM, root = new THREE.Group(); root.position.copy(at(C.x, C.z)); S.add(root);
      const house = MAKERS.chalet(0, true); house.position.set(-7, H(C.x - 7, C.z - 6) - root.position.y, -6); house.rotation.y = .6; house.scale.setScalar(1.3); shadowed(house); root.add(house);
      const winM = house.children.filter(m => m.material === win); const darkWin = M('#3a3550');
      const posts = []; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, p = new THREE.Mesh(new THREE.BoxGeometry(.2, 1.1, .2), wood2); p.position.set(4 + Math.cos(a) * 7, H(C.x + 4 + Math.cos(a) * 7, C.z + Math.sin(a) * 7) - root.position.y + .5, Math.sin(a) * 7); root.add(p); posts.push(p) }
      const sheep = []; for (let i = 0; i < 9; i++) { const s = animal('#ffffff', .9, false); s.userData.wander = false; const a = i * 2.4, r = 1.5 + (i % 3) * 1.6; s.userData.home = new THREE.Vector3(4 + Math.cos(a) * r, 0, Math.sin(a) * r); s.position.copy(s.userData.home); s.position.y = H(C.x + s.position.x, C.z + s.position.z) - root.position.y; shadowed(s); root.add(s); sheep.push(s) }
      const sheepMats = sheep.map(s => s.children[0].material);
      const barn = MAKERS.grange(); barn.position.set(-6, H(C.x - 6, C.z + 9) - root.position.y, 9); barn.rotation.y = -.4; barn.scale.setScalar(1.2); shadowed(barn); barn.visible = false; root.add(barn);
      const cows = [0, 1].map(i => { const c = animal('#fbf6f0', 1.2, false, '#7a4a32'); c.position.set(-1 + i * 2.5, H(C.x - 1 + i * 2.5, C.z + 13) - root.position.y, 13); shadowed(c); c.visible = false; root.add(c); return c });
      const hero = person('#c94f3d', '#a86e46'), appr = person('#4f8f6a', '#e9b44c', .95), kids = [person('#ffb3c7', '#ffd46b', .62), person('#7bc8ff', '#ffffff', .6)];
      [hero, appr, ...kids].forEach(p => { p.visible = false; root.add(p) }); hero.visible = true;
      const grave = tomb(); grave.position.set(-2, H(C.x - 2, C.z - 9) - root.position.y, -9); root.add(grave);
      const hit = hitSphere(13, 3); hit.position.x = -1; root.add(hit);
      return {
        hit, root, name: hb.n,
        anchor() { return root.position.clone().add(hero.visible ? hero.position : new THREE.Vector3(-2, 0, -6)).add(new THREE.Vector3(0, 3.6, 0)) },
        focus() { return root.position.clone().add(new THREE.Vector3(-1, 3, 0)) },
        update(T, dt, h) {
          const t = h.dead ? -1 : tierOf(h.forme), L = h.level, away = h.paused || h.dead;
          const n = h.dead ? 0 : Math.min(9, 3 + L + (t === 2 ? 1 : 0)) - (t === 0 ? 2 : 0);
          sheep.forEach((s, i) => { s.visible = i < n; if (!s.visible) return; const a = T * (.1 + i * .01) + i, b = s.userData.home; s.position.x = b.x + Math.sin(a) * .9; s.position.z = b.z + Math.cos(a * .8) * .9; s.rotation.y = Math.atan2(Math.cos(a), -Math.sin(a) * .8); s.scale.set(t === 0 ? .62 : .9, .9, .9) });
          sheepMats.forEach(m => m.color.set(t === 0 ? '#b9b2a8' : t === 1 ? '#efe9de' : '#ffffff'));
          posts.forEach((p, i) => { const broken = (t === 0 && i % 3 === 0) || (h.dead && i % 2 === 0); p.rotation.z = broken ? 1.2 : 0; p.rotation.x = broken ? .3 : 0 });
          barn.visible = L >= 2; cows.forEach(c => c.visible = L >= 2 && !h.dead && t > 0);
          winM.forEach(m => m.material = away ? darkWin : win);
          grave.visible = !!h.dead;
          hero.visible = !away; appr.visible = !away && L >= 3; kids.forEach(k => k.visible = !away && L >= 4);
          if (hero.visible) { const sp = t === 2 ? .35 : t === 1 ? .18 : 0; const a = T * sp; hero.position.set(Math.cos(a) * 4.5 + 1, H(C.x + Math.cos(a) * 4.5 + 1, C.z + Math.sin(a) * 4.5 - 1) - root.position.y, Math.sin(a) * 4.5 - 1); hero.rotation.y = -a; walk(hero, dt, sp > 0); hero.userData.body.rotation.x = t === 0 ? .5 : 0 }
          if (appr.visible) { const a = -T * .3 + 2; appr.position.set(4 + Math.cos(a) * 8.5, H(C.x + 4 + Math.cos(a) * 8.5, C.z + Math.sin(a) * 8.5) - root.position.y, Math.sin(a) * 8.5); appr.rotation.y = a + Math.PI; walk(appr, dt, true) }
          kids.forEach((k, i) => { if (!k.visible) return; const a = T * (1.2 + i * .3) + i * 3; k.position.set(-3 + Math.cos(a) * 2, H(C.x - 3, C.z + 2) - root.position.y, 2 + Math.sin(a * 1.3) * 2); k.rotation.y = -a; walk(k, dt, true, 14) });
        },
      };
    }
    // la boulangerie de Rose
    function makeBakery(hb) {
      const P = BAKERY, root = new THREE.Group(); root.position.copy(at(P.x, P.z)); root.rotation.y = Math.atan2(V.x - P.x, V.z - P.z); S.add(root);
      const b = new THREE.Mesh(new THREE.BoxGeometry(5, 3.4, 4), M('#f3dcc0')); b.position.y = 1.7; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 4, 2.2, 4), M('#c9634a')); r.rotation.y = Math.PI / 4; r.scale.z = .85; r.position.y = 4.5;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, .7, .12), M('#a86e46')); sign.position.set(0, 3.1, 2.06); const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(.18, .7, 3, 6), M('#d99a4e')); loaf.rotation.z = Math.PI / 2; loaf.position.set(0, 3.1, 2.15);
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, .1), win); w1.position.set(-1.4, 1.6, 2.02); const w2 = w1.clone(); w2.position.x = 1.4;
      const shut = [w1, w2].map(w => { const s = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, .12), M('#6a8a9a')); s.position.copy(w.position); s.position.z += .06; s.visible = false; return s });
      const door = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.7, .1), M('#7a4a32')); door.position.set(0, .85, 2.02);
      const ch = new THREE.Mesh(new THREE.BoxGeometry(.7, 2, .7), stone); ch.position.set(1.6, 5, -.8);
      root.add(b, r, sign, loaf, w1, w2, ...shut, door, ch);
      const stall = new THREE.Group(); const tb = new THREE.Mesh(new THREE.BoxGeometry(2.4, .15, 1), wood); tb.position.y = 1; stall.add(tb); for (const [x, z] of [[-1.1, -.4], [1.1, -.4], [-1.1, .4], [1.1, .4]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .1), wood2); l.position.set(x, .5, z); stall.add(l) } for (let i = 0; i < 5; i++) { const lf = new THREE.Mesh(new THREE.CapsuleGeometry(.15, .45, 3, 6), M('#d99a4e')); lf.rotation.z = Math.PI / 2; lf.position.set(-.8 + i * .4, 1.2, (i % 2) * .3 - .15); stall.add(lf) } const awn = new THREE.Mesh(new THREE.BoxGeometry(2.8, .1, 1.4), M('#ff8a8a')); awn.position.y = 2.1; awn.rotation.x = -.2; stall.add(awn); stall.position.set(3.6, 0, 3); root.add(stall);
      const terrace = new THREE.Group(); for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .1, 8), white); t.position.set(i * 2.2, .9, 0); const l = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .9, 4), dark); l.position.set(i * 2.2, .45, 0); const u = new THREE.Mesh(new THREE.ConeGeometry(1, .5, 8), M(i ? '#ffd46b' : '#36c9b8')); u.position.set(i * 2.2, 2.4, 0); const pl = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.5, 4), dark); pl.position.set(i * 2.2, 1.65, 0); terrace.add(t, l, u, pl) } terrace.position.set(-4.2, 0, 3.6); root.add(terrace);
      const hero = person('#ffffff', '#ffffff'), appr = person('#ffb3c7', '#ffffff', .9), clients = [person('#5f7fb8', '#3a3550', 1), person('#e9b44c', '#7a4a32', 1), person('#9b7bff', '#ffffff', .95)];
      [hero, appr, ...clients].forEach(p => { root.add(p) });
      const grave = tomb(); grave.position.set(-3.4, 0, 4.4); root.add(grave);
      const hit = hitSphere(7, 2.5); root.add(hit); let smokeK = 0;
      return {
        hit, root, name: hb.n,
        anchor() { return root.localToWorld(new THREE.Vector3(0, 6.4, 0)) },
        focus() { return root.localToWorld(new THREE.Vector3(0, 2, 2)) },
        update(T, dt, h) {
          const t = h.dead ? -1 : tierOf(h.forme), L = h.level, away = h.paused || h.dead, open = !away && t > 0;
          shut.forEach(s => s.visible = !open); [w1, w2].forEach(w => w.visible = open);
          stall.visible = open && L >= 1; terrace.visible = !h.dead && L >= 3; grave.visible = !!h.dead;
          hero.visible = !away; if (hero.visible) { const a = Math.sin(T * (t === 2 ? .6 : .2)); hero.position.set(2.4 + a * 1.2, 0, 3); hero.rotation.y = a > 0 ? -1.2 : 1.2; walk(hero, dt, t > 0); hero.userData.body.rotation.x = t === 0 ? .45 : 0 }
          appr.visible = !away && L >= 4 && t > 0; if (appr.visible) { appr.position.set(-1.8, 0, 2.8); appr.rotation.y = Math.sin(T) * .5 }
          const nc = open ? (L >= 2 ? 3 : 1) - (t === 1 ? 1 : 0) : 0;
          clients.forEach((c, i) => { c.visible = i < nc; if (!c.visible) return; const a = T * .15 + i * 2.1; c.position.set(3.6 + Math.cos(a) * 2.8, 0, 5.4 + Math.sin(a) * 1.2); c.rotation.y = -a; walk(c, dt, true) });
          smokeK -= dt; if (open && !reduce && smokeK < 0) { smokeK = t === 2 ? .25 : .9; burst(root.localToWorld(new THREE.Vector3(1.6, 6.2, -.8)), 1, ['#efe8f0', '#ffffff'], .5, -1.4, 2.4) }
        },
      };
    }
    // le chalet et la piste de Léo
    function makeSki(hb) {
      const SG = new THREE.Group(); S.add(SG);
      const top = at(SKI.top.x, SKI.top.z), base = at(SKI.base.x, SKI.base.z);
      const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; let x = SKI.top.x + (SKI.base.x - SKI.top.x) * t, z = SKI.top.z + (SKI.base.z - SKI.top.z) * t; x += Math.sin(t * Math.PI * 3) * 6 * (1 - t * .5); pts.push(new THREE.Vector3(x, H(x, z) + .25, z)) }
      const curve = new THREE.CatmullRomCurve3(pts);
      const rv = [], ri = []; for (let i = 0; i <= 80; i++) { const t = i / 80, p = curve.getPoint(t), tg = curve.getTangent(t), sx = -tg.z, sz = tg.x, l = Math.hypot(sx, sz) || 1; for (const s of [-2.2, 2.2]) { const x = p.x + sx / l * s, z = p.z + sz / l * s; rv.push(x, H(x, z) + .3, z) } if (i) ri.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1) }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); pg.setIndex(ri); pg.computeVertexNormals();
      const pisteM = M('#eef3ff', { side: THREE.DoubleSide }); const piste = new THREE.Mesh(pg, pisteM); piste.receiveShadow = true; SG.add(piste);
      const chalet = MAKERS.chalet(6, false); chalet.position.copy(base).add(new THREE.Vector3(5, 0, 2)); chalet.position.y = H(chalet.position.x, chalet.position.z); chalet.rotation.y = .3; chalet.scale.setScalar(1.25); shadowed(chalet); SG.add(chalet);
      const winM = chalet.children.filter(m => m.material === win), darkWin = M('#3a3550');
      const lift = new THREE.Group(); { const a = base.clone().add(new THREE.Vector3(-6, 0, 0)), b = top.clone().add(new THREE.Vector3(-6, 0, 0)); a.y = H(a.x, a.z); b.y = H(b.x, b.z); for (let i = 0; i <= 4; i++) { const p = a.clone().lerp(b, i / 4); p.y = H(p.x, p.z); const py = new THREE.Mesh(new THREE.CylinderGeometry(.15, .25, 6, 5), dark); py.position.copy(p).add(new THREE.Vector3(0, 3, 0)); lift.add(py) } const cg = new THREE.BufferGeometry().setFromPoints([a.clone().add(new THREE.Vector3(0, 6, 0)), b.clone().add(new THREE.Vector3(0, 6, 0))]); lift.add(new THREE.Line(cg, new THREE.LineBasicMaterial({ color: '#3a3550' }))) } lift.visible = false; SG.add(lift);
      const flags = []; for (let i = 1; i < 8; i++) { const p = curve.getPoint(i / 8), f = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.6, 4), M(i % 2 ? '#ff5a5a' : '#5a8aff')); f.position.copy(p).add(new THREE.Vector3(i % 2 ? 2.8 : -2.8, .8, 0)); SG.add(f); flags.push(f) }
      const branches = []; for (let i = 0; i < 10; i++) { const p = curve.getPoint(.1 + i * .08), br = new THREE.Mesh(new THREE.BoxGeometry(2.2, .2, .25), wood2); br.position.copy(p).add(new THREE.Vector3((i % 3 - 1) * 1.2, .3, 0)); br.rotation.y = i; br.visible = false; SG.add(br); branches.push(br) }
      const ski = () => { const p = person('#2f7fd6', '#ff5a5a'); const sk = new THREE.Mesh(new THREE.BoxGeometry(.25, .06, 2.6), M('#ff5a5a')); sk.position.set(-.22, .05, 0); const sk2 = sk.clone(); sk2.position.x = .22; p.add(sk, sk2); SG.add(p); return p };
      const hero = ski(), others = [ski(), ski()]; others.forEach((o, i) => o.children[0].children[0].material = M(['#36c9b8', '#ffc23d'][i]));
      const grave = tomb(false); { const s1 = new THREE.Mesh(new THREE.BoxGeometry(.2, 2.6, .06), M('#ff5a5a')); s1.position.set(-.3, 1.3, .4); s1.rotation.z = .35; const s2 = s1.clone(); s2.rotation.z = -.35; s2.position.x = .3; grave.add(s1, s2) } grave.position.copy(chalet.position).add(new THREE.Vector3(-3, 0, 3)); grave.position.y = H(grave.position.x, grave.position.z); SG.add(grave);
      const hit = hitSphere(12, 3); hit.position.copy(chalet.position); SG.add(hit);
      return {
        hit, root: SG, name: hb.n,
        anchor() { return (hero.visible ? hero.position.clone() : chalet.position.clone()).add(new THREE.Vector3(0, 4, 0)) },
        focus() { return curve.getPoint(.75).add(new THREE.Vector3(0, 2, 0)) },
        update(T, dt, h) {
          const t = h.dead ? -1 : tierOf(h.forme), L = h.level, away = h.paused || h.dead;
          pisteM.color.set(t === 0 || h.dead ? '#cfd6c8' : '#ffffff'); branches.forEach(b => b.visible = t === 0 || !!h.dead);
          lift.visible = L >= 2 && !h.dead; flags.forEach(f => f.visible = L >= 1 && t > 0);
          winM.forEach(m => m.material = away ? darkWin : win); grave.visible = !!h.dead;
          hero.visible = !away;
          const skiing = hero.visible && t === 2;
          if (skiing) { const k = (T * .05) % 1, p = curve.getPoint(k), p2 = curve.getPoint(Math.min(1, k + .01)); hero.position.copy(p); hero.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z) + Math.PI; hero.userData.body.rotation.x = .25; hero.userData.body.rotation.z = Math.sin(k * Math.PI * 6) * .3; walk(hero, dt, false) }
          else if (hero.visible) { const a = T * (t === 1 ? .25 : 0); hero.position.copy(chalet.position).add(new THREE.Vector3(Math.cos(a) * 3 - 3, 0, Math.sin(a) * 3 + 4)); hero.position.y = H(hero.position.x, hero.position.z); hero.rotation.y = -a; hero.userData.body.rotation.set(t === 0 ? .5 : 0, 0, 0); walk(hero, dt, t === 1) }
          others.forEach((o, i) => { o.visible = !away && L >= 3 && t === 2; if (!o.visible) return; const k = (T * .05 + .33 * (i + 1)) % 1, p = curve.getPoint(k), p2 = curve.getPoint(Math.min(1, k + .01)); o.position.copy(p).add(new THREE.Vector3((i ? 1 : -1) * .9, 0, 0)); o.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z) + Math.PI; o.userData.body.rotation.z = Math.sin(k * Math.PI * 6 + i) * .3 });
        },
      };
    }
    // domaine générique : une maison, des installations qui apparaissent avec le niveau, l'habitant qui s'affaire
    function makeCottage(hb, P, cfg) {
      const root = new THREE.Group(); root.position.copy(at(P.x, P.z)); root.rotation.y = Math.atan2(cfg.face.x - P.x, cfg.face.z - P.z); S.add(root); root.updateMatrixWorld(true);
      const ly = (x, z) => { const w = root.localToWorld(new THREE.Vector3(x, 0, z)); return H(w.x, w.z) - root.position.y };
      const house = MAKERS.chalet(cfg.roof, true); house.position.set(0, ly(0, 0), 0); house.scale.setScalar(1.15); shadowed(house); root.add(house);
      const winM = house.children.filter(m => m.material === win), darkWin = M('#3a3550');
      const props = cfg.props.map(([lvl, mk, x, z, ry = 0, sc = 1, y]) => { const o = mk(); o.position.set(x, y ?? ly(x, z), z); o.rotation.y = ry; o.scale.setScalar(sc); shadowed(o); o.visible = false; root.add(o); return { o, lvl, y: o.position.y } });
      const hero = person(cfg.jacket, cfg.hat); root.add(hero);
      const helper = person(cfg.helper, '#ffffff', .9); helper.visible = false; root.add(helper);
      const grave = tomb(); grave.position.set(cfg.grave[0], ly(cfg.grave[0], cfg.grave[1]), cfg.grave[1]); root.add(grave);
      const hit = hitSphere(cfg.hitR ?? 10, 2.5); root.add(hit);
      const [wx, wz, wr] = cfg.walk;
      return {
        hit, root, name: hb.n,
        anchor() { return root.localToWorld(new THREE.Vector3(0, 7, 0)) },
        focus() { return root.localToWorld(new THREE.Vector3(wx * .5, 2, wz * .5)) },
        update(T, dt, h) {
          const t = h.dead ? -1 : tierOf(h.forme), L = h.level, away = h.paused || h.dead;
          // qui va mal laisse ses installations à l'abandon : une sur deux disparaît
          props.forEach((p, i) => { p.o.visible = !h.dead && L >= p.lvl && !(t === 0 && i % 2 === 1) });
          winM.forEach(m => m.material = away ? darkWin : win); grave.visible = !!h.dead;
          hero.visible = !away;
          if (hero.visible) { const sp = t === 2 ? .3 : t === 1 ? .14 : 0, a = T * sp + 1, x = wx + Math.cos(a) * wr, z = wz + Math.sin(a) * wr; hero.position.set(x, ly(x, z), z); hero.rotation.y = -a; walk(hero, dt, sp > 0); hero.userData.body.rotation.x = t === 0 ? .5 : 0 }
          helper.visible = !away && L >= 3 && t > 0;
          if (helper.visible) { const a = -T * .25 + 2, x = wx + Math.cos(a) * (wr + 2), z = wz + Math.sin(a) * (wr + 2); helper.position.set(x, ly(x, z), z); helper.rotation.y = a + Math.PI; walk(helper, dt, true) }
          cfg.update?.(T, dt, t, props, root);
        },
      };
    }
    const stand = (cloth, good) => () => { const g = new THREE.Group(); const tb = new THREE.Mesh(new THREE.BoxGeometry(2.4, .15, 1), wood); tb.position.y = 1; g.add(tb); for (const [x, z] of [[-1.1, -.4], [1.1, -.4], [-1.1, .4], [1.1, .4]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .1), wood2); l.position.set(x, .5, z); g.add(l) } for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.2, 0), M(good)); f.position.set(-.8 + i * .4, 1.2, (i % 2) * .3 - .15); g.add(f) } const awn = new THREE.Mesh(new THREE.BoxGeometry(2.8, .1, 1.4), M(cloth)); awn.position.y = 2.1; awn.rotation.x = -.2; g.add(awn); return g };
    const ponton = () => { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.BoxGeometry(2.2, .25, 10), wood2); g.add(d); for (let i = 0; i < 5; i++) for (const x of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 3, 5), wood); p.position.set(x, -1.3, -4 + i * 2); g.add(p) } return g };
    const lavande = () => { const g = new THREE.Group(); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.35, 0), M(i % 2 ? '#9b7bff' : '#b79bff')); b.scale.y = .7; b.position.set(i * .8 - 2, .3, r * 1); g.add(b) } return g };
    const serre = () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2, 2.4), new THREE.MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: .45, roughness: .1, metalness: .2 })); b.position.y = 1; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 2.1, 1, 4), new THREE.MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: .5 })); r.rotation.y = Math.PI / 4; r.scale.z = .75; r.position.y = 2.5; g.add(b, r); for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 0), green); p.position.set(i * .8 - 1.2, .4, 0); g.add(p) } return g };
    const tournesols = () => { const g = new THREE.Group(); for (let i = 0; i < 7; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.8, 4), green); st.position.set(i * .7 - 2.1, .9, 0); const f = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .1, 8), M('#ffd23d')); f.rotation.x = Math.PI / 2; f.position.set(i * .7 - 2.1, 1.85, .05); g.add(st, f) } return g };
    // la cabane et les barques du pêcheur
    const makePort = hb => makeCottage(hb, PORT, {
      face: BAY, roof: 3, jacket: '#ffc23d', hat: '#2fa39a', helper: '#5f7fb8', grave: [-4, -3], walk: [1, 5, 2.5], hitR: 12,
      props: [[0, makeBarque, 5, 11, .3, 1.3, -.1], [1, ponton, -1, 9, 0, 1, .4], [2, makeBarque, -5, 13, -.5, 1.3, -.1], [3, makeBarque, 2, 15, .9, 1.3, -.1], [4, stand('#5cc8ff', '#c8d8e8'), 5, 2, -.4], [5, MAKERS.lanternes, -4, 4, .4]],
      update(T, dt, t, props) { props.forEach((p, i) => { if (p.y < 0) { p.o.position.y = p.y + Math.sin(T * 1.4 + i) * .12; p.o.rotation.z = Math.sin(T * 1.1 + i) * .06 } }) },
    });
    // les ruches de l'apicultrice, sur la colline
    const makeHives = hb => makeCottage(hb, HIVES, {
      face: V, roof: 4, jacket: '#ffffff', hat: '#e9a53c', helper: '#ffd46b', grave: [-4, 4], walk: [3, 3, 2.6],
      props: [[0, MAKERS.ruches, 4, 3, .3], [1, MAKERS.ruches, 4, -1.5, -.2], [2, stand('#ffd46b', '#e9a53c'), -4, 4, .5], [3, lavande, -1, 7], [4, MAKERS.ruches, -5, -2, .6], [5, MAKERS.cerisier, 7, 6, 0, 1.2]],
      update(T, dt, t, props, root) { if (!reduce && t === 2 && Math.random() < .25) burst(root.localToWorld(new THREE.Vector3(4 + (Math.random() - .5) * 3, 1.6, 1)), 1, ['#ffd23d'], .9, 0, 1.6) },
    });
    // le potager et le verger de la jardinière
    const makeGarden = hb => makeCottage(hb, GARDEN, {
      face: V, roof: 5, jacket: '#5aa04a', hat: '#ffd46b', helper: '#ff8ac0', grave: [-3, -4], walk: [3, 3, 3],
      props: [[0, MAKERS.potager, 4, 3, .2], [1, MAKERS.potager, 4, -2, .2], [2, MAKERS.verger, -6, 4, 0, .8], [3, serre, -5, -3, .4], [4, tournesols, 1, 8], [5, MAKERS.fontaine, 7, 7]],
    });
    const MAKE_DOMAIN = { fermier: makeFarm, boulangere: makeBakery, skieur: makeSki, pecheur: makePort, apicultrice: makeHives, jardiniere: makeGarden };
    const domains = new Map(), lanterns = new Map(); let lanternKey = '';
    // hb : { id, role, n (nom de l'habitude), c (couleur) }
    function syncResidents(list) {
      for (const [id, d] of domains) if (!list.some(r => r.id === id && r.role === d.role)) { S.remove(d.root); domains.delete(id) }
      for (const r of list) if (!domains.has(r.id)) { const d = MAKE_DOMAIN[r.role](r); d.role = r.role; d.id = r.id; d.hit.traverse(o => o.userData.p = r.id); domains.set(r.id, d) }
      const key = list.map(r => r.id + r.c).join('|');
      if (key !== lanternKey) { lanternKey = key; for (const l of lanterns.values()) vroot.remove(l.root); lanterns.clear(); list.forEach((r, i) => { const l = makeLantern(r, i, list.length); l.hit.traverse(o => o.userData.h = r.id); lanterns.set(r.id, l) }) }
    }
    // objectifs : { id, slot (0 à 2), name, color, reached }
    const goals = new Map();
    function syncGoals(list) {
      for (const [id, g] of goals) if (!list.some(x => x.id === id)) { S.remove(g.root); goals.delete(id) }
      for (const x of list) if (!goals.has(x.id)) { const g = makeGoal(x.slot, x.name, x.color); g.id = x.id; g.hit.traverse(o => o.userData.g = x.id); g.setStage(x.reached, false); goals.set(x.id, g) }
    }


    /* le refuge des souvenirs : les grimpeurs des objectifs finis y laissent leur histoire */
    const refuge = new THREE.Group(); { const P = REFUGE; refuge.position.copy(at(P.x, P.z)); refuge.rotation.y = Math.atan2(V.x - P.x, V.z - P.z); const b = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4.2), M('#b9aa9a')); b.position.y = 1.5; const r = new THREE.Mesh(new THREE.CylinderGeometry(.01, 4, 2.4, 4), M('#5f6f8a')); r.rotation.y = Math.PI / 4; r.scale.z = .9; r.position.y = 4.2; const d = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, .1), M('#6a4030')); d.position.set(0, .9, 2.12); const w = new THREE.Mesh(new THREE.CircleGeometry(.45, 8), win); w.position.set(1.5, 2, 2.12); const w2 = w.clone(); w2.position.x = -1.5; const sg = textSprite('Refuge', 6); sg.position.set(0, 6.6, 0); refuge.add(b, r, d, w, w2, sg); shadowed(refuge); S.add(refuge) }
    const refugeFlags = []; function setRefuge(cols) { refugeFlags.forEach(f => refuge.remove(f)); refugeFlags.length = 0; cols.forEach((c, i) => { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.4, 4), dark); p.position.y = 1.7; const f = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .7), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide })); f.position.set(.6, 3, 0); g.add(p, f); g.position.set(-2 + i * 1.4, 0, 3.2); refuge.add(g); refugeFlags.push(g) }) }
    const refugeHit = hitSphere(6, 2); refuge.add(refugeHit); refugeHit.traverse(o => o.userData.refuge = 1);
    // un ancien grimpeur de passage au village
    const visitor = person('#9b7bff', '#fff3e4'); visitor.visible = false; S.add(visitor);

    /* ---------- tâches : moutons égarés ; urgents, ils sont perchés au bord d'une falaise ---------- */
    function cliffSpot(a0) { let best = null; for (let a = a0 - .5; a <= a0 + .5; a += .05) for (let r = 60; r < 140; r += 1.5) { const x = ISL.cx + Math.cos(a) * r, z = ISL.cz + Math.sin(a) * r, y = H(x, z); if (y < 4) break; const sl = Math.hypot(H(x + 2, z) - y, H(x, z + 2) - y); const next = H(x + Math.cos(a) * 4, z + Math.sin(a) * 4); if (next < 1 && y > 5 && (!best || y > best.y)) best = { x, y, z } } return best ?? { x: Math.cos(a0) * 90, y: H(Math.cos(a0) * 90, Math.sin(a0) * 90), z: Math.sin(a0) * 90 } }
    const halo = new THREE.MeshBasicMaterial({ color: '#ff6b6b', transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending });
    const sheepOf = (td, ti) => {
      const sp = { x: td.x, z: td.z };
      const g = new THREE.Group(); g.position.set(sp.x, H(sp.x, sp.z), sp.z); S.add(g);
      const sh = animal('#ffffff', 1.3, false); sh.userData.wander = false; g.add(sh);
      for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 0), M('#ffffff')); f.position.set((i % 2 - .5) * .5, 1.35 + (i > 1 ? .2 : 0) * 1, (i < 2 ? -.3 : .35)); sh.add(f) }
      const bell = new THREE.Mesh(new THREE.SphereGeometry(.2, 6, 5), G('#ffd46b', 1.2)); bell.position.set(0, .9, -1.1); sh.add(bell); bell.visible = !!td.urgent;
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 24), halo); ring.rotation.x = -Math.PI / 2; ring.position.y = .2; ring.visible = !!td.urgent; g.add(ring);
      shadowed(sh);
      const hit = hitSphere(7, 1.5); g.add(hit);
      const from = g.position.clone();
      return {
        g, hit, urgent: !!td.urgent, name: td.n,
        anchor() { return g.position.clone().add(new THREE.Vector3(0, 3.4, 0)) },
        onClear() { SFX.chime(); burst(g.position.clone().add(new THREE.Vector3(0, 2, 0)), 50, ['#ffffff', '#ffd46b', '#c9ffd9'], 6, 3) },
        update(T, dt, k) { // k : 0 égaré, 0→1 rentre à la ferme
          if (k <= 0) { sh.rotation.y = Math.sin(T * .3 + ti) * .8 + (td.urgent ? Math.PI : 0); sh.position.y = td.urgent ? Math.abs(Math.sin(T * 5)) * .25 : 0; bell.rotation.z = Math.sin(T * 9) * .6; ring.scale.setScalar(1 + (T * .8 % 1) * .6); halo.opacity = .6 * (1 - T * .8 % 1); return }
          ring.visible = false; const home = FARM, e = k * k * (3 - 2 * k); const x = from.x + (home.x - from.x) * e, z = from.z + (home.z - from.z) * e;
          g.position.set(x, H(x, z) + Math.abs(Math.sin(k * 40)) * .8, z); sh.rotation.y = Math.atan2(home.x - from.x, home.z - from.z) + Math.PI; g.scale.setScalar(k > .85 ? Math.max(.01, (1 - k) / .15) : 1);
        },
      };
    };

    /* ---------- tâches : orages accrochés à la vallée ---------- */
    const stormM = M('#8a86a2', { emissive: '#3a3456', emissiveIntensity: .3, roughness: 1 });
    const rainG = new THREE.BoxGeometry(.06, 1.6, .06), rainM = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: .55 });
    const rainbow = (() => { const g = new THREE.Group(); ['#ff6b6b', '#ffb347', '#ffe66d', '#7bd389', '#5cc8ff', '#b79bff'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(16 - i * .9, .45, 4, 40, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, fog: false })); g.add(m) }); g.visible = false; S.add(g); return g })();
    const makeStorm = ([x, z, y], ti) => {
      const g = new THREE.Group(); g.position.set(x, y, z); S.add(g);
      const puffs = []; for (let j = 0; j < 7; j++) { const m = new THREE.Mesh(cgeo, stormM.clone()), s = 2.4 + rnd() * 2.2; m.scale.set(s * 1.3, s * .8, s); m.position.set((j - 3) * 2.6, rnd() * 1.6, (rnd() - .5) * 3); m.castShadow = true; g.add(m); puffs.push(m) }
      const rain = new THREE.InstancedMesh(rainG, rainM, 70); const drops = []; for (let j = 0; j < 70; j++)drops.push([(rnd() - .5) * 16, -rnd() * 20, (rnd() - .5) * 6]); g.add(rain);
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(.25, 14, .25), new THREE.MeshBasicMaterial({ color: '#fff7c8' })); bolt.position.y = -8; bolt.visible = false; g.add(bolt);
      const flash = new THREE.PointLight('#e8e6ff', 0, 60, 1.2); flash.position.y = -4; g.add(flash);
      const hs = new THREE.Mesh(new THREE.SphereGeometry(11, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); const hit = new THREE.Group(); hit.add(hs); g.add(hit);
      let next = 2 + rnd() * 4;
      return {
        g, hit, x0: x,
        onClear() { SFX.chime(); rainbow.position.set(g.position.x, H(g.position.x, g.position.z), g.position.z); rainbow.lookAt(new THREE.Vector3(0, rainbow.position.y, 0)); rainbow.visible = true; rainbow.userData.t = 0; burst(g.position.clone(), 80, ['#ffffff', '#ffe66d', '#8ad8ff'], 9, 2) },
        update(T, dt, k) {
          g.position.x = this.x0 + Math.sin(T * .2 + ti) * 4; g.position.y = y + k * 20;
          puffs.forEach((p, j) => { p.material.color.set(k > 0 ? '#ffffff' : '#8a86a2').lerp(new THREE.Color('#ffffff'), k); p.material.opacity = 1 - k; p.material.transparent = k > 0; p.scale.y = (1 + Math.sin(T + j) * .05) * p.scale.x * .6 });
          drops.forEach((dp, j) => { dp[1] -= dt * 30; if (dp[1] < -24) dp[1] = 0; d3.position.set(dp[0], dp[1] - 2, dp[2]); d3.rotation.set(0, 0, 0); d3.scale.setScalar(k > 0 ? 0 : 1); d3.updateMatrix(); rain.setMatrixAt(j, d3.matrix) }); rain.instanceMatrix.needsUpdate = true;
          next -= dt; if (next < 0 && k === 0) { next = 3 + rnd() * 5; bolt.visible = true; bolt.rotation.z = (rnd() - .5) * .4; flash.intensity = 120; setTimeout(() => { bolt.visible = false }, 120); }
          flash.intensity *= .86;
        },
      };
    };


    // tâches : { id, name, urgent }. Chaque tâche prend un emplacement libre, choisi d'après son identifiant.
    const tasks = new Map(); let tIndex = 0;
    function spotFor(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const used = new Set([...tasks.values()].map(t => t.spot)); for (let k = 0; k < TASK_SPOTS.length; k++) { const i = (h + k) % TASK_SPOTS.length; if (!used.has(i)) return i } return h % TASK_SPOTS.length }
    function makeTask(td) {
      const spot = spotFor(td.id), [x, z] = TASK_SPOTS[spot], ti = tIndex++;
      const o = td.urgent ? makeStorm([x, z, 34], ti) : sheepOf({ x, z, n: td.name }, ti);
      if (td.urgent) o.anchor = () => o.g.position.clone().add(new THREE.Vector3(0, 4, 0));
      Object.assign(o, { id: td.id, name: td.name, urgent: !!td.urgent, spot, gone: false, leave: 0 }); o.hit.traverse(m => m.userData.t = td.id); return o;
    }
    function syncTasks(list) {
      for (const [id, t] of tasks) if (!t.gone && !list.some(x => x.id === id && !!x.urgent === t.urgent)) { S.remove(t.g); tasks.delete(id) }
      for (const x of list) { const t = tasks.get(x.id); if (t?.gone) { S.remove(t.g); tasks.delete(x.id) } if (!tasks.has(x.id)) tasks.set(x.id, makeTask(x)); else tasks.get(x.id).name = x.name }
    }
    // le mouton rentre à la ferme (ou l'orage se dissipe), puis disparaît
    function clearTask(id) { const t = tasks.get(id); if (!t || t.gone) return null; t.gone = true; t.leave = 1; t.onClear?.(); return t }
    function updateTasks(T, dt) { for (const [id, t] of tasks) { if (t.gone) { t.leave -= dt * .45; if (t.leave <= 0) { S.remove(t.g); tasks.delete(id); continue } } t.update(T, dt, t.gone ? 1 - t.leave : 0) } }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .18, 4, 40), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.visible = false; ring.userData.k = 1; S.add(ring);
    const vc = () => vroot.position.clone();
    const R0 = CONTOUR === 'ile' ? 150 : 170;
    return {
      addItem, setRefuge, syncResidents, syncGoals, syncTasks, clearTask, lanterns, domains, goals, tasks, rewardSpot: () => items[items.length - 1]?.position.clone() ?? vc(),
      refugeHit, refugeAnchor: () => refuge.position.clone().add(new THREE.Vector3(0, 7, 0)),
      setVisitor(c) { visitor.visible = !!c; if (c) visitor.userData.body.children[0].material = M(c) },
      focusDomain: (id, asp) => { const d = domains.get(id); if (!d) return null; const big = d.role === 'skieur' || d.role === 'apicultrice'; return { t: d.focus(), R: (asp < .6 ? 52 : 40) * (d.role === 'skieur' ? 1.6 : big ? 1.25 : 1), el: d.role === 'skieur' ? .55 : .42 } },
      focusRefuge: asp => ({ t: refuge.position.clone().add(new THREE.Vector3(0, 2, 0)), R: asp < .6 ? 40 : 32, el: .4 }),
      focusTask: (id, asp) => { const t = tasks.get(id); if (!t) return null; return t.urgent ? { t: t.g.position.clone().add(new THREE.Vector3(0, -12, 0)), R: asp < .6 ? 95 : 75, el: .32 } : { t: t.g.position.clone().setY(H(t.g.position.x, t.g.position.z) + 2), R: asp < .6 ? 60 : 46, el: .5 } },
      addReward: (kind, anim) => addItem(kind, anim),
      floor: (x, z) => Math.max(H(x, z), CONTOUR === 'ile' ? 0 : -50),
      bounds: { x: 0, z: 0, r: CONTOUR === 'ile' ? 170 : 200, minR: 22, maxR: 680 },
      ground: (x, z) => Math.max(0, H(x, z)),
      start: asp => ({ t: vc().add(new THREE.Vector3(14, 0, 14)), R: asp < .6 ? 200 : 150, el: .52, theta: .12 }),
      overview: asp => ({ t: new THREE.Vector3(0, 4, 0), R: asp < .6 ? 600 : 420, el: 1.08, theta: .18 }),
      home: asp => ({ t: vc().add(new THREE.Vector3(0, 2, 0)), R: asp < .6 ? 64 : 52, el: .5, theta: .2 }),
      focusFlame: asp => ({ t: vc().add(new THREE.Vector3(0, 2, 0)), R: asp < .6 ? 44 : 36, el: .45 }),
      focusGoal: (id, asp) => { const g = goals.get(id); if (!g) return null; const p = g.anchor(); return { t: p.clone().add(new THREE.Vector3(0, 3, 0)), R: asp < .6 ? 62 : 48, el: .3 } },
      focusItem: asp => { const it = items[items.length - 1]; const p = it ? it.position.clone() : vc(); return { t: p.add(new THREE.Vector3(0, 2, 0)), R: asp < .6 ? 46 : 36, el: .42 } },
      fireworksAt: r => vc().add(new THREE.Vector3((r() - .5) * 50, 40 + r() * 25, (r() - .5) * 40)),
      flameAnchor: () => vc().add(new THREE.Vector3(0, 3, 0)),
      setFlame(state, streak, full, anim) {
        const was = flameS.state; Object.assign(flameS, { state, streak, full });
        if (anim && state === 'feu') { burst(vc().add(new THREE.Vector3(0, 3, 0)), 160, ['#ffd46b', '#ff8a3d', '#ffffff'], 11, 3, 1.3); ring.position.copy(vc()).add(new THREE.Vector3(0, .4, 0)); ring.userData.k = 0; ring.material.color.set('#ffb347'); ring.visible = true }
        if (anim && state === 'braise' && was !== 'braise') burst(vc().add(new THREE.Vector3(0, 1, 0)), 30, ['#ff6a2a', '#ffb347'], 3, -1, 1.5);
      },
      update(T, dt) {
        if (seaU) seaU.T.value = T;
        updateTasks(T, dt);
        if (visitor.visible) { const a = T * .22; visitor.position.set(V.x + Math.cos(a) * 11, vBase + .2, V.z + Math.sin(a) * 11); visitor.rotation.y = -a; walk(visitor, dt, true) }
        // flamme : la taille suit la série, la braise rougeoie, le feu éteint fume à peine
        const fs = flameS, target = fs.state === 'feu' ? .75 + Math.min(1, fs.streak / 30) * 1.1 + (fs.full ? .15 : 0) : 0;
        fs.k += (target - fs.k) * Math.min(1, dt * 2.5);
        flames.visible = fs.k > .03; flames.scale.set(fs.k, fs.k * (1 + Math.sin(T * 11) * .06 + Math.sin(T * 17) * .04), fs.k);
        fl.forEach((m, i) => { m.rotation.y = T * (1 + i) * .7; const f = 1 + Math.sin(T * (8 + i * 1.7) + i * 2) * .14 + Math.sin(T * 23 + i) * .05; m.scale.set(1 + Math.sin(T * 7 + i) * .1, f, 1 + Math.cos(T * 6 + i) * .1); m.rotation.z = Math.sin(T * 3 + i * 1.3) * .12 });
        logM.emissiveIntensity = fs.state === 'braise' ? .9 + Math.sin(T * 2.2) * .45 : fs.state === 'feu' ? .5 : 0;
        fireL.intensity = fs.state === 'feu' ? (28 + fs.k * 20) * (1 + Math.sin(T * 13) * .08) : fs.state === 'braise' ? 6 + Math.sin(T * 2.2) * 3 : 0;
        if (!reduce) { const p = vc().add(new THREE.Vector3(0, 1 + fs.k * 2.4, 0)); if (fs.state === 'feu' && Math.random() < .35) burst(p, 1, ['#ffd46b', '#ff8a3d'], 1.2, -2.5, 1.2); else if (fs.state === 'braise' && Math.random() < .12) burst(p, 1, ['#ff6a2a'], .6, -1.2, 1.6); else if (fs.state === 'eteint' && Math.random() < .04) burst(p, 1, ['#cfc8d0'], .4, -1, 2.4) }
        items.forEach((it, i) => {
          const u = it.userData;
          if (u.pop < 1) { u.pop = Math.min(1, u.pop + dt * 1.6); const p = u.pop, s = 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2); it.scale.setScalar(Math.max(.01, s) * u.bs) }
          if (u.spin) u.spin.rotation.x = T * 1.2;
          if (u.spinY) u.spinY.rotation.y = T * .8;
          if (u.swing) u.swing.rotation.x = Math.sin(T * 1.8 + i) * .5;
          if (u.wander) { const b = u.base, a = T * .15 + i * 2; it.position.x = b.x + Math.sin(a) * 1.2; it.position.z = b.z + Math.cos(a * .8) * 1.2; it.rotation.y = Math.atan2(Math.cos(a), -Math.sin(a) * .8) }
          if (u.boat !== undefined) { it.position.y = -.15 + Math.sin(T * 1.4 + i) * .12; it.rotation.z = Math.sin(T * 1.1 + i) * .06 }
          if (u.sail) { const a = T * .035, r = 150; it.position.set(Math.cos(a) * r, -.1 + Math.sin(T * 1.3) * .2, Math.sin(a) * r * .92); it.rotation.y = -a; it.rotation.z = Math.sin(T * .9) * .05 }
          if (u.cable) { const t = (Math.sin(T * .08) * .5 + .5) * .9 + .05, p = u.cable.curve.getPoint(t); u.cable.cab.position.copy(p) }
        });
        clouds.forEach(c => { c.a += c.sp * dt; c.g.position.x = c.pk.x + Math.cos(c.a) * c.r; c.g.position.z = c.pk.z + Math.sin(c.a) * c.r });
        [...eagles, ...gulls].forEach((e, j) => { e.a += dt * e.sp; const f = Math.sin(T * 2.4 + j) * .25; e.L.rotation.z = f; e.R.rotation.z = -f; e.g.position.set(e.c.x + Math.cos(e.a) * e.r, e.y + Math.sin(T * .5 + j) * 2, e.c.z + Math.sin(e.a) * e.r); e.g.rotation.y = -e.a; e.g.rotation.z = .3 });
        ibexes.forEach((b, j) => { b.g.rotation.y = Math.sin(T * .2 + j) * 1.5 });
        wfall.material.opacity = .6 + Math.sin(T * 6) * .1;
        if (ring.visible) { ring.userData.k += dt * .7; const k = ring.userData.k; ring.scale.setScalar(2 + k * 22); ring.material.opacity = Math.max(0, 1 - k); if (k > 1) ring.visible = false }
        if (rainbow.visible) { rainbow.userData.t += dt; const t = rainbow.userData.t, o = t < 1 ? t : t > 5 ? Math.max(0, 1 - (t - 5)) : 1; rainbow.children.forEach(m => m.material.opacity = o * .55); if (t > 6) rainbow.visible = false }
      },
    };
  },
};
