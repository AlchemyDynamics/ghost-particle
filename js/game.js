/* ============================================================
   GHOST PARTICLE — Game Controller
   COLLIDER: fire the beams (the COLLIDOSCOPE machine).
   DIVE: fall into the collision at t ≈ 10⁻²² s.
   GHOST: drift through the frozen instant, commune with every
          particle, and — if you've touched the Higgs — become
          the field itself.
   ============================================================ */

(() => {
  'use strict';

  /* ---------------- state ---------------- */
  const TOTAL_SPECIES = Object.keys(PARTICLES).length;
  const SAVE_KEY = 'ghost-particle-save-v1';

  const state = {
    discovered: new Set(),   // the Spirit Log (physics.js reads this for Higgs gating)
    seenCounts: {},
    collisions: 0,
    dives: 0,
    score: 0,
    achievements: new Set(),
    higgsFormUnlocked: false,
    higgsDryFires: 0,
  };

  let currentEvent = null;
  let firing = false;
  let no3D = false;
  let settings = { sqrtS: 1, lumi: 0.5, bField: 3.8 };

  /* ghost-phase session */
  let dive = null;   // { moteIdxs, identified:Set, higgsForm:{active,t}|null }

  /* ---------------- dom ---------------- */
  const $ = id => document.getElementById(id);
  const fireBtn = $('btn-fire');
  const hudStatus = $('hud-status');

  /* ---------------- save / load ---------------- */
  function save() {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      discovered: [...state.discovered],
      seenCounts: state.seenCounts,
      collisions: state.collisions,
      dives: state.dives,
      score: state.score,
      achievements: [...state.achievements],
      higgsFormUnlocked: state.higgsFormUnlocked,
      higgsDryFires: state.higgsDryFires,
    }));
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!d) return;
      state.discovered = new Set(d.discovered || []);
      state.seenCounts = d.seenCounts || {};
      state.collisions = d.collisions || 0;
      state.dives = d.dives || 0;
      state.score = d.score || 0;
      state.achievements = new Set(d.achievements || []);
      state.higgsFormUnlocked = !!d.higgsFormUnlocked;
      state.higgsDryFires = d.higgsDryFires || 0;
    } catch (e) { /* fresh start */ }
  }

  /* ---------------- splash ---------------- */
  const SPLASH_FACTS = [
    'Inside a collision, the particles exist for less than 10⁻²² seconds — but for you, that\'s forever.',
    'Neutrinos are nicknamed "ghost particles" — 100 trillion pass through your body every second.',
    'The Higgs field fills every cubic centimetre of the universe. You are wading through it right now.',
    'A particle collision recreates conditions from a trillionth of a second after the Big Bang.',
    'Detectors only see what touches them. Everything else is a ghost.',
    'The LHC\'s 40 million collision photographs per second still miss almost everything.',
  ];

  function initSplash() {
    $('splash-fact').textContent = '💡 ' + SPLASH_FACTS[Math.floor(Math.random() * SPLASH_FACTS.length)];
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch) {
      $('viewport-hint').innerHTML = '👆 drag to rotate · pinch to zoom · fire, then <b>dive in</b>';
    }
    $('splash-start').addEventListener('click', () => {
      SFX.unlock();
      SFX.click();
      $('splash').classList.add('fading');
      setTimeout(() => $('splash').remove(), 1300);
      if (!localStorage.getItem(SAVE_KEY)) openModal('modal-help');
      if (touch && window.matchMedia('(orientation: portrait)').matches) {
        setTimeout(() => toast('📱 <b>Tip:</b> rotate to landscape for the full experience'), 1600);
      }
    });
  }

  /* ---------------- sliders ---------------- */
  const E_MIN = 0.3, E_MAX = 13600;
  function sliderToEnergy(v) {
    return E_MIN * Math.pow(E_MAX / E_MIN, v / 1000);
  }
  function fmtEnergy(gev) {
    if (gev >= 1000) return (gev / 1000).toFixed(gev >= 10000 ? 1 : 2) + ' TeV';
    if (gev >= 10) return Math.round(gev) + ' GeV';
    return gev.toFixed(1) + ' GeV';
  }

  function updateEra() {
    const era = MACHINE_ERAS.find(e => settings.sqrtS <= e.maxGeV) || MACHINE_ERAS[MACHINE_ERAS.length - 1];
    $('era-name').textContent = era.name;
    $('era-sub').textContent = era.sub;
  }

  function initSliders() {
    const slE = $('sl-energy'), slL = $('sl-lumi'), slB = $('sl-bfield');
    const sync = () => {
      settings.sqrtS = sliderToEnergy(+slE.value);
      settings.lumi = +slL.value / 100;
      settings.bField = +slB.value / 10;
      $('val-energy').textContent = fmtEnergy(settings.sqrtS);
      $('val-lumi').textContent = Math.round(settings.lumi * 100) + '%';
      $('val-bfield').textContent = settings.bField.toFixed(1) + ' T';
      updateEra();
    };
    [slE, slL, slB].forEach(s => s.addEventListener('input', sync));
    sync();
  }

  /* ---------------- fire sequence ---------------- */
  let collisionPending = false;

  function fire() {
    if (firing || Scene3D.getPhase() !== 'collider') return;
    firing = true;
    collisionPending = true;
    fireBtn.disabled = true;
    fireBtn.classList.add('charging');
    fireBtn.querySelector('.fire-label').textContent = '⚡ CHARGING…';
    hudStatus.textContent = 'ACCELERATING BEAMS';
    hudStatus.classList.add('busy');
    $('btn-dive').classList.add('hidden');
    $('viewport-hint').classList.add('faded');

    try { Scene3D.clearEvent(); } catch (e) { /* 3D optional */ }
    SFX.charge(2.1);
    try { Scene3D.playBeams(2.2, onCollide); } catch (e) { /* watchdog covers it */ }
    // watchdog: the collision must land even if the 3D beam animation stalls
    setTimeout(onCollide, 2700);
  }

  function onCollide() {
    if (!collisionPending) return;
    collisionPending = false;
    SFX.boom();
    state.collisions++;
    unlock('firstfire');

    currentEvent = Physics.buildEvent(settings, state);

    // Higgs pity counter — same earned hunt as the real 2012 discovery
    const prereqs = ['wboson', 'zboson', 'top'].every(id => state.discovered.has(id));
    if (prereqs && !state.discovered.has('higgs') && settings.sqrtS >= 5000) {
      state.higgsDryFires = currentEvent.higgsEvent ? 0 : (state.higgsDryFires + 1);
    }

    setTimeout(() => {
      try { Scene3D.renderEvent(currentEvent, settings.bField); } catch (e) { /* report still lands */ }
      reportEvent(currentEvent);
      hudStatus.textContent = 'EVENT RECORDED — DIVE INTO THE COLLISION';
      hudStatus.classList.remove('busy');
      fireBtn.disabled = false;
      fireBtn.classList.remove('charging');
      fireBtn.querySelector('.fire-label').textContent = '🔥 FIRE';
      firing = false;
      $('btn-dive').classList.remove('hidden');
      refreshStats();
      save();
    }, 350);
  }

  function reportEvent(ev) {
    const n = ev.particles.length;
    const unknown = ev.particles.filter(p => !state.discovered.has(p.species)).length;
    let html = `<span class="rep-line">💥 Collision #${state.collisions} at <b>√s = ${fmtEnergy(ev.sqrtS)}</b></span>`;
    html += `<span class="rep-line">${n} particles frozen in the instant — ${unknown > 0 ? `<b>${unknown} unknown spirits</b>` : 'all species known'}</span>`;
    if (ev.higgsEvent) {
      html += `<span class="rep-line rep-hot">⚠️ ANOMALY: something immense is waiting inside this one…</span>`;
    } else if (ev.featuredIds.some(id => ['rare', 'epic'].includes(PARTICLES[id].rarity))) {
      html += `<span class="rep-line rep-hot">📡 Unusual signature in the data — dive and find it!</span>`;
    }
    html += `<span class="rep-line"><em>The detector sees tracks. You can see the particles themselves.</em></span>`;
    $('event-report').innerHTML = html;
  }

  /* ---------------- the dive ---------------- */

  /* choose which particles become explorable motes — favour the
     interesting and the unknown, cap the count so a dive stays tight */
  function selectMotes(ev) {
    const MAX = 14;
    const perSpecies = {};
    const scored = ev.particles.map((p, idx) => {
      const sp = PARTICLES[p.species];
      let s = 0;
      if (p.featured) s += 100;
      if (p.isChild) s += 80;
      s += { legendary: 99, epic: 60, rare: 50, uncommon: 30, common: 10 }[sp.rarity] || 0;
      if (!state.discovered.has(p.species)) s += 40;
      return { idx, p, s };
    });
    scored.sort((a, b) => b.s - a.s);
    const picked = [];
    for (const c of scored) {
      const k = c.p.species;
      perSpecies[k] = (perSpecies[k] || 0);
      if (perSpecies[k] >= 2 && !c.p.featured && !c.p.isChild) continue;
      perSpecies[k]++;
      picked.push(c.idx);
      if (picked.length >= MAX) break;
    }
    return picked.sort((a, b) => a - b);
  }

  function startDive() {
    if (!currentEvent || Scene3D.getPhase() !== 'collider') return;
    const moteIdxs = selectMotes(currentEvent);
    dive = { moteIdxs, identified: new Set(), higgsForm: null };
    state.dives++;
    unlock('firstdive');

    document.body.classList.add('in-ghost');
    $('btn-dive').classList.add('hidden');
    $('dive-flash').classList.add('diving');
    setTimeout(() => $('dive-flash').classList.remove('diving'), 3400);
    hudStatus.textContent = 'DIVING — TIME IS SLOWING…';
    SFX.dive(3);

    Scene3D.diveIn(currentEvent, moteIdxs, FORMS.ghost, () => {
      hudStatus.textContent = `INSIDE THE COLLISION · t ≈ 10⁻²² s · FROZEN`;
      SFX.droneStart();
      toast('👻 <b>You are the Ghost Particle.</b><small>Drift to each glowing spirit and stay close to commune with it.</small>', true);
      updateGhostPanel();
    });
    refreshStats();
    save();
  }

  function resurface() {
    if (Scene3D.getPhase() !== 'ghost') return;
    endHiggsForm(true);
    SFX.droneStop();
    SFX.dive(2.2);
    hudStatus.textContent = 'RESURFACING…';
    Scene3D.resurface(() => {
      document.body.classList.remove('in-ghost');
      hudStatus.textContent = 'DETECTOR READY';
      const got = dive ? dive.identified.size : 0;
      const total = dive ? dive.moteIdxs.length : 0;
      $('event-report').innerHTML =
        `<span class="rep-line">🌀 Dive #${state.dives} complete — communed with <b>${got}/${total}</b> spirits.</span>` +
        `<span class="rep-line"><em>Power up and fire again…</em></span>`;
      dive = null;
      refreshStats();
      save();
    });
  }

  /* ---------------- communing ---------------- */
  function onCommuneStart(idx) {
    const p = currentEvent.particles[idx];
    if (!p) return;
    hudStatus.textContent = 'COMMUNING…';
  }

  function onCommune(idx) {
    if (!dive || dive.identified.has(idx)) return;
    const p = currentEvent.particles[idx];
    if (!p) return;
    dive.identified.add(idx);

    const sp = PARTICLES[p.species];
    SFX.commune();
    try { Scene3D.communeResolve(idx, sp.symbol.replace(/[⁺⁻⁰±]/g, ''), sp.name, sp.color); } catch (e) {}

    state.seenCounts[p.species] = (state.seenCounts[p.species] || 0) + 1;
    const isNew = !state.discovered.has(p.species);

    if (isNew) {
      state.discovered.add(p.species);
      const pts = RARITY[sp.rarity].pts;
      state.score += pts;
      SFX.discover(sp.rarity === 'epic' || sp.rarity === 'legendary' ? 2 : sp.rarity === 'rare' ? 1 : 0);
      confettiBurst(sp.rarity === 'epic' ? 140 : 60, sp.color);
      setTimeout(() => showDiscovery(sp, pts, sp.rarity === 'legendary'), 250);
      if (p.species === 'higgs') {
        state.higgsFormUnlocked = true;
        SFX.legendary();
        confettiRain(6000);
      }
      checkAchievements(sp);
    } else {
      state.score += 1;
      showCommuneCard(sp);
    }

    hudStatus.textContent = `INSIDE THE COLLISION · ${dive.identified.size}/${dive.moteIdxs.length} COMMUNED`;
    if (dive.identified.size >= dive.moteIdxs.length) {
      unlock('fullsweep');
      setTimeout(() => toast('🧹 <b>The instant is fully mapped.</b><small>Every spirit named. Resurface when you\'re ready.</small>', true), 800);
    }
    updateGhostPanel();
    refreshStats();
    renderDex();
    save();
  }

  /* small slide-in card for already-known species */
  let communeCardTimer = null;
  function showCommuneCard(sp) {
    const card = $('commune-card');
    card.innerHTML = `
      <div class="cc-sym" style="color:${sp.color}">${sp.symbol}</div>
      <div class="cc-body">
        <div class="cc-name">${sp.name} <small>×${state.seenCounts[sp.id]}</small></div>
        <div class="cc-stats">${sp.mass} · charge ${sp.charge} · spin ${sp.spin}</div>
        <div class="cc-tag">“${sp.tagline}”</div>
      </div>`;
    card.classList.add('show');
    clearTimeout(communeCardTimer);
    communeCardTimer = setTimeout(() => card.classList.remove('show'), 4200);
  }

  /* ---------------- HIGGS FORM ---------------- */
  let higgsTimer = null;

  function startHiggsForm() {
    if (!dive || dive.higgsForm || !state.higgsFormUnlocked || Scene3D.getPhase() !== 'ghost') return;
    dive.higgsForm = { t: FORMS.higgs.lifetime };
    Scene3D.setForm(FORMS.higgs);
    SFX.higgsOn();
    unlock('become');
    document.body.classList.add('higgs-form');
    toast('👑 <b>HIGGS FORM.</b><small>125 GeV of you. Heavy things lean in; light ignores you; the field current lets go. The clock is running…</small>', true);
    $('btn-higgs').disabled = true;
    higgsTick();
  }

  function higgsTick() {
    if (!dive || !dive.higgsForm) return;
    dive.higgsForm.t -= 0.1;
    const k = Math.max(0, dive.higgsForm.t / FORMS.higgs.lifetime);
    $('higgs-timer-fill').style.width = (k * 100) + '%';
    $('higgs-timer-label').textContent = dive.higgsForm.t.toFixed(1) + ' s';
    if (dive.higgsForm.t <= 0) { goldenDecay(); return; }
    higgsTimer = setTimeout(higgsTick, 100);
  }

  /* the inevitable end: H → γγ, and everything nearby is named in the light */
  function goldenDecay() {
    if (!dive || !dive.higgsForm) return;
    clearTimeout(higgsTimer);
    SFX.goldenDecay();
    unlock('golden');
    let idxs = [];
    try { idxs = Scene3D.goldenBurst(FORMS.higgs.decayBurstRadius); } catch (e) {}
    endHiggsForm();
    toast(`💛 <b>H → γγ — the golden channel.</b><small>You decay into two photons${idxs.length ? ` — their light names ${idxs.length} spirit${idxs.length > 1 ? 's' : ''}` : ''}. The field reforms you.</small>`, true);
    // the photons identify what they touch
    idxs.forEach((idx, i) => setTimeout(() => onCommune(idx), 350 + i * 450));
  }

  function endHiggsForm(silent = false) {
    clearTimeout(higgsTimer);
    if (dive) dive.higgsForm = null;
    document.body.classList.remove('higgs-form');
    try { Scene3D.setForm(FORMS.ghost); } catch (e) {}
    updateGhostPanel();
  }

  function updateGhostPanel() {
    if (!dive) return;
    $('ghost-count').textContent = `${dive.identified.size} / ${dive.moteIdxs.length}`;
    const hb = $('higgs-block');
    if (state.higgsFormUnlocked) {
      hb.classList.remove('hidden');
      $('btn-higgs').disabled = !!dive.higgsForm;
    } else {
      hb.classList.add('hidden');
    }
  }

  /* ---------------- discovery modal ---------------- */
  function showDiscovery(sp, pts, legendary = false) {
    const card = $('discovery-card');
    card.classList.toggle('legendary-card', legendary);
    $('disco-banner').textContent = legendary ? '👑 THE GOD PARTICLE 👑' : 'COMMUNED — NEW SPIRIT!';
    $('disco-symbol').textContent = sp.symbol;
    $('disco-symbol').style.color = sp.color;
    $('disco-name').textContent = sp.name;
    const r = RARITY[sp.rarity];
    $('disco-rarity').textContent = r.label;
    $('disco-rarity').style.color = r.color;
    $('disco-tagline').textContent = '“' + sp.tagline + '”';
    $('disco-stats').innerHTML = `
      <div><b>${sp.mass.split(' ')[0]}</b><label>${sp.mass.includes('MeV') ? 'MeV/c²' : sp.mass.includes('GeV') ? 'GeV/c²' : 'mass'}</label></div>
      <div><b>${sp.charge}</b><label>charge</label></div>
      <div><b>${sp.spin}</b><label>spin</label></div>
      <div><b>${sp.type.split(' ')[0]}</b><label>family</label></div>`;
    $('disco-fact').innerHTML = '🌟 ' + sp.funFact;
    $('disco-how').innerHTML = '🔬 <b>How detectors catch it:</b> ' + sp.howWeSeeIt + (sp.decayNote ? `<br>⚛️ <b>Decay:</b> ${sp.decayNote}` : '');
    $('disco-history').textContent = '📜 First discovered: ' + sp.discovered;
    $('disco-points').textContent = `+${pts} Resonance`;
    if (sp.id === 'higgs') {
      $('disco-points').textContent += ' · ✨ HIGGS FORM UNLOCKED';
    }
    openModal('modal-discovery');
  }

  /* ---------------- spirit log (dex) ---------------- */
  let dexFilter = 'all';

  function matchesFilter(sp) {
    if (dexFilter === 'all') return true;
    if (dexFilter === 'Hadron') return /Baryon|Meson/.test(sp.type);
    return sp.type.includes(dexFilter);
  }

  function renderDex() {
    const grid = $('dex-grid');
    grid.innerHTML = '';
    Object.values(PARTICLES).filter(matchesFilter).forEach(sp => {
      const got = state.discovered.has(sp.id);
      const card = document.createElement('div');
      card.className = 'dex-card ' + (got ? 'discovered' : 'locked') +
        (got && sp.rarity === 'legendary' ? ' legendary' : '');
      const r = RARITY[sp.rarity];
      card.innerHTML = `
        <span class="rarity-pip" style="background:${r.color}"></span>
        <div class="sym" style="color:${got ? sp.color : '#475569'}">${got ? sp.symbol : '?'}</div>
        <div class="nm">${got ? sp.name : '???'}</div>
        <div class="seen">${got ? '×' + (state.seenCounts[sp.id] || 1) : r.label}</div>`;
      if (got) card.addEventListener('click', () => { SFX.click(); showProfile(sp); });
      grid.appendChild(card);
    });
    $('dex-count').textContent = `${state.discovered.size}/${TOTAL_SPECIES}`;
  }

  function showProfile(sp) {
    const r = RARITY[sp.rarity];
    $('profile-card').innerHTML = `
      <div class="disco-symbol" style="color:${sp.color}">${sp.symbol}</div>
      <h2 style="font-family:var(--font-display);margin:6px 0 4px">${sp.name}</h2>
      <div class="disco-rarity" style="color:${r.color}">${r.label} · communed ×${state.seenCounts[sp.id] || 1}</div>
      <p class="disco-tagline">“${sp.tagline}”</p>
      <div class="disco-stats">
        <div><b>${sp.mass.split(' ')[0]}</b><label>${sp.mass.includes('MeV') ? 'MeV/c²' : sp.mass.includes('GeV') ? 'GeV/c²' : 'mass'}</label></div>
        <div><b>${sp.charge}</b><label>charge</label></div>
        <div><b>${sp.spin}</b><label>spin</label></div>
        <div><b>${sp.lifetime.length > 12 ? sp.lifetime.split(' ')[0] : sp.lifetime}</b><label>lifetime</label></div>
      </div>
      <p style="text-align:left;font-size:0.85rem;color:var(--text-dim);margin-bottom:10px"><b style="color:var(--text)">Type:</b> ${sp.type}</p>
      <p class="disco-fact">🌟 ${sp.funFact}</p>
      <p class="disco-how">🔬 <b>How detectors catch it:</b> ${sp.howWeSeeIt}${sp.decayNote ? `<br>⚛️ <b>Decay:</b> ${sp.decayNote}` : ''}</p>
      <p class="disco-history">📜 First discovered: ${sp.discovered}</p>
      <button class="btn-close-modal" data-close>CLOSE</button>`;
    openModal('modal-profile');
  }

  /* ---------------- achievements ---------------- */
  function unlock(id) {
    if (state.achievements.has(id)) return;
    state.achievements.add(id);
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (a) {
      toast(`${a.icon} <b>ACHIEVEMENT: ${a.name}</b><small>${a.desc}</small>`, true);
      SFX.achievement();
      state.score += 50;
    }
    save();
  }

  const STRANGE_SET = ['kplus', 'kzero', 'lambda', 'sigma', 'xi', 'omega'];

  function checkAchievements(justFound) {
    const d = state.discovered;
    if (d.size >= 1) unlock('firstcomm');
    if (d.size >= 5) unlock('five');
    if (d.size >= 15) unlock('fifteen');
    if (['positron', 'antiproton'].some(id => d.has(id))) unlock('antimatter');
    if (d.has('neutrino')) unlock('kindred');
    if (STRANGE_SET.filter(id => d.has(id)).length >= 3) unlock('strange');
    if (['up', 'down', 'strange', 'charm', 'bottom', 'gluon'].some(id => d.has(id))) unlock('jetset');
    if (d.has('wboson') && d.has('zboson')) unlock('forcecarrier');
    if (d.has('top')) unlock('heavyweight');
    if (d.has('higgs')) unlock('higgs');
    if (d.size >= TOTAL_SPECIES) unlock('all');
    if (['wboson', 'zboson', 'top'].includes(justFound.id)) {
      const prereqs = ['wboson', 'zboson', 'top'].every(id => d.has(id));
      if (prereqs && !d.has('higgs')) {
        setTimeout(() => toast(`👑 <b>SOMETHING STIRS IN THE FIELD</b><small>You've communed with the heavy bosons. Push past 5 TeV at full intensity — the Higgs is waiting inside.</small>`, true), 1500);
      }
    }
  }

  function renderTrophies() {
    $('trophy-list').innerHTML = ACHIEVEMENTS.map(a => {
      const got = state.achievements.has(a.id);
      return `<div class="trophy ${got ? 'unlocked' : 'locked'}">
        <div class="t-icon">${a.icon}</div>
        <div><div class="t-name">${got ? a.name : '???'}</div><div class="t-desc">${a.desc}</div></div>
      </div>`;
    }).join('');
  }

  /* ---------------- stats / toasts / modals ---------------- */
  function refreshStats() {
    $('stat-collisions').textContent = state.collisions;
    $('stat-dives').textContent = state.dives;
    $('stat-discovered').textContent = `${state.discovered.size}/${TOTAL_SPECIES}`;
    $('stat-score').textContent = state.score.toLocaleString();
    updateDexToggle();
  }

  function updateDexToggle() {
    $('dex-toggle').textContent = $('layout').classList.contains('dex-collapsed')
      ? `◀ ${state.discovered.size}/${TOTAL_SPECIES}`
      : '▶';
  }

  function toast(html, gold = false) {
    const wrap = $('toasts');
    const cap = window.matchMedia('(pointer: coarse)').matches ? 2 : 5;
    while (wrap.children.length >= cap) wrap.firstChild.remove();
    const t = document.createElement('div');
    t.className = 'toast' + (gold ? ' gold' : '');
    t.innerHTML = html;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 4400);
  }

  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModals() { document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden')); }

  /* ---------------- confetti ---------------- */
  const confettiCanvas = $('confetti');
  const cctx = confettiCanvas.getContext('2d');
  let confetti = [];

  function sizeConfetti() {
    confettiCanvas.width = innerWidth;
    confettiCanvas.height = innerHeight;
  }

  function confettiBurst(n, color) {
    const cx = innerWidth / 2, cy = innerHeight / 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
      confetti.push({
        x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3,
        size: 3 + Math.random() * 5, life: 1,
        color: Math.random() < 0.6 ? color : ['#5eead4', '#a78bfa', '#fde047', '#7dd3fc'][Math.floor(Math.random() * 4)],
        spin: Math.random() * 6,
      });
    }
  }

  function confettiRain(duration) {
    const end = performance.now() + duration;
    (function drop() {
      for (let i = 0; i < 7; i++) {
        confetti.push({
          x: Math.random() * innerWidth, y: -10,
          vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 4,
          size: 4 + Math.random() * 6, life: 1,
          color: ['#fde047', '#fbbf24', '#5eead4', '#a78bfa', '#fff'][Math.floor(Math.random() * 5)],
          spin: Math.random() * 6,
        });
      }
      if (performance.now() < end) setTimeout(drop, 60);
    })();
  }

  function confettiLoop() {
    cctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confetti = confetti.filter(c => c.life > 0 && c.y < innerHeight + 20);
    for (const c of confetti) {
      c.x += c.vx; c.y += c.vy; c.vy += 0.12; c.life -= 0.006; c.spin += 0.1;
      cctx.save();
      cctx.globalAlpha = Math.max(0, c.life);
      cctx.translate(c.x, c.y);
      cctx.rotate(c.spin);
      cctx.fillStyle = c.color;
      cctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      cctx.restore();
    }
    requestAnimationFrame(confettiLoop);
  }

  /* ---------------- wire up ---------------- */
  function initUI() {
    fireBtn.addEventListener('click', fire);
    $('btn-dive').addEventListener('click', () => { SFX.click(); startDive(); });
    $('btn-resurface').addEventListener('click', () => { SFX.click(); resurface(); });
    $('btn-higgs').addEventListener('click', () => { SFX.click(); startHiggsForm(); });

    $('btn-help').addEventListener('click', () => { SFX.click(); openModal('modal-help'); });
    $('btn-trophies').addEventListener('click', () => { SFX.click(); renderTrophies(); openModal('modal-trophies'); });
    $('btn-mute').addEventListener('click', () => {
      SFX.setMuted(!SFX.isMuted());
      $('btn-mute').textContent = SFX.isMuted() ? '🔇' : '🔊';
    });
    $('btn-cam-reset').addEventListener('click', () => { try { Scene3D.resetCamera(); } catch (e) {} });
    $('disco-close').addEventListener('click', () => { SFX.click(); closeModals(); });

    $('btn-fs').addEventListener('click', () => {
      SFX.click();
      const on = document.body.classList.toggle('detector-fs');
      $('btn-fs').textContent = on ? '✕' : '⛶';
      $('btn-fs').title = on ? 'Exit fullscreen' : 'Fullscreen detector';
    });

    let dexCollapsed = localStorage.getItem('ghost_particle_dex_min') === '1';
    const applyDex = () => {
      $('layout').classList.toggle('dex-collapsed', dexCollapsed);
      updateDexToggle();
    };
    $('dex-toggle').addEventListener('click', () => {
      SFX.click();
      dexCollapsed = !dexCollapsed;
      localStorage.setItem('ghost_particle_dex_min', dexCollapsed ? '1' : '0');
      applyDex();
    });
    applyDex();

    document.addEventListener('click', e => {
      if (e.target.matches('[data-close]')) { SFX.click(); closeModals(); }
      if (e.target.classList.contains('modal')) closeModals();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (document.body.classList.contains('detector-fs')) {
          document.body.classList.remove('detector-fs');
          $('btn-fs').textContent = '⛶';
          $('btn-fs').title = 'Fullscreen detector';
        }
        closeModals();
      }
      const modalOpen = [...document.querySelectorAll('.modal')].some(m => !m.classList.contains('hidden'));
      if (modalOpen || document.activeElement.tagName === 'INPUT') return;
      if (e.key === ' ' && Scene3D.getPhase() === 'collider' && !firing) {
        e.preventDefault(); fire();
      }
      if ((e.key === 'h' || e.key === 'H') && Scene3D.getPhase() === 'ghost') startHiggsForm();
      if ((e.key === 'r' || e.key === 'R') && Scene3D.getPhase() === 'ghost') resurface();
    });

    document.querySelectorAll('.dex-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.dex-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        dexFilter = tab.dataset.filter;
        renderDex();
      });
    });

    window.addEventListener('resize', sizeConfetti);
  }

  /* ---------------- boot ---------------- */
  load();
  initSplash();
  initSliders();
  initUI();
  sizeConfetti();
  confettiLoop();
  try {
    Scene3D.init($('scene3d'));
    Scene3D.onCommune(onCommune);
    Scene3D.onCommuneStart(onCommuneStart);
  } catch (e) {
    no3D = true;
    hudStatus.textContent = '⚠️ WEBGL UNAVAILABLE — GHOST PARTICLE NEEDS THE 3D VIEW';
    document.getElementById('viewport').insertAdjacentHTML('beforeend', `
      <div class="webgl-fallback">
        <h3>🔭 3D view unavailable</h3>
        <p>This browser has <b>WebGL turned off</b>, and Ghost Particle lives entirely
        inside the 3D collision. Try Chrome, Firefox or Edge — or in Safari, allow
        WebGL for this site (page settings → Website Settings → Lockdown Mode off
        for this website only).</p>
        <p class="wf-tech">${(e && e.message ? e.message : 'WebGL error')}</p>
      </div>`);
  }
  refreshStats();
  renderDex();

  // surface unexpected errors so remote players can report them
  window.addEventListener('error', e => {
    toast(`⚠️ <b>Glitch in the instant</b><small>${e.message || 'unknown error'}</small>`);
  });
})();
