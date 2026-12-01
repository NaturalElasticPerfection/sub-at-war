/* =====================================================================
   GAME RULES & SIMULATION  (game.js)
   ---------------------------------------------------------------------
   Everything that happens in the world: your boat, orders, crew,
   torpedoes, enemy behaviour, detection, mines and how the mission ends.
   Numbers you may want to tune live in config.js, not here.
   ===================================================================== */

let S = null;   // the whole game state (saved/loaded as one object)

// Who says what in the subtitles. Change names freely.
const CREW = {
  XO: 'First Lieutenant',
  HELM: 'Helmsman',
  HYDRO: 'Hydrophones',
  TORP: 'Torpedo Room',
  COX: 'Coxswain',
  CAPT: 'Captain',
};

/* ---------------- New game ---------------- */
function newGameState() {
  const seed = Math.floor(Math.random() * 1e9);
  const sea = Math.floor(Math.random() * CONFIG.SEA_STATES.length);
  const C = CONFIG;
  const tubes = [];
  for (let i = 0; i < C.TORPEDO_TUBES; i++) tubes.push({ state: i < C.TORPEDOES_LOADED_AT_START ? 'loaded' : 'empty', progress: 0 });
  const st = {
    version: 1,
    seed,
    time: 0,                         // real seconds played
    weather: { snow: Math.random() < C.SNOW_CHANCE, sea },
    player: {
      x: C.PLAYER_START_X, y: C.PLAYER_START_Y, heading: C.PLAYER_START_HEADING, targetHeading: C.PLAYER_START_HEADING,
      depth: C.PLAYER_START_DEPTH, targetDepth: C.PLAYER_START_DEPTH,
      speed: 0, telegraph: 'half', engines: true,
      hull: C.HULL_MAX, oxygen: C.OXYGEN_MAX, morale: C.MORALE_START, drunk: 0,
      rum: C.RUM_RATIONS, quiet: false, decoys: C.DECOY_USES,
      tubes, spare: C.TORPEDOES_TOTAL - C.TORPEDOES_LOADED_AT_START,
      periRel: 0, periHeight: 1, zoom: false, noiseSpike: 0, pingCooldown: 0, lastPing: -99,
    },
    enemies: [],
    torpedoes: [],
    charges: [],
    pending: [],                     // orders waiting to be carried out
    mineState: null,                 // which mines exploded / are known
    alert: false,
    knowledge: null,                 // where the enemy thinks you are
    searchUntil: 0,
    graceUntil: 0,                   // after a successful decoy the enemy is not suspicious for a while
    nextFishing: G.rand(30, 120),
    stats: { u864Sunk: false, destroyersSunk: 0, fishingSunk: 0, u864Escaped: false, u864Damaged: false, u864Seen: false },
    ended: null,
    endAt: 0,
    nextId: 1,
  };
  // U-864 starts in the harbour, surfaced, ready to leave
  st.enemies.push(makeEnemy(st, 'u864', MAP.harbour.x, MAP.harbour.y, 270));
  // Destroyers on station
  for (let i = 0; i < C.DESTROYER_COUNT; i++) {
    const s0 = MAP.destroyerStations[i % MAP.destroyerStations.length];
    const d = makeEnemy(st, 'destroyer', s0.x + MAP.STATION_PATROL_RADIUS, s0.y, 0);
    d.station = i % MAP.destroyerStations.length; d.patrolAngle = Math.random() * 360;
    st.enemies.push(d);
  }
  return st;
}

function makeEnemy(st, type, x, y, heading) {
  const C = CONFIG;
  const e = { id: st.nextId++, type, x, y, heading, speed: 0, depth: 0, alive: true, sinking: 0, meter: 0,
              state: 'idle', wp: 0, identifiedUntil: 0, lastPingT: -99, cooldown: 0, gunT: 0, knownBySonar: 0 };
  if (type === 'u864') { e.hull = C.U864_HULL; e.state = 'departing'; e.wp = 1; e.torps = C.U864_TORPEDOES; e.name = 'U-864'; }
  if (type === 'destroyer') { e.hull = C.DESTROYER_HULL; e.state = 'station'; e.name = 'Destroyer'; }
  if (type === 'fishing') { e.hull = 30; e.state = 'fishing'; e.name = 'Fishing boat'; }
  return e;
}

let MINES = [];
function rebuildMines() {
  MINES = buildMines(S.seed);
  if (S.mineState) S.mineState.forEach((m, i) => { if (MINES[i]) { MINES[i].alive = m[0]; MINES[i].known = m[1]; } });
}

/* ---------------- Small helpers ---------------- */
const P = () => S.player;
const moraleFactor = () => CONFIG.MORALE_MIN_SPEED_FACTOR + (1 - CONFIG.MORALE_MIN_SPEED_FACTOR) * (P().morale / 100);
const isSurfaced = () => P().depth < 2.5;
const viewBearing = () => G.norm(P().heading + P().periRel);
const seaState = () => CONFIG.SEA_STATES[S.weather.sea];
function visualRange() {
  return (S.weather.snow ? CONFIG.VISUAL_RANGE_SNOW : CONFIG.VISUAL_RANGE_CLEAR) * seaState().visualRangeMult;
}
// Height of the periscope lens above the water (negative = under water)
function eyeElevation() {
  const p = P();
  if (isSurfaced()) return CONFIG.SURFACED_BRIDGE_HEIGHT;
  return CONFIG.PERISCOPE_RAISE_M * p.periHeight - p.depth;
}
function say(who, text, secs = 4) { UI.subtitle(who, text, secs); }
// Same as say(), but a line with the same key is not repeated within 'every' seconds
const _saidAt = {};
function sayEvery(key, every, who, text, secs = 4) {
  if (_saidAt[key] && S.time - _saidAt[key] < every && S.time >= _saidAt[key]) return;
  _saidAt[key] = S.time; say(who, text, secs);
}
function fmtBearing(b) { return String(Math.round(G.norm(b))).padStart(3, '0'); }
function liveEnemies(type) { return S.enemies.filter(e => e.alive && !e.sinking && (!type || e.type === type)); }

/* ---------------- Player noise ---------------- */
function playerNoise() {
  const p = P(), C = CONFIG;
  let engine = 0;
  if (p.engines) {
    engine = C.NOISE_ENGINE_IDLE + Math.abs(p.speed) * C.NOISE_PER_KNOT;
    if (isSurfaced()) engine += C.NOISE_DIESEL_SURFACED;
  }
  const crew = p.quiet ? 0 : C.NOISE_CREW_NORMAL + p.drunk * C.NOISE_CREW_PER_DRUNKENNESS;
  return engine + crew + p.noiseSpike;
}

/* ---------------- Orders (from the menus) ---------------- */
// Orders take a moment for the crew to carry out. Better morale = quicker.
function orderDelay() { return 1.6 / moraleFactor(); }

function queueOrder(type, value, ackText) {
  if (S.ended) return;
  say(CREW.CAPT, ackText.captain, 2.2);
  S.pending.push({ at: S.time + orderDelay(), type, value, ack: ackText.crew, who: ackText.who || CREW.XO });
}

const ORDERS = {
  turn(dir, deg) {
    queueOrder('turn', dir === 'port' ? -deg : deg, {
      captain: `${dir === 'port' ? 'Port' : 'Starboard'} ${deg}.`,
      crew: `${dir === 'port' ? 'Port' : 'Starboard'} ${deg}, aye sir.`, who: CREW.HELM });
  },
  down(m) {
    if (m === 'hide') return queueOrder('depth', CONFIG.HIDE_DEPTH, { captain: 'Take her deep. Hide us.', crew: `Taking her down to ${CONFIG.HIDE_DEPTH} metres, sir.` });
    queueOrder('depthRel', m, { captain: `Down ${m} metres.`, crew: `Down ${m} metres, aye.` });
  },
  up(m) {
    if (m === 'surface') return queueOrder('depth', 0, { captain: 'Surface! Blow all main ballast.', crew: 'Surfacing, sir!' });
    if (m === 'periscope') return queueOrder('depth', CONFIG.PERISCOPE_DEPTH, { captain: 'Periscope depth.', crew: `Periscope depth, ${CONFIG.PERISCOPE_DEPTH} metres, aye.` });
    queueOrder('depthRel', -m, { captain: `Up ${m} metres.`, crew: `Up ${m} metres, aye.` });
  },
  telegraph(t) {
    const names = { slow: 'Slow ahead', half: 'Half ahead', full: 'Full ahead', stop: 'All stop', back: 'Slow astern' };
    queueOrder('telegraph', t, { captain: names[t] + '.', crew: names[t] + ', aye.', who: CREW.HELM });
  },
  engines() {
    const on = !P().engines;
    queueOrder('engines', on, { captain: on ? 'Start the motors.' : 'Shut down the motors.', crew: on ? 'Motors running, sir.' : 'Motors stopped. We are dead in the water.' });
  },
  quiet() {
    const q = !P().quiet;
    queueOrder('quiet', q, { captain: q ? 'Silent routine. Not a sound.' : 'Carry on, lads. Stand easy.', crew: q ? 'Silent routine, aye. (whispered)' : 'Aye sir.', who: CREW.COX });
  },
  load() {
    const p = P();
    if (p.tubes.some(t => t.state === 'loading') || S.pending.some(o => o.type === 'load')) return say(CREW.TORP, 'Already loading a tube, sir!');
    const tube = p.tubes.findIndex(t => t.state === 'empty');
    if (tube < 0) return say(CREW.TORP, 'All tubes are loaded, sir.');
    if (p.spare <= 0) return say(CREW.TORP, 'No reloads left, sir!');
    queueOrder('load', tube, { captain: `Reload tube ${tube + 1}.`, crew: `Loading tube ${tube + 1}.`, who: CREW.TORP });
  },
  fire() {
    const p = P();
    const tube = p.tubes.findIndex(t => t.state === 'loaded');
    if (tube < 0) return say(CREW.TORP, 'No tube is loaded, sir!');
    if (Math.abs(G.angDiff(0, p.periRel)) > CONFIG.TORPEDO_FIRING_ARC) return say(CREW.XO, "Target's abaft the beam, sir. We can't bring the tubes to bear.");
    if (p.depth > 60) return say(CREW.TORP, 'Too deep to fire, sir!');
    say(CREW.CAPT, 'Fire!', 1.5);
    fireTorpedo(tube);
  },
  decoy() {
    const p = P();
    if (p.decoys <= 0) return say(CREW.XO, 'We have nothing left to release, sir.');
    if (p.depth < 10) return say(CREW.XO, 'We need to be submerged for that, sir.');
    queueOrder('decoy', null, { captain: 'Release oxygen and oil. Make them think we are done for.', crew: 'Venting oil and oxygen, sir. Rubbish out of the tube.' });
  },
  rum() {
    if (P().rum <= 0) return say(CREW.COX, 'The rum is all gone, sir.');
    queueOrder('rum', null, { captain: 'Splice the mainbrace.', crew: 'Rum for the hands! (cheering)', who: CREW.COX });
  },
  ping() {
    const p = P();
    if (S.time < p.pingCooldown) return say(CREW.HYDRO, 'ASDIC set is still recovering, sir.');
    queueOrder('ping', null, { captain: 'Active ASDIC. One ping.', crew: 'Pinging, sir. Every ear in the fjord heard that.', who: CREW.HYDRO });
  },
  surrender() {
    if (!isSurfaced()) return say(CREW.XO, 'We can only surrender on the surface, sir.');
    queueOrder('surrender', null, { captain: 'Hoist the white flag. Get the men on deck.', crew: 'Aye sir... white flag hoisted.' });
  },
};

// Things that happen a little later (game time, so pausing also pauses them)
function later(secs, type, value) { S.pending.push({ at: S.time + secs, type, value }); }

function executeOrder(o) {
  const p = P(), C = CONFIG;
  switch (o.type) {   // scheduled events (not crew orders)
    case 'sound': Audio2.play(o.value, 0.9); return;
    case 'say': say(o.value[0], o.value[1], 4); return;
    case 'decoyResult': decoyResult(o.value); return;
    case 'shell': {
      if (S.ended || !isSurfaced() || p.surrendered) return;
      const hitChance = C.DESTROYER_GUN_HIT_CHANCE * (1.4 - o.value / C.DESTROYER_GUN_RANGE_M);
      if (Math.random() < hitChance) damagePlayer(C.DESTROYER_GUN_DAMAGE, 'shell');
      else { Audio2.play('shell_splash', 0.8); splashNearPlayer(); }
      return;
    }
  }
  if (o.ack) { say(o.who, o.ack, 3); Audio2.play('crew_aye_aye', p.quiet ? 0.35 : 1); }
  switch (o.type) {
    case 'turn': p.targetHeading = G.norm(p.targetHeading + o.value); break;
    case 'depthRel': setTargetDepth(G.clamp(p.targetDepth + o.value, p.targetDepth > 0 || o.value > 0 ? 3 : 0, C.SAFE_DEPTH_LIMIT + 10)); break;
    case 'depth': setTargetDepth(o.value); break;
    case 'telegraph': p.telegraph = o.value; break;
    case 'engines': p.engines = o.value; Audio2.play(o.value ? 'engines_start' : 'engines_stop'); break;
    case 'quiet': p.quiet = o.value; break;
    case 'load': p.tubes[o.value].state = 'loading'; p.tubes[o.value].progress = 0; p.spare--; Audio2.play('torpedo_loading'); break;
    case 'decoy': releaseDecoy(); break;
    case 'rum':
      p.rum--; p.morale = Math.min(100, p.morale + C.RUM_MORALE_GAIN); p.drunk = Math.min(100, p.drunk + C.RUM_DRUNKENNESS_GAIN);
      Audio2.play('rum_served'); p.noiseSpike = Math.max(p.noiseSpike, 40); break;
    case 'ping': doPing(); break;
    case 'surrender': endGame('surrender'); Audio2.play('surrender'); break;
  }
}

function setTargetDepth(d) {
  const p = P();
  if (d > p.depth + 1 && p.depth < 3) Audio2.play('ballast_flood');
  if (d < 1 && p.depth > 3) Audio2.play('ballast_blow');
  p.targetDepth = d;
}

/* ---------------- Torpedoes ---------------- */
function fireTorpedo(tube) {
  const p = P();
  p.tubes[tube].state = 'empty';
  const h = viewBearing();
  const depth = G.clamp(p.depth, 3, 60);
  S.torpedoes.push({ owner: 'player', x: p.x + Math.sin(p.heading * DEG) * 30, y: p.y + Math.cos(p.heading * DEG) * 30, heading: h, depth, run: 0 });
  p.noiseSpike = Math.max(p.noiseSpike, 35);
  Audio2.play('torpedo_launch');
  say(CREW.TORP, `Tube ${tube + 1} fired! Running at ${Math.round(depth)} metres, bearing ${fmtBearing(h)}.`, 3.5);
}

function updateTorpedoes(gdt) {
  const C = CONFIG, p = P();
  for (const t of S.torpedoes) {
    const step = C.TORPEDO_SPEED_KN * KN * gdt;
    t.x += Math.sin(t.heading * DEG) * step; t.y += Math.cos(t.heading * DEG) * step; t.run += step;
    if (t.run > C.TORPEDO_RANGE_M || G.isLand(t.x, t.y)) { t.dead = true; if (G.isLand(t.x, t.y)) explosionAt(t.x, t.y, 'torpedo'); continue; }
    if (t.owner === 'player') {
      for (const e of S.enemies) {
        if (!e.alive || e.sinking) continue;
        if (G.dist(t.x, t.y, e.x, e.y) > C.TORPEDO_HIT_RADIUS_M) continue;
        const surfaceTarget = e.depth < 5;
        if (!surfaceTarget && Math.abs(e.depth - t.depth) > C.TORPEDO_DEPTH_TOLERANCE_M) continue;
        t.dead = true; torpedoHit(e); break;
      }
    } else {
      if (G.dist(t.x, t.y, p.x, p.y) < C.TORPEDO_HIT_RADIUS_M && Math.abs(p.depth - t.depth) < C.TORPEDO_DEPTH_TOLERANCE_M) {
        t.dead = true; explosionAt(p.x, p.y, 'near');
        damagePlayer(G.rand(C.TORPEDO_DAMAGE_MIN, C.TORPEDO_DAMAGE_MAX), 'torpedo');
      }
    }
  }
  S.torpedoes = S.torpedoes.filter(t => !t.dead);
}

function torpedoHit(e) {
  const C = CONFIG;
  if (e.sinking || !e.alive) return;
  e.hull -= G.rand(C.TORPEDO_DAMAGE_MIN, C.TORPEDO_DAMAGE_MAX);
  explosionAt(e.x, e.y, 'torpedo');
  P().morale = Math.min(100, P().morale + C.MORALE_GAIN_HIT);
  if (e.hull <= 0) {
    e.sinking = 0.001; e.speed = 0;
    later(1.5, 'sound', 'ship_breaking_up');
    Audio2.play('crew_cheer_hit', P().quiet ? 0.4 : 1);
    if (e.type === 'u864') { S.stats.u864Sunk = true; say(CREW.HYDRO, 'Breaking-up noises... U-864 is going down, sir! She\'s finished!', 6); }
    if (e.type === 'destroyer') { S.stats.destroyersSunk++; say(CREW.HYDRO, 'The destroyer is breaking up, sir!', 5); }
    if (e.type === 'fishing') { S.stats.fishingSunk++; say(CREW.XO, 'Sir... that was a fishing boat. Civilians.', 6); }
  } else {
    if (e.type === 'u864') { S.stats.u864Damaged = true; say(CREW.HYDRO, 'Hit! U-864 is damaged, but her screws are still turning!', 5); }
    else say(CREW.HYDRO, 'Hit! But she is still afloat.', 4);
  }
  // Explosions tell everyone roughly where the torpedo came from
  if (e.type !== 'fishing' || e.hull <= 0) reportPlayer(700, 'torpedo');
}

/* ---------------- Your own ASDIC ping ---------------- */
function doPing() {
  const p = P(), C = CONFIG;
  p.pingCooldown = S.time + C.PING_COOLDOWN_S; p.lastPing = S.time;
  p.noiseSpike = Math.max(p.noiseSpike, C.NOISE_ACTIVE_PING);
  Audio2.play('own_sonar_ping');
  let mines = 0;
  for (const m of MINES) if (m.alive && G.dist(p.x, p.y, m.x, m.y) < C.PING_RANGE_M && !m.known) { m.known = true; mines++; }
  for (const e of S.enemies) if (e.alive && G.dist(p.x, p.y, e.x, e.y) < C.PING_RANGE_M) e.knownBySonar = S.time + 20;
  later(0.9, 'say', [CREW.HYDRO, mines ? `Echoes... ${mines} mines marked on the chart, sir.` : 'Ping returned. Contacts marked on the plot, sir.']);
}

/* ---------------- Oxygen & oil decoy ---------------- */
function releaseDecoy() {
  const p = P(), C = CONFIG;
  p.decoys--; p.oxygen = Math.max(0, p.oxygen - C.DECOY_OXYGEN_COST);
  Audio2.play('decoy_release');
  const hunters = liveEnemies().filter(e => e.type !== 'fishing' && ['hunt', 'search'].includes(e.state) && G.dist(e.x, e.y, p.x, p.y) < C.DECOY_EFFECT_RADIUS_M);
  later(4, 'decoyResult', hunters.length);
}
function decoyResult(hunterCount) {
  if (!hunterCount) { say(CREW.XO, 'Nobody up there saw the slick, sir. Wasted.', 4); return; }
  if (Math.random() < CONFIG.DECOY_BELIEVE_CHANCE) {
    say(CREW.HYDRO, 'Their screws are slowing... they are turning away! They think we are sunk!', 6);
    enemyBelievesSunk();
  } else {
    say(CREW.HYDRO, "They didn't fall for it, sir! Destroyer closing!", 5);
    reportPlayer(150, 'decoy');
  }
}

function enemyBelievesSunk() {
  S.alert = false; S.knowledge = null; S.graceUntil = S.time + 60;
  for (const e of liveEnemies()) {
    e.meter = 0;
    if (e.type === 'destroyer') e.state = 'return';
    if (e.type === 'u864') goU864Home(e);
  }
}

/* ---------------- Enemy knowledge & alert ---------------- */
// The enemy learns roughly where you are. error = metres of uncertainty
function reportPlayer(error, why) {
  const p = P();
  if (S.ended) return;
  const a = Math.random() * Math.PI * 2, r = Math.random() * error;
  S.knowledge = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, depth: p.depth, t: S.time };
  if (!S.alert) {
    S.alert = true;
    S.searchUntil = 0;
    say(CREW.HYDRO, why === 'harbour' ? "We've been spotted by the harbour defences! Destroyers coming about!" :
                    'Sir! Destroyers increasing speed! We have been detected!', 5);
    Audio2.play('hull_alarm', 0.6);
  }
  for (const e of liveEnemies()) {
    if (e.type === 'destroyer') e.state = 'hunt';
    if (e.type === 'u864' && e.state !== 'docked' && e.state !== 'repair') { e.state = 'hunt'; e.targetDepth = CONFIG.U864_TRANSIT_DEPTH; }
  }
}

function updateDetection(dt) {
  const p = P(), C = CONFIG;
  const noise = playerNoise() * (1 - seaState().noiseMask);
  const depthHide = 1 - C.DEPTH_HIDING_BONUS * G.clamp(p.depth / C.HIDE_DEPTH, 0, 1);
  const vr = visualRange();
  const eye = eyeElevation();
  const grace = S.time < S.graceUntil;

  // Too close to the harbour: the coastal watch sees you no matter what
  if (G.dist(p.x, p.y, MAP.harbour.x, MAP.harbour.y) < C.HARBOUR_DETECT_RADIUS) { reportPlayer(80, 'harbour'); return; }

  for (const e of liveEnemies()) {
    if (e.type === 'fishing') continue;
    const d = Math.max(150, G.dist(e.x, e.y, p.x, p.y));
    let ears = C.ENEMY_HEARING_SCALE;
    if (e.type === 'destroyer' && e.speed > 14) ears *= 0.5;               // own noise deafens them
    if (e.type === 'u864' && e.depth < 3) ears *= 0.6;                      // diesels running
    const heard = noise * depthHide * ears * 1000 / d;
    let fill = heard > C.ENEMY_HEARING_THRESHOLD ? (heard - C.ENEMY_HEARING_THRESHOLD) * C.DETECTION_FILL_RATE : -C.DETECTION_DECAY_RATE;
    // Seeing you on the surface
    const myVr = vr * C.SURFACED_SUB_SPOT_RANGE_MULT * (e.type === 'u864' ? C.U864_LOOKOUT_RANGE_MULT : 1);
    if (isSurfaced() && d < myVr && !p.surrendered) fill = Math.max(fill, 0) + C.SURFACED_SPOT_RATE * (1 - 0.5 * d / myVr);
    // Seeing your periscope
    if (!isSurfaced() && eye > 0 && d < C.PERISCOPE_SPOT_RANGE) fill = Math.max(fill, 0) + C.PERISCOPE_SPOT_RATE * p.periHeight * (1 - S.weather.sea * 0.18);
    if (grace) fill = Math.min(fill, -C.DETECTION_DECAY_RATE);
    e.meter = G.clamp(e.meter + fill * dt, 0, 120);
    if (e.meter >= 100) reportPlayer(G.lerp(450, C.CONTACT_MIN_ERROR_M, (e.meter - 100) / 20), 'heard');
  }
}

/* ---------------- Enemy movement & behaviour ---------------- */
function steer(e, tx, ty, speedKn, turnRate, gdt) {
  const want = G.bearing(e.x, e.y, tx, ty);
  const diff = G.angDiff(e.heading, want);
  e.heading = G.norm(e.heading + G.clamp(diff, -turnRate * gdt, turnRate * gdt));
  e.speed += G.clamp(speedKn - e.speed, -1.5 * gdt, 1.0 * gdt);
  moveEntity(e, gdt);
  return G.dist(e.x, e.y, tx, ty);
}
function moveEntity(e, gdt) {
  const step = e.speed * KN * gdt;
  const nx = e.x + Math.sin(e.heading * DEG) * step, ny = e.y + Math.cos(e.heading * DEG) * step;
  if (G.isLand(nx, ny) && e.state !== 'docked') { e.heading = G.norm(e.heading + 25); return; }
  e.x = nx; e.y = ny;
}

function goU864Home(e) {
  if (e.hull < CONFIG.U864_HULL) {
    e.state = 'repair';
    // Route: back to the channel exit, then the channel in reverse to the harbour
    e.route = [MAP.channel[MAP.channel.length - 1]].concat(MAP.channel.slice().reverse().slice(1));
    e.wp = 0;
    say(CREW.HYDRO, 'U-864 is turning back towards the harbour. She sounds damaged.', 5);
  } else {
    e.state = 'transit';
    // pick the nearest route point that is still ahead of it
    let best = 0, bd = Infinity;
    MAP.u864Route.forEach((w, i) => { const d = G.dist(e.x, e.y, w[0], w[1]); if (d < bd) { bd = d; best = i; } });
    e.wp = best;
  }
}

function updateU864(e, gdt, dt) {
  const C = CONFIG;
  const dmgMult = e.hull < C.U864_HULL ? 0.7 : 1;
  const tgtDepth = e.targetDepth ?? 0;
  e.depth += G.clamp(tgtDepth - e.depth, -0.8 * gdt, 0.8 * gdt);
  switch (e.state) {
    case 'departing': {
      const w = MAP.channel[e.wp];
      if (steer(e, w[0], w[1], C.U864_SPEED_SURFACED_KN, 4, gdt) < 60) {
        e.wp++;
        if (e.wp >= MAP.channel.length) { e.state = 'predive'; e.diveAt = S.time + C.U864_DIVE_DELAY_S; e.wp = 0; }
      }
      break;
    }
    case 'predive': {
      const w = MAP.u864Route[0];
      steer(e, w[0], w[1], C.U864_SPEED_SURFACED_KN, 3, gdt);
      if (S.time > e.diveAt) { e.state = 'transit'; e.targetDepth = C.U864_TRANSIT_DEPTH; say(CREW.HYDRO, 'Diesel noise has stopped... U-864 is diving, sir.', 4); }
      break;
    }
    case 'transit': {
      e.targetDepth = C.U864_TRANSIT_DEPTH;
      const w = MAP.u864Route[e.wp];
      const zig = Math.sin(S.time / 25) * 300;    // gentle zigzag
      const d = steer(e, w[0] + zig, w[1], C.U864_SPEED_SUBMERGED_KN * dmgMult, 3, gdt);
      if (d < 150) {
        e.wp++;
        if (e.wp >= MAP.u864Route.length) {
          e.alive = false; S.stats.u864Escaped = true;
          say(CREW.HYDRO, 'Lost her, sir. U-864 has slipped out into the North Sea. Objective lost.', 7);
        }
      }
      break;
    }
    case 'hunt': case 'search': {
      e.targetDepth = C.U864_TRANSIT_DEPTH;
      const k = S.knowledge;
      if (k) steer(e, k.x, k.y, C.U864_SPEED_SUBMERGED_KN * dmgMult, 3, gdt);
      // Fire torpedoes if it has a good fix on you
      const p = P();
      if (C.U864_CAN_FIRE && e.torps > 0 && e.meter >= 100 && S.time > e.cooldown &&
          G.dist(e.x, e.y, p.x, p.y) < C.U864_FIRE_RANGE_M) {
        e.torps--; e.cooldown = S.time + C.U864_FIRE_COOLDOWN_S;
        const lead = 200;
        const tx = p.x + Math.sin(p.heading * DEG) * lead * Math.sign(p.speed || 0), ty = p.y + Math.cos(p.heading * DEG) * lead * Math.sign(p.speed || 0);
        S.torpedoes.push({ owner: 'enemy', x: e.x, y: e.y, heading: G.bearing(e.x, e.y, tx, ty), depth: G.clamp(p.depth + G.rand(-10, 10), 3, 80), run: 0 });
        const rel = G.angDiff(viewBearing(), G.bearing(p.x, p.y, e.x, e.y));
        Audio2.play('torpedo_incoming', 1, Math.sin(rel * DEG));
        say(CREW.HYDRO, `Torpedo in the water! Bearing ${fmtBearing(G.bearing(p.x, p.y, e.x, e.y))}! Hard over!`, 5);
      }
      break;
    }
    case 'repair': {
      e.targetDepth = 0;
      const w = e.route[e.wp];
      if (steer(e, w[0], w[1], C.U864_REPAIR_SPEED_KN, 3, gdt) < 60) {
        e.wp++;
        if (e.wp >= e.route.length) { e.state = 'docked'; e.speed = 0; say(CREW.HYDRO, 'U-864 has stopped in the harbour. She is in for repairs.', 5); }
      }
      break;
    }
    case 'docked': e.speed = 0; e.targetDepth = 0; break;
  }
}

function updateDestroyer(e, gdt, dt) {
  const C = CONFIG, p = P();
  const st = MAP.destroyerStations[e.station];
  switch (e.state) {
    case 'station': {
      e.patrolAngle = G.norm(e.patrolAngle + 2.2 * gdt * 0.1);
      const tx = st.x + Math.sin(e.patrolAngle * DEG) * MAP.STATION_PATROL_RADIUS;
      const ty = st.y + Math.cos(e.patrolAngle * DEG) * MAP.STATION_PATROL_RADIUS;
      steer(e, tx, ty, C.DESTROYER_PATROL_SPEED_KN, 5, gdt);
      break;
    }
    case 'return':
      if (steer(e, st.x, st.y, C.DESTROYER_PATROL_SPEED_KN * 2, 5, gdt) < MAP.STATION_PATROL_RADIUS) e.state = 'station';
      break;
    case 'hunt': case 'search': {
      const k = S.knowledge;
      if (!k) { e.state = 'return'; break; }
      let tx = k.x, ty = k.y;
      if (e.state === 'search') {
        // sweep in circles around the last known position
        const a = (S.time * 6 + e.id * 120) * DEG, r = 300 + (S.time - k.t) * 6;
        tx += Math.sin(a) * r; ty += Math.cos(a) * r;
      }
      const d = steer(e, tx, ty, e.state === 'hunt' ? C.DESTROYER_HUNT_SPEED_KN : C.DESTROYER_HUNT_SPEED_KN * 0.6, 6, gdt);
      // ASDIC ping
      if (S.time - e.lastPingT > C.DESTROYER_PING_EVERY_S) {
        e.lastPingT = S.time;
        const pd = G.dist(e.x, e.y, p.x, p.y);
        if (pd < 4000) { const rel = G.angDiff(viewBearing(), G.bearing(p.x, p.y, e.x, e.y)); Audio2.play('enemy_ping', G.clamp(1.3 - pd / 4000, 0.15, 1), Math.sin(rel * DEG)); }
        if (pd < C.DESTROYER_ASDIC_RANGE_M && S.time > S.graceUntil) {
          const chance = (1 - pd / C.DESTROYER_ASDIC_RANGE_M) * (1 - 0.6 * G.clamp(p.depth / C.HIDE_DEPTH, 0, 1)) * (1 - seaState().noiseMask);
          if (Math.random() < chance) { e.meter = Math.min(120, e.meter + 60); }
        }
      }
      // Depth charges
      if (d < 220 && S.time > e.cooldown && S.knowledge && S.time - S.knowledge.t < 45 && P().depth > 8) {
        e.cooldown = S.time + C.DEPTH_CHARGE_COOLDOWN_S;
        dropDepthCharges(e);
      }
      break;
    }
  }
  // Guns: shoot at a surfaced submarine they can see
  if (isSurfaced() && !p.surrendered && (S.alert || e.meter > 50)) {
    const d = G.dist(e.x, e.y, p.x, p.y);
    if (d < Math.min(C.DESTROYER_GUN_RANGE_M, visualRange()) && S.time > e.gunT) {
      e.gunT = S.time + C.DESTROYER_GUN_EVERY_S * G.rand(0.8, 1.3);
      const rel = G.angDiff(viewBearing(), G.bearing(p.x, p.y, e.x, e.y));
      Audio2.play('gunfire', G.clamp(1.2 - d / 6000, 0.3, 1), Math.sin(rel * DEG));
      e.muzzleT = S.time;
      later(0.9 + d / 3000, 'shell', d);   // the shell lands a moment later
    }
  }
}

function dropDepthCharges(e) {
  const C = CONFIG, p = P();
  const err = C.DEPTH_CHARGE_DEPTH_ERROR * (0.5 + G.clamp(p.depth / C.HIDE_DEPTH, 0, 1));
  const guess = G.clamp(p.depth + G.rand(-err, err), 10, 120);
  for (let i = 0; i < C.DEPTH_CHARGE_PATTERN; i++) {
    const side = (i - (C.DEPTH_CHARGE_PATTERN - 1) / 2) * 45;
    const back = -i * 25;
    const hx = Math.sin(e.heading * DEG), hy = Math.cos(e.heading * DEG);
    S.charges.push({ x: e.x + hy * side + hx * back, y: e.y - hx * side + hy * back, depth: 0, setDepth: guess + G.rand(-8, 8) });
  }
  const d = G.dist(e.x, e.y, p.x, p.y);
  if (d < 1500) { Audio2.play('depth_charge_splash', G.clamp(1.2 - d / 1500, 0.2, 1)); sayEvery('dc', 6, CREW.HYDRO, 'Splashes overhead! Depth charges!', 3); }
}

function updateCharges(gdt) {
  const C = CONFIG, p = P();
  for (const c of S.charges) {
    c.depth += C.DEPTH_CHARGE_SINK_SPEED * gdt;
    if (c.depth >= c.setDepth) {
      c.dead = true;
      const d3 = Math.hypot(G.dist(c.x, c.y, p.x, p.y), c.depth - p.depth);
      if (d3 < 400) {
        Audio2.play(d3 < 200 ? 'explosion_near' : 'explosion_far', G.clamp(1.4 - d3 / 400, 0.2, 1));
        UI.shake(G.clamp(1.3 - d3 / 250, 0.15, 1.2));
      }
      if (d3 < C.DEPTH_CHARGE_LETHAL_RADIUS) {
        damagePlayer(C.DEPTH_CHARGE_MAX_DAMAGE * (1 - d3 / C.DEPTH_CHARGE_LETHAL_RADIUS), 'depthcharge');
        p.morale = Math.max(0, p.morale - C.MORALE_LOSS_DEPTH_CHARGE);
      } else if (d3 < 200) p.morale = Math.max(0, p.morale - C.MORALE_LOSS_DEPTH_CHARGE * 0.4);
      explosionAt(c.x, c.y, 'depthcharge');
    }
  }
  S.charges = S.charges.filter(c => !c.dead);
}

function updateFishing(e, gdt) {
  moveEntity(e, gdt);
  if (e.x < -300 || e.x > CONFIG.MAP_SIZE + 300 || e.y < -300 || e.y > CONFIG.MAP_SIZE + 300) e.alive = false;
}
function spawnFishingBoat() {
  const north = Math.random() < 0.5;
  const x = G.rand(1500, 7000);
  const e = makeEnemy(S, 'fishing', x, north ? CONFIG.MAP_SIZE + 200 : -200, north ? G.rand(170, 200) : G.rand(-15, 15));
  e.speed = CONFIG.FISHING_BOAT_SPEED_KN;
  S.enemies.push(e);
}

/* ---------------- Damage to your boat ---------------- */
function damagePlayer(amount, cause) {
  const p = P();
  if (S.ended) return;
  p.hull -= amount;
  UI.shake(1.2);
  Audio2.play('hull_alarm', 0.8);
  const lines = {
    depthcharge: ['Leak in the motor room!', 'Lights out! Damage control!', 'Gauges smashed, sir!'],
    shell: ['Hit on the conning tower!', 'Shell hit forward!'],
    mine: ['MINE! We have hit a mine!'],
    torpedo: ['Torpedo hit! We are flooding!'],
    aground: ['We have run aground!'],
    pressure: ['Hull is groaning, sir! We are too deep!'],
    oxygen: ['Men are passing out, sir! We need air!'],
  };
  const l = lines[cause] || ['Damage!'];
  sayEvery('dmg', 2, CREW.XO, l[Math.floor(Math.random() * l.length)], 3);
  if (p.hull <= 0) { p.hull = 0; endGame('sunk'); }
}

function explosionAt(x, y, type) { UI.addEffect({ x, y, type, t: S.time }); }
function splashNearPlayer() { const p = P(); UI.addEffect({ x: p.x + G.rand(-120, 120), y: p.y + G.rand(-120, 120), type: 'splash', t: S.time }); }

/* ---------------- Main update (called every frame) ---------------- */
function updateGame(dt) {
  if (!S || S.ended && S.time > S.endAt) return;
  const C = CONFIG, p = P();
  dt = Math.min(dt, 0.1);
  S.time += dt;
  const gdt = dt * C.TIME_COMPRESSION;
  const mf = moraleFactor();

  // Orders whose time has come
  const due = S.pending.filter(o => o.at <= S.time);
  S.pending = S.pending.filter(o => o.at > S.time);
  due.forEach(executeOrder);

  /* --- player speed --- */
  let want = 0;
  if (p.engines) {
    want = { stop: 0, slow: C.SPEED_SLOW_KN, half: C.SPEED_HALF_KN, full: isSurfaced() ? C.SPEED_FULL_SURFACED_KN : C.SPEED_FULL_KN, back: -C.SPEED_BACK_KN }[p.telegraph];
  }
  p.speed += G.clamp(want - p.speed, -C.ACCELERATION_KN_PER_S * gdt * mf, C.ACCELERATION_KN_PER_S * gdt * mf);

  /* --- heading --- */
  const hd = G.angDiff(p.heading, p.targetHeading);
  const turn = C.TURN_RATE_DEG_PER_S * gdt * mf * G.clamp(0.3 + Math.abs(p.speed) / 5, 0.3, 1.2);
  p.heading = G.norm(p.heading + G.clamp(hd, -turn, turn));

  /* --- depth --- */
  const dd = p.targetDepth - p.depth;
  p.depth += G.clamp(dd, -C.DIVE_RATE_M_PER_S * gdt * mf, C.DIVE_RATE_M_PER_S * gdt * mf);
  if (p.depth > C.SAFE_DEPTH_LIMIT) {
    if (Math.random() < dt * 0.4) Audio2.play('hull_stress');
    p.hull -= C.CRUSH_DAMAGE_PER_S * gdt * 0.2;
    sayEvery('deep', 12, CREW.XO, 'Hull is groaning, sir! We are too deep!', 3);
    if (p.hull <= 0) { p.hull = 0; endGame('sunk'); }
  }

  /* --- position --- */
  const step = p.speed * KN * gdt;
  const nx = p.x + Math.sin(p.heading * DEG) * step, ny = p.y + Math.cos(p.heading * DEG) * step;
  if (G.isLand(nx, ny)) {
    if (Math.abs(p.speed) > 1) damagePlayer(Math.abs(p.speed) * 1.5, 'aground');
    p.speed = 0; p.telegraph = 'stop';
  } else {
    p.x = G.clamp(nx, 0, C.MAP_SIZE); p.y = G.clamp(ny, 0, C.MAP_SIZE);
  }

  /* --- mines --- */
  for (const m of MINES) {
    if (!m.alive) continue;
    if (Math.abs(m.x - p.x) > 60 || Math.abs(m.y - p.y) > 60) continue;
    if (G.dist(m.x, m.y, p.x, p.y) < C.MINE_TRIGGER_RADIUS_M && Math.abs(m.depth - p.depth) < C.MINE_DEPTH_TOLERANCE_M) {
      m.alive = false;
      Audio2.play('explosion_near', 1);
      explosionAt(m.x, m.y, 'mine');
      damagePlayer(G.rand(C.MINE_DAMAGE_MIN, C.MINE_DAMAGE_MAX), 'mine');
      reportPlayer(250, 'mine');
    }
  }

  /* --- crew, oxygen, drunkenness --- */
  const minutes = dt / 60;
  p.morale = G.clamp(p.morale - C.MORALE_DECAY_PER_MIN * minutes * (p.quiet ? C.QUIET_MORALE_DECAY_MULT : 1), 0, 100);
  p.drunk = Math.max(0, p.drunk - C.DRUNKENNESS_DECAY_PER_MIN * minutes);
  if (p.depth > 2.5) p.oxygen = Math.max(0, p.oxygen - C.OXYGEN_USE_PER_MIN * minutes);
  else p.oxygen = Math.min(C.OXYGEN_MAX, p.oxygen + C.OXYGEN_REFILL_PER_MIN * minutes);
  if (p.oxygen < 15) {
    p.morale = Math.max(0, p.morale - 10 * minutes);
    sayEvery('air', 30, CREW.COX, p.oxygen <= 0 ? 'Men are passing out, sir! We must surface NOW!' : 'The air is foul, sir. The men can hardly breathe. We need to surface.', 4);
  }
  if (p.oxygen <= 0) { p.hull -= 1.2 * dt; if (p.hull <= 0) { p.hull = 0; endGame('sunk'); } }
  p.noiseSpike = Math.max(0, p.noiseSpike - 25 * dt);

  // Drunk sailors make noise now and then (even in Quiet mode, less often)
  if (p.drunk > 5) {
    const chance = (p.drunk / 100) / C.DRUNK_SOUND_EVERY_S * (p.quiet ? C.QUIET_DRUNK_CHANCE_MULT : 1);
    if (Math.random() < chance * dt) {
      const pick = ['drunk_cheering', 'drunk_yelling', 'drunk_vomiting', 'drunk_angry', 'drunk_singing'][Math.floor(Math.random() * 5)];
      Audio2.play(pick, 1, G.rand(-0.5, 0.5));
      p.noiseSpike = Math.max(p.noiseSpike, C.DRUNK_OUTBURST_NOISE);
      const lines = { drunk_cheering: 'Hurraaah! (somewhere aft)', drunk_yelling: '(a drunken shout echoes through the boat)', drunk_vomiting: '(someone is being sick in the bilge)',
                      drunk_angry: '(a fight breaks out in the mess)', drunk_singing: '"...it\'s a long way to Tipperary..." (singing)' };
      say(CREW.COX, lines[pick], 3);
    }
  }

  // Torpedo reloading
  for (const t of p.tubes) {
    if (t.state !== 'loading') continue;
    t.progress += dt / (C.TORPEDO_LOAD_TIME_S / mf);
    if (t.progress >= 1) { t.state = 'loaded'; say(CREW.TORP, `Tube ${p.tubes.indexOf(t) + 1} loaded and ready, sir.`, 3); }
  }

  /* --- enemies --- */
  for (const e of S.enemies) {
    if (!e.alive) continue;
    if (e.sinking) {
      e.sinking += dt / 25;
      e.depth = e.type === 'u864' && e.depth > 3 ? e.depth + gdt : e.depth;
      if (e.sinking >= 1) e.alive = false;
      continue;
    }
    if (e.type === 'u864') updateU864(e, gdt, dt);
    if (e.type === 'destroyer') updateDestroyer(e, gdt, dt);
    if (e.type === 'fishing') updateFishing(e, gdt);
  }
  S.enemies = S.enemies.filter(e => e.alive || e.type === 'u864' || e.type === 'destroyer');

  if (S.time > S.nextFishing) { spawnFishingBoat(); S.nextFishing = S.time + C.FISHING_BOAT_EVERY_S * G.rand(0.5, 1.5); }

  updateTorpedoes(gdt);
  updateCharges(gdt);
  updateDetection(dt);

  /* --- has the enemy lost you? --- */
  if (S.alert && S.knowledge) {
    const anyContact = liveEnemies().some(e => e.meter >= 100);
    if (anyContact) { S.searchUntil = 0; liveEnemies().forEach(e => { if (e.state === 'search') e.state = 'hunt'; }); }
    else if (S.time - S.knowledge.t > C.HUNT_LOST_CONTACT_S) {
      if (!S.searchUntil) {
        S.searchUntil = S.time + C.SEARCH_TIME_S;
        liveEnemies().forEach(e => { if (e.state === 'hunt') e.state = 'search'; });
        say(CREW.HYDRO, 'They have lost us, sir. They are searching... slow and careful now.', 5);
      } else if (S.time > S.searchUntil) {
        S.alert = false; S.knowledge = null; S.searchUntil = 0;
        for (const e of liveEnemies()) {
          if (e.type === 'destroyer') e.state = 'return';
          if (e.type === 'u864' && (e.state === 'hunt' || e.state === 'search')) goU864Home(e);
        }
        say(CREW.HYDRO, 'They are giving up the search, sir. Destroyers heading back to the harbour.', 5);
      }
    }
  }

  /* --- seeing things through the periscope --- */
  if (eyeElevation() > 0) {
    const vb = viewBearing(), fov = p.zoom ? C.PERISCOPE_FOV_HIGH : C.PERISCOPE_FOV_LOW, vr = visualRange();
    for (const e of liveEnemies()) {
      if (e.depth > 3) continue;
      const d = G.dist(p.x, p.y, e.x, e.y);
      if (d > vr) continue;
      if (Math.abs(G.angDiff(vb, G.bearing(p.x, p.y, e.x, e.y))) < fov / 2) {
        if (e.identifiedUntil < S.time && e.type === 'u864' && !S.stats.u864Seen) {
          S.stats.u864Seen = true;
          say(CREW.CAPT, `There she is... U-864, on the surface. Bearing ${fmtBearing(G.bearing(p.x, p.y, e.x, e.y))}, range ${Math.round(d / 100) * 100} metres.`, 6);
        }
        e.identifiedUntil = S.time + C.SONAR_IDENTIFIED_TRACK_S;
      }
    }
  }

  /* --- end conditions --- */
  if (!S.ended) {
    if (S.stats.u864Sunk && S.stats.destroyersSunk >= C.DESTROYER_COUNT && !liveEnemies().some(e => e.type !== 'fishing')) endGame('return', 6);
    else if (S.time > C.MISSION_TIME_LIMIT_MIN * 60) { say(CREW.XO, 'Signal from the Admiralty, sir: return to base immediately.', 5); endGame('return', 5); }
  }

  // keep mine state in the save
  S.mineState = MINES.map(m => [m.alive, m.known]);
}

/* ---------------- Return from deployment ---------------- */
function canReturn() {
  const p = P(), C = CONFIG;
  if (S.alert) return { ok: false, why: 'We are being hunted. Shake them off first.' };
  if (G.dist(p.x, p.y, MAP.harbour.x, MAP.harbour.y) < C.RETURN_MIN_HARBOUR_DIST_M) return { ok: false, why: 'Too close to the harbour. Move out to sea first.' };
  const near = liveEnemies().filter(e => e.type !== 'fishing').some(e => G.dist(p.x, p.y, e.x, e.y) < C.RETURN_MIN_ENEMY_DIST_M);
  if (near) return { ok: false, why: 'Enemy ships are too close.' };
  return { ok: true };
}

function endGame(kind, delay = 3) {
  if (S.ended) return;
  S.ended = kind; S.endAt = S.time + delay;
  if (kind === 'sunk') { Audio2.play('explosion_near'); say(CREW.XO, 'We are flooding! She\'s going down!', 4); }
  if (kind === 'surrender') P().surrendered = true;
}

// Works out which ending the player got. Used by the end screen.
function evaluateEnding() {
  const st = S.stats, C = CONFIG;
  const r = { title: '', kind: '', lines: [] };
  if (S.ended === 'sunk') {
    r.kind = 'loss'; r.title = 'HMS VENTURER LOST';
    r.lines.push('The sea closes over Venturer. Thirty-seven men will not come home.');
  } else if (S.ended === 'surrender') {
    r.kind = 'loss'; r.title = 'CAPTURED';
    r.lines.push('The white flag flies over Venturer. The crew are taken prisoner. Every man lives.');
  } else if (st.u864Sunk && st.destroyersSunk >= C.DESTROYER_COUNT) {
    r.kind = 'great'; r.title = 'GREAT VICTORY';
    r.lines.push('U-864 and her escorts lie on the bottom off Fedje. The Admiralty will speak of this for years.');
  } else if (st.u864Sunk) {
    r.kind = 'victory'; r.title = 'OBJECTIVE ACHIEVED';
    r.lines.push('U-864 will never reach Japan. Her cargo of mercury and jet engine secrets is on the sea floor.');
    if (st.destroyersSunk) r.lines.push(`Destroyers sunk: ${st.destroyersSunk}.`);
  } else {
    r.kind = 'failed'; r.title = 'OBJECTIVE FAILED';
    r.lines.push(st.u864Escaped ? 'U-864 escaped into the North Sea.' : 'U-864 is still afloat.');
    if (st.destroyersSunk) r.lines.push(`Destroyers sunk: ${st.destroyersSunk}.`);
  }
  if (st.fishingSunk) r.lines.push(`Civilian fishing boats sunk: ${st.fishingSunk}. This will not look good in the report.`);
  const mins = Math.floor(S.time / 60), secs = Math.floor(S.time % 60);
  r.lines.push(`Time on patrol: ${mins} min ${String(secs).padStart(2, '0')} s.`);
  return r;
}
