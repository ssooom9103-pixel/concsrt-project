/* ============================================================
   slogan.js — 하단 툴바 + 슬로건(응원 피켓)
   - 화면 하단 가운데에 아이템 툴바가 생겨요 (지금은 1번 칸 = 슬로건). 칸을 누르면 들고, 다시 누르면 내려요.
   - 칸 오른쪽 위 ✏ 를 누르면 꾸미기 창이 열려요: 글 한 줄 / 배경 디자인 / 배경색 / 글자색 / 글자 크기
   - 회원: 계정에 한 개 저장돼요 (기기를 바꿔도 그대로).  게스트: 만들 수 있지만 나갔다 오면 사라져요.
   - 들고 있는 슬로건은 같이 있는 모든 사람에게 보여요 (짧은 글자 정보만 주고받아요).
   - 나중에 응원봉 같은 걸 넣으려면 SLOTS 에 한 줄만 추가하면 돼요.
   ============================================================ */

const TK_PREFIX = "@tk|";                      /* 티켓을 들고 있다는 표시 ("@tk|날짜|이름") */
const STORE_KEY = "slogan_v1";                 /* 회원은 이 이름으로 폰/계정에 저장돼요 (script.js ACCT_KEYS 와 같아야 해요) */
const TEXT_MAX = 12;                            /* 글자 수 (한 줄) */
const DESIGNS = ["단색", "별", "하트", "반짝", "그라데이션", "구름", "음표", "밤하늘", "이중 테두리", "불꽃놀이", "클로버"];
const DEFAULT_SLOGAN = { t: "루시", bg: 3, bc: "#ff8ab5", tc: "#ffffff", sz: 3 };
const TB_BOTTOM = 12;                           /* 툴바가 화면 아래에서 떨어진 거리(px) — 다른 버튼과 겹치면 여기를 바꾸세요 */

const hexOk = (s, d) => (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : d);
const clampI = (n, a, b, d) => { n = parseInt(n, 10); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const clean = (o) => ({
  t: Array.from(String((o && o.t) || "").replace(/[|\n\r\t]/g, " ").trim()).slice(0, TEXT_MAX).join(""),
  bg: clampI(o && o.bg, 0, DESIGNS.length - 1, 0), bc: hexOk(o && o.bc, "#ff8ab5"), tc: hexOk(o && o.tc, "#ffffff"), sz: clampI(o && o.sz, 1, 5, 3),
});
/* 서로 주고받는 짧은 글: "글|디자인|배경색|글자색|크기" */
const encode = (o) => { const s = clean(o); return s.t ? [s.t, s.bg, s.bc, s.tc, s.sz].join("|") : ""; };
const decode = (str) => {
  if (!str || typeof str !== "string" || str.length > 80) return null;
  const p = str.split("|"); if (p.length !== 5) return null;
  const s = clean({ t: p[0], bg: p[1], bc: p[2], tc: p[3], sz: p[4] });
  return s.t ? s : null;
};

export function init(ctx) {
  const { THREE, SLG, toast } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };

  /* ---------- 내 슬로건 (회원은 저장, 게스트는 이 접속 동안만) ---------- */
  let mine = null, held = false, heldTk = false, curTk = null;
  try { if (ctx.isMember()) { const raw = localStorage.getItem(STORE_KEY); if (raw) mine = clean(JSON.parse(raw)); } } catch (e) {}
  if (!mine || !mine.t) mine = clean(DEFAULT_SLOGAN);
  const saveMine = () => { if (!ctx.isMember()) return; try { localStorage.setItem(STORE_KEY, JSON.stringify(mine)); } catch (e) {} };

  /* ---------- 그림 그리기 (판, 미리보기, 툴바 칸 모두 같은 함수) ---------- */
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const mix = (hex, to, a) => { const n = parseInt(hex.slice(1), 16), m = parseInt(to.slice(1), 16); const f = (s) => Math.round(((n >> s) & 255) * (1 - a) + ((m >> s) & 255) * a); return "rgb(" + f(16) + "," + f(8) + "," + f(0) + ")"; };
  const hueShift = (hex, deg) => {
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let hh = 0, ss = 0;
    if (d) { ss = d / (1 - Math.abs(2 * l - 1)); hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; }
    hh = (hh + deg + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * ss, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = l - c / 2;
    const [r1, g1, b1] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
    return "rgb(" + Math.round((r1 + m) * 255) + "," + Math.round((g1 + m) * 255) + "," + Math.round((b1 + m) * 255) + ")";
  };
  const heart = (g, x, y, s) => { g.beginPath(); g.moveTo(x, y + s * 0.35); g.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.5, y - s * 0.95, x, y - s * 0.4); g.bezierCurveTo(x + s * 0.5, y - s * 0.95, x + s, y - s * 0.3, x, y + s * 0.35); g.fill(); };
  const star = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  function draw(c, s, text) {
    const W = c.width, H = c.height, g = c.getContext("2d");
    g.clearRect(0, 0, W, H);
    const light = lum(s.bc) > 0.55, deco = mix(s.bc, light ? "#000000" : "#ffffff", 0.22), deco2 = mix(s.bc, "#ffffff", 0.55);
    g.fillStyle = s.bc; g.fillRect(0, 0, W, H);
    const u = H / 100, sp = (i, n) => ((i * 97 + 31) % 211) / 211 * n;      /* 흩어진 무늬 자리 (늘 같은 자리) */
    let frame = true;
    if (s.bg === 1) { g.fillStyle = deco2; for (let i = 0; i < 16; i++) star(g, sp(i, W), ((i * 53 + 17) % 101) / 101 * H, (4 + (i % 3) * 2) * u); }
    else if (s.bg === 2) { g.fillStyle = deco2; for (let x = 10 * u; x < W; x += 30 * u) { heart(g, x, 11 * u, 9 * u); heart(g, x + 15 * u, H - 11 * u, 9 * u); } }
    else if (s.bg === 3) { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, mix(s.bc, "#ffffff", 0.45)); gr.addColorStop(0.5, s.bc); gr.addColorStop(1, mix(s.bc, light ? "#000000" : "#ffffff", 0.3)); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 9; i++) star(g, ((i * 131) % 197) / 197 * W, ((i * 71 + 9) % 89) / 89 * H, (2.5 + (i % 3)) * u); }
    else if (s.bg === 4) { const gr = g.createLinearGradient(0, 0, W * 0.8, H); gr.addColorStop(0, hueShift(s.bc, -45)); gr.addColorStop(1, hueShift(s.bc, 45)); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    else if (s.bg === 5) {                                                   /* 구름 */
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, s.bc); gr.addColorStop(1, mix(s.bc, "#ffffff", 0.6)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(255,255,255,.93)";
      const cl = (x, y, r) => { for (const [a, b2, k] of [[0, 0, 1], [-0.9, 0.3, 0.7], [0.9, 0.3, 0.75], [0.4, -0.4, 0.7]]) { g.beginPath(); g.arc(x + a * r, y + b2 * r, k * r, 0, 7); g.fill(); } };
      cl(W * 0.14, H * 0.8, 11 * u); cl(W * 0.88, H * 0.22, 9 * u); cl(W * 0.55, H * 0.9, 8 * u); cl(W * 0.3, H * 0.15, 7 * u); cl(W * 0.8, H * 0.8, 7 * u);
    }
    else if (s.bg === 6) {                                                   /* 음표 */
      g.fillStyle = mix(s.bc, "#ffffff", 0.5); g.fillRect(0, 0, W, H);
      g.fillStyle = deco; g.font = `bold ${24 * u}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      [[0.07, 0.25, "♪"], [0.93, 0.75, "♫"], [0.9, 0.2, "♪"], [0.1, 0.78, "♫"], [0.5, 0.1, "♪"], [0.5, 0.9, "♫"]].forEach(([fx, fy, t]) => g.fillText(t, W * fx, H * fy));
    }
    else if (s.bg === 7) {                                                   /* 밤하늘 */
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, mix(s.bc, "#000000", 0.82)); gr.addColorStop(1, mix(s.bc, "#000000", 0.55)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "#ffffff"; for (let i = 0; i < 28; i++) { g.globalAlpha = 0.45 + (i % 3) * 0.2; g.beginPath(); g.arc(sp(i, W), ((i * 47 + 13) % 97) / 97 * H, (0.7 + (i % 3) * 0.6) * u, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = "#ffe9a3"; g.beginPath(); g.arc(W * 0.9, H * 0.22, 11 * u, 0, 7); g.fill();
      g.fillStyle = mix(s.bc, "#000000", 0.78); g.beginPath(); g.arc(W * 0.9 + 4.5 * u, H * 0.22 - 3 * u, 9.5 * u, 0, 7); g.fill();
    }
    else if (s.bg === 8) {                                                   /* 이중 테두리 */
      frame = false; g.fillStyle = mix(s.bc, "#ffffff", 0.45); g.fillRect(0, 0, W, H);
      g.strokeStyle = s.bc; g.lineWidth = 7 * u; g.strokeRect(4 * u, 4 * u, W - 8 * u, H - 8 * u);
      g.strokeStyle = "#ffffff"; g.lineWidth = 3 * u; g.strokeRect(10 * u, 10 * u, W - 20 * u, H - 20 * u);
      g.setLineDash([2 * u, 5 * u]); g.lineWidth = 2 * u; g.strokeStyle = s.bc; g.strokeRect(15 * u, 15 * u, W - 30 * u, H - 30 * u); g.setLineDash([]);
    }
    else if (s.bg === 9) {                                                   /* 불꽃놀이 */
      g.fillStyle = mix(s.bc, "#000000", 0.85); g.fillRect(0, 0, W, H);
      const fw = (x, y, col, r) => { g.strokeStyle = col; g.lineWidth = 2.4 * u; g.lineCap = "round"; for (let i = 0; i < 14; i++) { const a = i * Math.PI * 2 / 14; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } };
      fw(W * 0.14, H * 0.32, mix(s.bc, "#ffffff", 0.4), 17 * u); fw(W * 0.86, H * 0.3, "#ffd166", 17 * u); fw(W * 0.5, H * 0.86, "#8be9ff", 15 * u);
    }
    else if (s.bg === 10) {                                                  /* 클로버 */
      g.fillStyle = mix(s.bc, "#ffffff", 0.55); g.fillRect(0, 0, W, H);
      g.fillStyle = deco;
      const cv = (x, y, r) => { for (const [a, b2] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.beginPath(); g.arc(x + a * r * 0.55, y + b2 * r * 0.55, r * 0.55, 0, 7); g.fill(); } };
      cv(W * 0.09, H * 0.25, 11 * u); cv(W * 0.92, H * 0.78, 12 * u); cv(W * 0.88, H * 0.2, 8 * u); cv(W * 0.11, H * 0.8, 9 * u); cv(W * 0.5, H * 0.1, 7 * u); cv(W * 0.5, H * 0.9, 7 * u);
    }
    if (frame) { g.strokeStyle = deco; g.lineWidth = 4 * u; g.strokeRect(2 * u, 2 * u, W - 4 * u, H - 4 * u); }
    /* 글자: 크기 1~5, 판보다 길면 알아서 줄여요 */
    const str = text == null ? s.t : text;
    let px = (34 + s.sz * 11) * u;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `800 ${px}px sans-serif`;
    const maxW = W - 24 * u, w = g.measureText(str).width;
    if (w > maxW) { px *= maxW / w; g.font = `800 ${px}px sans-serif`; }
    g.lineJoin = "round"; g.lineWidth = Math.max(3, px * 0.16);
    g.strokeStyle = lum(s.tc) > 0.55 ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.8)";
    g.strokeText(str, W / 2, H / 2 + px * 0.04); g.fillStyle = s.tc; g.fillText(str, W / 2, H / 2 + px * 0.04);
  }

  /* ---------- 캐릭터가 드는 모습 (script.js 가 매 프레임 불러줘요) ---------- */
  const texCache = new Map();
  const texFor = (str, s) => {
    let t = texCache.get(str);
    if (!t) {
      if (texCache.size > 60) { const k = texCache.keys().next().value; texCache.get(k).dispose(); texCache.delete(k); }
      const c = document.createElement("canvas"); c.width = 480; c.height = 240; draw(c, s);
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(str, t);
    }
    return t;
  };
  const BW = 1.2, BH = 0.6, BY = 0.7, BZ = -0.54;      /* 판 가로·세로, 높이(몸통 앞쪽), 앞으로 나온 거리 */
  const boardG = new THREE.PlaneGeometry(BW, BH);
  function build(g, str, s) {
    drop(g);
    const grp = new THREE.Group(), tex = texFor(str, s), bm = new THREE.MeshBasicMaterial({ map: tex });
    const front = new THREE.Mesh(boardG, bm); front.rotation.y = Math.PI; front.position.set(0, BY, BZ - 0.02);   /* 캐릭터 앞쪽은 -z */
    const back = new THREE.Mesh(boardG, bm); back.position.set(0, BY, BZ + 0.02);
    grp.add(front, back);
    g.add(grp); g.userData.slKey = str; g.userData.slGrp = grp; g.userData.slMat = bm;
  }
  function drop(g) {
    const u = g.userData;
    if (u.slGrp) { g.remove(u.slGrp); if (u.slMat) u.slMat.dispose(); u.slGrp = null; u.slMat = null; }
    u.slKey = "";
  }
  /* ---- 오늘의 티켓 (손에 들 수 있어요) ---- */
  const TW = 0.34, TH = 0.54, TY = 0.95, TX = 0.5, TZ = -0.46;                           /* 티켓 가로·세로·높이·오른쪽으로 떨어진 거리 (실제 티켓 비율 54:86) */
  const tkG = new THREE.PlaneGeometry(TW, TH), tkCache = new Map();
  const WD = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  let tkImg = null, tkImgOk = false;
  const roundClip = (g, W, H) => { const r = W * 0.1; g.clearRect(0, 0, W, H); g.beginPath(); g.moveTo(r, 0); g.arcTo(W, 0, W, H, r); g.arcTo(W, H, 0, H, r); g.arcTo(0, H, 0, 0, r); g.arcTo(0, 0, W, 0, r); g.closePath(); g.clip(); };   /* 모서리를 둥글게 */
  function drawTkFront(c) {
    const W = c.width, H = c.height, g = c.getContext("2d"); g.save(); roundClip(g, W, H);
    const gr = g.createLinearGradient(0, 0, W * 0.4, H); gr.addColorStop(0, "#2b1f4a"); gr.addColorStop(0.55, "#5a3a8a"); gr.addColorStop(1, "#a24a8f");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,.82)"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 ${W * 0.13}px sans-serif`;
    g.fillText("LUCY", W / 2, H * 0.45); g.fillText("CONCERT", W / 2, H * 0.45 + W * 0.17);
    if (tkImgOk) { const r = Math.max(W / tkImg.width, H / tkImg.height), w = tkImg.width * r, h = tkImg.height * r; g.drawImage(tkImg, (W - w) / 2, (H - h) / 2, w, h); }
    g.restore();
  }
  function drawTkBack(c, d, name) {
    const W = c.width, H = c.height, g = c.getContext("2d"), u = W / 54; g.save(); roundClip(g, W, H);
    const gr = g.createLinearGradient(0, H * 0.4, 0, H); gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#e4e2fa"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = "#2a1c2c"; g.fillRect(0, 0, W, H * 0.15);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${5 * u}px serif`; g.fillText("TICKET", W / 2, H * 0.075);
    g.fillStyle = "#111"; g.textAlign = "left"; g.textBaseline = "top";
    const wd = WD[new Date(d + "T00:00:00Z").getUTCDay()];
    g.font = `700 ${3.6 * u}px sans-serif`; g.fillText(`${d} [${wd}]`, 4 * u, H * 0.2); g.fillText("LUCY ISLAND", 4 * u, H * 0.2 + 5 * u);
    g.font = `700 ${3 * u}px sans-serif`; g.fillText("(루시 아일랜드 스테이지)", 4 * u, H * 0.2 + 10 * u);
    g.font = `800 ${5.2 * u}px sans-serif`; g.fillText(name, 4 * u, H * 0.2 + 16 * u, W - 8 * u);
    g.fillStyle = "#222"; g.fillRect(4 * u, H * 0.62, W - 8 * u, Math.max(1, u * 0.25));
    g.fillStyle = "#8a86a8"; g.font = `700 ${2.4 * u}px sans-serif`; g.textAlign = "right"; g.textBaseline = "bottom"; g.fillText("비공식 팬 프로젝트", W - 4 * u, H - 3 * u);
    g.restore();
  }
  try {
    tkImg = new Image();
    tkImg.onload = () => { tkImgOk = true; for (const e of tkCache.values()) { drawTkFront(e.fc); e.ft.needsUpdate = true; } drawTkFront(thumb2); };
    tkImg.src = ctx.ticketImg;
  } catch (e) {}
  const parseTk = (str) => {
    if (!str || !str.startsWith(TK_PREFIX) || str.length > 60) return null;
    const p = str.split("|"); if (p.length !== 3 || !/^\d{4}-\d{2}-\d{2}$/.test(p[1])) return null;
    return { d: p[1], name: p[2] || "관객" };
  };
  function buildTk(g, str, p) {
    drop(g);
    let e = tkCache.get(str);
    if (!e) {
      const fc = document.createElement("canvas"), bc = document.createElement("canvas"); fc.width = bc.width = 270; fc.height = bc.height = 430;
      drawTkFront(fc); drawTkBack(bc, p.d, p.name);
      const mkT = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
      e = { fc, bc, ft: mkT(fc), bt: mkT(bc) }; tkCache.set(str, e);
    }
    const m1 = new THREE.MeshBasicMaterial({ map: e.ft, transparent: true, alphaTest: 0.5 }), m2 = new THREE.MeshBasicMaterial({ map: e.bt, transparent: true, alphaTest: 0.5 });
    const grp = new THREE.Group();
    const front = new THREE.Mesh(tkG, m1); front.rotation.y = Math.PI; front.position.set(TX, TY, TZ - 0.01);     /* 앞에서 보면 앞면 그림 */
    const back = new THREE.Mesh(tkG, m2); back.position.set(TX, TY, TZ + 0.01);                                  /* 내 쪽(뒤)에서는 날짜·이름이 적힌 뒷면 */
    grp.add(front, back); g.add(grp);
    g.userData.slKey = str; g.userData.slGrp = grp; g.userData.slMat = { dispose() { m1.dispose(); m2.dispose(); } };
  }
  SLG.apply = (g, str, T) => {
    if (!g) return;
    const u = g.userData, sw = Math.sin(T * 3 + (g.id || 0)) * 0.03;
    if (str && str.startsWith(TK_PREFIX)) {                                   /* 티켓을 들고 있어요 (날짜가 지났으면 안 보여요) */
      const p = parseTk(str);
      if (!p || p.d !== ctx.todayKey()) { if (u.slKey) drop(g); return; }
      if (u.slKey !== str) buildTk(g, str, p);
      u.armR.position.set(0.5, 0.95, -0.1);                                   /* 오른손 하나로 들어요 (왼팔은 그대로) */
      u.armR.rotation.set(Math.PI * 0.4, 0, -0.1);
      u.slGrp.rotation.z = sw; return;
    }
    const s = str ? decode(str) : null;
    if (!s) { if (u.slKey) drop(g); return; }
    if (u.slKey !== str) build(g, str, s);
    u.armL.position.set(-0.5, 0.95, -0.15); u.armR.position.set(0.5, 0.95, -0.15);   /* 앞으로 나란히, 손으로 판 양쪽을 잡고 살짝 흔들어요 */
    u.armL.rotation.set(Math.PI * 0.38, 0, 0.12); u.armR.rotation.set(Math.PI * 0.38, 0, -0.12);
    u.slGrp.rotation.z = sw;
  };

  /* ---------- 하단 툴바 ---------- */
  /* 칸을 늘리려면 { key:"2", name:"응원봉", ... } 처럼 한 줄 추가 */
  const SLOTS = [{ key: "1", name: "슬로건" }];
  const bar = el("div", `position:fixed;left:50%;bottom:calc(${TB_BOTTOM}px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:44;display:none;gap:8px;align-items:flex-end;padding:6px;border-radius:16px;background:rgba(20,20,28,.55);touch-action:manipulation;user-select:none;-webkit-user-select:none;`);
  const slot = el("button", "position:relative;width:78px;height:58px;border:3px solid rgba(255,255,255,.55);border-radius:12px;background:rgba(0,0,0,.35);padding:0;overflow:visible;");
  slot.type = "button"; slot.setAttribute("aria-label", "슬로건 들기/내리기");
  const thumb = el("canvas", "width:56px;height:28px;display:block;margin:9px auto 0;border-radius:5px;");
  thumb.width = 224; thumb.height = 112;
  const num = el("span", "position:absolute;left:4px;top:1px;font:800 11px sans-serif;color:#fff;text-shadow:0 1px 2px #000;", SLOTS[0].key);
  const nm = el("span", "position:absolute;left:0;right:0;bottom:1px;font:700 10px sans-serif;color:#fff;text-shadow:0 1px 2px #000;", SLOTS[0].name);
  const edit = el("button", "position:absolute;right:-9px;top:-11px;width:26px;height:26px;border-radius:50%;border:2px solid #fff;background:#4d96ff;color:#fff;font:700 13px sans-serif;padding:0;line-height:1;", "✏");
  edit.type = "button"; edit.setAttribute("aria-label", "슬로건 꾸미기");
  slot.append(thumb, num, nm, edit); bar.appendChild(slot);
  /* 2번 칸: 오늘의 티켓 (오늘 티켓을 받았을 때만 나타나요, 날짜가 지나면 사라져요 — 기록은 폰의 티켓 앱에 남아요) */
  const slot2 = el("button", "position:relative;width:78px;height:58px;border:3px solid rgba(255,255,255,.55);border-radius:12px;background:rgba(0,0,0,.35);padding:0;display:none;");
  slot2.type = "button"; slot2.setAttribute("aria-label", "오늘의 티켓 들기/내리기");
  const thumb2 = el("canvas", "width:22px;height:34px;display:block;margin:4px auto 0;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.5);");
  thumb2.width = 88; thumb2.height = 140;
  slot2.append(thumb2, el("span", "position:absolute;left:4px;top:1px;font:800 11px sans-serif;color:#fff;text-shadow:0 1px 2px #000;", "2"),
    el("span", "position:absolute;left:0;right:0;bottom:1px;font:700 10px sans-serif;color:#fff;text-shadow:0 1px 2px #000;", "오늘 티켓"));
  bar.appendChild(slot2);
  document.body.appendChild(bar);
  const refreshThumb = () => draw(thumb, mine);
  const refreshSlot = () => {
    slot.style.borderColor = held ? "#ffd93d" : "rgba(255,255,255,.55)"; slot.style.background = held ? "rgba(255,217,61,.28)" : "rgba(0,0,0,.35)";
    slot2.style.borderColor = heldTk ? "#ffd93d" : "rgba(255,255,255,.55)"; slot2.style.background = heldTk ? "rgba(255,217,61,.28)" : "rgba(0,0,0,.35)";
  };
  const tkStr = () => TK_PREFIX + curTk.d + "|" + Array.from(String(curTk.name || "관객").replace(/[|\n\r\t]/g, " ")).slice(0, 12).join("");
  const publish = () => ctx.setMySlogan(held ? encode(mine) : heldTk && curTk ? tkStr() : "");
  const setHeld = (v) => { held = !!v; if (held) heldTk = false; refreshSlot(); publish(); };          /* 손에는 한 번에 하나만 들어요 */
  const setHeldTk = (v) => { heldTk = !!v && !!curTk; if (heldTk) held = false; refreshSlot(); publish(); };
  refreshThumb(); refreshSlot(); drawTkFront(thumb2);
  slot.addEventListener("click", (e) => { if (e.target === edit) return; setHeld(!held); });
  edit.addEventListener("click", (e) => { e.stopPropagation(); openEditor(); });
  slot2.addEventListener("click", () => setHeldTk(!heldTk));
  addEventListener("keydown", (e) => {
    if (!ctx.getInGame() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target && e.target.tagName; if (t === "INPUT" || t === "TEXTAREA") return;
    if (e.key === SLOTS[0].key) setHeld(!held);
    else if (e.key === "2" && curTk) setHeldTk(!heldTk);
  });
  let wasIn = false;
  setInterval(() => {                                                      /* 게임 안에서만 보이고, 나가면 내려요 */
    const inG = !!ctx.getInGame();
    bar.style.display = inG ? "flex" : "none";
    curTk = inG ? ctx.getTodayTicket() : null;                              /* 오늘 티켓이 있을 때만 2번 칸이 보여요 */
    slot2.style.display = curTk ? "block" : "none";
    if (heldTk && !curTk) { heldTk = false; refreshSlot(); publish(); }    /* 날짜가 바뀌면 손에서도 사라져요 */
    if (wasIn && !inG) { held = false; heldTk = false; refreshSlot(); }
    wasIn = inG;
  }, 400);

  /* ---------- 꾸미기 창 ---------- */
  function openEditor() {
    const work = clean(mine);
    const ov = el("div", "position:fixed;inset:0;z-index:480;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-family:sans-serif;padding:10px;box-sizing:border-box;");
    const box = el("div", "width:min(380px,100%);max-height:94vh;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#fff;border-radius:18px;padding:16px;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.5);color:#222;");
    ov.appendChild(box);
    box.appendChild(el("div", "text-align:center;font:800 17px sans-serif;margin-bottom:10px;", "🪧 슬로건 꾸미기"));
    const pv = el("canvas", "display:block;width:62%;aspect-ratio:2/1;margin:0 auto 12px;border-radius:10px;box-shadow:0 2px 8px rgba(0,0,0,.25);background:#eee;");
    pv.width = 480; pv.height = 240; box.appendChild(pv);
    const lab = (t) => el("div", "font:700 12.5px sans-serif;color:#445;margin:10px 2px 5px;", t);
    const redraw = () => { draw(pv, work); };

    box.appendChild(lab(`글 (한 줄, ${TEXT_MAX}자까지)`));
    const inp = el("input", "display:block;width:100%;box-sizing:border-box;height:44px;border:1px solid #ccd;border-radius:12px;padding:0 12px;font:16px sans-serif;background:#fff;color:#222;");
    inp.type = "text"; inp.value = work.t; inp.maxLength = TEXT_MAX; inp.placeholder = "예) 루시 사랑해요";
    inp.addEventListener("input", () => { work.t = Array.from(inp.value.replace(/[|\n\r\t]/g, " ")).slice(0, TEXT_MAX).join(""); redraw(); });
    box.appendChild(inp);

    box.appendChild(lab("배경 디자인"));
    const dRow = el("div", "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;");
    const dBtns = DESIGNS.map((name, i) => {
      const b = el("button", "position:relative;border:3px solid #dde;border-radius:10px;padding:0;background:#fff;overflow:hidden;height:46px;");
      b.type = "button";
      const c = el("canvas", "width:100%;height:100%;display:block;"); c.width = 192; c.height = 54; b.appendChild(c);
      b._c = c; b.addEventListener("click", () => { work.bg = i; paintDesigns(); redraw(); });
      dRow.appendChild(b); return b;
    });
    const paintDesigns = () => dBtns.forEach((b, i) => { draw(b._c, { ...work, bg: i, sz: 1 }, DESIGNS[i]); b.style.borderColor = i === work.bg ? "#4d96ff" : "#dde"; });
    box.appendChild(dRow);

    const colorRow = (title, key) => {
      const r = el("div", "display:flex;align-items:center;gap:10px;margin-top:10px;");
      r.appendChild(el("div", "font:700 12.5px sans-serif;color:#445;flex:1;margin-left:2px;", title));
      const sw = el("button", "width:92px;height:38px;border-radius:19px;border:3px solid #ccd;font:700 12px sans-serif;");
      sw.type = "button";
      const paint = () => { sw.style.background = work[key]; sw.style.color = lum(work[key]) > 0.55 ? "#222" : "#fff"; sw.textContent = work[key].toUpperCase(); };
      sw.addEventListener("click", () => ctx.openColorPicker(title, work[key], (hex, done) => { work[key] = hex; paint(); redraw(); if (done) paintDesigns(); }));
      paint(); r.appendChild(sw); return r;
    };
    box.appendChild(colorRow("배경색", "bc"));
    box.appendChild(colorRow("글자색", "tc"));

    box.appendChild(lab("글자 크기"));
    const rg = el("input", "width:100%;height:30px;");
    rg.type = "range"; rg.min = 1; rg.max = 5; rg.step = 1; rg.value = work.sz;
    rg.addEventListener("input", () => { work.sz = clampI(rg.value, 1, 5, 3); redraw(); });
    box.appendChild(rg);

    box.appendChild(el("div", "font:12px sans-serif;color:#667;line-height:1.5;margin:8px 2px;background:#f4f6fb;border-radius:10px;padding:8px 10px;",
      ctx.isMember() ? "💾 계정에 한 개 저장돼요. 기기를 바꿔도 그대로예요." : "게스트는 만들 수 있지만, 나갔다 오면 사라져요. 계정을 만들면 저장돼요."));
    const msg = el("div", "min-height:18px;font:600 12.5px sans-serif;color:#e5232d;margin:2px;");
    box.appendChild(msg);
    const row = el("div", "display:flex;gap:8px;");
    const mkB = (t, css, fn) => { const b = el("button", "flex:1;border:0;border-radius:13px;font:700 15px sans-serif;padding:13px 0;" + css, t); b.type = "button"; b.addEventListener("click", fn); return b; };
    row.appendChild(mkB("취소", "background:#eef1f6;color:#223;", () => ov.remove()));
    row.appendChild(mkB("저장", "background:#4d96ff;color:#fff;", () => {
      const s = clean(work);
      if (!s.t) { msg.textContent = "글을 입력해 주세요"; return; }
      if (ctx.hasBad(s.t) || ctx.LINK_RE.test(s.t)) { msg.textContent = "사용할 수 없는 표현이 들어 있어요"; return; }
      mine = s; saveMine(); refreshThumb(); ov.remove();
      if (held) publish();
      else { setHeld(true); }
      toast(ctx.isMember() ? "슬로건을 저장했어요" : "슬로건을 만들었어요 (게스트는 나가면 사라져요)");
    }));
    box.appendChild(row);
    document.body.appendChild(ov);
    paintDesigns(); redraw();
  }
}
