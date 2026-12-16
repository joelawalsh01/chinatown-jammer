// LEVEL 2 — Night Market. A timed run through lantern-lit food stalls,
// with the Metro cutting diagonally across the east side.
(function () {
  const K = CS.kit;
  const stalls = [];
  const names = ['點心', '餃子', 'BOBA', '麵', '燒賣', '蛋撻', '叉燒包', 'TEA', '湯圓', '粥'];
  let n = 0;
  for (const side of [-1, 1]) {
    for (const [z1, z2] of [[-76, -14], [14, 84]]) {
      for (let z = z1; z <= z2; z += 10) {
        stalls.push({ x: side * 7.5, z, w: 4, d: 3, rot: -side * Math.PI / 2, sign: names[n++ % names.length],
          color: n % 2 ? '#f2c14e' : '#e98aa0', trim: ['#c8232c', '#1f8a6a', '#2a6fb0', '#b2306b'][n % 4] });
      }
    }
  }

  CS.registerLevel({
    id: 'night-market',
    name: 'Night Market',
    blurb: 'Four minutes, six tools, a hundred lanterns. The train runs faster after dark.',
    intro: '4 minutes on the clock — grab all 6 skate tools!',
    timeLimit: 240,
    bounds: 90,
    spawn: { x: 0, z: 70, heading: Math.PI },
    menuCam: { x: 0, z: 0, r: 40, y: 26 },
    palette: {
      night: true,
      skyTop: '#0b0d2a', skyBottom: '#4a2152', fog: '#2a1a3c', fogNear: 40, fogFar: 230,
      ground: '#5d5468', street: '#2a2733', hemiSky: '#8f86d9', hemiGround: '#3a2440', hemiI: 0.95,
      sun: '#b9c4ff', sunI: 0.6, sunDir: [80, 120, -60], sunDisc: '#fff8d6', cloud: '#3d3466',
      skyline: '#241a3d', mountains: '#1a1530',
    },
    skater: { jersey: '#1f8a6a', number: '18', socks: '#ffd34d', wheels: '#ff4fa0', star: '#ff4fa0' },
    skyline: { dir: [0, -1] },
    clouds: 6,
    pedestrians: 40,

    streets: [
      // The market streets are closed to traffic: no parked cars, and people walk in the road.
      { x1: 0, z1: -92, x2: 0, z2: 92, w: 10, cars: false, name: 'GIN LING WAY' },
      { x1: -92, z1: 0, x2: 92, z2: 0, w: 10, cars: false },
    ],
    buildings: [
      K.buildingRow({ axis: 'z', at: 14, out: 1, from: -88, to: -10, seed: 41, height: [8, 14] }),
      K.buildingRow({ axis: 'z', at: 14, out: 1, from: 10, to: 88, seed: 42, height: [8, 14] }),
      K.buildingRow({ axis: 'z', at: -14, out: -1, from: -88, to: -10, seed: 43, height: [8, 16] }),
      K.buildingRow({ axis: 'z', at: -14, out: -1, from: 10, to: 88, seed: 44, height: [8, 16] }),
      K.buildingRow({ axis: 'x', at: -12, out: -1, from: -88, to: -32, seed: 45, height: [6, 10] }),
      K.buildingRow({ axis: 'x', at: 12, out: 1, from: -88, to: -32, seed: 46, height: [6, 10] }),
    ].flat(),
    kiosks: stalls,
    gates: [{ x: 0, z: -84, w: 12, h: 7, text: '夜市' }],
    fountains: [{ x: 0, z: 0, r: 3.5 }],
    boxes: [
      { x: 60, z: -50, w: 14, d: 2, h: 0.9, color: '#c792ea', grind: 'all' },
      { x: -60, z: 50, w: 2, d: 14, h: 0.9, color: '#39e6c0', grind: 'all' },
    ],
    rails: [
      { a: [-40, 0.8, 8], b: [-80, 0.8, 8], color: '#ff4fa0' },
      { a: [30, 0.8, -8], b: [30, 3.2, -30], color: '#39e6c0' },
    ],
    ramps: [
      { x: 0, z: -68, w: 5, l: 8, h: 3.2, rot: Math.PI, color: '#ff4fa0' },
      { type: 'funbox', x: -55, z: -55, rot: Math.PI / 4 },
    ],
    randomRamps: { count: 40, seed: 777, funboxChance: 0.25 },
    palms: [[-30, 30, 9], [-30, -30, 10], [-80, -20, 9], [-80, 70, 10]],
    lanterns: [
      ...K.lanternStrings({ axis: 'z', at: 0, half: 9, y: 6, from: -80, to: 86, every: 6, n: 6 }),
      ...K.lanternStrings({ axis: 'x', at: 0, half: 9, y: 6, from: -80, to: -20, every: 10, n: 6 }),
      { a: [-9, 6, -9], b: [9, 6, 9], n: 9 }, { a: [9, 6, -9], b: [-9, 6, 9], n: 9 },
    ],
    metro: {
      from: [36, -88], to: [80, 88], deckY: 7, deckWidth: 9, cars: 2, trainSpeed: 18, color: '#b2306b',
      station: { at: 0.5, side: -1, length: 26, width: 5, name: 'NIGHT MARKET 夜市', ramps: [-1, 1] },
    },
    pickups: [
      { type: 'skatetool', x: 0, z: -84, y: 6.6 },       // grind the gate beam
      { type: 'wheels', x: 0, z: 0, y: 3.6 },            // top of the fountain
      { type: 'bearings', x: 7.5, z: 54, y: 4.6 },       // on a stall roof
      { type: 'toestop', x: 51, z: 2, y: 8.3 },          // Metro platform
      { type: 'laces', x: -80, z: 80 },                  // far north-west corner
      { type: 'cushions', x: 77, z: 63, y: 8.3 },        // up on the deck, beside the tracks
      { type: 'dumpling', x: 0, z: 40 }, { type: 'dimsum', x: -40, z: 0 }, { type: 'boba', x: 40, z: 0 },
      { type: 'eggtart', x: 0, z: -40 }, { type: 'bao', x: 60, z: -70 }, { type: 'fortune', x: -60, z: -80 },
    ],
    randomPickups: { seed: 21, coin: 36, cash: 12, hongbao: 5, food: 6 },
  });
})();
