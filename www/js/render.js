/* =====================================================================
   DRAWING  (render.js)
   ---------------------------------------------------------------------
   Draws the periscope view, the sonar screen and the chart.
   Style: 90s cel-shaded military anime. Flat colour areas with hard
   shadow edges, dark outlines, a serious and slightly dark palette.
   Colours are collected in PALETTE so they are easy to change.
   ===================================================================== */

const PALETTE = {
  // Clear winter sun (low Norwegian February sun)
  clearSkyTop: '#142a44', clearSkyMid: '#2f5272', clearSkyHorizon: '#c9a46e',
  sunCore: '#fff2c8', sunGlow: 'rgba(255,190,110,0.35)',
  // Snow
  snowSkyTop: '#2a3038', snowSkyHorizon: '#7d8590',
  seaNearClear: '#08131f', seaFarClear: '#22384c',
  seaNearSnow: '#0c1218', seaFarSnow: '#3d4650',
  waveLine: 'rgba(180,205,225,0.18)', foam: 'rgba(235,240,245,0.75)',
  landDark: '#1b2229', landMid: '#2c3742', landSnow: '#b9c3cf', landSnowShadow: '#8693a3',
  hullMid: '#56606a', hullDark: '#2d343b', hullLight: '#8a949e', outline: '#0a0c0f',
  uboatMid: '#4b5258', uboatDark: '#25292d',
  fishingHull: '#5a3e2b', fishingCabin: '#c9c0a8',
  reticle: 'rgba(10,14,12,0.85)',
  underwaterTop: '#1b4a4a', underwaterBottom: '#020707',
  sonarGreen: '#6dff9e', sonarDim: 'rgba(109,255,158,0.25)', sonarBg: '#04100a',
  chartSea: '#0f2233', chartLand: '#3b3a2c', chartGrid: 'rgba(160,190,210,0.12)',
};

// Where the sun is in the sky (true bearing and height in degrees). Feb noon at 60°N.
const SUN_BEARING = 195, SUN_ELEVATION = 9;

const R = {
  particles: [],
  clouds: null,

  /* ------------- PERISCOPE VIEW ------------- */
  drawPeriscope(ctx, W, H, t) {
    const p = P(), C = CONFIG;
    const cx = W / 2, cy = H / 2;
    const rad = Math.min(W * 0.48, H * 0.47);
    const fov = p.zoom ? C.PERISCOPE_FOV_HIGH : C.PERISCOPE_FOV_LOW;
    const pxPerDeg = (2 * rad) / fov;
    const focal = rad / Math.tan(fov / 2 * DEG);
    const vb = viewBearing();
    const eye = eyeElevation();
    const sea = seaState();
    const snow = S.weather.snow;

    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    // screen shake
    const sh = UI.shakeAmt * 14; ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.clip();

    if (eye <= -C.UNDERWATER_VISIBLE_M) {
      // Pitch black under water. Just a faint grain so the lens does not look broken.
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      this.grain(ctx, cx, cy, rad, 0.035);
    } else if (eye <= 0) {
      this.drawUnderwater(ctx, cx, cy, rad, eye, t, snow);
    } else {
      // Waves make the view bob up and down (more at periscope height than from the bridge)
      const bobAmp = sea.waveHeight * (isSurfaced() ? 0.35 : 1) * rad * 0.035;
      const bob = Math.sin(t * 0.9) * bobAmp + Math.sin(t * 1.7 + 1) * bobAmp * 0.4;
      const roll = Math.sin(t * 0.6) * sea.waveHeight * 0.006;
      const horizonY = cy + bob;
      ctx.translate(cx, horizonY); ctx.rotate(roll); ctx.translate(-cx, -horizonY);

      this.drawSky(ctx, cx, cy, rad, horizonY, vb, pxPerDeg, snow, t);
      this.drawLand(ctx, cx, rad, horizonY, vb, pxPerDeg, focal, snow);
      this.drawSea(ctx, cx, cy, rad, horizonY, vb, pxPerDeg, snow, t, sea);
      this.drawShips(ctx, cx, rad, horizonY, vb, pxPerDeg, focal, eye, t);
      this.drawEffects(ctx, cx, rad, horizonY, vb, pxPerDeg, focal, eye, t);
      this.drawWash(ctx, cx, cy, rad, eye, t, sea);
      if (snow) this.drawSnow(ctx, cx, cy, rad, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // damage flash
    if (UI.flash > 0) { ctx.fillStyle = `rgba(200,30,20,${UI.flash * 0.35})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();

    this.drawReticle(ctx, cx, cy, rad, vb, pxPerDeg, eye > 0);
    this.drawEyepiece(ctx, W, H, cx, cy, rad);
  },

  grain(ctx, cx, cy, rad, alpha) {
    ctx.fillStyle = `rgba(120,140,130,${alpha})`;
    for (let i = 0; i < 60; i++) ctx.fillRect(cx + (Math.random() - 0.5) * 2 * rad, cy + (Math.random() - 0.5) * 2 * rad, 1.5, 1.5);
  },

  drawUnderwater(ctx, cx, cy, rad, eye, t, snow) {
    // Closer to the surface = more light. Snowy sky = less light.
    const light = G.clamp(1 + eye / CONFIG.UNDERWATER_VISIBLE_M, 0, 1) * (snow ? 0.6 : 1);
    const g = ctx.createLinearGradient(0, cy - rad, 0, cy + rad);
    g.addColorStop(0, PALETTE.underwaterTop); g.addColorStop(1, PALETTE.underwaterBottom);
    ctx.fillStyle = g; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    // light shafts
    ctx.globalAlpha = 0.25 * light;
    ctx.fillStyle = '#9fd6c8';
    for (let i = 0; i < 5; i++) {
      const x = cx - rad + ((i * 173 + t * 12) % (rad * 2));
      ctx.beginPath(); ctx.moveTo(x, cy - rad); ctx.lineTo(x + 30, cy - rad); ctx.lineTo(x - 40, cy + rad); ctx.lineTo(x - 70, cy + rad); ctx.fill();
    }
    // surface ripples seen from below
    ctx.globalAlpha = 0.5 * light;
    ctx.strokeStyle = '#cfeee6'; ctx.lineWidth = 2;
    const sy = cy - rad * 0.2 + eye * rad * 0.12;
    ctx.beginPath();
    for (let x = cx - rad; x <= cx + rad; x += 8) ctx.lineTo(x, sy + Math.sin(x * 0.05 + t * 3) * 6);
    ctx.stroke();
    // bubbles
    ctx.fillStyle = '#d8fff4';
    for (let i = 0; i < 14; i++) {
      const bx = cx + Math.sin(i * 12.9) * rad * 0.8, by = cy + rad - ((t * 40 + i * 57) % (rad * 2));
      ctx.beginPath(); ctx.arc(bx + Math.sin(t * 2 + i) * 4, by, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1 - light;
    ctx.fillStyle = '#000'; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    ctx.globalAlpha = 1;
  },

  drawSky(ctx, cx, cy, rad, hy, vb, ppd, snow, t) {
    const g = ctx.createLinearGradient(0, hy - rad * 1.2, 0, hy);
    if (snow) { g.addColorStop(0, PALETTE.snowSkyTop); g.addColorStop(1, PALETTE.snowSkyHorizon); }
    else { g.addColorStop(0, PALETTE.clearSkyTop); g.addColorStop(0.65, PALETTE.clearSkyMid); g.addColorStop(1, PALETTE.clearSkyHorizon); }
    ctx.fillStyle = g; ctx.fillRect(cx - rad - 50, hy - rad * 2.5, rad * 2 + 100, rad * 2.5 + 2);

    if (!snow) {
      // Sun with flat cel-style glow rings
      const sx = cx + G.angDiff(vb, SUN_BEARING) * ppd, sy = hy - SUN_ELEVATION * ppd;
      if (Math.abs(sx - cx) < rad * 3) {
        const r0 = Math.max(6, 0.55 * ppd);
        ctx.fillStyle = 'rgba(255,200,130,0.12)'; ctx.beginPath(); ctx.arc(sx, sy, r0 * 7, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,210,150,0.18)'; ctx.beginPath(); ctx.arc(sx, sy, r0 * 3.5, 0, 7); ctx.fill();
        ctx.fillStyle = PALETTE.sunCore; ctx.beginPath(); ctx.arc(sx, sy, r0, 0, 7); ctx.fill();
      }
    }
    // Clouds: flat shapes with a darker underside (cel shading)
    if (!this.clouds) {
      const rnd = G.seeded(S.seed + 7); this.clouds = [];
      for (let i = 0; i < 26; i++) this.clouds.push({ b: rnd() * 360, e: 2 + rnd() * 14, w: 6 + rnd() * 18, h: 1 + rnd() * 2.5 });
    }
    for (const c of this.clouds) {
      const x = cx + G.angDiff(vb, c.b + t * 0.05) * ppd;
      if (Math.abs(x - cx) > rad + c.w * ppd) continue;
      const y = hy - c.e * ppd, w = c.w * ppd, h = c.h * ppd;
      ctx.fillStyle = snow ? 'rgba(70,76,86,0.85)' : 'rgba(120,130,150,0.55)';
      this.blob(ctx, x, y, w, h);
      ctx.fillStyle = snow ? 'rgba(150,156,166,0.6)' : 'rgba(235,215,190,0.55)';
      this.blob(ctx, x - w * 0.05, y - h * 0.35, w * 0.8, h * 0.55);
    }
  },

  blob(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.25, y + h * 0.1, w * 0.3, h * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.22, y - h * 0.15, w * 0.28, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  },

  // Mountains of the Norwegian coast: we "look" along each screen column and find land.
  drawLand(ctx, cx, rad, hy, vb, ppd, focal, snow) {
    const p = P();
    const vr = visualRange();
    const maxRange = Math.min(16000, vr * 2.2);
    const cols = [];
    const step = 4;
    for (let x = cx - rad; x <= cx + rad + step; x += step) {
      const a = (vb + (x - cx) / ppd) * DEG;
      const sx = Math.sin(a), sy = Math.cos(a);
      let d = 0, hit = 0;
      for (d = 100; d < maxRange; d += d < 2000 ? 60 : 150) {
        if (G.isLand(p.x + sx * d, p.y + sy * d)) { hit = d; break; }
      }
      if (!hit) { cols.push(null); continue; }
      // mountain shape: smooth noise from the world position
      const wx = p.x + sx * hit, wy = p.y + sy * hit;
      const n = 0.55 + 0.25 * Math.sin(wx * 0.0021 + wy * 0.0013) + 0.2 * Math.sin(wx * 0.0057 - wy * 0.0041);
      const hgt = MAP.LAND_HEIGHT * n;
      cols.push({ x, d: hit, top: hy - hgt * focal / hit, fog: G.clamp((hit - vr * 0.5) / (vr * 1.7), 0, 0.92) });
    }
    // draw as filled shapes, run by run
    let run = [];
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      const fog = run.reduce((s, c) => s + c.fog, 0) / run.length;
      ctx.beginPath(); ctx.moveTo(run[0].x, hy + 2);
      run.forEach(c => ctx.lineTo(c.x, c.top));
      ctx.lineTo(run[run.length - 1].x, hy + 2); ctx.closePath();
      ctx.fillStyle = PALETTE.landMid; ctx.fill();
      // snow caps: upper part of each peak, hard edge
      ctx.save(); ctx.clip();
      ctx.beginPath(); ctx.moveTo(run[0].x, hy);
      run.forEach(c => ctx.lineTo(c.x, c.top + (hy - c.top) * 0.42));
      ctx.lineTo(run[run.length - 1].x, hy - 1000); ctx.lineTo(run[0].x, hy - 1000); ctx.closePath();
      ctx.fillStyle = PALETTE.landSnow; ctx.fill();
      // shadow side (cel shading): right side of every slope going down
      ctx.fillStyle = PALETTE.landSnowShadow;
      for (let i = 1; i < run.length; i++) if (run[i].top > run[i - 1].top) ctx.fillRect(run[i].x - step, run[i - 1].top, step, (hy - run[i - 1].top) * 0.45);
      ctx.fillStyle = PALETTE.landDark; ctx.fillRect(run[0].x - 4, hy - (hy - run[0].top) * 0.2, run[run.length - 1].x - run[0].x + 8, 1000);
      ctx.restore();
      ctx.strokeStyle = PALETTE.outline; ctx.lineWidth = 1.5;
      ctx.beginPath(); run.forEach((c, i) => i ? ctx.lineTo(c.x, c.top) : ctx.moveTo(c.x, c.top)); ctx.stroke();
      // haze/snowfall in front of distant land
      const hz = snow ? PALETTE.snowSkyHorizon : PALETTE.clearSkyHorizon;
      ctx.globalAlpha = fog; ctx.fillStyle = hz;
      ctx.beginPath(); ctx.moveTo(run[0].x, hy + 2); run.forEach(c => ctx.lineTo(c.x, c.top - 1)); ctx.lineTo(run[run.length - 1].x, hy + 2); ctx.fill();
      ctx.globalAlpha = 1;
      run = [];
    };
    for (const c of cols) { if (c) run.push(c); else flush(); }
    flush();
  },

  drawSea(ctx, cx, cy, rad, hy, vb, ppd, snow, t, sea) {
    const g = ctx.createLinearGradient(0, hy, 0, hy + rad * 1.3);
    g.addColorStop(0, snow ? PALETTE.seaFarSnow : PALETTE.seaFarClear);
    g.addColorStop(1, snow ? PALETTE.seaNearSnow : PALETTE.seaNearClear);
    ctx.fillStyle = g; ctx.fillRect(cx - rad - 50, hy, rad * 2 + 100, rad * 2.5);
    // sun glitter on the water
    if (!snow) {
      const sx = cx + G.angDiff(vb, SUN_BEARING) * ppd;
      ctx.fillStyle = 'rgba(255,215,160,0.28)';
      for (let i = 0; i < 18; i++) {
        const y = hy + 3 + i * i * 1.3; const w = (8 + i * 3) * (0.6 + 0.4 * Math.sin(t * 3 + i));
        ctx.fillRect(sx - w / 2 + Math.sin(t * 2 + i * 3) * 6, y, w, 1.5 + i * 0.15);
      }
    }
    // wave lines with perspective, they slide when the periscope turns
    const rough = sea.waveHeight;
    ctx.strokeStyle = PALETTE.waveLine; ctx.lineWidth = 1.2;
    for (let i = 1; i < 22; i++) {
      const y = hy + i * i * 0.9 + Math.sin(t * 1.2 + i) * rough * i * 0.12;
      if (y > cy + rad) break;
      const spacing = 30 + i * 9, len = (6 + i * 2.5) * (0.6 + rough * 0.3);
      const off = ((vb * ppd * (0.2 + i * 0.03) + t * (8 + i)) % spacing + spacing) % spacing;
      ctx.beginPath();
      for (let x = cx - rad - spacing + off; x < cx + rad; x += spacing) {
        const j = Math.sin(x * 0.13 + i * 7) * 6;
        ctx.moveTo(x + j, y); ctx.quadraticCurveTo(x + j + len / 2, y - 1 - rough * 0.8, x + j + len, y);
      }
      ctx.stroke();
      // white caps in rough weather
      if (rough > 1.5 && i % 2 === 0) {
        ctx.fillStyle = PALETTE.foam;
        for (let x = cx - rad + off * 1.7; x < cx + rad; x += spacing * 2.3) {
          if (Math.sin(x * 0.7 + i + Math.floor(t * 0.7)) > 0.6) ctx.fillRect(x, y - 1, len * 0.6, 1.5 + i * 0.1);
        }
      }
    }
  },

  /* ----- ship silhouettes (metres; x along hull from stern 0 to bow L, y up from waterline) ----- */
  SHAPES: {
    u864: {
      L: 87,
      hull: [[0, 0.6], [6, 2.2], [70, 2.6], [83, 2.4], [87, 1.2], [86, 0], [2, 0]],
      parts: [
        { pts: [[38, 2.4], [39, 6.2], [47, 6.6], [49, 5.4], [50, 2.4]], fill: 'uboatMid' },        // conning tower
        { pts: [[42, 6.4], [42.4, 9.5], [43, 9.5], [43.2, 6.4]], fill: 'uboatDark' },             // periscope standards
        { pts: [[55, 2.5], [55.4, 3.6], [59, 3.7], [59, 3.3], [56, 3.2], [56, 2.5]], fill: 'uboatDark' }, // deck gun
        { line: [[0, 2.2], [40, 6.2]] }, { line: [[48, 6.5], [87, 2.0]] },                         // jumping wires
      ],
      mid: 'uboatMid', dark: 'uboatDark',
    },
    destroyer: {
      L: 120,
      hull: [[0, 1], [0, 5], [60, 5.5], [100, 7], [120, 8], [118, 3], [112, 0], [3, 0]],
      parts: [
        { pts: [[78, 7], [78, 13], [86, 13.5], [92, 12], [92, 7]], fill: 'hullMid' },          // bridge
        { pts: [[84, 13.4], [84.6, 26], [85.4, 26], [86, 13.4]], fill: 'hullDark' },          // foremast
        { pts: [[60, 6], [61, 16], [67, 16], [67, 6]], fill: 'hullDark' },                     // funnel 1
        { pts: [[45, 6], [46, 15], [52, 15], [52, 6]], fill: 'hullDark' },                     // funnel 2
        { pts: [[30, 6], [30, 10], [40, 10], [40, 6]], fill: 'hullMid' },                      // after deckhouse
        { pts: [[98, 7.5], [99, 9.5], [106, 10], [106, 8.5], [110, 8.6], [110, 8], [104, 7.5]], fill: 'hullDark' },  // forward gun
        { pts: [[12, 5.4], [12, 7.8], [19, 8.2], [19, 7], [23, 7], [23, 6.6], [19, 5.4]], fill: 'hullDark' },      // aft gun (points aft)
        { pts: [[35, 10], [35.5, 20], [36.2, 20], [36.8, 10]], fill: 'hullDark' },             // mainmast
      ],
      mid: 'hullMid', dark: 'hullDark',
    },
    fishing: {
      L: 20,
      hull: [[0, 1.5], [0, 2.5], [17, 2.6], [20, 3.6], [19, 1], [16, 0], [2, 0]],
      parts: [
        { pts: [[4, 2.5], [4, 5.5], [9, 5.5], [9, 2.5]], fill: 'fishingCabin' },
        { pts: [[12, 2.6], [12.3, 11], [12.7, 11], [12.9, 2.6]], fill: 'hullDark' },
      ],
      mid: 'fishingHull', dark: 'hullDark',
    },
  },

  drawShips(ctx, cx, rad, hy, vb, ppd, focal, eye, t) {
    const p = P(), vr = visualRange();
    const list = S.enemies.filter(e => e.alive && (e.depth < 4 || e.sinking))
      .map(e => ({ e, d: G.dist(p.x, p.y, e.x, e.y), b: G.bearing(p.x, p.y, e.x, e.y) }))
      .filter(o => o.d < vr && o.d > 15).sort((a, b) => b.d - a.d);
    for (const o of list) {
      const rel = G.angDiff(vb, o.b);
      const sx = cx + rel * ppd;
      const ppm = focal / o.d * CONFIG.SHIP_VISUAL_SCALE;
      const shape = this.SHAPES[o.e.type];
      if (Math.abs(sx - cx) > rad + shape.L * ppm) continue;
      const aspect = G.angDiff(o.b, o.e.heading);
      const fore = Math.max(0.2, Math.abs(Math.sin(aspect * DEG)));
      const dir = Math.sin(aspect * DEG) >= 0 ? 1 : -1;
      const wl = hy + focal * Math.max(eye, 0.3) / o.d;  // waterline a little below the horizon
      const fog = G.clamp((o.d - vr * 0.45) / (vr * 0.55), 0, 0.85);
      this.drawShip(ctx, o.e, shape, sx, wl, ppm, fore, dir, fog, t);
    }
  },

  drawShip(ctx, e, sh, sx, wl, ppm, fore, dir, fog, t) {
    const sink = e.sinking || 0;
    ctx.save();
    ctx.translate(sx, wl + sink * 14 * ppm);
    ctx.rotate(-dir * sink * 0.45);
    const L = sh.L;
    const X = (x) => (x - L / 2) * ppm * fore * dir;
    const Y = (y) => -y * ppm;
    const poly = (pts) => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1]))); ctx.closePath(); };
    ctx.lineWidth = Math.max(1, ppm * 0.4); ctx.strokeStyle = PALETTE.outline; ctx.lineJoin = 'round';
    // clip below waterline when sinking
    ctx.beginPath(); ctx.rect(-5000, -5000, 10000, 5000 + 1 - sink * 14 * ppm * 0); ctx.clip();
    // parts behind hull first
    for (const part of sh.parts) {
      if (part.line) { ctx.beginPath(); ctx.moveTo(X(part.line[0][0]), Y(part.line[0][1])); ctx.lineTo(X(part.line[1][0]), Y(part.line[1][1])); ctx.lineWidth = Math.max(0.6, ppm * 0.15); ctx.stroke(); ctx.lineWidth = Math.max(1, ppm * 0.4); continue; }
      poly(part.pts); ctx.fillStyle = PALETTE[part.fill]; ctx.fill(); ctx.stroke();
    }
    // hull: two-tone cel shading (lit upper band, dark lower band)
    poly(sh.hull); ctx.fillStyle = PALETTE[sh.mid]; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = PALETTE[sh.dark]; ctx.fillRect(-5000, Y(1.2), 10000, 5000);
    ctx.fillStyle = 'rgba(255,240,220,0.18)'; ctx.fillRect(-5000, Y(6), 10000, ppm * 0.9);
    ctx.restore();
    poly(sh.hull); ctx.stroke();
    // muzzle flash
    if (e.muzzleT && S.time - e.muzzleT < 0.25) {
      ctx.fillStyle = '#ffd36b';
      const fx = X(103), fy = Y(9);
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = (i % 2 ? 2 : 6) * ppm; ctx.lineTo(fx + Math.cos(a) * r, fy + Math.sin(a) * r); } ctx.fill();
    }
    // fire and smoke when sinking
    if (sink > 0) {
      for (let i = 0; i < 6; i++) {
        const fx = X(L * (0.3 + i * 0.08)), fy = Y(4) - Math.abs(Math.sin(t * 4 + i)) * 6 * ppm;
        ctx.fillStyle = i % 2 ? '#ff8a2a' : '#ffd36b';
        ctx.beginPath(); ctx.moveTo(fx - 3 * ppm, Y(3)); ctx.lineTo(fx, fy - 4 * ppm); ctx.lineTo(fx + 3 * ppm, Y(3)); ctx.fill();
      }
      ctx.fillStyle = 'rgba(20,20,22,0.6)';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(X(L * 0.45) + i * 6 * ppm * dir, Y(12 + i * 7) - t % 3, (4 + i * 2.5) * ppm, 0, 7); ctx.fill(); }
    }
    // weather haze
    if (fog > 0) {
      ctx.globalAlpha = fog; ctx.fillStyle = S.weather.snow ? PALETTE.snowSkyHorizon : '#6f7f8c';
      poly(sh.hull); ctx.fill(); sh.parts.forEach(pt => { if (pt.pts) { poly(pt.pts); ctx.fill(); } });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // bow wave
    if (!sink && e.speed > 4) {
      ctx.fillStyle = PALETTE.foam;
      const bx = sx + (L / 2) * ppm * fore * dir;
      ctx.beginPath(); ctx.ellipse(bx, wl, Math.max(2, 4 * ppm), Math.max(1, ppm * 1.2), 0, 0, 7); ctx.fill();
    }
  },

  drawEffects(ctx, cx, rad, hy, vb, ppd, focal, eye, t) {
    const p = P(), vr = visualRange();
    for (const fx of UI.effects) {
      const age = S.time - fx.t;
      const d = Math.max(30, G.dist(p.x, p.y, fx.x, fx.y));
      if (d > vr) continue;
      const sx = cx + G.angDiff(vb, G.bearing(p.x, p.y, fx.x, fx.y)) * ppd;
      if (Math.abs(sx - cx) > rad * 1.3) continue;
      const ppm = focal / d * CONFIG.SHIP_VISUAL_SCALE, wl = hy + focal * Math.max(eye, 0.3) / d;
      const big = fx.type === 'torpedo' ? 70 : fx.type === 'mine' ? 50 : fx.type === 'splash' ? 18 : 35;
      const life = fx.type === 'splash' ? 2 : 4;
      if (age > life) continue;
      const k = age / life;
      const h = big * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2) * (1 - Math.max(0, k - 0.6) * 2.5) * ppm;
      const w = big * 0.35 * ppm * (1 + k);
      // white water column (cel: two tones)
      ctx.fillStyle = 'rgba(230,238,245,0.95)';
      ctx.beginPath(); ctx.moveTo(sx - w, wl); ctx.quadraticCurveTo(sx - w * 0.6, wl - h * 0.7, sx - w * 0.2, wl - h); ctx.quadraticCurveTo(sx, wl - h * 1.1, sx + w * 0.25, wl - h);
      ctx.quadraticCurveTo(sx + w * 0.6, wl - h * 0.7, sx + w, wl); ctx.fill();
      ctx.fillStyle = 'rgba(150,170,185,0.9)';
      ctx.beginPath(); ctx.moveTo(sx, wl); ctx.quadraticCurveTo(sx + w * 0.4, wl - h * 0.6, sx + w * 0.15, wl - h * 0.95); ctx.quadraticCurveTo(sx + w * 0.7, wl - h * 0.5, sx + w, wl); ctx.fill();
      // anime flash + speed lines for torpedo hits
      if ((fx.type === 'torpedo' || fx.type === 'mine') && age < 0.6) {
        ctx.fillStyle = `rgba(255,220,140,${0.8 - age})`;
        ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = (i % 2 ? 10 : 30) * ppm * (1 + age * 2); ctx.lineTo(sx + Math.cos(a) * r, wl - 8 * ppm + Math.sin(a) * r); } ctx.fill();
        ctx.strokeStyle = `rgba(255,240,210,${0.6 - age})`; ctx.lineWidth = 1;
        for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * rad * 0.15, wl + Math.sin(a) * rad * 0.15); ctx.lineTo(sx + Math.cos(a) * rad * 1.2, wl + Math.sin(a) * rad * 1.2); ctx.stroke(); }
      }
    }
    // own torpedo wakes running near the surface
    ctx.fillStyle = 'rgba(230,240,245,0.7)';
    for (const tp of S.torpedoes) {
      if (tp.depth > 20) continue;
      const d = G.dist(p.x, p.y, tp.x, tp.y); if (d < 40 || d > vr) continue;
      const sx = cx + G.angDiff(vb, G.bearing(p.x, p.y, tp.x, tp.y)) * ppd;
      if (Math.abs(sx - cx) > rad) continue;
      const wl = hy + focal * Math.max(eye, 0.3) / d;
      ctx.fillRect(sx - 2, wl, 4, Math.max(1, 2 * focal / d));
    }
  },

  // Waves washing over the periscope lens in rough weather
  drawWash(ctx, cx, cy, rad, eye, t, sea) {
    if (isSurfaced()) return;
    const wave = sea.waveHeight * (0.5 + 0.5 * Math.sin(t * 0.9)) + sea.waveHeight * 0.3 * Math.sin(t * 2.3);
    const cover = G.clamp((wave - eye + 0.4) / 1.2, 0, 1);
    if (cover <= 0) return;
    const top = cy + rad - cover * rad * 2.2;
    ctx.fillStyle = 'rgba(20,60,64,0.88)';
    ctx.beginPath(); ctx.moveTo(cx - rad, cy + rad);
    for (let x = cx - rad; x <= cx + rad; x += 10) ctx.lineTo(x, top + Math.sin(x * 0.04 + t * 5) * 10);
    ctx.lineTo(cx + rad, cy + rad); ctx.fill();
    ctx.strokeStyle = PALETTE.foam; ctx.lineWidth = 3;
    ctx.beginPath(); for (let x = cx - rad; x <= cx + rad; x += 10) ctx.lineTo(x, top + Math.sin(x * 0.04 + t * 5) * 10); ctx.stroke();
  },

  drawSnow(ctx, cx, cy, rad, t) {
    if (this.particles.length < 140) for (let i = 0; i < 140; i++) this.particles.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 2.2, v: 0.04 + Math.random() * 0.08 });
    ctx.fillStyle = 'rgba(235,240,248,0.85)';
    const drift = viewBearing() / 60;
    for (const f of this.particles) {
      f.y += f.v * 0.016; if (f.y > 1) f.y -= 1;
      const x = cx - rad + (((f.x + Math.sin(t * 0.7 + f.s) * 0.02 - drift * f.s * 0.1) % 1 + 1) % 1) * rad * 2;
      ctx.beginPath(); ctx.arc(x, cy - rad + f.y * rad * 2, f.s, 0, 7); ctx.fill();
    }
  },

  drawReticle(ctx, cx, cy, rad, vb, ppd, above) {
    // lens vignette
    const g = ctx.createRadialGradient(cx, cy, rad * 0.6, cx, cy, rad);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill();
    ctx.strokeStyle = above ? PALETTE.reticle : 'rgba(120,150,130,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - rad, cy); ctx.lineTo(cx - 12, cy); ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy - 12); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + rad); ctx.stroke();
    // stadia ticks
    for (let i = -8; i <= 8; i++) {
      if (!i) continue;
      const x = cx + i * rad / 9, h = i % 2 ? 5 : 10;
      ctx.beginPath(); ctx.moveTo(x, cy - h); ctx.lineTo(x, cy + h); ctx.stroke();
    }
    // bearing tape at the top of the lens
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.clip();
    ctx.fillStyle = above ? 'rgba(10,14,12,0.85)' : 'rgba(130,170,140,0.5)'; ctx.font = `${Math.max(10, rad * 0.05)}px "Courier New", monospace`; ctx.textAlign = 'center';
    const stepDeg = P().zoom ? 2 : 10;
    const start = Math.ceil((vb - 60) / stepDeg) * stepDeg;
    for (let b = start; b < vb + 60; b += stepDeg) {
      const x = cx + G.angDiff(vb, b) * ppd;
      const y = cy - rad * 0.78;
      ctx.fillRect(x - 0.75, y + 4, 1.5, 8);
      if (b % (stepDeg * 2) === 0) ctx.fillText(fmtBearing(b), x, y);
    }
    ctx.restore();
  },

  drawEyepiece(ctx, W, H, cx, cy, rad) {
    // metal ring around the lens
    ctx.lineWidth = rad * 0.06;
    ctx.strokeStyle = '#1c1f22'; ctx.beginPath(); ctx.arc(cx, cy, rad + ctx.lineWidth / 2, 0, 7); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#4a5157'; ctx.beginPath(); ctx.arc(cx, cy, rad + rad * 0.06, -2.6, -0.5); ctx.stroke();
    ctx.strokeStyle = '#0a0b0c'; ctx.beginPath(); ctx.arc(cx, cy, rad + 1, 0, 7); ctx.stroke();
    // periscope training handles sticking out left and right of the eyepiece (what the captain grips)
    const hw = rad * 0.26, hh = rad * 0.1;
    for (const side of [-1, 1]) {
      const x0 = cx + side * (rad + rad * 0.06), x1 = x0 + side * hw;
      if (side < 0 ? x1 < 4 : x1 > W - 4) continue;
      ctx.fillStyle = '#23272b'; ctx.strokeStyle = '#060708'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(Math.min(x0, x1), cy - hh * 0.3, hw, hh * 0.6); ctx.fill(); ctx.stroke();        // arm
      ctx.fillStyle = '#3a3f45';
      ctx.beginPath(); ctx.roundRect(x1 - (side > 0 ? 0 : hh * 0.9), cy - hh * 1.6, hh * 0.9, hh * 3.2, 5); ctx.fill(); ctx.stroke(); // grip
      ctx.fillStyle = '#c9a24a'; ctx.fillRect(x1 - (side > 0 ? 0 : hh * 0.9), cy - hh * 0.15, hh * 0.9, hh * 0.3);            // brass band
    }
  },

  /* ------------- SONAR / CHART ------------- */
  contacts() {
    const p = P(), C = CONFIG;
    let thr = C.SONAR_DETECT_THRESHOLD * (1 + Math.abs(p.speed) * C.SONAR_OWN_NOISE_PENALTY);
    if (isSurfaced() && p.engines) thr *= 1.8;
    const out = [];
    for (const e of S.enemies) {
      if (!e.alive) continue;
      const d = G.dist(p.x, p.y, e.x, e.y);
      let src = 0;
      if (e.sinking) src = 90;
      else if (e.type === 'destroyer') src = C.DESTROYER_NOISE * (0.45 + e.speed / 30);
      else if (e.type === 'u864') src = e.state === 'docked' ? 5 : e.depth < 3 ? C.U864_NOISE_SURFACED : C.U864_NOISE_SUBMERGED;
      else if (e.type === 'fishing') src = C.FISHING_BOAT_NOISE;
      const rec = src * 1000 / Math.max(d, 100);
      const pinged = S.time < e.knownBySonar;
      const ident = S.time < e.identifiedUntil;
      if ((rec < thr || d > C.SONAR_MAX_RANGE_M) && !pinged && !ident) continue;
      const strength = G.clamp(rec / (thr * 4), 0, 1);
      const exact = pinged || ident;
      const err = exact ? 0 : (1 - strength) * 0.35 * d;
      const rd = d + Math.sin(S.time / 9 + e.id * 3.1) * err;
      const b = G.bearing(p.x, p.y, e.x, e.y) + (exact ? 0 : Math.sin(S.time / 5 + e.id) * (1 - strength) * 4);
      let label = 'Unknown';
      if (exact || strength > 0.5) label = e.type === 'u864' ? 'U-864' : e.type === 'destroyer' ? 'Destroyer' : 'Small craft';
      else if (strength > 0.2) label = e.type === 'destroyer' ? 'Fast screws' : e.type === 'fishing' ? 'Slow screws' : 'Submarine?';
      out.push({ e, d, b, rd, strength, label, exact, src, rec, ax: p.x + Math.sin(b * DEG) * rd, ay: p.y + Math.cos(b * DEG) * rd });
    }
    return out;
  },

  drawSonar(ctx, size, rangeM, t) {
    const p = P();
    const c = size / 2, r = size * 0.46;
    ctx.fillStyle = PALETTE.sonarBg; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = PALETTE.sonarDim; ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(c, c, r * i / 4, 0, 7); ctx.stroke(); }
    for (let a = 0; a < 360; a += 30) { ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.sin(a * DEG) * r, c - Math.cos(a * DEG) * r); ctx.stroke(); }
    ctx.fillStyle = PALETTE.sonarGreen; ctx.font = `${Math.round(size * 0.03)}px "Courier New", monospace`; ctx.textAlign = 'center';
    for (let a = 0; a < 360; a += 30) ctx.fillText(fmtBearing(a), c + Math.sin(a * DEG) * (r + size * 0.025), c - Math.cos(a * DEG) * (r + size * 0.025) + 4);
    ctx.textAlign = 'left';
    ctx.fillText(`${(rangeM / 1000).toFixed(0)} km`, 6, size - 8);
    // sweep
    const sweep = (t * 70) % 360;
    const grd = ctx.createConicGradient ? ctx.createConicGradient((sweep - 90 - 40) * DEG, c, c) : null;
    if (grd) { grd.addColorStop(0, 'rgba(109,255,158,0)'); grd.addColorStop(40 / 360, 'rgba(109,255,158,0.22)'); grd.addColorStop(41 / 360, 'rgba(109,255,158,0)'); ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(c, c, r, 0, 7); ctx.fill(); }
    // own heading and periscope bearing
    ctx.strokeStyle = PALETTE.sonarGreen; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.sin(p.heading * DEG) * r * 0.25, c - Math.cos(p.heading * DEG) * r * 0.25); ctx.stroke();
    ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,230,120,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.sin(viewBearing() * DEG) * r, c - Math.cos(viewBearing() * DEG) * r); ctx.stroke(); ctx.setLineDash([]);
    // contacts
    for (const k of this.contacts()) {
      const dd = Math.min(k.rd, rangeM) / rangeM * r;
      const x = c + Math.sin(k.b * DEG) * dd, y = c - Math.cos(k.b * DEG) * dd;
      const since = ((sweep - k.b) % 360 + 360) % 360;
      const glow = 0.35 + 0.65 * Math.max(0, 1 - since / 200);
      ctx.fillStyle = k.e.type === 'u864' && k.label === 'U-864' ? `rgba(255,120,90,${glow})` : `rgba(109,255,158,${glow})`;
      ctx.beginPath(); ctx.arc(x, y, 3 + k.strength * 4, 0, 7); ctx.fill();
      if (!k.exact) { ctx.strokeStyle = `rgba(109,255,158,${glow * 0.4})`; ctx.beginPath(); ctx.arc(x, y, 6 + (1 - k.strength) * 14, 0, 7); ctx.stroke(); }
      ctx.fillStyle = `rgba(200,255,220,${glow})`; ctx.fillText(k.label + (k.rd > rangeM ? ' >' : ''), x + 8, y - 6);
    }
    // incoming/outgoing torpedoes heard as high-speed screws
    for (const tp of S.torpedoes) {
      const d = G.dist(p.x, p.y, tp.x, tp.y); if (d > rangeM) continue;
      const b = G.bearing(p.x, p.y, tp.x, tp.y), dd = d / rangeM * r;
      ctx.fillStyle = tp.owner === 'enemy' ? '#ff5a4a' : '#ffe27a';
      ctx.fillRect(c + Math.sin(b * DEG) * dd - 2, c - Math.cos(b * DEG) * dd - 2, 4, 4);
    }
    ctx.fillStyle = PALETTE.sonarGreen; ctx.beginPath(); ctx.arc(c, c, 3, 0, 7); ctx.fill();
  },

  drawChart(ctx, size, t) {
    const p = P(), C = CONFIG, M = C.MAP_SIZE;
    const s = size / M;
    const X = (x) => x * s, Y = (y) => size - y * s;
    ctx.fillStyle = PALETTE.chartSea; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = PALETTE.chartGrid; ctx.lineWidth = 1;
    for (let g = 0; g <= M; g += 1000) { ctx.beginPath(); ctx.moveTo(X(g), 0); ctx.lineTo(X(g), size); ctx.moveTo(0, Y(g)); ctx.lineTo(size, Y(g)); ctx.stroke(); }
    ctx.fillStyle = PALETTE.chartLand; ctx.strokeStyle = '#8a8466';
    for (const poly of MAP.land) { ctx.beginPath(); poly.forEach((q, i) => i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1]))); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    // Intelligence: suspected minefield
    const f = MAP.minefield;
    ctx.strokeStyle = 'rgba(255,110,90,0.55)'; ctx.setLineDash([5, 5]);
    ctx.strokeRect(X(f.x1), Y(f.y2), (f.x2 - f.x1) * s, (f.y2 - f.y1) * s); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,140,120,0.8)'; ctx.font = `${Math.round(size * 0.022)}px "Courier New", monospace`;
    ctx.fillText('SUSPECTED MINEFIELD', X(f.x1) + 3, Y(f.y2) - 4);
    ctx.fillStyle = '#e6d9a8'; ctx.fillText('HARBOUR', X(MAP.harbour.x) - 30, Y(MAP.harbour.y) - 8);
    ctx.fillText('FEDJE', X(8300), Y(10200));
    ctx.beginPath(); ctx.arc(X(MAP.harbour.x), Y(MAP.harbour.y), 3, 0, 7); ctx.fill();
    // known mines
    ctx.strokeStyle = '#ff6a50'; ctx.lineWidth = 1.5;
    for (const m of MINES) if (m.known && m.alive) { const x = X(m.x), y = Y(m.y); ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke(); }
    if (C.DEBUG) {
      ctx.strokeStyle = 'rgba(120,255,120,0.4)'; ctx.beginPath(); MAP.channel.forEach((q, i) => i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1]))); ctx.stroke();
      for (const e of S.enemies) if (e.alive) { ctx.fillStyle = '#f0f'; ctx.fillRect(X(e.x) - 2, Y(e.y) - 2, 4, 4); }
    }
    // sonar contacts (approximate positions)
    for (const k of this.contacts()) {
      ctx.fillStyle = k.label === 'U-864' ? '#ff7a5a' : '#8dffb4';
      ctx.beginPath(); ctx.arc(X(k.ax), Y(k.ay), 3, 0, 7); ctx.fill();
      ctx.fillText(k.label, X(k.ax) + 5, Y(k.ay) - 4);
    }
    // own torpedoes
    ctx.fillStyle = '#ffe27a'; for (const tp of S.torpedoes) if (tp.owner === 'player') ctx.fillRect(X(tp.x) - 1.5, Y(tp.y) - 1.5, 3, 3);
    // own boat
    ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(p.heading * DEG);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,230,120,0.5)'; ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(p.x + Math.sin(viewBearing() * DEG) * 3000), Y(p.y + Math.cos(viewBearing() * DEG) * 3000)); ctx.stroke(); ctx.setLineDash([]);
    // scale bar
    ctx.fillStyle = '#cfd8e0'; ctx.fillRect(10, size - 14, 1000 * s, 3); ctx.fillText('1 km', 10, size - 18);
  },
};
