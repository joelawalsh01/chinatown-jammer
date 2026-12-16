// Chinatown Jammer — city detail: building facades, storefronts, rooftops, sidewalks, curbs,
// crosswalks, traffic signals, street furniture, parked cars and pedestrians.
// The engine calls these while it builds a level. `api` carries the engine's helpers:
// { add, addCol, addRail, occupied, probe, sign, NEON, stripeTexture, W, player }.
(function (CS) {
  'use strict';
  const T = THREE;
  const BW = 3.6, FH = 3.2, GF = 3.4;           // facade bay width, floor height, shop floor height
  const FACE = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
  const FONT = '"Rubik", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const tint = (hex, k) => '#' + new T.Color(hex).lerp(new T.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getHexString();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const texOf = (c, rep) => { const t = new T.CanvasTexture(c); t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
  const city = CS.city = {};

  // A local frame: origin (ox, oz), yaw `rot`. Local +z is "out" (towards the street), local x runs along.
  function frameAt(ox, oz, rot, add) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const w = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
    const put = (m, lx, y, lz) => { const [x, z] = w(lx, lz); m.position.set(x, y, z); m.rotation.y = rot; return add(m); };
    return {
      rot, w,
      box: (lx, y, lz, a, h, d, color, t = 0.03) => put(CS.box(a, h, d, color, t), lx, y, lz),
      mesh: (geo, color, lx, y, lz, t = 0.03) => put(CS.mesh(geo, color, t), lx, y, lz),
      plane: (mat, lx, y, lz, a, h) => put(new T.Mesh(new T.PlaneGeometry(a, h), mat), lx, y, lz),
      beam(l1, y1, z1, l2, y2, z2, t, color, o = 0.02) { const [ax, az] = w(l1, z1), [bx, bz] = w(l2, z2); return add(CS.beam([ax, y1, az], [bx, y2, bz], t, color, o)); },
      col(lx, lz, a, d, y0, y1) { const [x, z] = w(lx, lz); return { x, z, w: a, d, y0, y1, rot }; },
    };
  }
  const glow = {};
  const glowMat = (color, on) => {
    const k = color + on;
    return glow[k] || (glow[k] = CS.toon(color, { emissive: new T.Color(color), emissiveIntensity: on }));
  };

  // =====================================================================
  //  Textures
  // =====================================================================
  // Facade tile: 2 bays × 2 floors, so neighbouring windows differ. Wall and trim colors are baked in.
  const facadeCache = {};
  function facadeMat(style, wall, trim, seed, night) {
    const key = [style, wall, trim, seed % 4, night ? 1 : 0].join('|');
    if (facadeCache[key]) return facadeCache[key];
    const S = 256, C = 128;
    const [c, x] = canvas(S, S);
    const [ce, xe] = night ? canvas(S, S) : [null, null];
    const dark = tint(wall, -0.2), light = tint(wall, 0.3);
    x.fillStyle = wall; x.fillRect(0, 0, S, S);
    if (xe) { xe.fillStyle = '#000'; xe.fillRect(0, 0, S, S); }
    if (style === 0 || style === 5) {           // brick courses
      x.fillStyle = tint(wall, -0.08);
      for (let y = 0; y < S; y += 8) {
        x.fillRect(0, y, S, 1.5);
        for (let i = (y / 8) % 2 ? 12 : 0; i < S; i += 24) x.fillRect(i, y, 1.5, 8);
      }
    } else if (style === 4) {                   // vertical fins
      x.fillStyle = light;
      for (let i = 0; i < 2; i++) { x.fillRect(i * C, 0, 9, S); x.fillRect(i * C + C - 9, 0, 9, S); }
    } else if (style === 2) {                   // stucco speckle
      const r = CS.rng(seed + 5);
      x.fillStyle = tint(wall, -0.06);
      for (let i = 0; i < 500; i++) x.fillRect(r() * S, r() * S, 2, 2);
    }
    for (let j = 0; j < 2; j++) {               // floor band at the foot of each storey
      x.fillStyle = dark; x.fillRect(0, j * C + C - 7, S, 7);
      x.fillStyle = light; x.fillRect(0, j * C + C - 9, S, 2);
    }
    const r = CS.rng(seed * 31 + style + 1);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) bay(x, xe, i * C, j * C, C, style, wall, trim, r);
    const opts = { map: texOf(c, true) };
    if (xe) Object.assign(opts, { emissive: new T.Color('#ffffff'), emissiveMap: texOf(ce, true), emissiveIntensity: 1 });
    return (facadeCache[key] = CS.toon('#ffffff', opts));
  }

  function bay(x, xe, cx, cy, C, style, wall, trim, r) {
    const light = tint(wall, 0.35), shadow = tint(wall, -0.35);
    const path = (g, X, Y, W, H, arch) => {
      g.beginPath();
      if (arch) { const R = W / 2; g.moveTo(X, Y + H); g.lineTo(X, Y + R); g.arc(X + R, Y + R, R, Math.PI, 0); g.lineTo(X + W, Y + H); g.closePath(); }
      else g.rect(X, Y, W, H);
    };
    const glass = (X, Y, W, H, arch) => {
      x.save(); path(x, X, Y, W, H, arch); x.clip();
      const g = x.createLinearGradient(X, Y, X + W * 0.6, Y + H);
      g.addColorStop(0, '#6c80a8'); g.addColorStop(0.45, '#2d3858'); g.addColorStop(1, '#1b2240');
      x.fillStyle = g; x.fillRect(X, Y, W, H);
      const k = r();
      if (k < 0.3) {                            // blinds
        const bh = H * (0.25 + r() * 0.55);
        x.fillStyle = '#efe4c8'; x.fillRect(X, Y, W, bh);
        x.fillStyle = 'rgba(0,0,0,.14)'; for (let yy = Y + 3; yy < Y + bh; yy += 4) x.fillRect(X, yy, W, 1);
      } else if (k < 0.55) {                    // curtains
        x.fillStyle = CS.pick(r, ['#d9534f', '#f2c14e', '#8fc1a9', '#efe6d2', '#c792ea', '#ff8fb8']);
        x.fillRect(X, Y, W * 0.26, H); x.fillRect(X + W * 0.74, Y, W * 0.26, H);
      } else if (k < 0.68) {                    // pot plant on the sill
        x.fillStyle = '#3d8a4a';
        x.beginPath(); x.arc(X + W * 0.3, Y + H - 8, 8, 0, 7); x.arc(X + W * 0.45, Y + H - 13, 7, 0, 7); x.fill();
        x.fillStyle = '#b5532e'; x.fillRect(X + W * 0.25, Y + H - 6, 14, 6);
      }
      x.fillStyle = 'rgba(255,255,255,.22)';    // reflection streak
      x.beginPath(); x.moveTo(X + W * 0.1, Y + H); x.lineTo(X + W * 0.38, Y + H); x.lineTo(X + W * 0.9, Y); x.lineTo(X + W * 0.62, Y); x.fill();
      x.restore();
      if (xe) {
        xe.save(); path(xe, X, Y, W, H, arch); xe.clip();
        const lit = r() < 0.6;
        xe.fillStyle = lit ? CS.pick(r, ['#ffcf7a', '#ffd9a0', '#ffb36b', '#ff9fc0', '#a8e0ff']) : '#000';
        xe.fillRect(X, Y, W, H);
        if (lit && k < 0.3) { xe.fillStyle = 'rgba(0,0,0,.45)'; for (let yy = Y + 3; yy < Y + H; yy += 4) xe.fillRect(X, yy, W, 1); }
        if (lit && k >= 0.3 && k < 0.55) { xe.fillStyle = 'rgba(80,20,10,.6)'; xe.fillRect(X, Y, W * 0.26, H); xe.fillRect(X + W * 0.74, Y, W * 0.26, H); }
        xe.restore();
      }
    };
    const frame = (X, Y, W, H, arch, lw = 6) => { x.strokeStyle = trim; x.lineWidth = lw; path(x, X, Y, W, H, arch); x.stroke(); };
    const sill = (X, Y, W) => { x.fillStyle = shadow; x.fillRect(X - 6, Y + 7, W + 12, 3); x.fillStyle = light; x.fillRect(X - 6, Y + 1, W + 12, 6); };
    if (style === 0) {                          // sash windows
      const X = cx + 36, Y = cy + 18, W = 56, H = 80;
      glass(X, Y, W, H); frame(X, Y, W, H); x.fillStyle = trim; x.fillRect(X, Y + H / 2 - 2, W, 4); sill(X, Y + H, W);
    } else if (style === 1) {                   // arched windows with a keystone
      const X = cx + 38, Y = cy + 14, W = 52, H = 86;
      glass(X, Y, W, H, true); frame(X, Y, W, H, true);
      x.fillStyle = trim; x.fillRect(X + W / 2 - 2, Y + 26, 4, H - 26); x.fillRect(X, Y + 50, W, 3);
      x.fillStyle = light; x.beginPath(); x.moveTo(X + W / 2 - 7, Y - 6); x.lineTo(X + W / 2 + 7, Y - 6); x.lineTo(X + W / 2 + 4, Y + 6); x.lineTo(X + W / 2 - 4, Y + 6); x.fill();
      sill(X, Y + H, W);
    } else if (style === 2) {                   // paired narrow windows
      for (const X of [cx + 20, cx + 74]) {
        const Y = cy + 22, W = 34, H = 74;
        x.fillStyle = shadow; x.fillRect(X - 4, Y - 9, W + 8, 7);
        glass(X, Y, W, H); frame(X, Y, W, H, false, 5); sill(X, Y + H, W);
      }
    } else if (style === 3) {                   // ribbon windows with spandrel panels
      const Y = cy + 26, H = 62;
      glass(cx, Y, C, H);
      x.fillStyle = trim; x.fillRect(cx, Y, 5, H); x.fillRect(cx + 62, Y, 4, H); x.fillRect(cx, Y - 3, C, 4); x.fillRect(cx, Y + H, C, 4);
      x.fillStyle = tint(trim, 0.45); x.fillRect(cx, Y + H + 4, C, C - 11 - (Y + H + 4 - cy));
    } else if (style === 4) {                   // modern grid
      const X = cx + 16, Y = cy + 18, W = 96, H = 80;
      glass(X, Y, W, H);
      x.fillStyle = light; x.fillRect(X + W / 2 - 2, Y, 4, H); x.fillRect(X, Y + H * 0.35, W, 4);
      x.strokeStyle = light; x.lineWidth = 5; x.strokeRect(X, Y, W, H);
    } else {                                    // shuttered window with a little iron balcony
      const X = cx + 42, Y = cy + 18, W = 44, H = 76;
      glass(X, Y, W, H); frame(X, Y, W, H, false, 4);
      x.fillStyle = trim;
      for (const sx of [X - 20, X + W + 2]) {
        x.fillRect(sx, Y, 18, H);
        x.fillStyle = 'rgba(0,0,0,.25)'; for (let yy = Y + 4; yy < Y + H; yy += 6) x.fillRect(sx + 2, yy, 14, 2);
        x.fillStyle = trim;
      }
      x.fillStyle = '#2a2530'; x.fillRect(X - 24, Y + H - 2, W + 48, 4); x.fillRect(X - 24, Y + H - 26, W + 48, 3);
      for (let i = X - 24; i <= X + W + 24; i += 7) x.fillRect(i, Y + H - 26, 2, 26);
    }
  }

  // Painted shop signboard (Chinese name + English name).
  const SHOPS = [['金龍', 'GOLDEN DRAGON'], ['福星', 'LUCKY STAR BAKERY'], ['翠園', 'JADE GARDEN'], ['鳳凰', 'PHOENIX HERBS'],
    ['竹', 'BAMBOO BOOKS'], ['紅燈籠', 'RED LANTERN'], ['月門', 'MOON GATE GIFTS'], ['九龍', 'KOWLOON BBQ'], ['雙喜', 'DOUBLE HAPPINESS'],
    ['珍珠', 'PEARL TEA'], ['八八', '88 MARKET'], ['長壽', 'LONGEVITY NOODLE'], ['錦繡', 'SILK & SONS'], ['茶館', 'TEA HOUSE'],
    ['餅家', 'MOONCAKE CO.'], ['海鮮', 'SEAFOOD CITY'], ['藥材', 'HERBAL REMEDIES'], ['玉器', 'JADE & GOLD'], ['粥麵', 'CONGEE KING']];
  const BOARDS = [['#c8232c', '#ffe08a'], ['#16131c', '#ffd34d'], ['#1f8a6a', '#fff4dc'], ['#f2c14e', '#7a1414'], ['#fff4e0', '#c8232c'],
    ['#2a6fb0', '#ffffff'], ['#e98aa0', '#3a1020']];
  const boardCache = {};
  function boardMat(cn, en, bg, fg) {
    const key = cn + en + bg;
    if (boardCache[key]) return boardCache[key];
    const [, mx] = canvas(8, 8);
    mx.font = `900 84px ${FONT}`; const cw = mx.measureText(cn).width;
    mx.font = `800 44px ${FONT}`; const ew = mx.measureText(en).width;
    const [c, x] = canvas(Math.ceil(cw + ew + 120), 128);
    x.fillStyle = bg; x.fillRect(0, 0, c.width, 128);
    x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(9, 9, c.width - 18, 110);
    x.fillStyle = fg; x.textBaseline = 'middle';
    x.font = `900 84px ${FONT}`; x.fillText(cn, 38, 68);
    x.font = `800 44px ${FONT}`; x.fillText(en, 38 + cw + 36, 68);
    return (boardCache[key] = { mat: new T.MeshBasicMaterial({ map: texOf(c) }), aspect: c.width / 128 });
  }

  // Rooftop billboards.
  const ADS = [
    { t: 'JADE COLA', s: 'ICE COLD · 冰凍', bg: '#2f9e74', fg: '#fff6e0', ac: '#ffd34d' },
    { t: 'KARAOKE 88', s: 'OPEN LATE · 通宵', bg: '#b2306b', fg: '#ffe9f2', ac: '#39e6c0' },
    { t: 'BOBA TIME', s: '珍珠奶茶 · TRY TARO', bg: '#f2c14e', fg: '#3a2418', ac: '#c8232c' },
    { t: 'DRAGON FM', s: '88.8 · ROLLER RADIO', bg: '#2a6fb0', fg: '#ffffff', ac: '#ff8a3d' },
    { t: 'LUCKY NOODLE', s: '長壽麵 · SINCE 1938', bg: '#c8232c', fg: '#fff4c2', ac: '#ffd34d' },
    { t: 'SKATE CITY', s: 'QUADS · WHEELS · PADS', bg: '#16131c', fg: '#39e6c0', ac: '#ff4fa0' },
    { t: 'GOLD BANK', s: '金 · SAVINGS & LOANS', bg: '#fff4e0', fg: '#1f3f6b', ac: '#e0a82e' },
  ];
  const adCache = [];
  function adMat(i) {
    if (adCache[i]) return adCache[i];
    const a = ADS[i], [c, x] = canvas(512, 224);
    x.fillStyle = a.bg; x.fillRect(0, 0, 512, 224);
    x.fillStyle = a.ac; x.beginPath(); x.arc(430, 60, 120, 0, 7); x.fill();
    x.fillStyle = a.bg; x.beginPath(); x.arc(430, 60, 80, 0, 7); x.fill();
    x.fillStyle = a.ac; for (let i2 = 0; i2 < 6; i2++) x.fillRect(0, 196 + i2 * 0, 512, 10);
    x.fillStyle = a.fg; x.textBaseline = 'middle';
    x.font = `900 82px ${FONT}`; x.fillText(a.t, 28, 92, 460);
    x.font = `800 34px ${FONT}`; x.fillText(a.s, 30, 160, 450);
    x.strokeStyle = '#16131c'; x.lineWidth = 8; x.strokeRect(4, 4, 504, 216);
    return (adCache[i] = new T.MeshBasicMaterial({ map: texOf(c) }));
  }

  let glassDay, glassNight, shutter, zebra, paving = {}, asphaltCache = {};
  function storeGlass(night) {
    if (night ? glassNight : glassDay) return night ? glassNight : glassDay;
    const [c, x] = canvas(128, 128);
    const g = x.createLinearGradient(0, 0, 0, 128);
    if (night) { g.addColorStop(0, '#ffe2a0'); g.addColorStop(1, '#ff9a5a'); } else { g.addColorStop(0, '#53668f'); g.addColorStop(1, '#1d2440'); }
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = night ? 'rgba(90,30,20,.55)' : 'rgba(0,0,0,.25)';   // shelves and goods inside
    for (let y = 40; y < 128; y += 30) x.fillRect(0, y, 128, 5);
    for (let i = 0; i < 26; i++) { x.fillStyle = CS.pick(Math.random, night ? ['#c8232c', '#1f8a6a', '#7a3b1f'] : ['#c8232c66', '#ffd34d66', '#39e6c066']); x.fillRect(Math.random() * 120, 22 + Math.floor(Math.random() * 3) * 30, 6, 12); }
    x.fillStyle = 'rgba(255,255,255,.2)';
    x.beginPath(); x.moveTo(10, 128); x.lineTo(40, 128); x.lineTo(90, 0); x.lineTo(60, 0); x.fill();
    const m = new T.MeshBasicMaterial({ map: texOf(c) });
    return night ? (glassNight = m) : (glassDay = m);
  }
  function shutterMat() {
    if (shutter) return shutter;
    const [c, x] = canvas(64, 64);
    x.fillStyle = '#b7b9bf'; x.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 6) { x.fillStyle = '#8d9097'; x.fillRect(0, y, 64, 2); x.fillStyle = '#d4d6db'; x.fillRect(0, y + 2, 64, 1); }
    const t = texOf(c, true); t.repeat.set(3, 6);
    return (shutter = CS.toon('#ffffff', { map: t }));
  }
  function zebraMat() {
    if (zebra) return zebra;
    const [c, x] = canvas(32, 8);
    x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 18, 8);
    return (zebra = CS.toon('#ffffff', { map: texOf(c, true), alphaTest: 0.5, transparent: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  }

  // Sidewalk paving: 1.5 m slabs with joints, tinted by the level's ground color.
  city.groundMaterial = pal => {
    if (paving[pal.ground]) return paving[pal.ground];
    const [c, x] = canvas(256, 256), r = CS.rng(12);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = 240 + Math.floor(r() * 14);
      x.fillStyle = `rgb(${v},${v},${v - 2})`; x.fillRect(i * 64, j * 64, 64, 64);
      x.fillStyle = 'rgba(0,0,0,.05)'; for (let k = 0; k < 30; k++) x.fillRect(i * 64 + r() * 64, j * 64 + r() * 64, 2, 2);
    }
    x.fillStyle = '#d2cfca';
    for (let i = 0; i < 4; i++) { x.fillRect(i * 64, 0, 2, 256); x.fillRect(0, i * 64, 256, 2); }
    const t = texOf(c, true); t.repeat.set(1400 / 6, 1400 / 6);
    return (paving[pal.ground] = CS.toon(pal.ground, { map: t }));
  };

  // Asphalt with speckle, cracks and lane markings. One tile = the street's width × 10 m.
  city.asphalt = (pal, w, plain) => {
    const key = pal.street + w + (plain ? 'p' : '');
    if (asphaltCache[key]) return asphaltCache[key];
    const [c, x] = canvas(256, 256), r = CS.rng(Math.round(w * 13));
    x.fillStyle = pal.street; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.12)'; x.fillRect(r() * 256, r() * 256, 2, 2); }
    x.fillStyle = 'rgba(0,0,0,.1)'; x.fillRect(r() * 150, r() * 200, 60 + r() * 50, 30 + r() * 40);   // patched asphalt
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) { x.beginPath(); let px = r() * 256, py = r() * 256; x.moveTo(px, py); for (let s = 0; s < 5; s++) { px += (r() - 0.5) * 40; py += r() * 30; x.lineTo(px, py); } x.stroke(); }
    if (!plain) {
      const px = v => v / w * 256;
      x.fillStyle = '#f2eee4'; x.fillRect(px(0.35), 0, px(0.15), 256); x.fillRect(256 - px(0.5), 0, px(0.15), 256);
      x.fillStyle = '#ffcf3a'; x.fillRect(128 - px(0.22), 0, px(0.12), 256); x.fillRect(128 + px(0.1), 0, px(0.12), 256);
      if (w >= 12) { x.fillStyle = '#f2eee4'; for (const f of [0.27, 0.73]) x.fillRect(256 * f - px(0.06), 0, px(0.12), 77); }
    }
    const t = texOf(c, true);
    return (asphaltCache[key] = t);
  };

  // =====================================================================
  //  Buildings
  // =====================================================================
  city.building = (b, pal, api) => {
    const { add, addCol, addRail } = api;
    const r = CS.rng(b.seed || 3), night = !!pal.night;
    const [fx, fz] = FACE[b.face || '+x'];
    const half = fx ? b.w / 2 : b.d / 2, A = fx ? b.d : b.w;
    const F = frameAt(b.x, b.z, Math.atan2(fx, fz), add);
    const wall = b.color || '#e9d8b8', trim = b.trim || '#c8232c';
    const style = b.style ?? Math.floor(r() * 6);
    const UH = b.h - GF, nf = Math.max(1, Math.round(UH / FH)), fh = UH / nf;
    const nb = Math.max(1, Math.round(A / BW)), bw = A / nb;

    // Upper storeys: one box whose UVs repeat the facade tile once per bay and storey.
    const geo = new T.BoxGeometry(b.w, UH, b.d), uv = geo.attributes.uv;
    const across = [b.d, b.d, 0, 0, b.w, b.w];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (!across[f]) uv.setXY(i, 0.01, 0.75);
      else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(across[f] / BW)) / 2, uv.getY(i) * nf / 2);
    }
    add(CS.at(CS.mesh(geo, facadeMat(style, wall, trim, b.seed || 3, night), 0.1), b.x, GF + UH / 2, b.z));
    add(CS.at(CS.box(b.w + 0.2, GF, b.d + 0.2, trim, 0.1), b.x, GF / 2, b.z));
    add(CS.at(CS.box(b.w + 0.5, 0.35, b.d + 0.5, '#f3e6c8', 0.05), b.x, 3.55, b.z));
    const roofY = b.roof === 'pagoda' ? b.h + 0.4 : b.h + 0.6;
    addCol({ x: b.x, z: b.z, w: b.w + 0.2, d: b.d + 0.2, y0: 0, y1: roofY });

    const S = half + 0.1;  // shop-front surface
    storefront(F, S, A, r, trim, night, api);

    // storey ledges, cornice and a drainpipe
    const ledge = tint(wall, 0.35);
    for (let j = 1; j < nf; j++) F.box(0, GF + fh * j - 0.02, half + 0.06, A + 0.1, 0.14, 0.14, ledge, 0.02);
    F.box(0, b.h - 0.3, half + 0.18, A + 0.5, 0.4, 0.4, ledge, 0.04);
    F.mesh(new T.CylinderGeometry(0.08, 0.08, b.h, 6), '#8d8f96', (r() < 0.5 ? -1 : 1) * (A / 2 - 0.15), b.h / 2, half + 0.22, 0.02);

    // fire escape over two bays
    const busy = new Set();
    if (nf >= 2 && nb >= 2 && style !== 3 && r() < 0.42) {
      const k = Math.floor(r() * (nb - 1)); busy.add(k); busy.add(k + 1);
      const u0 = -A / 2 + bw * (k + 1), W = bw * 1.9, D = 1.2, n0 = half + D / 2 + 0.05, nF = half + D + 0.05, steel = '#3b3542';
      const bars = Math.max(3, Math.round(W / 0.45));
      for (let j = 0; j < nf; j++) {
        const y = GF + fh * j + 0.35;
        F.box(u0, y, n0, W, 0.08, D, steel, 0.02);
        F.box(u0, y + 1.0, nF, W, 0.06, 0.06, steel, 0);
        for (const s of [-1, 1]) F.box(u0 + s * W / 2, y + 1.0, n0, 0.06, 0.06, D, steel, 0);
        for (let q = 0; q <= bars; q++) F.box(u0 - W / 2 + q * W / bars, y + 0.5, nF, 0.035, 1.0, 0.035, steel, 0);
        if (j < nf - 1) for (const dn of [-0.28, 0.28]) F.beam(u0 - W / 2 + 0.5, y + 0.05, n0 + dn, u0 + W / 2 - 0.6, y + fh, n0 + dn, 0.07, steel, 0);
        addCol(F.col(u0, n0, W, D, y - 0.05, y + 0.05));
        if (j === 0) {  // drop ladder and a grindable front rail
          for (const s of [-0.25, 0.25]) F.box(u0 + W / 2 - 0.6 + s, y - 1.1, nF - 0.1, 0.05, 2.2, 0.05, steel, 0);
          for (let q = 0; q < 6; q++) F.box(u0 + W / 2 - 0.6, y - 0.2 - q * 0.36, nF - 0.1, 0.5, 0.04, 0.04, steel, 0);
          const [ax, az] = F.w(u0 - W / 2, nF), [bx, bz] = F.w(u0 + W / 2, nF);
          addRail([ax, y + 1.0, az], [bx, y + 1.0, bz], { coins: false });
        }
      }
    }
    // window clutter: air conditioners and flower boxes
    for (let i = 0; i < nb; i++) for (let j = 0; j < nf; j++) {
      if (busy.has(i)) continue;
      const u = -A / 2 + bw * (i + 0.5), yc = GF + fh * (j + 0.5), q = r();
      if (q < 0.11) {
        const y = yc - fh * 0.27;
        F.box(u + (r() - 0.5) * 0.3, y, half + 0.32, 0.8, 0.5, 0.62, '#dcd8cf', 0.025);
        F.box(u, y, half + 0.64, 0.62, 0.34, 0.02, '#8f8b84', 0);
      } else if (q < (style === 5 ? 0.3 : 0.17)) {
        const y = yc - fh * 0.3;
        F.box(u, y, half + 0.18, bw * 0.42, 0.2, 0.32, trim, 0.02);
        F.mesh(new T.IcosahedronGeometry(0.2, 0).scale(bw * 0.9, 0.9, 0.9), CS.pick(r, ['#3f9a4f', '#2f7d40', '#e05a8a']), u, y + 0.22, half + 0.18, 0.02);
      }
    }

    // neon sign (blade signs stick out on a bracket)
    if (b.sign) {
      const vertical = !/^[\x00-\x7F]+$/.test(b.sign) && r() < 0.7;
      const s = api.sign(b.sign, CS.pick(r, api.NEON), vertical, vertical ? 1.7 : 3.2);
      const off = (r() - 0.5) * A * 0.5, h = s.geometry.parameters.height;
      if (vertical) {
        const [x, z] = F.w(off, half + 1.1);
        s.position.set(x, 4.6 + h / 2, z);
        s.rotation.y = F.rot + Math.PI / 2;
        F.beam(off, 4.6 + h - 0.15, half, off, 4.6 + h - 0.15, half + 0.6, 0.08, '#3b3542', 0);
        F.beam(off, 4.75, half, off, 4.75, half + 0.6, 0.08, '#3b3542', 0);
      } else {
        const [x, z] = F.w(off * 0.3, half + 0.15);
        s.position.set(x, Math.min(b.h - 1.5, 5.6), z);
        s.rotation.y = F.rot;
      }
      add(s);
    }
    // striped awning with a valance; its front edge is a grind rail
    if (b.awning) {
      const aw = A * 0.8, ad = 1.8, ay = 3.35;
      const st = api.stripeTexture(CS.pick(r, ['#c8232c', '#1f8a6a', '#2a6fb0', '#e0a82e']), '#fff6e6');
      st.wrapS = T.RepeatWrapping; st.repeat.set(Math.round(aw / 2), 1);
      const am = CS.toon('#ffffff', { map: st });
      F.mesh(new T.BoxGeometry(aw, 0.3, ad), am, 0, ay + 0.15, half + ad / 2, 0.05);
      F.mesh(new T.BoxGeometry(aw, 0.45, 0.05), am, 0, ay - 0.15, half + ad, 0.02);
      addCol(F.col(0, half + ad / 2, aw, ad, ay, ay + 0.3));
      const [ax, az] = F.w(-aw / 2, half + ad), [bx, bz] = F.w(aw / 2, half + ad);
      addRail([ax, ay + 0.3, az], [bx, ay + 0.3, bz], { coins: true });
    }

    if (b.roof === 'pagoda') {
      const rw = b.w / 2 + 0.9, rd = b.d / 2 + 0.9, rh = 2.6;
      const cone = new T.ConeGeometry(1, rh, 4, 1); cone.rotateY(Math.PI / 4); cone.scale(rw * Math.SQRT2, 1, rd * Math.SQRT2);
      add(CS.at(CS.mesh(cone, CS.pick(r, ['#1f8a6a', '#2f9e74', '#147a5c']), 0.12), b.x, b.h + rh / 2 + 0.3, b.z));
      add(CS.at(CS.box(b.w + 1.9, 0.4, b.d + 1.9, '#c8232c', 0.08), b.x, b.h + 0.2, b.z));
      add(CS.at(CS.mesh(new T.SphereGeometry(0.45, 10, 8), '#ffd34d', 0.05), b.x, b.h + rh + 0.4, b.z));
      const lantern = night ? glowMat('#ff4a1f', 0.8) : '#e0262b';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = b.x + sx * (b.w / 2 + 0.75), z = b.z + sz * (b.d / 2 + 0.75);
        add(CS.at(CS.mesh(new T.SphereGeometry(0.3, 10, 8).scale(1, 1.2, 1), lantern, 0.03), x, b.h - 0.45, z));
        add(CS.at(CS.box(0.06, 0.35, 0.06, '#ffd34d', 0), x, b.h - 0.95, z));
      }
    } else {
      add(CS.at(CS.box(b.w + 0.3, 0.6, b.d + 0.3, '#efe4d0', 0.07), b.x, b.h + 0.3, b.z));
      roof(F, b, A, half, roofY, r, wall, api);
    }
  };

  function storefront(F, S, A, r, trim, night, api) {
    const fw = A - 1.1, dark = tint(trim, -0.4);
    for (const s of [-1, 1]) F.box(s * (A / 2 - 0.15), GF / 2, S + 0.08, 0.4, GF, 0.16, tint(trim, -0.2), 0.03);
    // fascia with a painted signboard
    const [cn, en] = CS.pick(r, SHOPS), [bg, fg] = CS.pick(r, BOARDS);
    F.box(0, 2.93, S + 0.08, fw + 0.2, 0.82, 0.16, dark, 0.03);
    const bm = boardMat(cn, en, bg, fg), bwid = Math.min(fw - 0.1, 0.66 * bm.aspect);
    F.plane(bm.mat, 0, 2.93, S + 0.17, bwid, bwid / bm.aspect);
    if (r() < 0.2) {          // roll-down shutter
      F.plane(shutterMat(), 0, 1.25, S + 0.03, fw, 2.3);
      F.box(0, 2.42, S + 0.12, fw + 0.1, 0.2, 0.24, '#8d8f96', 0.02);
      return;
    }
    F.plane(storeGlass(night), 0, 1.35, S + 0.03, fw, 2.1);
    F.box(0, 0.2, S + 0.06, fw, 0.4, 0.12, dark, 0.02);
    const nm = Math.max(2, Math.round(fw / 1.7));
    for (let i = 0; i <= nm; i++) F.box(-fw / 2 + i * fw / nm, 1.35, S + 0.07, 0.09, 2.1, 0.1, '#ece6d8', 0);
    F.box(0, 2.0, S + 0.07, fw, 0.07, 0.1, '#ece6d8', 0);
    const du = -fw / 2 + (Math.floor(r() * nm) + 0.5) * fw / nm;
    F.box(du, 1.05, S + 0.06, Math.min(1.1, fw / nm - 0.2), 1.9, 0.06, night ? '#ffcf8a' : '#3a4560', 0);
    F.box(du + 0.3, 1.05, S + 0.11, 0.05, 0.4, 0.05, '#ffd34d', 0);
    // produce crates out front
    if (r() < 0.28) {
      const n = 2 + Math.floor(r() * 2), u0 = (r() - 0.5) * (fw - n);
      for (let i = 0; i < n; i++) {
        const u = u0 + (i - (n - 1) / 2) * 0.95;
        F.box(u, 0.35, S + 0.55, 0.9, 0.7, 0.7, '#b98a55', 0.03);
        F.mesh(new T.SphereGeometry(0.4, 8, 5).scale(1, 0.38, 0.75), CS.pick(r, ['#ff8a1f', '#e0262b', '#7ac74f', '#ffd34d', '#b5d65a']), u, 0.72, S + 0.55, 0.02);
      }
      api.addCol(F.col(u0, S + 0.55, n * 0.95, 0.72, 0, 0.75));
    }
  }

  function roof(F, b, A, half, ry, r, wall, api) {
    const spot = (m = 1.6) => [(r() * 2 - 1) * Math.max(0, A / 2 - m), (r() * 2 - 1) * Math.max(0, half - m)];
    const nAC = Math.floor(r() * 3);
    for (let i = 0; i < nAC; i++) {
      const [u, n] = spot();
      F.box(u, ry + 0.5, n, 1.6, 1.0, 1.2, '#d3cec4', 0.04);
      F.mesh(new T.CylinderGeometry(0.4, 0.4, 0.06, 12), '#55525a', u - 0.3, ry + 1.03, n, 0);
      api.addCol(F.col(u, n, 1.6, 1.2, ry, ry + 1));
    }
    if (r() < 0.45) {
      const [u, n] = spot(2);
      F.box(u, ry + 1.2, n, 2.4, 2.4, 2.4, tint(wall, -0.12), 0.06);
      F.box(u, ry + 2.47, n, 2.7, 0.15, 2.7, '#efe4d0', 0.04);
      F.box(u, ry + 1.0, n + 1.21, 0.9, 1.9, 0.04, '#5a4a48', 0);
      api.addCol(F.col(u, n, 2.4, 2.4, ry, ry + 2.55));
    }
    if (r() < 0.45) {
      const [u, n] = spot();
      F.box(u, ry + 2.2, n, 0.08, 4.4, 0.08, '#55525a', 0.015);
      F.box(u, ry + 3.6, n, 1.4, 0.05, 0.05, '#55525a', 0);
      F.box(u, ry + 4.1, n, 0.9, 0.05, 0.05, '#55525a', 0);
    }
    if (r() < 0.3) {
      const [u, n] = spot();
      const dish = new T.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4); dish.rotateX(-2.2);
      F.mesh(dish, '#ece9e2', u, ry + 1.0, n, 0.03);
      F.box(u, ry + 0.4, n, 0.08, 0.8, 0.08, '#55525a', 0);
    }
    if (r() < 0.35) {          // water tank on stilts
      const [u, n] = spot(2);
      F.mesh(new T.CylinderGeometry(1.2, 1.2, 2.2, 12), '#9a7b5f', u, ry + 2.3, n, 0.06);
      F.mesh(new T.ConeGeometry(1.3, 0.8, 12), '#7a5e46', u, ry + 3.8, n, 0.05);
      for (const [a, c] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) F.box(u + a, ry + 0.6, n + c, 0.12, 1.2, 0.12, '#4a4652', 0);
    }
    if (b.h > 9 && A > 7 && r() < 0.35) {    // billboard facing the street
      const W = Math.min(A - 1.5, 9), H = W / 2.3, yb = ry + 2.2, n = half - 1.4;
      for (const s of [-0.36, 0.36]) F.box(s * W, ry + (2.2 + H) / 2, n - 0.25, 0.2, 2.2 + H, 0.2, '#4a4652', 0.02);
      F.box(0, yb + H / 2, n - 0.08, W + 0.3, H + 0.3, 0.16, '#2b2833', 0.05);
      F.plane(adMat(Math.floor(r() * ADS.length)), 0, yb + H / 2, n + 0.01, W, H);
      F.box(0, yb - 0.1, n + 0.4, W, 0.08, 0.8, '#4a4652', 0.02);
      for (let q = 0; q <= 8; q++) F.box(-W / 2 + q * W / 8, yb + 0.35, n + 0.78, 0.04, 0.9, 0.04, '#4a4652', 0);
    }
  }

  // =====================================================================
  //  Streets: curbs, crosswalks, signals, furniture, parked cars
  // =====================================================================
  function prepStreets(def, api) {
    const W = api.W;
    if (W.streetInfo) return W.streetInfo;
    const list = (def.streets || []).map(s => {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      return Object.assign({}, s, { len, ux, uz, nx: -uz, nz: ux, rot: Math.atan2(ux, uz), gaps: [] });
    });
    const xs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j], den = A.ux * B.uz - A.uz * B.ux;
      if (Math.abs(den) < 1e-4) continue;
      const wx = B.x1 - A.x1, wz = B.z1 - A.z1;
      const s = (wx * B.uz - wz * B.ux) / den, t = (wx * A.uz - wz * A.ux) / den;
      if (s < 0 || s > A.len || t < 0 || t > B.len) continue;
      const sin = Math.abs(den);
      A.gaps.push([s, B.w / 2 / sin]); B.gaps.push([t, A.w / 2 / sin]);
      xs.push({ A, B, s, t, sin, x: A.x1 + A.ux * s, z: A.z1 + A.uz * s });
    }
    const pt = (S, s, off) => [S.x1 + S.ux * s + S.nx * off, S.z1 + S.uz * s + S.nz * off];
    const inGap = (S, s, pad) => S.gaps.some(([c, h]) => Math.abs(s - c) < h + pad);
    const inside = (x, z, m = 1) => Math.abs(x) < W.bounds - m && Math.abs(z) < W.bounds - m;
    const railNear = (x, z, m) => W.rails.some(rl => {
      if (Math.min(rl.a.y, rl.b.y) > 2.6) return false;
      const dx = rl.b.x - rl.a.x, dz = rl.b.z - rl.a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - rl.a.x) * dx + (z - rl.a.z) * dz) / l2));
      return Math.hypot(x - rl.a.x - dx * t, z - rl.a.z - dz * t) < m;
    });
    const blocked = (x, z, m, y = 3) => !inside(x, z, 2) || api.occupied(x, z, m, y) || railNear(x, z, m + 0.4);
    return (W.streetInfo = { list, xs, pt, inGap, inside, blocked });
  }

  city.dressStreets = (def, pal, api) => {
    if (def.dressing === false) return;
    const { add, addCol } = api, night = !!pal.night;
    const { list, xs, pt, inGap, inside, blocked } = prepStreets(def, api);
    const r = CS.rng(4242);
    const spawnClear = (x, z, m) => Math.hypot(x - def.spawn.x, z - def.spawn.z) < m;
    const flat = (geo, mat, x, z, y, rot) => { const m = new T.Mesh(geo, mat); m.rotation.set(-Math.PI / 2, rot, 0, 'YXZ'); m.position.set(x, y, z); return add(m); };

    // curbs (broken at crossings and wherever something already sits on the line)
    for (const S of list) for (const side of [-1, 1]) {
      const off = side * (S.w / 2 + 0.15);
      let start = null;
      for (let s = 0; s <= S.len + 0.01; s += 1) {
        const [x, z] = pt(S, s, off);
        const ok = s < S.len && !inGap(S, s, 0.2) && inside(x, z, 0) && !api.occupied(x, z, 0, 0.5);
        if (ok && start === null) start = s;
        if (!ok && start !== null) {
          const L = s - start, [cx, cz] = pt(S, start + L / 2, off);
          if (L >= 1) add(CS.at(CS.box(0.3, 0.2, L, '#d9d2c4', 0.02), cx, 0.1, cz)).rotation.y = S.rot;
          start = null;
        }
      }
      // manholes and drains
      for (let s = 8 + r() * 10; s < S.len; s += 18 + r() * 14) {
        const [x, z] = pt(S, s, side * (S.w / 4 + (r() - 0.5)));
        if (inGap(S, s, 3) || !inside(x, z)) continue;
        flat(new T.CircleGeometry(0.5, 14), decal('#37333d'), x, z, 0.045, 0);
      }
    }

    // intersections: plain asphalt patch, zebra crossings, stop lines, signals
    const plainMat = new Map();
    let signals = false;
    for (const C of xs) {
      const { A, B } = C;
      if (!inside(C.x, C.z, 0)) continue;
      if (!plainMat.has(A.w)) {
        const t = city.asphalt(pal, A.w, true).clone(); t.needsUpdate = true;
        plainMat.set(A.w, CS.toon('#ffffff', { map: t, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
      }
      flat(new T.PlaneGeometry(A.w, B.w / C.sin), plainMat.get(A.w), C.x, C.z, 0.035, A.rot);
      const traffic = A.cars !== false && B.cars !== false;
      for (const [S, s, O] of [[A, C.s, B], [B, C.t, A]]) {
        const g = O.w / 2 / C.sin;
        for (const e of [-1, 1]) {
          const [x, z] = pt(S, s + e * (g + 1.7), 0);
          if (!inside(x, z, 0)) continue;
          flat(new T.PlaneGeometry(S.w - 0.6, 2.6), zebraFor(S.w), x, z, 0.04, S.rot);
          if (traffic) {
            const [lx, lz] = pt(S, s + e * (g + 3.4), -e * S.w / 4);
            flat(new T.PlaneGeometry(S.w / 2 - 0.5, 0.45), decal('#f4f1ea'), lx, lz, 0.04, S.rot);
          }
        }
      }
      if (!traffic) continue;
      const ga = B.w / 2 / C.sin + 1.0, gb = A.w / 2 + 1.0;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = C.x + A.ux * a * ga + A.nx * b * gb, z = C.z + A.uz * a * ga + A.nz * b * gb;
        if (!inside(x, z, 2) || api.occupied(x, z, 0.4, 1)) continue;
        const overA = a * b > 0;
        const arm = overA ? [-A.nx * b, -A.nz * b] : [-A.ux * a, -A.uz * a];
        const face = overA ? [A.ux * a, A.uz * a] : [A.nx * b, A.nz * b];
        const named = overA ? A : B;
        signalPole(x, z, arm, face, (overA ? A.w : B.w) * 0.55, named, phaseOf(named), api);
        signals = true;
      }
    }
    if (signals) {
      const L = api.W.lights = { t: 3, state: grp => lightOf(L.t, grp) };
      const show = () => { for (const g of ['NS', 'EW']) { const st = L.state(g); ['red', 'amber', 'green'].forEach((c, i) => setLamp(g, i, c === st)); } };
      show();
      api.W.anim.push(dt => { L.t += dt; show(); });
    }

    // furniture along both sidewalks, then parked cars along both curbs
    for (const S of list) {
      if (S.props === false) continue;
      for (const side of [-1, 1]) {
        const off = side * (S.w / 2 + 0.85);
        const rot = Math.atan2(-S.nx * side, -S.nz * side);   // prop's local +z faces the street
        const at = (s, m) => {
          const [x, z] = pt(S, s, off);
          if (inGap(S, s, 3) || spawnClear(x, z, 4) || blocked(x, z, m)) return null;
          return [x, z];
        };
        for (let s = (side > 0 ? 17 : 6); s < S.len; s += 22) {
          const p = at(s, 0.5); if (p) lamp(p[0], p[1], rot, night, api);
        }
        for (let s = 3 + r() * 4; s < S.len; s += 5 + r() * 5) {
          const k = r();
          const kind = k < 0.13 ? 'hydrant' : k < 0.27 ? 'trash' : k < 0.38 ? 'news' : k < 0.48 && S.cars !== false ? 'meter'
            : k < 0.58 ? 'bench' : k < 0.7 ? 'planter' : k < 0.82 ? 'tree' : k < 0.86 ? 'mailbox' : k < 0.89 ? 'busstop' : null;
          if (!kind) continue;
          const p = at(s, PROP_R[kind]);
          if (p) PROPS[kind](frameAt(p[0], p[1], rot, add), api, r, night);
        }
        if (S.cars === false) continue;
        for (let s = 5 + r() * 4; s < S.len; s += 6.6 + r() * 2.2) {
          if (r() > (S.carChance ?? 0.42) || inGap(S, s, 7)) continue;
          const [x, z] = pt(S, s, side * (S.w / 2 - 1.25));
          let ok = !spawnClear(x, z, 9);
          for (const d of [-2.6, 0, 2.6]) { const [qx, qz] = pt(S, s + d, side * (S.w / 2 - 1.25)); if (blocked(qx, qz, 1.1, 1)) ok = false; }
          if (!ok) continue;
          parkedCar(x, z, S.rot + (side > 0 ? 0 : Math.PI), r, night, api);
        }
      }
    }
  };
  // Street paint: offset towards the camera so it never fights the asphalt.
  const decals = {}, zebras = {};
  const decal = c => decals[c] || (decals[c] = CS.toon(c, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  function zebraFor(w) {
    if (zebras[w]) return zebras[w];
    const m = zebraMat().clone();
    m.map = zebraMat().map.clone(); m.map.needsUpdate = true; m.map.repeat.set(Math.round((w - 0.6) / 1.1), 1);
    return (zebras[w] = m);
  }

  // Traffic lights: every signal facing north–south traffic shares three lamp materials, and so
  // does every one facing east–west, so the whole town's lights change by editing six materials.
  const LAMP = ['#ff3b30', '#ffb020', '#3ddc84'], CYCLE = 28;   // 9 s green, 2.5 s amber, 2.5 s all-red
  const phaseOf = S => Math.abs(S.ux) > Math.abs(S.uz) ? 'EW' : 'NS';
  function lightOf(t, grp) {
    const q = ((t % CYCLE) - (grp === 'NS' ? 0 : CYCLE / 2) + CYCLE) % CYCLE;
    return q < 9 ? 'green' : q < 11.5 ? 'amber' : 'red';
  }
  const lamps = {};
  const lampMat = (g, i) => lamps[g + i] || (lamps[g + i] = CS.toon(LAMP[i], { emissive: new T.Color(LAMP[i]), emissiveIntensity: 1 }));
  function setLamp(g, i, on) {
    const m = lampMat(g, i);
    m.color.set(on ? LAMP[i] : tint(LAMP[i], -0.6)); m.emissiveIntensity = on ? 1 : 0;
  }
  city.lightOf = lightOf; city.phaseOf = phaseOf;

  function signalPole(x, z, arm, face, len, street, grp, api) {
    const { add, addCol, addRail } = api, metal = '#59616b', Y = 5.9;
    add(CS.at(CS.mesh(new T.CylinderGeometry(0.13, 0.16, Y + 0.3, 8), metal, 0.03), x, (Y + 0.3) / 2, z));
    add(CS.at(CS.mesh(new T.CylinderGeometry(0.3, 0.34, 0.5, 8), metal, 0.03), x, 0.25, z));
    const ex = x + arm[0] * len, ez = z + arm[1] * len;
    add(CS.beam([x, Y, z], [ex, Y, ez], 0.16, metal, 0.03));
    add(CS.beam([x, Y - 0.9, z], [x + arm[0] * 1.6, Y - 0.05, z + arm[1] * 1.6], 0.07, metal, 0));
    addRail([x, Y + 0.08, z], [ex, Y + 0.08, ez], { coins: false });
    addCol({ x, z, w: 0.45, d: 0.45, y0: 0, y1: Y + 0.3 });
    const rot = Math.atan2(face[0], face[1]);
    for (const t of [0.55, 0.95]) {
      const F = frameAt(x + arm[0] * len * t, z + arm[1] * len * t, rot, add);
      F.box(0, Y - 0.75, 0, 0.44, 1.2, 0.34, '#2e3138', 0.03);
      F.box(0, Y - 0.08, 0, 0.06, 0.2, 0.06, metal, 0);
      LAMP.forEach((c, i) => {
        F.mesh(new T.CylinderGeometry(0.13, 0.13, 0.06, 12).rotateX(Math.PI / 2), lampMat(grp, i), 0, Y - 0.38 - i * 0.37, 0.18, 0);
        F.box(0, Y - 0.27 - i * 0.37, 0.25, 0.32, 0.04, 0.14, '#2e3138', 0);
      });
    }
    // pedestrian signal and a street-name sign
    const P = frameAt(x, z, Math.atan2(arm[0], arm[1]), add);
    P.box(0, 2.9, 0.25, 0.36, 0.36, 0.22, '#2e3138', 0.02);
    P.box(0, 2.9, 0.37, 0.24, 0.24, 0.02, glowMat('#ff8a3d', 0.9), 0);
    if (street.name) {
      const N = frameAt(x, z, street.rot + Math.PI / 2, add);
      N.plane(streetSignMat(street.name), 0, 4.75, 0.02, 2.4, 0.42);
      N.plane(streetSignMat(street.name), 0, 4.75, -0.02, 2.4, 0.42).rotation.y += Math.PI;
    }
  }
  const signMats = {};
  function streetSignMat(name) {
    if (signMats[name]) return signMats[name];
    const [c, x] = canvas(512, 90);
    x.fillStyle = '#1f6b45'; x.fillRect(0, 0, 512, 90);
    x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.strokeRect(6, 6, 500, 78);
    x.fillStyle = '#ffffff'; x.font = `800 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(name, 256, 48, 480);
    return (signMats[name] = new T.MeshBasicMaterial({ map: texOf(c) }));
  }

  // Chinatown-style street lamp: green pole with a lantern and a pagoda cap.
  function lamp(x, z, rot, night, api) {
    const F = frameAt(x, z, rot, api.add), green = '#2f5d50';
    F.mesh(new T.CylinderGeometry(0.3, 0.34, 0.5, 8), green, 0, 0.25, 0, 0.03);
    F.mesh(new T.CylinderGeometry(0.09, 0.12, 5.4, 8), green, 0, 2.9, 0, 0.03);
    F.box(0, 5.2, 0.45, 0.08, 0.08, 0.9, green, 0.02);
    F.box(0, 5.85, 0, 0.55, 0.85, 0.55, night ? glowMat('#ffe3a0', 1) : '#fff1c9', 0.04);
    F.box(0, 5.4, 0, 0.7, 0.12, 0.7, '#c8232c', 0.02);
    const cap = new T.ConeGeometry(0.62, 0.5, 4); cap.rotateY(Math.PI / 4);
    F.mesh(cap, '#c8232c', 0, 6.5, 0, 0.03);
    F.mesh(new T.SphereGeometry(0.1, 8, 6), '#ffd34d', 0, 6.82, 0, 0);
    F.mesh(new T.SphereGeometry(0.2, 10, 8).scale(1, 1.2, 1), night ? glowMat('#ff4a1f', 0.8) : '#e0262b', 0, 4.95, 0.85, 0.03);
    api.addCol({ x, z, w: 0.5, d: 0.5, y0: 0, y1: 6.8 });
  }

  const PROP_R = { hydrant: 0.4, trash: 0.5, news: 0.9, meter: 0.3, bench: 1.0, planter: 0.8, tree: 0.6, mailbox: 0.5, busstop: 2.0 };
  const PROPS = {
    hydrant(F, api, r) {
      const c = CS.pick(r, ['#d8443a', '#f2c14e', '#e8e4da']);
      F.mesh(new T.CylinderGeometry(0.17, 0.2, 0.6, 10), c, 0, 0.3, 0, 0.03);
      F.mesh(new T.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), c, 0, 0.6, 0, 0.02);
      F.mesh(new T.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateZ(Math.PI / 2), tint(c, -0.2), 0, 0.42, 0, 0.02);
      F.mesh(new T.CylinderGeometry(0.09, 0.09, 0.14, 8).rotateX(Math.PI / 2), tint(c, -0.2), 0, 0.4, 0.17, 0.02);
      api.addCol(F.col(0, 0, 0.5, 0.5, 0, 0.7));
    },
    trash(F, api) {
      F.mesh(new T.CylinderGeometry(0.33, 0.29, 0.95, 12), '#3d6b4f', 0, 0.48, 0, 0.03);
      F.mesh(new T.CylinderGeometry(0.36, 0.36, 0.1, 12), '#2c4f3a', 0, 0.98, 0, 0.02);
      F.box(0, 0.6, 0.31, 0.3, 0.2, 0.02, '#f2c14e', 0);
      api.addCol(F.col(0, 0, 0.7, 0.7, 0, 1.03));
    },
    news(F, api, r) {
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * 0.56, c = CS.pick(r, ['#2a6fb0', '#c8232c', '#f2c14e', '#e8e4da', '#1f8a6a']);
        F.box(u, 0.55, 0, 0.5, 0.75, 0.45, c, 0.025);
        F.box(u, 0.6, 0.23, 0.36, 0.3, 0.02, '#c9d6e4', 0);
        F.box(u, 0.08, 0, 0.08, 0.16, 0.08, '#55525a', 0);
      }
      api.addCol(F.col(0, 0, n * 0.56, 0.5, 0, 0.93));
    },
    meter(F, api) {
      F.box(0, 0.6, 0, 0.07, 1.2, 0.07, '#55525a', 0.015);
      F.box(0, 1.3, 0, 0.22, 0.32, 0.18, '#7d8590', 0.02);
      F.box(0, 1.33, 0.1, 0.14, 0.1, 0.02, '#c9e8ff', 0);
      api.addCol(F.col(0, 0, 0.25, 0.25, 0, 1.45));
    },
    bench(F, api, r) {
      const c = CS.pick(r, ['#2f5d50', '#8a4b2e', '#2a4f7a']);
      F.box(0, 0.45, 0, 1.8, 0.08, 0.5, c, 0.025);
      F.box(0, 0.8, -0.24, 1.8, 0.4, 0.07, c, 0.025);
      for (const s of [-0.75, 0.75]) F.box(s, 0.22, 0, 0.07, 0.44, 0.45, '#3b3542', 0.015);
      api.addCol(F.col(0, 0, 1.8, 0.55, 0, 0.5));
      const [ax, az] = F.w(-0.9, 0.24), [bx, bz] = F.w(0.9, 0.24);
      api.addRail([ax, 0.5, az], [bx, 0.5, bz], { coins: false });
    },
    planter(F, api, r) {
      F.box(0, 0.32, 0, 1.4, 0.64, 1.4, '#cbbfa8', 0.04);
      F.box(0, 0.66, 0, 1.2, 0.05, 1.2, '#5a3f2d', 0);
      F.mesh(new T.IcosahedronGeometry(0.62, 0).scale(1, 0.75, 1), CS.pick(r, ['#3f9a4f', '#2f7d40', '#4fae5a']), 0, 1.05, 0, 0.04);
      if (r() < 0.5) F.mesh(new T.IcosahedronGeometry(0.28, 0), '#e05a8a', 0.35, 1.3, 0.25, 0.02);
      api.addCol(F.col(0, 0, 1.4, 1.4, 0, 0.66));
    },
    tree(F, api, r) {
      F.box(0, 0.02, 0, 1.2, 0.04, 1.2, '#4b4650', 0);
      F.mesh(new T.CylinderGeometry(0.13, 0.18, 3, 7), '#6e5038', 0, 1.5, 0, 0.03);
      const g = CS.pick(r, [['#3f9a4f', '#2f7d40'], ['#4fae5a', '#3a8a45'], ['#5aa86a', '#2f7d50']]);
      F.mesh(new T.IcosahedronGeometry(1.25, 0), g[0], 0, 3.6, 0, 0.05);
      F.mesh(new T.IcosahedronGeometry(0.95, 0), g[1], 0.7, 3.2, 0.3, 0.04);
      F.mesh(new T.IcosahedronGeometry(0.85, 0), g[1], -0.6, 4.2, -0.3, 0.04);
      api.addCol(F.col(0, 0, 0.45, 0.45, 0, 3));
    },
    mailbox(F, api) {
      F.box(0, 0.75, 0, 0.55, 0.7, 0.5, '#2a4f9a', 0.03);
      F.mesh(new T.CylinderGeometry(0.25, 0.25, 0.55, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), '#2a4f9a', 0, 1.1, 0, 0.02);
      for (const s of [-0.2, 0.2]) F.box(s, 0.2, 0, 0.06, 0.4, 0.4, '#2a2530', 0);
      api.addCol(F.col(0, 0, 0.6, 0.55, 0, 1.35));
    },
    busstop(F, api, r, night) {
      const c = '#2f5d50';
      for (const s of [-1.6, 1.6]) F.box(s, 1.25, -0.5, 0.1, 2.5, 0.1, c, 0.02);
      F.box(0, 2.55, 0, 3.6, 0.12, 1.5, c, 0.04);
      F.box(0, 1.4, -0.55, 3.2, 1.6, 0.05, '#bcd3de', 0.02);
      F.box(0, 0.45, -0.3, 2.6, 0.08, 0.45, '#c9c4ba', 0.02);
      F.plane(adMat(Math.floor(r() * ADS.length)), 1.0, 1.4, -0.52, 1.1, 1.5);
      api.addCol(F.col(0, 0, 3.6, 1.5, 2.45, 2.61));
      api.addCol(F.col(0, -0.55, 3.2, 0.2, 0, 2.45));
      const [ax, az] = F.w(-1.8, 0.75), [bx, bz] = F.w(1.8, 0.75);
      api.addRail([ax, 2.61, az], [bx, 2.61, bz], { coins: true });
      void night;
    },
  };

  // Vehicles: generic boxy designs built around their own origin, nose towards local +z.
  // Returns the group and the solid boxes (local) so parked and moving vehicles share the model.
  const CAR_COLORS = ['#e8e4da', '#c94f4f', '#4f7fc9', '#2f3440', '#9bb8a8', '#e0a640', '#b7b9c0', '#6a4f8a', '#f3f3f0', '#7fb7a4'];
  const BUS_COLORS = [['#2a6fb0', '#ffd34d'], ['#c8232c', '#fff4dc'], ['#1f8a6a', '#f2c14e'], ['#f2c14e', '#16131c']];
  function prism(pts, width) {
    const sh = new T.Shape(); pts.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b)));
    const g = new T.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(width / 2, 0, 0);
    return g;
  }
  function vehicle(type, r, night) {
    const g = new T.Group(), F = frameAt(0, 0, 0, o => { g.add(o); return o; });
    const color = type === 'taxi' ? '#f2c14e' : CS.pick(r, CAR_COLORS);
    const glass = night ? '#3a3550' : '#2b3550';
    const head = night ? glowMat('#fff6d0', 0.9) : '#fff6d0', tail = glowMat('#e0262b', night ? 0.9 : 0.35);
    const wheel = (x, z, rad = 0.34) => {
      F.mesh(new T.CylinderGeometry(rad, rad, 0.26, 14).rotateZ(Math.PI / 2), '#1d1b22', x, rad, z, 0.02);
      F.mesh(new T.CylinderGeometry(rad * 0.5, rad * 0.5, 0.28, 10).rotateZ(Math.PI / 2), '#c9ccd2', x, rad, z, 0);
    };
    if (type === 'bus') {
      const [body, band] = CS.pick(r, BUS_COLORS), W = 2.5, L = 10.5, H = 3.1;
      F.box(0, (0.4 + H) / 2, 0, W, H - 0.4, L, body, 0.06);
      F.box(0, 2.05, 0, W + 0.03, 0.95, L - 1.6, glass, 0);
      for (let i = 0; i <= 7; i++) F.box(0, 2.05, -L / 2 + 0.8 + i * (L - 1.6) / 7, W + 0.06, 0.95, 0.12, body, 0);
      F.box(0, 1.15, 0, W + 0.04, 0.3, L - 0.2, band, 0);
      F.box(0, 1.95, L / 2 + 0.02, W - 0.3, 1.3, 0.06, glass, 0);
      F.box(0, 2.85, L / 2 + 0.03, W - 0.7, 0.3, 0.05, night ? glowMat('#ffb020', 0.9) : '#ffb020', 0);
      F.box(0, 0.55, 0, W + 0.06, 0.25, L + 0.12, '#3b3a40', 0.02);
      F.box(0, H + 0.25, -1.5, 1.6, 0.5, 2.6, '#d9d6cf', 0.04);
      for (const sx of [-1, 1]) {
        for (const z of [L / 2 - 1.8, -L / 2 + 1.9, -L / 2 + 3.0]) wheel(sx * (W / 2 - 0.15), z, 0.45);
        F.box(sx * (W / 2 - 0.35), 0.95, L / 2 + 0.03, 0.35, 0.2, 0.04, head, 0);
        F.box(sx * (W / 2 - 0.35), 0.95, -L / 2 - 0.03, 0.35, 0.25, 0.04, tail, 0);
      }
      return { g, W, L, top: H, cols: [[0, 0, W, L, 0, H]] };
    }
    const dims = { sedan: [1.8, 4.4], hatch: [1.72, 3.8], van: [1.95, 4.8], taxi: [1.8, 4.4], truck: [2.2, 6.4] }[type];
    const [W, L] = dims, bodyTop = type === 'van' ? 1.3 : type === 'truck' ? 1.15 : 0.95;
    F.box(0, (0.28 + bodyTop) / 2, 0, W, bodyTop - 0.28, L, color, 0.04);
    F.box(0, 0.42, 0, W + 0.04, 0.2, L + 0.1, '#3b3a40', 0.02);
    let top = bodyTop, cols;
    if (type === 'van') {
      F.mesh(prism([[-L / 2 + 0.05, 0], [L / 2 - 0.95, 0], [L / 2 - 1.3, 0.75], [-L / 2 + 0.05, 0.75]], W - 0.1), color, 0, bodyTop, 0, 0.04);
      F.mesh(prism([[-L / 2 + 0.6, 0.12], [L / 2 - 0.92, 0.12], [L / 2 - 1.2, 0.6], [-L / 2 + 0.6, 0.6]], W - 0.06), glass, 0, bodyTop, 0, 0);
      top = bodyTop + 0.75;
      cols = [[0, 0, W, L, 0, bodyTop], [0, -0.4, W - 0.2, L - 1.2, bodyTop, top]];
    } else if (type === 'truck') {
      F.mesh(prism([[L / 2 - 2.0, 0], [L / 2 - 0.05, 0], [L / 2 - 0.25, 0.9], [L / 2 - 2.0, 0.9]], W - 0.1), '#e8e4da', 0, bodyTop, 0, 0.04);
      F.mesh(prism([[L / 2 - 1.2, 0.3], [L / 2 - 0.12, 0.3], [L / 2 - 0.28, 0.8], [L / 2 - 1.2, 0.8]], W - 0.06), glass, 0, bodyTop, 0, 0);
      F.box(0, bodyTop + 1.1, -1.0, W + 0.1, 2.2, L - 2.2, color, 0.05);
      F.box(0, bodyTop + 1.1, -1.0 + (L - 2.2) / 2 + 0.01, W - 0.3, 1.6, 0.02, tint(color, 0.3), 0);
      top = bodyTop + 0.9;
      cols = [[0, 0, W, L, 0, bodyTop], [0, -1.0, W + 0.1, L - 2.2, bodyTop, bodyTop + 2.2], [0, L / 2 - 1.0, W - 0.1, 1.95, bodyTop, top]];
    } else {
      const hatch = type === 'hatch', c0 = hatch ? -L / 2 + 0.25 : -L / 2 + 0.95, c1 = L / 2 - 1.25;
      F.mesh(prism([[c0, 0], [c1, 0], [c1 - 0.5, 0.6], [c0 + (hatch ? 0.15 : 0.45), 0.6]], W - 0.18), color, 0, bodyTop, 0, 0.04);
      F.mesh(prism([[c0 - 0.03, 0.08], [c1 + 0.03, 0.08], [c1 - 0.42, 0.52], [c0 + (hatch ? 0.12 : 0.4), 0.52]], W - 0.12), glass, 0, bodyTop, 0, 0);
      top = bodyTop + 0.6;
      if (type === 'taxi') {
        F.box(0, top + 0.15, -0.2, 0.7, 0.26, 0.3, night ? glowMat('#fff4c2', 0.8) : '#fff4c2', 0.02);
        F.box(0, (0.28 + bodyTop) / 2, 0, W + 0.02, 0.12, L * 0.8, '#16131c', 0);
      }
      cols = [[0, 0, W, L, 0, bodyTop], [0, -0.15, W - 0.2, 2.0, bodyTop, top]];
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      wheel(sx * (W / 2 - 0.12), sz * (L / 2 - 0.85));
      F.box(sx * (W / 2 - 0.25), bodyTop - 0.22, sz * (L / 2 + 0.01), 0.36, 0.16, 0.04, sz > 0 ? head : tail, 0);
    }
    return { g, W, L, top, cols };
  }
  const carType = (r, bus = 0) => { const k = r(); return k < bus ? 'bus' : k < 0.45 ? 'sedan' : k < 0.63 ? 'hatch' : k < 0.78 ? 'van' : k < 0.9 ? 'taxi' : 'truck'; };

  // Parked cars are static (and get batched). Their roofs are solid, so you can land on them.
  function parkedCar(x, z, rot, r, night, api) {
    const v = vehicle(carType(r), r, night);
    v.g.position.set(x, 0, z); v.g.rotation.y = rot;
    api.add(v.g);
    const F = frameAt(x, z, rot, api.add);
    v.cols.forEach(([lx, lz, w, d, y0, y1]) => api.addCol(F.col(lx, lz, w, d, y0, y1)));
  }

  // =====================================================================
  //  Traffic: cars and buses loop up one side of a street and back down the other,
  //  U-turning at the ends. They queue, stop at red lights and brake for the skater.
  // =====================================================================
  city.traffic = (def, pal, api) => {
    const total = def.traffic ?? 14;
    if (!total || def.dressing === false) return;
    const { list, xs, pt } = prepStreets(def, api);
    const W = api.W, night = !!pal.night, r = CS.rng(9091);
    const routes = [];
    for (const S of list) {
      if (S.cars === false) continue;
      const lo = Math.max(1.6, S.w / 2 - 3.9);
      // the longest stretch where both lanes are clear of anything solid
      let best = null, st = null;
      for (let s = 0; s <= S.len + 0.01; s += 1) {
        const free = s < S.len && [-1, 1].every(d => { const [x, z] = pt(S, s, d * lo); return !api.occupied(x, z, 1.0, 1.6); });
        if (free && st === null) st = s;
        if (!free && st !== null) { if (!best || s - st > best[1] - best[0]) best = [st, s]; st = null; }
      }
      if (!best || best[1] - best[0] < 50) continue;
      const span = [best[0] + lo + 2, best[1] - lo - 2];
      const stops = xs.filter(C => C.A === S || C.B === S).map(C => {
        const other = C.A === S ? C.B : C.A, s = C.A === S ? C.s : C.t;
        return { s, g: other.w / 2 / C.sin + 3.6 };
      }).filter(c => c.s > span[0] && c.s < span[1]);
      routes.push({ S, lo, span, stops, phase: phaseOf(S), len: 2 * (span[1] - span[0]) + Math.PI * lo * 2 });
      const [ax, az] = pt(S, best[0], 0), [bx, bz] = pt(S, best[1], 0);
      (W.keepClear = W.keepClear || []).push({ a: [ax, az], b: [bx, bz], r: lo + 1.6 });
    }
    if (!routes.length) return;
    const sum = routes.reduce((a, b) => a + b.len, 0), cars = [];
    for (const R of routes) {
      const n = Math.max(1, Math.round(total * R.len / sum)), L1 = R.span[1] - R.span[0];
      for (let i = 0; i < n; i++) {
        const type = carType(r, 0.15), v = vehicle(type, r, night);
        const g = v.g; g.userData.dynamic = true; CS.compact(g);
        g.traverse(o => { if (o.isMesh && o.material !== CS.OUTLINE) o.castShadow = true; });
        api.add(g);
        const cols = v.cols.map(([lx, lz, w, d, y0, y1]) => ({ lx, lz, c: api.addCol({ x: 0, z: 0, w, d, y0, y1, dynamic: true }) }));
        // spread evenly around the loop
        const u = (i + r() * 0.5) / n * 2;
        const car = { R, v, g, cols, dir: u < 1 ? 1 : -1, s: R.span[0] + (u % 1) * L1, turn: -1, speed: 0,
          vmax: type === 'bus' ? 6.5 : 7.5 + r() * 3, honk: 0, x: 0, z: 0, rot: 0 };
        if (car.dir < 0) car.s = R.span[1] - (u % 1) * L1;
        cars.push(car);
      }
    }
    const place = c => {
      const { S, lo, span } = c.R;
      let s, off, hx, hz;
      if (c.turn < 0) { s = c.s; off = c.dir * lo; hx = S.ux * c.dir; hz = S.uz * c.dir; }
      else {          // half circle from the +dir lane to the other one
        const a = c.turn * Math.PI, end = c.dir > 0 ? span[1] : span[0];
        s = end + c.dir * lo * Math.sin(a); off = c.dir * lo * Math.cos(a);
        const ds = c.dir * Math.cos(a), dn = -c.dir * Math.sin(a);
        hx = S.ux * ds + S.nx * dn; hz = S.uz * ds + S.nz * dn;
      }
      const [x, z] = pt(S, s, off), rot = Math.atan2(hx, hz);
      const cs = Math.cos(rot), sn = Math.sin(rot);
      c.g.position.set(x, 0, z); c.g.rotation.y = rot;
      for (const { lx, lz, c: col } of c.cols) {
        const nx = x + lx * cs + lz * sn, nz = z - lx * sn + lz * cs;
        col.dx = nx - col.x; col.dz = nz - col.z; col.x = nx; col.z = nz;
        col.rot = rot; col.c = cs; col.s = sn;
      }
      c.x = x; c.z = z; c.rot = rot;
    };
    cars.forEach(c => { place(c); c.cols.forEach(k => { k.c.dx = k.c.dz = 0; }); });

    W.traffic = cars;
    W.anim.push(dt => {
      const P = api.player(), lights = W.lights;
      for (const c of cars) {
        const { S, lo, span, stops, phase } = c.R;
        let want = c.vmax;
        if (c.turn < 0) {
          // queue behind the car ahead in this lane
          for (const o of cars) {
            if (o === c || o.R !== c.R) continue;
            if (o.dir !== c.dir) continue;
            const ahead = o.turn < 0 ? (o.s - c.s) * c.dir : ((c.dir > 0 ? span[1] : span[0]) - c.s) * c.dir + 2;
            if (ahead <= 0) continue;
            const gap = ahead - (o.v.L + c.v.L) / 2;
            if (gap < 12) want = Math.min(want, Math.max(0, gap - 2.5) * 1.2);
          }
          // red and amber lights: stop at the line unless too close to stop
          if (lights && lights.state(phase) !== 'green') for (const st of stops) {
            const line = st.s - c.dir * st.g, d = (line - c.s) * c.dir - c.v.L / 2;
            if (d > -0.5 && d < 26 && !(lights.state(phase) === 'amber' && d < 5)) want = Math.min(want, Math.max(0, d - 0.3) * 0.9);
          }
          // the skater in the lane ahead
          if (P && P.bail <= 0 && P.y < c.v.top + 0.3) {
            const dx = P.x - c.x, dz = P.z - c.z, fw = dx * Math.sin(c.rot) + dz * Math.cos(c.rot), sd = dx * Math.cos(c.rot) - dz * Math.sin(c.rot);
            if (Math.abs(sd) < c.v.W / 2 + 0.9 && fw > 0 && fw < c.v.L / 2 + 9) {
              want = Math.min(want, Math.max(0, fw - c.v.L / 2 - 2.5) * 1.1);
              if (c.speed < 1 && c.honk <= 0 && api.playing()) { c.honk = 3.5; api.sfx('horn'); }
            }
          }
        }
        c.honk -= dt;
        c.speed += Math.max(-10 * dt, Math.min(3.5 * dt, want - c.speed));
        if (c.turn < 0) {
          c.s += c.dir * c.speed * dt;
          if ((c.dir > 0 && c.s >= span[1]) || (c.dir < 0 && c.s <= span[0])) { c.s = c.dir > 0 ? span[1] : span[0]; c.turn = 0; }
        } else {
          c.turn += Math.max(c.speed, 3) * dt / (Math.PI * lo);
          if (c.turn >= 1) { c.turn = -1; c.dir = -c.dir; }
        }
        place(c);
        // hit the skater: knock them down, unless they are on the roof
        if (P && api.playing() && P.bail <= 0 && !P.grind && c.speed > 1.5) {
          const dx = P.x - c.x, dz = P.z - c.z, cs = Math.cos(c.rot), sn = Math.sin(c.rot);
          const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
          if (Math.abs(lx) < c.v.W / 2 + 0.3 && Math.abs(lz) < c.v.L / 2 + 0.3 && P.y < c.v.top - 0.4) {
            const px = (lx >= 0 ? 1 : -1) * (c.v.W / 2 + 0.8);
            P.x = c.x + px * cs + lz * sn; P.z = c.z - px * sn + lz * cs;
            api.bail('BAIL! Watch the traffic');
          }
        }
      }
    });
  };

  // =====================================================================
  //  Pedestrians
  // =====================================================================
  const SKIN = ['#f1c9a5', '#e0b08a', '#c58c5c', '#9a6440', '#6e4630', '#f3d9c0', '#d9a37a'];
  const SHIRTS = ['#e0262b', '#2a6fb0', '#f2c14e', '#1f8a6a', '#e98aa0', '#f4f1ea', '#16131c', '#ff8a3d', '#7fb7a4', '#c792ea', '#5ab8ff', '#ffffff'];
  const JACKETS = ['#2b2d42', '#5c4b3b', '#8a2f3a', '#2f5d50', '#c9b38a', '#16131c', '#4a5a7a', '#b2306b'];
  const PANTS = ['#2b2d42', '#16131c', '#4a5a7a', '#8a6f5a', '#5c4b3b', '#d9d2c4', '#2f5d50', '#3e5c8a'];
  const HAIR = ['#1a1210', '#2e2018', '#5b3a24', '#16131c', '#7a4a2a', '#c9a15a'];
  const GREY = ['#cfcac2', '#e8e4dc', '#a9a49c'];
  const KINDS = [['adult', 0.38], ['shopper', 0.15], ['elder', 0.15], ['teen', 0.12], ['tourist', 0.1], ['kid', 0.1]];

  // A townsperson: jointed hips and shoulders, a face, clothes, hair or a hat, and something to carry.
  function person(r) {
    let kind = 'adult', q = r();
    for (const [k, w] of KINDS) { if (q < w) { kind = k; break; } q -= w; }
    const elder = kind === 'elder', kid = kind === 'kid';
    const C = { skin: CS.pick(r, SKIN), shirt: CS.pick(r, SHIRTS), jacket: CS.pick(r, JACKETS), pants: CS.pick(r, PANTS),
      hair: elder ? CS.pick(r, GREY) : CS.pick(r, HAIR), shoe: CS.pick(r, ['#16131c', '#f4f1ea', '#8a4b2e', '#c8232c']) };
    const top = kid ? CS.pick(r, ['tee', 'tee', 'hoodie']) : elder ? CS.pick(r, ['jacket', 'jacket', 'cardigan']) : kind === 'teen' ? CS.pick(r, ['hoodie', 'tee']) : CS.pick(r, ['tee', 'jacket', 'tee', 'dress', 'hoodie']);
    const bottom = top === 'dress' ? 'skirt' : CS.pick(r, kind === 'tourist' || kid ? ['shorts', 'pants'] : ['pants', 'pants', 'pants', 'skirt', 'shorts']);
    const upperC = top === 'jacket' || top === 'cardigan' ? C.jacket : C.shirt;
    const seg = (len, a, b, c, t = 0.018) => { const g = new T.CylinderGeometry(a, b, len, 10); g.translate(0, -len / 2, 0); return CS.mesh(g, c, t); };
    const ball = (rad, c, sx = 1, sy = 1, sz = 1, t = 0.015) => CS.mesh(new T.SphereGeometry(rad, 12, 9).scale(sx, sy, sz), c, t);
    const cyl = (a, b, h, c, sz = 1, t = 0.02) => CS.mesh(new T.CylinderGeometry(a, b, h, 14).scale(1, 1, sz), c, t);
    const at = CS.at, grp = (x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); return g; };

    const root = new T.Group(), body = new T.Group();
    root.add(body); root.userData.dynamic = true;
    body.scale.setScalar(kid ? 0.62 + r() * 0.08 : kind === 'teen' ? 0.94 : 0.92 + r() * 0.16);
    // legs
    const leg = side => {
      const g = grp(side * 0.09, 0.88, 0);
      if (bottom === 'shorts') { g.add(seg(0.3, 0.08, 0.072, C.pants)); g.add(at(seg(0.52, 0.058, 0.048, C.skin), 0, -0.3, 0)); }
      else if (bottom === 'skirt') g.add(seg(0.82, 0.062, 0.048, top === 'dress' ? C.skin : CS.pick(r, ['#16131c', '#4a3a6a', C.skin])));
      else g.add(seg(0.82, 0.078, 0.062, C.pants));
      g.add(at(ball(1, C.shoe, 0.07, 0.05, 0.125, 0.015), 0, -0.83, 0.04));
      CS.compact(g); body.add(g); return g;
    };
    const legL = leg(1), legR = leg(-1);
    // upper body pivots at the hips so elders can stoop
    const upper = grp(0, 0.9, 0); body.add(upper);
    const U = (m, x, y, z) => { upper.add(at(m, x, y - 0.9, z)); return m; };
    U(cyl(0.155, 0.16, 0.14, bottom === 'skirt' || top === 'dress' ? (top === 'dress' ? C.shirt : C.pants) : C.pants, 0.75), 0, 0.92, 0);
    if (bottom === 'skirt') U(cyl(0.15, 0.27, 0.44, top === 'dress' ? C.shirt : CS.pick(r, ['#c8232c', '#16131c', '#4a3a6a', '#e98aa0', '#f2c14e']), 0.8), 0, 0.72, 0);
    U(cyl(0.18, 0.15, 0.52, upperC, 0.68, 0.025), 0, 1.17, 0);
    if (top === 'jacket' || top === 'cardigan') {
      U(CS.box(0.1, 0.48, 0.02, C.shirt, 0), 0, 1.18, 0.112);
      for (const s of [-1, 1]) U(CS.box(0.05, 0.16, 0.03, upperC, 0), s * 0.07, 1.36, 0.11).rotation.z = s * 0.4;
      if (top === 'cardigan') for (let i = 0; i < 3; i++) U(ball(0.012, '#e8d9b5', 1, 1, 1, 0), 0.06, 1.3 - i * 0.12, 0.12);
    } else if (top === 'hoodie') {
      U(ball(0.15, upperC, 1, 0.65, 0.8, 0.02), 0, 1.42, -0.1);
      U(CS.box(0.2, 0.12, 0.03, new T.Color(upperC).multiplyScalar(0.8).getStyle(), 0), 0, 1.05, 0.11);
      for (const s of [-1, 1]) U(CS.box(0.012, 0.12, 0.012, '#f4f1ea', 0), s * 0.04, 1.33, 0.12);
    } else if (top === 'tee' && r() < 0.5) U(CS.box(0.14, 0.12, 0.02, CS.pick(r, ['#ffffff', '#ffd34d', '#16131c', '#ff4fa0']), 0), 0, 1.25, 0.115);
    for (const s of [-1, 1]) U(ball(0.072, upperC, 1, 0.9, 0.9), s * 0.19, 1.4, 0);
    U(seg(0.08, 0.05, 0.055, C.skin), 0, 1.47, 0);
    // head and face
    U(ball(0.12, C.skin, 1, 1.1, 1, 0.022), 0, 1.57, 0.005);
    for (const s of [-1, 1]) {
      U(ball(0.022, '#ffffff', 1, 1.2, 0.5, 0), s * 0.043, 1.585, 0.108);
      U(ball(0.012, '#1a1210', 1, 1.2, 0.6, 0), s * 0.043, 1.583, 0.118);
      U(CS.box(0.04, 0.011, 0.01, elder ? C.hair : '#1a1210', 0), s * 0.044, 1.618, 0.113);
      U(ball(0.026, C.skin, 0.6, 1, 1, 0.008), s * 0.12, 1.575, 0);
    }
    U(ball(0.016, new T.Color(C.skin).multiplyScalar(0.85).getStyle(), 1, 1, 1, 0), 0, 1.56, 0.122);
    U(CS.box(0.045, 0.01, 0.01, '#7a3030', 0), 0, 1.525, 0.112);
    if (kind === 'tourist' || (elder && r() < 0.5) || r() < 0.1) {
      const lens = kind === 'tourist' ? '#16131c' : '#2c2734';
      for (const s of [-1, 1]) U(CS.box(0.05, 0.035, 0.01, lens, 0), s * 0.045, 1.585, 0.125);
      U(CS.box(0.03, 0.008, 0.008, lens, 0), 0, 1.592, 0.126);
    }
    // hair, then maybe a hat
    const cap = (c, k = 0.55) => U(CS.mesh(new T.SphereGeometry(0.128, 14, 9, 0, Math.PI * 2, 0, Math.PI * k), c, 0.02), 0, 1.58, -0.008);
    const hs = elder && r() < 0.3 ? 'bald' : CS.pick(r, ['short', 'short', 'bob', 'bun', 'pony', 'long']);
    if (hs === 'bald') for (const s of [-1, 1]) U(ball(0.05, C.hair, 0.6, 0.8, 1.2, 0.01), s * 0.11, 1.57, -0.03);
    else {
      cap(C.hair, hs === 'short' ? 0.5 : 0.58);
      if (hs === 'bob') U(CS.mesh(new T.SphereGeometry(0.136, 14, 9, Math.PI, Math.PI, 0.25 * Math.PI, 0.45 * Math.PI), C.hair, 0.02), 0, 1.57, 0);
      if (hs === 'bun') U(ball(0.06, C.hair), 0, 1.69, -0.08);
      if (hs === 'pony') { U(ball(0.045, C.hair, 1, 1.5, 1), 0, 1.5, -0.13); U(ball(0.035, C.hair, 1, 1.4, 1), 0, 1.43, -0.14); }
      if (hs === 'long') U(ball(0.13, C.hair, 1, 1.5, 0.5, 0.02), 0, 1.46, -0.08);
    }
    const hat = kind === 'tourist' ? 'sun' : kind === 'teen' && r() < 0.5 ? 'cap' : r() < 0.18 ? CS.pick(r, ['cap', 'bucket', 'beanie']) : elder && r() < 0.4 ? 'bucket' : null;
    const hatC = CS.pick(r, ['#c8232c', '#16131c', '#2a6fb0', '#f4f1ea', '#e0a640', '#1f8a6a']);
    if (hat === 'cap') { cap(hatC, 0.5); U(CS.box(0.17, 0.02, 0.12, hatC, 0.01), 0, 1.6, 0.13); }
    if (hat === 'beanie') { cap(hatC, 0.56); U(cyl(0.13, 0.13, 0.04, tint(hatC, -0.2), 1, 0), 0, 1.595, 0); }
    if (hat === 'bucket') { U(cyl(0.11, 0.13, 0.11, hatC, 1, 0.015), 0, 1.68, 0); U(cyl(0.19, 0.19, 0.015, hatC, 1, 0.01), 0, 1.625, 0); }
    if (hat === 'sun') { U(cyl(0.1, 0.12, 0.1, '#e8d9a8', 1, 0.015), 0, 1.69, 0); U(cyl(0.27, 0.27, 0.015, '#e8d9a8', 1, 0.01), 0, 1.64, 0); U(cyl(0.122, 0.122, 0.03, '#c8232c', 1, 0), 0, 1.66, 0); }
    // things carried on the body
    if (kind === 'tourist' || (kid && r() < 0.5) || (kind === 'teen' && r() < 0.4)) {
      const bc = CS.pick(r, ['#ff8a3d', '#2a6fb0', '#c8232c', '#7fb7a4', '#ff4fa0']);
      U(CS.box(0.28, 0.34, 0.14, bc, 0.02), 0, 1.18, -0.18);
      for (const s of [-1, 1]) U(CS.box(0.03, 0.34, 0.03, tint(bc, -0.3), 0), s * 0.1, 1.24, 0.08);
    }
    if (kind === 'tourist') { U(CS.box(0.12, 0.08, 0.06, '#16131c', 0.01), 0, 1.28, 0.14); U(CS.mesh(new T.CylinderGeometry(0.03, 0.03, 0.05, 10).rotateX(Math.PI / 2), '#55525a', 0), 0, 1.28, 0.19); }
    // arms
    const longSleeve = top === 'jacket' || top === 'cardigan' || top === 'hoodie';
    const arm = side => {
      const g = new T.Group(); g.position.set(side * 0.22, 1.4 - 0.9, 0); g.rotation.z = side * 0.08;
      g.add(seg(longSleeve ? 0.5 : 0.15, 0.06, 0.048, upperC));
      if (!longSleeve) g.add(at(seg(0.38, 0.046, 0.04, C.skin), 0, -0.13, 0));
      g.add(at(ball(0.042, C.skin, 0.85, 1.15, 0.7), 0, -0.56, 0.005));
      CS.compact(g); upper.add(g); return g;
    };
    const armL = arm(1), armR = arm(-1);
    let hold = null;
    const bag = (g, c) => { g.add(at(CS.box(0.24, 0.3, 0.12, c, 0.02), 0, -0.74, 0)); g.add(at(CS.box(0.12, 0.08, 0.01, tint(c, -0.3), 0), 0, -0.6, 0)); };
    if (kind === 'shopper') { bag(armR, CS.pick(r, ['#e8d9b5', '#c8232c', '#f4f1ea', '#ff4fa0'])); if (r() < 0.6) bag(armL, CS.pick(r, ['#e8d9b5', '#c8232c', '#ffd34d'])); }
    else if (elder && r() < 0.55) { hold = 'cane'; armR.add(at(seg(0.84, 0.014, 0.014, '#5a3a24', 0.008), 0, -0.58, 0.06)); armR.add(at(CS.box(0.03, 0.03, 0.11, '#5a3a24', 0.008), 0, -0.58, 0.02)); }
    else if (kind === 'teen' && r() < 0.6) { hold = 'phone'; armR.add(at(CS.box(0.07, 0.13, 0.015, '#16131c', 0.006), 0, -0.6, 0.04)); }
    else if (kind !== 'kid' && r() < 0.2) bag(armR, CS.pick(r, ['#e8d9b5', '#c8232c']));
    CS.compact(upper);
    if (elder) upper.rotation.x = 0.18 + r() * 0.12;
    const speed = elder ? 0.55 + r() * 0.25 : kid ? 1.2 + r() * 0.4 : 0.9 + r() * 0.6;
    root.traverse(o => { if (o.isMesh && o.material !== CS.OUTLINE) o.castShadow = true; });
    return { root, legL, legR, armL, armR, upper, kind, hold, speed };
  }
  city.person = person;

  city.pedestrians = (def, pal, api) => {
    const n = def.pedestrians ?? 24;
    if (!n || def.dressing === false || !(def.streets || []).length) return;
    const { list, pt, inGap, blocked } = prepStreets(def, api);
    const r = CS.rng(777), peds = [];
    const lanes = [];
    for (const S of list) {
      if (S.props === false) continue;
      for (const side of [-1, 1]) {
        lanes.push({ S, off: side * (S.w / 2 + 1.55) });
        if (S.cars === false) lanes.push({ S, off: side * (S.w / 2 - 1.6) });
      }
    }
    if (!lanes.length) return;
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const ln = CS.pick(r, lanes), s = 2 + r() * (ln.S.len - 4), [x, z] = pt(ln.S, s, ln.off);
      if (inGap(ln.S, s, 2) || blocked(x, z, 0.4, 1.5) || Math.hypot(x - def.spawn.x, z - def.spawn.z) < 6) continue;
      const m = person(r);
      api.add(m.root);
      peds.push({ ...ln, s, m, dir: r() < 0.5 ? -1 : 1, speed: m.speed, idle: r() < 0.28, ph: r() * 6, look: r() * 6, y: 0, vy: 0, scare: 0, chk: 0 });
      i++;
    }
    api.W.anim.push(dt => {
      const P = api.player();
      for (const p of peds) {
        const S = p.S;
        p.ph += dt;
        if (!p.idle) {
          p.chk -= dt;
          const ns = p.s + p.dir * p.speed * dt;
          if (p.chk <= 0) {
            p.chk = 0.25;
            const [ax, az] = pt(S, p.s + p.dir * 0.9, p.off);
            if (p.s + p.dir < 1 || p.s + p.dir > S.len - 1 || inGap(S, p.s + p.dir * 1.2, 0.5) || blocked(ax, az, 0.2, 1.5)) p.dir *= -1;
          }
          p.s = p.dir > 0 ? Math.max(p.s, ns) : Math.min(p.s, ns);
        }
        const [x, z] = pt(S, p.s, p.off);
        if (P && p.y === 0 && p.vy === 0 && P.speed > 4 && Math.hypot(P.x - x, P.z - z) < 2.4 && Math.abs(P.y) < 2) { p.vy = 4.2; p.scare = 1.2; }
        if (p.vy || p.y > 0) { p.vy -= 22 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
        p.scare = Math.max(0, p.scare - dt);
        const m = p.m, sw = p.idle ? 0 : Math.sin(p.ph * p.speed * 6) * 0.5;
        m.root.position.set(x, p.y, z);
        m.root.rotation.y = p.idle ? Math.atan2(S.ux, S.uz) + p.look + Math.sin(p.ph * 0.4) * 0.4 : Math.atan2(S.ux * p.dir, S.uz * p.dir);
        m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
        const up = p.scare > 0 ? -2.6 : 0;
        m.armL.rotation.x = up || -sw * 0.8;
        m.armR.rotation.x = up || (m.hold === 'phone' ? -1.25 : m.hold === 'cane' ? 0.15 + sw * 0.25 : sw * 0.8);
        m.armL.rotation.z = p.scare > 0 ? 0.5 : 0.08; m.armR.rotation.z = p.scare > 0 ? -0.5 : -0.08;
      }
    });
  };
})(window.CS);
