// LEVEL 1 — Chinatown, golden hour.
// Broadway runs north–south (along z) at x = 0. Hill St is at x = -60, the elevated Metro
// runs above Spring St at x = 78. College St crosses at z = -60, Bernard St at z = 55.
// Downtown L.A. sits on the horizon to the south (-z). See README.md for every field.
(function () {
  const K = CS.kit;
  const rows = [
    // East side of Broadway
    K.buildingRow({ axis: 'z', at: 11, out: 1, from: -118, to: -68, seed: 11 }),
    K.buildingRow({ axis: 'z', at: 11, out: 1, from: -50, to: 47, seed: 12 }),
    K.buildingRow({ axis: 'z', at: 11, out: 1, from: 65, to: 118, seed: 13 }),
    // West side of Broadway (the middle block is Central Plaza)
    K.buildingRow({ axis: 'z', at: -11, out: -1, from: -118, to: -68, seed: 14 }),
    K.buildingRow({ axis: 'z', at: -11, out: -1, from: 65, to: 118, seed: 15 }),
    // Hill St, both sides
    K.buildingRow({ axis: 'z', at: -52, out: 1, from: -118, to: -68, seed: 16, depth: [10, 14] }),
    K.buildingRow({ axis: 'z', at: -52, out: 1, from: -50, to: 47, seed: 17, depth: [8, 10], height: [7, 11] }),
    K.buildingRow({ axis: 'z', at: -52, out: 1, from: 65, to: 118, seed: 18, depth: [10, 14] }),
    K.buildingRow({ axis: 'z', at: -68, out: -1, from: -118, to: 118, seed: 19, depth: [12, 18] }),
    // Spring St under the Metro
    K.buildingRow({ axis: 'z', at: 88, out: 1, from: -118, to: 118, seed: 20, depth: [12, 16], pagoda: 0.15 }),
    K.buildingRow({ axis: 'z', at: 68, out: -1, from: -118, to: -68, seed: 21, depth: [10, 14] }),
    K.buildingRow({ axis: 'z', at: 68, out: -1, from: 65, to: 118, seed: 22, depth: [10, 14] }),
  ];

  CS.registerLevel({
    id: 'chinatown-golden-hour',
    name: 'Chinatown · Golden Hour',
    blurb: 'Broadway, Central Plaza and the Metro line at sunset. Six skate tools are hidden around the neighborhood.',
    intro: 'Find all 6 skate tools! Try the Metro station ramps →',
    timeLimit: 0,                 // seconds; 0 = free skate
    bounds: 120,                  // playable half-size of the map
    spawn: { x: 0, z: 30, heading: Math.PI },
    menuCam: { x: -20, z: 0, r: 46, y: 32 },
    palette: {
      skyTop: '#ff7a59', skyBottom: '#ffd9a1', fog: '#ffc69a', fogNear: 80, fogFar: 340,
      ground: '#d6c9b5', street: '#4a4554', sunDir: [-40, 60, -120], skyline: '#8a6f9a', mountains: '#b18fae',
    },
    skyline: { dir: [0, -1] },

    streets: [
      { x1: 0, z1: -125, x2: 0, z2: 125, w: 14, name: 'N BROADWAY' },
      { x1: -60, z1: -125, x2: -60, z2: 125, w: 12, name: 'HILL ST' },
      { x1: 78, z1: -125, x2: 78, z2: 125, w: 12, name: 'SPRING ST' },
      { x1: -125, z1: -60, x2: 125, z2: -60, w: 12, name: 'COLLEGE ST' },
      { x1: -125, z1: 55, x2: 125, z2: 55, w: 12, name: 'BERNARD ST' },
    ],
    buildings: rows.flat(),

    // Central Plaza
    gates: [{ x: -12.5, z: 0, rot: Math.PI / 2, w: 14, h: 7, text: '中國城' }],
    dragonGates: [{ x: 0, z: -100, w: 20, h: 8 }],
    fountains: [{ x: -28, z: 0, r: 4 }],
    kiosks: [
      { x: -38, z: -30, w: 5, d: 4, rot: Math.PI / 2, color: '#f2c14e', trim: '#c8232c', sign: '點心' },
      { x: -38, z: 28, w: 5, d: 4, rot: Math.PI / 2, color: '#7fb7a4', trim: '#1f8a6a', sign: 'BOBA' },
      { x: -24, z: -38, w: 4, d: 3.5, rot: 0, color: '#e98aa0', trim: '#b2306b', sign: '餃子' },
      { x: -24, z: 36, w: 4, d: 3.5, rot: Math.PI, color: '#e9d8b8', trim: '#2a6fb0', sign: '茶' },
    ],
    boxes: [
      // planters & ledges in the plaza (grind: 'long' = long edges, 'all' = every edge)
      { x: -22, z: -16, w: 2, d: 12, h: 0.8, color: '#cdbb9b', grind: 'long' },
      { x: -22, z: 16, w: 2, d: 12, h: 0.8, color: '#cdbb9b', grind: 'long' },
      { x: -34, z: 0, w: 2.4, d: 16, h: 1.1, color: '#c8232c', grind: 'all' },
      // skate lot east of Broadway
      { x: 48, z: -10, w: 10, d: 2, h: 0.9, color: '#e9e2d6', grind: 'all' },
      { x: 48, z: 20, w: 3, d: 3, h: 1.2, color: '#ff6fa8', grind: 'all' },
    ],
    rails: [
      { a: [40, 0.9, 5], b: [56, 0.9, 5] },
      { a: [36, 0.6, -30], b: [36, 2.4, -42] },
      { a: [-6, 0.7, 70], b: [-6, 0.7, 100] },   // Broadway median rail
      { a: [6, 0.7, -20], b: [6, 0.7, 10] },
    ],
    ramps: [
      // fixed ramps: w = width, l = length, h = height at the high end, rot = facing (radians)
      { x: 0, z: -84, w: 6, l: 9, h: 3.8, rot: Math.PI, color: '#ff6fa8' },  // launch at the dragon gate
      { x: 40, z: 30, w: 5, l: 7, h: 3, rot: Math.PI / 2, color: '#4fc3e8' },
      { x: 58, z: 30, w: 5, l: 7, h: 3, rot: -Math.PI / 2, color: '#4fc3e8' },
      { type: 'funbox', x: 46, z: -30, rot: 0 },
      { x: -28, z: -20, w: 4, l: 5, h: 1.6, rot: Math.PI, color: '#f7c548' },
      { x: -60, z: -40, w: 5, l: 8, h: 3.2, rot: 0, color: '#9be15d' },
    ],
    randomRamps: { count: 34, seed: 2024 },

    palms: [[-46, -64, 10], [-46, -56, 9], [20, -66, 11], [30, -54, 9], [60, 50, 10], [-20, 60, 9], [20, 60, 11], [-74, 50, 9], [94, -64, 10]],
    lanterns: [
      ...K.lanternStrings({ axis: 'z', at: 0, half: 11, y: 7.5, from: -60, to: 50, every: 14 }),
      { a: [-12, 6.5, -40], b: [-36, 6.5, -10], n: 8 }, { a: [-12, 6.5, 40], b: [-36, 6.5, 10], n: 8 },
      { a: [-12, 6.5, -20], b: [-44, 6.5, 20], n: 10 }, { a: [-12, 6.5, 20], b: [-44, 6.5, -20], n: 10 },
    ],
    metro: {
      from: [78, -125], to: [78, 125], deckY: 7, deckWidth: 9, cars: 3, trainSpeed: 13, color: '#2a6fb0',
      station: { at: 0.5, side: -1, length: 30, width: 5, name: 'CHINATOWN 中國城', ramps: [-1, 1] },
    },

    // Skate tools are the goal: collect every one to clear the level.
    pickups: [
      { type: 'skatetool', x: 71, z: 0, y: 8.3 },          // on the station platform
      { type: 'wheels', x: -28, z: 0, y: 3.7 },            // atop the plaza fountain
      { type: 'bearings', x: 0, z: -100, y: 6.6 },         // under the dragon gate, launch from the pink ramp
      { type: 'toestop', x: 81.5, z: -110, y: 8.3 },       // far end of the Metro deck, beside the tracks
      { type: 'laces', x: -60, z: 105 },                   // north end of Hill St
      { type: 'cushions', x: 46, z: -30, y: 3 },           // over the funbox in the lot
      // food power-ups
      { type: 'dimsum', x: 0, z: 0 }, { type: 'boba', x: -28, z: -10 }, { type: 'dumpling', x: 49, z: 10 },
      { type: 'eggtart', x: 71, z: 36 }, { type: 'bao', x: 0, z: -60 }, { type: 'fortune', x: -60, z: 0 },
      { type: 'hongbao', x: -38, z: -30, y: 4.3 }, { type: 'hongbao', x: -38, z: 28, y: 4.3 },
    ],
    randomPickups: { seed: 8, coin: 40, cash: 14, hongbao: 3, food: 8 },
  });
})();
