/* =====================================================================
   SCREENS, GAME LOOP, SAVE & LOAD  (main.js)
   ===================================================================== */

const SAVE_KEY = 'subatwar_save_v1';      // where the saved game is kept in the browser
const SETTINGS_KEY = 'subatwar_settings_v1';

const Main = {
  screen: 'boot',
  paused: false,
  last: 0,
  settings: { gyro: false },

  init() {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
    UI.init();
    drawCaptainArt();
    $('btn-boot').onclick = async () => { await Audio2.unlock(); this.toMenu(); };
    $('btn-new').onclick = () => { click(); this.newGame(); };
    $('btn-load').onclick = () => { click(); this.loadGame(); };
    $('btn-controls').onclick = async () => {
      click();
      if (!this.settings.gyro) {
        const ok = await UI.enableGyro();
        if (!ok) { alertBox('Gyroscope is not available. On iPhone it needs the game to be opened from an https:// address.'); return; }
        this.settings.gyro = true;
      } else { this.settings.gyro = false; UI.gyro.enabled = false; }
      this.saveSettings(); this.syncControlsLabel();
    };
    $('btn-help').onclick = () => { click(); this.show('help'); };
    $('btn-help-back').onclick = () => { click(); this.show('menu'); };
    $('btn-exit').onclick = () => { click(); this.exit(); };
    $('btn-dive').onclick = () => { click(); this.startPlaying(); };
    $('btn-pause').onclick = () => { click(); this.pause(); };
    $('btn-resume').onclick = () => { click(); this.resume(); };
    $('btn-save').onclick = () => { click(); this.save(); $('return-why').textContent = 'Game saved.'; };
    $('btn-return').onclick = () => { click(); this.tryReturn(); };
    $('btn-to-menu').onclick = () => { click(); this.save(); this.toMenu(); };
    $('btn-exit2').onclick = () => { click(); this.save(); this.exit(); };
    $('btn-end-menu').onclick = () => { click(); this.toMenu(); };
    $('btn-exit-back').onclick = () => { click(); this.toMenu(); };

    // Leaving the app (switching apps, locking the phone) pauses and saves
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.inGame()) { this.pause(); this.save(); } });
    window.addEventListener('pagehide', () => { if (S && !S.ended) this.save(); });

    this.syncControlsLabel();
    requestAnimationFrame(t => this.frame(t));
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  },

  syncControlsLabel() { $('btn-controls').textContent = this.settings.gyro ? 'CONTROLS: GYROSCOPE + JOYSTICK' : 'CONTROLS: JOYSTICK'; },
  saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) {} },

  show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $('screen-' + name).classList.add('active');
    this.screen = name;
  },
  inGame() { return this.screen === 'game' && !this.paused && S && !S.ended; },

  toMenu() {
    Audio2.stopAllLoops();
    UI.clearSubs();
    this.paused = false; $('pause-menu').classList.add('hidden');
    this.show('menu');
    $('btn-load').disabled = !this.hasSave();
    Audio2.play('menu_surfacing');          // sound of a submarine surfacing
  },

  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } },

  newGame() {
    S = newGameState();
    R.clouds = null;
    rebuildMines();
    UI.effects = [];
    const sea = seaState();
    $('briefing-text').textContent =
`9 February 1945. Off Fedje, Norway.

Ultra intelligence reports U-864 is leaving the harbour at Bergen, bound for Japan with mercury and jet engine secrets.
Your orders: find her and sink her.

The approaches are mined. Two destroyers guard the harbour mouth. U-864 knows the safe channel.
If you are quick you may catch her on the surface before she dives.

Weather: ${S.weather.snow ? 'snow showers, poor visibility' : 'clear, low winter sun'}. Sea: ${sea.name.toLowerCase()}.`;
    this.show('briefing');
  },

  loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!data || data.version !== 1) throw new Error('bad save');
      S = data;
      R.clouds = null;
      rebuildMines();
      UI.effects = [];
      this.startPlaying(true);
    } catch (e) { alertBox('No saved game found.'); }
  },

  save() {
    if (!S || S.ended) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { console.warn('save failed', e); }
  },

  startPlaying(loaded) {
    if (this.settings.gyro) UI.enableGyro();
    this.paused = false; $('pause-menu').classList.add('hidden');
    UI.closeMenu(); UI.toggleSonar(false); UI.toggleListen(false);
    this.show('game');
    Audio2.play('game_start_diving');       // sound of a submarine going under
    say(CREW.XO, loaded ? 'Patrol resumed, sir.' : 'All hands at diving stations, sir. U-864 is somewhere ahead.', 5);
    if (!loaded) later(2.5, 'say', [CREW.CAPT, 'Raise the periscope. Let\'s have a look at the coast.']);
  },

  pause() {
    if (this.screen !== 'game' || !S || S.ended) return;
    this.paused = true;
    UI.closeMenu();
    const r = canReturn();
    $('btn-return').disabled = !r.ok;
    $('return-why').textContent = r.ok ? '' : r.why;
    $('pause-menu').classList.remove('hidden');
    this.silence();
    this.save();
  },
  resume() { this.paused = false; $('pause-menu').classList.add('hidden'); },

  tryReturn() {
    const r = canReturn();
    if (!r.ok) { say(CREW.XO, r.why, 4); $('return-why').textContent = r.why; return; }
    this.resume();
    say(CREW.CAPT, 'Set course for home. Well done, everyone.', 3);
    endGame('return', 3);
  },

  exit() {
    // Browsers usually do not let a page close itself, so we show a goodbye screen instead.
    Audio2.stopAllLoops();
    try { window.close(); } catch (e) {}
    this.show('exit');
  },

  showEnd() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    const r = evaluateEnding();
    $('end-title').textContent = r.title;
    $('end-title').style.color = r.kind === 'great' ? '#ffd35a' : r.kind === 'victory' ? '#cfe8c8' : '#e07a6a';
    $('end-text').textContent = r.lines.join('\n\n');
    this.silence();
    this.show('end');
  },

  silence() { for (const n in Audio2.loops) Audio2.setLoop(n, 0); },

  /* ---------------- every frame ---------------- */
  frame(tms) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.1, (tms - this.last) / 1000 || 0); this.last = tms;
    const t = tms / 1000;
    if (this.screen !== 'game' || !S) return;
    if (!this.paused) {
      UI.applyControls(dt);
      updateGame(dt);
      UI.tick(dt);
      this.soundscape();
      if (S.ended && S.time > S.endAt) { this.showEnd(); return; }
    }
    const cv = $('view');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R.drawPeriscope(ctx, W, H, t);
    UI.drawSonarPanel(t);
    if (!this._hudT || tms - this._hudT > 120) { this._hudT = tms; UI.updateHud(); this.updateListenPanel(); }
  },

  /* ---------------- background sound design (no music) ---------------- */
  soundscape() {
    const p = P(), sea = S.weather.sea, surf = isSurfaced();
    Audio2.duck = UI.listening ? CONFIG.LISTEN_DUCK : 1;
    Audio2.setLoop('amb_interior', 1);
    Audio2.setLoop('amb_surface_waves', G.clamp(1 - p.depth / 25, 0, 1) * (0.35 + sea * 0.16));
    Audio2.setLoop('amb_storm_wind', (eyeElevation() > 0 ? 1 : 0) * (Math.max(0, sea - 2) * 0.35 + (S.weather.snow && surf ? 0.3 : 0)));
    Audio2.setLoop('amb_deep_pressure', G.clamp((p.depth - 35) / 50, 0, 1));
    Audio2.setLoop('engine_diesel', p.engines && surf ? 0.4 + Math.abs(p.speed) / 13 * 0.6 : 0);
    Audio2.setLoop('engine_electric', p.engines && !surf ? 0.25 + Math.abs(p.speed) / 9 * 0.65 : 0);
    Audio2.setLoop('crew_chatter', p.quiet || S.ended ? 0 : 0.7 + p.drunk / 100 * 0.6);

    // Hydrophones: only heard while LISTEN is on. Clear and loud, everything else is turned down.
    const loops = { hydro_destroyer: [0, 0], hydro_uboat_diesel: [0, 0], hydro_uboat_electric: [0, 0], hydro_fishing_boat: [0, 0], hydro_torpedo: [0, 0] };
    this.listenBest = null;
    if (UI.listening) {
      const vb = viewBearing();
      for (const k of R.contacts()) {
        const rel = G.angDiff(vb, k.b);
        const beam = 0.12 + 0.88 * Math.exp(-Math.pow(rel / CONFIG.HYDROPHONE_BEAM_WIDTH, 2));
        const vol = G.clamp(k.rec / 70, 0, 1) * beam;
        const name = k.e.type === 'destroyer' ? 'hydro_destroyer' : k.e.type === 'fishing' ? 'hydro_fishing_boat' : k.e.depth < 3 ? 'hydro_uboat_diesel' : 'hydro_uboat_electric';
        if (vol > loops[name][0]) loops[name] = [vol, Math.sin(rel * DEG)];
        if (!this.listenBest || vol > this.listenBest.vol) this.listenBest = { vol, k };
      }
      for (const tp of S.torpedoes) {
        const d = G.dist(p.x, p.y, tp.x, tp.y), rel = G.angDiff(vb, G.bearing(p.x, p.y, tp.x, tp.y));
        const vol = G.clamp(600 / Math.max(d, 100), 0, 1);
        if (vol > loops.hydro_torpedo[0]) loops.hydro_torpedo = [vol, Math.sin(rel * DEG)];
      }
    }
    Audio2.setLoop('hydro_static', UI.listening ? 1 : 0);
    for (const n in loops) Audio2.setLoop(n, loops[n][0], loops[n][1]);
  },

  updateListenPanel() {
    if (!UI.listening) return;
    $('l-brg').textContent = fmtBearing(viewBearing());
    const b = this.listenBest;
    $('l-meter').style.width = `${Math.round((b ? b.vol : 0) * 100)}%`;
    let txt = 'Only the sea...';
    if (b && b.vol > 0.08) {
      const desc = { destroyer: 'fast twin screws, warship', fishing: 'slow single screw, small craft', u864: b.k.e.depth < 3 ? 'heavy diesels, U-boat on the surface' : 'electric motors, misfiring... a U-boat' }[b.k.e.type];
      txt = `${desc} — bearing ${fmtBearing(b.k.b)}`;
    }
    $('l-text').textContent = txt;
  },
};

// Shows a short message on the current menu screen
function alertBox(msg) {
  const box = document.querySelector(`#screen-${Main.screen} .menu-col, #screen-${Main.screen} .briefing`);
  if (!box) return;
  const el = document.createElement('div'); el.className = 'hint'; el.textContent = msg;
  box.appendChild(el); setTimeout(() => el.remove(), 5000);
}

/* ---------------------------------------------------------------------
   Menu artwork: a Royal Navy submarine captain, 1945, drawn in flat
   cel-shaded colours (peaked cap, white submariner's roll-neck sweater,
   reefer jacket, binoculars). Replace with your own art later if you like:
   put an image in www/img/ and change the menu HTML.
   --------------------------------------------------------------------- */
function drawCaptainArt() {
  const svg = $('captain-art');
  svg.innerHTML = `
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1a28"/><stop offset="0.7" stop-color="#2a3f52"/><stop offset="1" stop-color="#b98a55"/></linearGradient>
    <clipPath id="circ"><circle cx="200" cy="200" r="190"/></clipPath>
  </defs>
  <g clip-path="url(#circ)">
    <rect width="400" height="400" fill="url(#sky)"/>
    <circle cx="300" cy="250" r="16" fill="#ffe9bf"/><circle cx="300" cy="250" r="40" fill="#ffd7a0" opacity="0.18"/>
    <path d="M0 262 L60 238 L110 250 L160 226 L230 248 L290 236 L400 254 L400 272 L0 272Z" fill="#1f2730" stroke="#090b0d" stroke-width="2"/>
    <path d="M60 238 L80 246 L110 250 L90 241Z M160 226 L185 238 L200 236Z" fill="#aeb8c4"/>
    <rect y="268" width="400" height="140" fill="#0b1520"/>
    <path d="M0 290 H400 M0 312 H400 M0 340 H400" stroke="#2c4255" stroke-width="2" stroke-dasharray="18 26"/>
    <!-- periscope in the background -->
    <rect x="70" y="150" width="12" height="125" fill="#22282e" stroke="#090b0d" stroke-width="2"/><rect x="64" y="140" width="24" height="16" fill="#2d343b" stroke="#090b0d" stroke-width="2"/>
    <!-- body: reefer jacket -->
    <path d="M70 410 L95 300 Q130 270 200 268 Q270 270 305 300 L330 410Z" fill="#141c28" stroke="#05070a" stroke-width="3"/>
    <path d="M200 268 Q270 270 305 300 L330 410 L240 410Z" fill="#0b1018"/>
    <!-- white roll-neck sweater -->
    <path d="M160 270 Q200 300 240 270 L236 300 Q200 318 164 300Z" fill="#e9e5da" stroke="#05070a" stroke-width="3"/>
    <path d="M200 290 Q220 300 236 300 L240 270 Q222 285 200 290Z" fill="#b9b3a4"/>
    <!-- binocular strap and binoculars -->
    <path d="M150 285 L190 360 M250 285 L210 360" stroke="#3a2a1c" stroke-width="5"/>
    <rect x="176" y="350" width="22" height="40" rx="5" fill="#1a1d20" stroke="#000" stroke-width="2"/><rect x="202" y="350" width="22" height="40" rx="5" fill="#1a1d20" stroke="#000" stroke-width="2"/>
    <!-- neck & face (hard cel shadow on one side) -->
    <path d="M178 230 L178 275 Q200 288 222 275 L222 230Z" fill="#d9ae8a" stroke="#05070a" stroke-width="3"/>
    <path d="M150 160 Q148 120 200 116 Q252 120 250 160 L246 205 Q238 250 200 258 Q162 250 154 205Z" fill="#e8c09c" stroke="#05070a" stroke-width="3"/>
    <path d="M200 258 Q238 250 246 205 L250 160 Q240 150 228 152 Q236 200 214 240 Q206 252 200 258Z" fill="#c49272"/>
    <!-- eyes, brows, nose, mouth: sharp 90s style -->
    <path d="M166 178 L192 174 M210 174 L236 178" stroke="#1a1410" stroke-width="5" stroke-linecap="round"/>
    <path d="M170 190 L190 188 L186 194 L172 194Z M212 188 L232 190 L230 194 L216 194Z" fill="#1a1410"/>
    <path d="M200 196 L196 222 L206 222" fill="none" stroke="#7a5440" stroke-width="2.5"/>
    <path d="M186 236 L214 235" stroke="#5a3a2c" stroke-width="3" stroke-linecap="round"/>
    <path d="M176 215 L178 240 M224 215 L222 240" stroke="#b58a6a" stroke-width="2"/>
    <!-- hair at the sides -->
    <path d="M150 160 L146 192 L156 186 Z M250 160 L254 192 L244 186Z" fill="#2b1d14" stroke="#05070a" stroke-width="2"/>
    <!-- peaked cap with gold badge -->
    <path d="M136 140 Q140 96 200 92 Q262 96 266 140 Q200 128 136 140Z" fill="#121822" stroke="#05070a" stroke-width="3"/>
    <path d="M136 140 Q200 128 266 140 L262 150 Q200 140 140 150Z" fill="#0a0e14" stroke="#05070a" stroke-width="2"/>
    <path d="M142 148 Q200 138 258 148 L270 162 Q200 150 130 162Z" fill="#06080b" stroke="#000" stroke-width="2"/>
    <ellipse cx="200" cy="124" rx="16" ry="11" fill="#c9a24a" stroke="#4a3810" stroke-width="2"/><circle cx="200" cy="122" r="5" fill="#f1d27a"/>
    <path d="M160 108 Q200 98 240 108" stroke="#3a4656" stroke-width="3" fill="none"/>
  </g>
  <circle cx="200" cy="200" r="190" fill="none" stroke="#c9a24a" stroke-width="4"/>
  <circle cx="200" cy="200" r="196" fill="none" stroke="#2b343c" stroke-width="4"/>`;
}

window.addEventListener('load', () => Main.init());
