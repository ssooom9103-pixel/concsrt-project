/* ============================================================
   카메라 + 사진첩 (photo.js)
   - 화면 왼쪽 📷 버튼을 누르면 진짜 카메라 앱처럼 '카메라 화면'이 열려요
     · 뷰파인더에는 지금 보이는 3D 장면이 실시간으로 나와요 (화면을 끌어서 돌려 볼 수 있고, 조이스틱도 그대로 써요)
     · 아래에서 필터 / 프레임 / 비율을 고르고, 배율(.5 · 1× · 2 · 4)을 바꿀 수 있어요
     · 가운데 큰 동그라미를 누르면 찍혀서 사진첩에 저장돼요
   - 사진은 이 기기(IndexedDB)에만 저장돼요. 서버에는 올라가지 않아요
   - 사진첩에서 '폰에 저장'을 누르면 공유창이 떠요 → '이미지 저장'
   - 참고: 유튜브 영상은 3D 장면 뒤에 따로 깔린 화면이라 사진에는 어둡게 나와요 (카메라 화면에서도 같이 어둡게 보여요)
   ============================================================ */
const DB_NAME = "lucy_photos_v1", STORE = "p";
const MAX_PHOTOS = 100;
const MAX_SIDE = 1600;                       /* 사진 긴 변 최대 픽셀 (용량 때문에) */
const KEY = "camSet_v1";
const KST = 9 * 3600 * 1000;
const HOLE_COLOR = 0x0c0c12;                 /* 카메라 켜진 동안 영상 자리에 깔리는 색 */

/* ---- 필터: 밝기 b / 대비 c / 채도 s / 세피아 sep / 흑백 gray / 색조 hue(도) / 비네팅 vig / 뽀얀 막 fade ---- */
const FILTERS = [
  { n: "원본" },
  { n: "따뜻하게", b: 1.04, c: 1.04, s: 1.15, sep: 0.22, hue: -6, vig: 0.12 },
  { n: "차갑게", b: 1.02, c: 1.06, s: 1.05, hue: 14 },
  { n: "흑백", gray: 1, c: 1.18, vig: 0.18 },
  { n: "세피아", sep: 0.85, c: 1.05 },
  { n: "비비드", s: 1.65, c: 1.12 },
  { n: "필름", sep: 0.18, c: 1.1, s: 0.92, vig: 0.38, fade: 0.05 },
  { n: "몽환", b: 1.08, c: 0.88, s: 1.2, fade: 0.14 },
  { n: "레트로", sep: 0.35, c: 0.95, s: 0.8, hue: -12, fade: 0.1, vig: 0.25 },
  { n: "야간", b: 0.92, c: 1.25, s: 1.5, hue: 18, vig: 0.45 },
];
const FRAMES = [
  { k: "none", n: "없음" }, { k: "pol", n: "폴라로이드" }, { k: "blk", n: "블랙" },
  { k: "film", n: "필름" }, { k: "round", n: "둥근 틀" }, { k: "date", n: "날짜 도장" },
];
const RATIOS = [
  { n: "전체", r: 0 }, { n: "3:4", r: 3 / 4 }, { n: "4:3", r: 4 / 3 }, { n: "1:1", r: 1 }, { n: "9:16", r: 9 / 16 },
];
const ZOOMS = [0.5, 1, 2, 4];

const cssFilter = (f) => {
  const p = [];
  if (f.b && f.b !== 1) p.push(`brightness(${f.b})`);
  if (f.c && f.c !== 1) p.push(`contrast(${f.c})`);
  if (f.s && f.s !== 1) p.push(`saturate(${f.s})`);
  if (f.sep) p.push(`sepia(${f.sep})`);
  if (f.gray) p.push(`grayscale(${f.gray})`);
  if (f.hue) p.push(`hue-rotate(${f.hue}deg)`);
  return p.length ? p.join(" ") : "none";
};
/* 같은 필터를 사진 픽셀에 직접 적용 (사파리는 캔버스 filter를 못 써서 직접 계산) */
function applyFilter(cv, f) {
  if (!f || (!f.b && !f.c && !f.s && !f.sep && !f.gray && !f.hue)) return;
  const c = cv.getContext("2d"), img = c.getImageData(0, 0, cv.width, cv.height), d = img.data;
  const mul = (A, B) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]));
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const s = f.s == null ? 1 : f.s;
  if (s !== 1) M = mul([0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s], M);
  if (f.sep) { const i = 1 - f.sep; M = mul([0.393 + 0.607 * i, 0.769 - 0.769 * i, 0.189 - 0.189 * i, 0.349 - 0.349 * i, 0.686 + 0.314 * i, 0.168 - 0.168 * i, 0.272 - 0.272 * i, 0.534 - 0.534 * i, 0.131 + 0.869 * i], M); }
  if (f.gray) { const i = 1 - f.gray; M = mul([0.2126 + 0.7874 * i, 0.7152 - 0.7152 * i, 0.0722 - 0.0722 * i, 0.2126 - 0.2126 * i, 0.7152 + 0.2848 * i, 0.0722 - 0.0722 * i, 0.2126 - 0.2126 * i, 0.7152 - 0.7152 * i, 0.0722 + 0.9278 * i], M); }
  if (f.hue) { const r = f.hue * Math.PI / 180, a = Math.cos(r), b = Math.sin(r);
    M = mul([0.213 + a * 0.787 - b * 0.213, 0.715 - a * 0.715 - b * 0.715, 0.072 - a * 0.072 + b * 0.928, 0.213 - a * 0.213 + b * 0.143, 0.715 + a * 0.285 + b * 0.14, 0.072 - a * 0.072 - b * 0.283, 0.213 - a * 0.213 - b * 0.787, 0.715 - a * 0.715 + b * 0.715, 0.072 + a * 0.928 + b * 0.072], M); }
  const bc = f.b || 1, ct = f.c == null ? 1 : f.c, k = bc * ct, o = 0.5 * (1 - ct) * 255;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * k + o, g = d[i + 1] * k + o, b = d[i + 2] * k + o;
    r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
    const R = M[0] * r + M[1] * g + M[2] * b, G = M[3] * r + M[4] * g + M[5] * b, B = M[6] * r + M[7] * g + M[8] * b;
    d[i] = R < 0 ? 0 : R > 255 ? 255 : R; d[i + 1] = G < 0 ? 0 : G > 255 ? 255 : G; d[i + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
  }
  c.putImageData(img, 0, 0);
}
function rrPath(c, x, y, w, h, r) {
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
/* 비네팅 + 뽀얀 막 + 프레임 (미리보기와 실제 사진에 똑같이 그려요) */
function drawFx(c, w, h, f, frame, name, stampText) {
  const u = Math.min(w, h);
  if (f.vig) {
    const g = c.createRadialGradient(w / 2, h / 2, u * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${f.vig * 1.6})`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }
  if (f.fade) { c.fillStyle = `rgba(255,255,255,${f.fade})`; c.fillRect(0, 0, w, h); }
  if (frame === "pol" || frame === "blk") {
    const pol = frame === "pol", side = u * 0.05, bot = u * 0.22;
    c.fillStyle = pol ? "#fffdf8" : "#121214";
    c.fillRect(0, 0, w, side); c.fillRect(0, h - bot, w, bot); c.fillRect(0, 0, side, h); c.fillRect(w - side, 0, side, h);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = pol ? "#333" : "#eee"; c.font = `bold ${u * 0.045}px sans-serif`; c.fillText(name, w / 2, h - bot * 0.62);
    c.fillStyle = "#999"; c.font = `${u * 0.03}px sans-serif`; c.fillText(stampText.full, w / 2, h - bot * 0.3);
  } else if (frame === "film") {
    const sw = u * 0.09;
    c.fillStyle = "#0d0d0d"; c.fillRect(0, 0, sw, h); c.fillRect(w - sw, 0, sw, h);
    const hh = sw * 0.5, gap = sw * 1.05;
    c.fillStyle = "#f4efe3"; c.beginPath();
    for (let y = gap * 0.4; y < h; y += gap) { rrPath(c, sw * 0.25, y, sw * 0.5, hh, hh * 0.25); rrPath(c, w - sw * 0.75, y, sw * 0.5, hh, hh * 0.25); }
    c.fill();
    c.fillStyle = "#ffb84d"; c.font = `bold ${u * 0.03}px monospace`; c.textAlign = "right"; c.textBaseline = "bottom";
    c.fillText(stampText.short, w - sw - u * 0.02, h - u * 0.02);
  } else if (frame === "round") {
    const m = u * 0.04;
    c.fillStyle = "#fffdf8"; c.beginPath(); c.rect(0, 0, w, h); rrPath(c, m, m, w - 2 * m, h - 2 * m, u * 0.08); c.fill("evenodd");
  } else if (frame === "date") {
    c.fillStyle = "#ff9a1f"; c.font = `bold ${u * 0.045}px monospace`; c.textAlign = "right"; c.textBaseline = "bottom";
    c.shadowColor = "rgba(255,120,0,.7)"; c.shadowBlur = u * 0.012;
    c.fillText(stampText.short, w - u * 0.04, h - u * 0.035); c.shadowBlur = 0;
  }
}


/* 하늘 배경: 3D 화면은 투명이라 뒤의 페이지(html) 하늘 그라데이션이 비쳐 보여요 → 사진에도 똑같이 칠해요 */
function paintSky(c, W, H) {
  let done = false;
  try {
    const cs = getComputedStyle(document.documentElement);
    let bg = cs.backgroundImage;
    if (!bg || bg === "none") bg = getComputedStyle(document.body).backgroundImage;
    const m = bg && bg.match(/linear-gradient\((.*)\)\s*$/);
    if (m) {
      const parts = []; let depth = 0, cur = "";
      for (const ch of m[1]) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && !depth) { parts.push(cur.trim()); cur = ""; } else cur += ch; }
      parts.push(cur.trim());
      let ang = 180;
      if (/^(to |-?[\d.]+deg)/.test(parts[0])) {
        const d = parts.shift();
        if (/deg$/.test(d)) ang = parseFloat(d);
        else ang = { "to bottom": 180, "to top": 0, "to right": 90, "to left": 270 }[d] ?? 180;
      }
      const a = ang * Math.PI / 180, L = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a));
      const dx = Math.sin(a) * L / 2, dy = -Math.cos(a) * L / 2;
      const g = c.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
      parts.forEach((p, i) => {
        const mm = p.match(/^(.*?)(?:\s+([\d.]+)%)?$/);
        g.addColorStop(mm[2] != null ? Math.min(1, parseFloat(mm[2]) / 100) : (parts.length > 1 ? i / (parts.length - 1) : 0), mm[1]);
      });
      c.fillStyle = g; c.fillRect(0, 0, W, H); done = true;
    }
  } catch (e) {}
  if (!done) { c.fillStyle = "#9ec9ff"; c.fillRect(0, 0, W, H); }
}

export function init(ctx) {
  const { THREE, renderer, scene, camera, PH, toast } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const pad2 = (n) => String(n).padStart(2, "0");
  const stampOf = (t) => { const d = new Date(t + KST), y = d.getUTCFullYear(), mo = pad2(d.getUTCMonth() + 1), da = pad2(d.getUTCDate());
    return { full: `${y}.${mo}.${da} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`, short: `'${String(y).slice(2)} ${mo} ${da}` }; };
  const stamp = (t) => stampOf(t).full;

  /* 선택한 설정 기억 */
  const set = { f: 0, fr: 1, r: 1, g: true };
  try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  set.f = Math.max(0, Math.min(FILTERS.length - 1, set.f | 0)); set.fr = Math.max(0, Math.min(FRAMES.length - 1, set.fr | 0)); set.r = Math.max(0, Math.min(RATIOS.length - 1, set.r | 0));
  const saveSet = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {} };

  /* ---------------- 저장소 (IndexedDB, 안 되면 임시 메모리) ---------------- */
  let dbp = null, memOnly = false; const mem = [];
  const openDB = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE, { keyPath: "id" }); };
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => {
    const d = await openDB();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  async function listPhotos() {
    if (!memOnly) { try { return (await tx("readonly", (s) => s.getAll())).sort((a, b) => b.t - a.t); } catch (e) { memOnly = true; } }
    return mem.slice().sort((a, b) => b.t - a.t);
  }
  async function addPhoto(rec) {
    if (!memOnly) { try { await tx("readwrite", (s) => s.put(rec)); return true; } catch (e) { memOnly = true; } }
    mem.push(rec); return false;
  }
  async function delPhoto(id) {
    if (!memOnly) { try { await tx("readwrite", (s) => s.delete(id)); return; } catch (e) { memOnly = true; } }
    const i = mem.findIndex((r) => r.id === id); if (i >= 0) mem.splice(i, 1);
  }

  /* ---------------- 폰에 저장 (공유창 → 이미지 저장) ---------------- */
  function downloadFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("사진을 내려받았어요 (파일 앱을 확인해 주세요)");
  }
  function saveToPhone(rec) {
    const name = `concert_${stamp(rec.t).replace(/[ :.]/g, "")}.jpg`;
    const file = new File([rec.blob], name, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch((e) => { if (!e || e.name !== "AbortError") downloadFile(rec.blob, name); });
      return;
    }
    downloadFile(rec.blob, name);
  }

  /* ---------------- 카메라 화면 ---------------- */
  const camBtn = el("button", "position:fixed;left:14px;top:174px;width:48px;height:48px;border-radius:15px;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:24px;z-index:40;display:none;", "📷");
  camBtn.type = "button"; camBtn.setAttribute("aria-label", "카메라");
  document.body.appendChild(camBtn);
  setInterval(() => { camBtn.style.display = ctx.getInGame() && !cam ? "block" : "none"; if (cam && !ctx.getInGame()) closeCam(); }, 400);
  camBtn.addEventListener("click", () => openCam());

  let cam = null;                              /* 열려 있는 카메라 화면 */
  const YEL = "#ffd93d";

  async function openCam() {
    if (cam) return;
    const root = el("div", "position:fixed;inset:0;z-index:350;pointer-events:none;font-family:sans-serif;color:#fff;");
    const masks = [0, 1, 2, 3].map(() => root.appendChild(el("div", "position:absolute;background:#000;pointer-events:auto;")));   /* 위·아래·왼·오른쪽 검은 띠 */
    const win = root.appendChild(el("div", "position:absolute;overflow:hidden;pointer-events:none;"));
    const vf = win.appendChild(el("canvas", "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"));
    const fx = win.appendChild(el("canvas", "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"));
    const grid = win.appendChild(el("div", "position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35));background-size:100% 1px,100% 1px,1px 100%,1px 100%;background-repeat:no-repeat;background-position:0 33.33%,0 66.66%,33.33% 0,66.66% 0;"));
    /* 위 버튼 */
    const mkTop = (txt, css) => { const b = el("button", "position:absolute;top:12px;width:42px;height:42px;border:0;border-radius:21px;background:rgba(30,30,32,.72);color:#fff;font:700 18px sans-serif;pointer-events:auto;" + css, txt); b.type = "button"; root.appendChild(b); return b; };
    const closeB = mkTop("✕", "left:12px;");
    const gridB = mkTop("▦", "right:12px;");
    /* 배율 */
    const zoomRow = root.appendChild(el("div", "position:absolute;display:flex;gap:6px;pointer-events:auto;background:rgba(0,0,0,.35);border-radius:22px;padding:4px;"));
    let zoom = 1;
    const zBtns = ZOOMS.map((z) => { const b = el("button", "min-width:40px;height:36px;border:0;border-radius:18px;background:transparent;color:#fff;font:700 14px sans-serif;", z === 0.5 ? ".5" : String(z)); b.type = "button"; b.addEventListener("click", () => { zoom = z; applyZoom(); }); zoomRow.appendChild(b); return b; });
    /* 아래(또는 오른쪽) 조작 패널 */
    const panel = root.appendChild(el("div", "position:absolute;background:#000;pointer-events:auto;display:flex;flex-direction:column;gap:10px;padding:12px 14px;box-sizing:border-box;"));
    const tabs = panel.appendChild(el("div", "display:flex;gap:6px;justify-content:center;flex:none;"));
    const chips = panel.appendChild(el("div", "flex:none;display:flex;gap:8px;overflow:auto;-webkit-overflow-scrolling:touch;padding:2px;"));
    const shutRow = panel.appendChild(el("div", "flex:none;display:flex;align-items:center;justify-content:space-around;margin-top:auto;"));
    const thumb = el("button", "width:52px;height:52px;border-radius:26px;border:2px solid #444;background:#222 center/cover no-repeat;padding:0;color:#aaa;font:700 20px sans-serif;", "");
    const shut = el("button", "width:72px;height:72px;border-radius:36px;border:4px solid #bbb;background:#fff;padding:0;box-shadow:0 0 0 2px #000 inset;");
    const flipB = el("button", "width:52px;height:52px;border-radius:26px;border:0;background:#1c1c1e;color:#fff;font:700 22px sans-serif;", "🔄");
    thumb.type = shut.type = flipB.type = "button"; thumb.setAttribute("aria-label", "사진첩"); shut.setAttribute("aria-label", "찰칵"); flipB.setAttribute("aria-label", "시점 바꾸기");
    shutRow.append(thumb, shut, flipB);
    const flash = root.appendChild(el("div", "position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;"));
    document.body.appendChild(root);

    let tab = "f", win_ = { x: 0, y: 0, w: 100, h: 100 }, dead = false, raf = 0;
    /* 영상 자리(구멍)를 어두운 면으로 막아요: 뷰파인더와 사진에서 하늘이 비치지 않게 */
    const holeMesh = scene.children.find((o) => o.material && o.material.transparent && o.material.blending === THREE.NoBlending);
    const holeOld = holeMesh ? { o: holeMesh.material.opacity, c: holeMesh.material.color.getHex() } : null;
    if (holeMesh) { holeMesh.material.opacity = 1; holeMesh.material.color.setHex(HOLE_COLOR); }
    cam = { root, close: () => { dead = true; cancelAnimationFrame(raf); root.remove(); camera.zoom = 1; camera.updateProjectionMatrix(); if (holeMesh) { holeMesh.material.opacity = holeOld.o; holeMesh.material.color.setHex(holeOld.c); } cam = null; } };

    const applyZoom = () => {
      camera.zoom = zoom; camera.updateProjectionMatrix();
      zBtns.forEach((b, i) => { const on = ZOOMS[i] === zoom; b.style.background = on ? "rgba(60,60,62,.9)" : "transparent"; b.style.color = on ? YEL : "#fff"; });
    };
    const myName = () => ctx.getMyName() || "관객";

    /* 배치: 세로 화면이면 패널이 아래, 가로 화면이면 오른쪽 */
    const layout = () => {
      const iw = innerWidth, ih = innerHeight, port = iw < ih;
      const pw = port ? iw : Math.min(230, Math.round(iw * 0.26)), ph = port ? 232 : ih;
      const av = port ? { x: 0, y: 0, w: iw, h: ih - ph } : { x: 0, y: 0, w: iw - pw, h: ih };
      const r = RATIOS[set.r].r;
      let w = av.w, h = av.h;
      if (r) { w = Math.min(av.w, av.h * r); h = w / r; }
      w = Math.round(w); h = Math.round(h);
      const x = Math.round(av.x + (av.w - w) / 2), y = Math.round(av.y + (av.h - h) / 2);
      win_ = { x, y, w, h };
      Object.assign(win.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
      const sm = (m, l, t, ww, hh) => Object.assign(m.style, { left: l + "px", top: t + "px", width: Math.max(0, ww) + "px", height: Math.max(0, hh) + "px" });
      sm(masks[0], 0, 0, iw, y); sm(masks[1], 0, y + h, iw, ih - y - h); sm(masks[2], 0, y, x, h); sm(masks[3], x + w, y, iw - x - w, h);
      Object.assign(panel.style, { left: port ? "0px" : (iw - pw) + "px", top: port ? (ih - ph) + "px" : "0px", width: pw + "px", height: ph + "px", overflowY: "auto" });
      chips.style.flexWrap = port ? "nowrap" : "wrap"; chips.style.overflowX = port ? "auto" : "hidden";
      zoomRow.style.left = Math.round(x + w / 2) + "px"; zoomRow.style.transform = "translateX(-50%)"; zoomRow.style.top = (y + 9) + "px";
      closeB.style.top = (y + 12) + "px"; closeB.style.left = (x + 12) + "px"; gridB.style.top = (y + 12) + "px"; gridB.style.right = (iw - x - w + 12) + "px";
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      vf.width = Math.round(w * dpr); vf.height = Math.round(h * dpr);
      fx.width = Math.round(w * 2); fx.height = Math.round(h * 2);
      redrawFx();
    };
    const redrawFx = () => {
      const c = fx.getContext("2d"); c.clearRect(0, 0, fx.width, fx.height);
      drawFx(c, fx.width, fx.height, FILTERS[set.f], FRAMES[set.fr].k, myName(), stampOf(ctx.serverNow()));
      vf.style.filter = cssFilter(FILTERS[set.f]);
    };

    /* 위쪽 탭 + 칩 */
    const TABS = [["f", "필터"], ["fr", "프레임"], ["r", "비율"]];
    const tabBtns = TABS.map(([k, n]) => { const b = el("button", "border:0;border-radius:15px;padding:7px 14px;background:#1c1c1e;color:#fff;font:700 13px sans-serif;", n); b.type = "button"; b.addEventListener("click", () => { tab = k; renderChips(); }); tabs.appendChild(b); return b; });
    const renderChips = () => {
      tabBtns.forEach((b, i) => { const on = TABS[i][0] === tab; b.style.background = on ? "#3a3a3c" : "#1c1c1e"; b.style.color = on ? YEL : "#fff"; });
      chips.textContent = "";
      const list = tab === "f" ? FILTERS : tab === "fr" ? FRAMES : RATIOS;
      const cur = tab === "f" ? set.f : tab === "fr" ? set.fr : set.r;
      list.forEach((it, i) => {
        const b = el("button", `flex:none;border:2px solid ${i === cur ? YEL : "#333"};border-radius:12px;background:#1c1c1e;color:${i === cur ? YEL : "#ddd"};font:700 12.5px sans-serif;padding:8px 11px;`, it.n);
        b.type = "button";
        b.addEventListener("click", () => {
          if (tab === "f") set.f = i; else if (tab === "fr") set.fr = i; else set.r = i;
          saveSet(); renderChips(); if (tab === "r") layout(); else redrawFx();
        });
        chips.appendChild(b);
      });
    };
    gridB.addEventListener("click", () => { set.g = !set.g; saveSet(); grid.style.display = set.g ? "block" : "none"; });
    grid.style.display = set.g ? "block" : "none";
    closeB.addEventListener("click", () => cam && cam.close());
    flipB.addEventListener("click", () => { const b = document.getElementById("viewBtn"); if (b) b.click(); });
    addEventListener("resize", onResize);
    function onResize() { if (dead) { removeEventListener("resize", onResize); return; } layout(); }
    const oc = cam.close; cam.close = () => { removeEventListener("resize", onResize); oc(); };

    /* 실시간 뷰파인더: 게임 화면을 잘라서 복사 */
    const srcRect = () => {
      const src = renderer.domElement, r = src.getBoundingClientRect();
      const kx = src.width / (r.width || innerWidth), ky = src.height / (r.height || innerHeight);
      return { src, sx: (win_.x - r.left) * kx, sy: (win_.y - r.top) * ky, sw: win_.w * kx, sh: win_.h * ky };
    };
    const drawView = (c, W, H) => {
      renderer.render(scene, camera);                          /* 바로 지금 장면을 다시 그린 뒤 복사해야 화면이 비지 않아요 */
      const { src, sx, sy, sw, sh } = srcRect();
      c.save(); c.scale(W / win_.w, H / win_.h); c.translate(-win_.x, -win_.y);
      paintSky(c, innerWidth, innerHeight);
      c.restore();
      c.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
    };
    let lastT = 0;
    const loop = (t) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      if (t - lastT < 40) return;                              /* 초당 약 24번만 */
      lastT = t;
      try { drawView(vf.getContext("2d"), vf.width, vf.height); } catch (e) {}
    };

    /* 찍기 */
    let shooting = false;
    shut.addEventListener("click", async () => {
      if (shooting) return; shooting = true;
      try {
        const list = await listPhotos();
        if (list.length >= MAX_PHOTOS) { toast(`사진첩이 가득 찼어요 (${MAX_PHOTOS}장). 사진첩에서 지운 뒤 찍어 주세요`); shooting = false; return; }
        const { sw, sh } = srcRect();
        const k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
        const W = Math.round(sw * k), H = Math.round(sh * k);
        const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
        const c = cv.getContext("2d");
        drawView(c, W, H);                                     /* 지금 이 순간 장면을 다시 그려서 복사 */
        applyFilter(cv, FILTERS[set.f]);
        const now = ctx.serverNow();
        drawFx(c, W, H, FILTERS[set.f], FRAMES[set.fr].k, myName(), stampOf(now));
        const blob = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.88));
        if (!blob) throw new Error("no blob");
        const rec = { id: now + "_" + Math.random().toString(36).slice(2, 6), t: now, blob };
        flash.style.transition = "none"; flash.style.opacity = "0.85";
        requestAnimationFrame(() => { flash.style.transition = "opacity .35s"; flash.style.opacity = "0"; });
        const persisted = await addPhoto(rec);
        setThumb(rec);
        toast(persisted ? "사진첩에 저장했어요" : "임시로만 보관돼요. 사진첩에서 ‘폰에 저장’을 눌러 주세요");
        if (ctx.getPhoneView() === "pg") renderAlbum();
      } catch (e) { console.log("사진 오류", e); toast("사진을 찍지 못했어요"); }
      shooting = false;
    });
    let thumbUrl = "", lastId = null;
    const setThumb = (rec) => {
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
      if (!rec) { thumbUrl = ""; thumb.style.backgroundImage = ""; thumb.textContent = "🖼"; lastId = null; return; }
      thumbUrl = URL.createObjectURL(rec.blob); lastId = rec.id; thumb.textContent = "";
      thumb.style.backgroundImage = `url(${thumbUrl})`;
    };
    thumb.addEventListener("click", () => { pendingDetail = lastId; cam && cam.close(); ctx.openPhone(); ctx.showView("pg"); });
    const closeOrig = cam.close; cam.close = () => { if (thumbUrl) URL.revokeObjectURL(thumbUrl); closeOrig(); };

    layout(); renderChips(); applyZoom();
    raf = requestAnimationFrame(loop);
    listPhotos().then((l) => setThumb(l[0] || null));
  }
  function closeCam() { if (cam) cam.close(); }

  /* ---------------- 사진첩 앱 ---------------- */
  const view = PH.pg;
  let detail = null, pendingDetail = null, urls = [], armed = 0;
  const head = el("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = el("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button";
  back.addEventListener("click", () => { if (detail) { detail = null; renderAlbum(); } else ctx.showView("home"); });
  const title = el("div", "font:700 14px sans-serif;color:#222;flex:1;", "사진첩");
  head.append(back, title);
  const body = el("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px;min-height:0;");
  view.append(head, body);
  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  const mkUrl = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };

  async function renderAlbum() {
    const list = await listPhotos();
    if (ctx.getPhoneView() !== "pg") return;
    freeUrls(); body.textContent = "";
    title.textContent = detail ? "사진" : `사진첩 (${list.length}/${MAX_PHOTOS})`;
    if (detail) {
      const rec = list.find((r) => r.id === detail);
      if (!rec) { detail = null; return renderAlbum(); }
      const im = el("img", "display:block;width:100%;border-radius:10px;box-shadow:0 3px 10px rgba(0,0,0,.25);"); im.src = mkUrl(rec.blob);
      body.appendChild(im);
      body.appendChild(el("div", "text-align:center;font:600 12px sans-serif;color:#889;margin:8px 0;", stamp(rec.t)));
      const row = el("div", "display:flex;gap:8px;");
      const bs = el("button", "flex:1.4;border:0;border-radius:12px;background:#4d96ff;color:#fff;font:700 13px sans-serif;padding:10px 0;", "폰에 저장");
      const bd = el("button", "flex:1;border:0;border-radius:12px;background:#ffe3e3;color:#c22;font:700 13px sans-serif;padding:10px 0;", "삭제");
      bs.type = bd.type = "button";
      bs.addEventListener("click", () => saveToPhone(rec));
      bd.addEventListener("click", async () => {
        if (!armed) { armed = 1; bd.textContent = "한 번 더"; setTimeout(() => { armed = 0; bd.textContent = "삭제"; }, 3000); return; }
        armed = 0; await delPhoto(rec.id); detail = null; toast("사진을 지웠어요"); renderAlbum();
      });
      row.append(bs, bd); body.appendChild(row);
      body.appendChild(el("div", "text-align:center;font:600 11px sans-serif;color:#99a;margin-top:10px;line-height:1.5;", "‘폰에 저장’을 누르면 나오는 창에서 ‘이미지 저장’을 누르면 사진 앱에 들어가요"));
      return;
    }
    if (!list.length) {
      body.appendChild(el("div", "text-align:center;color:#99a;font:600 13px sans-serif;margin-top:34px;line-height:1.6;white-space:pre-line;", "아직 사진이 없어요\n게임 화면 왼쪽의 📷 버튼으로 찍어 보세요"));
      return;
    }
    const grid = el("div", "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;");
    list.forEach((rec) => {
      const b = el("button", "border:0;padding:0;background:#dde;border-radius:8px;overflow:hidden;aspect-ratio:1/1;");
      b.type = "button";
      const im = el("img", "width:100%;height:100%;object-fit:cover;display:block;"); im.src = mkUrl(rec.blob);
      b.appendChild(im);
      b.addEventListener("click", () => { detail = rec.id; renderAlbum(); });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    body.appendChild(el("div", "text-align:center;font:600 11px sans-serif;color:#99a;margin:12px 0 4px;", "사진은 이 기기에만 저장돼요 (서버에는 올라가지 않아요)"));
  }
  ctx.EXT.onView.pg = () => { detail = pendingDetail; pendingDetail = null; renderAlbum(); };
}
