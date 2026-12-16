// Chinatown Jammer — shared namespace, registries and cel-shading helpers.
// Everything hangs off window.CS so level files and item files can register themselves.
window.CS = window.CS || {};
(function (CS) {
  'use strict';
  const T = THREE;

  // ---------- Registries ----------
  CS.levels = [];
  CS.registerLevel = def => { CS.levels.push(def); };

  CS.items = {};
  CS.registerItem = (id, def) => { def.id = id; CS.items[id] = def; };

  // Small deterministic RNG so "random" ramps/pickups are the same every play of a level.
  CS.rng = seed => {
    let s = (Math.imul(seed | 0 || 1, 2654435761)) >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  };
  CS.pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

  // ---------- Cel shading ----------
  let grad;
  function gradient() {
    if (grad) return grad;
    const d = new Uint8Array([85, 85, 85, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
    grad = new T.DataTexture(d, 3, 1, T.RGBAFormat);
    grad.minFilter = grad.magFilter = T.NearestFilter;
    grad.generateMipmaps = false;
    grad.needsUpdate = true;
    return grad;
  }
  const cache = {};
  CS.toon = (color, opts) => {
    if (opts) return new T.MeshToonMaterial(Object.assign({ color, gradientMap: gradient() }, opts));
    if (!cache[color]) cache[color] = new T.MeshToonMaterial({ color, gradientMap: gradient() });
    return cache[color];
  };
  CS.OUTLINE = new T.MeshBasicMaterial({ color: 0x15111c, side: T.BackSide });

  // Inverted-hull outline: a slightly bigger black back-face copy of the mesh.
  CS.outline = (mesh, t = 0.05) => {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const s = new T.Vector3(), c = new T.Vector3();
    g.boundingBox.getSize(s); g.boundingBox.getCenter(c);
    const ax = v => 1 + 2 * Math.min(t, v * 0.35) / Math.max(v, 1e-3);
    const o = new T.Mesh(g, CS.OUTLINE);
    o.scale.set(ax(s.x), ax(s.y), ax(s.z));
    o.position.set(c.x * (1 - o.scale.x), c.y * (1 - o.scale.y), c.z * (1 - o.scale.z));
    mesh.add(o);
    return mesh;
  };

  // mesh(geometry, colorOrMaterial, outlineThickness)
  CS.mesh = (geo, mat, t = 0.05) => {
    const m = new T.Mesh(geo, mat && mat.isMaterial ? mat : CS.toon(mat || '#ffffff'));
    if (t > 0) CS.outline(m, t);
    return m;
  };
  CS.box = (w, h, d, color, t = 0.05) => CS.mesh(new T.BoxGeometry(w, h, d), color, t);
  CS.at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  CS.group = (...kids) => { const g = new T.Group(); kids.forEach(k => g.add(k)); return g; };

  // A box stretched between two points (rails, handrails, cables).
  CS.beam = (a, b, t, color, outline = 0.03) => {
    const A = new T.Vector3(...a), B = new T.Vector3(...b);
    const m = CS.mesh(new T.BoxGeometry(t, t, A.distanceTo(B)), color, outline);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.lookAt(B);
    return m;
  };

  // ---------- Batching ----------
  // Flat-colored toon meshes can share one vertex-colored material, so they merge together.
  let vcMat;
  const VC = () => vcMat || (vcMat = new T.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: gradient() }));
  const plain = m => m.isMeshToonMaterial && !m.map && !m.emissiveMap && m.emissive.getHex() === 0 && !m.polygonOffset && !m.transparent && !m.vertexColors;
  // parts: [{ geo, matrix, color? }] → one BufferGeometry (with a color attribute when colors are given)
  function merge(parts, colors) {
    let n = 0;
    const geos = parts.map(p => {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      g.applyMatrix4(p.matrix);
      n += g.attributes.position.count;
      return g;
    });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = colors ? new Float32Array(n * 3) : null;
    let i = 0;
    geos.forEach((g, k) => {
      const a = g.attributes, c = a.position.count;
      pos.set(a.position.array, i * 3);
      if (a.normal) nor.set(a.normal.array, i * 3);
      if (a.uv) uv.set(a.uv.array, i * 2);
      if (col) { const cc = parts[k].color; for (let v = 0; v < c; v++) col.set([cc.r, cc.g, cc.b], (i + v) * 3); }
      i += c;
      g.dispose();
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
  const partOf = (o, matrix) => ({ geo: o.geometry, matrix, color: o.material.color });

  // Merge all static meshes under `root`, one mesh per material and map cell. Objects flagged
  // userData.dynamic (pickups, trains, people, clouds) are left alone, with their children.
  CS.batchStatic = (root, cell = 40) => {
    root.updateMatrixWorld(true);
    const groups = new Map(), hits = [];
    const visit = o => {
      if (o.userData.dynamic) return;
      if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.geometry.attributes.position) {
        hits.push(o);
        const e = o.matrixWorld.elements, vc = plain(o.material);
        const k = (vc ? 'vc' : o.material.uuid) + '|' + Math.floor(e[12] / cell) + ',' + Math.floor(e[14] / cell);
        let g = groups.get(k);
        if (!g) groups.set(k, g = { mat: vc ? VC() : o.material, vc, list: [] });
        g.list.push(partOf(o, o.matrixWorld));
      }
      o.children.forEach(visit);
    };
    root.children.slice().forEach(visit);
    hits.forEach(o => o.parent && o.parent.remove(o));
    for (const { mat, vc, list } of groups.values()) {
      const m = new T.Mesh(merge(list, vc), mat);
      m.matrixAutoUpdate = false;
      m.receiveShadow = !!mat.isMeshToonMaterial;
      m.castShadow = m.receiveShadow && !mat.polygonOffset;   // flat street paint casts nothing
      root.add(m);
    }
    return groups.size;
  };

  // Merge a group's direct child meshes (and their outlines) into one colored mesh + one outline.
  // Used for animated rigs: compact each limb group so a character costs a handful of draw calls.
  CS.compact = (group, shadow = true) => {
    const body = [], line = [], drop = [];
    group.children.forEach(c => {
      if (!c.isMesh || !plain(c.material)) return;
      c.updateMatrix(); drop.push(c);
      body.push(partOf(c, c.matrix));
      c.children.forEach(o => { if (o.isMesh && o.material === CS.OUTLINE) { o.updateMatrix(); line.push({ geo: o.geometry, matrix: c.matrix.clone().multiply(o.matrix) }); } });
    });
    if (!drop.length) return group;
    drop.forEach(c => group.remove(c));
    const m = new T.Mesh(merge(body, true), VC()); m.castShadow = shadow; group.add(m);
    if (line.length) group.add(new T.Mesh(merge(line, false), CS.OUTLINE));
    return group;
  };

  // Glowing neon sign texture. Vertical signs stack CJK characters top to bottom.
  CS.signTexture = (text, o = {}) => {
    const chars = [...text], vertical = !!o.vertical;
    const latin = /^[\x00-\x7F]+$/.test(text);
    const fs = latin ? 80 : 100;
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    x.font = `900 ${fs}px "Rubik", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    const tw = x.measureText(text).width;
    c.width = vertical ? 150 : Math.ceil(tw + 90);
    c.height = vertical ? chars.length * 118 + 50 : 160;
    x.fillStyle = o.bg || '#1b0e16';
    x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = o.color || '#ff3b6b'; x.lineWidth = 10;
    x.strokeRect(10, 10, c.width - 20, c.height - 20);
    x.font = `900 ${fs}px "Rubik", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = o.color || '#ff3b6b'; x.shadowBlur = 22;
    x.fillStyle = o.color || '#ff3b6b';
    if (vertical) chars.forEach((ch, i) => x.fillText(ch, c.width / 2, 84 + i * 118));
    else x.fillText(text, c.width / 2, c.height / 2 + 4);
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.85)';
    if (vertical) chars.forEach((ch, i) => x.fillText(ch, c.width / 2, 84 + i * 118));
    else x.fillText(text, c.width / 2, c.height / 2 + 4);
    const tex = new T.CanvasTexture(c);
    tex.anisotropy = 4;
    return { tex, aspect: c.width / c.height };
  };

  // ---------- Level-building kit (use these inside level files) ----------
  CS.kit = {
    // A row of shop buildings along a street.
    // axis 'z': facades sit on the line x = at, from z=from to z=to; out=+1 puts buildings on the +x side.
    // axis 'x': facades on z = at, running along x.
    buildingRow(o) {
      const r = CS.rng(o.seed || 1), list = [];
      const depth = o.depth || [12, 16], height = o.height || [7, 18];
      const colors = o.colors || ['#e9d8b8', '#d96b4f', '#f2c14e', '#7fb7a4', '#e98aa0', '#c9b6e4', '#f4e9d8'];
      const signs = o.signs || CS.kit.SIGNS;
      let p = o.from;
      while (p < o.to - 5) {
        const w = Math.min(o.to - p, 8 + r() * 8);
        if (w < 5) break;
        const d = depth[0] + r() * (depth[1] - depth[0]);
        const h = height[0] + r() * (height[1] - height[0]);
        const along = p + w / 2, across = o.at + o.out * d / 2;
        const z = o.axis === 'x';
        list.push({
          x: z ? along : across, z: z ? across : along,
          w: z ? w : d, d: z ? d : w, h,
          color: CS.pick(r, colors),
          trim: CS.pick(r, ['#c8232c', '#1f8a6a', '#e0a82e', '#2a6fb0', '#b2306b']),
          roof: r() < (o.pagoda ?? 0.35) ? 'pagoda' : 'flat',
          face: z ? (o.out > 0 ? '-z' : '+z') : (o.out > 0 ? '-x' : '+x'),
          sign: r() < (o.signChance ?? 0.75) ? CS.pick(r, signs) : null,
          awning: r() < (o.awning ?? 0.5),
          seed: Math.floor(r() * 1e6),
        });
        p += w + (r() < 0.3 ? 1.5 : 0.2);
      }
      return list;
    },
    // Lantern strings across a street every `every` units.
    lanternStrings(o) {
      const out = [];
      for (let p = o.from; p <= o.to; p += o.every) {
        out.push(o.axis === 'x'
          ? { a: [p, o.y, o.at - o.half], b: [p, o.y, o.at + o.half], n: o.n || 7 }
          : { a: [o.at - o.half, o.y, p], b: [o.at + o.half, o.y, p], n: o.n || 7 });
      }
      return out;
    },
    SIGNS: ['點心', '餃子', '珍珠奶茶', '中國城', '麵館', '茶樓', '燒臘', '餐廳', '金龍', '福', 'DIM SUM', 'BOBA', 'NOODLES', 'BAKERY', 'HERBS', 'KARAOKE', '書店', '武館'],
  };
})(window.CS);
