/* =====================================================================
   SOUND  (audio.js)
   ---------------------------------------------------------------------
   HOW TO REPLACE A SOUND:
     1. Put your new file in the  www/audio/  folder.
     2. Either give it exactly the same name as the old one
        (e.g. menu_submarine_surfacing.wav), OR change the file name
        in the SOUNDS list below.
     MP3, OGG (not on iPhone), WAV and M4A all work. MP3 or M4A is safest
     for both Android and iPhone.

   Every sound has:
     file:   the file name inside www/audio/
     loop:   true = plays continuously (background sound), false = one shot
     group:  which volume slider in config.js it follows
             (ambient, crew, engine, effects, hydrophone)
     volume: extra volume for just this sound (0..1)

   There is NO music in this game on purpose. Only sound design.
   ===================================================================== */

const SOUNDS = {
  // ---- Menus ----
  menu_surfacing:       { file: 'menu_submarine_surfacing.mp3',     loop: false, group: 'effects', volume: 1.0 },  // plays when the main menu opens
  game_start_diving:    { file: 'game_start_submarine_diving.mp3',  loop: false, group: 'effects', volume: 1.0 },  // plays when you start or load a game
  ui_click:             { file: 'ui_button_click.mp3',              loop: false, group: 'effects', volume: 0.5 },

  // ---- Always-on background inside the boat ----
  amb_interior:         { file: 'ambient_inside_submarine_hum_loop.mp3',    loop: true, group: 'ambient', volume: 0.8 }, // fans, pumps, hull creaks
  amb_surface_waves:    { file: 'ambient_surface_waves_loop.mp3',           loop: true, group: 'ambient', volume: 0.8 }, // heard near the surface
  amb_storm_wind:       { file: 'ambient_storm_wind_loop.mp3',              loop: true, group: 'ambient', volume: 0.7 }, // rough seas / snow wind
  amb_deep_pressure:    { file: 'ambient_deep_water_pressure_loop.mp3',     loop: true, group: 'ambient', volume: 0.8 }, // deep down, low groans

  // ---- Engines ----
  engine_diesel:        { file: 'engine_diesel_surfaced_loop.mp3',  loop: true, group: 'engine', volume: 0.9 },
  engine_electric:      { file: 'engine_electric_motor_loop.mp3',   loop: true, group: 'engine', volume: 0.8 },

  // ---- Crew ----
  crew_chatter:         { file: 'crew_chatter_background_loop.mp3', loop: true,  group: 'crew', volume: 0.8 }, // silenced by "Quiet"
  crew_aye_aye:         { file: 'crew_order_acknowledged_aye_aye.mp3', loop: false, group: 'crew', volume: 1.0 },
  crew_cheer_hit:       { file: 'crew_cheering_after_hit.mp3',      loop: false, group: 'crew', volume: 1.0 },
  drunk_cheering:       { file: 'crew_drunk_cheering.mp3',          loop: false, group: 'crew', volume: 1.0 },
  drunk_yelling:        { file: 'crew_drunk_yelling.mp3',           loop: false, group: 'crew', volume: 1.0 },
  drunk_vomiting:       { file: 'crew_drunk_throwing_up.mp3',       loop: false, group: 'crew', volume: 1.0 },
  drunk_angry:          { file: 'crew_drunk_angry_argument.mp3',    loop: false, group: 'crew', volume: 1.0 },
  drunk_singing:        { file: 'crew_drunk_singing.mp3',           loop: false, group: 'crew', volume: 1.0 },
  rum_served:           { file: 'rum_bottle_opened_and_poured.mp3', loop: false, group: 'crew', volume: 1.0 },

  // ---- Boat actions ----
  ballast_flood:        { file: 'ballast_tanks_flooding_dive.mp3',  loop: false, group: 'effects', volume: 0.9 },
  ballast_blow:         { file: 'ballast_tanks_blowing_surface.mp3',loop: false, group: 'effects', volume: 0.9 },
  periscope_motor:      { file: 'periscope_raise_lower.mp3',        loop: false, group: 'effects', volume: 0.6 },
  torpedo_loading:      { file: 'torpedo_loading_into_tube.mp3',    loop: false, group: 'effects', volume: 0.9 },
  torpedo_launch:       { file: 'torpedo_launch_whoosh.mp3',        loop: false, group: 'effects', volume: 1.0 },
  own_sonar_ping:       { file: 'own_asdic_ping.mp3',               loop: false, group: 'effects', volume: 0.9 },
  decoy_release:        { file: 'oxygen_and_oil_release_bubbles.mp3', loop: false, group: 'effects', volume: 1.0 },
  engines_start:        { file: 'engines_starting.mp3',             loop: false, group: 'engine', volume: 1.0 },
  engines_stop:         { file: 'engines_shutting_down.mp3',        loop: false, group: 'engine', volume: 1.0 },
  surrender:            { file: 'surrender_white_flag_raised.mp3',  loop: false, group: 'effects', volume: 1.0 },

  // ---- Danger ----
  explosion_near:       { file: 'explosion_close_hull_shaking.mp3', loop: false, group: 'effects', volume: 1.0 }, // depth charge / mine close by
  explosion_far:        { file: 'explosion_distant_rumble.mp3',     loop: false, group: 'effects', volume: 1.0 }, // torpedo hit on a target
  depth_charge_splash:  { file: 'depth_charge_splash_above.mp3',    loop: false, group: 'effects', volume: 0.8 },
  enemy_ping:           { file: 'enemy_asdic_ping_on_hull.mp3',     loop: false, group: 'effects', volume: 0.9 },
  gunfire:              { file: 'destroyer_gunfire.mp3',            loop: false, group: 'effects', volume: 0.9 },
  shell_splash:         { file: 'shell_splash_near_boat.mp3',       loop: false, group: 'effects', volume: 0.9 },
  hull_alarm:           { file: 'damage_alarm_klaxon.mp3',          loop: false, group: 'effects', volume: 0.8 },
  hull_stress:          { file: 'hull_stress_creak_too_deep.mp3',   loop: false, group: 'effects', volume: 1.0 },
  ship_breaking_up:     { file: 'target_ship_breaking_up_sinking.mp3', loop: false, group: 'effects', volume: 1.0 },
  torpedo_incoming:     { file: 'enemy_torpedo_incoming_propeller.mp3', loop: false, group: 'effects', volume: 1.0 },

  // ---- Hydrophone (what you hear when you press LISTEN) ----
  hydro_static:         { file: 'hydrophone_background_static_loop.mp3', loop: true, group: 'hydrophone', volume: 0.35 },
  hydro_destroyer:      { file: 'hydrophone_destroyer_propellers_loop.mp3', loop: true, group: 'hydrophone', volume: 1.0 },
  hydro_uboat_diesel:   { file: 'hydrophone_uboat_diesel_surfaced_loop.mp3', loop: true, group: 'hydrophone', volume: 1.0 },
  hydro_uboat_electric: { file: 'hydrophone_uboat_electric_misfiring_loop.mp3', loop: true, group: 'hydrophone', volume: 1.0 },
  hydro_fishing_boat:   { file: 'hydrophone_fishing_boat_engine_loop.mp3', loop: true, group: 'hydrophone', volume: 1.0 },
  hydro_torpedo:        { file: 'hydrophone_torpedo_running_loop.mp3', loop: true, group: 'hydrophone', volume: 1.0 },
};

/* ---------------------------------------------------------------------
   The code below plays the sounds. You normally do not need to touch it.
   --------------------------------------------------------------------- */
const Audio2 = {
  ctx: null,
  buffers: {},
  loops: {},          // name -> { src, gain, pan }
  groupGain: {},
  master: null,
  ready: false,
  duck: 1,            // 1 = normal; lower while listening on hydrophones

  // Must be called from a tap/click (phones only allow sound after a touch).
  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = CONFIG.VOLUME_MASTER;
    this.master.connect(this.ctx.destination);
    const groups = { ambient: CONFIG.VOLUME_AMBIENT, crew: CONFIG.VOLUME_CREW, engine: CONFIG.VOLUME_ENGINE,
                     effects: CONFIG.VOLUME_EFFECTS, hydrophone: CONFIG.VOLUME_HYDROPHONE };
    for (const g in groups) {
      const n = this.ctx.createGain(); n.gain.value = groups[g]; n.connect(this.master); this.groupGain[g] = n;
    }
    // A tiny silent sound makes iPhones start the audio engine.
    const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.ctx.destination); s.start(0);
    await this.loadAll();
  },

  async loadAll() {
    const jobs = Object.entries(SOUNDS).map(async ([name, def]) => {
      try {
        const res = await fetch('audio/' + def.file);
        if (!res.ok) throw new Error(res.status);
        const data = await res.arrayBuffer();
        this.buffers[name] = await new Promise((ok, bad) => this.ctx.decodeAudioData(data, ok, bad));
      } catch (e) {
        console.warn('Sound missing or unreadable:', def.file, e);   // game keeps running without it
      }
    });
    await Promise.all(jobs);
    this.ready = true;
  },

  // Play a one-shot sound. pan: -1 left .. 1 right
  play(name, vol = 1, pan = 0) {
    if (!this.ctx || !this.buffers[name]) return;
    const def = SOUNDS[name];
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    const g = this.ctx.createGain();
    const duck = def.group === 'hydrophone' ? 1 : this.duck;
    g.gain.value = vol * def.volume * duck;
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    src.connect(g); node.connect(this.groupGain[def.group]);
    src.start();
  },

  // Set the volume of a looping sound (starts it if needed). vol 0 = silent.
  setLoop(name, vol, pan = 0) {
    if (!this.ctx || !this.buffers[name]) return;
    let L = this.loops[name];
    if (!L) {
      if (vol <= 0.001) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[name]; src.loop = true;
      const gain = this.ctx.createGain(); gain.gain.value = 0;
      let pn = null;
      src.connect(gain);
      if (this.ctx.createStereoPanner) { pn = this.ctx.createStereoPanner(); gain.connect(pn); pn.connect(this.groupGain[SOUNDS[name].group]); }
      else gain.connect(this.groupGain[SOUNDS[name].group]);
      src.start(0, Math.random() * src.buffer.duration);
      L = this.loops[name] = { src, gain, pan: pn };
    }
    const def = SOUNDS[name];
    const duck = def.group === 'hydrophone' ? 1 : this.duck;
    const t = this.ctx.currentTime;
    L.gain.gain.setTargetAtTime(Math.max(0, vol * def.volume * duck), t, 0.15);
    if (L.pan) L.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.1);
  },

  stopAllLoops() {
    for (const n in this.loops) { try { this.loops[n].src.stop(); } catch (e) {} }
    this.loops = {};
  },
};
