// The jammer: a roller derby skater on quads, built from toon-shaded primitives.
(function (CS) {
  'use strict';
  const T = THREE, M = CS.mesh, at = CS.at, B = CS.box;

  function numberMat(num, base, ink) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#ffd34d'; x.fillRect(0, 88, 128, 14);
    x.font = '900 64px "Bungee", "Rubik", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = ink; x.strokeText(num, 64, 52);
    x.fillStyle = '#ffffff'; x.fillText(num, 64, 52);
    return CS.toon('#ffffff', { map: new T.CanvasTexture(c) });
  }

  function star(color) {
    const s = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.045 : 0.1, a = i / 10 * Math.PI * 2 + Math.PI / 2;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new T.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.center();
    return M(g, color, 0);
  }

  CS.makeSkater = (o = {}) => {
    const C = Object.assign({
      jersey: '#e0262b', trim: '#ffd34d', shorts: '#16131c', skin: '#c58c5c', socks: '#ff4fa0',
      pads: '#16131c', boot: '#f5f3ef', wheels: '#39e6c0', helmet: '#16131c', star: '#ffd34d', hair: '#1a1210',
      number: '88',
    }, o);
    const root = new T.Group();      // at the feet, yaw
    const pivot = new T.Group();     // at the hips, for flips and leaning
    pivot.position.y = 0.95;
    root.add(pivot);
    const body = new T.Group(); body.position.y = -0.95; pivot.add(body);

    // Torso: jersey with the number front and back
    const jm = CS.toon(C.jersey), nm = numberMat(C.number, C.jersey, '#16131c');
    const torso = new T.Mesh(new T.BoxGeometry(0.46, 0.5, 0.28), [jm, jm, jm, jm, nm, nm]);
    CS.outline(torso, 0.035);
    body.add(at(torso, 0, 1.33, 0));
    body.add(at(B(0.47, 0.06, 0.29, C.trim, 0), 0, 1.1, 0));
    body.add(at(B(0.44, 0.24, 0.3, C.shorts, 0.035), 0, 0.98, 0));
    body.add(at(M(new T.CylinderGeometry(0.07, 0.08, 0.12, 8), C.skin, 0.02), 0, 1.62, 0));
    body.add(at(M(new T.SphereGeometry(0.17, 16, 12), C.skin, 0.035), 0, 1.77, 0.01));
    // helmet + jammer stars on each side
    const helmet = at(M(new T.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), C.helmet, 0.035), 0, 1.79, 0);
    body.add(helmet);
    [-1, 1].forEach(s => { const st = at(star(C.star), s * 0.19, 1.86, 0); st.rotation.y = s * Math.PI / 2; body.add(st); });
    const pony = at(M(new T.CylinderGeometry(0.05, 0.03, 0.34, 8), C.hair, 0.025), 0, 1.66, -0.22);
    pony.rotation.x = 0.5; body.add(pony);
    body.add(at(M(new T.SphereGeometry(0.045, 8, 6), C.socks, 0), 0, 1.79, -0.2));
    // mouthguard grin
    body.add(at(B(0.12, 0.03, 0.02, '#39e6c0', 0), 0, 1.71, 0.17));

    // Legs: pivot at the hip so they can swing while pushing
    const wheels = [];
    const leg = side => {
      const g = new T.Group(); g.position.set(side * 0.12, 0.92, 0);
      g.add(at(B(0.17, 0.34, 0.19, C.skin, 0.03), 0, -0.16, 0));
      g.add(at(B(0.2, 0.15, 0.23, C.pads, 0.03), 0, -0.33, 0.03));
      g.add(at(B(0.15, 0.25, 0.17, C.socks, 0.03), 0, -0.45, 0));
      g.add(at(B(0.155, 0.05, 0.175, '#ffffff', 0), 0, -0.42, 0));
      g.add(at(B(0.2, 0.2, 0.32, C.boot, 0.03), 0, -0.66, 0.03));
      g.add(at(B(0.18, 0.04, 0.42, '#8d96a3', 0.02), 0, -0.78, 0.03));
      g.add(at(M(new T.CylinderGeometry(0.045, 0.05, 0.08, 10), C.socks, 0.02), 0, -0.84, 0.25));
      for (const wx of [-0.09, 0.09]) for (const wz of [-0.1, 0.16]) {
        const w = at(M(new T.CylinderGeometry(0.065, 0.065, 0.07, 12), C.wheels, 0.02), wx, -0.855, wz);
        w.rotation.z = Math.PI / 2; g.add(w); wheels.push(w);
      }
      body.add(g); return g;
    };
    const arm = side => {
      const g = new T.Group(); g.position.set(side * 0.29, 1.52, 0); g.rotation.z = side * 0.22;
      g.add(at(B(0.14, 0.13, 0.15, C.jersey, 0.03), 0, -0.04, 0));
      g.add(at(B(0.1, 0.2, 0.11, C.skin, 0.03), 0, -0.18, 0));
      g.add(at(B(0.14, 0.11, 0.15, C.pads, 0.03), 0, -0.3, 0));
      g.add(at(B(0.09, 0.16, 0.1, C.skin, 0.03), 0, -0.42, 0));
      g.add(at(B(0.12, 0.08, 0.12, C.pads, 0.03), 0, -0.52, 0));
      body.add(g); return g;
    };
    const legL = leg(1), legR = leg(-1), armL = arm(1), armR = arm(-1);
    return { root, pivot, body, legL, legR, armL, armR, wheels };
  };
})(window.CS);
