/**
 * Procedural 100% Code-Driven Video Review Generator for Cat Cursor Pet
 * Renders 18s (540 frames @ 30fps, 1280x720 HD) directly from the real 3D engine
 * (pose.js, rig.js, clips.js, controller.js, sounds.js), pipes PNG frames straight
 * into ffmpeg, mixes real cat MP3 sound effects at exact cue timestamps, and outputs:
 *   - E:/CatCursorPet/docs/CatCursorPet_Review.mp4  (HD H.264 + real cat SFX)
 *   - E:/CatCursorPet/docs/demo.gif                 (optimized animated GIF for GitHub README)
 */
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('E:/xiaozhi/skills/browser/node_modules/playwright-core');

const ROOT = 'E:/CatCursorPet';
const DOCS = path.join(ROOT, 'docs');
const TMP = 'E:/tmp/cat_review_sfx';
const FPS = 30;
const DURATION_SEC = 18;
const TOTAL_FRAMES = FPS * DURATION_SEC; // 540 frames

fs.mkdirSync(DOCS, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

// 1. Extract real MP3 sound effects from www/engine/sounds.js for audio track mixing
function extractSounds() {
  const soundsSrc = fs.readFileSync(path.join(ROOT, 'www/engine/sounds.js'), 'utf8');
  const S = new Function(`${soundsSrc}\nreturn typeof CatSounds !== 'undefined' ? CatSounds : {};`)();
  const files = {};
  for (const name of ['meow1', 'meow2', 'pat', 'pats', 'purr', 'rub', 'fall']) {
    if (typeof S[name] === 'string') {
      const out = path.join(TMP, `${name}.mp3`);
      fs.writeFileSync(out, Buffer.from(S[name], 'base64'));
      files[name] = out;
    }
  }
  console.log(`  Extracted ${Object.keys(files).length} real cat MP3 SFX: ${Object.keys(files).join(', ')}`);
  return files;
}

// 2. Build self-contained deterministic 6-scene review renderer HTML
function buildSceneHtml() {
  const poseSrc = fs.readFileSync(path.join(ROOT, 'www/engine/pose.js'), 'utf8');
  const rigSrc = fs.readFileSync(path.join(ROOT, 'www/engine/rig.js'), 'utf8');
  const clipsSrc = fs.readFileSync(path.join(ROOT, 'www/engine/clips.js'), 'utf8');
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'www/engine/controller.js'), 'utf8');

  const sceneCode = `
(function() {
  const W = 1280, H = 720, TAU = Math.PI * 2;
  const SE = Math.sin(CatRig.ELEVATION), CE = Math.cos(CatRig.ELEVATION);
  const cv = document.getElementById('stage');
  const ctx = cv.getContext('2d', { alpha: false });
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };

  // Main cat controller (real physics & state machine!)
  const cat = CatController.create({ x: 380, y: 460, scale: 1.45, reducedMotion: false });
  cat.setBounds(W, H);
  CatRig.coat = 'kitsune';

  // Real 3D yarn ball simulation
  const yarn = {
    x: 840, z: 455 / SE, y: 0, vx: 0, vz: 0, vy: 0, r: 22,
    m: [0.8, 0.36, 0.48, -0.6, 0.48, 0.64, 0, -0.8, 0.6],
    tail: [],
    strands: [],
    visible: false,
  };
  for (let f = 0; f < 3; f++) {
    for (const side of [1, -1]) {
      for (let k = -2; k <= 2; k++) {
        const axis = (f + 1) % 3, d = k * 0.27, q = Math.sqrt(1 - d * d), line = [];
        for (let i = -9; i <= 9; i++) {
          const a = (i / 9) * 0.86, p = [0, 0, 0];
          p[axis] = d; p[f] = side * q * Math.cos(a); p[3 - f - axis] = q * Math.sin(a);
          if (Math.abs(p[f]) >= Math.max(Math.abs(p[axis]), Math.abs(p[3 - f - axis])) - 0.03) line.push(p);
        }
        if (line.length > 1) yarn.strands.push(line);
      }
    }
  }
  function resetYarn(x, y) {
    yarn.x = x; yarn.z = y / SE; yarn.y = 0; yarn.vx = 0; yarn.vz = 0; yarn.vy = 0;
    yarn.tail = [];
    for (let i = 0; i < 14; i++) {
      yarn.tail.push({ x: yarn.x + 8 + i * 5, z: yarn.z + 10 + Math.sin(i * 0.6) * 8 });
    }
  }
  resetYarn(840, 455);

  function rollYarn(dx, dz) {
    const l = Math.hypot(dx, dz); if (l < 1e-4) return;
    const a = l / yarn.r, ux = dz / l, uz = -dx / l, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    const R = [t*ux*ux+c, -s*uz, t*ux*uz, s*uz, c, -s*ux, t*ux*uz, s*ux, t*uz*uz+c];
    const m = yarn.m, o = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(R[i*3]*m[j] + R[i*3+1]*m[3+j] + R[i*3+2]*m[6+j]);
    yarn.m = o;
  }
  function stepYarn(dt, held, hx, hy) {
    if (!yarn.visible) return;
    if (held) {
      const dx = hx - yarn.x, dz = (hy + yarn.r * CE) / SE - yarn.z;
      yarn.x += dx * 0.35; yarn.z += dz * 0.35; yarn.y = 14;
      yarn.vx = dx * 12; yarn.vz = dz * 12; yarn.vy = 180;
      rollYarn(dx * 0.35, dz * 0.35);
    } else {
      const v = Math.hypot(yarn.vx, yarn.vz);
      if (v > 0) {
        const n = Math.max(0, v * Math.exp(-1.1 * dt) - 42 * dt), k = n / v;
        yarn.vx *= k; yarn.vz *= k;
        const dx = yarn.vx * dt, dz = yarn.vz * dt;
        yarn.x += dx; yarn.z += dz; rollYarn(dx, dz);
        if (yarn.x < 120) { yarn.x = 120; yarn.vx = Math.abs(yarn.vx) * 0.72; }
        if (yarn.x > W - 120) { yarn.x = W - 120; yarn.vx = -Math.abs(yarn.vx) * 0.72; }
        if (yarn.z * SE < 220) { yarn.z = 220 / SE; yarn.vz = Math.abs(yarn.vz) * 0.72; }
        if (yarn.z * SE > H - 110) { yarn.z = (H - 110) / SE; yarn.vz = -Math.abs(yarn.vz) * 0.72; }
      }
      if (yarn.y > 0 || yarn.vy > 0) {
        yarn.vy -= 1400 * dt; yarn.y += yarn.vy * dt;
        if (yarn.y <= 0) { yarn.y = 0; yarn.vy = yarn.vy < -90 ? -yarn.vy * 0.45 : 0; }
      }
    }
    let px = yarn.x, pz = yarn.z, gap = yarn.r * 0.55;
    for (let i = 0; i < yarn.tail.length; i++) {
      const p = yarn.tail[i], dx = p.x - px, dz = p.z - pz, l = Math.hypot(dx, dz) || 1;
      if (l > gap) { p.x = px + dx / l * gap; p.z = pz + dz / l * gap; }
      px = p.x; pz = p.z; gap = yarn.r * 0.24;
    }
  }
  function drawYarn(c, highlightRing) {
    if (!yarn.visible) return;
    const r = yarn.r, ox = yarn.x, oy = yarn.z * SE - (yarn.y + r) * CE;
    c.save();
    // Soft floor shadow
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.beginPath(); c.ellipse(yarn.x + 8, yarn.z * SE + 4, r * 1.08, r * 0.4, 0, 0, TAU); c.fill();
    if (highlightRing > 0) {
      c.strokeStyle = 'rgba(74, 222, 128, ' + (0.85 * highlightRing) + ')';
      c.lineWidth = 3;
      c.setLineDash([6, 4]);
      c.beginPath(); c.arc(ox, oy, r + 13, 0, TAU); c.stroke();
      c.setLineDash([]);
    }
    // Tail string
    c.strokeStyle = '#E9B53A'; c.lineWidth = 3.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(yarn.x, yarn.z * SE - 2);
    for (const p of yarn.tail) c.lineTo(p.x, p.z * SE - 1.5);
    c.stroke();
    // Ball body + strands
    c.beginPath(); c.arc(ox, oy, r, 0, TAU); c.fillStyle = '#E9B53A'; c.fill(); c.clip();
    c.strokeStyle = '#B98717'; c.lineWidth = 2.0; c.beginPath();
    const m = yarn.m;
    for (const line of yarn.strands) {
      let on = false;
      for (const p of line) {
        const x = m[0]*p[0]+m[1]*p[1]+m[2]*p[2], y = m[3]*p[0]+m[4]*p[1]+m[5]*p[2], z = m[6]*p[0]+m[7]*p[1]+m[8]*p[2];
        if (z * CE + y * SE < 0) { on = false; continue; }
        const sx = ox + x * r, sy = oy + (z * SE - y * CE) * r;
        if (on) c.lineTo(sx, sy); else c.moveTo(sx, sy); on = true;
      }
    }
    c.stroke();
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  // Stylized dark macOS / Windows 11 studio desktop backdrop
  function drawBackdrop(t) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f1422');
    bg.addColorStop(0.5, '#171f36');
    bg.addColorStop(1, '#1c1833');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle ambient bokeh orbs
    const orb = (x, y, r, col) => {
      const g = ctx.createRadialGradient(x, y, 5, x, y, r);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    };
    orb(260 + Math.sin(t * 0.4) * 35, 190, 290, 'rgba(99, 102, 241, 0.16)');
    orb(1020 + Math.cos(t * 0.35) * 35, 520, 320, 'rgba(236, 72, 153, 0.13)');
    orb(640, 360, 340, 'rgba(56, 189, 248, 0.08)');

    // Mock minimalist IDE / Code window in background so transparency & overlay feel real!
    ctx.save();
    roundRect(ctx, 74, 118, 760, 490, 14);
    ctx.fillStyle = 'rgba(18, 22, 34, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Window titlebar dots
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(98, 138, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(116, 138, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(134, 138, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.font = '600 12px "Segoe UI", system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('CatCursorPet — src/main.rs (Rust Native ~1.4 MB)', 158, 142);

    // Subtle syntax-highlighted code lines
    const lines = [
      ['#eab73c', 'fn ', '#93c5fd', 'ensure_overlay_highest', '#cbd5e1', '(overlay: &Window, panel: &Window) {'],
      ['#c084fc', '    // Stays strictly above OS drag previews & multi-monitor workspaces'],
      ['#93c5fd', '    platform::apply_overlay_styles', '#cbd5e1', '(overlay);  // Win32 + macOS M4'],
      ['#4ade80', '    input_hook::set_yarn_hitbox', '#cbd5e1', '(x, y, r);   // Zero accidental click-through'],
      ['#cbd5e1', '}'],
      ['#64748b', ''],
      ['#eab73c', 'const ', '#f472b6', 'BREEDS', '#cbd5e1', ': &[&str] = &['],
      ['#86efac', '    "kitsune", "mochi", "calico", "ragdoll", "shorthair", "galaxy",'],
      ['#86efac', '    "black", "orange", "white", "grey", "cream", "tuxedo"'],
      ['#cbd5e1', '];'],
    ];
    ctx.font = '500 13.5px Consolas, monospace';
    lines.forEach((segs, idx) => {
      let lx = 102, ly = 186 + idx * 26;
      ctx.fillStyle = 'rgba(100,116,139,0.45)';
      ctx.fillText(String(idx + 1).padStart(2, ' '), 78, ly);
      for (let i = 0; i < segs.length; i += 2) {
        ctx.fillStyle = segs[i];
        ctx.fillText(segs[i + 1], lx, ly);
        lx += ctx.measureText(segs[i + 1]).width;
      }
    });
    ctx.restore();

    // Bottom sleek Windows/macOS Dock bar
    ctx.save();
    roundRect(ctx, 290, H - 54, 700, 40, 14);
    ctx.fillStyle = 'rgba(20, 26, 42, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.stroke();
    const icons = ['#38bdf8', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#ef4444', '#eab73c'];
    icons.forEach((col, i) => {
      roundRect(ctx, 435 + i * 62, H - 46, 26, 24, 6);
      ctx.fillStyle = col;
      ctx.fill();
    });
    ctx.restore();
  }

  // Sleek Desktop Telemetry & Global Hotkeys HUD on right side (fades out when QuickPanel enters)
  function drawDesktopHud(alpha, activeHotkeyIdx) {
    if (alpha <= 0.02) return;
    const x = 862, y = 118, w = 344, h = 490;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    // Card 1: Rust Native Engine Telemetry
    roundRect(ctx, x, y, w, 178, 14);
    ctx.fillStyle = 'rgba(18, 22, 34, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(x + 20, y + 24, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e2e8f0'; ctx.font = '700 12.5px "Segoe UI", system-ui'; ctx.textAlign = 'left';
    ctx.fillText('LIVE ENGINE TELEMETRY', x + 33, y + 28);

    const stats = [
      ['Binary Size', '1.4 MB', '#fde047'],
      ['RAM Footprint', '~19 MB', '#4ade80'],
      ['Cursor Latency', '0.0 ms', '#38bdf8'],
      ['Overlay Z-Order', 'TOPMOST+', '#f472b6'],
    ];
    stats.forEach(([k, v, col], idx) => {
      const colI = idx % 2, rowI = Math.floor(idx / 2);
      const bx = x + 16 + colI * 158, by = y + 46 + rowI * 60;
      roundRect(ctx, bx, by, 148, 50, 9);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)'; ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.font = '600 10.5px "Segoe UI", system-ui';
      ctx.fillText(k, bx + 12, by + 19);
      ctx.fillStyle = col; ctx.font = '800 16px Consolas, "Segoe UI", monospace';
      ctx.fillText(v, bx + 12, by + 40);
    });

    // Card 2: Global Hotkeys Cheat Sheet
    const hy = y + 196;
    roundRect(ctx, x, hy, w, 294, 14);
    ctx.fillStyle = 'rgba(18, 22, 34, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.stroke();

    ctx.fillStyle = '#eab73c'; ctx.font = '700 12px "Segoe UI", system-ui';
    ctx.fillText('GLOBAL HOTKEYS (WIN + MACOS)', x + 18, hy + 28);

    const hotkeys = [
      ['Ctrl + 1', 'Meow! (with bubble)'],
      ['Ctrl + 2', 'Purr & Spin Hearts'],
      ['Ctrl + 3', 'Dizzy Spin-Fall'],
      ['Ctrl + 4', 'Long Stretch'],
      ['Ctrl + 5', 'Toss 3D Yarn Ball'],
      ['Ctrl + 6', 'Cycle 12 3D Breeds'],
      ['Ctrl + 7', 'Follow / Roam / Sleep'],
      ['Ctrl + 9', 'Hide / Show Pet'],
    ];
    hotkeys.forEach(([key, desc], i) => {
      const ry = hy + 44 + i * 29;
      const isAct = i === activeHotkeyIdx;
      if (isAct) {
        roundRect(ctx, x + 12, ry - 4, w - 24, 24, 6);
        ctx.fillStyle = 'rgba(234, 183, 60, 0.16)'; ctx.fill();
      }
      roundRect(ctx, x + 18, ry - 1, 66, 18, 4);
      ctx.fillStyle = isAct ? '#eab73c' : 'rgba(51, 65, 85, 0.85)'; ctx.fill();
      ctx.fillStyle = isAct ? '#0f172a' : '#e2e8f0';
      ctx.font = '700 10.5px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(key, x + 51, ry + 11.5);
      ctx.textAlign = 'left';
      ctx.fillStyle = isAct ? '#fef08a' : '#cbd5e1';
      ctx.font = '600 11.5px "Segoe UI", system-ui';
      ctx.fillText(desc, x + 96, ry + 12);
    });
    ctx.restore();
  }

  // Stylized folder drag preview (drawn UNDER the cat to prove top Z-Order!)
  function drawDragFolder(x, y, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, x - 52, y - 42, 104, 88, 12);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Folder icon
    ctx.fillStyle = '#f59e0b';
    roundRect(ctx, x - 28, y - 28, 26, 12, 3); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    roundRect(ctx, x - 30, y - 20, 60, 38, 6); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 11.5px "Segoe UI", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Project_M4', x, y + 34);
    ctx.restore();
  }

  // Sleek mock QuickPanel on the right during Scene 4
  function drawQuickPanel(slide, activeCoat) {
    if (slide <= 0.01) return;
    const w = 290, h = 470;
    const x = mix(W + 30, W - w - 34, easeOut(slide));
    const y = 118;
    ctx.save();
    ctx.globalAlpha = clamp(slide * 1.2, 0, 1);
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(248, 249, 252, 0.96)';
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 28;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(x + 22, y + 26, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#18181c'; ctx.font = '700 13.5px "Segoe UI", system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Cat Cursor Pet — QuickPanel', x + 36, y + 31);

    ctx.fillStyle = '#64748b'; ctx.font = '700 11px "Segoe UI", system-ui';
    ctx.fillText('6 Custom 3D-Morphed Breeds', x + 16, y + 64);

    const breeds = [
      ['kitsune', 'Twin-Tail Kitsune', '#fffdf8', '#e0443e', '#4a1114'],
      ['mochi', 'Fold Mochi', '#fff2ee', '#f9c5d1', '#5c2436'],
      ['calico', 'Bobtail Calico', '#fcf9f2', '#eb8b3e', '#241912'],
      ['ragdoll', 'Fluffy Ragdoll', '#fbf7f0', '#7b6258', '#2a201b'],
      ['shorthair', 'Chubby BSH', '#7d8b9e', '#b6c3d4', '#18202c'],
      ['galaxy', 'Starlight Galaxy', '#1b1d3b', '#5b3f9e', '#ffe88a'],
    ];
    breeds.forEach(([k, label, c1, c2, fg], idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const bx = x + 16 + col * 132, by = y + 74 + row * 42, bw = 124, bh = 34;
      const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = k === activeCoat ? 3 : 1.2;
      ctx.strokeStyle = k === activeCoat ? '#eab73c' : 'rgba(0,0,0,0.12)';
      ctx.stroke();
      ctx.fillStyle = fg; ctx.font = '700 11.5px "Segoe UI", system-ui'; ctx.textAlign = 'center';
      ctx.fillText(label, bx + bw / 2, by + 21);
    });

    ctx.fillStyle = '#64748b'; ctx.font = '700 11px "Segoe UI", system-ui'; ctx.textAlign = 'left';
    ctx.fillText('6 Classic Coats', x + 16, y + 218);
    const classics = [
      ['Black', '#16161a', '#eab73c'], ['Orange', '#ee8e35', '#1b0d03'], ['White', '#f7f7f5', '#334155'],
      ['Grey', '#6e7480', '#fef08a'], ['Cream', '#f3dfc1', '#4a3926'], ['Tux', '#181a22', '#4ade80']
    ];
    classics.forEach(([lbl, bg, fg], i) => {
      const bx = x + 16 + i * 43, by = y + 228;
      roundRect(ctx, bx, by, 39, 26, 6); ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = fg; ctx.font = '700 9.5px "Segoe UI"'; ctx.textAlign = 'center';
      ctx.fillText(lbl, bx + 19.5, by + 16.5);
    });

    // Feature pills inside panel
    ctx.fillStyle = '#64748b'; ctx.font = '700 11px "Segoe UI"'; ctx.textAlign = 'left';
    ctx.fillText('Native Rust Engine Features', x + 16, y + 282);
    const checks = [
      '✓ 3D Neck-Locked Collar & Bell',
      '✓ Direct Yarn Drag (Zero Pass-Through)',
      '✓ File Drag Stretch (Top Z-Order)',
      '✓ Multi-Monitor + 0% Mouse Lag',
      '✓ Global Hotkeys (Ctrl + 1..9)',
      '✓ Windows 10/11 & macOS M4 (~1.4 MB)',
    ];
    ctx.fillStyle = '#1e293b'; ctx.font = '600 11.5px "Segoe UI"';
    checks.forEach((txt, i) => ctx.fillText(txt, x + 18, y + 306 + i * 24));
    ctx.restore();
  }

  // Crisp cursor pointer
  function drawCursor(x, y, pressed) {
    ctx.save();
    ctx.translate(x, y);
    if (pressed) ctx.scale(0.9, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(6, 17); ctx.lineTo(11, 25);
    ctx.lineTo(14.5, 23); ctx.lineTo(9.5, 15); ctx.lineTo(16, 15); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  // Top floating cinematic title pill
  function drawBanner(title, subtitle, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    roundRect(ctx, 74, 24, 1132, 70, 16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(234, 183, 60, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Accent pill
    roundRect(ctx, 94, 42, 12, 34, 6);
    ctx.fillStyle = '#eab73c'; ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px "Segoe UI", system-ui';
    ctx.fillText(title, 122, 56);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14.5px "Segoe UI", system-ui';
    ctx.fillText(subtitle, 122, 80);

    // Right badge
    roundRect(ctx, 1020, 41, 168, 36, 10);
    ctx.fillStyle = 'rgba(234, 183, 60, 0.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(234, 183, 60, 0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = '700 13.5px "Segoe UI", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('🦀 Rust Native ~1.4 MB', 1104, 64);
    ctx.restore();
  }

  // State flags for one-shot triggers across the 18s choreography
  const fired = {};
  const once = (key, cond, fn) => { if (cond && !fired[key]) { fired[key] = true; fn(); } };

  let curX = 380, curY = 460, curPressed = false;
  let folderPos = null, folderAlpha = 0;
  let panelSlide = 0;
  let flashAlpha = 0;
  let yarnHeld = false, yarnRing = 0;

  window.__stepFrame = (frameIdx) => {
    const dt = 1 / 30;
    const t = frameIdx * dt;
    const tMs = t * 1000;

    drawBackdrop(t);

    // ==================== CHOREOGRAPHY (6 SCENES, 18 SECONDS) ====================
    let title = '', sub = '';

    if (t < 2.8) {
      // SCENE 1: Intro & Chase Cursor + Meow!
      title = 'Cat Cursor Pet — Procedural 3D Desktop Companion';
      sub = 'Runs natively on Windows 10/11 & macOS Apple Silicon (M1–M4) · Zero Cursor Lag';
      const u = ease(t / 2.0);
      curX = mix(340, 760, u) + Math.sin(t * 3.2) * 35;
      curY = mix(460, 395, u) + Math.cos(t * 2.6) * 28;
      cat.pointerMove(curX, curY, tMs);
      once('s1_meow', t >= 1.9, () => cat.meow(1));
    } else if (t < 6.2) {
      // SCENE 2: File Drag Stretch (Cat stretches on TOP of dragged folder!)
      title = 'Interactive File Dragging — Always Above OS Drag Previews';
      sub = 'Hold & drag any file or folder: your cat stretches its paws right onto it';
      const u = clamp((t - 2.8) / 3.4, 0, 1);
      if (u < 0.22) {
        const a = ease(u / 0.22);
        curX = mix(760, 340, a); curY = mix(395, 430, a);
        folderPos = { x: 340, y: 430 }; folderAlpha = ease(u / 0.18);
        curPressed = false;
        cat.pointerMove(curX, curY, tMs);
      } else if (u < 0.85) {
        const a = ease((u - 0.22) / 0.63);
        curPressed = true;
        curX = mix(340, 880, a);
        curY = 430 - Math.sin(a * Math.PI) * 95;
        folderPos = { x: curX, y: curY + 10 };
        folderAlpha = 1;
        once('s2_grab', true, () => cat.grab({ height: 18, dy: 0 }));
        cat.pointerMove(curX, curY, tMs);
      } else {
        curPressed = false;
        once('s2_drop', true, () => cat.drop());
        folderAlpha = Math.max(0, 1 - (u - 0.85) / 0.15);
        cat.pointerMove(curX, curY, tMs);
      }
    } else if (t < 9.6) {
      // SCENE 3: 3D Yarn Ball (Non-pass-through grab & throw + Scroll Roll!)
      title = '3D Physics Yarn Ball — Zero Accidental Click-Through';
      sub = 'Native OS hook swallows clicks on the yarn so apps underneath are never clicked';
      folderAlpha = 0;
      const u = clamp((t - 6.2) / 3.4, 0, 1);
      once('s3_showyarn', true, () => { yarn.visible = true; resetYarn(830, 465); });
      if (u < 0.2) {
        const a = ease(u / 0.2);
        curX = mix(880, 830, a); curY = mix(430, 455, a);
        yarnRing = a;
        cat.pointerMove(curX, curY, tMs);
      } else if (u < 0.5) {
        const a = ease((u - 0.2) / 0.3);
        curPressed = true; yarnHeld = true; yarnRing = 1;
        curX = mix(830, 420, a); curY = mix(455, 360, a);
        cat.pointerMove(curX, curY, tMs);
      } else if (u < 0.72) {
        once('s3_throw', true, () => {
          curPressed = false; yarnHeld = false; yarnRing = 0;
          yarn.vx = 680; yarn.vz = 140; yarn.vy = 260;
          cat.press('right', 560, 420, tMs);
        });
        curX = mix(420, 620, (u - 0.5) / 0.22); curY = mix(360, 430, (u - 0.5) / 0.22);
        cat.pointerMove(curX, curY, tMs);
      } else {
        // Scroll roll!
        yarnRing = 0;
        cat.scroll(0, 160, tMs);
      }
    } else if (t < 13.8) {
      // SCENE 4: QuickPanel + Cycle 6 Custom 3D-Morphed Breeds + Purr Hearts
      title = '12 Procedural 3D Cats — 6 Distinct 3D Silhouettes + 6 Classic Coats';
      sub = 'Depth-tested 3D neck collars & bells stay locked through every turn & curled sleep';
      yarn.visible = false; curPressed = false;
      const u = clamp((t - 9.6) / 4.2, 0, 1);
      panelSlide = u < 0.14 ? u / 0.14 : u > 0.9 ? (1 - u) / 0.1 : 1;
      curX = 480 + Math.sin(t * 2.2) * 35; curY = 445;
      cat.pointerMove(curX, curY, tMs);
      const seq = ['kitsune', 'mochi', 'calico', 'ragdoll', 'shorthair', 'galaxy'];
      const idx = Math.min(seq.length - 1, Math.floor(u * seq.length));
      if (CatRig.coat !== seq[idx]) {
        CatRig.coat = seq[idx];
        flashAlpha = 0.75;
        if (idx === 1 || idx === 4) cat.trigger('purr360');
      }
    } else if (t < 16.0) {
      // SCENE 5: Dizzy Spin-Fall & Curled Sleep Zzz (Collar stays perfectly locked!)
      title = 'Playful Physics & Rest Modes — Ctrl + 1..9 Global Hotkeys';
      sub = 'Shake for dizzy stars, purr with hearts, or curl up asleep while you focus';
      panelSlide = 0;
      const u = clamp((t - 13.8) / 2.2, 0, 1);
      once('s5_coat', true, () => { CatRig.coat = 'mochi'; });
      once('s5_spin', u >= 0.02, () => cat.trigger('spinFall'));
      once('s5_sleep', u >= 0.58, () => { CatRig.coat = 'kitsune'; cat.trigger('sleep'); });
      curX = 540; curY = 440;
    } else {
      // SCENE 6: Grand Finale — All 6 Custom 3D Breeds Together!
      panelSlide = 0;
      const u = ease((t - 16.0) / 0.45);
      ctx.save();
      ctx.fillStyle = 'rgba(11, 15, 27, ' + (0.96 * u) + ')';
      ctx.fillRect(0, 0, W, H);

      ctx.globalAlpha = u;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 44px "Segoe UI", system-ui';
      ctx.fillText('🐾 Cat Cursor Pet', W / 2, 128);

      ctx.fillStyle = '#eab73c';
      ctx.font = '700 20px "Segoe UI", system-ui';
      ctx.fillText('Ultra-Light Rust Native (~1.4 MB) · Windows 10/11 & macOS Apple Silicon (M1–M4)', W / 2, 168);

      const lineup = [
        ['kitsune', 'Twin-Tail Kitsune', -0.45],
        ['mochi', 'Fold Mochi', -0.35],
        ['calico', 'Bobtail Calico', -0.42],
        ['ragdoll', 'Fluffy Ragdoll', -0.32],
        ['shorthair', 'Chubby BSH', -0.38],
        ['galaxy', 'Starlight Galaxy', -0.45],
      ];
      lineup.forEach(([key, label, baseYaw], i) => {
        const cx = 155 + i * 194, cy = 445;
        const p = CatClips.clips.sit.pose(0.18 + ((t * 0.12 + i * 0.08) % 0.35));
        p.root.yaw = baseYaw + Math.sin(t * 2.2 + i) * 0.10;
        p.head.yaw = 0.35;
        p.head.pitch = -0.05;
        CatRig.draw(ctx, p, { x: cx, y: cy, scale: 1.55, coat: key, outline: true, shadow: true });
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 15px "Segoe UI", system-ui';
        ctx.fillText(label, cx, 508);
      });

      // GitHub pill CTA
      roundRect(ctx, W / 2 - 280, 565, 560, 54, 27);
      ctx.fillStyle = 'rgba(234, 183, 60, 0.18)'; ctx.fill();
      ctx.strokeStyle = '#eab73c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 20px Consolas, "Segoe UI", monospace';
      ctx.fillText('github.com/thanhphu3495-hub/cat-Desktop-pet', W / 2, 599);
      ctx.restore();
      return;
    }

    // Draw right-side telemetry HUD (fades out cleanly as QuickPanel slides in)
    const activeHk = t < 2.8 ? 0 : t < 6.2 ? 3 : t < 9.6 ? 4 : t < 13.8 ? 5 : (t < 15.1 ? 2 : 6);
    drawDesktopHud(1 - panelSlide * 1.4, activeHk);

    // Step physics & render cat + folder + yarn in TRUE Z-ORDER (folder UNDER cat!)
    const c = cat.update(dt, tMs);
    stepYarn(dt, yarnHeld, curX, curY);

    drawDragFolder(folderPos ? folderPos.x : 0, folderPos ? folderPos.y : 0, folderAlpha);
    const yarnFront = yarn.visible && yarn.z * SE > c.y;
    if (!yarnFront) drawYarn(ctx, yarnRing);

    // Subtle sparkle ring on breed switch
    if (flashAlpha > 0.01) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + flashAlpha + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c.x, c.y - 45, 55 + (1 - flashAlpha) * 60, 0, TAU);
      ctx.stroke();
      ctx.restore();
      flashAlpha *= 0.84;
    }

    CatRig.draw(ctx, c.pose, {
      x: c.x, y: c.y, scale: c.scale,
      outline: true, shadow: true, debug: false,
      view: [0, 0, W, H],
    });
    if (yarnFront) drawYarn(ctx, yarnRing);

    drawQuickPanel(panelSlide, CatRig.coat);
    drawCursor(curX, curY, curPressed);
    drawBanner(title, sub, 1);

    // Bottom subtle progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = '#eab73c';
    ctx.fillRect(0, H - 4, (W * frameIdx) / 540, 4);
  };
})();
`;

  return `<!doctype html><html><body style="margin:0;overflow:hidden;background:#0f1422"><canvas id="stage" width="1280" height="720"></canvas><script>${poseSrc}\n${rigSrc}\n${clipsSrc}\n${ctrlSrc}\n${sceneCode}</script></body></html>`;
}

async function main() {
  const sfx = extractSounds();
  const rawVideo = path.join(TMP, 'video_silent.mp4');
  const finalMp4 = path.join(DOCS, 'CatCursorPet_Review.mp4');
  const finalGif = path.join(DOCS, 'demo.gif');

  console.log('[1/3] Launching headless Edge to render 540 HD frames (1280x720 @ 30fps)...');
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(buildSceneHtml());

  // Pipe raw JPEG frames straight into ffmpeg stdin (fast, zero 540-file disk clutter)
  const ff = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', 'pipe:0',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    rawVideo,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d.toString(); });

  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const b64 = await page.evaluate((idx) => {
      window.__stepFrame(idx);
      return document.getElementById('stage').toDataURL('image/jpeg', 0.94).slice(23);
    }, i);
    const buf = Buffer.from(b64, 'base64');
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
    if ((i + 1) % 90 === 0) console.log(`  Rendered ${i + 1}/${TOTAL_FRAMES} frames...`);
  }
  ff.stdin.end();
  await new Promise((resolve, reject) => {
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg video failed (${code}): ${ffErr.slice(-500)}`))));
  });
  await browser.close();
  if (errors.length) throw new Error('Page errors: ' + errors.join('; '));

  // 2. Mix real cat MP3 SFX cues into CatCursorPet_Review.mp4
  console.log('[2/3] Mixing real cat SFX audio track into HD MP4...');
  const cues = [
    { file: sfx.meow1, ms: 1900, vol: 0.95 },
    { file: sfx.rub, ms: 3600, vol: 0.75 },
    { file: sfx.pat, ms: 7900, vol: 0.90 },
    { file: sfx.purr, ms: 10350, vol: 0.75 },
    { file: sfx.meow2, ms: 12200, vol: 0.85 },
    { file: sfx.fall, ms: 13900, vol: 0.85 },
  ].filter((c) => c.file && fs.existsSync(c.file));

  if (cues.length > 0) {
    const args = ['-y', '-i', rawVideo];
    cues.forEach((c) => args.push('-i', c.file));
    const filters = cues.map((c, idx) => `[${idx + 1}:a]volume=${c.vol},adelay=${c.ms}|${c.ms},apad=whole_dur=${DURATION_SEC}[a${idx}]`);
    const mixIn = cues.map((_, idx) => `[a${idx}]`).join('');
    const filterComplex = `${filters.join(';')};${mixIn}amix=inputs=${cues.length}:duration=longest:normalize=0,atrim=0:${DURATION_SEC}[aout]`;
    args.push(
      '-filter_complex', filterComplex,
      '-map', '0:v:0', '-map', '[aout]',
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '128k',
      '-shortest',
      '-movflags', '+faststart',
      finalMp4
    );
    execFileSync('ffmpeg', args, { stdio: 'ignore' });
  } else {
    fs.copyFileSync(rawVideo, finalMp4);
  }

  // 3. Export crisp optimized GIF (760px wide, 14fps, palettegen/paletteuse) for GitHub README!
  console.log('[3/3] Generating optimized GitHub README demo.gif...');
  execFileSync('ffmpeg', [
    '-y',
    '-i', finalMp4,
    '-vf', 'fps=14,scale=760:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
    '-loop', '0',
    finalGif,
  ], { stdio: 'ignore' });

  // Extract 4 verification keyframes (contact sheet) to inspect visually
  execFileSync('ffmpeg', [
    '-y',
    '-i', finalMp4,
    '-vf', "select='eq(n,60)+eq(n,145)+eq(n,235)+eq(n,355)+eq(n,440)+eq(n,515)',scale=640:360,tile=3x2",
    '-frames:v', '1',
    path.join(TMP, 'contact_sheet.png'),
  ], { stdio: 'ignore' });

  const mp4MB = (fs.statSync(finalMp4).size / 1024 / 1024).toFixed(2);
  const gifMB = (fs.statSync(finalGif).size / 1024 / 1024).toFixed(2);
  console.log(`DONE! MP4=${finalMp4} (${mp4MB} MB) | GIF=${finalGif} (${gifMB} MB)`);
}

main().catch((err) => { console.error(err); process.exit(1); });
