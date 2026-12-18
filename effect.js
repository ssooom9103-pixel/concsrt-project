/* effects.js — 영상 시간에 맞춰 바뀌는 무대 연출 (조명 / 연기 / 꽃잎·콘페티 / 불꽃놀이)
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

  /* ---------- 연기 / 안개 ---------- */
  const fogTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, "rgba(255,255,255,.9)"); rg.addColorStop(0.5, "rgba(255,255,255,.4)"); rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const fogMat = new THREE.SpriteMaterial({ map: fogTex, transparent: true, opacity: 0, depthWrite: false, color: 0xf4f0ff });
  const fogs = [];
  for (let i = 0; i < 22; i++) {
    const sp = new THREE.Sprite(fogMat);
    const onStage = i < 10;
    const x = (Math.random() - 0.5) * 42, z = onStage ? Z_BACK + 2 + Math.random() * 9 : Z_FRONT + 1 + Math.random() * 7;
    const y = onStage ? TOP + 0.9 + Math.random() * 1.2 : 0.8 + Math.random() * 1.2;
    const s = 9 + Math.random() * 6; sp.scale.set(s, s * 0.55, 1); sp.position.set(x, y, z);
    sp.userData = { x, y, ph: Math.random() * 6.28 };
    sp.visible = false; scene.add(sp); fogs.push(sp);
  }
  let fogTarget = 0, fogLevel = 0;
  const setFog = (v) => { fogTarget = Math.max(0, Math.min(1, Number(v) || 0)); };

  /* ---------- 꽃잎 / 콘페티 ---------- */
  const MAXC = 700;
  const cf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), MAXC);
  cf.frustumCulled = false; scene.add(cf);
  const P = { x: new Float32Array(MAXC), y: new Float32Array(MAXC), z: new Float32Array(MAXC), vx: new Float32Array(MAXC), vy: new Float32Array(MAXC), vz: new Float32Array(MAXC),
    r: new Float32Array(MAXC), vr: new Float32Array(MAXC), life: new Float32Array(MAXC), ph: new Float32Array(MAXC), rain: new Uint8Array(MAXC) };
  const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  let cursor = 0;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAXC; i++) { cf.setMatrixAt(i, hide); cf.setColorAt(i, _c.setHex(0xffffff)); }
  const spawn = (x, y, z, vx, vy, vz, life, rain) => {
    const i = cursor; cursor = (cursor + 1) % MAXC;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.r[i] = Math.random() * 6.28; P.vr[i] = (Math.random() - 0.5) * 8; P.life[i] = life; P.ph[i] = Math.random() * 6.28; P.rain[i] = rain ? 1 : 0;
    cf.setColorAt(i, _c.setHex(COLORS[(Math.random() * COLORS.length) | 0]));
    if (cf.instanceColor) cf.instanceColor.needsUpdate = true;
  };
  const burst = (scale) => {
    const q = qual(); if (!q) return;
    const n = Math.round(150 * (scale || 1) * q);
    for (const sx of [-1, 1]) for (let k = 0; k < n / 2; k++) {
      const a = Math.random() * 6.28, sp = 3 + Math.random() * 5;
      spawn(sx * (10 + Math.random() * 4), TOP + 1, Z_FRONT + 0.5,
        -sx * (2 + Math.random() * 4) + Math.cos(a) * sp * 0.4, 13 + Math.random() * 8, 3 + Math.random() * 6 + Math.sin(a) * sp * 0.3, 6 + Math.random() * 3, false);
    }
  };
  let rainOn = false;
  const confettiCmd = (v, one) => {
    if (v === "rain") rainOn = true;
    else if (v === "stop" || v === false) rainOn = false;
    else if (one) burst(v === "burst" || v === true ? 1 : Number(v) || 1);
  };

  /* ---------- 불꽃놀이 ---------- */
  const shows = [];
  const pending = [];                       // [시각, 함수]
  const boom = (color) => {
    const q = qual(); if (!q) return;
    const N = Math.round(90 * q), cx = (Math.random() - 0.5) * 110, cy = 52 + Math.random() * 26, cz = Z_BACK - 20 - Math.random() * 28;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = [];
    const base = new THREE.Color(color != null ? color : [0xff9bb5, 0xffd36e, 0x9ad0ff, 0xc9a7ff, 0xa8f0c0][(Math.random() * 5) | 0]);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * 6.28, ph = Math.acos(2 * Math.random() - 1), sp = 11 + Math.random() * 7;
      vel.push([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp]);
      pos[i * 3] = cx; pos[i * 3 + 1] = cy; pos[i * 3 + 2] = cz;
      col[i * 3] = base.r; col[i * 3 + 1] = base.g; col[i * 3 + 2] = base.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mt = new THREE.PointsMaterial({ size: 3.5, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mt); pts.frustumCulled = false; scene.add(pts);
    shows.push({ pts, geo, mt, pos, vel, N, age: 0 });
  };
  const fireworks = (v) => {
    const n = typeof v === "number" ? v : (v && v.n) || 3, color = v && v.color;
    const fin = v === "finale";
    const cnt = fin ? 10 : n;
    const now = performance.now();
    for (let i = 0; i < cnt; i++) pending.push([now + i * (fin ? 160 : 320), () => boom(color)]);
  };

  /* ---------- 연출표 실행 ---------- */
  let list = [], vid = null, lastT = null;
  const resetAll = () => { applyLights("warm"); setFog(0); rainOn = false; };
  const loadCues = (id) => {
    vid = id; lastT = null;
    list = (CUES[id] || FALLBACK).map((c) => Object.assign({}, c, { _t: parseT(c.at) })).filter((c) => isFinite(c._t)).sort((a, b) => a._t - b._t);
    resetAll();
  };
  const applyCue = (c, one) => {
    if (c.lights !== undefined) applyLights(c.lights);
    if (c.fog !== undefined) setFog(c.fog);
    if (c.confetti !== undefined) confettiCmd(c.confetti, one);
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
    // 안개
    const tg = qual() ? fogTarget : 0;
    fogLevel += (tg - fogLevel) * Math.min(1, dt * 0.8);
    const vis = fogLevel > 0.01;
    fogMat.opacity = fogLevel * 0.32;
    for (const sp of fogs) { sp.visible = vis; if (vis) { const d = sp.userData; sp.position.x = d.x + Math.sin(t * 0.15 + d.ph) * 2.5; sp.position.y = d.y + Math.sin(t * 0.3 + d.ph) * 0.25; } }
    // 꽃잎 비
    if (rainOn && qual()) {
      let n = 40 * qual() * dt;
      for (; n > 0; n -= 1) if (Math.random() < n) spawn((Math.random() - 0.5) * 70, 18 + Math.random() * 6, Z_FRONT - 4 + Math.random() * 44, 0, -1.8 - Math.random(), 0, 12, true);
    }
    // 꽃잎 움직임
    for (let i = 0; i < MAXC; i++) {
      if (P.life[i] <= 0) continue;
      P.life[i] -= dt;
      if (P.rain[i]) { P.vx[i] = Math.sin(t * 0.8 + P.ph[i]) * 1.2; P.vz[i] = Math.cos(t * 0.7 + P.ph[i]) * 0.9; }
      else { P.vy[i] -= 9 * dt; P.vx[i] *= 1 - dt * 0.6; P.vz[i] *= 1 - dt * 0.6; if (P.vy[i] < -2.4) P.vy[i] = -2.4; P.vx[i] += Math.sin(t * 2 + P.ph[i]) * dt * 3; }
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt; P.r[i] += P.vr[i] * dt;
      if (P.y[i] <= 0.1) { P.y[i] = 0.1; P.vy[i] = 0; P.vx[i] = P.vz[i] = 0; P.vr[i] = 0; P.rain[i] = 0; if (P.life[i] > 1.5) P.life[i] = 1.5; }
      if (P.life[i] <= 0) { cf.setMatrixAt(i, hide); continue; }
      const grounded = P.y[i] <= 0.11;
      _e.set(grounded ? -Math.PI / 2 : P.r[i], 0, grounded ? P.r[i] : P.r[i] * 0.6); _q.setFromEuler(_e);
      _p.set(P.x[i], P.y[i], P.z[i]); const sc = P.life[i] < 0.6 ? P.life[i] / 0.6 : 1; _s.set(sc, sc, sc);
      cf.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    cf.instanceMatrix.needsUpdate = true;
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
      const parts = Object.entries(cue).map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : v}`);
      log.push(`  { at: "${fmtT(t)}", ${parts.join(", ")} },`);
      out.value = log.join("\n"); out.style.display = cp.style.display = clr.style.display = "inline-block"; out.style.display = "block"; out.scrollTop = 1e6;
    };
    const row = (title, items) => {
      panel.appendChild(mk("div", "margin:6px 0 3px;opacity:.7;", title));
      const w = mk("div", "display:flex;flex-wrap:wrap;gap:5px;");
      for (const [label, cue] of items) {
        const b = mk("button", "border:0;border-radius:10px;padding:6px 9px;background:#3b3355;color:#fff;font:600 12px sans-serif;", label); b.type = "button";
        b.addEventListener("click", () => note(cue)); w.appendChild(b);
      }
      panel.appendChild(w);
    };
    row("조명", Object.keys(PRESETS).map((k) => [k, { lights: k }]));
    row("연기", [["없음", { fog: 0 }], ["약하게", { fog: 0.4 }], ["진하게", { fog: 1 }]]);
    row("꽃잎·콘페티", [["터뜨리기", { confetti: "burst" }], ["크게", { confetti: 2 }], ["비 시작", { confetti: "rain" }], ["멈춤", { confetti: "stop" }]]);
    row("불꽃놀이", [["1발", { fireworks: 1 }], ["3발", { fireworks: 3 }], ["마무리", { fireworks: "finale" }]]);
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
