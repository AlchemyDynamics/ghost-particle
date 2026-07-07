/* ============================================================
   GHOST PARTICLE — 3D Engine
   Phase 1 (COLLIDER): the COLLIDOSCOPE barrel detector —
     beam pipe → tracker → ECAL → HCAL → muon chambers,
     beams race in, collide, tracks bloom outward.
   Phase 2 (DIVE): the camera falls into the collision point,
     the detector dissolves, time freezes at t ≈ 10⁻²² s.
   Phase 3 (GHOST): you are an abstract ghost particle drifting
     through the frozen instant; touch each particle to
     commune with it and learn what it is.
   ============================================================ */

const Scene3D = (() => {
  const LAYERS = {
    pipe:   0.12,
    tracker: 1.15,
    ecal:   1.75,
    hcal:   2.55,
    muon:   3.9,
  };
  const HALF_LEN = { tracker: 2.6, ecal: 3.2, hcal: 4.0, muon: 5.2 };
  const STOP_R = { ecal: LAYERS.ecal, hcal: LAYERS.hcal, exit: LAYERS.muon + 1.2 };

  let scene, camera, renderer, controls;
  let eventGroup, beamGroup, detectorGroup, microGroup, ghostGroup;
  let trackMeshes = [];
  let raycaster, pointer;
  let animating = [];        // tracks being progressively revealed
  let clock = { t: 0 };
  let flashLight, ringPulses = [];
  let canvasEl;

  /* phase: 'collider' | 'diving' | 'ghost' | 'resurfacing' */
  let phase = 'collider';

  /* ghost state */
  let ghost = null;          // { group, core, haze, veil, trail, trailPts, vel }
  let motes = [];            // [{ idx, p, sp, pos, mesh, glow, ring, label, identified, baseR }]
  let form = null;           // current FORMS entry
  let keys = {};
  let autopilot = null;      // mote being flown to
  let communing = null;      // { mote, t }
  let fieldCurl = 0.32;      // the residual solenoid current that nudges the ghost
  let callbacks = { commune: null, communeStart: null };
  let diveAnim = null, resurfaceAnim = null;
  let bFieldNow = 3.8;
  let instantCore = null;

  /* ---------- textures ---------- */
  function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  function ringTexture(color = '#ffffff') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  function labelTexture(symbol, name, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = hexToRGBA(color, 0.92);
    ctx.font = 'bold 52px "Segoe UI Symbol", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = color; ctx.shadowBlur = 18;
    ctx.fillText(symbol, 128, 42);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(235,245,255,0.95)';
    ctx.font = '600 24px "Rajdhani", sans-serif';
    ctx.fillText(name.toUpperCase(), 128, 95);
    return new THREE.CanvasTexture(c);
  }

  function hexToRGBA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  let GLOW_TEX, SPARK_TEX, RING_TEX;

  /* ---------- detector geometry (the COLLIDOSCOPE collider) ---------- */
  function buildDetector() {
    detectorGroup = new THREE.Group();

    const mkCyl = (r, len, color, opacity) => {
      const geo = new THREE.CylinderGeometry(r, r, len, 48, 1, true);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.baseOpacity = opacity;
      return mesh;
    };
    const mkWire = (r, len, color, opacity, segs = 24) => {
      const group = new THREE.Group();
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      mat.userData = { baseOpacity: opacity };
      for (const zf of [-0.5, 0, 0.5]) {
        const pts = [];
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), zf * len));
        }
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
      }
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const pts = [
          new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), -len / 2),
          new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), len / 2),
        ];
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
      }
      return group;
    };

    detectorGroup.add(mkCyl(LAYERS.pipe, HALF_LEN.muon * 2.4, 0x88e0ff, 0.25));
    detectorGroup.add(mkWire(LAYERS.tracker, HALF_LEN.tracker * 2, 0x22d3ee, 0.16, 28));
    detectorGroup.add(mkWire(LAYERS.ecal,    HALF_LEN.ecal * 2,    0x4ade80, 0.13, 32));
    detectorGroup.add(mkWire(LAYERS.hcal,    HALF_LEN.hcal * 2,    0xfb923c, 0.11, 36));
    detectorGroup.add(mkWire(LAYERS.muon,    HALF_LEN.muon * 2,    0xf87171, 0.09, 16));
    detectorGroup.add(mkCyl(LAYERS.tracker, HALF_LEN.tracker * 2, 0x22d3ee, 0.03));
    detectorGroup.add(mkCyl(LAYERS.ecal,    HALF_LEN.ecal * 2,    0x4ade80, 0.025));
    detectorGroup.add(mkCyl(LAYERS.hcal,    HALF_LEN.hcal * 2,    0xfb923c, 0.02));

    scene.add(detectorGroup);
  }

  /* fade every detector material toward k×base — used by the dive */
  function detectorOpacity(k) {
    detectorGroup.traverse(o => {
      if (!o.material) return;
      const base = (o.material.userData && o.material.userData.baseOpacity) || o.userData.baseOpacity;
      if (base !== undefined) o.material.opacity = base * k;
    });
    detectorGroup.visible = k > 0.005;
  }

  /* ---------- beams ---------- */
  function buildBeams() {
    beamGroup = new THREE.Group();
    const mat = new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0x7dd3fc, transparent: true, blending: THREE.AdditiveBlending });
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const s = new THREE.Sprite(mat.clone());
        s.scale.set(0.5, 0.5, 1);
        s.userData = { dir, offset: i * 1.4 };
        s.visible = false;
        beamGroup.add(s);
      }
    }
    scene.add(beamGroup);
  }

  /* ---------- public: init ---------- */
  function init(canvas) {
    canvasEl = canvas;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05060f, 0.018);

    camera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
    camera.position.set(6.5, 4.5, 8.5);

    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 30;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.5;

    GLOW_TEX = glowTexture();
    SPARK_TEX = glowTexture('rgba(255,255,240,1)', 'rgba(255,200,80,0)');
    RING_TEX = ringTexture();

    buildDetector();
    buildBeams();

    eventGroup = new THREE.Group();
    scene.add(eventGroup);
    microGroup = new THREE.Group();
    microGroup.visible = false;
    scene.add(microGroup);

    flashLight = new THREE.PointLight(0xffffff, 0, 30);
    scene.add(flashLight);

    // ambient starfield dust
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 350; i++) {
      const r = 18 + Math.random() * 50;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      starPos.push(r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph));
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x334155, size: 0.12, transparent: true, opacity: 0.7 })));

    raycaster = new THREE.Raycaster();
    pointer = new THREE.Vector2();

    canvas.addEventListener('pointerdown', e => { canvas._downXY = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', e => {
      if (!canvas._downXY) return;
      const [dx, dy] = [e.clientX - canvas._downXY[0], e.clientY - canvas._downXY[1]];
      if (Math.hypot(dx, dy) < 6) handleClick(e);
    });

    window.addEventListener('keydown', e => { keys[e.code] = true; });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    window.addEventListener('resize', resize);
    // window resize alone misses grid reflows and iOS reports stale sizes
    // right after rotation — observe the pane itself
    if (window.ResizeObserver) {
      new ResizeObserver(resize).observe(canvasEl.parentElement || canvasEl);
    }
    resize();
    requestAnimationFrame(loop);
  }

  function resize() {
    const w = canvasEl.clientWidth || canvasEl.parentElement.clientWidth;
    const h = canvasEl.clientHeight || canvasEl.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* clicking a mote in ghost phase sends the ghost there */
  function handleClick(e) {
    if (phase !== 'ghost') return;
    const rect = canvasEl.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const meshes = motes.map(m => m.glow);
    const hits = raycaster.intersectObjects(meshes);
    if (hits.length) {
      const mote = motes[meshes.indexOf(hits[0].object)];
      if (mote) autopilot = mote;
    }
  }

  function onCommune(cb) { callbacks.commune = cb; }
  function onCommuneStart(cb) { callbacks.communeStart = cb; }

  /* ---------- track building (collider phase) ---------- */
  function addTrack(points, color, opts = {}) {
    const pts = points.map(p => new THREE.Vector3(p.x, p.y, p.z));
    if (pts.length < 2) return null;
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    geo.setDrawRange(0, 0);
    const mat = opts.dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: opts.opacity || 0.9 })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity: opts.opacity || 0.9, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(geo, mat);
    if (opts.dashed) line.computeLineDistances();
    line.userData.totalPts = pts.length;
    eventGroup.add(line);
    trackMeshes.push(line);
    animating.push({ line, n: pts.length, shown: 0, speed: opts.speed || 1.6, delay: opts.delay || 0 });
    return { line, endPoint: pts[pts.length - 1], midPoint: pts[Math.floor(pts.length * 0.65)] };
  }

  function addBlob(pos, color, size = 0.5, delay = 0, group = eventGroup) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.position.set(pos.x, pos.y, pos.z);
    m.scale.set(size, size, 1);
    group.add(m);
    ringPulses.push({ sprite: m, t: -delay, fadeIn: true, baseSize: size });
    return m;
  }

  /* ---------- render one collision event (collider phase) ---------- */
  function renderEvent(event, bField) {
    clearEvent();
    bFieldNow = bField;
    const parts = event.particles;

    parts.forEach((p, idx) => {
      const sp = PARTICLES[p.species];
      const color = new THREE.Color(sp.color);
      const stopR = STOP_R[sp.stopAt] || STOP_R.hcal;
      const delay = p.isChild ? 0.35 : 0;

      switch (sp.kind) {
        case 'helix': {
          const pts = Physics.helixPoints(p, bField, stopR, HALF_LEN.hcal);
          const tr = addTrack(pts, color, { delay });
          if (!tr) break;
          if (sp.stopAt !== 'exit') addBlob(tr.endPoint, color, sp.stopAt === 'ecal' ? 0.55 : 0.75, delay + 0.5);
          else addBlob(tr.endPoint, color, 0.4, delay + 0.5);
          break;
        }
        case 'photon': {
          const pts = Physics.linePoints(p, stopR, HALF_LEN.ecal);
          const tr = addTrack(pts, color, { opacity: 0.55, delay });
          if (!tr) break;
          addBlob(tr.endPoint, color, 0.8, delay + 0.4);
          break;
        }
        case 'missing': {
          const pts = Physics.linePoints(p, STOP_R.exit, HALF_LEN.muon);
          addTrack(pts, 0x94a3b8, { dashed: true, opacity: 0.7, delay });
          break;
        }
        case 'jet': {
          // collimated cone of 6–9 sub-tracks
          const nSub = 6 + Math.floor(Math.random() * 4);
          for (let i = 0; i < nSub; i++) {
            const sub = {
              ...p,
              pT: Math.max(0.6, p.pT * (0.25 + Math.random() * 0.5)),
              phi: p.phi + (Math.random() - 0.5) * 0.42,
              eta: p.eta + (Math.random() - 0.5) * 0.42,
              charge: Math.random() < 0.5 ? 1 : -1,
            };
            const pts = Physics.helixPoints(sub, bField, STOP_R.hcal, HALF_LEN.hcal);
            const tr = addTrack(pts, color, { opacity: 0.8, delay: delay + i * 0.04 });
            if (tr && i < 3) addBlob(tr.endPoint, color, 0.6, delay + 0.6);
          }
          break;
        }
        case 'vee': {
          const o = p.origin || { x: 0, y: 0, z: 0 };
          const vtx = p.decayVertex || { x: o.x + 0.4 * Math.cos(p.phi), y: o.y + 0.4 * Math.sin(p.phi), z: o.z };
          addTrack([o, vtx], color, { dashed: true, opacity: 0.35, delay });
          addBlob(vtx, color, 0.45, delay + 0.3);
          break;
        }
        case 'boss': {
          const burst = new THREE.Sprite(new THREE.SpriteMaterial({
            map: SPARK_TEX, color, transparent: true, opacity: 0,
            blending: THREE.AdditiveBlending, depthWrite: false,
          }));
          const sc = sp.rarity === 'legendary' ? 2.6 : 1.7;
          burst.position.set(p.origin.x, p.origin.y, p.origin.z);
          burst.scale.set(sc, sc, 1);
          eventGroup.add(burst);
          ringPulses.push({ sprite: burst, t: 0, fadeIn: true, baseSize: sc, throb: true });
          break;
        }
      }
    });

    flashLight.intensity = 3.5;
    controls.autoRotate = true;
  }

  function clearEvent() {
    eventGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (eventGroup.children.length) eventGroup.remove(eventGroup.children[0]);
    trackMeshes = [];
    animating = [];
    // photon-streak pulses carry a `line` instead of a `sprite` — guard both
    ringPulses = ringPulses.filter(r => (r.sprite || r.line) && (r.sprite || r.line).parent === microGroup);
  }

  /* ---------- beam / fire animation ---------- */
  let beamAnim = null;
  function playBeams(duration, onCollide) {
    beamAnim = { t: 0, duration, onCollide, collided: false };
    beamGroup.children.forEach(s => { s.visible = true; });
  }

  function flash() {
    flashLight.intensity = 14;
    const f = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    f.scale.set(6, 6, 1);
    eventGroup.add(f);
    ringPulses.push({ sprite: f, t: 0, flash: true, baseSize: 6 });
  }

  /* ============================================================
     THE DIVE — into the frozen instant
     ============================================================ */
  const MICRO_HALF_LEN = 7;

  function buildGhost() {
    ghostGroup = new THREE.Group();
    const mk = (size, color, opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: GLOW_TEX, color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.scale.set(size, size, 1);
      ghostGroup.add(s);
      return s;
    };
    const haze = mk(1.7, 0xa78bfa, 0.32);
    const veil = mk(0.95, 0x5eead4, 0.5);
    const core = mk(0.42, 0xffffff, 0.95);

    // wispy trail
    const N = 46;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
    const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({
      map: GLOW_TEX, color: 0x8de9dd, size: 0.3, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    microGroup.add(trail);
    microGroup.add(ghostGroup);

    ghost = {
      group: ghostGroup, haze, veil, core, trail,
      trailPts: Array.from({ length: N }, () => new THREE.Vector3()),
      vel: new THREE.Vector3(),
      breathe: Math.random() * 6,
    };
  }

  function moteDirection(p) {
    const dx = Math.cos(p.phi), dy = Math.sin(p.phi), dz = Math.sinh(p.eta) * 0.55;
    const v = new THREE.Vector3(dx, dy, dz);
    return v.normalize();
  }

  /* Build the frozen interior of the collision from the event's particles. */
  function buildMicroWorld(event, moteIdxs) {
    // the instant itself — a caged white core at the origin
    instantCore = new THREE.Group();
    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: SPARK_TEX, color: 0xffffff, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    coreGlow.scale.set(2.6, 2.6, 1);
    instantCore.add(coreGlow);
    const haze2 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xbfe6ff, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    haze2.scale.set(5.5, 5.5, 1);
    instantCore.add(haze2);
    instantCore.userData = { coreGlow, haze: haze2 };
    microGroup.add(instantCore);

    // faint spherical shimmer — the boundary of the instant
    const shellGeo = new THREE.SphereGeometry(9.5, 28, 20);
    const shell = new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({
      color: 0x312e81, wireframe: true, transparent: true, opacity: 0.07,
    }));
    microGroup.add(shell);

    motes = [];
    moteIdxs.forEach((idx, order) => {
      const p = event.particles[idx];
      const sp = PARTICLES[p.species];
      const color = new THREE.Color(sp.color);

      // each particle frozen partway along its real trajectory:
      // golden-ratio spacing keeps the motes from clumping
      const targetR = 2.6 + 5.6 * ((order * 0.618034) % 1);
      const scaledOrigin = {
        x: (p.origin?.x || 0) * 2.5,
        y: (p.origin?.y || 0) * 2.5,
        z: (p.origin?.z || 0) * 2.5,
      };
      const pm = { ...p, origin: scaledOrigin };

      let filPts;
      if (sp.kind === 'helix' || sp.kind === 'jet') {
        filPts = Physics.helixPoints(pm, bFieldNow, targetR, MICRO_HALF_LEN, 70);
      } else if (sp.kind === 'boss') {
        const dir = moteDirection(p);
        const end = dir.clone().multiplyScalar(Math.min(targetR, 3.2)).add(new THREE.Vector3(scaledOrigin.x, scaledOrigin.y, scaledOrigin.z));
        filPts = [scaledOrigin, { x: end.x, y: end.y, z: end.z }];
      } else {
        filPts = Physics.linePoints(pm, targetR, MICRO_HALF_LEN);
      }
      if (!filPts || filPts.length < 2) {
        const dir = moteDirection(p);
        const end = dir.clone().multiplyScalar(targetR);
        filPts = [{ x: 0, y: 0, z: 0 }, { x: end.x, y: end.y, z: end.z }];
      }

      // frozen filament — the path it has taken so far
      const vpts = filPts.map(q => new THREE.Vector3(q.x, q.y, q.z));
      const fil = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(vpts),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending })
      );
      microGroup.add(fil);

      const pos = vpts[vpts.length - 1].clone();

      // the particle itself — size hints at mass (log scale)
      const massSize = 0.34 + 0.16 * Math.log10(1 + (sp.massGeV || 0) * 10);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: GLOW_TEX, color, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.position.copy(pos);
      glow.scale.set(massSize * 2.6, massSize * 2.6, 1);
      microGroup.add(glow);

      const ring = new THREE.Sprite(new THREE.SpriteMaterial({
        map: RING_TEX, color, transparent: true, opacity: 0.0,
        depthWrite: false,
      }));
      ring.position.copy(pos);
      ring.scale.set(1.4, 1.4, 1);
      microGroup.add(ring);

      motes.push({
        idx, p, sp, pos, glow, ring, fil,
        label: null, identified: false,
        baseSize: massSize * 2.6,
        pulse: Math.random() * Math.PI * 2,
        home: pos.clone(),
      });
    });

    buildGhost();
    ghost.group.position.set(0, 0, 0);
  }

  function clearMicroWorld() {
    microGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (microGroup.children.length) microGroup.remove(microGroup.children[0]);
    ringPulses = ringPulses.filter(r => (r.sprite || r.line) && (r.sprite || r.line).parent !== microGroup);
    motes = [];
    ghost = null;
    instantCore = null;
    autopilot = null;
    communing = null;
  }

  /* diveIn — the cinematic fall into the collision */
  function diveIn(event, moteIdxs, formDef, onArrived) {
    phase = 'diving';
    form = formDef;
    controls.autoRotate = false;
    controls.enabled = false;
    buildMicroWorld(event, moteIdxs);
    microGroup.visible = true;
    microGroup.scale.setScalar(0.02);

    const from = camera.position.clone();
    // dive toward a viewpoint just off the origin
    const to = new THREE.Vector3(2.6, 1.7, 3.4);
    diveAnim = { t: 0, dur: 3.0, from, to, onArrived };
  }

  function finishDive() {
    phase = 'ghost';
    microGroup.scale.setScalar(1);
    detectorOpacity(0);
    eventGroup.visible = false;
    scene.fog.density = 0.028;
    controls.enabled = true;
    controls.minDistance = 1.4;
    controls.maxDistance = 16;
    controls.autoRotate = false;
  }

  /* resurface — climb back out to the control room */
  function resurface(onDone) {
    phase = 'resurfacing';
    controls.enabled = false;
    const from = camera.position.clone();
    const to = new THREE.Vector3(6.5, 4.5, 8.5);
    resurfaceAnim = { t: 0, dur: 2.2, from, to, onDone };
  }

  function finishResurface() {
    phase = 'collider';
    clearMicroWorld();
    microGroup.visible = false;
    eventGroup.visible = true;
    detectorOpacity(1);
    scene.fog.density = 0.018;
    controls.enabled = true;
    controls.minDistance = 2.2;
    controls.maxDistance = 30;
    controls.target.set(0, 0, 0);
    controls.autoRotate = true;
  }

  /* ---------- ghost form & abilities ---------- */
  function setForm(formDef) {
    form = formDef;
    if (!ghost) return;
    const gold = formDef.id === 'higgs';
    ghost.veil.material.color.set(gold ? 0xfde047 : 0x5eead4);
    ghost.haze.material.color.set(gold ? 0xfbbf24 : 0xa78bfa);
    ghost.trail.material.color.set(gold ? 0xfcd34d : 0x8de9dd);
    ghost.haze.scale.setScalar(gold ? 2.6 : 1.7);
  }

  /* H → γγ — twin photons streak out, light up the neighbourhood */
  function goldenBurst(radius) {
    if (!ghost) return [];
    const origin = ghost.group.position.clone();
    flashLight.position.copy(origin);
    flashLight.intensity = 16;

    const dir = new THREE.Vector3().randomDirection ? new THREE.Vector3().randomDirection()
      : new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    for (const s of [1, -1]) {
      const end = origin.clone().add(dir.clone().multiplyScalar(9 * s));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([origin, end]),
        new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 1, blending: THREE.AdditiveBlending })
      );
      microGroup.add(line);
      ringPulses.push({ line, t: 0, photon: true });
      addBlob(end, '#fef08a', 1.1, 0.15, microGroup);
    }
    const f = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xfff7c0, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    f.position.copy(origin);
    f.scale.set(4, 4, 1);
    microGroup.add(f);
    ringPulses.push({ sprite: f, t: 0, flash: true, baseSize: 4 });

    return motes.filter(m => !m.identified && m.pos.distanceTo(origin) <= radius).map(m => m.idx);
  }

  /* mark a mote as identified — swap its ring for a name label */
  function communeResolve(idx, symbol, name, color) {
    const mote = motes.find(m => m.idx === idx);
    if (!mote || mote.identified) return;
    mote.identified = true;
    mote.ring.material.opacity = 0;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map: labelTexture(symbol, name, color), transparent: true, opacity: 0,
      depthWrite: false, depthTest: false,
    }));
    label.position.copy(mote.pos).add(new THREE.Vector3(0, 0.75, 0));
    label.scale.set(2.0, 1.0, 1);
    label.renderOrder = 999;
    microGroup.add(label);
    mote.label = label;
    // identification halo
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: RING_TEX, color, transparent: true, opacity: 0.9, depthWrite: false,
    }));
    halo.position.copy(mote.pos);
    halo.scale.set(0.8, 0.8, 1);
    microGroup.add(halo);
    ringPulses.push({ sprite: halo, t: 0, expandRing: true, baseSize: 0.8 });
  }

  function remainingMotes() { return motes.filter(m => !m.identified).length; }
  function totalMotes() { return motes.length; }

  /* ---------- ghost movement & communing ---------- */
  const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();

  function ghostTick(dt) {
    if (!ghost || phase !== 'ghost') return;
    const fm = form || FORMS.ghost;
    const pos = ghost.group.position;

    // input → camera-relative thrust
    _f.set(0, 0, 0);
    camera.getWorldDirection(_v);
    _r.crossVectors(_v, camera.up).normalize();
    if (keys.KeyW || keys.ArrowUp) _f.add(_v);
    if (keys.KeyS || keys.ArrowDown) _f.sub(_v);
    if (keys.KeyA || keys.ArrowLeft) _f.sub(_r);
    if (keys.KeyD || keys.ArrowRight) _f.add(_r);
    if (keys.Space) _f.y += 1;
    if (keys.ShiftLeft || keys.ShiftRight) _f.y -= 1;

    if (_f.lengthSq() > 0) {
      autopilot = null;
      _f.normalize().multiplyScalar(fm.accel * dt);
      ghost.vel.add(_f);
    } else if (autopilot) {
      _v.copy(autopilot.pos).sub(pos);
      const d = _v.length();
      if (d < (fm.scanRadius || 1) * 0.6) autopilot = null;
      else ghost.vel.add(_v.normalize().multiplyScalar(fm.accel * dt));
    }

    // residual solenoid current — bends the chargeless... wait, no.
    // The ghost is *almost* nothing, but the frozen field still drags
    // whatever it can. The Higgs Form (charge 0, color 0) is immune.
    if (!fm.fieldImmune) {
      _v.set(-pos.y, pos.x, 0);
      if (_v.lengthSq() > 0.01) ghost.vel.add(_v.normalize().multiplyScalar(fieldCurl * dt));
    }

    // drag + speed cap
    ghost.vel.multiplyScalar(Math.max(0, 1 - fm.drag * dt));
    if (ghost.vel.length() > fm.maxSpeed) ghost.vel.setLength(fm.maxSpeed);
    pos.addScaledVector(ghost.vel, dt);

    // keep the ghost inside the instant
    if (pos.length() > 9.0) pos.setLength(9.0);

    // breathing
    ghost.breathe += dt;
    const b = 1 + 0.12 * Math.sin(ghost.breathe * 2.1);
    ghost.veil.scale.setScalar((form && form.id === 'higgs' ? 1.25 : 0.95) * b);
    ghost.core.scale.setScalar(0.42 * (1 + 0.2 * Math.sin(ghost.breathe * 3.3)));

    // trail
    ghost.trailPts.pop();
    ghost.trailPts.unshift(pos.clone());
    const attr = ghost.trail.geometry.getAttribute('position');
    for (let i = 0; i < ghost.trailPts.length; i++) {
      attr.setXYZ(i, ghost.trailPts[i].x, ghost.trailPts[i].y, ghost.trailPts[i].z);
    }
    attr.needsUpdate = true;

    // Higgs mass aura — heavy things lean toward you, massless things ignore you
    if (fm.massAura > 0) {
      for (const m of motes) {
        if ((m.sp.massGeV || 0) <= 0) continue;     // photons & gluons don't couple
        const d = m.pos.distanceTo(pos);
        if (d < fm.massAura && d > 1.0) {
          const pull = (1 - d / fm.massAura) * 0.65 * dt;
          m.pos.lerp(pos, pull);
          m.glow.position.copy(m.pos);
          m.ring.position.copy(m.pos);
          if (m.label) m.label.position.copy(m.pos).add(new THREE.Vector3(0, 0.75, 0));
        }
      }
    }

    // communing — dwell near an unidentified particle
    let nearest = null, nd = Infinity;
    for (const m of motes) {
      if (m.identified) continue;
      const d = m.pos.distanceTo(pos);
      if (d < nd) { nd = d; nearest = m; }
    }
    const scanR = fm.scanRadius || 1.05;
    if (nearest && nd <= scanR) {
      if (!communing || communing.mote !== nearest) {
        communing = { mote: nearest, t: 0 };
        if (callbacks.communeStart) callbacks.communeStart(nearest.idx);
      }
      communing.t += dt;
      nearest.ring.material.opacity = 0.9;
      const k = Math.max(0.25, 1.1 - communing.t * 1.3);
      nearest.ring.scale.set(k * 1.6, k * 1.6, 1);
      if (communing.t >= 0.7) {
        const done = communing.mote;
        communing = null;
        if (callbacks.commune) callbacks.commune(done.idx);
      }
    } else if (communing) {
      communing.mote.ring.material.opacity = 0.25;
      communing.mote.ring.scale.set(1.4, 1.4, 1);
      communing = null;
    }

    // mote idle pulse + proximity rings
    for (const m of motes) {
      const tw = 1 + 0.15 * Math.sin(clock.t * 2.4 + m.pulse);
      m.glow.scale.set(m.baseSize * tw, m.baseSize * tw, 1);
      if (!m.identified && (!communing || communing.mote !== m)) {
        const d = m.pos.distanceTo(pos);
        m.ring.material.opacity = d < scanR * 2.4 ? 0.45 : 0.14;
      }
      if (m.label && m.label.material.opacity < 1) {
        m.label.material.opacity = Math.min(1, m.label.material.opacity + dt * 1.6);
      }
    }

    // the instant core breathes
    if (instantCore) {
      const k = 1 + 0.08 * Math.sin(clock.t * 1.7);
      instantCore.userData.coreGlow.scale.set(2.6 * k, 2.6 * k, 1);
      instantCore.userData.haze.material.opacity = 0.32 + 0.1 * Math.sin(clock.t * 0.9);
    }

    // camera follows the ghost
    controls.target.lerp(pos, Math.min(1, dt * 4));
  }

  /* ---------- main loop ---------- */
  let lastT = 0;
  function loop(t) {
    // schedule the next frame FIRST — an exception below must never kill the loop
    requestAnimationFrame(loop);
    try { tick(t); } catch (e) { /* keep animating */ }
  }

  const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

  function tick(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    clock.t += dt;

    // progressive track reveal (collider phase)
    for (const a of animating) {
      if (a.delay > 0) { a.delay -= dt; continue; }
      a.shown = Math.min(a.n, a.shown + a.n * dt * a.speed);
      a.line.geometry.setDrawRange(0, Math.floor(a.shown));
    }

    // blobs / bursts / photon streaks
    for (const r of ringPulses) {
      r.t += dt;
      if (r.t < 0) continue;
      if (r.photon) {
        r.line.material.opacity = Math.max(0, 1 - r.t * 0.8);
        continue;
      }
      if (r.flash) {
        r.sprite.material.opacity = Math.max(0, 1 - r.t * 2.2);
        r.sprite.scale.setScalar(r.baseSize * (1 + r.t * 4));
        continue;
      }
      if (r.expandRing) {
        r.sprite.material.opacity = Math.max(0, 0.9 - r.t * 1.1);
        r.sprite.scale.setScalar(r.baseSize * (1 + r.t * 3.5));
        continue;
      }
      const o = Math.min(0.95, r.t * 2.5);
      r.sprite.material.opacity = r.throb ? o * (0.75 + 0.25 * Math.sin(clock.t * 5)) : o;
      if (r.throb) {
        const s = r.baseSize * (1 + 0.12 * Math.sin(clock.t * 5));
        r.sprite.scale.set(s, s, 1);
      }
    }

    // beams racing in
    if (beamAnim) {
      beamAnim.t += dt;
      const prog = beamAnim.t / beamAnim.duration;
      beamGroup.children.forEach(s => {
        const { dir, offset } = s.userData;
        const z = dir * (12 + offset) * (1 - prog);
        s.position.set(0, 0, z);
        s.material.opacity = Math.min(1, prog * 3);
        const sc = 0.3 + prog * 0.45;
        s.scale.set(sc, sc, 1);
      });
      if (prog >= 1 && !beamAnim.collided) {
        beamAnim.collided = true;
        beamGroup.children.forEach(s => { s.visible = false; });
        flash();
        const cb = beamAnim.onCollide;
        beamAnim = null;
        // isolate the game callback — its errors must not poison the render loop
        if (cb) { try { cb(); } catch (e) { /* game layer handles fallback */ } }
      }
    }

    // the dive
    if (diveAnim) {
      diveAnim.t += dt;
      const k = Math.min(1, diveAnim.t / diveAnim.dur);
      const e = easeInOut(k);
      camera.position.lerpVectors(diveAnim.from, diveAnim.to, e);
      controls.target.set(0, 0, 0);
      camera.lookAt(0, 0, 0);
      // the detector dissolves as you shrink past it
      detectorOpacity(Math.max(0, 1 - e * 1.6));
      // collider tracks fade into the growing micro world
      eventGroup.traverse(o => { if (o.material) o.material.opacity = Math.max(0, (o.material.opacity || 0) - dt * 0.6); });
      microGroup.scale.setScalar(0.02 + 0.98 * e * e);
      if (k >= 1) {
        const cb = diveAnim.onArrived;
        diveAnim = null;
        finishDive();
        if (cb) { try { cb(); } catch (e2) {} }
      }
    }

    // the climb back out
    if (resurfaceAnim) {
      resurfaceAnim.t += dt;
      const k = Math.min(1, resurfaceAnim.t / resurfaceAnim.dur);
      const e = easeInOut(k);
      camera.position.lerpVectors(resurfaceAnim.from, resurfaceAnim.to, e);
      camera.lookAt(0, 0, 0);
      microGroup.scale.setScalar(Math.max(0.02, 1 - e));
      detectorOpacity(Math.min(1, e * 1.4));
      if (k >= 1) {
        const cb = resurfaceAnim.onDone;
        resurfaceAnim = null;
        finishResurface();
        if (cb) { try { cb(); } catch (e2) {} }
      }
    }

    ghostTick(dt);

    flashLight.intensity = Math.max(0, flashLight.intensity - dt * 12);

    if (controls.enabled) controls.update();
    renderer.render(scene, camera);
  }

  function setAutoRotate(v) { controls.autoRotate = v; }
  function resetCamera() {
    camera.position.set(6.5, 4.5, 8.5);
    controls.target.set(0, 0, 0);
  }
  function getPhase() { return phase; }
  function ghostPosition() { return ghost ? ghost.group.position.clone() : null; }

  return {
    init, renderEvent, clearEvent, playBeams,
    diveIn, resurface, setForm, goldenBurst,
    onCommune, onCommuneStart, communeResolve,
    remainingMotes, totalMotes, getPhase, ghostPosition,
    setAutoRotate, resetCamera, resize,
  };
})();
