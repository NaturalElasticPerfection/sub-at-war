/* =====================================================================
   SUB AT WAR — GAME SETTINGS  (config.js)
   ---------------------------------------------------------------------
   This is the file to edit when you want to change how the game feels.
   Every value has a comment that says what it does.
   After you change something, save the file and reload the page.

   Units used in this file:
     metres (m)  for distances and depths
     knots (kn)  for speeds (1 knot = 0.514 metres per second)
     seconds (s) for times, always REAL seconds unless it says "game"
     degrees     for angles (0 = north, 90 = east, 180 = south, 270 = west)
   ===================================================================== */

const CONFIG = {

  /* ---------------- GENERAL ---------------- */

  // How much faster the world moves than real time.
  // 3 means one real second = three seconds at sea. Ships cross the map
  // three times faster than in real life so the game stays exciting.
  TIME_COMPRESSION: 3,

  // Hard limit for one deployment, in REAL minutes. When the time runs out
  // the Admiralty recalls the boat and the mission is scored.
  MISSION_TIME_LIMIT_MIN: 30,

  // Size of the map (square), in metres. The Norwegian coast is on the east side.
  MAP_SIZE: 12000,

  // Show extra debug info (enemy positions on the chart, etc). true / false
  DEBUG: false,

  /* ---------------- WEATHER ---------------- */
  // Weather is chosen at random when a new deployment starts.

  // Chance (0..1) that the weather is snowy. Otherwise it is clear winter sun.
  SNOW_CHANCE: 0.45,

  // Sea states, from mirror-flat to storm. One is picked at random.
  //  waveHeight: metres, how tall the waves are (they can wash over the periscope)
  //  noiseMask:  how much the sea noise hides YOUR noise from the enemy (0..1)
  //  visualRangeMult: multiplies how far anyone can see
  SEA_STATES: [
    { name: 'Mirror calm', waveHeight: 0.1, noiseMask: 0.00, visualRangeMult: 1.00 },
    { name: 'Calm',        waveHeight: 0.5, noiseMask: 0.10, visualRangeMult: 1.00 },
    { name: 'Moderate',    waveHeight: 1.2, noiseMask: 0.20, visualRangeMult: 0.90 },
    { name: 'Rough',       waveHeight: 2.2, noiseMask: 0.35, visualRangeMult: 0.75 },
    { name: 'Stormy',      waveHeight: 3.5, noiseMask: 0.50, visualRangeMult: 0.55 },
  ],

  // How far you can see things on the surface (metres) in each weather.
  VISUAL_RANGE_CLEAR: 7000,
  VISUAL_RANGE_SNOW: 2500,

  /* ---------------- HMS VENTURER (the player) ---------------- */

  // Starting position (metres) and heading (degrees). The coast is to the east.
  PLAYER_START_X: 1500,
  PLAYER_START_Y: 3500,
  PLAYER_START_HEADING: 60,
  PLAYER_START_DEPTH: 0,          // 0 = start surfaced

  // Speeds in knots for each telegraph setting.
  SPEED_SLOW_KN: 3,
  SPEED_HALF_KN: 6,
  SPEED_FULL_KN: 9,               // submerged full speed (electric motors)
  SPEED_FULL_SURFACED_KN: 13,     // surfaced full speed (diesels)
  SPEED_BACK_KN: 2,

  ACCELERATION_KN_PER_S: 0.6,     // how quickly speed changes (game seconds)
  TURN_RATE_DEG_PER_S: 3.0,       // turning speed at full morale (game seconds)
  DIVE_RATE_M_PER_S: 0.9,         // how fast the boat dives/climbs (game seconds)

  PERISCOPE_DEPTH: 15,            // depth (m) where the periscope can see above the waves
  HIDE_DEPTH: 90,                 // "Hide" order goes this deep
  SAFE_DEPTH_LIMIT: 95,           // below this the hull starts to take damage
  CRUSH_DAMAGE_PER_S: 4,          // hull damage per game second below the safe limit
  SURFACED_BRIDGE_HEIGHT: 5,      // eye height (m) above water when surfaced

  // The periscope can be raised this many metres above the boat's depth.
  // With depth 15 and the periscope fully up, the lens is 2 m above water.
  PERISCOPE_RAISE_M: 17,
  PERISCOPE_RAISE_SPEED: 0.45,    // how fast the joystick raises/lowers (0..1 per second)
  PERISCOPE_TURN_SPEED: 70,       // how fast the joystick turns the periscope (deg/s)
  PERISCOPE_FOV_LOW: 40,          // field of view (deg), low power
  PERISCOPE_FOV_HIGH: 12,         // field of view (deg), high power (zoom)
  UNDERWATER_VISIBLE_M: 6,
  SHIP_VISUAL_SCALE: 2.5,         // ships look this many times bigger than real life in the periscope (1 = realistic, tiny)        // lens deeper than this under water = pitch black

  HULL_MAX: 100,                  // hull strength. 0 = boat is lost.

  /* ---------------- TORPEDOES ---------------- */

  TORPEDO_TUBES: 4,               // bow tubes (Venturer had 4)
  TORPEDOES_TOTAL: 8,             // reloads carried in total, including those in tubes
  TORPEDOES_LOADED_AT_START: 4,   // tubes already loaded when the mission starts
  TORPEDO_LOAD_TIME_S: 18,        // real seconds to load one tube at morale 100
  TORPEDO_SPEED_KN: 45,           // Mk VIII torpedo speed
  TORPEDO_RANGE_M: 4500,          // after this it sinks harmlessly
  TORPEDO_FIRING_ARC: 90,         // can fire +/- this many degrees from the bow
  TORPEDO_HIT_RADIUS_M: 35,       // how close counts as a hit
  TORPEDO_DEPTH_TOLERANCE_M: 20,  // against submarines: depth difference allowed for a hit
  TORPEDO_DAMAGE_MIN: 60,         // damage per hit, a random value between MIN and MAX
  TORPEDO_DAMAGE_MAX: 140,

  /* ---------------- CREW ---------------- */

  MORALE_START: 70,               // 0..100. Higher morale = faster loading, turning, diving
  MORALE_DECAY_PER_MIN: 2,        // morale lost every real minute (boredom, fear, cold)
  MORALE_LOSS_DEPTH_CHARGE: 6,    // morale lost per close depth charge
  MORALE_GAIN_HIT: 15,            // morale gained when we hit an enemy
  MORALE_MIN_SPEED_FACTOR: 0.45,  // at morale 0 the crew works at this fraction of full speed

  RUM_RATIONS: 3,                 // how many times you can give rum
  RUM_MORALE_GAIN: 25,
  RUM_DRUNKENNESS_GAIN: 35,       // drunkenness 0..100
  DRUNKENNESS_DECAY_PER_MIN: 6,   // drunkenness lost every real minute
  DRUNK_SOUND_EVERY_S: 25,        // average real seconds between drunk outbursts at drunkenness 100
  DRUNK_OUTBURST_NOISE: 60,       // how loud an outburst is for enemy ears (0..100)
  QUIET_DRUNK_CHANCE_MULT: 0.35,  // in Quiet mode drunk sailors still slip up, but less often
  QUIET_MORALE_DECAY_MULT: 1.5,   // silent running is tense: morale decays faster

  /* ---------------- OXYGEN & DECOY ---------------- */

  OXYGEN_MAX: 100,
  OXYGEN_USE_PER_MIN: 5,          // percent of oxygen used per real minute submerged
  OXYGEN_REFILL_PER_MIN: 60,      // percent refilled per real minute surfaced
  DECOY_USES: 1,                  // how many times you can release oxygen & oil
  DECOY_OXYGEN_COST: 25,          // oxygen lost when you release the decoy
  DECOY_BELIEVE_CHANCE: 0.7,      // 70% chance the enemy believes you sank
  DECOY_EFFECT_RADIUS_M: 2500,    // a hunting enemy must be this close to see the oil slick

  /* ---------------- NOISE & DETECTION ---------------- */
  // Your noise is added together from these parts (roughly 0..100 each).

  NOISE_ENGINE_STOPPED: 0,
  NOISE_ENGINE_IDLE: 8,           // engines on, telegraph at stop
  NOISE_PER_KNOT: 4,              // extra noise per knot of speed
  NOISE_DIESEL_SURFACED: 30,      // diesels are loud
  NOISE_CREW_NORMAL: 18,          // normal crew chatter
  NOISE_CREW_PER_DRUNKENNESS: 0.25, // extra chatter per point of drunkenness
  NOISE_PERISCOPE_WAKE: 10,       // raised periscope makes a little wake (seen, not heard)
  NOISE_ACTIVE_PING: 100,         // using your own ASDIC ping

  // Enemy hearing: higher = they hear you from further away.
  ENEMY_HEARING_SCALE: 0.5,
  ENEMY_HEARING_THRESHOLD: 20,    // how loud you must be (after distance) to fill their meter
  DEPTH_HIDING_BONUS: 0.6,        // at HIDE_DEPTH you are this much quieter to them (0..1)
  DETECTION_FILL_RATE: 3.0,       // how fast their "suspicion" meter fills
  DETECTION_DECAY_RATE: 6,        // how fast it empties when they hear nothing (per s)
  SURFACED_SPOT_RATE: 45,         // suspicion per second when they can SEE you surfaced
  SURFACED_SUB_SPOT_RANGE_MULT: 0.45, // a low submarine is harder to see than a ship: their sighting range = visual range x this
  PERISCOPE_SPOT_RANGE: 900,      // closer than this they may spot your raised periscope
  PERISCOPE_SPOT_RATE: 12,
  HARBOUR_DETECT_RADIUS: 1800,    // entering this close to the harbour = detected at once

  SEARCH_TIME_S: 120,             // real seconds the enemy searches before giving up
  HUNT_LOST_CONTACT_S: 25,        // real seconds without contact before they switch to searching

  /* ---------------- U-864 ---------------- */

  U864_SPEED_SURFACED_KN: 10,
  U864_SPEED_SUBMERGED_KN: 6,
  U864_DIVE_DELAY_S: 15,          // real seconds after leaving the minefield before diving
  U864_TRANSIT_DEPTH: 40,         // depth when travelling submerged
  U864_NOISE_SURFACED: 80,        // diesels
  U864_NOISE_SUBMERGED: 35,       // its faulty engine misfires: louder than it should be
  U864_HULL: 100,
  U864_TORPEDOES: 4,
  U864_CAN_FIRE: true,            // can U-864 shoot torpedoes at you when it hunts you?
  U864_FIRE_RANGE_M: 1400,
  U864_FIRE_COOLDOWN_S: 40,
  U864_LOOKOUT_RANGE_MULT: 0.8,   // U-864's low bridge sees less far than a destroyer (x this)
  U864_REPAIR_SPEED_KN: 4,        // speed when limping home damaged

  /* ---------------- DESTROYERS ---------------- */

  DESTROYER_COUNT: 2,
  DESTROYER_PATROL_SPEED_KN: 6,
  DESTROYER_HUNT_SPEED_KN: 18,
  CONTACT_MIN_ERROR_M: 140,       // even with a firm contact the enemy only knows your position to within this many metres
  DESTROYER_NOISE: 85,
  DESTROYER_HULL: 100,
  DESTROYER_PING_EVERY_S: 6,      // ASDIC ping interval while hunting (real seconds)
  DESTROYER_ASDIC_RANGE_M: 1800,  // their active sonar range
  DESTROYER_GUN_RANGE_M: 5000,
  DESTROYER_GUN_EVERY_S: 3.5,     // seconds between salvoes
  DESTROYER_GUN_HIT_CHANCE: 0.25,
  DESTROYER_GUN_DAMAGE: 12,

  DEPTH_CHARGE_PATTERN: 5,        // charges per attack
  DEPTH_CHARGE_COOLDOWN_S: 18,    // real seconds between attacks per destroyer
  DEPTH_CHARGE_SINK_SPEED: 3.5,   // m/s (game)
  DEPTH_CHARGE_LETHAL_RADIUS: 70, // metres; closer = more damage
  DEPTH_CHARGE_MAX_DAMAGE: 28,
  DEPTH_CHARGE_DEPTH_ERROR: 35,   // how badly they guess your depth (more when you hide deep)

  /* ---------------- MINES ---------------- */

  MINE_SPACING_M: 230,            // smaller = more mines
  MINE_TRIGGER_RADIUS_M: 30,
  MINE_DEPTH_TOLERANCE_M: 18,     // depth difference that still triggers the mine
  MINE_DAMAGE_MIN: 55,
  MINE_DAMAGE_MAX: 90,
  MINE_CHANNEL_WIDTH_M: 170,      // safe distance either side of the secret channel
  PING_RANGE_M: 1500,             // your own ASDIC ping reveals mines/contacts this far
  PING_COOLDOWN_S: 8,

  /* ---------------- FISHERMEN ---------------- */

  FISHING_BOAT_EVERY_S: 200,      // average real seconds between new fishing boats
  FISHING_BOAT_SPEED_KN: 5,
  FISHING_BOAT_NOISE: 45,

  /* ---------------- YOUR SONAR / HYDROPHONES ---------------- */

  SONAR_DETECT_THRESHOLD: 9,      // lower = you hear things further away
  SONAR_OWN_NOISE_PENALTY: 0.12,  // your own speed deafens your hydrophones
  SONAR_MAX_RANGE_M: 9000,
  SONAR_IDENTIFIED_TRACK_S: 90,   // after you SEE a ship, sonar keeps it labelled this long
  HYDROPHONE_BEAM_WIDTH: 50,      // degrees; listening is loudest in this cone around the periscope bearing

  /* ---------------- RETURN FROM DEPLOYMENT ---------------- */

  RETURN_MIN_ENEMY_DIST_M: 2500,  // no enemy ship closer than this
  RETURN_MIN_HARBOUR_DIST_M: 4000,// and this far from the harbour

  /* ---------------- CONTROLS ---------------- */

  GYRO_SENSITIVITY: 1.0,          // how much the view turns when you turn the phone
  GYRO_INVERT_X: false,           // flip left/right gyro direction
  GYRO_INVERT_Y: false,           // flip up/down gyro direction

  /* ---------------- SOUND VOLUMES (0..1) ---------------- */
  // File names are in js/audio.js. Volumes here are the overall mix.
  VOLUME_MASTER: 0.9,
  VOLUME_AMBIENT: 0.55,
  VOLUME_CREW: 0.5,
  VOLUME_ENGINE: 0.45,
  VOLUME_EFFECTS: 0.9,
  VOLUME_HYDROPHONE: 1.0,
  LISTEN_DUCK: 0.12,              // while listening on hydrophones, other sounds drop to this level
};

// Handy conversions used everywhere. Do not change.
const KN = 0.514444;               // knots -> metres per second
const DEG = Math.PI / 180;
