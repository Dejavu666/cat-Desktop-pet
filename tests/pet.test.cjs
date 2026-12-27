const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const locales = require('../electron/locales.json');
const read = (path) => fs.readFileSync(require.resolve(path), 'utf8');
const elevation = 22 * Math.PI / 180;
const se = Math.sin(elevation), ce = Math.cos(elevation);

function boot(width, height) {
  const listeners = {};
  const hits = [];
  const toast = { classList: { add() {}, remove() {} } };
  const canvas = { getContext: () => ({ setTransform() {}, clearRect() {} }) };
  const window = {
    innerWidth: width, innerHeight: height,
    addEventListener: (name, fn) => { listeners[name] = fn; },
    petAPI: {
      onFastMessage() {}, onConfig() {}, onAction() {}, sendReady() {},
      updateYarnHitbox: (...args) => hits.push(args),
    },
  };
  const document = { documentElement: {}, getElementById: id => id === 'pet' ? canvas : toast };
  vm.runInNewContext(read('../www/pet-app.js'), {
    window, document, performance, requestAnimationFrame() {}, setTimeout() {}, clearTimeout() {},
    CatRig: { ELEVATION: elevation },
    CatController: { create: () => ({ setBounds() {}, setScale() {}, on() {}, pointerMove() {} }) },
  });
  return { ...window.DesktopPet, window, listeners, hits, toast };
}

// Test the entire ball (including its outline) against the union of the work areas.
// Rectangles are in desktop coordinates, while the renderer works in CSS pixels.
function visible(pet, overlay, work) {
  const { x, y } = pet.yarn.center();
  const r = pet.yarn.b.r + 4;
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) {
    const px = overlay[0] + (x + dx) * overlay[2] / pet.window.innerWidth;
    const py = overlay[1] + (y + dy) * overlay[3] / pet.window.innerHeight;
    assert.ok(work.some(([l, t, w, h]) => px >= l && px < l + w && py >= t && py < t + h),
      'Off display at ' + px + ', ' + py);
  }
}

const landscape = [0, 0, 1920, 1032];
const portrait = [-1080, -580, 1080, 1872];
const desktop = [-1079, -579, 2998, 1918];
const layout = (pet, bounds, areas) => pet.onFastMessage('b:' + [...bounds, ...areas.flat()].join(','));

for (const [name, bounds, areas] of [
  ['portrait to the left', desktop, [landscape, portrait]],
  ['stacked displays', [0, -900, 1920, 1980], [landscape, [400, -900, 1200, 900]]],
  ['gap above lower display', [0, 0, 1200, 1440], [[0, 0, 1200, 700], [0, 720, 1200, 720]]],
  ['taskbar and gap', [0, 0, 3000, 1080], [[64, 0, 1856, 1080], [2000, 130, 1000, 760]]],
]) {
  test(name + ' at 150% DPI, drag, toss and bounce', () => {
    const pet = boot(bounds[2] / 1.5, bounds[3] / 1.5);
    layout(pet, bounds, areas);
    const { yarn } = pet;
    for (const scale of [0.65, 1, 2]) {
      pet.applyConfig({ scale });
      for (const fx of [0, 0.28, 0.37, 0.62, 1]) for (const fy of [0, 0.15, 0.5, 0.95, 1]) {
        const x = fx * pet.window.innerWidth, y = fy * pet.window.innerHeight;
        yarn.placeNear(x, y);
        visible(pet, bounds, areas);
        yarn.carry(x, (y + yarn.b.r * ce) / se, 1 / 60);
        yarn.step(1 / 60, true);
        visible(pet, bounds, areas);
        yarn.toss(x, y);
        visible(pet, bounds, areas);
        yarn.b.vx = fx > 0.5 ? -800 : 800;
        yarn.b.vz = fy > 0.5 ? -700 : 700;
        for (let i = 0; i < 100; i++) {
          yarn.step(1 / 60, false);
          visible(pet, bounds, areas);
        }
      }
    }
  });
}

test('a ball can roll through the shared part of a seam', () => {
  const pet = boot(desktop[2], desktop[3]);
  layout(pet, desktop, [landscape, portrait]);
  const { yarn } = pet;
  yarn.carry(1030, 800 / se, 1 / 60);
  Object.assign(yarn.b, { vx: 500, vz: 0 });
  for (let i = 0; i < 20; i++) yarn.step(1 / 60, false);
  assert.ok(yarn.center().x > 1120);
});

test('work area changes, selection, removal and resize immediately refresh the hitbox', () => {
  const pet = boot(desktop[2], desktop[3]);
  layout(pet, desktop, [landscape, portrait]);
  pet.onFastMessage('m:-850,-500');
  visible(pet, desktop, [portrait]);
  layout(pet, desktop, [landscape]);
  visible(pet, desktop, [landscape]);
  layout(pet, [1, 1, 1918, 1078], [landscape, portrait]);
  pet.window.innerWidth = 959;
  pet.window.innerHeight = 539;
  pet.listeners.resize();
  visible(pet, [1, 1, 1918, 1078], [landscape]);
  const { x, y } = pet.yarn.center();
  assert.deepEqual(pet.hits.at(-1).slice(0, 2), [Math.round(x), Math.round(y)]);
});

test('Indonesian defaults, English catalog parity and live toast switching', () => {
  const pet = boot(900, 600);
  assert.equal(pet.cfg.language, 'id');
  assert.deepEqual(Object.keys(locales.id).sort(), Object.keys(locales.en).sort());
  const html = read('../electron/panel.html');
  for (const [, key, text] of html.matchAll(/data-i18n="(\w+)">([^<]+)/g)) {
    assert.equal(locales.id[key], text);
    assert.ok(locales.en[key]);
  }
  for (const language of ['en', 'id']) {
    pet.applyConfig({ language, strings: locales[language] });
    pet.handleAction('tossYarn');
    assert.equal(pet.toast.textContent, locales[language].tossed);
  }
});
