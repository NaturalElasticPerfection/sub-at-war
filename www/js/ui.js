/* =====================================================================
   BUTTONS, MENUS & CONTROLS  (ui.js)
   ---------------------------------------------------------------------
   The ORDERS and ACTIONS menus are defined in MENUS below. Each entry has
   a label and either a sub-menu ("sub") or something to do ("run").
   You can rename labels or add/remove options here.
   ===================================================================== */

const $ = (id) => document.getElementById(id);

const MENUS = {
  orders: () => ({
    title: 'ORDERS',
    items: [
      { label: 'Turn ▸', sub: () => ({ title: 'TURN', items: [
        { label: 'Port (left) ▸', sub: () => degreesMenu('port') },
        { label: 'Starboard (right) ▸', sub: () => degreesMenu('starboard') },
      ] }) },
      { label: 'Down ▸', sub: () => ({ title: 'DOWN', items: [
        { label: '10 metres', run: () => ORDERS.down(10) },
        { label: '20 metres', run: () => ORDERS.down(20) },
        { label: '40 metres', run: () => ORDERS.down(40) },
        { label: `Hide (as deep as possible, ${CONFIG.HIDE_DEPTH} m)`, run: () => ORDERS.down('hide') },
      ] }) },
      { label: 'Up ▸', sub: () => ({ title: 'UP', items: [
        { label: '10 metres', run: () => ORDERS.up(10) },
        { label: '20 metres', run: () => ORDERS.up(20) },
        { label: `Periscope depth (${CONFIG.PERISCOPE_DEPTH} m)`, run: () => ORDERS.up('periscope') },
        { label: 'Surface', run: () => ORDERS.up('surface') },
      ] }) },
    ],
  }),
  actions: () => {
    const p = P();
    const loaded = p.tubes.filter(t => t.state === 'loaded').length;
    return {
      title: 'ACTIONS',
      items: [
        { label: `Load torpedo (${p.spare} spare)`, run: () => ORDERS.load() },
        { label: `Fire torpedo (${loaded} ready)`, run: () => ORDERS.fire() },
        { label: p.engines ? 'Shut engines' : 'Start engines', run: () => ORDERS.engines() },
        { label: 'Forward / Stop / Backwards ▸', sub: () => ({ title: 'TELEGRAPH', items: [
          { label: 'Forward ▸', sub: () => ({ title: 'FORWARD', items: [
            { label: 'Slow ahead', run: () => ORDERS.telegraph('slow') },
            { label: 'Half ahead', run: () => ORDERS.telegraph('half') },
            { label: 'Full ahead', run: () => ORDERS.telegraph('full') },
          ] }) },
          { label: 'Stop', run: () => ORDERS.telegraph('stop') },
          { label: 'Backwards (slow astern)', run: () => ORDERS.telegraph('back') },
        ] }) },
        { label: p.quiet ? 'Quiet: ON (tap to let crew talk)' : 'Quiet (silent routine)', run: () => ORDERS.quiet() },
        { label: `Release oxygen & oil (${p.decoys} left)`, run: () => ORDERS.decoy(), disabled: p.decoys <= 0 },
        { label: `Rum for the crew (${p.rum} left)`, run: () => ORDERS.rum(), disabled: p.rum <= 0 },
        { label: 'Active ASDIC ping (loud!)', run: () => ORDERS.ping() },
        { label: 'Raise white flag (surrender)', run: () => ORDERS.surrender(), disabled: !isSurfaced(), note: isSurfaced() ? '' : 'Only when surfaced' },
        { label: 'Return from deployment', run: () => Main.tryReturn() },
      ],
    };
  },
};
function degreesMenu(dir) {
  return { title: dir === 'port' ? 'PORT — HOW MANY DEGREES' : 'STARBOARD — HOW MANY DEGREES',
    items: [10, 20, 30, 45, 90, 180].map(d => ({ label: `${d}°`, run: () => ORDERS.turn(dir, d) })) };
}

const UI = {
  effects: [], shakeAmt: 0, flash: 0,
  menuStack: [],
  joy: { x: 0, y: 0, active: false },
  keys: {},
  gyro: { enabled: false, x: 0, y: 0 },
  listening: false,
  sonarOpen: false, sonarTab: 'sonar', sonarRange: 6000,
  subs: [],

  init() {
    this.initJoystick();
    this.initKeys();
    $('btn-orders').onclick = () => this.toggleMenu('orders');
    $('btn-actions').onclick = () => this.toggleMenu('actions');
    $('btn-fire').onclick = () => { click(); ORDERS.fire(); };
    $('btn-sonar').onclick = () => this.toggleSonar();
    $('btn-listen').onclick = () => this.toggleListen();
    $('btn-zoom').onclick = () => { click(); P().zoom = !P().zoom; };
    $('btn-sonar-close').onclick = () => this.toggleSonar(false);
    $('tab-sonar').onclick = () => { this.sonarTab = 'sonar'; this.syncTabs(); };
    $('tab-chart').onclick = () => { this.sonarTab = 'chart'; this.syncTabs(); };
    $('btn-range').onclick = () => { this.sonarRange = this.sonarRange === 3000 ? 6000 : this.sonarRange === 6000 ? 9000 : 3000; };
    $('btn-ping').onclick = () => { click(); ORDERS.ping(); };
  },

  /* ---------- subtitles (yellow, like 90s anime fansubs) ---------- */
  subtitle(who, text, secs) {
    this.subs.push({ who, text, until: performance.now() + secs * 1000 });
    if (this.subs.length > 2) this.subs.shift();
    this.renderSubs();
  },
  renderSubs() {
    const now = performance.now();
    this.subs = this.subs.filter(s => s.until > now);
    $('subtitles').innerHTML = this.subs.map(s => `<div class="sub"><span class="who">${s.who.toUpperCase()}</span>${s.text}</div>`).join('');
  },
  clearSubs() { this.subs = []; this.renderSubs(); },

  addEffect(fx) { this.effects.push(fx); if (this.effects.length > 40) this.effects.shift(); },
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); if (a > 0.8) this.flash = 1; },
  tick(dt) {
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.5);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.effects = this.effects.filter(f => S && S.time - f.t < 5);
  },

  /* ---------- order & action menus ---------- */
  toggleMenu(which) {
    click();
    if (this.menuStack.length && this.menuStack[0].root === which) return this.closeMenu();
    this.menuStack = [{ root: which, build: MENUS[which] }];
    this.renderMenu();
  },
  closeMenu() { this.menuStack = []; $('cmd-menu').classList.add('hidden'); },
  renderMenu() {
    const el = $('cmd-menu');
    if (!this.menuStack.length) return this.closeMenu();
    const top = this.menuStack[this.menuStack.length - 1];
    const m = top.build();
    el.innerHTML = '';
    const crumb = document.createElement('div'); crumb.className = 'crumb';
    crumb.textContent = this.menuStack.map(s => s.build().title).join(' › ');
    el.appendChild(crumb);
    for (const it of m.items) {
      const b = document.createElement('button');
      b.textContent = it.label; b.disabled = !!it.disabled;
      b.onclick = () => {
        click();
        if (it.sub) { this.menuStack.push({ build: it.sub }); this.renderMenu(); }
        else { it.run(); this.closeMenu(); }
      };
      el.appendChild(b);
      if (it.note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = it.note; el.appendChild(n); }
    }
    const back = document.createElement('button'); back.className = 'back';
    back.textContent = this.menuStack.length > 1 ? '‹ Back' : '✕ Close';
    back.onclick = () => { click(); this.menuStack.pop(); this.renderMenu(); };
    el.appendChild(back);
    el.classList.remove('hidden');
  },

  /* ---------- sonar panel ---------- */
  toggleSonar(force) {
    click();
    this.sonarOpen = force === undefined ? !this.sonarOpen : force;
    $('sonar-panel').classList.toggle('hidden', !this.sonarOpen);
    $('btn-sonar').classList.toggle('on', this.sonarOpen);
    this.syncTabs();
  },
  syncTabs() {
    $('tab-sonar').classList.toggle('active', this.sonarTab === 'sonar');
    $('tab-chart').classList.toggle('active', this.sonarTab === 'chart');
    $('btn-range').classList.toggle('hidden', this.sonarTab !== 'sonar');
  },
  drawSonarPanel(t) {
    if (!this.sonarOpen) return;
    const cv = $('sonar-canvas');
    const size = Math.floor(Math.min(window.innerWidth * 0.9, window.innerHeight - 110, 560));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== size * dpr) { cv.width = size * dpr; cv.height = size * dpr; cv.style.width = size + 'px'; cv.style.height = size + 'px'; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.sonarTab === 'sonar') R.drawSonar(ctx, size, this.sonarRange, t); else R.drawChart(ctx, size, t);
  },

  toggleListen(force) {
    click();
    this.listening = force === undefined ? !this.listening : force;
    $('btn-listen').classList.toggle('on', this.listening);
    $('listen-panel').classList.toggle('hidden', !this.listening);
  },

  /* ---------- HUD ---------- */
  updateHud() {
    const p = P();
    const arrow = (a, b, unit = '') => Math.abs(a - b) > 1 ? ` → ${Math.round(b)}${unit}` : '';
    $('h-depth').textContent = `${Math.round(p.depth)} m${arrow(p.depth, p.targetDepth)}`;
    $('h-heading').textContent = fmtBearing(p.heading) + (Math.abs(G.angDiff(p.heading, p.targetHeading)) > 1 ? ` → ${fmtBearing(p.targetHeading)}` : '');
    const tel = { stop: 'STOP', slow: 'SLOW', half: 'HALF', full: 'FULL', back: 'ASTERN' }[p.telegraph];
    $('h-speed').textContent = `${p.speed.toFixed(1)} kn ${p.engines ? tel : 'OFF'}`;
    $('h-scope').textContent = `${fmtBearing(viewBearing())}${p.zoom ? ' ×6' : ''}`;
    $('h-tubes').textContent = p.tubes.map(t => t.state === 'loaded' ? '●' : t.state === 'loading' ? '◐' : '○').join('') + ` +${p.spare}`;
    const setBar = (id, v) => { const el = $(id); el.style.transform = `scaleX(${G.clamp(v / 100, 0, 1)})`; el.style.background = v < 30 ? 'var(--danger)' : v < 60 ? '#e0b040' : 'var(--ok)'; };
    setBar('b-hull', p.hull); setBar('b-oxy', p.oxygen); setBar('b-morale', p.morale);
    const b = [];
    if (S.alert) b.push('<span class="badge alert">DETECTED</span>');
    if (p.quiet) b.push('<span class="badge quiet">QUIET</span>');
    if (p.drunk > 20) b.push('<span class="badge drunk">RUM</span>');
    if (!p.engines) b.push('<span class="badge off">ENGINES OFF</span>');
    if (S.stats.u864Sunk) b.push('<span class="badge quiet">U-864 SUNK</span>');
    const left = CONFIG.MISSION_TIME_LIMIT_MIN * 60 - S.time;
    b.push(`<span class="badge off">${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</span>`);
    $('h-badges').innerHTML = b.join('');
    this.renderSubs();
    if (this.menuStack.length && this.menuStack[0].root === 'actions' && this.menuStack.length === 1) this.renderMenu();
  },

  /* ---------- joystick (bottom-left) ---------- */
  initJoystick() {
    const base = $('joystick'), stick = $('stick');
    let id = null;
    const move = (cx, cy) => {
      const r = base.getBoundingClientRect();
      let dx = (cx - (r.left + r.width / 2)) / (r.width / 2), dy = (cy - (r.top + r.height / 2)) / (r.height / 2);
      const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      this.joy.x = dx; this.joy.y = dy;
      stick.style.transform = `translate(${dx * r.width * 0.32}px, ${dy * r.height * 0.32}px)`;
    };
    const end = () => { id = null; this.joy.x = this.joy.y = 0; this.joy.active = false; stick.style.transform = ''; };
    base.addEventListener('pointerdown', e => { id = e.pointerId; base.setPointerCapture(id); this.joy.active = true; move(e.clientX, e.clientY); e.preventDefault(); });
    base.addEventListener('pointermove', e => { if (e.pointerId === id) move(e.clientX, e.clientY); });
    base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
  },

  initKeys() {
    window.addEventListener('keydown', e => {
      this.keys[e.key] = true;
      if (!Main.inGame()) return;
      const k = e.key.toLowerCase();
      if (k === 'f') ORDERS.fire();
      if (k === 'l') this.toggleListen();
      if (k === 's') this.toggleSonar();
      if (k === 'z') P().zoom = !P().zoom;
      if (k === 'escape') Main.pause();
    });
    window.addEventListener('keyup', e => { this.keys[e.key] = false; });
  },

  /* ---------- gyroscope ---------- */
  async enableGyro() {
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
        const r = await DeviceMotionEvent.requestPermission();
        if (r !== 'granted') return false;
      }
    } catch (e) { return false; }
    if (!this._gyroBound) {
      window.addEventListener('devicemotion', ev => {
        const rr = ev.rotationRate; if (!rr || !this.gyro.enabled) return;
        const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
        // Turning your body left/right and tilting the phone up/down, in any screen orientation
        let yaw, pitch;
        if (ang === 90) { yaw = -(rr.beta || 0); pitch = (rr.gamma || 0); }
        else if (ang === -90 || ang === 270) { yaw = (rr.beta || 0); pitch = -(rr.gamma || 0); }
        else { yaw = -(rr.gamma || 0); pitch = -(rr.beta || 0); }
        // integrate degrees/second over the time between sensor readings
        const iv = ev.interval > 1 ? ev.interval / 1000 : (ev.interval || 0.016);
        this.gyro.x += yaw * iv; this.gyro.y += pitch * iv;
      });
      this._gyroBound = true;
    }
    this.gyro.enabled = true;
    return true;
  },

  // Called every frame: moves the periscope from joystick, keys and gyro
  applyControls(dt) {
    const p = P(), C = CONFIG;
    let jx = this.joy.x, jy = this.joy.y;
    if (this.keys.ArrowLeft) jx = -1; if (this.keys.ArrowRight) jx = 1;
    if (this.keys.ArrowUp) jy = -1; if (this.keys.ArrowDown) jy = 1;
    const fovMul = p.zoom ? 0.3 : 1;
    p.periRel = G.angDiff(0, p.periRel + jx * Math.abs(jx) * C.PERISCOPE_TURN_SPEED * fovMul * dt);
    const before = p.periHeight;
    p.periHeight = G.clamp(p.periHeight - jy * C.PERISCOPE_RAISE_SPEED * dt, 0, 1);
    if (this.gyro.enabled) {
      // gyro.x/y hold how many degrees the phone turned since the last frame
      const gx = this.gyro.x * C.GYRO_SENSITIVITY * (C.GYRO_INVERT_X ? -1 : 1);
      const gy = this.gyro.y * C.GYRO_SENSITIVITY * (C.GYRO_INVERT_Y ? -1 : 1);
      this.gyro.x = 0; this.gyro.y = 0;
      p.periRel = G.angDiff(0, p.periRel + gx);
      p.periHeight = G.clamp(p.periHeight + gy / 40, 0, 1);   // tilting 40 degrees = full raise/lower
    }
    if (Math.abs(before - p.periHeight) > 0.001 && !this._periSound) { Audio2.play('periscope_motor', 0.6); this._periSound = true; setTimeout(() => this._periSound = false, 1200); }
  },
};

function click() { Audio2.play('ui_click'); }
