// Boot: fill the level menu from the registry and start the engine.
(function (CS) {
  'use strict';
  const list = document.getElementById('levelList');
  CS.levels.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'level';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = String(i + 1);
    const t = document.createElement('strong'); t.textContent = l.name;
    const d = document.createElement('small');
    d.textContent = (l.blurb || '') + (l.timeLimit ? ` · ${Math.round(l.timeLimit / 60)} min` : ' · Free skate');
    b.append(n, t, d);
    b.onclick = () => CS.engine.start(i);
    list.appendChild(b);
  });
  try {
    CS.engine.boot();
  } catch (e) {
    document.getElementById('loading').textContent = 'Could not start WebGL: ' + e.message;
    return;
  }
  document.getElementById('loading').remove();
})(window.CS);
