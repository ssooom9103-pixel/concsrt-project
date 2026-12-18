/* effects.js — 영상 시간에 맞춰 바뀌는 무대 연출 (조명 / 콘페티 / 벚꽃잎 / 불꽃놀이 / 안개)
   연출표는 stage_cues.js 에 있어요. 이 파일은 연출표를 읽어서 실행하는 엔진이에요.
   운영자 계정으로 들어오면 왼쪽 위에 "🎛 연출" 버튼이 생겨요 (바로 눌러 보기 + 시간 기록). */

const BASE = { on: true, color: 0xfff1a8, colors: null, rainbow: false, opacity: 0.14, speed: 0.5, swing: 0.18, tilt: 0.55, strobe: 0, fan: false, count: 10 };
/* 조명 이름표 (stage_cues.js 에서 이름으로 불러요) */
export const PRESETS = {
  warm:    {},
  off:     { on: false },
  calm:    { color: 0xb7d8ff, opacity: 0.1, speed: 0.25, swing: 0.1 },
  pink:    { color: 0xffb7d1, opacity: 0.18 },
  blue:    { color: 0x9ad0ff, opacity: 0.18 },
  green:   { color: 0xa8f0c0, opacity: 0.16 },
  purple:  { color: 0xc9a7ff, opacity: 0.2 },
  gold:    { color: 0xffc94d, opacity: 0.2, speed: 0.7 },
  rainbow: { rainbow: true, opacity: 0.2, speed: 0.8, swing: 0.25 },
  sweep:   { opacity: 0.2, speed: 1.3, swing: 0.45 },
  fan:     { fan: true, opacity: 0.18, speed: 0.4, tilt: 0.25 },
  strobe:  { color: 0xffffff, opacity: 0.22, strobe: 5, speed: 1.6, swing: 0.3 },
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
  const { THREE, scene } = ctx, ST = ctx.STAGE;
  let mod = {};
  try { mod = await import("./stage_cues.js?t=" + Date.now()); } catch (e) { console.log("연출표 오류", e); }
  const CUES = mod.CUES || {}, FALLBACK = mod.DEFAULT_CUES || [];
  /* 무대(venue.js)가 만들어질 때까지 기다려요 */
  for (let i = 0; i < 80 && !(ST && ST.info); i++) await new Promise((r) => setTimeout(r, 250));
  if (!ST || !ST.info) { setTimeout(() => { try { if (ctx.getIsAdmin()) ctx.toast("연출: 무대(venue.js)가 안 만들어졌어요"); } catch (x) {} }, 3000); return; }
  const { Z_BACK, Z_FRONT, TOP } = ST.info;
  const qual = () => { const q = ctx.getFxQuality ? ctx.getFxQuality() : "mid"; return q === "high" ? 1 : q === "off" ? 0 : 0.6; };

  /* ---------- 조명 ---------- */
  const applyLights = (v) => {
    if (!ST.lights) return;
    let p = {};
    if (typeof v === "string") p = PRESETS[v] || {};
    else if (v && typeof v === "object") p = Object.assign({}, v.preset ? PRESETS[v.preset] : {}, v);
    delete p.preset;
    ST.lights.set(Object.assign({}, BASE, p));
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
    let cursor = 0, rainOn = false;
    const spawn = (x, y, z, vx, vy, vz, life, rain) => {
      const i = cursor; cursor = (cursor + 1) % MAX;
      P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
      P.r[i] = Math.random() * 6.28; P.vr[i] = (Math.random() - 0.5) * o.spin; P.life[i] = life; P.ph[i] = Math.random() * 6.28; P.rain[i] = rain ? 1 : 0;
      mesh.setColorAt(i, _c.setHex(colors[(Math.random() * colors.length) | 0]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    const burst = (scale) => {
      const q = qual(); if (!q) return;
      const n = Math.round(o.burstN * (scale || 1) * q);
      for (const sx of [-1, 1]) for (let k = 0; k < n / 2; k++) {
        const a = Math.random() * 6.28, sp = 3 + Math.random() * 5;
        spawn(sx * (10 + Math.random() * 4), TOP + 1, Z_FRONT + 0.5,
          -sx * (2 + Math.random() * 4) + Math.cos(a) * sp * 0.4, o.up[0] + Math.random() * o.up[1], 3 + Math.random() * 6 + Math.sin(a) * sp * 0.3, o.life + Math.random() * 3, false);
      }
    };
    const update = (t, dt) => {
      if (rainOn && qual()) {
        let n = o.rainRate * qual() * dt;
        for (; n > 0; n -= 1) if (Math.random() < n) spawn((Math.random() - 0.5) * 70, 18 + Math.random() * 6, Z_FRONT - 4 + Math.random() * 44, 0, -o.fall * 0.8 - Math.random() * 0.5, 0, 14, true);
      }
      for (let i = 0; i < MAX; i++) {
        if (P.life[i] <= 0) continue;
        P.life[i] -= dt;
        if (P.rain[i]) { P.vx[i] = Math.sin(t * o.sway + P.ph[i]) * o.swayAmp; P.vz[i] = Math.cos(t * o.sway * 0.9 + P.ph[i]) * o.swayAmp * 0.7; }
        else { P.vy[i] -= 9 * dt; P.vx[i] *= 1 - dt * 0.6; P.vz[i] *= 1 - dt * 0.6; if (P.vy[i] < -o.fall) P.vy[i] = -o.fall; P.vx[i] += Math.sin(t * o.sway + P.ph[i]) * dt * o.swayAmp * 1.6; }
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
    };
    const cmd = (v, one) => {
      if (v === "rain") rainOn = true;
      else if (v === "stop" || v === false) rainOn = false;
      else if (one) burst(v === "burst" || v === true ? 1 : Number(v) || 1);
    };
    return { cmd, update, stopRain: () => { rainOn = false; } };
  };
  /* 콘페티: 알록달록 직사각형 / 벚꽃잎: 분홍색 꽃잎 모양 (끝이 살짝 갈라진 모양, 팔랑팔랑 천천히 떨어져요) */
  const confetti = makeSys(new THREE.PlaneGeometry(0.34, 0.2), 700, [0xffb3c8, 0xfff0d2, 0xffd9a0, 0xffc2d6, 0xbfe8ff, 0xc9f2d0],
    { spin: 8, burstN: 150, up: [13, 8], life: 6, fall: 2.4, sway: 2, swayAmp: 1.2, rainRate: 40, flutter: false });
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, -0.2); petalShape.bezierCurveTo(0.22, -0.12, 0.26, 0.16, 0.07, 0.22);
  petalShape.lineTo(0, 0.15); petalShape.lineTo(-0.07, 0.22); petalShape.bezierCurveTo(-0.26, 0.16, -0.22, -0.12, 0, -0.2);
  const petalGeo = new THREE.ShapeGeometry(petalShape); petalGeo.scale(1.0, 1.0, 1.0);
  const petals = makeSys(petalGeo, 600, [0xffc7d9, 0xffd6e4, 0xffb3cb, 0xffe0ea, 0xff9fbd],
    { spin: 3, burstN: 130, up: [6, 6], life: 9, fall: 1.1, sway: 1.3, swayAmp: 1.6, rainRate: 30, flutter: true });


  /* ---------- 안개 (바닥에 낮게 깔려서 천천히 흘러가는 드라이아이스 같은 안개) ---------- */
  const fogTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(0.45, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); return t;
  })();
  const FOG_N = 46, fogP = [];
  const fogX = 30, fogZ0 = Z_BACK + 3, fogZ1 = Z_FRONT + 16;
  for (let i = 0; i < FOG_N; i++) {
    const mat = new THREE.SpriteMaterial({ map: fogTex, color: 0xe4eaf5, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.frustumCulled = false; scene.add(sp);
    fogP.push({ sp, mat, x: (Math.random() * 2 - 1) * fogX, z: fogZ0 + Math.random() * (fogZ1 - fogZ0), y: 0.5 + Math.random() * 1.6,
      s: 9 + Math.random() * 9, vx: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.45), vz: 0.12 + Math.random() * 0.25, ph: Math.random() * 6.28, a: 0.5 + Math.random() * 0.5 });
  }
  let fogTarget = 0, fogLevel = 0;
  const fogCmd = (v) => {
    fogTarget = v === "on" || v === true ? 1 : v === "thin" ? 0.5 : v === "thick" ? 1.6 : typeof v === "number" ? Math.max(0, Math.min(2, v)) : 0;
  };
  const fogUpdate = (t, dt) => {
    const q = qual();
    fogLevel += (fogTarget - fogLevel) * Math.min(1, dt * 0.6);                    // 천천히 퍼지고 천천히 사라져요
    if (Math.abs(fogTarget - fogLevel) < 0.003) fogLevel = fogTarget;
    const n = q ? Math.ceil(FOG_N * (q === 1 ? 1 : 0.55)) : 0;
    let nightK = 1; try { const sh = ST.sky && ST.sky.getHour ? ST.sky.getHour() : null; const h = sh != null ? sh : new Date().getHours() + new Date().getMinutes() / 60; nightK = (h < 5.5 || h > 19.5) ? 0.55 : 1; } catch (e) {}
    for (let i = 0; i < FOG_N; i++) {
      const p = fogP[i];
      if (i >= n || fogLevel <= 0.001) { p.sp.visible = false; continue; }
      p.x += p.vx * dt; p.z += p.vz * dt * (0.6 + 0.4 * Math.sin(t * 0.2 + p.ph));
      if (p.x > fogX) p.x = -fogX; else if (p.x < -fogX) p.x = fogX;
      if (p.z > fogZ1) p.z = fogZ0;
      const edge = Math.min(1, (fogX - Math.abs(p.x)) / 8) * Math.min(1, (fogZ1 - p.z) / 6);               // 가장자리에서 서서히 사라져요
      p.sp.visible = true; p.sp.position.set(p.x, p.y + Math.sin(t * 0.3 + p.ph) * 0.25, p.z);
      const s = p.s * (0.9 + 0.1 * Math.sin(t * 0.25 + p.ph)); p.sp.scale.set(s, s * 0.5, 1);
      p.mat.opacity = Math.max(0, Math.min(0.5, 0.2 * p.a * fogLevel * nightK * edge * (0.85 + 0.15 * Math.sin(t * 0.5 + p.ph))));
    }
  };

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

  /* ---------- 연출표 실행 ---------- */
  let list = [], vid = null, lastT = null;
  const resetAll = () => { applyLights("warm"); confetti.cmd("stop"); petals.cmd("stop"); fogCmd("off"); };
  const loadCues = (id) => {
    vid = id; lastT = null;
    list = (CUES[id] || FALLBACK).map((c) => Object.assign({}, c, { _t: parseT(c.at) })).filter((c) => isFinite(c._t)).sort((a, b) => a._t - b._t);
    resetAll();
  };
  const applyCue = (c, one) => {
    if (c.lights !== undefined) applyLights(c.lights);
    if (c.confetti !== undefined) confetti.cmd(c.confetti, one);
    if (c.petals !== undefined) petals.cmd(c.petals, one);
    if (c.fog !== undefined) fogCmd(c.fog);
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
    confetti.update(t, dt); petals.update(t, dt); fogUpdate(t, dt);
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
    panel = mk("div", "position:fixed;left:10px;top:116px;z-index:61;width:min(300px,86vw);max-height:70vh;overflow:auto;background:rgba(28,22,44,.94);color:#fff;border-radius:14px;padding:10px;font:600 12px sans-serif;display:none;");
    document.body.appendChild(btn); document.body.appendChild(panel);
    btn.addEventListener("click", () => { panel.style.display = panel.style.display === "none" ? "block" : "none"; });
    const timeEl = mk("div", "font:700 16px sans-serif;margin-bottom:6px;", "영상 시간 —");
    panel.appendChild(timeEl);
    setInterval(() => { const t = ctx.getVideoTime && ctx.getVideoTime(); timeEl.textContent = "영상 시간 " + (t == null ? "—" : fmtT(t)); }, 300);
    let rec = false; const log = [];
    const recBtn = mk("button", "border:0;border-radius:10px;padding:6px 10px;background:#444;color:#fff;font:700 12px sans-serif;margin-bottom:6px;", "● 기록 꺼짐");
    recBtn.type = "button";
    recBtn.addEventListener("click", () => { rec = !rec; recBtn.textContent = rec ? "● 기록 중 (누른 시간이 적혀요)" : "● 기록 꺼짐"; recBtn.style.background = rec ? "#c0392b" : "#444"; });
    panel.appendChild(recBtn);
    const out = mk("textarea", "width:100%;height:90px;box-sizing:border-box;border-radius:8px;border:0;background:#111;color:#cfe;font:11px monospace;display:none;");
    out.readOnly = true;
    const cp = mk("button", "border:0;border-radius:10px;padding:6px 10px;background:#4d96ff;color:#fff;font:700 12px sans-serif;margin:4px 6px 6px 0;display:none;", "복사");
    const clr = mk("button", "border:0;border-radius:10px;padding:6px 10px;background:#555;color:#fff;font:700 12px sans-serif;margin:4px 0 6px;display:none;", "지우기");
    cp.type = clr.type = "button";
    cp.addEventListener("click", () => { out.select(); try { navigator.clipboard.writeText(out.value); } catch (e) { document.execCommand("copy"); } ctx.toast("복사했어요"); });
    clr.addEventListener("click", () => { log.length = 0; out.value = ""; });
    const note = (cue) => {
      applyCue(cue, true);
      if (!rec) return;
      const t = ctx.getVideoTime && ctx.getVideoTime(); if (t == null) { ctx.toast("영상이 재생 중일 때만 기록돼요"); return; }
      const fmt = (v) => typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(fmt).join(", ") + "]"
        : v && typeof v === "object" ? "{ " + Object.entries(v).map(([k, x]) => `${k}: ${fmt(x)}`).join(", ") + " }"
        : typeof v === "number" && v > 255 ? "0x" + v.toString(16).padStart(6, "0") : String(v);
      const parts = Object.entries(cue).map(([k, v]) => `${k}: ${fmt(v)}`);
      log.push(`  { at: "${fmtT(t)}", ${parts.join(", ")} },`);
      out.value = log.join("\n"); out.style.display = cp.style.display = clr.style.display = "inline-block"; out.style.display = "block"; out.scrollTop = 1e6;
    };
    const row = (title, items) => {
      panel.appendChild(mk("div", "margin:6px 0 3px;opacity:.7;", title));
      const w = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
      for (const [label, cue] of items) {
        const b = mk("button", "border:0;border-radius:10px;padding:6px 9px;background:#3b3355;color:#fff;font:600 12px sans-serif;", label); b.type = "button";
        b.addEventListener("click", () => note(typeof cue === "function" ? cue() : cue)); w.appendChild(b);
      }
      panel.appendChild(w);
    };
    /* 하늘 시간 바꿔 보기 (나한테만 적용돼요, 확인용) */
    panel.appendChild(mk("div", "margin:6px 0 3px;opacity:.7;", "하늘 시간 바꿔 보기 (나한테만 보여요)"));
    const sw = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
    for (const [label, h] of [["실제 시간", null], ["새벽 5시", 5.2], ["낮 12시", 12], ["저녁 6시", 18.3], ["밤 10시", 22], ["한밤 1시", 1]]) {
      const b = mk("button", "border:0;border-radius:10px;padding:6px 9px;background:#2f4a5a;color:#fff;font:600 12px sans-serif;", label); b.type = "button";
      b.addEventListener("click", () => { if (ST.sky) ST.sky.setHour(h); }); sw.appendChild(b);
    }
    panel.appendChild(sw);
    row("조명", Object.keys(PRESETS).map((k) => [k, { lights: k }]));
    row("콘페티", [["터뜨리기", { confetti: "burst" }], ["크게", { confetti: 2 }], ["비 시작", { confetti: "rain" }], ["멈춤", { confetti: "stop" }]]);
    row("🌫 안개", [["은은하게", { fog: "thin" }], ["보통", { fog: "on" }], ["짙게", { fog: "thick" }], ["걷기", { fog: "off" }]]);
    row("🌸 벚꽃잎", [["터뜨리기", { petals: "burst" }], ["크게", { petals: 2 }], ["비 시작", { petals: "rain" }], ["멈춤", { petals: "stop" }]]);
    /* 불꽃놀이: 색과 위치를 (여러 개도 가능) 먼저 고르고 발 수를 눌러요. 아무것도 안 고르면 랜덤이에요 */
    const FWC = [["분홍", 0xff7fa8, "#ff7fa8"], ["금색", 0xffc233, "#ffc233"], ["하늘", 0x4db2ff, "#4db2ff"], ["보라", 0xb07bff, "#b07bff"],
      ["초록", 0x4fdc95, "#4fdc95"], ["빨강", 0xff4d4d, "#ff4d4d"], ["흰색", 0xffffff, "#ffffff"]];
    const FWP = [["왼쪽", "left"], ["위", "top"], ["오른쪽", "right"]];
    const selC = new Set(), selP = new Set();
    const chipRow = (title, items, sel, styleOf) => {
      panel.appendChild(mk("div", "margin:6px 0 3px;opacity:.7;", title));
      const w = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
      for (const [label, val, bg] of items) {
        const b = mk("button", styleOf(bg, false), label); b.type = "button";
        b.addEventListener("click", () => { if (sel.has(val)) sel.delete(val); else sel.add(val); b.style.cssText = styleOf(bg, sel.has(val)); });
        w.appendChild(b);
      }
      const clr = mk("button", "border:0;border-radius:10px;padding:5px 8px;background:#555;color:#fff;font:700 11px sans-serif;", "랜덤(해제)"); clr.type = "button";
      clr.addEventListener("click", () => { sel.clear(); Array.from(w.children).forEach((x, i) => { if (items[i]) x.style.cssText = styleOf(items[i][2], false); }); });
      w.appendChild(clr); panel.appendChild(w);
    };
    chipRow("불꽃 색 (여러 개 선택 가능)", FWC, selC, (bg, on) => `border:2px solid ${on ? "#fff" : "transparent"};border-radius:10px;padding:5px 8px;background:${bg};color:#222;font:700 11px sans-serif;${on ? "box-shadow:0 0 0 2px #4d96ff;" : ""}`);
    chipRow("불꽃 위치 (여러 개 선택 가능)", FWP.map(([l, v]) => [l, v, "#3b3355"]), selP, (bg, on) => `border:2px solid ${on ? "#fff" : "transparent"};border-radius:10px;padding:5px 10px;background:${on ? "#4d96ff" : bg};color:#fff;font:700 11px sans-serif;`);
    const fwCue = (n) => () => {
      const o = {};
      if (n !== "finale") o.n = n; else { o.n = 10; o.finale = true; }
      if (selC.size) o.color = selC.size === 1 ? [...selC][0] : [...selC];
      if (selP.size) o.where = selP.size === 1 ? [...selP][0] : [...selP];
      return { fireworks: Object.keys(o).length === 1 && o.n === n && typeof n === "number" ? n : o };
    };
    row("불꽃 발 수", [["1발", fwCue(1)], ["3발", fwCue(3)], ["5발", fwCue(5)], ["마무리", fwCue("finale")]]);
    panel.appendChild(out); panel.appendChild(cp); panel.appendChild(clr);
    panel.appendChild(mk("div", "opacity:.6;line-height:1.5;margin-top:4px;", "기록을 켜고 영상을 보면서 버튼을 누르면 시간이 같이 적혀요. 복사해서 stage_cues.js 에 붙여 넣으세요."));
  };
  setInterval(() => {
    const show = ctx.getInGame && ctx.getInGame() && ctx.getIsAdmin && ctx.getIsAdmin();
    if (show && !panel) buildPanel();
    if (btn) btn.style.display = show ? "block" : "none";
    if (!show && panel) panel.style.display = "none";
  }, 1000);
}
