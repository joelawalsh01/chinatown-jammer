// The jammer: a roller derby skater on quads, built from toon-shaded primitives.
// Jointed rig: hips → knees → ankles, shoulders → elbows, a torso that leans, a swinging braid
// and wheels that spin. Body parts in each joint are merged (CS.compact) to keep draw calls low.
(function (CS) {
  'use strict';
  const T = THREE, at = CS.at;

  // A limb segment hanging down from its joint: top at y = 0, bottom at y = -len.
  const seg = (len, rTop, rBot, mat, t = 0.02, n = 12) => {
    const g = new T.CylinderGeometry(rTop, rBot, len, n); g.translate(0, -len / 2, 0);
    return CS.mesh(g, mat, t);
  };
  const ball = (r, mat, sx = 1, sy = 1, sz = 1, t = 0.02) => CS.mesh(new T.SphereGeometry(r, 14, 10).scale(sx, sy, sz), mat, t);
  const box = (w, h, d, mat, t = 0.02) => CS.box(w, h, d, mat, t);
  const grp = (x, y, z, ...kids) => { const g = new T.Group(); g.position.set(x, y, z); kids.forEach(k => g.add(k)); return g; };

  // Jersey wrapped around the torso cylinder: number on the front (u = 0) and back (u = 0.5).
  function jerseyMat(num, base, trim, ink) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 512, 256);
    x.fillStyle = trim; x.fillRect(0, 214, 512, 18); x.fillRect(0, 0, 512, 10);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(118, 0, 10, 256); x.fillRect(384, 0, 10, 256);   // side seams
    x.font = '900 110px "Bungee", "Rubik", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 12; x.strokeStyle = ink; x.fillStyle = '#ffffff';
    for (const cx of [0, 512, 256]) { x.strokeText(num, cx, 112); x.fillText(num, cx, 112); }
    x.font = '800 30px "Rubik", sans-serif'; x.fillStyle = trim; x.fillText('JAMMER', 256, 40);
    const t = new T.CanvasTexture(c); t.anisotropy = 4;
    return CS.toon('#ffffff', { map: t });
  }
  // Striped tube socks.
  const sockCache = {};
  function sockMat(base, stripe) {
    const k = base + stripe;
    if (sockCache[k]) return sockCache[k];
    const c = document.createElement('canvas'); c.width = 16; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 16, 64);
    x.fillStyle = stripe; x.fillRect(0, 6, 16, 7); x.fillRect(0, 18, 16, 7);
    return (sockCache[k] = CS.toon('#ffffff', { map: new T.CanvasTexture(c) }));
  }

  function star(color) {
    const s = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.042 : 0.095, a = i / 10 * Math.PI * 2 + Math.PI / 2;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new T.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.center();
    return CS.mesh(g, color, 0);
  }

  CS.makeSkater = (o = {}) => {
    const C = Object.assign({
      jersey: '#e0262b', trim: '#ffd34d', shorts: '#16131c', skin: '#c58c5c', socks: '#ff4fa0', stripe: '#ffffff',
      pads: '#16131c', padCap: '#5b5f6b', boot: '#f5f3ef', lace: '#ff4fa0', wheels: '#39e6c0', hub: '#f5f3ef',
      helmet: '#16131c', star: '#ffd34d', hair: '#1a1210', guard: '#39e6c0', eyes: '#2a1a12',
      number: '88',
    }, o);
    const root = new T.Group();      // at the feet, yaw
    const pivot = new T.Group();     // at the hips, for flips and leaning
    pivot.position.y = 0.95;
    root.add(pivot);
    const body = new T.Group(); body.position.y = -0.95; pivot.add(body);

    // ---------- Torso, head and helmet (leans forward from the hips) ----------
    const torso = grp(0, 0.95, 0); body.add(torso);
    const add = (m, x, y, z) => { torso.add(at(m, x, y - 0.95, z)); return m; };
    add(CS.mesh(new T.CylinderGeometry(0.165, 0.18, 0.22, 16).scale(1, 1, 0.72), C.shorts, 0.03), 0, 0.98, 0);
    add(CS.mesh(new T.CylinderGeometry(0.168, 0.168, 0.04, 16).scale(1, 1, 0.73), C.trim, 0), 0, 1.085, 0);
    add(CS.mesh(new T.CylinderGeometry(0.205, 0.16, 0.44, 18, 1, true).scale(1, 1, 0.66), jerseyMat(C.number, C.jersey, C.trim, '#16131c'), 0.03), 0, 1.3, 0);
    add(CS.mesh(new T.CylinderGeometry(0.205, 0.205, 0.03, 18).scale(1, 1, 0.66), C.jersey, 0.02), 0, 1.515, 0);
    add(CS.mesh(new T.CylinderGeometry(0.085, 0.1, 0.05, 14).scale(1, 1, 0.8), C.trim, 0), 0, 1.545, 0);
    for (const s of [-1, 1]) add(ball(0.088, C.jersey, 1, 0.9, 0.9), s * 0.205, 1.46, 0);
    add(seg(0.1, 0.055, 0.058, C.skin), 0, 1.62, 0);
    // head and face
    add(ball(0.135, C.skin, 1, 1.12, 1.02, 0.025), 0, 1.69, 0.005);
    for (const s of [-1, 1]) {
      add(ball(0.027, '#ffffff', 1, 1.25, 0.5, 0), s * 0.047, 1.676, 0.124);
      add(ball(0.015, C.eyes, 1, 1.2, 0.6, 0), s * 0.047, 1.674, 0.136);
      add(box(0.05, 0.013, 0.012, C.hair, 0), s * 0.05, 1.703, 0.13).rotation.z = -s * 0.15;
      add(ball(0.03, C.skin, 0.6, 1, 1, 0.01), s * 0.136, 1.69, 0);
    }
    add(ball(0.02, CS.toon(new T.Color(C.skin).multiplyScalar(0.85).getStyle()), 1, 1, 1, 0), 0, 1.652, 0.137);
    add(box(0.075, 0.026, 0.025, C.guard, 0), 0, 1.608, 0.121);
    // hair under the helmet, and a braid that swings
    add(CS.mesh(new T.SphereGeometry(0.143, 14, 10, Math.PI, Math.PI, 0.2 * Math.PI, 0.42 * Math.PI), C.hair, 0.02), 0, 1.69, 0);
    const pony = grp(0, 1.68 - 0.95, -0.15); torso.add(pony);
    [0.055, 0.05, 0.046, 0.042, 0.036].forEach((r, i) => pony.add(at(ball(r, C.hair, 1, 1.25, 1, 0.015), 0, -i * 0.075, -i * 0.012)));
    pony.add(at(ball(0.03, C.socks, 1, 1, 1, 0), 0, -0.36, -0.06));
    // helmet with a jammer star on each side, vents and a chin strap
    add(CS.mesh(new T.SphereGeometry(0.16, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 1.06), C.helmet, 0.03), 0, 1.725, 0);
    add(CS.mesh(new T.CylinderGeometry(0.163, 0.163, 0.03, 18).scale(1, 1, 1.06), C.trim, 0), 0, 1.727, 0);
    for (const s of [-0.05, 0, 0.05]) add(box(0.022, 0.012, 0.22, '#3a3540', 0), s, 1.872, -0.01);
    for (const s of [-1, 1]) {
      const st = add(star(C.star), s * 0.158, 1.77, 0); st.rotation.y = s * Math.PI / 2;
    }

    // ---------- Arms: shoulder → elbow → wrist ----------
    const arm = side => {
      const g = grp(side * 0.255, 1.46 - 0.95, 0);
      g.rotation.z = side * 0.22;
      g.add(seg(0.13, 0.08, 0.068, C.jersey));
      g.add(at(seg(0.2, 0.054, 0.048, C.skin), 0, -0.08, 0));
      CS.compact(g);
      const elbow = grp(0, -0.28, 0);
      elbow.add(at(ball(0.062, C.pads, 1, 1.15, 1.15, 0.02), 0, 0, -0.015));
      elbow.add(at(ball(0.035, C.padCap, 1, 1.2, 0.8, 0), 0, 0.005, -0.065));
      elbow.add(seg(0.2, 0.047, 0.04, C.skin));
      elbow.add(at(seg(0.1, 0.054, 0.056, C.pads), 0, -0.13, 0));
      elbow.add(at(box(0.09, 0.02, 0.06, C.trim, 0), 0, -0.14, 0.03));
      elbow.add(at(ball(0.045, C.skin, 0.85, 1.1, 0.7), 0, -0.27, 0.005));
      CS.compact(elbow);
      g.add(elbow); torso.add(g);
      return [g, elbow];
    };
    // ---------- Legs: hip → knee → ankle, chunky derby knee pads and quad skates ----------
    const wheels = [];
    const leg = side => {
      const g = grp(side * 0.1, 0.92, 0);
      g.add(seg(0.38, 0.086, 0.07, C.skin));
      CS.compact(g);
      const knee = grp(0, -0.38, 0);
      knee.add(at(ball(0.1, C.pads, 1, 1.15, 1.05, 0.025), 0, -0.01, 0.035));
      knee.add(at(ball(0.07, C.padCap, 1, 1.1, 0.7, 0.015), 0, -0.01, 0.1));
      knee.add(at(box(0.15, 0.025, 0.05, C.trim, 0), 0, 0.075, -0.035));
      knee.add(at(seg(0.12, 0.064, 0.06, C.skin), 0, -0.06, 0));
      CS.compact(knee);
      knee.add(at(seg(0.16, 0.067, 0.062, sockMat(C.socks, C.stripe), 0.02), 0, -0.14, 0));
      const ankle = grp(0, -0.3, 0);
      ankle.add(at(seg(0.12, 0.078, 0.082, C.boot), 0, 0.04, 0));
      ankle.add(at(CS.mesh(new T.CylinderGeometry(0.084, 0.084, 0.028, 14), C.pads, 0), 0, 0.045, 0));
      ankle.add(at(ball(1, C.boot, 0.085, 0.065, 0.16, 0.02), 0, -0.04, 0.055));
      for (let i = 0; i < 3; i++) ankle.add(at(box(0.07, 0.012, 0.012, C.lace, 0), 0, 0.01 - i * 0.04, 0.083 + i * 0.012));
      ankle.add(at(box(0.15, 0.03, 0.3, '#2c2734', 0.015), 0, -0.095, 0.04));
      ankle.add(at(box(0.1, 0.02, 0.27, '#b8bec8', 0.01), 0, -0.12, 0.04));
      for (const z of [-0.06, 0.14]) ankle.add(at(box(0.17, 0.03, 0.045, '#8d96a3', 0.01), 0, -0.143, z));
      const toe = CS.mesh(new T.CylinderGeometry(0.036, 0.042, 0.07, 10).rotateX(-0.5), C.lace, 0.015);
      ankle.add(at(toe, 0, -0.155, 0.215));
      CS.compact(ankle);
      for (const wx of [-0.088, 0.088]) for (const wz of [-0.06, 0.14]) {
        const w = CS.mesh(new T.CylinderGeometry(0.062, 0.062, 0.052, 14).rotateZ(Math.PI / 2), C.wheels, 0.015);
        w.add(CS.mesh(new T.CylinderGeometry(0.03, 0.03, 0.056, 8).rotateZ(Math.PI / 2), C.hub, 0));
        w.add(at(CS.box(0.054, 0.1, 0.02, new T.Color(C.wheels).multiplyScalar(0.7).getStyle(), 0), 0, 0, 0));
        ankle.add(at(w, wx, -0.178, wz)); wheels.push(w);
      }
      knee.add(ankle); g.add(knee); body.add(g);
      return [g, knee, ankle];
    };
    const [legL, kneeL, ankleL] = leg(1), [legR, kneeR, ankleR] = leg(-1);
    const [armL, elbowL] = arm(1), [armR, elbowR] = arm(-1);
    CS.compact(torso);
    return { root, pivot, body, torso, legL, legR, kneeL, kneeR, ankleL, ankleR, armL, armR, elbowL, elbowR, wheels, pony };
  };
})(window.CS);
