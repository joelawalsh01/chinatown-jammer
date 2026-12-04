// Chinatown Jammer — world builder, skating physics, tricks, grinding, train, HUD.
(function (CS) {
  'use strict';
  const T = THREE, $ = id => document.getElementById(id);

  // ---------- Tuning ----------
  const GRAV = 28, JUMP = 10.5, ACCEL = 15, BRAKE = 26, MAXS = 17, PAD = 0.38;
  const SPIN_RATE = 9, FLIP_RATE = 7.2;
  const GRINDS = ['Soul Grind', 'Royale', 'Acid Soul', 'Makio', 'Unity', 'Fishbrain', 'Torque Soul', 'Mizou', 'Top Soul', 'Backside Royale'];
  const AIRS = ['Mute Air', 'Soul Air', 'Japan Air', 'Daffy', 'Stale Fish', 'Toe-Stop Tap', 'Kick-Out', 'Crossover Air'];
  const FX_LABEL = { speed: 'Dim Sum Rush', jump: 'Dumpling Hops', magnet: 'Boba Magnet', mult: 'Egg Tart ×2' };

  const PALETTE = {
    skyTop: '#ff8a5b', skyBottom: '#ffd8a8', fog: '#ffc9a0', fogNear: 70, fogFar: 330,
    ground: '#cfc4b4', street: '#4a4752', hemiSky: '#fff2e0', hemiGround: '#6b5a70', hemiI: 0.75,
    sun: '#fff1d6', sunI: 0.85, sunDir: [-60, 90, 40], sunDisc: '#fff4c2', night: false, cloud: '#fff6ee',
    skyline: '#7b6f9a', mountains: '#9b8fb5',
  };

  const K = {}, KP = {};
  let R, scene, cam, clock, W, L, P, LI = 0, state = 'boot', camYaw = 0, orbit = 0, toastT = 0, hudCache = {}, camSnap = false;
  let particles;

  // =====================================================================
  //  Collision world: oriented boxes and wedge ramps
  // =====================================================================
  function addCol(o) {
    const r = o.rot || 0;
    const c = { kind: o.kind || 'box', x: o.x, z: o.z, hw: o.w / 2, hd: o.d / 2, y0: o.y0 || 0, y1: o.y1 ?? o.h,
      h: o.h || 0, c: Math.cos(r), s: Math.sin(r), rot: r, dynamic: !!o.dynamic, dx: 0, dz: 0 };
    W.colliders.push(c);
    return c;
  }
  const local = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * c.c - dz * c.s, dx * c.s + dz * c.c]; };
  const toWorld = (x, z, rot, lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  const topOf = (c, lz) => c.kind === 'ramp' ? c.y0 + c.h * Math.min(1, Math.max(0, (lz + c.hd) / (2 * c.hd))) : c.y1;

  // Highest walkable surface under (x,z) that is no more than `step` above y, plus ceiling.
  function probe(x, z, y, step) {
    let h = 0, surf = null, ceil = Infinity;
    for (const c of W.colliders) {
      const [lx, lz] = local(c, x, z);
      if (Math.abs(lx) > c.hw || Math.abs(lz) > c.hd) continue;
      const top = topOf(c, lz);
      if (top <= y + step) { if (top > h) { h = top; surf = c; } }
      else if (c.y0 >= y + 1.6 && c.y0 < ceil) ceil = c.y0;
    }
    return { h, surf, ceil };
  }
  // Can the skater move from (ox,oz) to (nx,nz) at height y? Sliding along walls is allowed.
  function canMove(ox, oz, nx, nz, y, step) {
    for (const c of W.colliders) {
      const [lx, lz] = local(c, nx, nz);
      const pn = Math.min(c.hw + PAD - Math.abs(lx), c.hd + PAD - Math.abs(lz));
      if (pn <= 0) continue;
      const top = topOf(c, Math.max(-c.hd, Math.min(c.hd, lz)));
      if (top <= y + step || c.y0 >= y + 1.6) continue;
      const [ox2, oz2] = local(c, ox, oz);
      const po = Math.min(c.hw + PAD - Math.abs(ox2), c.hd + PAD - Math.abs(oz2));
      if (pn > po + 1e-5) return false;
    }
    const b = W.bounds;
    return Math.abs(nx) < b && Math.abs(nz) < b;
  }
  // Is a spot taken (for placing random ramps / pickups)?
  function occupied(x, z, m, maxY0 = 2.5) {
    for (const c of W.colliders) {
      if (c.y0 > maxY0 || c.dynamic) continue;
      const [lx, lz] = local(c, x, z);
      if (Math.abs(lx) < c.hw + m && Math.abs(lz) < c.hd + m) return true;
    }
    return Math.abs(x) > W.bounds - 4 || Math.abs(z) > W.bounds - 4;
  }
  function solidAt(x, y, z) {
    for (const c of W.colliders) {
      if (y < c.y0 || c.dynamic) continue;
      const [lx, lz] = local(c, x, z);
      if (Math.abs(lx) < c.hw && Math.abs(lz) < c.hd && y < topOf(c, lz)) return true;
    }
    return false;
  }
  function addRail(a, b, opts = {}) {
    const r = { a: new T.Vector3(...a), b: new T.Vector3(...b), coins: opts.coins };
    r.len = r.a.distanceTo(r.b);
    if (r.len > 0.5) W.rails.push(r);
    return r;
  }

  // =====================================================================
  //  World construction
  // =====================================================================
  const add = o => { scene.add(o); return o; };

  function solid(o, color, outline = 0.06) {
    const m = add(CS.box(o.w, (o.y1 ?? o.h) - (o.y0 || 0), o.d, color, outline));
    m.position.set(o.x, ((o.y0 || 0) + (o.y1 ?? o.h)) / 2, o.z);
    m.rotation.y = o.rot || 0;
    addCol(o);
    return m;
  }
  // Grindable top edges for a box (both long edges, or all four)
  function edgeRails(o, mode) {
    const hw = o.w / 2, hd = o.d / 2, y = o.y1 ?? o.h, rot = o.rot || 0;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => toWorld(o.x, o.z, rot, lx, lz));
    const edges = mode === 'all' ? [[0, 1], [1, 2], [2, 3], [3, 0]] : (o.d >= o.w ? [[1, 2], [3, 0]] : [[0, 1], [2, 3]]);
    edges.forEach(([i, j]) => addRail([corners[i][0], y, corners[i][1]], [corners[j][0], y, corners[j][1]], { coins: o.coins }));
  }

  function wedgeGeo(w, l, h) {
    const a = w / 2, b = l / 2;
    const A = [-a, 0, -b], Bv = [a, 0, -b], C = [a, 0, b], D = [-a, 0, b], E = [a, h, b], F = [-a, h, b];
    const tris = [A, E, Bv, A, F, E, D, C, E, D, E, F, Bv, E, C, A, D, F, A, Bv, C, A, C, D];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3));
    g.computeVertexNormals();
    return g;
  }
  function ramp(o) {
    const g = new T.Group();
    const m = CS.mesh(wedgeGeo(o.w, o.l, o.h), o.color || '#f7c548', 0.06);
    g.add(m);
    // stripes on the slope
    const stripe = CS.mesh(wedgeGeo(o.w * 0.18, o.l, o.h + 0.01), o.stripe || '#ffffff', 0);
    stripe.position.y = 0.005; g.add(stripe);
    g.position.set(o.x, o.y0 || 0, o.z); g.rotation.y = o.rot || 0;
    add(g);
    addCol({ kind: 'ramp', x: o.x, z: o.z, w: o.w, d: o.l, h: o.h, y0: o.y0 || 0, y1: (o.y0 || 0) + o.h, rot: o.rot });
  }
  const RAMP_TYPES = [
    { w: 3.4, l: 4, h: 1.3, color: '#f7c548' }, { w: 4, l: 6, h: 2.4, color: '#4fc3e8' },
    { w: 3, l: 3.2, h: 1.7, color: '#ff6fa8' }, { w: 5, l: 9, h: 3.6, color: '#9be15d' },
    { w: 4, l: 4.5, h: 2, color: '#ff8a3d' },
  ];
  function funbox(x, z, rot, color) {
    const H = 1.8, Lr = 4, Lb = 4, w = 4.5;
    const [ax, az] = toWorld(x, z, rot, 0, -(Lb / 2 + Lr / 2));
    const [bx, bz] = toWorld(x, z, rot, 0, Lb / 2 + Lr / 2);
    ramp({ x: ax, z: az, w, l: Lr, h: H, rot, color });
    ramp({ x: bx, z: bz, w, l: Lr, h: H, rot: rot + Math.PI, color });
    const o = { x, z, w, d: Lb, h: H, rot };
    solid(o, '#e9e2d6'); edgeRails(o, 'long');
  }
  function randomRamps(o) {
    const r = CS.rng(o.seed || 7), a = o.area || [-W.bounds, -W.bounds, W.bounds, W.bounds];
    let placed = 0, tries = 0;
    while (placed < o.count && tries++ < o.count * 40) {
      const x = a[0] + r() * (a[2] - a[0]), z = a[1] + r() * (a[3] - a[1]);
      const rot = Math.floor(r() * 8) * Math.PI / 4;
      if (Math.hypot(x - L.spawn.x, z - L.spawn.z) < 24) continue;
      const fun = r() < (o.funboxChance ?? 0.18);
      const t = fun ? { w: 4.5, l: 12 } : CS.pick(r, RAMP_TYPES);
      let ok = true;
      for (const lx of [-t.w / 2, 0, t.w / 2]) for (const lz of [-t.l / 2, 0, t.l / 2]) {
        const [px, pz] = toWorld(x, z, rot, lx, lz);
        if (occupied(px, pz, 2.2)) ok = false;
      }
      if (!ok) continue;
      fun ? funbox(x, z, rot, '#c792ea') : ramp(Object.assign({ x, z, rot }, t));
      placed++;
    }
  }

  let winTex = {};
  function windowTexture(night) {
    const key = night ? 'n' : 'd';
    if (winTex[key]) return winTex[key];
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = night ? '#000000' : '#ffffff'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const lit = Math.random() < 0.55;
      x.fillStyle = night ? (lit ? (Math.random() < 0.5 ? '#ffcf7a' : '#ff8fb8') : '#000') : '#3d4a66';
      x.fillRect(i * 64 + 14, j * 64 + 12, 36, 38);
      if (!night) { x.fillStyle = '#ffffff55'; x.fillRect(i * 64 + 16, j * 64 + 14, 10, 34); }
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping;
    return (winTex[key] = t);
  }
  function stripeTexture(a, b) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 8;
    const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 8, 0, 8, 8); }
    return new T.CanvasTexture(c);
  }
  const FACE = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };

  function sign(text, color, vertical, w) {
    const { tex, aspect } = CS.signTexture(text, { color, vertical });
    const sw = vertical ? w * aspect : w, sh = vertical ? w : w / aspect;
    const m = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, fog: true }));
    return m;
  }
  const NEON = ['#ff3b6b', '#39e6c0', '#ffd34d', '#5ab8ff', '#ff8a3d', '#c792ea'];

  function building(b, pal) {
    const r = CS.rng(b.seed || 3);
    const winMat = CS.toon(b.color, { map: windowTexture(false) });
    const map = winMat.map.clone(); map.needsUpdate = true;
    map.repeat.set(Math.max(1, Math.round(Math.max(b.w, b.d) / 8)), Math.max(1, Math.round((b.h - 3.4) / 6)));
    winMat.map = map;
    if (pal.night) {
      const em = windowTexture(true).clone(); em.needsUpdate = true; em.repeat.copy(map.repeat);
      winMat.emissive = new T.Color('#ffffff'); winMat.emissiveMap = em; winMat.emissiveIntensity = 0.9;
    }
    const upper = add(CS.mesh(new T.BoxGeometry(b.w, b.h - 3.4, b.d), winMat, 0.1));
    upper.position.set(b.x, 3.4 + (b.h - 3.4) / 2, b.z);
    const shop = add(CS.box(b.w + 0.2, 3.4, b.d + 0.2, b.trim || '#c8232c', 0.1));
    shop.position.set(b.x, 1.7, b.z);
    addCol({ x: b.x, z: b.z, w: b.w + 0.2, d: b.d + 0.2, y0: 0, y1: b.h });
    // ledge band
    add(CS.at(CS.box(b.w + 0.5, 0.35, b.d + 0.5, '#f3e6c8', 0.05), b.x, 3.55, b.z));

    const [fx, fz] = FACE[b.face || '+x'];
    const half = fx ? b.w / 2 : b.d / 2, along = fx ? b.d : b.w;
    const tx = fz, tz = -fx; // tangent along the facade
    // shop window glow
    const glass = new T.Mesh(new T.PlaneGeometry(along * 0.7, 2.1), new T.MeshBasicMaterial({ color: pal.night ? '#ffd88a' : '#2b3550' }));
    glass.position.set(b.x + fx * (half + 0.12), 1.55, b.z + fz * (half + 0.12));
    glass.lookAt(glass.position.x + fx, 1.55, glass.position.z + fz);
    add(glass);

    if (b.roof === 'pagoda') {
      const rw = b.w / 2 + 0.9, rd = b.d / 2 + 0.9, rh = 2.6;
      const geo = new T.ConeGeometry(1, rh, 4, 1); geo.rotateY(Math.PI / 4); geo.scale(rw * Math.SQRT2, 1, rd * Math.SQRT2);
      add(CS.at(CS.mesh(geo, CS.pick(r, ['#1f8a6a', '#2f9e74', '#147a5c']), 0.12), b.x, b.h + rh / 2 + 0.3, b.z));
      add(CS.at(CS.box(b.w + 1.9, 0.4, b.d + 1.9, '#c8232c', 0.08), b.x, b.h + 0.2, b.z));
      add(CS.at(CS.mesh(new T.SphereGeometry(0.45, 10, 8), '#ffd34d', 0.05), b.x, b.h + rh + 0.4, b.z));
    } else {
      add(CS.at(CS.box(b.w + 0.3, 0.6, b.d + 0.3, '#efe4d0', 0.07), b.x, b.h + 0.3, b.z));
      if (r() < 0.35) {
        const tank = add(CS.mesh(new T.CylinderGeometry(1.2, 1.2, 2.2, 12), '#9a7b5f', 0.06));
        tank.position.set(b.x + (r() - 0.5) * b.w * 0.4, b.h + 2.4, b.z + (r() - 0.5) * b.d * 0.4);
        add(CS.at(CS.mesh(new T.ConeGeometry(1.3, 0.8, 12), '#7a5e46', 0.05), tank.position.x, b.h + 3.9, tank.position.z));
      }
    }
    if (b.sign) {
      const vertical = !/^[\x00-\x7F]+$/.test(b.sign) && r() < 0.7;
      const s = sign(b.sign, CS.pick(r, NEON), vertical, vertical ? 1.7 : 3.2);
      const off = (r() - 0.5) * along * 0.5;
      if (vertical) { // blade sign sticking out from the facade
        s.position.set(b.x + fx * (half + 1.1) + tx * off, 4.6 + (s.geometry.parameters.height / 2), b.z + fz * (half + 1.1) + tz * off);
        s.lookAt(s.position.x + tx, s.position.y, s.position.z + tz);
      } else {
        s.position.set(b.x + fx * (half + 0.15) + tx * off * 0.3, Math.min(b.h - 1.5, 5.6), b.z + fz * (half + 0.15) + tz * off * 0.3);
        s.lookAt(s.position.x + fx, s.position.y, s.position.z + fz);
      }
      add(s);
    }
    if (b.awning) {
      const aw = along * 0.8, ad = 1.8, ay = 3.35;
      const ax = b.x + fx * (half + ad / 2), az = b.z + fz * (half + ad / 2);
      const st = stripeTexture(CS.pick(r, ['#c8232c', '#1f8a6a', '#2a6fb0', '#e0a82e']), '#fff6e6');
      st.wrapS = T.RepeatWrapping; st.repeat.set(Math.round(aw / 2), 1);
      const o = { x: ax, z: az, w: fx ? ad : aw, d: fx ? aw : ad, y0: ay, y1: ay + 0.3 };
      const m = add(CS.mesh(new T.BoxGeometry(o.w, 0.3, o.d), CS.toon('#ffffff', { map: st }), 0.05));
      m.position.set(ax, ay + 0.15, az);
      addCol(o);
      const ex = b.x + fx * (half + ad), ez = b.z + fz * (half + ad);
      addRail([ex - tx * aw / 2, ay + 0.3, ez - tz * aw / 2], [ex + tx * aw / 2, ay + 0.3, ez + tz * aw / 2], { coins: true });
    }
  }

  function kiosk(k, pal) {
    const h = k.h || 3, rot = k.rot || 0;
    const o = { x: k.x, z: k.z, w: k.w || 4, d: k.d || 3, y0: 0, y1: h, rot };
    solid(o, k.color || '#e9d8b8', 0.07);
    const trim = { x: k.x, z: k.z, w: o.w + 0.4, d: o.d + 0.4, y0: h, y1: h + 0.25, rot };
    solid(trim, k.trim || '#c8232c', 0.05); edgeRails(trim, 'all');
    const st = stripeTexture(k.trim || '#c8232c', '#fff6e6'); st.wrapS = T.RepeatWrapping; st.repeat.set(3, 1);
    const aw = add(CS.mesh(new T.BoxGeometry(o.w, 0.15, 1.4), CS.toon('#ffffff', { map: st }), 0.04));
    const [ax, az] = toWorld(k.x, k.z, rot, 0, o.d / 2 + 0.7);
    aw.position.set(ax, h - 0.7, az); aw.rotation.set(0.25, rot, 0, 'YXZ');
    if (k.sign) {
      const s = sign(k.sign, k.neon || CS.pick(CS.rng(k.x * 7 + k.z), NEON), false, Math.min(o.w * 0.8, 2.8));
      const [sx, sz] = toWorld(k.x, k.z, rot, 0, o.d / 2 + 0.03);
      s.position.set(sx, h - 1.3, sz); s.rotation.y = rot; add(s);
    }
  }

  function gate(g, pal) {
    const w = g.w || 14, h = g.h || 7, rot = g.rot || 0;
    const grp = new T.Group(); grp.position.set(g.x, 0, g.z); grp.rotation.y = rot; add(grp);
    const red = g.color || '#c8232c', jade = '#1f8a6a', gold = '#ffd34d';
    for (const s of [-1, 1]) {
      grp.add(CS.at(CS.box(1.1, h, 1.1, red, 0.08), s * w / 2, h / 2, 0));
      grp.add(CS.at(CS.box(1.6, 0.8, 1.6, '#e9e2d6', 0.06), s * w / 2, 0.4, 0));
      const [px, pz] = toWorld(g.x, g.z, rot, s * w / 2, 0);
      addCol({ x: px, z: pz, w: 1.6, d: 1.6, y0: 0, y1: h, rot });
    }
    grp.add(CS.at(CS.box(w + 1.8, 0.7, 0.9, red, 0.07), 0, h - 1.8, 0));
    grp.add(CS.at(CS.box(w + 1.2, 0.35, 0.7, gold, 0.05), 0, h - 0.9, 0));
    const s = sign(g.text || '中國城', gold, false, 3.6); s.position.set(0, h - 1.15, 0.5); grp.add(s);
    const s2 = s.clone(); s2.position.z = -0.5; s2.rotation.y = Math.PI; grp.add(s2);
    const geo = new T.ConeGeometry(1, 1.8, 4, 1); geo.rotateY(Math.PI / 4); geo.scale((w / 2 + 2) * Math.SQRT2, 1, 1.9 * Math.SQRT2);
    grp.add(CS.at(CS.mesh(geo, jade, 0.1), 0, h + 0.5, 0));
    grp.add(CS.at(CS.box(w + 4.2, 0.3, 3, red, 0.06), 0, h - 0.35, 0));
    const geo2 = new T.ConeGeometry(1, 1.4, 4, 1); geo2.rotateY(Math.PI / 4); geo2.scale(3 * Math.SQRT2, 1, 1.4 * Math.SQRT2);
    grp.add(CS.at(CS.mesh(geo2, jade, 0.08), 0, h + 2.0, 0));
    grp.add(CS.at(CS.mesh(new T.SphereGeometry(0.4, 10, 8), gold, 0.05), 0, h + 2.8, 0));
    // the beam under the sign is a grind rail
    const [ax, az] = toWorld(g.x, g.z, rot, -w / 2 - 0.9, 0), [bx, bz] = toWorld(g.x, g.z, rot, w / 2 + 0.9, 0);
    addRail([ax, h - 1.45, az], [bx, h - 1.45, bz], { coins: true });
    addCol({ x: g.x, z: g.z, w: w + 1.8, d: 0.9, y0: h - 2.15, y1: h - 1.45, rot });
  }

  function dragonGate(g) {
    const w = g.w || 20, h = g.h || 8, rot = g.rot || 0;
    const grp = new T.Group(); grp.position.set(g.x, 0, g.z); grp.rotation.y = rot; add(grp);
    for (const s of [-1, 1]) {
      grp.add(CS.at(CS.box(1.6, h, 1.6, '#c8232c', 0.08), s * w / 2, h / 2, 0));
      grp.add(CS.at(CS.mesh(new T.SphereGeometry(1, 10, 8), '#ffd34d', 0.06), s * w / 2, h + 0.6, 0));
      const [px, pz] = toWorld(g.x, g.z, rot, s * w / 2, 0);
      addCol({ x: px, z: pz, w: 1.8, d: 1.8, y0: 0, y1: h, rot });
    }
    // Two dragons twisting up the arch to a golden pearl
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, a = t * Math.PI / 2 * 0.86;
        pts.push(new T.Vector3(side * Math.cos(a) * w / 2, h + Math.sin(a) * w * 0.32, Math.sin(t * Math.PI * 3) * 0.9));
      }
      const curve = new T.CatmullRomCurve3(pts);
      const body = CS.mesh(new T.TubeGeometry(curve, 60, 0.45, 8), side < 0 ? '#2f9e74' : '#e0a82e', 0.08);
      grp.add(body);
      const head = CS.box(1.2, 0.9, 1.6, side < 0 ? '#2f9e74' : '#e0a82e', 0.06);
      head.position.copy(pts[pts.length - 1]).add(new T.Vector3(-side * 0.6, 0.2, 0));
      head.rotation.y = side * Math.PI / 2; grp.add(head);
    }
    grp.add(CS.at(CS.mesh(new T.SphereGeometry(0.8, 14, 10), '#fff4c2', 0.06), 0, h + w * 0.32 + 0.6, 0));
  }

  function fountain(f) {
    const r = f.r || 4, n = 8;
    add(CS.at(CS.mesh(new T.CylinderGeometry(r, r + 0.2, 0.8, n), '#e9e2d6', 0.07), f.x, 0.4, f.z)).rotation.y = Math.PI / n;
    add(CS.at(new T.Mesh(new T.CircleGeometry(r - 0.4, n), new T.MeshBasicMaterial({ color: '#57c7e8' })), f.x, 0.7, f.z)).rotation.set(-Math.PI / 2, 0, Math.PI / n);
    solid({ x: f.x, z: f.z, w: 1.6, d: 1.6, y0: 0, y1: 2.2 }, '#e9e2d6');
    add(CS.at(CS.mesh(new T.SphereGeometry(0.7, 12, 8), '#ffd34d', 0.05), f.x, 2.7, f.z));
    addCol({ x: f.x, z: f.z, w: r * 1.75, d: r * 1.75, y0: 0, y1: 0.8 });
    for (let i = 0; i < n; i++) {
      const a1 = i / n * Math.PI * 2, a2 = (i + 1) / n * Math.PI * 2;
      addRail([f.x + Math.cos(a1) * r * 0.97, 0.8, f.z + Math.sin(a1) * r * 0.97], [f.x + Math.cos(a2) * r * 0.97, 0.8, f.z + Math.sin(a2) * r * 0.97], { coins: true });
    }
  }

  function palm(x, z, h = 9) {
    const trunk = add(CS.mesh(new T.CylinderGeometry(0.22, 0.38, h, 7), '#a07a52', 0.05));
    trunk.position.set(x, h / 2, z);
    addCol({ x, z, w: 0.7, d: 0.7, y0: 0, y1: h });
    for (let i = 0; i < 8; i++) {
      const f = CS.box(0.7, 0.08, 3.4, i % 2 ? '#2f9e5a' : '#3fb86a', 0.04);
      f.geometry.translate(0, 0, 1.7);
      const g = new T.Group(); g.position.set(x, h, z); g.rotation.set(0, i / 8 * Math.PI * 2, 0); f.rotation.x = 0.45;
      g.add(f); add(g);
    }
  }

  const lanternPos = [];
  function lanternString(s) {
    const a = new T.Vector3(...s.a), b = new T.Vector3(...s.b), n = s.n || 7, sag = s.sag ?? 1.2;
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(a.clone().lerp(b, t).add(new T.Vector3(0, -sag * 4 * t * (1 - t), 0))); }
    add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#2a1c22' })));
    for (let i = 1; i <= n; i++) { const t = i / (n + 1); lanternPos.push(a.clone().lerp(b, t).add(new T.Vector3(0, -sag * 4 * t * (1 - t) - 0.45, 0))); }
  }
  function flushLanterns(pal) {
    if (!lanternPos.length) return;
    const geo = new T.SphereGeometry(0.32, 12, 8); geo.scale(1, 0.85, 1);
    const mat = CS.toon('#e0262b', { emissive: new T.Color(pal.night ? '#ff4a1f' : '#5a0a0a'), emissiveIntensity: pal.night ? 0.9 : 0.4 });
    const im = new T.InstancedMesh(geo, mat, lanternPos.length);
    const om = new T.InstancedMesh(geo, CS.OUTLINE, lanternPos.length);
    const m = new T.Matrix4(), s = new T.Vector3(1.12, 1.12, 1.12), q = new T.Quaternion();
    lanternPos.forEach((p, i) => { m.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m); m.compose(p, q, s); om.setMatrixAt(i, m); });
    add(im); add(om);
    lanternPos.length = 0;
  }

  function streetTex(pal) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = pal.street; x.fillRect(0, 0, 64, 128);
    x.fillStyle = '#ffd34d'; x.fillRect(30, 0, 4, 64);
    x.fillStyle = '#ffffffaa'; x.fillRect(2, 0, 2, 128); x.fillRect(60, 0, 2, 128);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function street(s, pal) {
    const dx = s.x2 - s.x1, dz = s.z2 - s.z1, len = Math.hypot(dx, dz);
    const tex = streetTex(pal); tex.repeat.set(1, len / 10);
    const m = add(new T.Mesh(new T.PlaneGeometry(s.w, len), CS.toon('#ffffff', { map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    m.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0, 'YXZ');
    m.position.set((s.x1 + s.x2) / 2, 0.03, (s.z1 + s.z2) / 2);
  }

  function metro(m, pal) {
    const [ax, az] = m.from, [bx, bz] = m.to;
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const rot = Math.atan2(ux, uz), nx = Math.cos(rot), nz = -Math.sin(rot);
    const Y = m.deckY || 7, DW = m.deckWidth || 9, cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const at = (s, off) => [ax + ux * s + nx * off, az + uz * s + nz * off];
    solid({ x: cx, z: cz, w: DW, d: len, y0: Y - 0.8, y1: Y, rot }, '#bdb5aa', 0.08);
    for (const off of [-0.8, 0.8]) {
      const [x, z] = at(len / 2, off);
      add(CS.at(CS.box(0.15, 0.15, len, '#6d7380', 0), x, Y + 0.08, z)).rotation.y = rot;
    }
    for (let s = 9; s < len - 4; s += 18) {
      const [x, z] = at(s, 0);
      solid({ x, z, w: 1.6, d: 1.6, y0: 0, y1: Y - 1.4, rot }, '#d9d0c2', 0.07);
      solid({ x, z, w: DW * 0.7, d: 1.8, y0: Y - 1.4, y1: Y - 0.8, rot }, '#d9d0c2', 0.06);
    }
    for (const side of [-1, 1]) {
      const off = side * (DW / 2 - 0.25);
      const [x1, z1] = at(0, off), [x2, z2] = at(len, off);
      add(CS.beam([x1, Y + 0.6, z1], [x2, Y + 0.6, z2], 0.14, '#ffd34d'));
      for (let s = 3; s < len; s += 6) { const [x, z] = at(s, off); add(CS.at(CS.box(0.12, 0.6, 0.12, '#6d7380', 0), x, Y + 0.3, z)); }
      addRail([x1, Y + 0.6, z1], [x2, Y + 0.6, z2], { coins: true });
    }
    const st = m.station;
    if (st) {
      const sc = st.at * len, side = st.side || -1, PW = st.width || 5, PL = st.length || 30;
      const off = side * (DW / 2 + PW / 2);
      const [px, pz] = at(sc, off);
      solid({ x: px, z: pz, w: PW, d: PL, y0: Y - 0.8, y1: Y, rot }, '#e6dccb', 0.08);
      // canopy you can land on from the train roof
      for (const e of [-1, 1]) { const [qx, qz] = at(sc + e * (PL / 2 - 1.5), side * (DW / 2 + PW - 0.5)); solid({ x: qx, z: qz, w: 0.5, d: 0.5, y0: Y, y1: Y + 4.3, rot }, '#6d7380', 0.04); }
      const [cx2, cz2] = at(sc, side * (DW / 2 + PW / 2 - 0.3));
      const can = { x: cx2, z: cz2, w: PW + 1.4, d: PL * 0.8, y0: Y + 4.3, y1: Y + 4.7, rot };
      solid(can, st.color || '#2a6fb0', 0.07); edgeRails(can, 'long');
      const s = sign(st.name || 'CHINATOWN 中國城', '#ffd34d', false, 7);
      const [sx, sz] = at(sc, side * (DW / 2 + PW + 0.35 + 0.4));
      s.position.set(sx, Y + 3.4, sz); s.lookAt(sx + side * nx, Y + 3.4, sz + side * nz); add(s);
      for (const e of (st.ramps || [-1, 1])) {
        const RL = st.rampLength || Y * 4, rs = sc + e * (PL / 2 + RL / 2);
        const [rx, rz] = at(rs, off);
        ramp({ x: rx, z: rz, w: PW, l: RL, h: Y, rot: e > 0 ? rot + Math.PI : rot, color: '#e6dccb', stripe: '#ffd34d' });
        const ho = off + side * (PW / 2 - 0.15);
        const [h1x, h1z] = at(sc + e * (PL / 2 + RL), ho), [h2x, h2z] = at(sc + e * PL / 2, ho);
        add(CS.beam([h1x, 1, h1z], [h2x, Y + 1, h2z], 0.12, '#ffd34d'));
        addRail([h1x, 1, h1z], [h2x, Y + 1, h2z], { coins: true });
      }
    }
    if (m.train !== false) {
      const cars = m.cars || 3, CL = 10, GAP = 0.9, TL = cars * CL + (cars - 1) * GAP;
      const g = new T.Group(); add(g);
      for (let i = 0; i < cars; i++) {
        const z = -TL / 2 + CL / 2 + i * (CL + GAP);
        g.add(CS.at(CS.box(3.1, 2.9, CL, '#f1f1ee', 0.08), 0, 1.75, z));
        g.add(CS.at(CS.box(3.14, 0.4, CL - 0.3, m.color || '#2a6fb0', 0), 0, 1.0, z));
        g.add(CS.at(CS.box(3.14, 0.12, CL - 0.3, '#ffd34d', 0), 0, 1.3, z));
        g.add(CS.at(CS.box(3.13, 0.85, CL - 1.2, pal.night ? '#ffe4a8' : '#26324a', 0), 0, 2.25, z));
        g.add(CS.at(CS.box(2.6, 0.25, CL - 1, '#c9ccd2', 0.04), 0, 3.3, z));
        for (const wz of [-CL / 2 + 1.5, CL / 2 - 1.5]) g.add(CS.at(CS.box(2.4, 0.5, 1.4, '#2b2b33', 0), 0, 0.3, z + wz));
      }
      g.add(CS.at(CS.box(2.8, 1.2, 0.3, pal.night ? '#ffe4a8' : '#26324a', 0), 0, 2.3, TL / 2 + 0.01));
      g.add(CS.at(CS.box(2.8, 1.2, 0.3, pal.night ? '#ffe4a8' : '#26324a', 0), 0, 2.3, -TL / 2 - 0.01));
      g.add(CS.beam([0, 3.4, -2], [0, 4.6, 0], 0.08, '#2b2b33', 0));
      g.add(CS.beam([0, 4.6, 0], [0, 4.6, 1.5], 0.08, '#2b2b33', 0));
      const col = addCol({ x: cx, z: cz, w: 3.3, d: TL, y0: Y, y1: Y + 3.45, rot, dynamic: true });
      const sc = st ? st.at * len : len / 2, ends = [TL / 2 + 3, len - TL / 2 - 3];
      const stops = st ? [ends[0], sc, ends[1], sc] : ends;
      W.trains.push({ g, col, len, s: sc, stops, idx: 0, dwell: 2, speed: m.trainSpeed || 13, ax, az, ux, uz, rot, Y, TL });
    }
  }

  function backdrop(pal, def) {
    const b = W.bounds;
    const mat = c => new T.MeshBasicMaterial({ color: c, fog: false });
    const r = CS.rng(99);
    // downtown towers on the horizon, mountains behind
    const sk = def.skyline || { dir: [0, -1] };
    for (let i = 0; i < 26; i++) {
      const d = 300 + r() * 60, spread = (r() - 0.5) * 260, h = 30 + r() * 110, w = 14 + r() * 22;
      const x = sk.dir[0] * d + sk.dir[1] * spread, z = sk.dir[1] * d + sk.dir[0] * spread;
      const m = add(new T.Mesh(new T.BoxGeometry(w, h, w), mat(pal.skyline)));
      m.position.set(x, h / 2 - 2, z);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9 - 0.5) * 2.2, d = 520;
      const m = add(new T.Mesh(new T.ConeGeometry(110 + r() * 60, 70 + r() * 60, 6), mat(pal.mountains)));
      m.position.set(Math.sin(a) * d * -sk.dir[1], 20, -Math.cos(a) * d * sk.dir[1]);
    }
    const sun = add(new T.Mesh(new T.CircleGeometry(pal.night ? 18 : 30, 32), mat(pal.sunDisc)));
    const sd = new T.Vector3(...pal.sunDir).normalize().multiplyScalar(600);
    sun.position.copy(sd); sun.lookAt(0, 0, 0);
    for (let i = 0; i < (def.clouds ?? 10); i++) {
      const g = new T.Group();
      for (let j = 0; j < 4; j++) {
        const s = new T.Mesh(new T.SphereGeometry(8 + r() * 8, 10, 8), CS.toon(pal.cloud, { fog: false }));
        s.position.set(j * 10 - 15, r() * 4, r() * 6); s.scale.y = 0.6; g.add(s);
      }
      const a = r() * Math.PI * 2, d = 260 + r() * 140;
      g.position.set(Math.cos(a) * d, 70 + r() * 50, Math.sin(a) * d);
      g.lookAt(0, g.position.y, 0);
      add(g); W.anim.push(dt => { g.position.applyAxisAngle(new T.Vector3(0, 1, 0), dt * 0.004); });
    }
    void b;
  }

  function skyTexture(top, bottom) {
    const c = document.createElement('canvas'); c.width = 2; c.height = 256;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    x.fillStyle = g; x.fillRect(0, 0, 2, 256);
    return new T.CanvasTexture(c);
  }

  function addPickup(type, x, z, y) {
    const def = CS.items[type];
    if (!def) { console.warn('Unknown pickup', type); return; }
    if (y == null) y = probe(x, z, 50, 0).h + 1.1;
    const obj = def.make();
    if (def.kind === 'tool') {
      obj.scale.setScalar(1.5);
      const ring = new T.Mesh(new T.TorusGeometry(1.1, 0.06, 6, 32), new T.MeshBasicMaterial({ color: def.color || '#ffd34d' }));
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.9; obj.add(ring);
      const beam = new T.Mesh(new T.CylinderGeometry(0.5, 0.9, 30, 12, 1, true), new T.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.18, depthWrite: false }));
      beam.position.y = 14; obj.add(beam);
    }
    if (def.kind === 'food') obj.scale.setScalar(1.25);
    obj.position.set(x, y, z);
    add(obj);
    W.pickups.push({ def, obj, x, y, z, ph: Math.random() * 6 });
  }

  function randomPickups(o) {
    const r = CS.rng(o.seed || 5);
    const want = [];
    for (const [type, n] of Object.entries(o)) {
      if (type === 'seed') continue;
      for (let i = 0; i < n; i++) want.push(type === 'food' ? CS.pick(r, CS.FOODS) : type);
    }
    for (const type of want) {
      for (let t = 0; t < 40; t++) {
        const x = (r() * 2 - 1) * (W.bounds - 6), z = (r() * 2 - 1) * (W.bounds - 6);
        if (occupied(x, z, 0.8, 6)) continue;
        const p = probe(x, z, 40, 0);
        if (p.h > 5) continue;
        addPickup(type, x, z, p.h + 1.1);
        break;
      }
    }
  }

  function buildLevel(def) {
    L = def;
    const pal = Object.assign({}, PALETTE, def.palette);
    scene = new T.Scene();
    scene.background = skyTexture(pal.skyTop, pal.skyBottom);
    scene.fog = new T.Fog(pal.fog, pal.fogNear, pal.fogFar);
    scene.add(new T.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiI));
    const sun = new T.DirectionalLight(pal.sun, pal.sunI); sun.position.set(...pal.sunDir); scene.add(sun);
    W = { colliders: [], rails: [], pickups: [], anim: [], trains: [], bounds: def.bounds || 120, pal };
    winTex = {};

    const ground = add(new T.Mesh(new T.PlaneGeometry(1400, 1400), CS.toon(pal.ground)));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04;
    (def.streets || []).forEach(s => street(s, pal));
    (def.buildings || []).forEach(b => building(b, pal));
    (def.metro ? [].concat(def.metro) : []).forEach(m => metro(m, pal));
    (def.gates || []).forEach(g => gate(g, pal));
    (def.dragonGates || []).forEach(dragonGate);
    (def.fountains || []).forEach(fountain);
    (def.kiosks || []).forEach(k => kiosk(k, pal));
    (def.boxes || []).forEach(o => { solid(Object.assign({ y0: o.y || 0, y1: (o.y || 0) + o.h }, o), o.color || '#e9e2d6'); if (o.grind) edgeRails(Object.assign({ y1: (o.y || 0) + o.h }, o), o.grind); });
    (def.rails || []).forEach(r => { add(CS.beam(r.a, r.b, 0.14, r.color || '#ffd34d')); addRail(r.a, r.b, { coins: r.coins ?? true });
      for (const p of [r.a, r.b]) if (p[1] > 0.3) add(CS.at(CS.box(0.12, p[1], 0.12, '#6d7380', 0), p[0], p[1] / 2, p[2])); });
    (def.palms || []).forEach(([x, z, h]) => palm(x, z, h));
    (def.lanterns || []).forEach(lanternString);
    (def.ramps || []).forEach(r => r.type === 'funbox' ? funbox(r.x, r.z, r.rot || 0, r.color || '#c792ea') : ramp(r));
    if (def.randomRamps) randomRamps(def.randomRamps);
    flushLanterns(pal);
    backdrop(pal, def);

    (def.pickups || []).forEach(p => addPickup(p.type, p.x, p.z, p.y));
    if (def.railCoins !== false) {
      const r = CS.rng(31);
      W.rails.forEach(rl => {
        if (!rl.coins || rl.len < 5 || r() > 0.45) return;
        for (let s = 1.5; s < rl.len - 1; s += 2.5) {
          const p = rl.a.clone().lerp(rl.b, s / rl.len);
          addPickup('coin', p.x, p.z, p.y + 1.1);
        }
      });
    }
    if (def.randomPickups) randomPickups(def.randomPickups);

    // particles
    const N = 160, pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
    pg.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 3), 3));
    particles = { pts: add(new T.Points(pg, new T.PointsMaterial({ size: 0.28, vertexColors: true }))), v: new Float32Array(N * 3), life: new Float32Array(N), i: 0, N };
    particles.pts.frustumCulled = false;
  }

  function burst(x, y, z, color, n = 14, spread = 5) {
    const p = particles, pos = p.pts.geometry.attributes.position, col = p.pts.geometry.attributes.color;
    const c = new T.Color(color);
    for (let k = 0; k < n; k++) {
      const i = p.i = (p.i + 1) % p.N;
      pos.setXYZ(i, x, y, z); col.setXYZ(i, c.r, c.g, c.b);
      p.v[i * 3] = (Math.random() - 0.5) * spread; p.v[i * 3 + 1] = Math.random() * spread; p.v[i * 3 + 2] = (Math.random() - 0.5) * spread;
      p.life[i] = 0.4 + Math.random() * 0.4;
    }
  }
  function updateParticles(dt) {
    const p = particles, pos = p.pts.geometry.attributes.position;
    for (let i = 0; i < p.N; i++) {
      if (p.life[i] <= 0) continue;
      p.life[i] -= dt;
      if (p.life[i] <= 0) { pos.setXYZ(i, 0, -999, 0); continue; }
      p.v[i * 3 + 1] -= 14 * dt;
      pos.setXYZ(i, pos.getX(i) + p.v[i * 3] * dt, pos.getY(i) + p.v[i * 3 + 1] * dt, pos.getZ(i) + p.v[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true; p.pts.geometry.attributes.color.needsUpdate = true;
  }

  // =====================================================================
  //  Player
  // =====================================================================
  function resetPlayer() {
    const model = P && P.model ? P.model : null;
    if (model) scene.remove(model.root);
    const m = CS.makeSkater(L.skater);
    scene.add(m.root);
    const shadow = add(new T.Mesh(new T.CircleGeometry(0.55, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2;
    const tools = W.pickups.filter(p => p.def.kind === 'tool').map(p => p.def);
    P = {
      x: L.spawn.x, z: L.spawn.z, y: probe(L.spawn.x, L.spawn.z, 50, 0).h, heading: L.spawn.heading || 0,
      speed: 0, vx: 0, vz: 0, vy: 0, gvy: 0, grounded: true, surf: null,
      spin: 0, flip: 0, air: null, grind: null, grindCd: 0, bail: 0, stride: 0,
      model: m, shadow, score: 0, money: 0, tools: [], toolDefs: tools, best: 0,
      fx: { speed: 0, jump: 0, magnet: 0, mult: 0 }, shield: false,
      combo: { pts: 0, n: 0, names: [], timer: 0 }, time: L.timeLimit || 0, elapsed: 0,
    };
    camYaw = P.heading;
    hudCache = {};
    buildToolHud();
  }

  function addTrick(name, pts) {
    const c = P.combo;
    c.names.push(name); if (c.names.length > 4) c.names.shift();
    c.pts += pts; c.n++; c.timer = 1.6;
  }
  function bankCombo() {
    const c = P.combo;
    if (c.n === 0) return;
    const total = Math.round(c.pts * c.n * (P.fx.mult > 0 ? 2 : 1));
    P.score += total; P.best = Math.max(P.best, total);
    popTrick(`+${total.toLocaleString()}`, true);
    CS.audio.sfx('bank');
    c.pts = 0; c.n = 0; c.names = []; c.timer = 0;
  }
  function doBail(msg) {
    if (P.shield) { P.shield = false; toast('Bao Shield saved you!'); P.spin = P.flip = 0; return false; }
    P.combo = { pts: 0, n: 0, names: [], timer: 0 };
    P.bail = 1.3; P.speed = 0; P.vx = P.vz = 0; P.grind = null;
    popTrick(msg || 'BAIL!', false, true);
    CS.audio.sfx('bail');
    burst(P.x, P.y + 0.5, P.z, '#ffffff', 20, 6);
    return true;
  }

  function goAir(vy) {
    P.grounded = false; P.vy = vy; P.surf = null;
    P.air = { t: 0, idle: 0 };
    P.spin = 0; P.flip = 0;
  }

  function land(p) {
    P.grounded = true; P.vy = 0; P.gvy = 0; P.surf = p.surf;
    const a = P.air || { t: 0, idle: 0 };
    const as = Math.abs(P.spin), af = Math.abs(P.flip);
    const halfs = Math.round(as / Math.PI), flips = Math.round(af / (Math.PI * 2));
    const spinErr = Math.abs(as - halfs * Math.PI), flipErr = Math.abs(af - flips * Math.PI * 2);
    P.speed = Math.max(P.speed, Math.hypot(P.vx, P.vz));
    if (flipErr > 1.15 || spinErr > 1.35) { doBail(flipErr > 1.15 ? 'BAIL! Land on your wheels' : 'BAIL! Square up your spin'); }
    else {
      const deg = halfs * 180, parts = [];
      if (deg) parts.push(deg + (halfs % 2 ? ' Fakie' : ''));
      if (flips) parts.push((flips === 2 ? 'Double ' : flips >= 3 ? 'Triple ' : '') + (P.flip > 0 ? 'Front Flip' : 'Backflip'));
      if (!parts.length && a.t > 0.75) parts.push(CS.pick(Math.random, AIRS));
      if (parts.length) addTrick(parts.join(' '), deg * 1.6 + flips * 650 + a.t * 140);
      if (a.t > 0.4) CS.audio.sfx('land');
    }
    P.spin = 0; P.flip = 0; P.air = null;
  }

  function findRail() {
    let best = null, bd = 1e9;
    for (const r of W.rails) {
      const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, l2 = dx * dx + dz * dz;
      if (l2 < 0.01) continue;
      const t = ((P.x - r.a.x) * dx + (P.z - r.a.z) * dz) / l2;
      if (t < 0 || t > 1) continue;
      const d = Math.hypot(P.x - (r.a.x + dx * t), P.z - (r.a.z + dz * t));
      if (d > 1.3) continue;
      const dy = P.y - (r.a.y + (r.b.y - r.a.y) * t);
      if (dy < -1.5 || dy > 1.4) continue;
      const score = d + Math.abs(dy) * 0.5;
      if (score < bd) { bd = score; best = { r, t }; }
    }
    return best;
  }
  function startGrind(f) {
    const r = f.r, dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, dy = r.b.y - r.a.y;
    const vx = P.grounded ? Math.sin(P.heading) * P.speed : P.vx, vz = P.grounded ? Math.cos(P.heading) * P.speed : P.vz;
    const dir = (vx * dx + vz * dz) >= 0 ? 1 : -1;
    P.grind = { r, t: f.t, dir, name: CS.pick(Math.random, GRINDS), time: 0 };
    P.speed = Math.max(Math.hypot(vx, vz), 9);
    P.heading = Math.atan2(dx * dir, dz * dir);
    P.grounded = false; P.air = null; P.spin = P.flip = 0;
    addTrick(P.grind.name, 150);
    void dy;
    CS.audio.sfx('grind');
  }
  function endGrind(vy) {
    const g = P.grind, r = g.r;
    const ux = (r.b.x - r.a.x) / r.len * g.dir, uz = (r.b.z - r.a.z) / r.len * g.dir;
    const hl = Math.hypot(ux, uz) || 1;
    P.grind = null; P.grindCd = 0.35;
    P.heading = Math.atan2(ux, uz);
    P.vx = ux / hl * P.speed; P.vz = uz / hl * P.speed;
    P.grounded = false; P.vy = vy; P.air = { t: 0, idle: 0 }; P.spin = P.flip = 0;
  }
  function updateGrind(dt) {
    const g = P.grind, r = g.r;
    const slope = (r.b.y - r.a.y) / r.len * g.dir;
    P.speed = Math.min(24, Math.max(7, P.speed - slope * 14 * dt - 0.4 * dt));
    g.t += g.dir * P.speed * dt / r.len; g.time += dt;
    P.combo.pts += 260 * dt; P.combo.timer = 1.6;
    if (g.t < 0 || g.t > 1) { g.t = Math.max(0, Math.min(1, g.t)); place(); endGrind(4); return; }
    place();
    if (KP.Space) { endGrind(JUMP * (P.fx.jump > 0 ? 1.5 : 1)); CS.audio.sfx('jump'); return; }
    if (!shift()) { endGrind(3); return; }
    if (Math.random() < 0.7) burst(P.x, P.y + 0.05, P.z, Math.random() < 0.5 ? '#ffd34d' : '#ff8a3d', 2, 4);
    function place() { const p = r.a.clone().lerp(r.b, g.t); P.x = p.x; P.y = p.y; P.z = p.z; }
  }

  const shift = () => K.ShiftLeft || K.ShiftRight;

  function updateSkate(dt) {
    const turn = (K.KeyA ? 1 : 0) - (K.KeyD ? 1 : 0);
    const max = MAXS * (P.fx.speed > 0 ? 1.45 : 1);
    if (P.grounded) {
      if (P.surf && P.surf.dynamic) { P.x += P.surf.dx; P.z += P.surf.dz; }
      P.heading += turn * (2.9 - Math.min(P.speed, 20) * 0.06) * dt;
      if (K.KeyW) P.speed += (P.speed < max ? ACCEL : -4) * dt;
      else if (K.KeyS) P.speed -= BRAKE * dt;
      else P.speed -= 2.2 * dt;
      if (P.speed > max) P.speed -= 6 * dt;
      P.speed = Math.max(0, P.speed);
      P.vx = Math.sin(P.heading) * P.speed; P.vz = Math.cos(P.heading) * P.speed;
      if (KP.Space) {
        goAir(JUMP * (P.fx.jump > 0 ? 1.55 : 1) + Math.max(0, P.gvy) * 0.9);
        CS.audio.sfx('jump');
      }
    } else {
      const a = turn * 1.6 * dt;
      P.heading += a;
      const c = Math.cos(a), s = Math.sin(a), vx = P.vx;
      P.vx = vx * c + P.vz * s; P.vz = -vx * s + P.vz * c;
      if (K.ArrowLeft) P.spin += SPIN_RATE * dt;
      if (K.ArrowRight) P.spin -= SPIN_RATE * dt;
      if (K.ArrowUp) P.flip += FLIP_RATE * dt;
      if (K.ArrowDown) P.flip -= FLIP_RATE * dt;
      P.air.t += dt;
    }
    // horizontal movement, one axis at a time so we slide along walls
    const step = P.grounded ? 0.75 : 0.3;
    const nx = P.x + P.vx * dt;
    if (canMove(P.x, P.z, nx, P.z, P.y, step)) P.x = nx; else { P.vx *= -0.2; P.speed *= 0.5; }
    const nz = P.z + P.vz * dt;
    if (canMove(P.x, P.z, P.x, nz, P.y, step)) P.z = nz; else { P.vz *= -0.2; P.speed *= 0.5; }

    if (P.grounded) {
      const p = probe(P.x, P.z, P.y, 0.75);
      if (p.h < P.y - 0.3) {
        const launch = Math.max(0, P.gvy) * 1.12;
        goAir(launch);
        if (launch > 3) addTrick('Ramp Launch', 60);
      } else {
        P.gvy = P.gvy * 0.4 + ((p.h - P.y) / dt) * 0.6;
        P.y = p.h; P.surf = p.surf;
      }
    } else {
      P.vy -= GRAV * dt;
      let ny = P.y + P.vy * dt;
      const p = probe(P.x, P.z, P.y, 0.35);
      if (P.vy > 0 && ny + 1.8 > p.ceil) { ny = p.ceil - 1.8; P.vy = 0; }
      if (ny <= p.h && P.vy <= 0) { P.y = p.h; land(p); } else P.y = ny;
    }
    if (P.grindCd > 0) P.grindCd -= dt;
    if (shift() && P.grindCd <= 0 && P.bail <= 0 && (P.speed > 2 || !P.grounded)) {
      const f = findRail();
      if (f) startGrind(f);
    }
    if (P.grounded) {
      const c = P.combo;
      if (c.n) { c.timer -= dt; if (c.timer <= 0) bankCombo(); }
    }
  }

  function updateTrains(dt) {
    for (const t of W.trains) {
      const prevx = t.col.x, prevz = t.col.z;
      if (t.dwell > 0) {
        t.dwell -= dt;
        if (t.dwell <= 0) { t.idx = (t.idx + 1) % t.stops.length; if (state === 'play' && dist2(t.col.x, t.col.z) < 3600) CS.audio.sfx('horn'); }
      } else {
        const target = t.stops[t.idx], d = target - t.s;
        const v = Math.sign(d) * Math.min(t.speed, Math.abs(d) * 0.7 + 1.5);
        t.s += v * dt;
        if (Math.abs(target - t.s) < 0.05 || Math.sign(target - t.s) !== Math.sign(d)) { t.s = target; t.dwell = 3; }
      }
      const x = t.ax + t.ux * t.s, z = t.az + t.uz * t.s;
      t.col.x = x; t.col.z = z; t.col.dx = x - prevx; t.col.dz = z - prevz;
      t.g.position.set(x, t.Y, z); t.g.rotation.y = t.rot;
      if (state === 'play' && P && P.bail <= 0 && !P.grind) {
        const [lx, lz] = local(t.col, P.x, P.z);
        if (Math.abs(lx) < t.col.hw + 0.3 && Math.abs(lz) < t.col.hd + 0.3 && P.y < t.col.y1 - 0.5 && P.y > t.Y - 1.5) {
          const sx = (lx >= 0 ? 1 : -1) * (t.col.hw + 0.7);
          const [wx, wz] = toWorld(t.col.x, t.col.z, t.rot, sx, lz);
          P.x = wx; P.z = wz;
          doBail('BAIL! Mind the train');
        }
      }
    }
  }
  const dist2 = (x, z) => (P ? (x - P.x) ** 2 + (z - P.z) ** 2 : 1e9);

  function collect(pk) {
    const d = pk.def;
    pk.taken = true; scene.remove(pk.obj);
    burst(pk.obj.position.x, pk.obj.position.y, pk.obj.position.z, d.color || '#ffd34d', d.kind === 'money' ? 8 : 24);
    if (d.kind === 'money') { P.money += d.value; P.score += d.value * 10; CS.audio.sfx('coin'); }
    else if (d.kind === 'tool') {
      P.tools.push(d.id); P.score += 1000; CS.audio.sfx('tool');
      toast(`${d.name} found! ${P.tools.length}/${P.toolDefs.length}`);
      buildToolHud();
      if (P.tools.length >= P.toolDefs.length) setTimeout(() => finish(true), 900);
    } else if (d.kind === 'food') {
      const e = d.effect || {};
      if (e.type === 'shield') P.shield = true;
      else if (e.type === 'cash') P.money += e.amount || 0;
      else if (e.type in P.fx) P.fx[e.type] = e.dur || 10;
      P.score += 250;
      toast(d.msg || d.name);
      CS.audio.sfx('food');
    }
  }
  function updatePickups(dt, t) {
    const cy = P ? P.y + 0.9 : 0;
    for (const pk of W.pickups) {
      if (pk.taken) continue;
      const o = pk.obj;
      o.rotation.y += dt * (pk.def.kind === 'tool' ? 1.2 : 2.2);
      if (state !== 'play') continue;
      if (P.fx.magnet > 0 && pk.def.kind !== 'tool') {
        const dx = P.x - o.position.x, dy = cy - o.position.y, dz = P.z - o.position.z, d = Math.hypot(dx, dy, dz);
        if (d < 16) { const k = Math.min(1, dt * 22 / d); o.position.x += dx * k; o.position.y += dy * k; o.position.z += dz * k; pk.pulled = true; }
      }
      if (!pk.pulled) o.position.y = pk.y + Math.sin(t * 3 + pk.ph) * 0.18;
      const dx = P.x - o.position.x, dy = cy - o.position.y, dz = P.z - o.position.z;
      if (dx * dx + dy * dy + dz * dz < (pk.def.kind === 'tool' ? 3.2 : 2.3)) collect(pk);
    }
  }

  function animateSkater(dt) {
    const m = P.model;
    m.root.position.set(P.x, P.y, P.z);
    const pushing = P.grounded && K.KeyW && P.bail <= 0;
    P.stride += dt * (pushing ? 7 : 0);
    const sw = pushing ? Math.sin(P.stride) * 0.55 : 0;
    const lerp = (a, b, k) => a + (b - a) * Math.min(1, k * dt);
    let legX = 0, crouch = 0, lean = 0;
    if (P.grind) { crouch = 0.18; m.legL.rotation.x = lerp(m.legL.rotation.x, -0.5, 14); m.legR.rotation.x = lerp(m.legR.rotation.x, 0.6, 14); m.pivot.rotation.z = Math.sin(P.grind.time * 9) * 0.06; }
    else if (!P.grounded) { legX = (Math.abs(P.flip) > 0.3 || Math.abs(P.spin) > 0.3) ? -0.9 : -0.35; m.legL.rotation.x = lerp(m.legL.rotation.x, legX, 10); m.legR.rotation.x = lerp(m.legR.rotation.x, legX, 10); }
    else { m.legL.rotation.x = lerp(m.legL.rotation.x, sw, 12); m.legR.rotation.x = lerp(m.legR.rotation.x, -sw, 12); crouch = K.KeyS ? 0.12 : 0.04; lean = -((K.KeyA ? 1 : 0) - (K.KeyD ? 1 : 0)) * 0.18 * Math.min(1, P.speed / 10); }
    m.armL.rotation.x = lerp(m.armL.rotation.x, P.grind ? -1.2 : -sw * 0.8, 10);
    m.armR.rotation.x = lerp(m.armR.rotation.x, P.grind ? 0.9 : sw * 0.8, 10);
    m.armL.rotation.z = lerp(m.armL.rotation.z, P.grounded ? 0.22 : 1.1, 8);
    m.armR.rotation.z = lerp(m.armR.rotation.z, P.grounded ? -0.22 : -1.1, 8);
    m.pivot.position.y = 0.95 - crouch;
    m.root.rotation.order = 'YXZ';
    if (P.bail > 0) {
      const k = Math.min(1, (1.3 - P.bail) * 6);
      m.root.rotation.set(0, P.heading, 0); m.pivot.rotation.set(-k * Math.PI / 2, 0, 0); m.pivot.position.y = 0.95 - k * 0.7;
    } else {
      m.root.rotation.set(0, P.heading + P.spin, 0);
      m.pivot.rotation.x = P.flip; if (!P.grind) m.pivot.rotation.z = lerp(m.pivot.rotation.z, lean, 8);
    }
    const g = P.grind ? P.y : probe(P.x, P.z, P.y + 0.1, 0.1).h;
    P.shadow.position.set(P.x, g + 0.04, P.z);
    P.shadow.scale.setScalar(Math.max(0.4, 1 - (P.y - g) * 0.08));
  }

  function updateCamera(dt) {
    let dy = P.heading - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    camYaw += dy * Math.min(1, dt * (P.grind ? 6 : 3.5));
    const dist = 7.5 + P.speed * 0.1, hgt = 3.2 + P.speed * 0.03;
    const head = new T.Vector3(P.x, P.y + 1.6, P.z);
    const want = new T.Vector3(P.x - Math.sin(camYaw) * dist, P.y + hgt, P.z - Math.cos(camYaw) * dist);
    for (let k = 1; k <= 8; k++) {
      const p = head.clone().lerp(want, k / 8);
      if (solidAt(p.x, p.y, p.z)) { want.copy(head.clone().lerp(want, Math.max(0.15, (k - 1.5) / 8))); break; }
    }
    if (camSnap) { cam.position.copy(want); camSnap = false; } else cam.position.lerp(want, 1 - Math.exp(-dt * 9));
    cam.lookAt(P.x + Math.sin(camYaw) * 2, P.y + 1.3, P.z + Math.cos(camYaw) * 2);
    const fov = 68 + Math.min(P.speed, 25) * 0.55;
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }

  function update(dt) {
    P.elapsed += dt;
    if (L.timeLimit) { P.time -= dt; if (P.time <= 0) { P.time = 0; finish(false); return; } }
    for (const k in P.fx) if (P.fx[k] > 0) P.fx[k] = Math.max(0, P.fx[k] - dt);
    if (P.bail > 0) {
      P.bail -= dt;
      if (P.bail <= 0) { P.y = probe(P.x, P.z, P.y + 0.5, 0.5).h; P.grounded = true; P.vy = 0; }
      else if (!P.grounded) { P.vy -= GRAV * dt; const p = probe(P.x, P.z, P.y, 0.35); P.y += P.vy * dt; if (P.y <= p.h) { P.y = p.h; P.grounded = true; P.vy = 0; } }
    } else if (P.grind) updateGrind(dt);
    else updateSkate(dt);
    if (KP.KeyR) { P.x = L.spawn.x; P.z = L.spawn.z; P.y = probe(P.x, P.z, 50, 0).h; P.heading = L.spawn.heading || 0; P.speed = 0; P.grind = null; P.grounded = true; P.vx = P.vz = P.vy = 0; P.air = null; P.spin = P.flip = 0; }
    if (P.y < -20) { P.y = 0; P.grounded = true; }
    animateSkater(dt);
    updateCamera(dt);
    CS.audio.loops(!!P.grind, P.grounded && P.bail <= 0 ? Math.min(1, P.speed / 15) : 0);
    hud();
  }

  // =====================================================================
  //  HUD
  // =====================================================================
  function set(id, v, prop = 'textContent') { if (hudCache[id + prop] !== v) { hudCache[id + prop] = v; $(id)[prop] = v; } }
  function hud() {
    set('score', P.score.toLocaleString());
    set('money', '$' + P.money.toLocaleString());
    if (L.timeLimit) { const s = Math.ceil(P.time); set('timer', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
    $('speedBar').style.width = Math.min(100, P.speed / 25 * 100) + '%';
    const c = P.combo;
    if (c.n) {
      set('trickNames', c.names.join(' + '));
      set('trickPts', `${Math.round(c.pts).toLocaleString()} × ${c.n}${P.fx.mult > 0 ? ' × 2' : ''}`);
      $('trick').className = 'trick on';
    } else if (!$('trick').classList.contains('pop')) $('trick').className = 'trick';
    const fx = Object.keys(P.fx).filter(k => P.fx[k] > 0).map(k => `<div class="chip">${FX_LABEL[k]}<i style="width:${Math.min(100, P.fx[k] * 9)}%"></i></div>`);
    if (P.shield) fx.push('<div class="chip">Bao Shield<i style="width:100%"></i></div>');
    set('fx', fx.join(''), 'innerHTML');
    if (toastT && performance.now() > toastT) { $('toast').className = 'toast'; toastT = 0; }
  }
  function buildToolHud() {
    $('tools').innerHTML = P.toolDefs.map((d, i) => {
      const got = P.tools.filter(id => id === d.id).length > P.toolDefs.slice(0, i).filter(x => x.id === d.id).length;
      return `<span class="tool ${got ? 'got' : ''}" style="--c:${d.color}">${d.name}</span>`;
    }).join('');
  }
  let popTimer;
  function popTrick(text, good, bad) {
    set('trickNames', text); set('trickPts', '');
    $('trick').className = 'trick on pop' + (bad ? ' bad' : '');
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { $('trick').className = 'trick'; }, 1100);
    void good;
  }
  function toast(msg) { $('toast').textContent = msg; $('toast').className = 'toast on'; toastT = performance.now() + 2800; }

  function finish(cleared) {
    if (state !== 'play') return;
    bankCombo();
    state = 'done';
    CS.audio.loops(false, 0);
    CS.audio.sfx('done');
    const t = Math.round(P.elapsed);
    $('resTitle').textContent = cleared ? 'Kit complete!' : "Time's up!";
    $('resSub').textContent = cleared ? `Every skate tool in ${L.name} found.` : `You found ${P.tools.length} of ${P.toolDefs.length} skate tools.`;
    $('resStats').innerHTML = [
      ['Score', P.score.toLocaleString()], ['Cash', '$' + P.money.toLocaleString()],
      ['Tools', `${P.tools.length}/${P.toolDefs.length}`], ['Best combo', P.best.toLocaleString()],
      ['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('btnNext').hidden = LI >= CS.levels.length - 1;
    $('btnKeep').hidden = !cleared;
    $('results').hidden = false;
  }

  // =====================================================================
  //  Main loop & API
  // =====================================================================
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (scene && state !== 'pause') {
      updateTrains(dt);
      W.anim.forEach(f => f(dt));
      if (state === 'play') update(dt);
      else if (state === 'menu' || state === 'done') {
        orbit += dt * 0.08;
        const c = L.menuCam || { x: L.spawn.x, z: L.spawn.z, r: 45, y: 34 };
        cam.position.set(c.x + Math.cos(orbit) * c.r, c.y, c.z + Math.sin(orbit) * c.r);
        cam.lookAt(c.x, 3, c.z);
        if (P) animateSkater(dt);
      }
      updatePickups(dt, t);
      updateParticles(dt);
      R.render(scene, cam);
    }
    for (const k in KP) delete KP[k];
  }

  function onKey(e, down) {
    const c = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && state === 'play') e.preventDefault();
    if (down) {
      if (!K[c]) KP[c] = true;
      if ((c === 'Escape' || c === 'KeyP') && (state === 'play' || state === 'pause')) CS.engine.togglePause();
      if (c === 'KeyM') { const m = CS.audio.toggleMute(); toast(m ? 'Sound off' : 'Sound on'); }
    }
    K[c] = down;
  }

  CS.engine = {
    boot() {
      R = new T.WebGLRenderer({ canvas: $('game'), antialias: true });
      R.setPixelRatio(Math.min(devicePixelRatio, 2));
      cam = new T.PerspectiveCamera(70, 1, 0.1, 1500);
      clock = new T.Clock();
      const resize = () => { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
      addEventListener('resize', resize); resize();
      addEventListener('keydown', e => onKey(e, true));
      addEventListener('keyup', e => onKey(e, false));
      addEventListener('blur', () => { for (const k in K) K[k] = false; if (state === 'play') CS.engine.togglePause(); });
      this.showMenu();
      frame();
    },
    showMenu() {
      state = 'menu';
      if (!L || L !== CS.levels[0]) { LI = 0; buildLevel(CS.levels[0]); resetPlayer(); }
      $('hud').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('menu').hidden = false;
    },
    start(i) {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      CS.audio.init(); CS.audio.pause(false);
      LI = i; buildLevel(CS.levels[i]); resetPlayer();
      $('lvlName').textContent = L.name;
      $('timer').hidden = !L.timeLimit;
      $('menu').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('hud').hidden = false;
      toast(L.intro || 'Find every skate tool!');
      state = 'play'; camSnap = true;
    },
    next() { this.start(Math.min(LI + 1, CS.levels.length - 1)); },
    replay() { this.start(LI); },
    keep() { $('results').hidden = true; state = 'play'; L = Object.assign({}, L, { timeLimit: 0 }); $('timer').hidden = true; },
    step(dt, n = 1) { for (let i = 0; i < n; i++) { updateTrains(dt); if (state === 'play') update(dt); updatePickups(dt, i * dt); for (const k in KP) delete KP[k]; } },
    // Dev hooks (used for headless testing; handy from the console too)
    debugSet(o) { Object.assign(P, o); if (o.y == null && o.x != null) P.y = probe(P.x, P.z, 50, 0.1).h; camYaw = P.heading; camSnap = true; },
    scene: () => scene,
    debug() { return { calls: R.info.render.calls, tris: R.info.render.triangles, state, P: P && { x: P.x, y: P.y, z: P.z, speed: P.speed, grounded: P.grounded, heading: P.heading, grind: !!P.grind, score: P.score }, cam: cam.position.toArray(), fov: cam.fov, colliders: W.colliders.length, rails: W.rails.length, pickups: W.pickups.length }; },
    togglePause() {
      if (state === 'play') { state = 'pause'; $('pause').hidden = false; CS.audio.loops(false, 0); }
      else if (state === 'pause') { state = 'play'; $('pause').hidden = true; clock.getDelta(); }
    },
  };
})(window.CS);
