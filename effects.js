/* effects.js — 영상 시간에 맞춰 바뀌는 무대 연출 (천장·바닥 핀조명 / 배경조명 / 콘페티 / 벚꽃잎 / 불꽃놀이 / 바닥 불)
   연출표는 stage_cues.js 에 있어요. 이 파일은 연출표를 읽어서 실행하는 엔진이에요.
   운영자 계정으로 들어오면 왼쪽 위에 "🎛 연출" 버튼이 생겨요 (바로 눌러 보기 + 시간 기록). */

const BASE = { on: true, color: 0xfff1a8, colors: null, rainbow: false, opacity: 0.16, speed: 0.5, swing: 0.08, tilt: 0.12, strobe: 0, fan: true, count: 12, bright: 1, wmul: 1, lenmul: 1, spread: 0, sweep: null, mask: null };
/* 핀조명 이름표 (stage_cues.js 에서 pin: "이름" 으로 불러요) */
export const PRESETS = {
  warm:    {},
  off:     { on: false },
  calm:    { color: 0xb7d8ff, opacity: 0.12, speed: 0.25, swing: 0.1 },
  pink:    { color: 0xff8fbd, opacity: 0.19 },
  blue:    { color: 0x5aa8ff, opacity: 0.2 },
  green:   { color: 0x6dff9e, opacity: 0.19 },
  purple:  { color: 0xb07bff, opacity: 0.2 },
  gold:    { color: 0xffc233, opacity: 0.2, speed: 0.7 },
  red:     { color: 0xff3b3b, opacity: 0.2 },
  white:   { color: 0xffffff, opacity: 0.2 },
  rainbow: { rainbow: true, opacity: 0.2, speed: 0.8, swing: 0.25 },
  sweep:   { opacity: 0.2, speed: 1.3, swing: 0.45, fan: false, tilt: 0.3 },
  fan:     { fan: true, opacity: 0.19, speed: 0.4, tilt: 0.15 },
  strobe:  { color: 0xffffff, opacity: 0.2, strobe: 5, speed: 1.6, swing: 0.2 },
};
/* 배경조명 이름표: 무대 전체의 밝기(dim 0=밝음 ~ 1=깜깜)와 색감(color/amount) — stage_cues.js 에서 bg: "이름" 으로 불러요 */
export const BG = {
  normal:   { dim: 0, bgAmt: 0 },
  dim:      { dim: 0.45, bgAmt: 0 },
  dark:     { dim: 0.75, bgAmt: 0 },
  blackout: { dim: 1, bgAmt: 0 },
  orange:   { dim: 0.2, bgColor: 0xff7a1f, bgAmt: 0.92 },
  red:      { dim: 0.25, bgColor: 0xff2e2e, bgAmt: 0.92 },
  pink:     { dim: 0.12, bgColor: 0xff6fa5, bgAmt: 0.88 },
  gold:     { dim: 0.1, bgColor: 0xffbf2e, bgAmt: 0.88 },
  green:    { dim: 0.2, bgColor: 0x2fdc86, bgAmt: 0.88 },
  blue:     { dim: 0.25, bgColor: 0x2b6dff, bgAmt: 0.92 },
  purple:   { dim: 0.3, bgColor: 0x8a4fff, bgAmt: 0.92 },
};
const COLORS = [0xffb3c8, 0xfff0d2, 0xffd9a0, 0xffc2d6, 0xbfe8ff, 0xc9f2d0];

const parseT = (v) => {
  if (typeof v === "number") return v;
  const p = String(v).trim().split(":").map(Number);
  if (p.some((x) => !isFinite(x))) return NaN;
  return p.reduce((a, x) => a * 60 + x, 0);
};
const fmtT = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

export async function init(ctx) {
  try { await run(ctx); } catch (e) { console.log("연출 오류", e); setTimeout(() => { try { if (ctx.getIsAdmin()) ctx.toast("연출 오류: " + (e && e.message || e)); } catch (x) {} }, 3000); }
}

async function run(ctx) {
  const { THREE, scene, renderer } = ctx, ST = ctx.STAGE;
  let mod = {};
  try { mod = await import("./stage_cues.js?t=" + Date.now()); } catch (e) { console.log("연출표 오류", e); }
  const CUES = mod.CUES || {}, FALLBACK = mod.DEFAULT_CUES || [];
  /* 무대(venue.js)가 만들어질 때까지 기다려요 */
  for (let i = 0; i < 80 && !(ST && ST.info); i++) await new Promise((r) => setTimeout(r, 250));
  if (!ST || !ST.info) { setTimeout(() => { try { if (ctx.getIsAdmin()) ctx.toast("연출: 무대(venue.js)가 안 만들어졌어요"); } catch (x) {} }, 3000); return; }
  const { Z_BACK, Z_FRONT, TOP, MAIN } = ST.info;
  /* 무대 바닥 4구역 (1=왼쪽 끝 … 4=오른쪽 끝, 객석에서 무대를 볼 때 기준) */
  const ZW = MAIN.hw * 2 / 4, zoneCx = (z) => MAIN.cx - MAIN.hw + (z - 0.5) * ZW;
  const zoneList = (v) => { const a = Array.isArray(v) ? v : (v === undefined || v === null || v === "all" || v === true) ? [1, 2, 3, 4] : [v]; const r = a.map(Number).filter((n) => n >= 1 && n <= 4); return r.length ? r : [1, 2, 3, 4]; };
  const qual = () => { const q = ctx.getFxQuality ? ctx.getFxQuality() : "mid"; return q === "high" ? 1 : q === "off" ? 0 : 0.6; };

  /* ---------- 조명 ---------- */
  const FLOOR_BASE = { bright: 1, mask: null, on: true, color: 0xfff1a8, colors: null, rainbow: false, opacity: 0.2, speed: 0.5, swing: 0.1, strobe: 0, count: 14, wmul: 1, lenmul: 0.5, tilt: 0, spread: 0, sweep: null };
  const toRadSweep = (s) => ({ from: (s.from || 0) * Math.PI / 180, to: (s.to || 0) * Math.PI / 180, dur: s.dur || 10, mode: s.mode || "once" });
  const applyFloor = (v) => {                                             // 바닥 핀조명 — 천장 핀조명과 같은 항목으로 조절해요 (각도 0 = 바로 위, 80 = 객석쪽 수평)
    if (!ST.lights || !ST.lights.setFloor) return;
    if (v === "off" || v === false) { ST.lights.setFloor({ on: false }); return; }
    let p = {};
    if (typeof v === "string") p = Object.assign({}, PRESETS[v] || {});
    else if (v && typeof v === "object") { p = Object.assign({}, v.preset ? PRESETS[v.preset] : {}); delete p.fan; delete p.tilt; Object.assign(p, v); }
    delete p.preset; delete p.fan;
    if (typeof v === "string" || (v && typeof v === "object" && v.tilt === undefined && v.tiltDeg === undefined)) delete p.tilt;      // 천장용 이름표의 각도는 가져오지 않아요
    if (p.aim) { if (p.tilt === undefined && p.tiltDeg === undefined) p.tilt = p.aim === "crowd" ? 1.38 : 0; delete p.aim; }   // 예전 표기 aim: "up"/"crowd" 도 그대로 써져요
    if (p.mask !== undefined) p.mask = normMask(p.mask, 14);
    if (p.tiltDeg !== undefined) { p.tilt = p.tiltDeg * Math.PI / 180; delete p.tiltDeg; }
    if (p.sweep && typeof p.sweep === "object") p.sweep = toRadSweep(p.sweep);
    ST.lights.setFloor(Object.assign({}, FLOOR_BASE, p));
  };
  const normMask = (m, n) => (typeof m === "string" ? Array.from({ length: n }, (_, i) => (m[i] === "1" || m[i] === "●" ? 1 : 0)) : Array.isArray(m) ? Array.from({ length: n }, (_, i) => (m[i] ? 1 : 0)) : null);   // 자리별 켜짐: [1,0,1,…] 또는 "1010…" (왼쪽부터)
  const applyPin = (v) => {                                               // 천장 핀조명 (빛줄기)
    if (!ST.lights) return;
    if (v === "dim" || v === "blackout") { applyBg(v); return; }          // 예전 표기: lights: "blackout" 은 배경조명으로 보내요
    let p = {};
    if (typeof v === "string") p = PRESETS[v] || {};
    else if (v && typeof v === "object") p = Object.assign({}, v.preset ? PRESETS[v.preset] : {}, v);
    delete p.preset; delete p.dim; delete p.bgColor; delete p.bgAmt;
    if (p.mask !== undefined) p.mask = normMask(p.mask, 12);
    if (p.tiltDeg !== undefined) { p.tilt = p.tiltDeg * Math.PI / 180; delete p.tiltDeg; }      // 각도는 도(°) 단위로 적을 수 있어요 (0=바로 아래, 90=객석쪽 수평)
    if (p.sweep && typeof p.sweep === "object") p.sweep = { from: (p.sweep.from || 0) * Math.PI / 180, to: (p.sweep.to || 0) * Math.PI / 180, dur: p.sweep.dur || 10, mode: p.sweep.mode || "once" };
    ST.lights.set(Object.assign({}, BASE, p));
  };
  const LAMP_BASE = { on: true, color: null, bright: 1 };
  const applyLamp = (v) => {                                              // 천장 조명기구(렌즈): "off" / "on" / 색 / [색, 색] / { on, color, bright }
    if (!ST.lights) return;
    let p = {};
    if (v === "off" || v === false) p = { on: false };
    else if (typeof v === "number" || Array.isArray(v)) p = { color: v };
    else if (v && typeof v === "object") p = v;
    ST.lights.set({ lamp: Object.assign({}, LAMP_BASE, p) });
  };
  const applyBg = (v) => {                                                // 배경조명 (무대 전체 밝기·색감)
    if (!ST.lights) return;
    let p = {};
    if (typeof v === "string") p = BG[v] || {};
    else if (typeof v === "number") p = { dim: v, bgAmt: 0 };
    else if (v && typeof v === "object") p = Object.assign({}, v.preset ? BG[v.preset] : {}, v);
    delete p.preset;
    ST.lights.set(Object.assign({ dim: 0, bgAmt: 0, bgColor: 0xffffff }, p));
  };

  /* ---------- 콘페티 / 벚꽃잎 (같은 엔진, 모양·움직임만 달라요) ---------- */
  const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const makeSys = (geo, MAX, colors, o) => {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), MAX);
    mesh.frustumCulled = false; scene.add(mesh);
    const A = (n) => new Float32Array(n);
    const P = { x: A(MAX), y: A(MAX), z: A(MAX), vx: A(MAX), vy: A(MAX), vz: A(MAX), r: A(MAX), vr: A(MAX), life: A(MAX), ph: A(MAX), rain: new Uint8Array(MAX) };
    for (let i = 0; i < MAX; i++) { mesh.setMatrixAt(i, hide); mesh.setColorAt(i, _c.setHex(0xffffff)); }
    let cursor = 0, rainOn = false, active = false;
    const spawn = (x, y, z, vx, vy, vz, life, rain, cols) => {
      const i = cursor; cursor = (cursor + 1) % MAX;
      P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
      P.r[i] = Math.random() * 6.28; P.vr[i] = (Math.random() - 0.5) * o.spin; P.life[i] = life; P.ph[i] = Math.random() * 6.28; P.rain[i] = rain ? 1 : 0;
      { const pal = cols && cols.length ? cols : colors; mesh.setColorAt(i, _c.setHex(pal[(Math.random() * pal.length) | 0])); }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    const burst = (scale, zones, cols) => {
      const q = qual(); if (!q) return;
      if (o.cannon) {                                                      // 콘페티: 정한 구역에서 객석쪽으로 '팍!' 빠르게 쏴요
        const zs = zoneList(zones), per = Math.round(o.burstN * (scale || 1) * q);
        for (const z of zs) for (let k = 0; k < per; k++)
          spawn(zoneCx(z) + (Math.random() - 0.5) * ZW * 0.5, TOP + 0.6, Z_FRONT - 2.5 + Math.random() * 0.8,
            (Math.random() - 0.5) * 9, 13 + Math.random() * 15, 12 + Math.random() * 22, o.life + Math.random() * 3, false, cols);
        active = true;
        return;
      }
      const n = Math.round(o.burstN * (scale || 1) * q);
      for (const sx of [-1, 1]) for (let k = 0; k < n / 2; k++) {
        const a = Math.random() * 6.28, sp = 3 + Math.random() * 5;
        spawn(sx * (10 + Math.random() * 4), TOP + 1, Z_FRONT + 0.5,
          -sx * (2 + Math.random() * 4) + Math.cos(a) * sp * 0.4, o.up[0] + Math.random() * o.up[1], 3 + Math.random() * 6 + Math.sin(a) * sp * 0.3, o.life + Math.random() * 3, false);
      }
    };
    const update = (t, dt) => {
      if (!rainOn && !active) return;
      if (rainOn && qual()) {
        let n = o.rainRate * qual() * dt;
        for (; n > 0; n -= 1) if (Math.random() < n) spawn((Math.random() - 0.5) * 70, 18 + Math.random() * 6, Z_FRONT - 4 + Math.random() * 44, 0, -o.fall * 0.8 - Math.random() * 0.5, 0, 14, true);
      }
      let alive = 0;
      for (let i = 0; i < MAX; i++) {
        if (P.life[i] <= 0) continue;
        alive++;
        P.life[i] -= dt;
        if (P.rain[i]) { P.vx[i] = Math.sin(t * o.sway + P.ph[i]) * o.swayAmp; P.vz[i] = Math.cos(t * o.sway * 0.9 + P.ph[i]) * o.swayAmp * 0.7; }
        else { P.vy[i] -= 9 * dt; P.vx[i] *= 1 - dt * (o.drag || 0.6); P.vz[i] *= 1 - dt * (o.drag || 0.6); if (P.vy[i] < -o.fall) P.vy[i] = -o.fall; P.vx[i] += Math.sin(t * o.sway + P.ph[i]) * dt * o.swayAmp * 1.6; }
        P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt; P.r[i] += P.vr[i] * dt;
        if (P.y[i] <= 0.1) { P.y[i] = 0.1; P.vy[i] = 0; P.vx[i] = P.vz[i] = 0; P.vr[i] = 0; P.rain[i] = 0; if (P.life[i] > 1.5) P.life[i] = 1.5; }
        if (P.life[i] <= 0) { mesh.setMatrixAt(i, hide); continue; }
        const ground = P.y[i] <= 0.11;
        if (ground) _e.set(-Math.PI / 2, 0, P.r[i]);
        else if (o.flutter) _e.set(Math.sin(t * 1.6 + P.ph[i]) * 0.9 + 0.5, P.r[i], Math.cos(t * 1.3 + P.ph[i]) * 0.8);
        else _e.set(P.r[i], 0, P.r[i] * 0.6);
        _q.setFromEuler(_e);
        _p.set(P.x[i], P.y[i], P.z[i]); const sc = P.life[i] < 0.6 ? P.life[i] / 0.6 : 1; _s.set(sc, sc, sc);
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (!alive) active = false;
    };
    const cmd = (v, one) => {
      if (v && typeof v === "object" && !Array.isArray(v)) { if (one) { burst(Number(v.size) || 1, v.zones); active = true; } return; }
      if (v === "rain") { rainOn = true; active = true; }
      else if (v === "stop" || v === false) rainOn = false;
      else if (one) { burst(v === "burst" || v === true ? 1 : Number(v) || 1); active = true; }
    };
    return { cmd, update, burst, stopRain: () => { rainOn = false; }, setRain: () => { rainOn = true; active = true; } };
  };
  /* 콘페티: 알록달록 직사각형 / 벚꽃잎: 분홍색 꽃잎 모양 (끝이 살짝 갈라진 모양, 팔랑팔랑 천천히 떨어져요) */
  /* 콘페티 모양: 네모 / 직사각 / 동그라미 / 별 / 하트 / 삼각형 / 리본  (작고 많게) */
  const mkShape = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return new THREE.ShapeGeometry(s); };
  const starPts = (R, r2) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r2 : R; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
  const heartGeo = (() => { const h = new THREE.Shape(); h.moveTo(0, -0.9); h.bezierCurveTo(-1.2, -0.1, -0.9, 0.8, 0, 0.45); h.bezierCurveTo(0.9, 0.8, 1.2, -0.1, 0, -0.9); const g = new THREE.ShapeGeometry(h); g.scale(0.1, 0.1, 1); return g; })();
  const CONF_SHAPES = {
    rect: new THREE.PlaneGeometry(0.17, 0.1), square: new THREE.PlaneGeometry(0.12, 0.12), circle: new THREE.CircleGeometry(0.07, 14),
    star: mkShape(starPts(0.13, 0.055)), heart: heartGeo, triangle: mkShape([[0, 0.11], [-0.1, -0.07], [0.1, -0.07]]), ribbon: new THREE.PlaneGeometry(0.34, 0.05),
  };
  const CONF_DEFAULT = ["rect", "circle", "star"];
  const CONF_COLORS = [0xffb3c8, 0xfff0d2, 0xffd9a0, 0xffc2d6, 0xbfe8ff, 0xc9f2d0];
  const confSys = {};
  for (const k of Object.keys(CONF_SHAPES)) confSys[k] = makeSys(CONF_SHAPES[k], 1500, CONF_COLORS,
    { spin: 10, burstN: 300, up: [13, 8], life: 6, fall: 2.4, sway: 2, swayAmp: 1.2, rainRate: 14, flutter: false, cannon: true, drag: 1.1 });
  const confetti = {
    cmd: (v, one) => {
      if (v === "rain") { for (const k of CONF_DEFAULT) confSys[k].cmd("rain"); return; }
      if (v === "stop" || v === false) { for (const k in confSys) confSys[k].cmd("stop"); return; }
      if (!one) return;
      const o = v && typeof v === "object" && !Array.isArray(v) ? v : typeof v === "number" ? { size: v } : {};
      let shapes = [].concat(o.shapes != null ? o.shapes : o.shape != null ? o.shape : CONF_DEFAULT).filter((k) => confSys[k]);
      if (!shapes.length) shapes = CONF_DEFAULT;
      const cl = o.colors != null ? o.colors : o.color, cols = cl == null ? null : [].concat(cl).map(Number).filter((n) => isFinite(n));
      const size = Number(o.size) || 1;
      for (const k of shapes) confSys[k].burst(size / shapes.length, o.zones, cols && cols.length ? cols : null);
    },
    update: (t, dt) => { for (const k in confSys) confSys[k].update(t, dt); },
  };
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, -0.2); petalShape.bezierCurveTo(0.22, -0.12, 0.26, 0.16, 0.07, 0.22);
  petalShape.lineTo(0, 0.15); petalShape.lineTo(-0.07, 0.22); petalShape.bezierCurveTo(-0.26, 0.16, -0.22, -0.12, 0, -0.2);
  const petalGeo = new THREE.ShapeGeometry(petalShape); petalGeo.scale(1.0, 1.0, 1.0);
  const petals = makeSys(petalGeo, 600, [0xffc7d9, 0xffd6e4, 0xffb3cb, 0xffe0ea, 0xff9fbd],
    { spin: 3, burstN: 130, up: [6, 6], life: 9, fall: 1.1, sway: 1.3, swayAmp: 1.6, rainRate: 30, flutter: true });


  /* ---------- 불꽃놀이 (무대 위쪽과 양옆 하늘에서 터져요) ---------- */
  const shows = [];
  const pending = [];                       // [시각, 함수]
  const FW_RANDOM = [0xff5f8f, 0xffb21f, 0x3fa8ff, 0xa66bff, 0x3fd68a];
  const spot = (where) => {
    const list = (Array.isArray(where) ? where : where ? [where] : []).filter((w) => w === "left" || w === "right" || w === "top");
    const w = list.length ? list[(Math.random() * list.length) | 0] : ["left", "right", "top"][(Math.random() * 3) | 0];
    if (w === "top") return [(Math.random() - 0.5) * 36, 38 + Math.random() * 16, Z_BACK - 4 - Math.random() * 10];             // 무대 위쪽
    const sx = w === "left" ? -1 : 1;
    return [sx * (30 + Math.random() * 22), 14 + Math.random() * 26, Z_BACK - 4 - Math.random() * 14];                         // 무대 옆쪽
  };
  const pick = (color) => Array.isArray(color) ? color[(Math.random() * color.length) | 0] : (color == null || color === "random" ? FW_RANDOM[(Math.random() * FW_RANDOM.length) | 0] : color);
  const dotTex = (() => {                                   // 동그랗고 부드러운 점 (네모 대신)
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.45, "rgba(255,255,255,.9)"); rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const boom = (color, where) => {
    const q = qual(); if (!q) return;
    const N = Math.round(240 * q), [cx, cy, cz] = spot(where);
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = [];
    const base = new THREE.Color(pick(color));
    for (let i = 0; i < N; i++) {
      const th = Math.random() * 6.28, ph = Math.acos(2 * Math.random() - 1), sp = 7 + Math.random() * 7;
      vel.push([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp]);
      pos[i * 3] = cx; pos[i * 3 + 1] = cy; pos[i * 3 + 2] = cz;
      col[i * 3] = base.r; col[i * 3 + 1] = base.g; col[i * 3 + 2] = base.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mt = new THREE.PointsMaterial({ size: 0.85, map: dotTex, vertexColors: true, transparent: true, opacity: 1, depthWrite: false });   // 색이 그대로 보이게 일반 블렌딩
    const pts = new THREE.Points(geo, mt); pts.frustumCulled = false; scene.add(pts);
    shows.push({ pts, geo, mt, pos, vel, N, age: 0 });
  };
  /* 1, 3 (발 수) / "finale" / { n: 3, color: 0xff9bb5, where: ["left", "top"] } — color·where 는 여러 개를 배열로 적으면 그중 랜덤 */
  const fireworks = (v) => {
    const fin = v === "finale" || (v && v.finale);
    const n = fin ? 10 : typeof v === "number" ? v : (v && v.n) || 3, color = v && typeof v === "object" ? v.color : undefined, where = v && typeof v === "object" ? v.where : undefined;
    const now = performance.now();
    for (let i = 0; i < n; i++) pending.push([now + i * (fin ? 160 : 320), () => boom(color, where)]);
  };


  /* ---------- 무대 바닥 불꽃 (콜드 스파크 분수: 바닥에서 가늘게 솟아 부채꼴로 퍼지고, 아래에 하얀 연기가 깔려요) ---------- */
  const fire = (() => {
    const MAXP = 4400, pos = new Float32Array(MAXP * 3), col = new Float32Array(MAXP * 3), al = new Float32Array(MAXP), sz = new Float32Array(MAXP);
    const vel = new Float32Array(MAXP * 3), life = new Float32Array(MAXP), age = new Float32Array(MAXP), s0 = new Float32Array(MAXP), kind = new Uint8Array(MAXP);
    const lpos = new Float32Array(MAXP * 6), lcol = new Float32Array(MAXP * 6), lal = new Float32Array(MAXP * 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("fcol", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("alpha", new THREE.BufferAttribute(al, 1)); geo.setAttribute("size", new THREE.BufferAttribute(sz, 1));
    const lgeo = new THREE.BufferGeometry();                                  // 불티 꼬리(가는 선)
    lgeo.setAttribute("position", new THREE.BufferAttribute(lpos, 3)); lgeo.setAttribute("fcol", new THREE.BufferAttribute(lcol, 3)); lgeo.setAttribute("alpha", new THREE.BufferAttribute(lal, 1));
    const uni = { uScale: { value: 400 } };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni,
      vertexShader: "attribute vec3 fcol; attribute float alpha; attribute float size; uniform float uScale; varying float vA; varying vec3 vC; void main(){ vA = alpha; vC = fcol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - vec2(0.5)); float a = vA * (1.0 - smoothstep(0.08, 0.5, d)); if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }" });
    const lmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: "attribute vec3 fcol; attribute float alpha; varying float vA; varying vec3 vC; void main(){ vA = alpha; vC = fcol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float vA; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, vA); }" });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    const lines = new THREE.LineSegments(lgeo, lmat); lines.frustumCulled = false; scene.add(lines);
    const jets = []; let cursor = 0, alive = 0;
    for (let i = 0; i < MAXP; i++) { pos[i * 3 + 1] = -999; lpos[i * 6 + 1] = lpos[i * 6 + 4] = -999; }
    const spawn = (x, size, smoke) => {
      const i = cursor; cursor = (cursor + 1) % MAXP;
      pos[i * 3] = x + (Math.random() - 0.5) * (smoke ? 1.4 : 0.18); pos[i * 3 + 1] = TOP + 0.2; pos[i * 3 + 2] = Z_FRONT - 2.2 + (Math.random() - 0.5) * (smoke ? 1.0 : 0.2);
      age[i] = 0; kind[i] = smoke ? 1 : 0;
      if (smoke) {
        vel[i * 3] = (Math.random() - 0.5) * 1.6; vel[i * 3 + 1] = 0.8 + Math.random() * 1.6; vel[i * 3 + 2] = (Math.random() - 0.3) * 1.2;
        life[i] = 1.4 + Math.random() * 1.2; s0[i] = 1.6 + Math.random() * 1.2;
      } else {
        const ang = (Math.random() - 0.5) * 0.55, sp = (13 + Math.random() * 15) * size;          // 좁게 모여서 빠르게 터져 나가요
        vel[i * 3] = Math.sin(ang) * sp; vel[i * 3 + 1] = Math.cos(ang) * sp; vel[i * 3 + 2] = (Math.random() - 0.35) * 1.6;
        life[i] = 0.7 + Math.random() * 0.8; s0[i] = 0.2 + Math.random() * 0.2;
      }
    };
    const cmd = (v) => {
      const o = v && typeof v === "object" && !Array.isArray(v) ? v : { zones: v };
      const dur = Number(o.dur) > 0 ? Number(o.dur) : 2.5, size = Number(o.size) > 0 ? Number(o.size) : 1, now = performance.now() / 1000;
      for (const z of zoneList(o.zones)) for (const dx of [-0.22, 0.22]) jets.push({ x: zoneCx(z) + dx * ZW, until: now + dur, born: now, size, acc: 0, sm: 0 });   // 구역마다 분수 2개
    };
    const tint = new THREE.Color(), WH = new THREE.Color(1, 1, 1);
    const update = (t, dt) => {
      const q = qual(), now = performance.now() / 1000;
      uni.uScale.value = ((renderer && renderer.domElement && renderer.domElement.height) || 800) / 2;
      for (let k = jets.length - 1; k >= 0; k--) {
        const J = jets[k]; if (J.until <= now || !q) { jets.splice(k, 1); continue; }
        const ja = now - J.born;                                               // 처음 0.3초에 '팍!' 하고 몰려 터지고, 그 뒤는 가늘게 이어져요
        J.acc += q * J.size * dt * (55 + 900 * Math.exp(-ja * 6)); J.sm += q * dt * (6 + 70 * Math.exp(-ja * 5));
        while (J.acc >= 1) { J.acc -= 1; spawn(J.x, J.size, false); }
        while (J.sm >= 1) { J.sm -= 1; spawn(J.x, J.size, true); }
      }
      let tr = 1, tg = 1, tb = 1;                                              // 배경조명 색이 불꽃에도 물들어요 (사진처럼 붉은 무대에서는 붉은 불꽃)
      try { const Lg = ST.lights.get && ST.lights.get(); if (Lg && Lg.bgAmt > 0) { tint.setHex(Lg.bgColor == null ? 0xffffff : Lg.bgColor).lerp(WH, 1 - Lg.bgAmt); tr = 0.35 + 0.65 * tint.r; tg = 0.35 + 0.65 * tint.g; tb = 0.35 + 0.65 * tint.b; } } catch (e) {}
      let any = false;
      for (let i = 0; i < MAXP; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt; const u = age[i] / life[i];
        if (u >= 1) { life[i] = 0; al[i] = 0; lal[i * 2] = lal[i * 2 + 1] = 0; pos[i * 3 + 1] = -999; lpos[i * 6 + 1] = lpos[i * 6 + 4] = -999; any = true; continue; }
        any = true;
        const smoke = kind[i] === 1;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        let r, g, b;
        if (smoke) {
          vel[i * 3 + 1] *= 1 - dt * 0.4;
          r = 0.92; g = 0.92; b = 0.95; al[i] = Math.min(1, u * 6) * (1 - u) * 0.3; sz[i] = s0[i] * (1 + u * 1.8);
        } else {
          vel[i * 3 + 1] -= 9 * dt; vel[i * 3] *= 1 - dt * 0.3; vel[i * 3 + 2] *= 1 - dt * 0.3;           // 곧게 솟았다가 살짝 휘어요
          if (u < 0.35) { const w = u / 0.35; r = 1; g = 0.97 - 0.12 * w; b = 0.82 - 0.37 * w; } else { const w = (u - 0.35) / 0.65; r = 1; g = 0.85 - 0.3 * w; b = 0.45 - 0.3 * w; }
          al[i] = (u < 0.04 ? u / 0.04 : Math.pow(1 - u, 0.5)); sz[i] = s0[i] * (1 - 0.4 * u);
        }
        r *= tr; g *= tg; b *= tb;
        col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
        const j6 = i * 6, tl = smoke ? 0 : 0.06;                                                             // 불티 꼬리: 지나온 방향으로 짧은 선
        lpos[j6] = pos[i * 3]; lpos[j6 + 1] = pos[i * 3 + 1]; lpos[j6 + 2] = pos[i * 3 + 2];
        lpos[j6 + 3] = pos[i * 3] - vel[i * 3] * tl; lpos[j6 + 4] = pos[i * 3 + 1] - vel[i * 3 + 1] * tl; lpos[j6 + 5] = pos[i * 3 + 2] - vel[i * 3 + 2] * tl;
        lcol[j6] = lcol[j6 + 3] = r; lcol[j6 + 1] = lcol[j6 + 4] = g; lcol[j6 + 2] = lcol[j6 + 5] = b;
        lal[i * 2] = smoke ? 0 : al[i] * 0.9; lal[i * 2 + 1] = 0;
      }
      if (any || alive) {
        for (const k of ["position", "fcol", "alpha", "size"]) geo.attributes[k].needsUpdate = true;
        for (const k of ["position", "fcol", "alpha"]) lgeo.attributes[k].needsUpdate = true;
      }
      alive = any ? 1 : 0;
    };
    return { cmd, update, stop: () => { jets.length = 0; } };
  })();

  /* ---------- 연출표 실행 ---------- */
  let list = [], vid = null, lastT = null;
  const resetAll = () => { applyPin("warm"); applyLamp("on"); applyBg("normal"); applyFloor("off"); fire.stop(); confetti.cmd("stop"); petals.cmd("stop"); };
  const loadCues = (id) => {
    vid = id; lastT = null;
    list = (CUES[id] || FALLBACK).map((c) => Object.assign({}, c, { _t: parseT(c.at) })).filter((c) => isFinite(c._t)).sort((a, b) => a._t - b._t);
    resetAll();
  };
  const applyCue = (c, one) => {
    if (c.lights !== undefined) applyPin(c.lights);
    if (c.pin !== undefined) applyPin(c.pin);
    if (c.ceil !== undefined) applyPin(c.ceil);
    if (c.lamp !== undefined) applyLamp(c.lamp);
    if (c.floor !== undefined) applyFloor(c.floor);
    if (c.fire !== undefined) { if (c.fire === "stop" || c.fire === false) fire.stop(); else if (one) fire.cmd(c.fire); }
    if (c.bg !== undefined) applyBg(c.bg);
    if (c.confetti !== undefined) confetti.cmd(c.confetti, one);
    if (c.petals !== undefined) petals.cmd(c.petals, one);
    if (c.fireworks !== undefined && one) fireworks(c.fireworks);
  };
  setInterval(() => {
    const id = ctx.getVideoId ? ctx.getVideoId() : null;
    if (id !== vid) loadCues(id);
    const t = ctx.getVideoTime ? ctx.getVideoTime() : null;
    if (t == null) return;
    if (lastT == null || t < lastT - 0.5 || t - lastT > 3) {              // 처음이거나 시간이 건너뛰면: 지금 상태만 맞춰요
      resetAll(); for (const c of list) if (c._t <= t) applyCue(c, false);
    } else {
      for (const c of list) if (c._t > lastT && c._t <= t) applyCue(c, true);
    }
    lastT = t;
  }, 150);

  /* ---------- 매 프레임 움직이기 ---------- */
  let prev = performance.now();
  const loop = () => {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const t = now / 1000;
    // 예약된 불꽃
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i][0] <= now) { const f = pending[i][1]; pending.splice(i, 1); try { f(); } catch (e) {} }
    confetti.update(t, dt); petals.update(t, dt); fire.update(t, dt);
    // 불꽃
    for (let k = shows.length - 1; k >= 0; k--) {
      const s = shows[k]; s.age += dt;
      for (let i = 0; i < s.N; i++) {
        s.vel[i][1] -= 5 * dt; const d = 1 - dt * 0.9; s.vel[i][0] *= d; s.vel[i][1] *= d; s.vel[i][2] *= d;
        s.pos[i * 3] += s.vel[i][0] * dt; s.pos[i * 3 + 1] += s.vel[i][1] * dt; s.pos[i * 3 + 2] += s.vel[i][2] * dt;
      }
      s.geo.attributes.position.needsUpdate = true;
      s.mt.opacity = Math.max(0, 1 - s.age / 2.4);
      if (s.age > 2.4) { scene.remove(s.pts); s.geo.dispose(); s.mt.dispose(); shows.splice(k, 1); }
    }
  };
  requestAnimationFrame(loop);

  /* ============================================================
     운영자 연출 패널 (바로 눌러 보기 + 시간 기록)
     ============================================================ */
  const mk = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  let panel = null, btn = null;
  const buildPanel = () => {
    btn = mk("button", "position:fixed;left:10px;top:76px;z-index:60;border:0;border-radius:16px;padding:8px 12px;background:rgba(40,30,60,.85);color:#fff;font:700 13px sans-serif;", "🎛 연출");
    btn.type = "button";
    panel = mk("div", "position:fixed;left:10px;top:116px;z-index:61;width:min(360px,94vw);max-height:72vh;display:none;flex-direction:column;background:rgba(28,22,44,.96);color:#fff;border-radius:14px;font:600 12px sans-serif;overflow:hidden;");
    document.body.appendChild(btn); document.body.appendChild(panel);
    btn.addEventListener("click", () => { panel.style.display = panel.style.display === "none" ? "flex" : "none"; });

    /* ── 위쪽 고정 줄: 영상 시간 + 기록 켜기 ── */
    const top = mk("div", "flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.12);");
    const timeEl = mk("div", "font:800 15px sans-serif;flex:1;", "영상 시간 —");
    setInterval(() => { const t = ctx.getVideoTime && ctx.getVideoTime(); timeEl.textContent = "영상 시간 " + (t == null ? "—" : fmtT(t)); }, 300);
    let rec = false; const log = [];
    const recBtn = mk("button", "border:0;border-radius:12px;padding:6px 10px;background:#444;color:#fff;font:700 12px sans-serif;", "● 기록 꺼짐");
    recBtn.type = "button";
    recBtn.addEventListener("click", () => { rec = !rec; recBtn.textContent = rec ? "● 기록 중" : "● 기록 꺼짐"; recBtn.style.background = rec ? "#c0392b" : "#444"; });
    top.appendChild(timeEl); top.appendChild(recBtn); panel.appendChild(top);

    /* ── 영상 진행바 (유튜브처럼 눌러서 원하는 곳으로 이동) ── */
    if (ctx.videoCtl) {
      const vc = ctx.videoCtl;
      const sc = mk("div", "flex:none;padding:6px 10px 8px;border-bottom:1px solid rgba(255,255,255,.12);");
      const lab = mk("div", "font:700 12px sans-serif;color:#dfe6ff;margin-bottom:2px;", "— / —");
      const bar = mk("input", "width:100%;height:30px;accent-color:#ff3b3b;margin:0;"); bar.type = "range"; bar.min = 0; bar.max = 100; bar.step = 0.1; bar.value = 0;
      let drag = false;
      bar.addEventListener("input", () => { drag = true; const i = vc.info(); lab.textContent = fmtT(+bar.value) + " / " + fmtT(i ? i.d : 0); });
      bar.addEventListener("change", () => { vc.seek(+bar.value); setTimeout(() => { drag = false; }, 400); });
      const br = mk("div", "display:flex;gap:5px;align-items:center;margin-top:2px;flex-wrap:wrap;");
      const sb = (t, f) => { const b = mk("button", "border:0;border-radius:10px;padding:6px 10px;background:#3b3355;color:#fff;font:700 12px sans-serif;", t); b.type = "button"; b.addEventListener("click", f); return b; };
      const jump = (d) => { const i = vc.info(); if (i) vc.seek(Math.max(0, Math.min(i.d || 1e9, i.t + d))); };
      const pp = sb("⏸", () => { const i = vc.info(); if (!i) return; if (i.st === 1) vc.pause(); else vc.play(); });
      const back = sb("↩ 다 같이 보기로 복귀", () => vc.release()); back.style.display = "none"; back.style.background = "#c0392b"; back.style.flex = "1";
      br.appendChild(sb("−10", () => jump(-10))); br.appendChild(sb("−1", () => jump(-1))); br.appendChild(pp); br.appendChild(sb("+1", () => jump(1))); br.appendChild(sb("+10", () => jump(10))); br.appendChild(back);
      const note2 = mk("div", "font:600 11px sans-serif;color:#ffb3a8;margin-top:3px;display:none;", "🎬 편집 중 — 나만 이 위치에서 봐요 (다른 사람과 싱크가 끊겨요)");
      sc.appendChild(lab); sc.appendChild(bar); sc.appendChild(br); sc.appendChild(note2); panel.appendChild(sc);
      setInterval(() => {
        if (panel.style.display === "none") return;
        const i = vc.info(); if (!i) return;
        if (!drag) { if (i.d && +bar.max !== Math.floor(i.d)) bar.max = Math.floor(i.d); bar.value = i.t; lab.textContent = fmtT(i.t) + " / " + fmtT(i.d || 0); }
        pp.textContent = i.st === 1 ? "⏸" : "▶";
        back.style.display = i.hold ? "block" : "none"; note2.style.display = i.hold ? "block" : "none";
      }, 250);
    }

    /* ── 탭 ── */
    const tabs = mk("div", "flex:none;display:flex;gap:4px;padding:6px 8px 0;");
    const body = mk("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 10px 10px;min-height:0;");
    const pages = [];
    const TAB_ON = "background:#4d96ff;color:#fff;", TAB_OFF = "background:#3b3355;color:#cbc4e0;";
    const addPage = (label) => {
      const p = mk("div", "display:none;"), tb = mk("button", "flex:1;border:0;border-radius:10px 10px 0 0;padding:7px 2px;font:700 12px sans-serif;" + TAB_OFF, label); tb.type = "button";
      tb.addEventListener("click", () => pages.forEach((q) => { const on = q.p === p; q.p.style.display = on ? "block" : "none"; q.tb.style.cssText = "flex:1;border:0;border-radius:10px 10px 0 0;padding:7px 2px;font:700 12px sans-serif;" + (on ? TAB_ON : TAB_OFF); }));
      tabs.appendChild(tb); body.appendChild(p); pages.push({ p, tb }); return p;
    };
    panel.appendChild(tabs); panel.appendChild(body);
    const pLight = addPage("💡 조명"), pStudio = addPage("🎚 세부"), pConf = addPage("🎊 콘페티"), pFire = addPage("🔥 불꽃"), pEtc = addPage("⚙ 기타");

    /* ── 기록 창 (아래 고정) ── */
    const foot = mk("div", "flex:none;padding:6px 10px 8px;border-top:1px solid rgba(255,255,255,.12);display:none;");
    const out = mk("textarea", "width:100%;height:70px;box-sizing:border-box;border-radius:8px;border:0;background:#111;color:#cfe;font:11px monospace;"); out.readOnly = true;
    const fr = mk("div", "display:flex;gap:6px;margin-top:5px;align-items:center;");
    const cp = mk("button", "border:0;border-radius:10px;padding:6px 12px;background:#4d96ff;color:#fff;font:700 12px sans-serif;", "복사");
    const clr = mk("button", "border:0;border-radius:10px;padding:6px 12px;background:#555;color:#fff;font:700 12px sans-serif;", "지우기");
    cp.type = clr.type = "button";
    cp.addEventListener("click", () => { out.select(); try { navigator.clipboard.writeText(out.value); } catch (e) { document.execCommand("copy"); } ctx.toast("복사했어요 (stage_cues.js 에 붙여 넣으세요)"); });
    clr.addEventListener("click", () => { log.length = 0; out.value = ""; foot.style.display = "none"; });
    fr.appendChild(cp); fr.appendChild(clr); foot.appendChild(out); foot.appendChild(fr); panel.appendChild(foot);

    let refreshHook = () => {};
    const note = (cue) => {
      applyCue(cue, true); refreshHook();
      if (!rec) return;
      const t = ctx.getVideoTime && ctx.getVideoTime(); if (t == null) { ctx.toast("영상이 재생 중일 때만 기록돼요"); return; }
      const fmt = (v) => typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(fmt).join(", ") + "]"
        : v && typeof v === "object" ? "{ " + Object.entries(v).map(([k, x]) => `${k}: ${fmt(x)}`).join(", ") + " }"
        : typeof v === "number" && v > 255 ? "0x" + v.toString(16).padStart(6, "0") : String(v);
      const parts = Object.entries(cue).map(([k, v]) => `${k}: ${fmt(v)}`);
      log.push(`  { at: "${fmtT(t)}", ${parts.join(", ")} },`);
      out.value = log.join("\n"); foot.style.display = "block"; out.scrollTop = 1e6;
    };

    /* ── 공통 부품 (모든 탭이 같은 모양) ── */
    const BTN = "border:0;border-radius:10px;padding:7px 10px;background:#3b3355;color:#fff;font:600 12px sans-serif;";
    const sec = (page, title) => page.appendChild(mk("div", "margin:12px 0 5px;padding-left:7px;border-left:3px solid #4d96ff;font:800 12px sans-serif;color:#dfe6ff;", title));
    const hint = (page, text) => page.appendChild(mk("div", "margin:-1px 0 5px;font:500 11px sans-serif;color:#aaa3c4;line-height:1.4;", text));
    const row = (page, items) => {
      const w = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
      for (const [label, cue] of items) {
        const b = mk("button", BTN, label); b.type = "button";
        b.addEventListener("click", () => note(typeof cue === "function" ? cue() : cue)); w.appendChild(b);
      }
      page.appendChild(w);
    };
    const chipStyle = (bg, on, dark) => `border:2px solid ${on ? "#fff" : "transparent"};border-radius:10px;padding:6px 10px;background:${on ? (dark ? bg : "#4d96ff") : bg};color:${dark ? "#222" : "#fff"};font:700 12px sans-serif;${on ? "box-shadow:0 0 0 2px #4d96ff;" : ""}`;
    const chips = (page, items, sel, dark) => {                          // 여러 개 고를 수 있는 선택 버튼 (안 고르면 "전체/랜덤")
      const w = mk("div", "display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;");
      for (const [label, val, bg] of items) {
        const b = mk("button", chipStyle(bg || "#3b3355", false, dark), label); b.type = "button";
        b.addEventListener("click", () => { if (sel.has(val)) sel.delete(val); else sel.add(val); b.style.cssText = chipStyle(bg || "#3b3355", sel.has(val), dark); });
        w.appendChild(b);
      }
      const rs = mk("button", "border:0;border-radius:10px;padding:6px 9px;background:#555;color:#fff;font:700 11px sans-serif;", "선택 해제"); rs.type = "button";
      rs.addEventListener("click", () => { sel.clear(); Array.from(w.children).forEach((x, i) => { if (items[i]) x.style.cssText = chipStyle(items[i][2] || "#3b3355", false, dark); }); });
      w.appendChild(rs); page.appendChild(w);
    };
    const ZONES = [["1 (왼쪽 끝)", 1], ["2", 2], ["3", 3], ["4 (오른쪽 끝)", 4]];

    /* ── 💡 조명 ── */
    sec(pLight, "📍 천장 핀조명 (천장에서 내려오는 빛줄기)");
    row(pLight, Object.keys(PRESETS).map((k) => [k, { ceil: k }]));
    sec(pLight, "🔦 바닥 핀조명 (바닥에서 올라오는 빛줄기)");
    row(pLight, Object.keys(PRESETS).filter((k) => k !== "fan").map((k) => [k, k === "off" ? { floor: "off" } : { floor: k }]));
    sec(pLight, "🌈 배경조명 (무대와 주변 전체 색감·밝기)");
    row(pLight, Object.keys(BG).map((k) => [k, { bg: k }]));


    /* ── 🎚 세부 조절 (색상환·슬라이더로 직접 맞추기) ── */
    const refreshers = [];
    const refreshAll = () => refreshers.forEach((f) => { try { f(); } catch (x) {} });
    const hexOf = (n) => "#" + (n >>> 0).toString(16).padStart(6, "0").slice(-6);
    const rad = (d) => d * Math.PI / 180, deg = (r) => Math.round(r * 180 / Math.PI);
    const round2 = (x) => Math.round(x * 100) / 100;
    const LG = () => (ST.lights && ST.lights.get ? ST.lights.get() : {});
    const FG = () => (ST.lights && ST.lights.getFloor ? ST.lights.getFloor() : {});
    const lineCss = "display:flex;align-items:center;gap:8px;margin:5px 0;";
    const slider = (page, label, min, max, step, get, set, fmtv) => {
      const w = mk("div", lineCss), lb = mk("div", "flex:none;width:92px;font:600 11.5px sans-serif;color:#dcd6ee;", label);
      const rg = mk("input", "flex:1;min-width:0;height:26px;accent-color:#4d96ff;"); rg.type = "range"; rg.min = min; rg.max = max; rg.step = step;
      const vl = mk("div", "flex:none;width:46px;text-align:right;font:700 11.5px sans-serif;color:#fff;");
      const show = () => { const x = get(); rg.value = x; vl.textContent = fmtv ? fmtv(x) : String(round2(x)); };
      rg.addEventListener("input", () => { const x = parseFloat(rg.value); set(x); vl.textContent = fmtv ? fmtv(x) : String(round2(x)); });
      w.appendChild(lb); w.appendChild(rg); w.appendChild(vl); page.appendChild(w); refreshers.push(show); show();
    };
    const toggle = (page, label, get, set) => {
      const w = mk("div", lineCss), lb = mk("div", "flex:1;font:700 12px sans-serif;", label);
      const b = mk("button", "flex:none;border:0;border-radius:14px;padding:6px 16px;font:800 12px sans-serif;color:#fff;"); b.type = "button";
      const show = () => { const on = !!get(); b.textContent = on ? "켜짐" : "꺼짐"; b.style.background = on ? "#2fa866" : "#555"; };
      b.addEventListener("click", () => { set(!get()); show(); });
      w.appendChild(lb); w.appendChild(b); page.appendChild(w); refreshers.push(show); show();
    };
    const colorRow = (page, label, get, set, extra) => {
      const w = mk("div", lineCss), lb = mk("div", "flex:none;width:92px;font:600 11.5px sans-serif;color:#dcd6ee;", label);
      const sw = mk("button", "flex:none;width:64px;height:30px;border-radius:15px;border:3px solid #fff;"); sw.type = "button";
      const show = () => { const c = get(); sw.style.background = c == null ? "repeating-linear-gradient(45deg,#777,#777 5px,#999 5px,#999 10px)" : hexOf(c); };
      sw.addEventListener("click", () => {
        const c = get();
        ctx.openColorPicker(label, c == null ? "#ffffff" : hexOf(c), (hex) => { set(parseInt(hex.slice(1), 16)); show(); });
      });
      w.appendChild(lb); w.appendChild(sw);
      if (extra) w.appendChild(extra);
      page.appendChild(w); refreshers.push(show); show();
    };
    const dots = (page, label, n, getM, setM, getColor) => {            // ● ● ○ ● … 자리마다 눌러서 켜고 끄기
      page.appendChild(mk("div", "margin:6px 0 3px;font:700 11.5px sans-serif;color:#dcd6ee;", label));
      const w = mk("div", "display:flex;gap:3px;margin-bottom:4px;"), bs = [];
      const paint = () => { const m = getM(), c = getColor(); for (let i = 0; i < n; i++) { bs[i].style.background = m[i] ? (c == null ? "#fff1a8" : hexOf(c)) : "#3a3550"; bs[i].style.opacity = m[i] ? 1 : 0.55; } };
      for (let i = 0; i < n; i++) {
        const b = mk("button", "flex:1;min-width:0;height:26px;border-radius:50%;border:2px solid #fff;padding:0;"); b.type = "button";
        b.addEventListener("click", () => { const m = Array.from(getM()); m[i] = m[i] ? 0 : 1; setM(m); paint(); });
        w.appendChild(b); bs.push(b);
      }
      page.appendChild(w);
      const q = mk("div", "display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;");
      const pat = (lab, f) => { const b = mk("button", BTN + "padding:5px 8px;font-size:11px;", lab); b.type = "button"; b.addEventListener("click", () => { setM(Array.from({ length: n }, (_, i) => (f(i) ? 1 : 0))); paint(); }); q.appendChild(b); };
      pat("모두 켜기", () => true); pat("모두 끄기", () => false); pat("홀수 자리", (i) => i % 2 === 0); pat("짝수 자리", (i) => i % 2 === 1);
      pat("가운데만", (i) => Math.abs(i - (n - 1) / 2) < n / 6); pat("양끝만", (i) => Math.abs(i - (n - 1) / 2) >= n / 3);
      page.appendChild(q); refreshers.push(paint); paint();
    };
    const small = (label, fn) => { const b = mk("button", BTN + "padding:6px 9px;font-size:11.5px;", label); b.type = "button"; b.addEventListener("click", fn); return b; };
    const setL = (o) => { if (ST.lights) ST.lights.set(o); };
    const setF = (o) => { if (ST.lights && ST.lights.setFloor) ST.lights.setFloor(o); };

    /* 천장·바닥 핀조명이 똑같은 조절 항목을 써요 */
    const beamPanel = (page, o) => {
      toggle(page, o.title, () => o.G().on, (x) => o.S({ on: x }));
      colorRow(page, "색", () => (o.G().rainbow ? null : (o.G().colors && o.G().colors[0]) != null ? o.G().colors[0] : o.G().color), (c) => {
        o.S({ on: true, color: c, colors: null, rainbow: false });
        if (o.onColor) o.onColor(c);
        refreshAll();
      });
      const fw = mk("div", lineCss);
      if (o.extra) o.extra(fw);
      fw.appendChild(small("🌈 무지개", () => { o.S({ on: true, rainbow: true }); }));
      page.appendChild(fw);
      slider(page, "투명도(진하기)", 0.02, 0.5, 0.01, () => o.G().opacity, (x) => o.S({ opacity: x }));
      slider(page, "밝기(심·끝빛)", 0, 2.5, 0.05, () => (o.G().bright == null ? 1 : o.G().bright), (x) => o.S({ bright: x }));
      slider(page, "굵기", 0.3, 3, 0.05, () => (o.G().wmul == null ? 1 : o.G().wmul), (x) => o.S({ wmul: x }), (x) => "×" + round2(x));
      slider(page, "길이", o.lenMin, o.lenMax, 0.05, () => (o.G().lenmul == null ? o.lenDef : o.G().lenmul), (x) => o.S({ lenmul: x }), (x) => "×" + round2(x));
      dots(page, o.dotsLabel, o.n, () => { const L = o.G(); return L.mask || Array.from({ length: o.n }, (_, i) => (i < (L.count == null ? o.n : L.count) ? 1 : 0)); }, (m) => o.S({ mask: m, on: true }), () => o.G().color);
      if (o.fan) toggle(page, "모양: 가운데 곧게·양끝 펼침", () => o.G().fan, (x) => o.S({ fan: x }));
      slider(page, "각도(앞뒤)", 0, 80, 1, () => deg(o.G().tilt || 0), (x) => o.S({ tilt: rad(x), sweep: null }), (x) => x + "°");
      hint(page, o.angleHint);
      slider(page, "벌림/모음", -0.4, 0.6, 0.02, () => o.G().spread || 0, (x) => o.S({ spread: x }));
      slider(page, "흔들림 속도", 0, 3, 0.05, () => o.G().speed, (x) => o.S({ speed: x }));
      slider(page, "흔들림 폭", 0, 0.6, 0.01, () => o.G().swing, (x) => o.S({ swing: x }));
      slider(page, "깜빡임", 0, 10, 0.5, () => o.G().strobe || 0, (x) => o.S({ strobe: x }), (x) => (x ? x + "Hz" : "없음"));
      page.appendChild(mk("div", "margin:8px 0 3px;font:800 11.5px sans-serif;color:#dfe6ff;", "↕ 각도 천천히 움직이기 (시작 각도 → 끝 각도)"));
      const SW = { from: 70, to: 0, dur: 20, mode: "once" };
      slider(page, "시작 각도", 0, 80, 1, () => SW.from, (x) => { SW.from = x; }, (x) => x + "°");
      slider(page, "끝 각도", 0, 80, 1, () => SW.to, (x) => { SW.to = x; }, (x) => x + "°");
      slider(page, "걸리는 시간", 2, 120, 1, () => SW.dur, (x) => { SW.dur = x; }, (x) => x + "초");
      const modeRow = mk("div", "display:flex;gap:5px;margin:5px 0;"), modeBtns = [];
      const paintModes = () => modeBtns.forEach(([bb, mm]) => { bb.style.background = mm === SW.mode ? "#4d96ff" : "#3b3355"; });
      for (const [lab, m] of [["한 번", "once"], ["왕복", "pingpong"], ["반복", "loop"]]) {
        const b = mk("button", BTN, lab); b.type = "button";
        b.addEventListener("click", () => { SW.mode = m; paintModes(); });
        modeRow.appendChild(b); modeBtns.push([b, m]);
      }
      paintModes(); page.appendChild(modeRow);
      const startSweep = () => o.S({ on: true, sweep: { from: rad(SW.from), to: rad(SW.to), dur: SW.dur, mode: SW.mode } });
      const swRow = mk("div", "display:flex;flex-wrap:wrap;gap:5px;margin:5px 0;");
      swRow.appendChild(small("▶ 시작", startSweep));
      swRow.appendChild(small("■ 멈춤(지금 각도 유지)", () => { const L = o.G(); o.S({ tilt: L._tiltNow == null ? L.tilt : L._tiltNow, sweep: null }); refreshAll(); }));
      swRow.appendChild(small("70°→0° (20초)", () => { Object.assign(SW, { from: 70, to: 0, dur: 20, mode: "once" }); refreshAll(); startSweep(); }));
      swRow.appendChild(small("0°→70° (20초)", () => { Object.assign(SW, { from: 0, to: 70, dur: 20, mode: "once" }); refreshAll(); startSweep(); }));
      page.appendChild(swRow);
    };
    sec(pStudio, "📍 천장 핀조명 (빛줄기)");
    let lampFollow = true;
    beamPanel(pStudio, {
      title: "빛줄기", G: LG, S: setL, n: 12, fan: true, lenMin: 0.2, lenMax: 1.3, lenDef: 1,
      dotsLabel: "빛줄기 자리 (왼쪽→오른쪽, 누르면 켜고 끔)", angleHint: "0°=바로 아래, 80°=객석쪽으로 거의 수평",
      onColor: (c) => { if (lampFollow) setL({ lamp: Object.assign({}, LG().lamp || {}, { on: true, color: c }) }); },
      extra: (w) => {
        const lf = mk("button", "border:0;border-radius:10px;padding:6px 10px;font:700 11.5px sans-serif;color:#fff;"); lf.type = "button";
        const lfShow = () => { lf.textContent = lampFollow ? "✔ 조명기구 색도 같이" : "☐ 조명기구 색도 같이"; lf.style.background = lampFollow ? "#2fa866" : "#555"; };
        lf.addEventListener("click", () => { lampFollow = !lampFollow; lfShow(); }); lfShow(); w.appendChild(lf);
      },
    });

    sec(pStudio, "🏮 천장 조명기구 (사진의 동그라미 친 조명)");
    const LP = () => Object.assign({ on: true, color: null, bright: 1 }, LG().lamp || {});
    const setLP = (o) => setL({ lamp: Object.assign({}, LP(), o) });
    toggle(pStudio, "조명기구", () => LP().on, (x) => setLP({ on: x }));
    colorRow(pStudio, "색", () => { const c = LP().color; return Array.isArray(c) ? c[0] : c; }, (c) => setLP({ on: true, color: c }));
    slider(pStudio, "밝기", 0, 1.5, 0.05, () => LP().bright, (x) => setLP({ bright: x }));
    const lr = mk("div", "display:flex;flex-wrap:wrap;gap:5px;margin:5px 0;");
    lr.appendChild(small("원래 색(노랑·분홍·하늘)", () => { setLP({ on: true, color: null, bright: 1 }); refreshAll(); }));
    lr.appendChild(small("빛줄기 색과 같게", () => { const L = LG(); setLP({ on: true, color: L.rainbow ? null : L.color }); refreshAll(); }));
    pStudio.appendChild(lr);

    sec(pStudio, "🔦 바닥 핀조명 (천장 핀조명과 같은 조절)");
    beamPanel(pStudio, {
      title: "바닥 조명", G: FG, S: setF, n: 14, fan: false, lenMin: 0.1, lenMax: 1.2, lenDef: 0.5,
      dotsLabel: "바닥 조명 자리 (왼쪽→오른쪽, 누르면 켜고 끔)", angleHint: "0°=바로 위, 80°=객석쪽으로 거의 수평",
    });

    sec(pStudio, "🌈 배경조명 (무대와 주변 전체)");
    slider(pStudio, "어둡게", 0, 1, 0.01, () => LG().dim, (x) => setL({ dim: x }));
    colorRow(pStudio, "색감", () => (LG().bgAmt > 0 ? LG().bgColor : null), (c) => { setL({ bgColor: c, bgAmt: Math.max(LG().bgAmt || 0, 0.7) }); refreshAll(); });
    slider(pStudio, "색 진하기", 0, 1, 0.01, () => LG().bgAmt, (x) => setL({ bgAmt: x }));
    pStudio.appendChild(small("배경조명 원래대로", () => { setL({ dim: 0, bgAmt: 0, bgColor: 0xffffff }); refreshAll(); }));

    sec(pStudio, "📌 지금 설정을 연출표에 기록");
    hint(pStudio, "‘● 기록 켜짐’ 상태에서 누르면 영상 시간과 함께 아래 기록 창에 적혀요");
    pStudio.appendChild(small("📌 지금 조명 상태 기록하기", () => {
      const L = LG(), F = FG(), P = LP(), cue = {};
      if (!L.on) cue.ceil = "off";
      else {
        const o = { opacity: round2(L.opacity), bright: round2(L.bright), wmul: round2(L.wmul), lenmul: round2(L.lenmul), fan: !!L.fan, mask: Array.from({ length: 12 }, (_, i) => (L.mask ? (L.mask[i] ? 1 : 0) : i < (L.count == null ? 12 : L.count) ? 1 : 0)), tiltDeg: deg(L.tilt), spread: round2(L.spread), speed: round2(L.speed), swing: round2(L.swing) };
        if (L.rainbow) o.rainbow = true; else o.color = L.color;
        if (L.strobe) o.strobe = L.strobe;
        if (L.sweep) o.sweep = { from: deg(L.sweep.from), to: deg(L.sweep.to), dur: L.sweep.dur, mode: L.sweep.mode };
        cue.ceil = o;
      }
      cue.lamp = P.on === false ? "off" : { color: P.color == null ? null : P.color, bright: round2(P.bright) };
      cue.floor = !F.on ? "off" : Object.assign({ color: F.color, opacity: round2(F.opacity), bright: round2(F.bright == null ? 1 : F.bright), wmul: round2(F.wmul == null ? 1 : F.wmul), lenmul: round2(F.lenmul == null ? 0.5 : F.lenmul), tiltDeg: deg(F.tilt || 0), spread: round2(F.spread || 0), mask: Array.from({ length: 14 }, (_, i) => (F.mask ? (F.mask[i] ? 1 : 0) : i < (F.count == null ? 14 : F.count) ? 1 : 0)), speed: round2(F.speed), swing: round2(F.swing) }, F.rainbow ? { rainbow: true } : {}, F.strobe ? { strobe: F.strobe } : {}, F.sweep ? { sweep: { from: deg(F.sweep.from), to: deg(F.sweep.to), dur: F.sweep.dur, mode: F.sweep.mode } } : {});
      cue.bg = { dim: round2(L.dim || 0), bgColor: L.bgColor == null ? 0xffffff : L.bgColor, bgAmt: round2(L.bgAmt || 0) };
      note(cue);
    }));

    /* ── 🎊 콘페티 ── */
    sec(pConf, "무대 구역 (1=왼쪽 끝 … 4=오른쪽 끝)");
    hint(pConf, "구역을 고르면 그곳에서만 나와요. 안 고르면 전체예요");
    const selZc = new Set(); chips(pConf, ZONES, selZc);
    const zvc = () => selZc.size === 1 ? [...selZc][0] : selZc.size ? [...selZc].sort() : null;
    sec(pConf, "🎊 콘페티 (객석쪽으로 발사)");
    hint(pConf, "모양과 색을 안 고르면 기본(직사각·동그라미·별, 파스텔)이에요. 모양은 여러 개 골라도 돼요");
    const selSh = new Set();
    chips(pConf, [["■ 네모", "square"], ["▬ 직사각", "rect"], ["● 동그라미", "circle"], ["★ 별", "star"], ["♥ 하트", "heart"], ["▲ 삼각형", "triangle"], ["〰 리본", "ribbon"]], selSh);
    const confCols = [];
    const colWrap = mk("div", "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 6px;");
    const paintCols = () => {
      colWrap.textContent = "";
      colWrap.appendChild(mk("div", "font:700 11.5px sans-serif;color:#dcd6ee;", confCols.length ? "색 (누르면 빼요):" : "색: 기본 파스텔"));
      confCols.forEach((c, i) => { const b = mk("button", "width:28px;height:28px;border-radius:50%;border:3px solid #fff;padding:0;background:" + hexOf(c) + ";"); b.type = "button"; b.addEventListener("click", () => { confCols.splice(i, 1); paintCols(); }); colWrap.appendChild(b); });
      colWrap.appendChild(small("＋ 색 추가", () => ctx.openColorPicker("콘페티 색 추가", "#ff66aa", (hex, done) => { if (done) { confCols.push(parseInt(hex.slice(1), 16)); paintCols(); } })));
    };
    paintCols(); pConf.appendChild(colWrap);
    const pal = mk("div", "display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;");
    for (const [lab, cs] of [["기본", []], ["비비드", [0xff3b5c, 0xffc233, 0x2fd6a0, 0x3fa8ff, 0xb06bff]], ["금·은", [0xffd75e, 0xffe9a3, 0xe8e8f0, 0xc9ccd6]], ["핑크", [0xff8fb3, 0xffb3c8, 0xffd1de, 0xff5f8f]], ["파랑", [0x59aafb, 0x83c0fc, 0xadd5fd, 0x2f94fa]], ["무지개", [0xff5f5f, 0xffa94d, 0xffe14d, 0x5fd68a, 0x4da3ff, 0xa66bff]]]) {
      pal.appendChild(small(lab, () => { confCols.length = 0; confCols.push(...cs); paintCols(); }));
    }
    pConf.appendChild(pal);
    const confCue = (size) => () => {
      const z = zvc(), o = {};
      if (z !== null) o.zones = z; if (size && size !== 1) o.size = size;
      if (selSh.size) o.shapes = [...selSh]; if (confCols.length) o.colors = [...confCols];
      return { confetti: Object.keys(o).length ? o : "burst" };
    };
    row(pConf, [["터뜨리기", confCue(1)], ["크게", confCue(2)], ["비 시작", { confetti: "rain" }], ["비 멈춤", { confetti: "stop" }]]);
    sec(pConf, "🌸 벚꽃잎");
    row(pConf, [["터뜨리기", { petals: "burst" }], ["크게", { petals: 2 }], ["비 시작", { petals: "rain" }], ["비 멈춤", { petals: "stop" }]]);

    /* ── 🔥 불꽃 ── */
    sec(pFire, "🎆 불꽃놀이 (하늘에서 터져요)");
    hint(pFire, "색과 위치를 먼저 고르고(여러 개 가능, 안 고르면 랜덤) 발 수를 눌러요");
    const FWC = [["분홍", 0xff7fa8, "#ff7fa8"], ["금색", 0xffc233, "#ffc233"], ["하늘", 0x4db2ff, "#4db2ff"], ["보라", 0xb07bff, "#b07bff"],
      ["초록", 0x4fdc95, "#4fdc95"], ["빨강", 0xff4d4d, "#ff4d4d"], ["흰색", 0xffffff, "#ffffff"]];
    const selC = new Set(), selP = new Set();
    chips(pFire, FWC, selC, true);
    chips(pFire, [["왼쪽", "left"], ["위", "top"], ["오른쪽", "right"]], selP);
    const fwCue = (n) => () => {
      const o = {};
      if (n !== "finale") o.n = n; else { o.n = 10; o.finale = true; }
      if (selC.size) o.color = selC.size === 1 ? [...selC][0] : [...selC];
      if (selP.size) o.where = selP.size === 1 ? [...selP][0] : [...selP];
      return { fireworks: Object.keys(o).length === 1 && o.n === n && typeof n === "number" ? n : o };
    };
    row(pFire, [["1발", fwCue(1)], ["3발", fwCue(3)], ["5발", fwCue(5)], ["마무리", fwCue("finale")]]);
    sec(pFire, "🔥 바닥 불꽃 (무대 바닥에서 튀어 올라요)");
    hint(pFire, "구역을 고르고 길이를 눌러요. 안 고르면 전체예요");
    const selZf = new Set(); chips(pFire, ZONES, selZf);
    const zvf = () => selZf.size === 1 ? [...selZf][0] : selZf.size ? [...selZf].sort() : null;
    const fireCue = (dur, size) => () => { const z = zvf(), o = { dur }; if (z !== null) o.zones = z; if (size && size !== 1) o.size = size; return { fire: o }; };
    row(pFire, [["짧게 1.5초", fireCue(1.5)], ["보통 3초", fireCue(3)], ["길게 6초", fireCue(6)], ["크게 3초", fireCue(3, 1.6)], ["끄기", { fire: "stop" }]]);

    /* ── ⚙ 기타 ── */
    sec(pEtc, "하늘 시간 바꿔 보기 (나한테만 보여요)");
    const swr = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
    for (const [label, h] of [["실제 시간", null], ["새벽 5시", 5.2], ["낮 12시", 12], ["저녁 6시", 18.3], ["밤 10시", 22], ["한밤 1시", 1]]) {
      const b = mk("button", BTN, label); b.type = "button";
      b.addEventListener("click", () => { if (ST.sky) ST.sky.setHour(h); }); swr.appendChild(b);
    }
    pEtc.appendChild(swr);
    sec(pEtc, "사용 방법");
    pEtc.appendChild(mk("div", "font:500 11.5px sans-serif;color:#cfc9e4;line-height:1.6;", "① 위의 ‘● 기록 꺼짐’을 눌러 기록을 켜요  ② 영상을 보면서 원하는 순간에 버튼을 눌러요  ③ 아래 기록 창에 시간과 함께 적혀요  ④ ‘복사’를 눌러 stage_cues.js 의 영상 연출표에 붙여 넣어요"));
    refreshHook = refreshAll;
    pages[0].tb.click();
  };
  let adWas = false;
  setInterval(() => {                                                     // 광고가 나오는 동안은 핀조명을 모두 꺼요 (끝나면 원래대로)
    let ad = false; try { ad = !!(ctx.isAd && ctx.isAd()); } catch (x) {}
    if (ad !== adWas && ST.lights) { adWas = ad; ST.lights.set({ suspend: ad }); if (ST.lights.setFloor) ST.lights.setFloor({ suspend: ad }); }
  }, 250);
  setInterval(() => {
    const show = ctx.getInGame && ctx.getInGame() && ctx.getIsAdmin && ctx.getIsAdmin();
    if (show && !panel) buildPanel();
    if (btn) btn.style.display = show ? "block" : "none";
    if (!show && panel) panel.style.display = "none";
  }, 1000);
}
