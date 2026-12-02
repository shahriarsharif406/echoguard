import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function createScene(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { document.querySelector('.fallback-bg').style.display = 'block'; return { setLevel() {}, setRisk() {}, setBusy() {} }; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  cam.position.set(0, 0.2, 9);

  const group = new THREE.Group(); scene.add(group);

  // Voice orb — smooth, displaced icosphere
  let geo = new THREE.IcosahedronGeometry(1.9, 5); geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo, 1e-4); geo.computeVertexNormals();
  const base = geo.attributes.position.array.slice();
  const orbMat = new THREE.MeshPhysicalMaterial({ color: 0x00c2a8, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.35, iridescenceIOR: 1.4, envMapIntensity: 0.55 });
  const orb = new THREE.Mesh(geo, orbMat); group.add(orb);

  // Equalizer ring of rounded bars
  const N = 72, bars = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.045, 0.5, 4, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x5b3df5, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.2 }), N);
  const eq = new THREE.Group(); eq.rotation.x = 0.42; eq.rotation.z = -0.12; eq.add(bars); group.add(eq);
  const dummy = new THREE.Object3D();

  // Orbit rings
  const rings = [];
  [[3.0, 0x5b3df5, 0.5, 0.2], [3.45, 0xffffff, 0.6, -0.35], [3.9, 0xff3d8b, 0.5, 0.15]].forEach(([r, c, tilt, sp], i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 16, 180), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.25 }));
    m.rotation.x = Math.PI / 2 + tilt * (i % 2 ? -1 : 1); m.userData.sp = sp; group.add(m); rings.push(m);
  });
  // Echo spheres drifting on the rings
  const echoes = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.1 + (i % 3) * 0.05, 32, 32), new THREE.MeshPhysicalMaterial({ color: [0xffffff, 0x5b3df5, 0xff3d8b][i % 3], roughness: 0.12, clearcoat: 1 }));
    s.userData = { a: (i / 9) * Math.PI * 2, r: 3 + (i % 3) * 0.45, sp: 0.1 + (i % 4) * 0.05, y: ((i % 5) - 2) * 0.28 };
    group.add(s); echoes.push(s);
  }
  scene.add(new THREE.HemisphereLight(0xfff1d6, 0xff6a8a, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff3d8b, 1.8); rim.position.set(-5, -2, -3); scene.add(rim);

  const state = { level: 0, smooth: 0, busy: 0, risk: 0 };
  const cSafe = new THREE.Color(0x00c2a8), cWarn = new THREE.Color(0xffb21e), cBad = new THREE.Color(0xff1f6b), tmp = new THREE.Color();
  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h;
    const wide = w > 760; group.position.set(wide ? 2.3 : 0, wide ? 0.55 : 1.7, 0); group.scale.setScalar(wide ? 0.88 : 0.5);
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const clock = new THREE.Clock(); let t0 = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05); t0 += dt;
    state.smooth += (Math.max(state.level, state.busy * (0.35 + 0.25 * Math.sin(t0 * 7))) - state.smooth) * 0.12;
    const amp = 0.08 + state.smooth * 0.45;
    const pos = geo.attributes.position, a = pos.array;
    for (let i = 0; i < a.length; i += 3) {
      const x = base[i], y = base[i + 1], z = base[i + 2];
      const n = Math.sin(x * 1.7 + t0 * 1.3) * Math.cos(y * 1.9 - t0 * 1.1) + Math.sin(z * 2.3 + t0 * 0.9) * 0.6;
      const k = 1 + n * amp * 0.45; a[i] = x * k; a[i + 1] = y * k; a[i + 2] = z * k;
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * Math.PI * 2, e = 0.4 + (Math.sin(i * 0.7 + t0 * 3) * 0.5 + 0.5) * (0.35 + state.smooth * 2.6);
      const r = 2.55; dummy.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r); dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, e, 1); dummy.updateMatrix(); bars.setMatrixAt(i, dummy.matrix);
    }
    bars.instanceMatrix.needsUpdate = true;
    // risk colour
    const r = state.risk; if (r < 0.5) tmp.copy(cSafe).lerp(cWarn, r * 2); else tmp.copy(cWarn).lerp(cBad, (r - 0.5) * 2);
    orbMat.color.lerp(tmp, 0.08);
    rings.forEach((m, i) => { m.rotation.z += dt * m.userData.sp * (reduce ? 0 : 1); });
    echoes.forEach(s => { const u = s.userData; u.a += dt * u.sp * (reduce ? 0 : 1); s.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(u.a * 2) * 0.15, Math.sin(u.a) * u.r); });
    group.rotation.y += (mouse.x * 0.5 - group.rotation.y) * 0.04 + (reduce ? 0 : dt * 0.08);
    group.rotation.x += (mouse.y * 0.25 - group.rotation.x) * 0.04;
    renderer.render(scene, cam); requestAnimationFrame(frame);
  }
  frame();
  return { setLevel: v => state.level = v, setRisk: v => state.risk = v, setBusy: v => state.busy = v ? 1 : 0 };
}
