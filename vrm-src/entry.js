/* VrmPet â€” biáº¿n model .vrm thÃ nh pet BÃ’ Bá»N CHÃ‚N (quadruped crawl) bÃ¡m theo con mÃ¨o.
 * Bundle IIFE: window.VrmPet = { init, load, frame, show, ready }.
 * Pose hoÃ n toÃ n thá»§ tá»¥c (procedural) trÃªn xÆ°Æ¡ng humanoid chuáº©n hÃ³a, khÃ´ng cáº§n file animation:
 *  - hips xoay +90Â° quanh X  => thÃ¢n náº±m ngang, Ä‘áº§u hÆ°á»›ng +Z (hÆ°á»›ng nhÃ¬n cá»§a model).
 *  - tay chá»‘ng xuá»‘ng Ä‘áº¥t, Ä‘áº§u gá»‘i cháº¡m Ä‘áº¥t, Ä‘i "trot" chÃ©o (tay trÃ¡i + chÃ¢n pháº£i) cÃ³ láº¯c lÆ° vá»¥ng vá».
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const CW = 560, CH = 480;           // kÃ­ch thÆ°á»›c canvas WebGL (CSS px)
const GROUND_FRAC = 0.80;           // máº·t Ä‘áº¥t náº±m á»Ÿ 80% chiá»u cao canvas
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (cur, tgt, lambda, dt) => cur + (tgt - cur) * (1 - Math.exp(-lambda * dt));

let renderer = null, scene = null, camera = null, canvas = null, holder = null;
let vrm = null, ready = false, visible = true, loadSeq = 0;
let ppm = 100, standH = 1.6, curScale = -1;
let bones = {};
let phase = 0, speed = 0, yawCur = 60 * D2R, yawTgt = 60 * D2R, faceDir = 1;
let lastX = null, lastY = null, groundOff = 0, tAcc = 0, blinkT = 2, blinkV = 0;
let lookYaw = 0, lookPitch = 0;
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const BONE_NAMES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
];

function rot(name, x, y, z, order) {
  const b = bones[name];
  if (!b) return;
  E.set(x, y, z, order || 'XYZ');
  b.quaternion.setFromEuler(E);
}

function init() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.id = 'vrm-pet';
  canvas.width = CW; canvas.height = CH;
  canvas.style.cssText =
    `position:fixed;left:0;top:0;width:${CW}px;height:${CH}px;pointer-events:none;background:transparent;` +
    'will-change:transform;display:none;';
  document.body.appendChild(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setPixelRatio(2);   // supersample 2x: texture sọc/nhiều chi tiết nhỏ không bị răng cưa thành chấm
  renderer.setSize(CW, CH, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-CW / 2, CW / 2, CH / 2, -CH / 2, 0.01, 50);
  const dl = new THREE.DirectionalLight(0xffffff, 2.0); dl.position.set(1.2, 2.2, 3); scene.add(dl);
  scene.add(new THREE.AmbientLight(0xcfd8ff, 1.15));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555577, 0.8));
  setScale(0.85);
}

function setScale(scale) {
  if (Math.abs(scale - curScale) < 0.001) return;
  curScale = scale;
  // chiá»u dÃ i thÃ¢n bÃ² ~ 0.95 * chiá»u cao Ä‘á»©ng; muá»‘n ~ 230px * scale trÃªn mÃ n hÃ¬nh
  ppm = (230 * scale) / (0.95 * standH);
  camera.left = -CW / 2 / ppm; camera.right = CW / 2 / ppm;
  camera.top = CH / 2 / ppm; camera.bottom = -CH / 2 / ppm;
  const targetY = (GROUND_FRAC - 0.5) * CH / ppm;
  const el = 14 * D2R;
  camera.position.set(0, targetY + Math.sin(el) * 10, Math.cos(el) * 10);
  camera.lookAt(0, targetY, 0);
  camera.updateProjectionMatrix();
}

async function load(url) {
  init();
  const my = ++loadSeq;
  ready = false;
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = await loader.loadAsync(url);
  if (my !== loadSeq) return false;
  const nv = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.removeUnnecessaryJoints(gltf.scene);
  VRMUtils.rotateVRM0(nv);                 // VRM0.x -> quay máº·t vá» +Z nhÆ° VRM1
  nv.scene.traverse((o) => {
    o.frustumCulled = false;
    // Inside a transparent WebView2 on real GPUs, MSAA alpha-to-coverage renders dithered dots; use plain alpha blend/test.
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (m.alphaToCoverage) { m.alphaToCoverage = false; m.needsUpdate = true; }
      for (const k of ['map', 'shadeMultiplyTexture', 'emissiveMap', 'normalMap']) {
        if (m[k] && m[k].isTexture) { m[k].anisotropy = 8; m[k].needsUpdate = true; }
      }
    }
  });
  if (vrm) { scene.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); }
  vrm = nv;
  scene.add(vrm.scene);
  bones = {};
  for (const n of BONE_NAMES) bones[n] = vrm.humanoid.getNormalizedBoneNode(n);
  // Ä‘o chiá»u cao Ä‘á»©ng á»Ÿ T-pose
  vrm.scene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(vrm.scene);
  standH = Math.max(0.5, bb.max.y - bb.min.y);
  curScale = -1;
  ready = true;
  canvas.style.display = visible ? 'block' : 'none';
  return true;
}

/* Háº¡ hips sao cho Ä‘iá»ƒm tháº¥p nháº¥t cá»§a (bÃ n tay, Ä‘áº§u gá»‘i, máº¯t cÃ¡, ngÃ³n chÃ¢n) cháº¡m y=0 */
function groundIt() {
  const hips = bones.hips;
  if (!hips) return;
  vrm.scene.updateMatrixWorld(true);
  let minY = Infinity;
  const probe = [['leftHand', 0.085], ['rightHand', 0.085], ['leftLowerLeg', 0.06], ['rightLowerLeg', 0.06],
    ['leftFoot', 0.05], ['rightFoot', 0.05], ['leftToes', 0.03], ['rightToes', 0.03]];
  for (const [n, r] of probe) {
    const b = bones[n];
    if (!b) continue;
    b.getWorldPosition(V);
    minY = Math.min(minY, V.y - r);
  }
  if (isFinite(minY)) {
    groundOff = damp(groundOff, groundOff - minY, 40, 1 / 60);
    hips.position.y += -minY;
  }
}

function applyPose(dt, amp, moving) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const SW = 0.62 * amp;          // biÃªn Ä‘á»™ vung tay/chÃ¢n (rad)
  const wob = amp;                // Ä‘á»™ láº¯c vá»¥ng
  // thÃ¢n náº±m ngang
  rot('hips', 88 * D2R + 0.04 * Math.sin(phase * 2) * amp, 0, 0.10 * s * wob, 'XYZ');
  rot('spine', -6 * D2R, 0, -0.14 * s * wob, 'XYZ');
  rot('chest', -10 * D2R, 0, -0.10 * s * wob, 'XYZ');
  if (bones.upperChest) rot('upperChest', -4 * D2R, 0, 0, 'XYZ');
  // Ä‘áº§u ngáº©ng lÃªn nhÃ¬n phÃ­a trÆ°á»›c, xoay theo con trá»
  rot('neck', (-38 * D2R) + lookPitch * 0.4, 0, lookYaw * 0.5, 'ZYX');
  rot('head', (-42 * D2R) + lookPitch * 0.6, 0, lookYaw * 0.5 + 0.06 * s * wob, 'ZYX');

  // ----- 2 tay (chá»‘ng xuá»‘ng Ä‘áº¥t). Tay trÃ¡i + chÃ¢n pháº£i cÃ¹ng pha (trot chÃ©o)
  const armSwing = (side) => { // side=+1 trÃ¡i, -1 pháº£i
    const ph = side > 0 ? s : -s;
    const fwdVel = side > 0 ? c : -c;               // >0: Ä‘ang Ä‘Æ°a ra trÆ°á»›c
    const theta = -SW * ph * 0.9;                    // Ã¢m = ra trÆ°á»›c
    const lift = Math.max(0, -Math.sign(1) * 0 + (fwdVel)) * amp; // nÃ¢ng tay khi vung tá»›i
    const up = side > 0 ? 'left' : 'right';
    rot(up + 'UpperArm', theta - 0.10 * lift, side > 0 ? 90 * D2R : -90 * D2R, 0, 'XYZ');
    rot(up + 'LowerArm', 0, 0, (side > 0 ? 1 : -1) * (0.10 + 0.85 * lift), 'XYZ');
    rot(up + 'Hand', 0, 0, 0, 'XYZ');
  };
  armSwing(+1); armSwing(-1);

  // ----- 2 chÃ¢n: quá»³, cáº³ng chÃ¢n gáº­p ra sau
  const legSwing = (side) => {
    const ph = side > 0 ? -s : s;
    const fwdVel = side > 0 ? -c : c;
    const theta = -SW * 0.8 * ph;
    const lift = Math.max(0, fwdVel) * amp;
    const nm = side > 0 ? 'left' : 'right';
    rot(nm + 'UpperLeg', -90 * D2R + theta - 0.18 * lift, 0.06 * side, 0, 'XYZ');
    rot(nm + 'LowerLeg', 90 * D2R + 0.10 + 0.55 * lift, 0, 0, 'XYZ');
    rot(nm + 'Foot', 0.25, 0, 0, 'XYZ');
    if (bones[nm + 'Toes']) rot(nm + 'Toes', 0.2, 0, 0, 'XYZ');
  };
  legSwing(+1); legSwing(-1);

  // thá»Ÿ khi Ä‘á»©ng yÃªn
  if (!moving) {
    const br = Math.sin(tAcc * 2.2) * 0.012;
    bones.chest && (bones.chest.rotation.x += br);
  }
}

/* frame({dt, x, y, scale, visible, lookX, lookY}) â€” x,y lÃ  Ä‘iá»ƒm cháº¡m Ä‘áº¥t (px CSS) cá»§a con mÃ¨o */
function frame(o) {
  if (!ready || !vrm) return;
  const dt = clamp(o.dt || 1 / 60, 0.001, 0.05);
  tAcc += dt;
  setScale(o.scale || 0.85);

  // váº­n tá»‘c (px/s) lÃ m mÆ°á»£t
  let vx = 0, vy = 0;
  if (lastX !== null) { vx = (o.x - lastX) / dt; vy = (o.y - lastY) / dt; }
  lastX = o.x; lastY = o.y;
  const v = Math.hypot(vx, vy);
  speed = damp(speed, v, 10, dt);
  const stride = 78 * (o.scale || 0.85);                       // px má»—i ná»­a chu ká»³
  phase += (Math.min(v, 900) * dt / stride) * Math.PI;
  const moving = speed > 12;
  const amp = clamp(speed / 140, 0, 1);

  // hÆ°á»›ng máº·t: theo vx (cÃ³ trá»… Ä‘á»ƒ khá»i láº­t liÃªn tá»¥c)
  if (Math.abs(vx) > 25) faceDir = vx > 0 ? 1 : -1;
  yawTgt = (typeof o.yawDeg === 'number') ? o.yawDeg * D2R : faceDir * 62 * D2R;
  yawCur = (typeof o.yawDeg === 'number') ? yawTgt : damp(yawCur, yawTgt, 9, dt);

  // nhÃ¬n theo con trá» (tÆ°Æ¡ng Ä‘á»‘i vá»‹ trÃ­ pet)
  if (typeof o.lookX === 'number') {
    const dx = (o.lookX - o.x) * faceDir, dy = (o.lookY - o.y);
    lookYaw = damp(lookYaw, clamp(Math.atan2(0, 1) - clamp(dx / 400, -1, 1) * 0.0, -0.6, 0.6), 6, dt);
    lookPitch = damp(lookPitch, clamp(-dy / 500, -0.5, 0.5), 6, dt);
  }

  applyPose(dt, amp, moving);
  vrm.scene.rotation.y = yawCur;
  vrm.scene.position.set(0, 0, 0);
  bones.hips.position.y = bones.hips.userData.restY ?? (bones.hips.userData.restY = bones.hips.position.y);
  groundIt();

  // chá»›p máº¯t
  blinkT -= dt;
  if (blinkT <= 0) { blinkV = 1; blinkT = 2 + Math.random() * 3.5; }
  blinkV = Math.max(0, blinkV - dt * 7);
  const em = vrm.expressionManager;
  if (em) em.setValue('blink', Math.sin(blinkV * Math.PI));
  vrm.update(dt);

  canvas.style.transform = `translate3d(${Math.round(o.x - CW / 2)}px, ${Math.round(o.y - CH * GROUND_FRAC)}px, 0)`;
  renderer.render(scene, camera);
}

function show(v) {
  visible = !!v;
  if (canvas) canvas.style.display = visible && ready ? 'block' : 'none';
}

window.VrmPet = {
  init, load, frame, show,
  get ready() { return ready; },
  get size() { return { w: CW, h: CH }; },
  debug: { get bones() { return bones; }, get vrm() { return vrm; }, THREE },
};



