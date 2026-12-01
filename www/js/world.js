/* =====================================================================
   THE MAP  (world.js)
   ---------------------------------------------------------------------
   The map is seen from above. x grows to the EAST, y grows to the NORTH.
   0,0 is the south-west corner. The Norwegian coast is on the east side,
   with a fjord leading to the harbour (Bergen in real history).

   You can move the coast, islands, harbour and the secret mine channel
   here. Coordinates are in metres.
   ===================================================================== */

const MAP = {
  // Land areas: each is a list of [x, y] corner points.
  land: [
    // Mainland south of the fjord
    [[12000, 0], [10300, 0], [9950, 1400], [10150, 2600], [9900, 3900], [10100, 4800], [9800, 5650], [12000, 5650]],
    // Mainland north of the fjord
    [[12000, 6350], [9850, 6350], [10050, 7300], [9750, 8600], [10000, 10200], [9700, 12000], [12000, 12000]],
    // Small island in the north-west (Fedje)
    [[8350, 9600], [8700, 9450], [8900, 9750], [8650, 10050], [8300, 9900]],
    // Rocky islet south of the approach
    [[8700, 2700], [9050, 2600], [9200, 2950], [8850, 3150]],
    // Skerries north of the fjord mouth
    [[9200, 7600], [9450, 7550], [9500, 7800], [9250, 7850]],
  ],

  // Land height used for the mountains you see in the periscope (metres).
  LAND_HEIGHT: 260,

  // The harbour where U-864 starts (inside the fjord).
  harbour: { x: 11300, y: 6000 },

  // The secret safe channel through the minefield (U-864 follows it).
  // From the harbour out to sea. There are no mines along this line.
  channel: [[11300, 6000], [9700, 6000], [8900, 6550], [8200, 6100], [7400, 6700]],

  // The minefield fills this rectangle (except the channel and land).
  minefield: { x1: 7600, y1: 4100, x2: 9800, y2: 8000 },

  // Where U-864 goes after the channel: out to the open sea (north-west).
  u864Route: [[6200, 7900], [4500, 9600], [2500, 11000], [-400, 12400]],

  // Destroyer patrol stations near the harbour mouth.
  destroyerStations: [{ x: 9200, y: 5300 }, { x: 9150, y: 7000 }],
  STATION_PATROL_RADIUS: 380,
};

/* ---------- geometry helpers ---------- */
const G = {
  dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
  // Bearing from a to b in degrees (0 = north, clockwise)
  bearing(ax, ay, bx, by) { return (Math.atan2(bx - ax, by - ay) / DEG + 360) % 360; },
  // Signed smallest difference b - a in degrees (-180..180)
  angDiff(a, b) { let d = ((b - a) % 360 + 540) % 360 - 180; return d; },
  norm(a) { return (a % 360 + 360) % 360; },
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  rand(a, b) { return a + Math.random() * (b - a); },
  pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  },
  isLand(x, y) {
    for (const p of MAP.land) if (G.pointInPoly(x, y, p)) return true;
    return false;
  },
  // Distance from point to a line segment
  segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = G.clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  },
  distToPath(x, y, path) {
    let m = Infinity;
    for (let i = 0; i < path.length - 1; i++) m = Math.min(m, G.segDist(x, y, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]));
    return m;
  },
  // Simple seeded random so a saved game rebuilds the same minefield
  seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; },
};

// Builds the list of mines. Same seed = same minefield.
function buildMines(seed) {
  const rnd = G.seeded(seed);
  const mines = [];
  const f = MAP.minefield, s = CONFIG.MINE_SPACING_M;
  for (let x = f.x1; x <= f.x2; x += s) {
    for (let y = f.y1; y <= f.y2; y += s) {
      const mx = x + (rnd() - 0.5) * s * 0.8, my = y + (rnd() - 0.5) * s * 0.8;
      if (G.isLand(mx, my)) continue;
      if (G.distToPath(mx, my, MAP.channel) < CONFIG.MINE_CHANNEL_WIDTH_M) continue;
      // Keep the destroyers' patrol circles clear
      if (MAP.destroyerStations.some(st => G.dist(mx, my, st.x, st.y) < MAP.STATION_PATROL_RADIUS + 120)) continue;
      mines.push({ x: mx, y: my, depth: 5 + rnd() * 90, alive: true, known: false });
    }
  }
  return mines;
}
