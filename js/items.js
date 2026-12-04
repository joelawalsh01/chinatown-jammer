// Pickups: money, skate tools and Chinese-food power-ups.
// Add a new pickup with CS.registerItem(id, { kind, name, make(), ... }).
//   kind 'money' → value is added to cash
//   kind 'tool'  → a level goal; collect every tool placed in a level to clear it
//   kind 'food'  → effect: { type: 'speed'|'jump'|'magnet'|'shield'|'mult'|'cash', dur, amount }
(function (CS) {
  'use strict';
  const T = THREE, M = CS.mesh, at = CS.at, G = CS.group;
  const cyl = (rt, rb, h, seg = 16) => new T.CylinderGeometry(rt, rb, h, seg);
  const sph = (r, ws = 14, hs = 10) => new T.SphereGeometry(r, ws, hs);

  // ---------- Money ----------
  CS.registerItem('coin', {
    kind: 'money', name: 'Coin', value: 5, color: '#ffcf3a',
    make() { const m = M(cyl(0.34, 0.34, 0.09, 20), '#ffcf3a', 0.04); m.rotation.x = Math.PI / 2; return G(m); },
  });
  CS.registerItem('cash', {
    kind: 'money', name: 'Cash stack', value: 20, color: '#5fd068',
    make() {
      return G(at(M(new T.BoxGeometry(0.85, 0.22, 0.45), '#5fd068', 0.04), 0, 0, 0),
        at(M(new T.BoxGeometry(0.2, 0.24, 0.47), '#f3f7e6', 0), 0, 0, 0));
    },
  });
  CS.registerItem('hongbao', {
    kind: 'money', name: 'Red envelope', value: 88, color: '#e0262b',
    make() {
      return G(M(new T.BoxGeometry(0.55, 0.85, 0.07), '#e0262b', 0.04),
        at(M(new T.BoxGeometry(0.28, 0.28, 0.08), '#ffd34d', 0), 0, 0.1, 0));
    },
  });

  // ---------- Skate tools (level goals) ----------
  CS.registerItem('skatetool', {
    kind: 'tool', name: 'Skate Tool', color: '#c9d3e0',
    make() {
      const a = M(new T.BoxGeometry(0.16, 0.7, 0.1), '#c9d3e0', 0.04);
      const b = at(M(new T.BoxGeometry(0.14, 0.45, 0.1), '#c9d3e0', 0.04), -0.15, 0.45, 0); b.rotation.z = 0.6;
      const c = at(M(new T.BoxGeometry(0.14, 0.45, 0.1), '#c9d3e0', 0.04), 0.15, 0.45, 0); c.rotation.z = -0.6;
      const grip = at(M(new T.BoxGeometry(0.2, 0.3, 0.14), '#ff4fa0', 0.04), 0, -0.25, 0);
      return G(a, b, c, grip);
    },
  });
  CS.registerItem('wheels', {
    kind: 'tool', name: 'Fresh Wheels', color: '#8b5cf6',
    make() {
      const w = x => { const m = at(M(cyl(0.32, 0.32, 0.26, 20), '#8b5cf6', 0.04), x, 0, 0); m.rotation.z = Math.PI / 2;
        m.add(at(M(cyl(0.14, 0.14, 0.28, 12), '#f5f5f5', 0), 0, 0, 0)); return m; };
      return G(w(-0.18), w(0.18));
    },
  });
  CS.registerItem('bearings', {
    kind: 'tool', name: 'Speed Bearings', color: '#d9e3ee',
    make() {
      const o = M(new T.TorusGeometry(0.34, 0.1, 10, 24), '#d9e3ee', 0.04);
      const i = M(new T.TorusGeometry(0.18, 0.06, 8, 20), '#ffcf3a', 0.03);
      return G(o, i);
    },
  });
  CS.registerItem('toestop', {
    kind: 'tool', name: 'Toe Stop', color: '#ff4fa0',
    make() {
      return G(at(M(cyl(0.3, 0.34, 0.4, 18), '#ff4fa0', 0.04), 0, -0.1, 0),
        at(M(cyl(0.08, 0.08, 0.5, 10), '#c9d3e0', 0.03), 0, 0.33, 0));
    },
  });
  CS.registerItem('laces', {
    kind: 'tool', name: 'Neon Laces', color: '#39e6c0',
    make() { return G(M(new T.TorusKnotGeometry(0.26, 0.07, 64, 8, 2, 3), '#39e6c0', 0.03)); },
  });
  CS.registerItem('cushions', {
    kind: 'tool', name: 'Truck Cushions', color: '#ff8a3d',
    make() {
      return G(at(M(cyl(0.18, 0.3, 0.3, 14), '#ff8a3d', 0.04), 0, 0.16, 0),
        at(M(cyl(0.3, 0.18, 0.3, 14), '#ff8a3d', 0.04), 0, -0.16, 0));
    },
  });

  // ---------- Chinese food power-ups ----------
  CS.registerItem('dimsum', {
    kind: 'food', name: 'Dim Sum', color: '#e8b35a',
    effect: { type: 'speed', dur: 10 }, msg: 'Dim Sum Rush — top speed up!',
    make() {
      const basket = M(cyl(0.5, 0.48, 0.32, 18), '#d9a55a', 0.04);
      const bands = at(M(cyl(0.51, 0.51, 0.06, 18), '#a8742f', 0), 0, 0.08, 0);
      const siu = (x, z) => {
        const s = at(M(cyl(0.14, 0.16, 0.2, 10), '#f4cf62', 0.03), x, 0.26, z);
        s.add(at(M(sph(0.05, 8, 6), '#ff7a2f', 0), 0, 0.11, 0)); return s;
      };
      return G(basket, bands, siu(-0.2, 0.05), siu(0.2, 0.05), siu(0, -0.22));
    },
  });
  CS.registerItem('dumpling', {
    kind: 'food', name: 'Dumpling', color: '#f6efe0',
    effect: { type: 'jump', dur: 10 }, msg: 'Dumpling Hops — super jump!',
    make() {
      const body = M(sph(0.42, 16, 10), '#f6efe0', 0.04); body.scale.set(1.25, 0.65, 0.75);
      const pleat = at(M(new T.TorusGeometry(0.35, 0.07, 6, 16, Math.PI), '#ece2cb', 0.03), 0, 0.1, 0);
      return G(body, pleat);
    },
  });
  CS.registerItem('boba', {
    kind: 'food', name: 'Boba Tea', color: '#c99b6d',
    effect: { type: 'magnet', dur: 12 }, msg: 'Boba Magnet — loot flies to you!',
    make() {
      const cup = M(cyl(0.3, 0.24, 0.8, 16), '#c99b6d', 0.04);
      const lid = at(M(cyl(0.32, 0.32, 0.06, 16), '#ffffff', 0.03), 0, 0.42, 0);
      const straw = at(M(cyl(0.05, 0.05, 0.6, 8), '#ff4fa0', 0.03), 0.08, 0.65, 0); straw.rotation.z = -0.2;
      const g = G(cup, lid, straw);
      for (let i = 0; i < 6; i++) g.add(at(M(sph(0.07, 8, 6), '#2a1a14', 0), Math.cos(i) * 0.15, -0.3, Math.sin(i * 2) * 0.15));
      return g;
    },
  });
  CS.registerItem('bao', {
    kind: 'food', name: 'Char Siu Bao', color: '#fbf6ec',
    effect: { type: 'shield', dur: 0 }, msg: 'Bao Shield — your next bail is forgiven!',
    make() {
      const b = M(sph(0.42, 16, 10), '#fbf6ec', 0.04); b.scale.set(1, 0.78, 1);
      return G(b, at(M(sph(0.1, 8, 6), '#e04a3a', 0), 0, 0.33, 0));
    },
  });
  CS.registerItem('eggtart', {
    kind: 'food', name: 'Egg Tart', color: '#ffd23f',
    effect: { type: 'mult', dur: 12 }, msg: 'Egg Tart — double points!',
    make() {
      return G(M(cyl(0.45, 0.36, 0.22, 18), '#d48a3a', 0.04),
        at(M(cyl(0.38, 0.38, 0.06, 18), '#ffd23f', 0), 0, 0.1, 0));
    },
  });
  const FORTUNES = [
    'A long grind is in your future.', 'Wheels that roll together, stay together.',
    'Your next landing will be clean.', 'Fortune favors the jammer.',
    'Lucky numbers: 8, 18, 88.', 'Look up. The best lines are on the rooftops.',
    'Ride the train, but mind the doors.', 'You will find what you are skating for.',
  ];
  CS.registerItem('fortune', {
    kind: 'food', name: 'Fortune Cookie', color: '#f0b94e',
    effect: { type: 'cash', amount: 50 },
    get msg() { return '“' + FORTUNES[Math.floor(Math.random() * FORTUNES.length)] + '” +$50'; },
    make() {
      const c = M(new T.TorusGeometry(0.28, 0.16, 8, 14, Math.PI * 1.3), '#f0b94e', 0.04);
      c.rotation.x = 0.5;
      return G(c, at(M(new T.BoxGeometry(0.5, 0.08, 0.02), '#ffffff', 0), 0.1, -0.05, 0.1));
    },
  });

  CS.FOODS = ['dimsum', 'dumpling', 'boba', 'bao', 'eggtart', 'fortune'];
})(window.CS);
