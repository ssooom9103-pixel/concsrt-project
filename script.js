import * as THREE from "https://esm.sh/three@0.160.0";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase, ref, set, onValue, onDisconnect, remove,
  runTransaction, serverTimestamp, push, query, limitToLast, onChildAdded,
  get, orderByChild, endAt, limitToFirst
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

/* ============ 1. 설정 ============ */
const firebaseConfig = {
  apiKey: "AIzaSyArv_07-3kHI0EXRWZ3kWNWfUxMonwi6-M",
  authDomain: "lucy-concert-play-project.firebaseapp.com",
  databaseURL: "https://lucy-concert-play-project-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "lucy-concert-play-project",
  storageBucket: "lucy-concert-play-project.firebasestorage.app",
  messagingSenderId: "373254483778",
  appId: "1:373254483778:web:55794f78f77ce62e5c22db"
};
const VIDEO_ID = "2-P-NIiLiQc";
const ROOM = "main";
const SHOW_DEBUG = true;
const SHOW_BAND_DUMMY = true;
const BAND = [
  { x: -3.9, color: 0xffffff }, { x: -1.3, color: 0xffffff },
  { x: 1.3, color: 0xffffff }, { x: 3.9, color: 0xffffff },
];
const WALK_SPEED = 0.10, RUN_SPEED = 0.20;   /* 1프레임(60fps)당 m */

/* ============ 2. 공연장 치수 (1칸 = 1m, 실제 비율 기준) ============ */
/* 실제: 건축면적 14,016㎡(지름 약 134m), 지상3층·지하1층, 좌석 14,594석. 높이·무대 크기는 사진으로 추정한 값 */
/* 높이 기준: 0m = 건물 밖 땅 = 입구 = 복도. 스탠딩 바닥과 2층 객석은 땅보다 아래에 있어요 */
const LOW = { r0: 32, rows: 15, depth: 0.8, rise: 0.41 };        /* 2층 객석 (스탠딩 바닥에서 복도까지 올라감) */
const FLOOR_Y = -LOW.rows * LOW.rise;                            /* 스탠딩 바닥 높이 (약 -6.15m) */
const R_FLOOR = LOW.r0;                                          /* 스탠딩 바닥 반지름 */
const LOW_END = LOW.r0 + LOW.rows * LOW.depth;                   /* 2층 끝 = 복도 시작 (44m) */
const UP = { r0: 50, rows: 13, depth: 0.85, rise: 0.5 };         /* 3층 객석 (복도에서 위로 올라감) */
const UP_END = UP.r0 + UP.rows * UP.depth, UP_TOP = UP.rows * UP.rise;
const R_WALL = 62, WALL_H = 20, DOME_H = 10;
const GATE = 0.1, STEP_UP = 0.6, R_MAX = 140;
const MAIN = { cx: 0, cz: -30, hw: 21, hd: 6, top: FLOOR_Y + 1.6 };      /* 메인 무대 42m x 12m, 높이 1.6m */
const RUNWAY = { cx: 0, cz: -8, hw: 3.5, hd: 16, top: FLOOR_Y + 1.5 };   /* 돌출무대(런웨이) 7m x 32m */
const TBAR = { cx: 0, cz: 11.5, hw: 12, hd: 3.5, top: FLOOR_Y + 1.5 };   /* 끝 무대(T) 24m x 7m */
const PLATFORMS = [MAIN, RUNWAY, TBAR];
const SCREEN_W = 30, SCREEN_H = SCREEN_W * 9 / 16;
const SCREEN_POS = [0, MAIN.top + 0.6 + SCREEN_H / 2, MAIN.cz - MAIN.hd - 0.3];
const VID_PX_W = 960, VID_PX_H = 540;

const $ = (id) => document.getElementById(id);
const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const hexOf = (s, d) => new THREE.Color(s || d).getHex();
function toast(msg) {
  const d = document.createElement("div");
  d.textContent = msg;
  d.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:60;background:rgba(0,0,0,.78);color:#fff;font:600 14px sans-serif;padding:8px 14px;border-radius:10px;";
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 3500);
}

/* ============ 3. Firebase (익명 로그인) ============ */
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
let timeOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (s) => { timeOffset = s.val() || 0; });
const serverNow = () => Date.now() + timeOffset;
const videoRef = ref(db, `rooms/${ROOM}/video`);
const playersRef = ref(db, `rooms/${ROOM}/players`);
let myId = null, myRef = null;
/* 계정: 로그인한 사람은 서버에 저장된 폰 속 정보를 먼저 불러와요 (아래 코드들이 읽기 전에) */
const ACCT_KEYS = [["tk", "tickets_v1"], ["nick", "nick_v1"], ["st", "status_v1"], ["cust", "lucyCust2"], ["fx", "fxq_v1"], ["cam", "camSet_v1"], ["rc", "colorRecent_v1"]];
try { await auth.authStateReady(); } catch (e) {}
if (auth.currentUser && !auth.currentUser.isAnonymous) {
  try {
    const snap = await Promise.race([get(ref(db, `users/${auth.currentUser.uid}/data`)), new Promise((r) => setTimeout(() => r(null), 5000))]);
    const d = snap && snap.val ? snap.val() : null;
    if (d) for (const [k, key] of ACCT_KEYS) { if (typeof d[k] === "string") { try { localStorage.setItem(key, d[k]); } catch (e) {} } }
  } catch (e) { console.log("계정 정보 불러오기 실패", e); }
}
let gateResolve = null, gateShown = false;
const gatePromise = new Promise((r) => { gateResolve = r; });
const needGate = () => !(auth.currentUser && !auth.currentUser.isAnonymous);
const ready = (async () => {
  if (needGate()) await gatePromise;                            /* 시작 화면에서 '게스트로 시작'을 눌러야 익명 로그인해요 */
  const user = auth.currentUser || (await signInAnonymously(auth)).user;
  myId = user.uid;
  myRef = ref(db, `rooms/${ROOM}/players/${myId}`);
})();
ready.catch(() => {});
/* 운영자 명단: Firebase 데이터 admins/<uid> = true (콘솔에서만 쓸 수 있어요) */
const ADMINS = new Set(); let isAdmin = false;
ready.then(() => {
  onValue(ref(db, "admins"), (s) => {
    ADMINS.clear(); const v = s.val() || {};
    for (const k of Object.keys(v)) if (v[k] === true) ADMINS.add(k);
    isAdmin = ADMINS.has(myId);
    for (const id of Object.keys(remotes)) { scene.remove(remotes[id].g); delete remotes[id]; }   /* 이름표(운영자 표시)를 다시 만들어요 */
    try { applyPlayers(lastPlayers); } catch (e) {}
    for (const f of EXT.onAdmin) { try { f(); } catch (e) {} }
  }, () => {});
}).catch(() => {});

/* ============ 4. Three.js 기본 ============ */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 0);
const canvas = renderer.domElement;
canvas.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:1;touch-action:none;";
document.body.appendChild(canvas);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 700);
camera.rotation.order = "YXZ";

/* 영상 레이어 (WebGL 뒤) */
const layer = document.createElement("div");
layer.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:0;overflow:hidden;pointer-events:none;";
document.body.appendChild(layer);
const videoBox = document.createElement("div");
videoBox.style.cssText =
  `position:absolute;left:0;top:0;width:${VID_PX_W}px;height:${VID_PX_H}px;background:#000;` +
  "transform-origin:0 0;overflow:hidden;visibility:hidden;";
const holder = document.createElement("div");
holder.style.cssText = `position:absolute;left:0;top:0;width:${VID_PX_W}px;height:${VID_PX_H}px;`;
const ytDiv = document.createElement("div");
ytDiv.id = "ytplayer";
holder.appendChild(ytDiv);
videoBox.appendChild(holder);
layer.appendChild(videoBox);

function mat(c) { return new THREE.MeshBasicMaterial({ color: c }); }
function box(cx, cy, cz, w, h, d, c) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(cx, cy, cz); scene.add(m); return m;
}

/* 바닥 (실내는 어둡게) */
{
  const g1 = new THREE.Mesh(new THREE.RingGeometry(R_WALL - 0.1, 380, 96), mat(0xcfe3bd));
  g1.rotation.x = -Math.PI / 2; g1.position.y = -0.02; scene.add(g1);
  const g2 = new THREE.Mesh(new THREE.CircleGeometry(R_WALL, 64), mat(0x50535b));   /* 무대 뒤 바닥 */
  g2.rotation.x = -Math.PI / 2; g2.position.y = FLOOR_Y - 0.01; scene.add(g2);
  const g3 = new THREE.Mesh(new THREE.CircleGeometry(R_FLOOR, 64), mat(0x3f424a));  /* 스탠딩 바닥 */
  g3.rotation.x = -Math.PI / 2; g3.position.y = FLOOR_Y + 0.02; scene.add(g3);
}

/* 관객석: 스탠딩 바닥(아래) → 2층 → 복도(0m, 입구 높이) → 3층(위). 2층·3층 사이 복도에서 통로로 들어가요 */
function standExists(th) { return Math.abs(th) <= Math.PI - 0.75; }        /* 무대 뒤쪽엔 객석 없음 */
const inGate = (th) => Math.abs(th) < GATE + 0.03;                          /* 입구 쪽 길 */
const AISLE_STEP = Math.PI / 12, AISLE_HALF = 0.04;                         /* 15도마다 통로(계단) */
const inOpening = (th) => {
  if (inGate(th)) return true;
  const a = ((th % AISLE_STEP) + AISLE_STEP) % AISLE_STEP;
  return Math.min(a, AISLE_STEP - a) < AISLE_HALF;
};
const SEG_N = 360, SEG_D = (2 * Math.PI) / SEG_N;
function segTheta(th) {
  const k = Math.min(SEG_N - 1, Math.max(0, Math.floor((th + Math.PI) / SEG_D)));
  return -Math.PI + (k + 0.5) * SEG_D;
}
{
  const pos = [], col = [];
  const P = (r, th, y) => [r * Math.sin(th), y, r * Math.cos(th)];
  const quad = (a, b, c, d, color) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(color.r, color.g, color.b); }
  };
  const tread = new THREE.Color(0xe3a52a), tread2 = new THREE.Color(0xd08e1c), riser = new THREE.Color(0x7a5410);   /* 2층: 노란색 */
  const tread3 = new THREE.Color(0x4a97d2), tread3b = new THREE.Color(0x3a80b8), riser3 = new THREE.Color(0x1f4a70); /* 3층: 파란색 */
  const CEIL = 4.4, ceilC = new THREE.Color(0x3a3d44), lightC = new THREE.Color(0xfff2c4);
  const stairC = new THREE.Color(0xd9c58a), concC = new THREE.Color(0x6e6a60);
  const sideC = new THREE.Color(0x4a4538), railC = new THREE.Color(0x8a8d93);
  const RAIL_H = 1.1;
  for (let k = 0; k < SEG_N; k++) {
    const a0 = -Math.PI + k * SEG_D, a1 = a0 + SEG_D, m = a0 + SEG_D / 2;
    if (!standExists(m)) continue;
    const gate = inGate(m), open = inOpening(m);
    const odd = Math.floor((m + Math.PI) / AISLE_STEP) % 2;
    const tc = open ? stairC : (odd ? tread2 : tread);
    const tc3 = open ? stairC : (odd ? tread3b : tread3);
    const edgeL = open && !inOpening(m - SEG_D), edgeR = open && !inOpening(m + SEG_D);   /* 통로 양쪽 끝 */
    /* 2층 (스탠딩 바닥에서 복도까지 올라가는 계단식 객석 / 통로) */
    for (let i = 0; i < LOW.rows; i++) {
      const ra = LOW.r0 + i * LOW.depth, rb = ra + LOW.depth, h = FLOOR_Y + (i + 1) * LOW.rise;
      quad(P(ra, a0, h), P(rb, a0, h), P(rb, a1, h), P(ra, a1, h), tc);
      quad(P(ra, a0, h - LOW.rise), P(ra, a1, h - LOW.rise), P(ra, a1, h), P(ra, a0, h), riser);
      for (const e of [edgeL ? a0 : null, edgeR ? a1 : null]) {
        if (e !== null) quad(P(ra, e, h), P(rb, e, h), P(rb, e, h + RAIL_H), P(ra, e, h + RAIL_H), railC);
      }
    }
    /* 복도 (0m) */
    quad(P(LOW_END, a0, 0), P(UP.r0, a0, 0), P(UP.r0, a1, 0), P(LOW_END, a1, 0), concC);
    if (gate) {
      /* 입구에서 복도로 이어지는 길 */
      quad(P(UP.r0, a0, 0), P(R_WALL + 0.4, a0, 0), P(R_WALL + 0.4, a1, 0), P(UP.r0, a1, 0), concC);
    } else {
      /* 3층 (복도에서 위로 올라가는 계단식 객석) */
      for (let i = 0; i < UP.rows; i++) {
        const ra = UP.r0 + i * UP.depth, rb = ra + UP.depth, h = (i + 1) * UP.rise;
        quad(P(ra, a0, h), P(rb, a0, h), P(rb, a1, h), P(ra, a1, h), tc3);
        quad(P(ra, a0, h - UP.rise), P(ra, a1, h - UP.rise), P(ra, a1, h), P(ra, a0, h), riser3);
        if (open && !gate) for (const e of [edgeL ? a0 : null, edgeR ? a1 : null]) {
          if (e !== null) quad(P(ra, e, h), P(rb, e, h), P(rb, e, h + RAIL_H), P(ra, e, h + RAIL_H), railC);
        }
      }
      quad(P(UP_END, a0, UP_TOP), P(R_WALL - 0.2, a0, UP_TOP), P(R_WALL - 0.2, a1, UP_TOP), P(UP_END, a1, UP_TOP), concC);
      /* 입구 길 옆의 벽 */
      for (const [e, near] of [[a0, m - SEG_D], [a1, m + SEG_D]]) {
        if (!inGate(near)) continue;
        for (let i = 0; i < UP.rows; i++) {
          const ra = UP.r0 + i * UP.depth, rb = ra + UP.depth, h = (i + 1) * UP.rise;
          quad(P(ra, e, 0), P(rb, e, 0), P(rb, e, h), P(ra, e, h), sideC);
        }
        quad(P(UP_END, e, 0), P(R_WALL - 0.2, e, 0), P(R_WALL - 0.2, e, UP_TOP), P(UP_END, e, UP_TOP), sideC);
      }
    }
    /* 스탠딩 바닥과 객석 사이 펜스 (통로 자리만 열려 있음) */
    if (!open) {
      const rr = R_FLOOR - 0.4, ro = R_FLOOR;
      quad(P(rr, a0, FLOOR_Y), P(rr, a1, FLOOR_Y), P(rr, a1, FLOOR_Y + RAIL_H), P(rr, a0, FLOOR_Y + RAIL_H), railC);
      quad(P(rr, a0, FLOOR_Y + RAIL_H), P(ro, a0, FLOOR_Y + RAIL_H), P(ro, a1, FLOOR_Y + RAIL_H), P(rr, a1, FLOOR_Y + RAIL_H), railC);
    }
    /* 복도 양쪽 난간 (통로 자리만 열려 있음) */
    if (!open) {
      for (const rr of [LOW_END, UP.r0 - 0.4]) {
        const ro = rr + 0.4;
        quad(P(rr, a0, 0), P(rr, a1, 0), P(rr, a1, RAIL_H), P(rr, a0, RAIL_H), railC);
        quad(P(ro, a0, 0), P(ro, a1, 0), P(ro, a1, RAIL_H), P(ro, a0, RAIL_H), railC);
        quad(P(rr, a0, RAIL_H), P(ro, a0, RAIL_H), P(ro, a1, RAIL_H), P(rr, a1, RAIL_H), railC);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

/* 벽 + 돔 (바깥은 밝게, 안쪽은 어둡게) + 핀 */
{
  const wallGeo = (r) => new THREE.CylinderGeometry(r, r, WALL_H, 96, 1, true, GATE, 2 * Math.PI - 2 * GATE);
  const wallOut = new THREE.Mesh(wallGeo(R_WALL), new THREE.MeshBasicMaterial({ color: 0xe8eef5, side: THREE.FrontSide }));
  wallOut.position.y = WALL_H / 2; scene.add(wallOut);
  const wallIn = new THREE.Mesh(
    new THREE.CylinderGeometry(R_WALL - 0.15, R_WALL - 0.15, WALL_H - FLOOR_Y, 96, 1, true, GATE, 2 * Math.PI - 2 * GATE),
    new THREE.MeshBasicMaterial({ color: 0x23262d, side: THREE.BackSide }));
  wallIn.position.y = (WALL_H + FLOOR_Y) / 2; scene.add(wallIn);

  const domeGeo = (r) => new THREE.SphereGeometry(r, 64, 24, 0, 2 * Math.PI, 0, Math.PI / 2);
  const domeOut = new THREE.Mesh(domeGeo(R_WALL), new THREE.MeshBasicMaterial({ color: 0xf3f6fa, side: THREE.FrontSide }));
  domeOut.scale.y = DOME_H / R_WALL; domeOut.position.y = WALL_H; scene.add(domeOut);
  const domeIn = new THREE.Mesh(domeGeo(R_WALL - 0.15), new THREE.MeshBasicMaterial({ color: 0x1b1d23, side: THREE.BackSide }));
  domeIn.scale.y = DOME_H / R_WALL; domeIn.position.y = WALL_H; scene.add(domeIn);

  const N = 72;
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, WALL_H, 0.8), mat(0xcfd6de), N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0;
  for (let i = 0; i < N; i++) {
    const th = -Math.PI + (i + 0.5) * (2 * Math.PI / N);
    if (Math.abs(th) < GATE + 0.05) continue;
    e.set(0, th, 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(Math.sin(th) * (R_WALL + 0.6), WALL_H / 2, Math.cos(th) * (R_WALL + 0.6)), q, new THREE.Vector3(1, 1, 1));
    fins.setMatrixAt(n++, m4);
  }
  fins.count = n; scene.add(fins);
}

/* 무대 / 런웨이 / T바 + 회색 펜스(보이는 용) */
for (const p of PLATFORMS) {
  box(p.cx, (p.top + FLOOR_Y) / 2, p.cz, p.hw * 2, p.top - FLOOR_Y, p.hd * 2, 0x1c1d22);
  box(p.cx, p.top + 0.02, p.cz, p.hw * 2 - 0.3, 0.05, p.hd * 2 - 0.3, 0x30333b);
  const m = 0.8, fh = 1.1, c = 0x7d838b;
  box(p.cx, FLOOR_Y + fh / 2, p.cz - p.hd - m, p.hw * 2 + m * 2, fh, 0.12, c);
  box(p.cx, FLOOR_Y + fh / 2, p.cz + p.hd + m, p.hw * 2 + m * 2, fh, 0.12, c);
  box(p.cx - p.hw - m, FLOOR_Y + fh / 2, p.cz, 0.12, fh, p.hd * 2 + m * 2, c);
  box(p.cx + p.hw + m, FLOOR_Y + fh / 2, p.cz, 0.12, fh, p.hd * 2 + m * 2, c);
}
/* 스탠딩 구역 표시 (L, U, C, Y) */
{
  const zone = (x0, x1, z0, z1, label) => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(47,95,176,0.6)"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122);
    g.fillStyle = "#fff"; g.font = "bold 80px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(label, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, FLOOR_Y + 0.05, (z0 + z1) / 2); scene.add(m);
  };
  zone(-20, -5.6, -22, -6, "L"); zone(5.6, 20, -22, -6, "U");
  zone(-12.5, -0.6, 17, 28, "C"); zone(0.6, 12.5, 17, 28, "Y");
}
/* 트러스 */
for (const z of [-35, -32, -29, -26]) box(0, 14.5, z, 46, 0.6, 0.6, 0x5b6068);
for (const x of [-21, -10.5, 0, 10.5, 21]) box(x, 15.2, MAIN.cz, 0.6, 0.6, 12, 0x5b6068);

/* 스크린 */
const screenDark = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W + 0.6, SCREEN_H + 0.6), mat(0x050505));
screenDark.position.set(SCREEN_POS[0], SCREEN_POS[1], SCREEN_POS[2] - 0.05);
scene.add(screenDark);
{
  const pw = 10;
  for (const s of [-1, 1]) {
    box(s * (SCREEN_W / 2 + 0.3 + pw / 2), SCREEN_POS[1], SCREEN_POS[2] - 0.05, pw, SCREEN_H + 0.6, 0.4, 0x0b0b0e);
  }
}
const hole = new THREE.Mesh(
  new THREE.PlaneGeometry(SCREEN_W, SCREEN_H),
  new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, transparent: true, blending: THREE.NoBlending }));
hole.position.set(SCREEN_POS[0], SCREEN_POS[1], SCREEN_POS[2] + 0.02);
scene.add(hole);
import("./venue.js?t=" + Date.now()).then((m) => m.buildExterior(THREE, scene, { R_WALL, WALL_H, GATE, getMe: () => me })).catch((e) => console.log("외관 오류", e));

/* ============ 5. 영상: 2D 투영(호모그래피) ============ */
const _c = [
  new THREE.Vector3(-SCREEN_W / 2, SCREEN_H / 2, 0.05),
  new THREE.Vector3(SCREEN_W / 2, SCREEN_H / 2, 0.05),
  new THREE.Vector3(SCREEN_W / 2, -SCREEN_H / 2, 0.05),
  new THREE.Vector3(-SCREEN_W / 2, -SCREEN_H / 2, 0.05),
].map((v) => v.add(new THREE.Vector3(SCREEN_POS[0], SCREEN_POS[1], SCREEN_POS[2])));
let _shown = null;
function updateVideoQuad() {
  camera.updateMatrixWorld();
  const W = innerWidth, H = innerHeight;
  const P = [];
  let ok = true, allL = true, allR = true, allT = true, allB = true;
  for (const c of _c) {
    const v = c.clone().applyMatrix4(camera.matrixWorldInverse);
    if (-v.z < 0.3) { ok = false; break; }
    v.applyMatrix4(camera.projectionMatrix);
    const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    P.push([x, y]);
    if (x > 0) allL = false; if (x < W) allR = false;
    if (y > 0) allT = false; if (y < H) allB = false;
  }
  if (ok && (allL || allR || allT || allB)) ok = false;
  if (!ok) {
    if (_shown !== false) { videoBox.style.visibility = "hidden"; hole.visible = false; _shown = false; }
    return;
  }
  const [p0, p1, p2, p3] = P;
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1];
  const den = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(den) < 1e-6) return;
  const g = (dx3 * dy2 - dy3 * dx2) / den;
  const h = (dx1 * dy3 - dy1 * dx3) / den;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0];
  const d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + h * p3[1];
  const w = VID_PX_W, hh = VID_PX_H;
  videoBox.style.transform =
    `matrix3d(${a / w},${d / w},0,${g / w},${b / hh},${e / hh},0,${h / hh},0,0,1,0,${p0[0]},${p0[1]},0,1)`;
  if (_shown !== true) { videoBox.style.visibility = "visible"; hole.visible = true; _shown = true; }
}

/* ============ 6. 유튜브 + 동기화 ============ */
let yt = null, ytReady = false, videoStart = null, inGame = false, videoOff = false;
let ctl = false, ctlTimer = null;
window.onYouTubeIframeAPIReady = () => {
  yt = new YT.Player("ytplayer", {
    width: VID_PX_W, height: VID_PX_H, videoId: VIDEO_ID,
    playerVars: { controls: 0, disablekb: 1, cc_load_policy: 0, fs: 0, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3 },
    events: {
      onReady: () => { ytReady = true; try { yt.unloadModule("captions"); } catch (e) {} if (inGame) syncVideo(); },
      onStateChange: (ev) => {
        try { yt.unloadModule("captions"); } catch (e) {}
        if (!inGame) return;
        if (ev.data === 0) syncVideo();
        if (ev.data === 2 && !ctl) setTimeout(() => { if (inGame && !ctl && !videoOff) try { yt.playVideo(); } catch (e) {} }, 300);
      },
    },
  });
};
{ const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s); }

/* 운영자가 영상을 끄면(rooms/<방>/videoOff = true) 모두에게 영상이 멈추고 검은 안내 화면이 나와요 */
const offCover = document.createElement("div");
offCover.style.cssText = "position:absolute;inset:0;background:#0b0b10;color:#fff;display:none;align-items:center;justify-content:center;font:700 44px sans-serif;text-align:center;z-index:5;";
offCover.textContent = "영상이 잠시 중단되었어요";
videoBox.appendChild(offCover);
function applyVideoOff() {
  offCover.style.display = videoOff ? "flex" : "none";
  if (videoOff) { try { yt.pauseVideo(); } catch (e) {} } else syncVideo();
}
ready.then(() => {
  onValue(ref(db, `rooms/${ROOM}/videoOff`), (s) => { const off = s.val() === true; if (off !== videoOff) { videoOff = off; applyVideoOff(); } }, () => {});
  onValue(videoRef, (s) => {                                    /* 운영자가 '처음부터'를 누르면 시작 시각이 바뀌어요 */
    const v = s.val();
    if (v && v.id === VIDEO_ID && v.startAt && videoStart != null && v.startAt !== videoStart) { videoStart = v.startAt; ignoreSyncBefore = serverNow(); if (inGame) { syncVideo(); if (isHost) setTimeout(() => publishSync(), 1500); } }
  }, () => {});
}).catch(() => {});

async function ensureVideoStart() {
  const res = await runTransaction(videoRef, (cur) => {
    if (cur && cur.id === VIDEO_ID && cur.startAt) return cur;
    return { id: VIDEO_ID, startAt: serverNow() };
  });
  videoStart = res.snapshot.val().startAt;
}
/* 영상 기준: 지금 접속한 사람 중 가장 먼저 기준이 된 사람(기준자)의 재생 위치를 모두가 따라가요.
   기준자가 나가면 다른 사람이 이어받고, 기준자가 아무도 없으면 서버 시계(videoStart)로 맞춰요 */
const syncRef = ref(db, `rooms/${ROOM}/sync`);
let hostSync = null, isHost = false, claiming = false, ignoreSyncBefore = 0;
const SYNC_FRESH = 15000;
const hostFresh = () => hostSync && hostSync.at >= ignoreSyncBefore && serverNow() - hostSync.at <= SYNC_FRESH;
function expectedPos() {
  const dur = yt.getDuration();
  if (!dur) return null;
  const sec = hostFresh() ? hostSync.pos + (serverNow() - hostSync.at) / 1000 : (serverNow() - videoStart) / 1000;
  return ((sec % dur) + dur) % dur;
}
function publishSync() {
  if (!isHost || !inGame || !ytReady || videoOff) return;
  try {
    const pos = yt.getPlayerState() === 1 ? yt.getCurrentTime() : null;
    if (pos == null) return;
    set(syncRef, { host: myId, pos, at: serverNow() }).catch(() => {});
  } catch (e) {}
}
async function tryClaim() {
  if (claiming || !inGame || !ytReady || videoOff || videoStart == null || !myId) return;
  try { if (yt.getPlayerState() !== 1) return; } catch (e) { return; }
  claiming = true;
  try {
    const pos = yt.getCurrentTime();
    const res = await runTransaction(syncRef, (cur) => {
      if (cur && cur.host && serverNow() - cur.at <= SYNC_FRESH) return;
      return { host: myId, pos, at: serverNow() };
    });
    if (res.committed) { try { onDisconnect(syncRef).remove(); } catch (e) {} }
  } catch (e) {}
  claiming = false;
}
ready.then(() => {
  onValue(syncRef, (s) => {
    hostSync = s.val();
    isHost = !!(hostSync && hostSync.host === myId);
    if (!inGame) return;
    if (!hostSync) { setTimeout(tryClaim, 300 + Math.random() * 1200); return; }
    if (!isHost) {                                              /* 기준자와 1.5초 넘게 차이 나면 맞춰요 */
      try { const p = expectedPos(); if (p != null && yt.getPlayerState() === 1 && Math.abs(yt.getCurrentTime() - p) > 1.5) syncVideo(); } catch (e) {}
    }
  }, () => {});
}).catch(() => {});
function syncVideo() {
  if (videoOff || !ytReady || videoStart == null) return;
  const p = expectedPos();
  if (p == null) return;
  try { yt.seekTo(p, true); yt.playVideo(); } catch (e) {}
}
setInterval(() => {                                             /* 5초마다: 기준자는 자기 위치를 알리고, 기준자가 없으면 내가 기준자가 돼요 */
  if (!inGame || !ytReady || videoStart == null) return;
  if (isHost) publishSync();
  else if (!hostFresh()) tryClaim();
}, 5000);
setInterval(() => {
  if (!inGame || !ytReady || videoStart == null || ctl) return;
  try {
    const st = yt.getPlayerState(), p = expectedPos();
    if (p == null) return;
    if (st === 1) { if (Math.abs(yt.getCurrentTime() - p) > 2.5) syncVideo(); }
  } catch (e) {}
}, 5000);
setInterval(() => {
  if (!inGame || !ytReady || videoStart == null || ctl) return;
  try { const st = yt.getPlayerState(); if ([-1, 0, 2, 5].includes(st)) syncVideo(); } catch (e) {}
}, 2000);

/* 화면 조작 모드 */
function setCtl(on) {
  ctl = on;
  canvas.style.pointerEvents = on ? "none" : "auto";
  layer.style.pointerEvents = on ? "auto" : "none";
  $("ctlBtn").textContent = on ? "화면 조작 ON" : "화면 조작 OFF";
  clearTimeout(ctlTimer);
  if (on) ctlTimer = setTimeout(() => setCtl(false), 60000);
  else syncVideo();
}
$("ctlBtn").addEventListener("click", () => setCtl(!ctl));
$("syncBtn").textContent = "영상 새로고침";                          /* 이름만 바꿨어요 (보이는 시점은 그대로) */
$("syncBtn").addEventListener("click", () => syncVideo());

/* 디버그 */
let dbg = null;
if (SHOW_DEBUG) {
  dbg = document.createElement("div");
  dbg.style.cssText = "position:fixed;left:8px;bottom:6px;z-index:25;font:11px sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:2px 6px;border-radius:6px;pointer-events:none;";
  document.body.appendChild(dbg);
  setInterval(() => {
    let st = "-", diff = "-";
    try {
      if (ytReady) { st = yt.getPlayerState(); const p = videoStart == null ? null : expectedPos(); if (p != null) diff = (yt.getCurrentTime() - p).toFixed(1); }
    } catch (e) {}
    dbg.textContent = `영상 ${_shown ? "표시" : "숨김(뒤쪽)"} | 상태 ${st} | 차이 ${diff}`;
  }, 500);
}

/* ============ 7. 아바타 (마시멜로형: 머리+몸이 하나로 이어진 둥근 몸) ============ */
const EMOTE_DUR = { clap: 3, wave: 2.5, cheer: 2.5 };
const FACES = ["😊", "^ ^", "😮", "😴", "ω", "😉"];
const HAIRS = ["짧은", "단발", "긴머리", "포니", "양갈래", "똥머리"];
const SHIRT_COLORS = ["#ffffff", "#ff6b6b", "#ff9f1c", "#ffd93d", "#6bcb77", "#4ecdc4", "#4d96ff", "#c77dff", "#ff8fc7", "#3a3f4b"];
const HAIR_COLORS = ["#222222", "#4a3426", "#8a5a3b", "#e0b04a", "#f0e6c8", "#c8453b", "#ff8fc7", "#9b6bd6", "#4d7fd6", "#4ecdc4"];
const BODY = { cy: 0.95, rx: 0.6, ry: 0.72, rz: 0.55 };   /* 둥근 몸(타원체) 크기 */
const LINE_M = new THREE.MeshBasicMaterial({ color: 0x4a4048, side: THREE.BackSide });
const ARM_X = 0.56, ARM_Y = 0.95, LEG_X = 0.2, LEG_Y = 0.3;
const AV_SCALE = 0.9;   /* 캐릭터 전체 크기(키 약 1.6m) */

function makeLabel(text, admin) {
  const W = admin ? 360 : 256;
  const c = document.createElement("canvas"); c.width = W; c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(0,0,0,0.55)";
  x.beginPath(); if (x.roundRect) x.roundRect(4, 8, W - 8, 48, 20); else x.rect(4, 8, W - 8, 48); x.fill();
  x.textAlign = "center"; x.textBaseline = "middle";
  if (admin) {                                                  /* 빨간 '운영자' 표시 */
    x.fillStyle = "#e5484d"; x.beginPath(); if (x.roundRect) x.roundRect(14, 15, 90, 34, 15); else x.rect(14, 15, 90, 34); x.fill();
    x.fillStyle = "#fff"; x.font = "bold 23px sans-serif"; x.fillText("운영자", 59, 33);
  }
  x.fillStyle = "#fff"; x.font = "bold 30px sans-serif";
  x.fillText(text, admin ? 112 + (W - 112 - 12) / 2 : 128, 33, admin ? W - 112 - 16 : 230);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  sp.scale.set(2.4 * W / 256, 0.6, 1); sp.position.y = 2.5;
  return sp;
}

/* o = { shirt, hair, face, blush, hs }  (색은 숫자 hex) */
function makeAvatar(name, o) {
  const g = new THREE.Group(), rig = new THREE.Group();
  g.add(rig);
  const B = BODY;
  const white = mat(0xffffff), shirtM = mat(o.shirt), black = mat(0x2a2a30), blushM = mat(0xff9aa8), tieM = mat(0xe05050);
  const hairM = new THREE.MeshBasicMaterial({ color: o.hair, side: THREE.DoubleSide });
  const add = (geo, m, x, y, z, parent = rig) => {
    const o3 = new THREE.Mesh(geo, m); o3.position.set(x, y, z); parent.add(o3); return o3;
  };
  const outlined = (geo, m, x, y, z, parent, k) => {
    const o3 = add(geo, m, x, y, z, parent);
    const ol = new THREE.Mesh(geo, LINE_M); ol.scale.setScalar(k); o3.add(ol);
    return o3;
  };
  /* 몸 타원체의 일부(껍질). k=크기 배율, thS/thL=위에서부터 각도, phS/phL=둘레 각도 */
  const shell = (k, thS, thL, phS, phL, m) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20, phS, phL, thS, thL), m);
    s.scale.set(B.rx * k, B.ry * k, B.rz * k);
    s.position.set(0, B.cy, 0);
    rig.add(s); return s;
  };
  const FULL = 2 * Math.PI;

  /* 몸 + 윤곽선 + 티셔츠(아래쪽을 덮음) */
  shell(1, 0, Math.PI, 0, FULL, white);
  shell(1.045, 0, Math.PI, 0, FULL, LINE_M);
  shell(1.012, 1.78, Math.PI - 1.78, 0, FULL, shirtM);

  /* 얼굴: 몸 앞면(-z)의 곡면에 맞춰 붙임. dy = 몸 중심 기준 높이 */
  const fz = (x, dy) => {
    const t = 1 - (x / B.rx) * (x / B.rx) - (dy / B.ry) * (dy / B.ry);
    return -B.rz * Math.sqrt(Math.max(0.02, t)) - 0.004;
  };
  const dot = (x, dy, r) => {
    const d = add(new THREE.SphereGeometry(r, 10, 8), black, x, B.cy + dy, fz(x, dy)); d.scale.z = 0.35; return d;
  };
  const arc = (x, dy, r, smile) => {
    const t = add(new THREE.TorusGeometry(r, 0.013, 6, 14, Math.PI), black, x, B.cy + dy, fz(x, dy));
    if (smile) t.rotation.z = Math.PI;
    return t;
  };
  const bar = (x, dy, w) => add(new THREE.BoxGeometry(w, 0.016, 0.012), black, x, B.cy + dy, fz(x, dy));
  const EX = 0.17, EY = 0.2;
  const f = o.face | 0;
  if (f === 0) { dot(-EX, EY, 0.05); dot(EX, EY, 0.05); arc(0, 0.13, 0.07, true); }
  else if (f === 1) { arc(-EX, EY - 0.01, 0.055, false); arc(EX, EY - 0.01, 0.055, false); arc(0, 0.13, 0.07, true); }
  else if (f === 2) { dot(-EX, EY, 0.06); dot(EX, EY, 0.06); dot(0, 0.06, 0.04); }
  else if (f === 3) { bar(-EX, EY, 0.12); bar(EX, EY, 0.12); bar(0, 0.07, 0.06); }
  else if (f === 4) { dot(-EX, EY, 0.05); dot(EX, EY, 0.05); arc(-0.04, 0.115, 0.04, true); arc(0.04, 0.115, 0.04, true); }
  else if (f === 6) { bar(0, 0.1, 0.11); }                                    /* 무표정 😐 (일자 입) */
  else { dot(-EX, EY, 0.05); arc(EX, EY - 0.01, 0.055, false); arc(0, 0.13, 0.07, true); }
  if (o.shades) {                                                              /* 선글라스 */
    const lensM = mat(0x0c0c10);
    for (const s of [-1, 1]) {
      const l = add(new THREE.SphereGeometry(0.1, 12, 8), lensM, s * EX, B.cy + EY, fz(s * EX, EY) - 0.012);
      l.scale.set(1.25, 0.8, 0.4);
    }
    add(new THREE.BoxGeometry(0.14, 0.022, 0.014), lensM, 0, B.cy + EY + 0.02, fz(0, EY + 0.02) - 0.012);
  }
  if (o.blush) {
    for (const s of [-1, 1]) {
      const b = add(new THREE.SphereGeometry(0.07, 10, 8), blushM, s * 0.34, B.cy + 0.09, fz(s * 0.34, 0.09));
      b.scale.set(1.3, 0.75, 0.3);
    }
  }

  /* 머리카락: 몸 윗부분의 곡면을 따라 덮음 */
  const FRONT = 1.5 * Math.PI;                                  /* 얼굴 쪽 방향 */
  const top = (th) => shell(1.035, 0, th, 0, FULL, hairM);       /* 정수리 덮개 */
  const sideBack = (k, th, gap) => shell(k, 0, th, FRONT + gap / 2, FULL - gap, hairM);  /* 옆/뒤 (앞은 비움) */
  const hs = o.hs | 0;
  if (hs === 0) {                                               /* 짧은 머리 */
    top(0.95); sideBack(1.035, 1.25, 2.6);
    const t = add(new THREE.CapsuleGeometry(0.03, 0.14, 4, 8), hairM, 0.02, 1.76, -0.06); t.rotation.z = 0.45;
  } else if (hs === 1) {                                        /* 단발 + 앞머리 */
    top(1.0);
    shell(1.045, 0, 1.15, FRONT - 0.85, 1.7, hairM);
    sideBack(1.06, 1.8, 1.9);
  } else if (hs === 2) {                                        /* 푼 긴 머리 */
    top(1.0); sideBack(1.07, 2.5, 1.9);
  } else if (hs === 3) {                                        /* 포니테일 */
    top(1.0); sideBack(1.04, 1.45, 2.3);
    add(new THREE.SphereGeometry(0.07, 10, 8), tieM, 0, 1.5, 0.4);
    const tail = add(new THREE.CapsuleGeometry(0.11, 0.5, 4, 10), hairM, 0, 1.18, 0.57);
    tail.rotation.x = -0.5;
  } else if (hs === 4) {                                        /* 양갈래 */
    top(1.0); sideBack(1.04, 1.45, 2.3);
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.065, 10, 8), tieM, s * 0.47, 1.42, 0.12);
      const t = add(new THREE.CapsuleGeometry(0.1, 0.3, 4, 10), hairM, s * 0.544, 1.18, 0.12);
      t.rotation.z = s * 0.3;
    }
  } else {                                                      /* 똥머리 */
    top(1.0); sideBack(1.04, 1.45, 2.3);
    const bun = add(new THREE.SphereGeometry(0.2, 14, 10), hairM, 0, 1.86, 0.04);
    bun.scale.set(1, 0.9, 1);
  }

  /* 팔 / 다리: 작고 통통하게 몸 가장자리에 바로 붙음 (어깨/엉덩이 축이 몸 안쪽 표면에 있음) */
  const mk = (x, y, r, len) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); rig.add(p);
    outlined(new THREE.CapsuleGeometry(r, len, 4, 10), white, 0, -(len / 2 + r), 0, p, 1.25);
    return p;
  };
  g.userData = {
    rig,
    armL: mk(-ARM_X, ARM_Y, 0.08, 0.18), armR: mk(ARM_X, ARM_Y, 0.08, 0.18),
    legL: mk(-LEG_X, LEG_Y, 0.11, 0.08), legR: mk(LEG_X, LEG_Y, 0.11, 0.08),
  };
  if (name) g.add(makeLabel(name, o.admin));
  g.scale.setScalar(AV_SCALE);
  return g;
}
function animateAvatar(g, t, speed, emote, et, run) {
  const u = g.userData;
  u.rig.position.y = 0; u.rig.rotation.z = 0;
  u.armL.position.set(-ARM_X, ARM_Y, 0); u.armR.position.set(ARM_X, ARM_Y, 0);
  u.armL.rotation.set(0, 0, -0.45); u.armR.rotation.set(0, 0, 0.45);   /* 팔은 살짝 바깥으로 */
  u.legL.rotation.x = 0; u.legR.rotation.x = 0;
  const ep = (serverNow() - et) / 1000;
  if (emote && EMOTE_DUR[emote] && ep >= 0 && ep < EMOTE_DUR[emote]) {
    if (emote === "clap") {
      const ph = (Math.sin(ep * 14) + 1) / 2;
      u.armL.position.set(-(0.08 + 0.14 * ph), ARM_Y, -0.45);
      u.armR.position.set(0.08 + 0.14 * ph, ARM_Y, -0.45);
      u.armL.rotation.set(Math.PI * 0.5, 0, 0); u.armR.rotation.set(Math.PI * 0.5, 0, 0);
    } else if (emote === "wave") {
      u.armR.rotation.set(Math.PI * 0.95, 0, 0.5 + Math.sin(ep * 10) * 0.4);
    } else {
      u.armL.rotation.x = u.armR.rotation.x = Math.PI * 0.95 + Math.sin(ep * 12) * 0.2;
      u.rig.position.y = Math.abs(Math.sin(ep * 8)) * 0.25;
    }
    return;
  }
  const amp = Math.min(1, speed / 0.1) * (run ? 0.9 : 0.6);
  const w = Math.sin(t * (run ? 14 : 9));
  const s = w * amp;
  u.legL.rotation.x = s; u.legR.rotation.x = -s;
  u.armL.rotation.x = -s; u.armR.rotation.x = s;
  u.rig.rotation.z = w * 0.05 * amp;                 /* 뒤뚱뒤뚱 */
  u.rig.position.y = Math.abs(w) * 0.04 * amp;
}

/* 밴드 더미 */
if (SHOW_BAND_DUMMY) {
  for (const b of BAND) {
    const a = makeAvatar("", { shirt: b.color, hair: 0x222222, face: 0, blush: false, hs: 0 });
    a.position.set(b.x, MAIN.top, MAIN.cz + 2); a.rotation.y = Math.PI; scene.add(a);
  }
}

/* 확장 기능(별도 파일)이 끼어들 자리: 충돌 / 행동 버튼 / 폰 화면 */
const EXT = { blockers: [], actions: [], onView: {}, onAdmin: [] };

/* ============ 8. 충돌 / 높이 ============ */
/* ---- 티켓 부스 / 게이트 위치 (충돌 계산에도 같이 씀) ---- */
const BOOTHS = [                                   /* 두 부스가 나란히 붙어 있고, 출입구가 향하는 방향(+z)을 봄 */
  { x: 24, z: 82, rot: 0, type: "standing", name: "스탠딩 티켓 부스", color: 0x5aa9ff },
  { x: 28.4, z: 82, rot: 0, type: "seat", name: "지정석 티켓 부스", color: 0xffb84d },
];
const DOOR_Z = 62.9, DOOR_HW = 6.4;                                  /* 출입구 문 위치, 반 폭 */
const MACHINES = [{ x: -3.5, z: 66.5 }, { x: 3.5, z: 66.5 }];        /* 티켓 확인기 */
const GUARDS = [{ x: -7.5, z: 65.5 }, { x: 7.5, z: 65.5 }];          /* 경비 */
let gatePass = false, passType = null, gateEntered = false;      /* gateEntered: 티켓 확인 후 실제로 안에 들어갔는지 */
function inRotBox(x, z, b, hx, hz) {
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < hx && Math.abs(lz) < hz;
}

function inPlatform(x, z, m) {
  for (const p of PLATFORMS)
    if (Math.abs(x - p.cx) < p.hw + m && Math.abs(z - p.cz) < p.hd + m) return true;
  return false;
}
function blocked(x, z) {
  const r = Math.hypot(x, z);
  if (r > R_MAX) return true;
  const th = Math.atan2(x, z);
  if (Math.abs(r - R_WALL - 0.2) < 0.7 && Math.abs(th) >= GATE) return true;
  if (inPlatform(x, z, 0.8)) return true;
  for (const f of EXT.blockers) { try { if (f(x, z)) return true; } catch (e) {} }
  if (z < -36 && Math.abs(x) < 30) return true;
  /* 출입구 문 (티켓 확인 전에는 닫힘) */
  if (!gatePass && Math.abs(x) < DOOR_HW + 0.2 && z > DOOR_Z - 0.6 && z < DOOR_Z + 0.6) return true;
  /* 티켓 부스, 확인기, 경비 */
  for (const b of BOOTHS) if (inRotBox(x, z, b, 2.2, 2.2)) return true;
  for (const m of MACHINES) if (Math.hypot(x - m.x, z - m.z) < 0.7) return true;
  for (const gd of GUARDS) if (Math.hypot(x - gd.x, z - gd.z) < 0.8) return true;
  /* 복도 난간: 통로 자리 말고는 못 지나감 */
  if (standExists(th) && !inOpening(th)) {
    if (Math.abs(r - (LOW_END + 0.2)) < 0.55 || Math.abs(r - (UP.r0 - 0.2)) < 0.55) return true;
    if (Math.abs(r - (R_FLOOR - 0.2)) < 0.55) return true;   /* 스탠딩 펜스 */
  }
  return false;
}
function heightAt(x, z) {
  const r = Math.hypot(x, z);
  if (r < R_FLOOR) return FLOOR_Y;                                  /* 스탠딩 바닥 */
  const th = Math.atan2(x, z);
  if (!standExists(th)) return r < R_WALL - 0.5 ? FLOOR_Y : 0;     /* 무대 뒤: 바닥이 벽까지 */
  if (r < LOW_END) return FLOOR_Y + (Math.floor((r - LOW.r0) / LOW.depth) + 1) * LOW.rise;   /* 2층 */
  if (r < UP.r0) return 0;                                          /* 복도 */
  if (inGate(th)) return 0;                                         /* 입구 → 복도 길 */
  if (r < UP_END) return (Math.floor((r - UP.r0) / UP.depth) + 1) * UP.rise;                 /* 3층 */
  if (r < R_WALL - 0.5) return UP_TOP;
  return 0;
}

/* ============ 10.4 색상 선택기 (격자 / 색상환 / HEX / 최근) ============ */
const HEX_RE = /^#[0-9a-f]{6}$/i;
const okHex = (s, d) => (typeof s === "string" && HEX_RE.test(s) ? s.toLowerCase() : d);
const hsv2hex = (h, s, v) => {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return "#" + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
};
const hex2hsv = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; }
  return { h, s: mx ? d / mx : 0, v: mx };
};
const parseHex = (t) => {
  let s = String(t || "").trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(s) ? "#" + s : null;
};
const RECENT_KEY = "colorRecent_v1";
const getRecent = () => { try { const a = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(a) ? a.map((x) => okHex(x)).filter(Boolean).slice(0, 12) : []; } catch (e) { return []; } };
const pushRecent = (c) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...getRecent().filter((x) => x !== c)].slice(0, 12))); } catch (e) {} };

/* title: 창 제목, start: 시작 색, onLive(hex): 고르는 동안 바로 미리보기 */
function openColorPicker(title, start, onLive, previewEl) {
  const first = okHex(start, "#ffffff");
  let cur = first, hsv = hex2hsv(first), tab = "grid";
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;z-index:500;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-family:sans-serif;touch-action:none;";
  const box = document.createElement("div");
  box.style.cssText = `width:min(${previewEl ? 540 : 340}px,94vw);max-height:94vh;overflow:auto;background:#1c1c1e;color:#fff;border-radius:22px;padding:16px;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:center;box-shadow:0 10px 40px rgba(0,0,0,.6);`;
  ov.appendChild(box);
  const main = document.createElement("div");
  main.style.cssText = "flex:1 1 280px;min-width:260px;max-width:340px;";
  let pvHome = null;
  if (previewEl) {                                              /* 꾸미기 화면의 캐릭터 미리보기를 창 안으로 옮겨서 같이 보여줘요 */
    pvHome = { parent: previewEl.parentNode, next: previewEl.nextSibling };
    box.appendChild(previewEl);
  }
  box.appendChild(main);
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  main.appendChild(el("div", "text-align:center;font:700 16px sans-serif;margin-bottom:10px;", title));
  const tabs = el("div", "display:flex;background:#3a3a3c;border-radius:14px;padding:3px;margin-bottom:12px;");
  main.appendChild(tabs);
  const body = el("div", "display:flex;justify-content:center;min-height:240px;align-items:center;");
  main.appendChild(body);
  const foot = el("div", "display:flex;align-items:center;gap:10px;margin-top:12px;");
  main.appendChild(foot);
  const sw = el("div", "width:38px;height:38px;border-radius:50%;border:3px solid #fff;flex:none;");
  const hexIn = el("input", "flex:1;min-width:0;height:38px;border-radius:19px;border:0;background:#3a3a3c;color:#fff;font:700 15px sans-serif;text-align:center;text-transform:uppercase;");
  hexIn.type = "text"; hexIn.maxLength = 7; hexIn.setAttribute("autocapitalize", "off"); hexIn.setAttribute("autocomplete", "off"); hexIn.spellcheck = false;
  foot.appendChild(sw); foot.appendChild(el("span", "font:700 13px sans-serif;opacity:.8;", "HEX")); foot.appendChild(hexIn);
  const btns = el("div", "display:flex;gap:8px;margin-top:12px;");
  const bCancel = el("button", "flex:1;height:40px;border:0;border-radius:14px;background:#3a3a3c;color:#fff;font:700 14px sans-serif;", "취소");
  const bOk = el("button", "flex:1;height:40px;border:0;border-radius:14px;background:#4d96ff;color:#fff;font:700 14px sans-serif;", "확인");
  bCancel.type = bOk.type = "button";
  btns.appendChild(bCancel); btns.appendChild(bOk); main.appendChild(btns);

  let liveRaf = 0;
  const live = () => { if (liveRaf) return; liveRaf = requestAnimationFrame(() => { liveRaf = 0; try { onLive(cur); } catch (e) {} }); };
  const setColor = (hex, keepHsv, fromHexInput) => {
    cur = hex; if (!keepHsv) hsv = hex2hsv(hex);
    sw.style.background = cur;
    if (!fromHexInput) hexIn.value = cur.slice(1).toUpperCase();
    live();
  };
  hexIn.addEventListener("input", () => { const p = parseHex(hexIn.value); if (p) { setColor(p, false, true); if (tab === "wheel") drawWheel(); } });

  const drag = (node, fn) => {
    let id = null;
    node.style.touchAction = "none";
    node.addEventListener("pointerdown", (e) => { id = e.pointerId; try { node.setPointerCapture(id); } catch (x) {} fn(e); e.preventDefault(); });
    node.addEventListener("pointermove", (e) => { if (e.pointerId === id) fn(e); });
    const end = (e) => { if (e.pointerId === id) id = null; };
    node.addEventListener("pointerup", end); node.addEventListener("pointercancel", end);
  };

  /* --- 격자 --- */
  const GCOLS = 12, GROWS = 10;
  const gridColor = (c, r) => {
    const L = 0.16 + (r / (GROWS - 1)) * 0.76;               /* 위=어둡게 → 아래=밝게 */
    if (c === 0) { const g = Math.round((0.06 + (r / (GROWS - 1)) * 0.92) * 255); return "#" + [g, g, g].map((x) => x.toString(16).padStart(2, "0")).join(""); }
    const h = ((c - 1) / (GCOLS - 1)) * 330;
    const s = 0.95, l = L;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
  };
  const showGrid = () => {
    const g = el("div", `display:grid;grid-template-columns:repeat(${GCOLS},1fr);gap:0;width:100%;border-radius:16px;overflow:hidden;`);
    for (let r = 0; r < GROWS; r++) for (let c = 0; c < GCOLS; c++) {
      const col = gridColor(c, r);
      const b = el("button", `aspect-ratio:1/1;border:0;padding:0;background:${col};`);
      b.type = "button";
      b.addEventListener("click", () => setColor(col));
      g.appendChild(b);
    }
    body.appendChild(g);
  };

  /* --- 색상환 --- */
  let wheelCv = null, wheelCtx = null;
  const W = 240, RO = 116, RI = 92, RD = 74;                 /* 바깥 반지름 / 고리 안쪽 / 안쪽 원 */
  function drawWheel() {
    const ctx = wheelCtx; ctx.clearRect(0, 0, W, W);
    const cx = W / 2, cy = W / 2;
    /* 색상 고리 */
    for (let a = 0; a < 360; a += 1.5) {
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, RO, (a - 90 - 1) * Math.PI / 180, (a - 90 + 1.8) * Math.PI / 180);
      ctx.closePath(); ctx.fillStyle = hsv2hex(a, 1, 1); ctx.fill();
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.arc(cx, cy, RI, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    /* 안쪽 원: 가로=채도, 세로=밝기 */
    const img = ctx.createImageData(W, W);
    const base = hsv.h;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > RD * RD) continue;
      const s = (dx + RD) / (2 * RD), v = 1 - (dy + RD) / (2 * RD);
      const hx = hsv2hex(base, s, v);
      const i = (y * W + x) * 4;
      img.data[i] = parseInt(hx.slice(1, 3), 16); img.data[i + 1] = parseInt(hx.slice(3, 5), 16); img.data[i + 2] = parseInt(hx.slice(5, 7), 16); img.data[i + 3] = 255;
    }
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = W;
    tmp.getContext("2d").putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0);
    /* 손잡이 */
    const ha = (hsv.h - 90) * Math.PI / 180, hr = (RO + RI) / 2;
    const hx = cx + Math.cos(ha) * hr, hy = cy + Math.sin(ha) * hr;
    ctx.beginPath(); ctx.arc(hx, hy, 11, 0, 7); ctx.fillStyle = hsv2hex(hsv.h, 1, 1); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke();
    const sx = cx + (hsv.s * 2 - 1) * RD, sy = cy + ((1 - hsv.v) * 2 - 1) * RD;
    const k = Math.hypot(sx - cx, sy - cy), kk = k > RD ? RD / k : 1;
    ctx.beginPath(); ctx.arc(cx + (sx - cx) * kk, cy + (sy - cy) * kk, 10, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + (sx - cx) * kk, cy + (sy - cy) * kk, 11.5, 0, 7); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.stroke();
  }
  const showWheel = () => {
    wheelCv = document.createElement("canvas"); wheelCv.width = wheelCv.height = W;
    wheelCv.style.cssText = `width:${W}px;height:${W}px;max-width:100%;`;
    wheelCtx = wheelCv.getContext("2d");
    let mode = null;                                          /* "ring" | "disc" */
    drag(wheelCv, (e) => {
      const r = wheelCv.getBoundingClientRect();
      const x = (e.clientX - r.left) * (W / r.width) - W / 2, y = (e.clientY - r.top) * (W / r.height) - W / 2;
      const d = Math.hypot(x, y);
      if (e.type === "pointerdown") mode = d >= RI - 6 ? "ring" : "disc";
      if (mode === "ring") {
        hsv.h = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360;
      } else {
        let px = x, py = y; if (d > RD) { px = x / d * RD; py = y / d * RD; }
        hsv.s = (px + RD) / (2 * RD); hsv.v = 1 - (py + RD) / (2 * RD);
      }
      setColor(hsv2hex(hsv.h, hsv.s, hsv.v), true);
      drawWheel();
    });
    body.appendChild(wheelCv); drawWheel();
  };

  /* --- 최근 --- */
  const showRecent = () => {
    const list = getRecent();
    if (!list.length) { body.appendChild(el("div", "opacity:.6;font:600 14px sans-serif;", "아직 최근에 쓴 색이 없어요")); return; }
    const g = el("div", "display:grid;grid-template-columns:repeat(4,1fr);gap:12px;width:100%;padding:6px;");
    list.forEach((col) => {
      const b = el("button", `aspect-ratio:1/1;border-radius:50%;border:3px solid rgba(255,255,255,.35);background:${col};padding:0;`);
      b.type = "button"; b.addEventListener("click", () => setColor(col));
      g.appendChild(b);
    });
    body.appendChild(g);
  };

  const TABS = [["grid", "격자", showGrid], ["wheel", "색상환", showWheel], ["recent", "최근 사용", showRecent]];
  const tabBtns = [];
  const render = () => {
    body.textContent = "";
    TABS.forEach(([k], i) => { tabBtns[i].style.background = k === tab ? "#636366" : "transparent"; });
    TABS.find((t) => t[0] === tab)[2]();
  };
  TABS.forEach(([k, label]) => {
    const b = el("button", "flex:1;height:32px;border:0;border-radius:11px;color:#fff;font:700 13px sans-serif;", label);
    b.type = "button"; b.addEventListener("click", () => { tab = k; render(); });
    tabs.appendChild(b); tabBtns.push(b);
  });

  const close = () => {
    if (liveRaf) cancelAnimationFrame(liveRaf);
    if (pvHome && pvHome.parent) pvHome.parent.insertBefore(previewEl, pvHome.next && pvHome.next.parentNode === pvHome.parent ? pvHome.next : null);
    ov.remove();
  };
  bCancel.addEventListener("click", () => { try { onLive(first); } catch (e) {} close(); });
  bOk.addEventListener("click", () => { pushRecent(cur); try { onLive(cur, true); } catch (e) {} close(); });
  ov.addEventListener("pointerdown", (e) => { if (e.target === ov) e.stopPropagation(); });
  document.body.appendChild(ov);
  setColor(first, false); render();
}

/* ============ 9. 플레이어 상태 / 입력 ============ */
const me = { x: 0, y: 0, z: 100, vy: 0, ry: 0, speed: 0, onGround: true };
let yaw = 0, pitch = 0, firstPerson = false, running = false;
let myName = "", myEm = "", myEt = 0;
const JUMP_POWER = 0.15, GRAV = 0.01;
const avatar = { g: null };

/* 꾸미기 값 (face 0~5, hs 머리모양 0~5, blush 볼터치) */
const cust = { shirt: "#ffffff", hair: "#4a3426", face: 0, hs: 0, blush: false };
try {
  const s = JSON.parse(localStorage.getItem("lucyCust2") || "null");
  if (s) {
    cust.shirt = okHex(s.shirt, cust.shirt);
    cust.hair = okHex(s.hair, cust.hair);
    if (Number.isInteger(s.face) && s.face >= 0 && s.face < FACES.length) cust.face = s.face;
    if (Number.isInteger(s.hs) && s.hs >= 0 && s.hs < HAIRS.length) cust.hs = s.hs;
    cust.blush = !!s.blush;
  }
} catch (e) {}
const saveCust = () => { try { localStorage.setItem("lucyCust2", JSON.stringify(cust)); } catch (e) {} };
const avatarOpts = () => ({ shirt: hexOf(cust.shirt), hair: hexOf(cust.hair), face: cust.face, blush: cust.blush, hs: cust.hs });

/* 조이스틱 */
let jx = 0, jy = 0, joyId = null;
{
  const joy = $("joy"), knob = $("knob");
  joy.style.touchAction = "none";
  const R = 40;
  const upd = (e) => {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    jx = dx / R; jy = -dy / R;
  };
  joy.addEventListener("pointerdown", (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); upd(e); e.preventDefault(); });
  joy.addEventListener("pointermove", (e) => { if (e.pointerId === joyId) upd(e); });
  const end = (e) => { if (e.pointerId === joyId) { joyId = null; jx = jy = 0; knob.style.transform = "translate(0,0)"; } };
  joy.addEventListener("pointerup", end); joy.addEventListener("pointercancel", end);
}
/* 시점 드래그 */
{
  let id = null, lx = 0, ly = 0;
  canvas.addEventListener("pointerdown", (e) => {
    id = e.pointerId; lx = e.clientX; ly = e.clientY;
    try { canvas.setPointerCapture(id); } catch (err) {}
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    const flip = Math.cos(pitch) < 0 ? -1 : 1;
    yaw -= dx * 0.005 * flip;
    pitch = wrapAngle(pitch - dy * 0.005);
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  addEventListener("blur", () => { id = null; });
  document.addEventListener("visibilitychange", () => { id = null; });
}
/* 버튼 */
$("jumpBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); if (me.onGround) { me.vy = JUMP_POWER; me.onGround = false; } });
$("viewBtn").addEventListener("click", () => {
  firstPerson = !firstPerson;
  $("viewBtn").textContent = firstPerson ? "1인칭" : "3인칭";
});
$("runBtn").addEventListener("click", () => {
  running = !running;
  $("runBtn").textContent = running ? "달리기 ON" : "달리기";
  $("runBtn").style.background = running ? "rgba(255,120,60,.8)" : "";
});
document.querySelectorAll("#emotes [data-emote]").forEach((b) => {
  b.addEventListener("click", () => {
    if (!inGame) return;
    myEm = b.dataset.emote; myEt = serverNow(); sendState(true);
  });
});

/* ============ 9.5 닉네임 / 채팅 규칙 (금지어, 사칭 방지, 오래된 메시지 정리) ============ */
/* ▼ 금지어 목록: 여기에 단어를 추가/삭제하면 돼요 (띄어쓰기·특수문자·반복 글자를 넣어 피해 가는 것도 같이 잡아요) */
const BAD_WORDS = [
  "씨발", "시발", "씨빨", "시빨", "씨팔", "시팔", "씨벌", "시벌", "씹새", "씹창", "씹년", "씹놈", "병신", "븅신", "빙신", "개새끼", "개색", "새꺄", "색갸",
  "좆", "좇", "존나", "지랄", "염병", "엠창", "앰창", "느금", "니미", "니애미", "니엄마", "미친놈", "미친년", "걸레", "창녀", "창년",
  "보지", "자지", "섹스", "섹파", "야동", "딸딸이", "후장", "한남충", "김치녀", "된장녀", "맘충", "틀딱", "급식충", "일베", "짱깨", "쪽바리", "깜둥이",
  "ㅅㅂ", "ㅆㅂ", "ㅂㅅ", "ㅈㄹ", "ㅄ", "ㅈㄴ", "ㅁㅊ",
  "fuck", "shit", "bitch", "asshole", "dick", "pussy", "cunt", "nigger", "nigga", "faggot", "whore", "slut", "porn"
];
/* 운영진/스태프를 사칭하는 닉네임은 못 쓰게 막아요 */
const RESERVED_NAMES = ["관리자", "운영자", "운영진", "스태프", "경비", "공지", "시스템", "admin", "administrator", "staff", "system", "moderator"];
const normText = (str) => String(str || "").toLowerCase().replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z0-9]/g, "");
const squash = (str) => str.replace(/(.)\1+/g, "$1");
const BAD_N = BAD_WORDS.map((w) => squash(normText(w)));
const RES_N = RESERVED_NAMES.map((w) => normText(w));
function hasBad(str) {
  const t = squash(normText(str));
  if (!t) return false;
  return BAD_N.some((w) => w && t.includes(w));
}
const NICK_MAX = 20;
const LINK_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|kr|io|me|co|ly|gg)\b)/i;
/* 닉네임 검사: 문제 없으면 null, 있으면 이유 문구 */
function nickProblem(nm) {
  if (!nm) return "닉네임을 입력해 주세요";
  if (Array.from(nm).length > NICK_MAX) return `닉네임은 ${NICK_MAX}자 이내로 해 주세요`;
  if (hasBad(nm)) return "사용할 수 없는 표현이 들어 있어요";
  const t = normText(nm);
  if (RES_N.some((w) => t === w || t.includes(w))) return "운영진을 사칭하는 닉네임은 쓸 수 없어요";
  return null;
}
/* 눈에 안 보이는 글자/제어문자를 지우고, 공백을 정리하고, 20자(이모지도 1자)로 자름 */
const tidyNick = (v) => Array.from(String(v || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "").replace(/\s+/g, " ").trim()).slice(0, NICK_MAX).join("");
/* 남이 보낸 닉네임/메시지가 규칙에 어긋나면 가려서 보여줘요 */
const cleanName = (n) => { const v = tidyNick(n); return (!v || hasBad(v) || RES_N.some((w) => normText(v).includes(w))) ? "관객" : v; };
const cleanMsg = (m) => hasBad(m) ? "(부적절한 표현이 가려졌어요)" : m;
/* 입력칸 글자를 쓰는 동안 규칙에 어긋나면 빨간색으로 바꿔요 */
function bindWarn(inp, problemFn) {
  if (!inp) return;
  const upd = () => {
    let bad = false;
    try { bad = !!problemFn(inp.value || ""); } catch (e) {}
    inp.style.color = bad ? "#e5232d" : "";
    inp.style.fontWeight = bad ? "700" : "";
  };
  inp.addEventListener("input", upd);
  upd();
}
const nickWarn = (v) => v.trim() && nickProblem(tidyNick(v));
const chatWarn = (v) => hasBad(v) || LINK_RE.test(v);
try { bindWarn($("nick"), nickWarn); } catch (e) {}
const CHAT_TTL = 6 * 3600 * 1000;                               /* 6시간 지난 메시지는 안 보여주고 서버에서도 지움 */
setInterval(() => { if (inGame) cleanupOldChat(); }, 20 * 60 * 1000);
async function cleanupOldChat() {
  try {
    const cutoff = serverNow() - CHAT_TTL - 5 * 60 * 1000;
    const snap = await get(query(chatRef, orderByChild("t"), endAt(cutoff), limitToFirst(100)));
    const keys = []; snap.forEach((c) => { keys.push(c.key); });
    if (keys.length) await Promise.allSettled(keys.map((k) => remove(ref(db, `rooms/${ROOM}/chat/${k}`))));
  } catch (e) { console.log("오래된 채팅 정리 실패(규칙 확인)", e); }
}

/* ============ 10. 온라인 플레이어 ============ */
const remotes = {};
let lastPlayers = {};
const sigOf = (d, id) => [d.name, d.c, d.hc, d.f, d.b, d.h].join("|") + (ADMINS.has(id) ? "|A" : "");
function spawnRemote(d, id) {
  const g = makeAvatar(cleanName(d.name) || "관객", {
    shirt: hexOf(okHex(d.c, "#ffffff")), hair: hexOf(okHex(d.hc, "#4a3426")),
    face: d.f | 0, blush: !!d.b, hs: d.h | 0, admin: ADMINS.has(id)
  });
  g.position.set(d.x || 0, d.y || 0, d.z || 0);
  scene.add(g);
  return { g, sig: sigOf(d, id), speed: 0 };
}
function applyPlayers(v) {
  for (const id of Object.keys(remotes)) {
    if (!v[id]) { scene.remove(remotes[id].g); delete remotes[id]; }
  }
  if (!inGame) return;
  for (const id of Object.keys(v)) {
    if (id === myId) continue;
    const d = v[id];
    if (!d) continue;
    let r = remotes[id];
    if (!r || r.sig !== sigOf(d, id)) {
      if (r) scene.remove(r.g);
      r = remotes[id] = spawnRemote(d, id);
    }
    Object.assign(r, { tx: d.x || 0, ty: d.y || 0, tz: d.z || 0, try_: d.ry || 0, em: d.em || "", et: d.et || 0, t: d.t || serverNow() });
  }
}
ready.then(() => {
  onValue(playersRef, (snap) => { lastPlayers = snap.val() || {}; applyPlayers(lastPlayers); });
});

let lastSend = 0, lastForce = 0, lastSent = "";
function sendState(force) {
  if (!inGame || !myRef) return;
  const n = performance.now();
  if (!force && n - lastSend < 100) return;
  const key = [me.x.toFixed(2), me.y.toFixed(2), me.z.toFixed(2), me.ry.toFixed(2), myEm, myEt].join();
  if (!force && key === lastSent && n - lastForce < 5000) return;
  lastSend = n; lastSent = key; if (n - lastForce >= 5000) lastForce = n;
  set(myRef, {
    name: myName, c: cust.shirt, hc: cust.hair, f: cust.face, h: cust.hs, b: cust.blush ? 1 : 0,
    x: me.x, y: me.y, z: me.z, ry: me.ry, em: myEm, et: myEt, t: serverTimestamp()
  }).catch((e) => { console.log("저장 실패", e); });
}
function leave() { if (myRef) { try { remove(myRef); } catch (e) {} } }
addEventListener("pagehide", leave);

/* ============ 10.5 꾸미기 화면 (이름 입력 화면에 자동 추가) ============ */
let pRenderer = null, pScene = null, pCam = null, pAvatar = null;
function rebuildPreview() {
  if (!pScene) return;
  if (pAvatar) pScene.remove(pAvatar);
  pAvatar = makeAvatar("", avatarOpts());
  pScene.add(pAvatar);
}
function buildCustomUI() {
  const enterBtn = $("enterBtn");
  if (!enterBtn || !enterBtn.parentNode) return;
  const panel = document.createElement("div");
  panel.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;margin:10px auto;color:#fff;font:600 13px sans-serif;max-width:520px;";

  const pc = document.createElement("canvas");
  pc.style.cssText = "width:150px;height:190px;border-radius:14px;background:rgba(255,255,255,.12);flex:none;";
  panel.appendChild(pc);
  pRenderer = new THREE.WebGLRenderer({ canvas: pc, alpha: true, antialias: true });
  pRenderer.setPixelRatio(2);
  pRenderer.setSize(150, 190, false);
  pScene = new THREE.Scene();
  pCam = new THREE.PerspectiveCamera(35, 150 / 190, 0.1, 50);
  pCam.position.set(0, 1.05, 5.0);
  pCam.lookAt(0, 1.0, 0);
  rebuildPreview();

  const col = document.createElement("div");
  col.style.cssText = "display:flex;flex-direction:column;gap:6px;align-items:flex-start;";
  panel.appendChild(col);
  const row = (label) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;align-items:center;gap:5px;flex-wrap:wrap;max-width:330px;";
    const l = document.createElement("span"); l.textContent = label; l.style.cssText = "min-width:44px;opacity:.85;";
    wrap.appendChild(l); col.appendChild(wrap); return wrap;
  };
  const faceRow = row("표정");
  const blushRow = row("볼터치");
  const hairRow = row("머리");
  const hcRow = row("머리색");
  const shirtRow = row("옷 색");
  const faceBtns = [], hairBtns = [], hcBtns = [], shirtBtns = [], customBtns = [];
  const blushBtn = document.createElement("button");
  const OFF = "rgba(255,255,255,.25)";
  const mark = () => {
    faceBtns.forEach((b, i) => b.style.borderColor = i === cust.face ? "#fff" : OFF);
    hairBtns.forEach((b, i) => b.style.borderColor = i === cust.hs ? "#fff" : OFF);
    hcBtns.forEach((b, i) => b.style.borderColor = HAIR_COLORS[i] === cust.hair ? "#fff" : OFF);
    shirtBtns.forEach((b, i) => b.style.borderColor = SHIRT_COLORS[i] === cust.shirt ? "#fff" : OFF);
    customBtns.forEach((o) => { const inList = o.list.includes(cust[o.key]); o.btn.style.borderColor = inList ? OFF : "#fff"; o.btn.title = inList ? "" : cust[o.key]; });
    blushBtn.style.borderColor = cust.blush ? "#fff" : OFF;
    blushBtn.textContent = cust.blush ? "있음" : "없음";
  };
  const changed = () => { saveCust(); rebuildPreview(); mark(); };
  const textBtn = (label, arr, rowEl, onClick) => {
    const b = document.createElement("button");
    b.textContent = label; b.type = "button";
    b.style.cssText = "min-width:40px;height:32px;padding:0 8px;border-radius:10px;border:3px solid;background:rgba(0,0,0,.35);color:#fff;font:600 13px sans-serif;";
    b.addEventListener("click", onClick);
    rowEl.appendChild(b); if (arr) arr.push(b); return b;
  };
  FACES.forEach((f, i) => textBtn(f, faceBtns, faceRow, () => { cust.face = i; changed(); }));
  HAIRS.forEach((h, i) => textBtn(h, hairBtns, hairRow, () => { cust.hs = i; changed(); }));
  blushBtn.type = "button";
  blushBtn.style.cssText = "min-width:56px;height:32px;padding:0 8px;border-radius:10px;border:3px solid;background:rgba(0,0,0,.35);color:#fff;font:600 13px sans-serif;";
  blushBtn.addEventListener("click", () => { cust.blush = !cust.blush; changed(); });
  blushRow.appendChild(blushBtn);
  const sw = (arr, list, key, rowEl) => list.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.style.cssText = `width:26px;height:26px;border-radius:50%;border:3px solid;background:${c};padding:0;`;
    b.addEventListener("click", () => { cust[key] = c; changed(); });
    rowEl.appendChild(b); arr.push(b);
  });
  sw(hcBtns, HAIR_COLORS, "hair", hcRow);
  sw(shirtBtns, SHIRT_COLORS, "shirt", shirtRow);
  const customBtn = (list, key, rowEl, title) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", title + " 직접 고르기");
    b.style.cssText = "width:26px;height:26px;border-radius:50%;border:3px solid;background:conic-gradient(#f33,#fc3,#3d5,#3cf,#63f,#f3c,#f33);padding:0;";
    b.addEventListener("click", () => {
      openColorPicker(title, cust[key], (hex, done) => { cust[key] = hex; if (done) changed(); else { rebuildPreview(); } }, pc);
    });
    rowEl.appendChild(b); customBtns.push({ btn: b, list, key });
  };
  customBtn(HAIR_COLORS, "hair", hcRow, "머리색");
  customBtn(SHIRT_COLORS, "shirt", shirtRow, "옷 색");
  mark();
  enterBtn.parentNode.insertBefore(panel, enterBtn);
}
try { buildCustomUI(); } catch (e) { console.log("꾸미기 UI 오류", e); }

/* ============ 10.7 폰 + 채팅 ============ */
const CHAT_MAX = 60;
const chatRef = ref(db, `rooms/${ROOM}/chat`);
const chatLog = [];
let chatSince = Infinity;                                       /* 사이트에 새로 접속한 시각 (이전 채팅은 건너뜀) */
let enterAt = Infinity;                                         /* 공연장에 들어온 시각 (이전 메시지는 머리 위 말풍선/알림으로 안 띄움) */
let tkOpen = null;                                              /* 지금 크게 보는 티켓 {d, type} */
let tkFilter = "all", tkSort = "new";                           /* 티켓 목록: 종류 필터 / 날짜 정렬 */
let chatUnread = 0, phoneOpen = false, phoneView = "home", lastChatSend = 0, lastChatText = "";
const PH = {};
const mk = (tag, css, text) => {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text !== undefined) e.textContent = text;
  return e;
};
const hhmm = (t) => { try { return new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }); } catch (e) { return ""; } };

/* 아바타 머리 위 말풍선 */
function showBubble(group, text) {
  if (!group) return;
  if (group.userData.bubble) {
    const o = group.userData.bubble;
    group.remove(o); o.material.map.dispose(); o.material.dispose();
  }
  const t = text.length > 40 ? text.slice(0, 40) + "…" : text;
  const c = document.createElement("canvas"); c.width = 512; c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(255,255,255,0.96)";
  x.beginPath(); if (x.roundRect) x.roundRect(6, 6, 500, 94, 34); else x.rect(6, 6, 500, 94); x.fill();
  x.beginPath(); x.moveTo(236, 98); x.lineTo(256, 124); x.lineTo(276, 98); x.closePath(); x.fill();
  x.fillStyle = "#222"; x.font = "bold 36px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(t, 256, 54, 470);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  sp.scale.set(4.2, 1.05, 1); sp.position.y = 3.35; sp.renderOrder = 10;
  group.add(sp); group.userData.bubble = sp;
  setTimeout(() => {
    if (group.userData.bubble === sp) { group.remove(sp); sp.material.map.dispose(); sp.material.dispose(); group.userData.bubble = null; }
  }, 6000);
}

/* 화면 왼쪽 아래에 잠깐 뜨는 채팅 */
function feedLine(msg) {
  if (!PH.feed) return;
  const l = mk("div", "background:rgba(0,0,0,.5);color:#fff;font:600 13px sans-serif;padding:5px 10px;border-radius:12px;max-width:62vw;word-break:break-all;transition:opacity .6s;");
  const n = mk("span", "color:#ffd93d;margin-right:6px;", msg.n);
  if (ADMINS.has(msg.u)) l.appendChild(mk("span", "background:#e5484d;color:#fff;border-radius:6px;padding:1px 5px;margin-right:5px;font:700 11px sans-serif;", "운영자"));
  l.appendChild(n); l.appendChild(document.createTextNode(msg.m));
  PH.feed.appendChild(l);
  while (PH.feed.children.length > 4) PH.feed.removeChild(PH.feed.firstChild);
  setTimeout(() => { l.style.opacity = "0"; setTimeout(() => l.remove(), 700); }, 7000);
}

function chatRow(msg) {
  const mine = msg.u === myId;
  const row = mk("div", `display:flex;flex-direction:column;align-items:${mine ? "flex-end" : "flex-start"};margin:6px 0;`);
  if (!mine) {
    const nm = mk("div", "font:600 11px sans-serif;color:#667;margin:0 6px 2px;", "");
    if (ADMINS.has(msg.u)) nm.appendChild(mk("span", "background:#e5484d;color:#fff;border-radius:6px;padding:1px 5px;margin-right:4px;font:700 10px sans-serif;", "운영자"));
    nm.appendChild(document.createTextNode(msg.n));
    row.appendChild(nm);
  }
  const line = mk("div", `display:flex;align-items:flex-end;gap:5px;flex-direction:${mine ? "row-reverse" : "row"};`);
  line.appendChild(mk("div", `background:${mine ? "#4d96ff" : "#fff"};color:${mine ? "#fff" : "#222"};font:500 14px sans-serif;padding:7px 11px;border-radius:16px;max-width:170px;word-break:break-all;box-shadow:0 1px 2px rgba(0,0,0,.12);`, msg.m));
  line.appendChild(mk("div", "font:10px sans-serif;color:#99a;", hhmm(msg.t)));
  row.appendChild(line);
  return row;
}
function renderChat() {
  if (!PH.list) return;
  PH.list.textContent = "";
  chatLog.forEach((m) => PH.list.appendChild(chatRow(m)));
  PH.list.scrollTop = PH.list.scrollHeight;
  PH.count.textContent = `접속 ${Object.keys(lastPlayers).length}명`;
}
function setBadge() {
  PH.badge.style.display = chatUnread > 0 && !phoneOpen ? "block" : "none";
  PH.badge.textContent = chatUnread > 9 ? "9+" : String(chatUnread);
}
function showView(v) {
  phoneView = v;
  PH.home.style.display = v === "home" ? "flex" : "none";
  PH.chat.style.display = v === "chat" ? "flex" : "none";
  PH.ticket.style.display = v === "ticket" ? "flex" : "none";
  PH.me.style.display = v === "me" ? "flex" : "none";
  PH.gb.style.display = v === "gb" ? "flex" : "none";
  PH.pg.style.display = v === "pg" ? "flex" : "none";
  if (EXT.onView[v]) { try { EXT.onView[v](); } catch (e) { console.log("폰 화면 오류", e); } }
  if (v === "ticket") { tkOpen = null; renderTickets(); }
  if (v === "me") renderMe();
  if (v === "chat") { chatUnread = 0; setBadge(); renderChat(); }
}
function openPhone() { phoneOpen = true; PH.panel.style.display = "block"; chatUnread = 0; setBadge(); showView(phoneView); }
function closePhone() { phoneOpen = false; PH.panel.style.display = "none"; try { PH.input.blur(); } catch (e) {} setBadge(); }

async function sendChat() {
  const text = (PH.input.value || "").trim().slice(0, 100);
  if (!text || !inGame || !myId) return;
  const n = Date.now();
  if (n - lastChatSend < 1000) { toast("조금 천천히 보내 주세요"); return; }
  if (hasBad(text)) { toast("사용할 수 없는 표현이 들어 있어요"); return; }
  if (LINK_RE.test(text)) { toast("링크는 보낼 수 없어요"); return; }
  if (text === lastChatText && n - lastChatSend < 10000) { toast("같은 말을 계속 보낼 수 없어요"); return; }
  lastChatText = text;
  lastChatSend = n;
  PH.input.value = "";
  try {
    await push(chatRef, { u: myId, n: myName, m: text, t: serverTimestamp() });
  } catch (e) {
    console.log("채팅 전송 실패", e);
    toast("채팅을 보낼 수 없어요 (Firebase 규칙 확인 필요)");
  }
}

function onChat(msg) {
  const fresh = serverNow() - msg.t < 10000 && msg.t >= enterAt;   /* 입장 전에 쓴 메시지는 말풍선·알림 없음 */
  if (phoneOpen && phoneView === "chat") {
    PH.list.appendChild(chatRow(msg));
    while (PH.list.children.length > CHAT_MAX) PH.list.removeChild(PH.list.firstChild);
    PH.list.scrollTop = PH.list.scrollHeight;
  } else if (inGame && fresh && msg.u !== myId) {
    chatUnread++; setBadge();
  }
  if (inGame && fresh) {
    feedLine(msg);
    const g = msg.u === myId ? avatar.g : (remotes[msg.u] && remotes[msg.u].g);
    showBubble(g, msg.m);
  }
}

/* ---- 내 정보 앱 ---- */
const FX_KEY = "fxq_v1", ST_KEY = "status_v1";
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let fxQuality = lsGet(FX_KEY, "mid");     /* 효과 품질: high / mid / off (무대 효과 만들 때 사용) */
let myStatus = lsGet(ST_KEY, "");
const ME = {};
function meRow(title) {
  const box = mk("div", "background:#fff;border-radius:14px;padding:10px 12px;margin:8px 0;box-shadow:0 1px 3px rgba(0,0,0,.1);");
  box.appendChild(mk("div", "font:700 12px sans-serif;color:#667;margin-bottom:6px;", title));
  return box;
}
function meInputRow(max, placeholder, onSave) {
  const row = mk("div", "display:flex;gap:6px;");
  const inp = mk("input", "flex:1;min-width:0;border:1px solid #ccd;border-radius:12px;padding:7px 10px;font-size:16px;outline:none;");
  inp.type = "text"; inp.maxLength = max; inp.placeholder = placeholder;
  const b = mk("button", "flex:none;border:0;border-radius:12px;background:#4d96ff;color:#fff;font:700 13px sans-serif;padding:0 12px;", "저장");
  b.type = "button"; b.addEventListener("click", () => onSave(inp.value));
  row.appendChild(inp); row.appendChild(b);
  return { row, inp };
}
function buildMeView() {
  const v = mk("div", "flex:1;display:none;flex-direction:column;min-height:0;");
  const head = mk("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = mk("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button"; back.addEventListener("click", () => showView("home"));
  head.appendChild(back); head.appendChild(mk("div", "font:700 14px sans-serif;color:#222;flex:1;", "내 정보"));
  v.appendChild(head);
  const body = mk("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 12px 12px;min-height:0;");

  /* 프로필 카드 */
  const card = mk("div", "display:flex;align-items:center;gap:12px;background:#fff;border-radius:14px;padding:12px;margin:8px 0;box-shadow:0 1px 3px rgba(0,0,0,.1);");
  ME.face = mk("div", "flex:none;width:56px;height:56px;border-radius:50%;border:2px solid #ddd;font:700 22px sans-serif;line-height:56px;text-align:center;");
  const info = mk("div", "min-width:0;");
  ME.name = mk("div", "font:700 17px sans-serif;color:#222;word-break:break-all;", "");
  ME.status = mk("div", "font:13px sans-serif;color:#667;margin-top:3px;word-break:break-all;", "");
  info.appendChild(ME.name); info.appendChild(ME.status);
  card.appendChild(ME.face); card.appendChild(info);
  body.appendChild(card);

  /* 닉네임 */
  const nb = meRow("닉네임");
  const nr = meInputRow(NICK_MAX, "닉네임 (20자 이내)", (val) => {
    const nm = tidyNick(val);
    const pb = nickProblem(nm);
    if (pb) { toast(pb); return; }
    myName = nm; sendState(true); renderMe(); toast("닉네임을 바꿨어요 (이미 받은 티켓은 그대로예요)");
  });
  ME.nick = nr.inp; bindWarn(ME.nick, nickWarn); nb.appendChild(nr.row); body.appendChild(nb);

  /* 상태 메시지 */
  const sb = meRow("상태 메시지");
  const sr = meInputRow(30, "한 줄 소개 (30자 이내)", (val) => {
    myStatus = val.trim().slice(0, 30); lsSet(ST_KEY, myStatus); renderMe(); toast("상태 메시지를 저장했어요");
  });
  ME.stIn = sr.inp; sb.appendChild(sr.row);
  sb.appendChild(mk("div", "font:11px sans-serif;color:#99a;margin-top:5px;", "지금은 내 화면에만 보여요 (다른 사람에게 보이게 하는 건 준비 중)"));
  body.appendChild(sb);

  /* 포인트 / 오늘 티켓 */
  const pb = meRow("보유 포인트");
  pb.appendChild(mk("div", "font:600 14px sans-serif;color:#223;", "준비 중"));
  body.appendChild(pb);
  const tb = meRow("오늘 티켓");
  ME.tk = mk("div", "font:600 14px sans-serif;color:#223;", "");
  tb.appendChild(ME.tk); body.appendChild(tb);

  /* 효과 품질 */
  const fb = meRow("효과 품질 (아이패드가 느리면 낮추세요)");
  const seg = mk("div", "display:flex;gap:6px;");
  ME.fx = {};
  [["high", "높음"], ["mid", "보통"], ["off", "끔"]].forEach(([k, nm]) => {
    const b = mk("button", "flex:1;border:0;border-radius:12px;padding:8px 0;font:700 13px sans-serif;", nm);
    b.type = "button";
    b.addEventListener("click", () => { fxQuality = k; lsSet(FX_KEY, k); renderMe(); });
    ME.fx[k] = b; seg.appendChild(b);
  });
  fb.appendChild(seg);
  fb.appendChild(mk("div", "font:11px sans-serif;color:#99a;margin-top:5px;", "무대 효과가 생기면 적용돼요"));
  body.appendChild(fb);

  /* 꾸미기 변경 */
  const cb = meRow("꾸미기");
  ME.cust = mk("button", "width:100%;border:0;border-radius:12px;background:#eef1f6;color:#223;font:700 13px sans-serif;padding:10px 0;", "🧑 캐릭터 변경 (꾸미기 화면으로 이동)");
  ME.cust.type = "button";
  let armed = 0;
  ME.cust.addEventListener("click", () => {
    if (Date.now() - armed < 4000) { armed = 0; $("exitBtn").click(); setScreen("custom"); return; }
    armed = Date.now(); ME.cust.textContent = "한 번 더 누르면 꾸미기 화면으로 가요"; ME.cust.style.background = "#ffe3e3";
    setTimeout(() => { if (armed) { armed = 0; ME.cust.textContent = "🧑 캐릭터 변경 (꾸미기 화면으로 이동)"; ME.cust.style.background = "#eef1f6"; } }, 4000);
  });
  cb.appendChild(ME.cust); body.appendChild(cb);

  v.appendChild(body);
  v._body = body;                                               /* 로그인/운영자 창이 꾸미기 바로 아래에 붙도록 */
  return v;
}
function renderMe() {
  if (!ME.name) return;
  ME.face.style.background = cust.shirt;
  ME.face.textContent = FACES[cust.face | 0] || "😊";
  ME.name.textContent = myName || "관객";
  ME.status.textContent = myStatus || "상태 메시지가 없어요";
  if (document.activeElement !== ME.nick) ME.nick.value = myName || "";
  if (document.activeElement !== ME.stIn) ME.stIn.value = myStatus;
  const t = loadTickets()[todayKey()] || {};
  const list = [t.standing && "스탠딩", t.seat && "지정석"].filter(Boolean);
  ME.tk.textContent = list.length ? list.join(" · ") : "없음";
  for (const k of Object.keys(ME.fx)) {
    const on = k === fxQuality;
    ME.fx[k].style.background = on ? "#4d96ff" : "#eef1f6";
    ME.fx[k].style.color = on ? "#fff" : "#223";
  }
}

function buildPhone() {
  /* 버튼 */
  const btn = mk("button", "position:fixed;left:14px;top:118px;width:48px;height:48px;border-radius:15px;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:24px;z-index:40;display:none;", "📱");
  btn.type = "button";
  const badge = mk("span", "position:absolute;right:-5px;top:-5px;min-width:20px;height:20px;line-height:20px;border-radius:10px;background:#ff4d4d;color:#fff;font:700 11px sans-serif;text-align:center;display:none;", "0");
  btn.appendChild(badge);
  document.body.appendChild(btn);
  PH.btn = btn; PH.badge = badge;

  /* 화면 왼쪽 아래 채팅 피드 */
  PH.feed = mk("div", "position:fixed;left:12px;bottom:250px;z-index:30;display:flex;flex-direction:column;gap:4px;pointer-events:none;");
  document.body.appendChild(PH.feed);

  /* 폰 본체 */
  const panel = mk("div", "position:fixed;left:50%;bottom:14px;transform:translateX(-50%);width:min(88vw,300px);height:min(68vh,560px);z-index:50;display:none;");
  const body = mk("div", "width:100%;height:100%;box-sizing:border-box;background:#14161a;border-radius:38px;padding:10px;box-shadow:0 8px 30px rgba(0,0,0,.55);border:2px solid #2b2f36;");
  const screen = mk("div", "width:100%;height:100%;background:#eef1f6;border-radius:29px;overflow:hidden;display:flex;flex-direction:column;position:relative;");

  const status = mk("div", "flex:none;height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;font:700 12px sans-serif;color:#222;position:relative;");
  const clock = mk("span", "", "");
  const notch = mk("div", "position:absolute;left:50%;top:7px;transform:translateX(-50%);width:62px;height:16px;border-radius:9px;background:#14161a;");
  const closeBtn = mk("button", "border:0;background:none;font:700 15px sans-serif;color:#222;padding:0;", "✕");
  closeBtn.type = "button"; closeBtn.addEventListener("click", closePhone);
  status.appendChild(clock); status.appendChild(notch); status.appendChild(closeBtn);
  screen.appendChild(status);
  setInterval(() => { clock.textContent = hhmm(Date.now()); }, 1000);
  clock.textContent = hhmm(Date.now());

  /* 홈 화면 */
  const home = mk("div", "flex:1;display:flex;flex-wrap:wrap;align-content:flex-start;gap:14px 10px;padding:22px 16px;background:linear-gradient(160deg,#cfe3ff,#f3e6ff);");
  const apps = [["💬", "채팅", "chat"], ["🎫", "티켓", "ticket"], ["📝", "방명록", "gb"], ["📷", "사진첩", "pg"], ["🎵", "곡 예약", ""], ["🛍️", "상점", ""], ["👤", "내 정보", "me"]];
  apps.forEach(([ic, nm, go]) => {
    const a = mk("button", "width:60px;border:0;background:none;padding:0;display:flex;flex-direction:column;align-items:center;gap:5px;");
    a.type = "button";
    a.appendChild(mk("div", `width:54px;height:54px;border-radius:15px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.18);font-size:28px;line-height:54px;text-align:center;${go ? "" : "opacity:.55;"}`, ic));
    a.appendChild(mk("div", "font:600 11px sans-serif;color:#223;", nm));
    a.addEventListener("click", () => { if (go) showView(go); else toast(nm + " 기능은 준비 중이에요"); });
    home.appendChild(a);
  });
  screen.appendChild(home);

  /* 채팅 앱 */
  const chat = mk("div", "flex:1;display:none;flex-direction:column;min-height:0;");
  const head = mk("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = mk("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button"; back.addEventListener("click", () => showView("home"));
  head.appendChild(back);
  head.appendChild(mk("div", "font:700 14px sans-serif;color:#222;flex:1;", "공연장 채팅"));
  const count = mk("div", "font:600 11px sans-serif;color:#889;", "접속 0명");
  head.appendChild(count);
  chat.appendChild(head);
  const list = mk("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 10px;min-height:0;");
  chat.appendChild(list);
  const bar = mk("div", "flex:none;display:flex;gap:6px;padding:8px 10px;background:#fff;border-top:1px solid #dde;");
  const input = mk("input", "flex:1;min-width:0;border:1px solid #ccd;border-radius:16px;padding:8px 12px;font-size:16px;outline:none;");
  input.type = "text"; input.maxLength = 100; input.placeholder = "메시지 입력";
  bindWarn(input, chatWarn);
  input.setAttribute("enterkeyhint", "send");
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); sendChat(); } });
  const send = mk("button", "flex:none;border:0;border-radius:16px;background:#4d96ff;color:#fff;font:700 14px sans-serif;padding:0 14px;", "전송");
  send.type = "button"; send.addEventListener("click", sendChat);
  bar.appendChild(input); bar.appendChild(send);
  chat.appendChild(bar);
  screen.appendChild(chat);

  /* 티켓 앱 */
  const tview = mk("div", "flex:1;display:none;flex-direction:column;min-height:0;");
  const thead = mk("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const tback = mk("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  tback.type = "button"; tback.addEventListener("click", () => showView("home"));
  thead.appendChild(tback);
  thead.appendChild(mk("div", "font:700 14px sans-serif;color:#222;flex:1;", "내 티켓"));
  tview.appendChild(thead);
  const tlist = mk("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 12px;min-height:0;");
  tview.appendChild(tlist);
  screen.appendChild(tview);
  const mview = buildMeView();
  screen.appendChild(mview);
  const gbview = mk("div", "flex:1;display:none;flex-direction:column;min-height:0;");
  screen.appendChild(gbview);
  const pgview = mk("div", "flex:1;display:none;flex-direction:column;min-height:0;");
  screen.appendChild(pgview);

  /* 아래 홈 바 */
  const homeBar = mk("div", "flex:none;height:20px;display:flex;align-items:center;justify-content:center;background:#fff;");
  const pill = mk("button", "width:90px;height:5px;border-radius:3px;border:0;background:#333;padding:0;");
  pill.type = "button"; pill.addEventListener("click", () => showView("home"));
  homeBar.appendChild(pill);
  screen.appendChild(homeBar);

  body.appendChild(screen); panel.appendChild(body);
  document.body.appendChild(panel);
  Object.assign(PH, { panel, home, chat, list, input, count, ticket: tview, tlist, me: mview, gb: gbview, pg: pgview });
  btn.addEventListener("click", () => { phoneOpen ? closePhone() : openPhone(); });

  /* 들어가 있을 때만 버튼 보이기 */
  setInterval(() => {
    btn.style.display = inGame ? "block" : "none";
    if (!inGame) { if (phoneOpen) closePhone(); PH.feed.textContent = ""; chatUnread = 0; setBadge(); enterAt = serverNow(); }   /* 입장 시각 기록 */
  }, 400);
}
try { buildPhone(); } catch (e) { console.log("폰 UI 오류", e); }
ready.then(() => {
  chatSince = serverNow();                                       /* 새로 접속한 시각부터의 채팅만 */
  onChildAdded(query(chatRef, limitToLast(CHAT_MAX)), (snap) => {
    const v = snap.val();
    if (!v || typeof v.m !== "string") return;
    const msg = { k: snap.key, u: v.u, n: cleanName(v.n), m: cleanMsg(v.m.slice(0, 100)), t: v.t || serverNow() };
    if (serverNow() - msg.t > CHAT_TTL) return;                  /* 너무 오래된 메시지는 건너뜀 */
    if (msg.t < chatSince) return;                               /* 사이트에 새로 접속하기 전 메시지는 안 보여줌 */
    chatLog.push(msg);
    if (chatLog.length > CHAT_MAX) chatLog.shift();
    try { onChat(msg); } catch (e) { console.log("채팅 표시 오류", e); }
  }, (err) => { console.log("채팅 읽기 실패", err); });
}).catch(() => {});

/* ============ 10.8 티켓 부스 / 출입구 문 / 티켓 확인 ============ */
const TK_KEY = "tickets_v1";
const TYPE_NAME = { standing: "스탠딩", seat: "지정석" };
const todayKey = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
function loadTickets() { try { return JSON.parse(localStorage.getItem(TK_KEY) || "{}") || {}; } catch (e) { return {}; } }
function saveTickets(o) { try { localStorage.setItem(TK_KEY, JSON.stringify(o)); } catch (e) {} }
function giveTicket(type) {
  const all = loadTickets(), d = todayKey();
  all[d] = all[d] || {};
  if (all[d][type]) { toast(`오늘 ${TYPE_NAME[type]} 티켓은 이미 받았어요`); return; }
  const code = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0");
  all[d][type] = { no: (type === "standing" ? "S-" : "R-") + d.slice(5).replace("-", "") + "-" + code, name: myName || "관객" };   /* 번호: 종류-월일-랜덤4자리 */
  saveTickets(all);
  toast(`🎫 ${TYPE_NAME[type]} 티켓을 받았어요 (${d})`);
}
const TK_FRONT_IMG = "./ticket_front.png";                      /* 티켓 앞면 그림 (GitHub에 이 이름으로 올리면 자동 적용) */
const WEEKDAY = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
function ticketCard(d, type, t, isToday, W = 230) {
  const H = Math.round(W * 86 / 54);                    /* 실물 티켓 비율 */
  const wrap = mk("div", `width:${W}px;height:${H}px;margin:14px auto;perspective:900px;cursor:pointer;${isToday ? "" : "opacity:.6;"}`);
  const inner = mk("div", "position:relative;width:100%;height:100%;transition:transform .6s;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;");
  const faceCss = "position:absolute;inset:0;border-radius:15px;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 3px 10px rgba(0,0,0,.25);";
  /* 앞면: 내가 그린 그림 (없으면 보라색 바탕) */
  const front = mk("div", faceCss + "background:linear-gradient(160deg,#2b1f4a,#5a3a8a 55%,#a24a8f);display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.8);font:600 15px sans-serif;text-align:center;line-height:1.5;", "LUCY\nCONCERT");
  front.style.whiteSpace = "pre-line";
  const img = document.createElement("img");
  img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;";
  img.onerror = () => img.remove();
  img.src = TK_FRONT_IMG;
  front.appendChild(img);
  /* 뒷면 */
  const back = mk("div", faceCss + "background:linear-gradient(180deg,#fff 40%,#e4e2fa);transform:rotateY(180deg);");
  back.appendChild(mk("div", "height:15%;background:#2a1c2c;color:#fff;display:flex;align-items:center;justify-content:center;font:600 21px serif;letter-spacing:2px;", "TICKET"));
  const info = mk("div", "padding:16px 18px 0;color:#111;");
  const wd = WEEKDAY[new Date(d + "T00:00:00Z").getUTCDay()];
  info.appendChild(mk("div", "font:700 15px sans-serif;line-height:1.5;", TYPE_NAME[type]));
  info.appendChild(mk("div", "font:700 15px sans-serif;line-height:1.5;", `${d} [${wd}]`));
  info.appendChild(mk("div", "font:700 15px sans-serif;line-height:1.5;", "KSPO DOME"));
  info.appendChild(mk("div", "font:700 13px sans-serif;line-height:1.3;", "(올림픽체조경기장)"));
  info.appendChild(mk("div", "font:800 22px sans-serif;line-height:1.3;margin-top:12px;word-break:break-all;", t.name || "관객"));
  back.appendChild(info);
  back.appendChild(mk("div", "position:absolute;left:18px;right:18px;top:62%;height:1px;background:#222;"));
  back.appendChild(mk("div", "position:absolute;left:18px;bottom:12px;font:600 11px monospace;color:#8a86a8;", "No. " + t.no));
  back.appendChild(mk("div", "position:absolute;right:18px;bottom:12px;font:700 10px sans-serif;color:#8a86a8;", "비공식 팬 프로젝트"));
  inner.appendChild(front); inner.appendChild(back); wrap.appendChild(inner);
  let flipped = false;
  wrap.addEventListener("click", () => { flipped = !flipped; inner.style.transform = flipped ? "rotateY(180deg)" : ""; });
  return wrap;
}
function renderTickets() {
  if (!PH.tlist) return;
  PH.tlist.textContent = "";
  const all = loadTickets(), today = todayKey();
  /* 크게 보기: 티켓 카드 (누르면 뒤집힘) */
  if (tkOpen && all[tkOpen.d] && all[tkOpen.d][tkOpen.type]) {
    const back = mk("button", "border:0;background:none;color:#4d96ff;font:700 14px sans-serif;padding:8px 2px;", "← 목록으로");
    back.type = "button";
    back.addEventListener("click", () => { tkOpen = null; renderTickets(); });
    PH.tlist.appendChild(back);
    PH.tlist.appendChild(ticketCard(tkOpen.d, tkOpen.type, all[tkOpen.d][tkOpen.type], tkOpen.d === today));
    PH.tlist.appendChild(mk("div", "font:12px sans-serif;color:#889;text-align:center;margin-bottom:10px;", "카드를 누르면 뒤집혀요"));
    return;
  }
  tkOpen = null;
  /* 목록: 간단히 한 줄씩 (종류 필터 + 날짜 정렬) */
  const items = [];
  for (const d of Object.keys(all)) for (const type of ["standing", "seat"]) {
    if (all[d][type]) items.push({ d, type, t: all[d][type] });
  }
  const total = items.length;
  if (total) {
    const bar = mk("div", "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0 2px;");
    const chip = (label, on, fn) => {
      const b = mk("button", `border:0;border-radius:14px;padding:6px 11px;font:700 12px sans-serif;background:${on ? "#4d96ff" : "#e6e9f0"};color:${on ? "#fff" : "#556"};`, label);
      b.type = "button"; b.addEventListener("click", fn); return b;
    };
    for (const [k, label] of [["all", "전체"], ["standing", "스탠딩"], ["seat", "지정석"]])
      bar.appendChild(chip(label, tkFilter === k, () => { tkFilter = k; renderTickets(); }));
    bar.appendChild(mk("div", "flex:1;"));
    bar.appendChild(chip(tkSort === "new" ? "최신순 ↓" : "오래된순 ↑", false, () => { tkSort = tkSort === "new" ? "old" : "new"; renderTickets(); }));
    PH.tlist.appendChild(bar);
  }
  const shown = items.filter((it) => tkFilter === "all" || it.type === tkFilter);
  shown.sort((x, y) => {
    const c = x.d < y.d ? -1 : x.d > y.d ? 1 : (x.type === y.type ? 0 : x.type === "standing" ? -1 : 1);
    return tkSort === "new" ? -c : c;
  });
  for (const { d, type, t } of shown) {
    const row = mk("div", `display:flex;align-items:center;background:#fff;border-radius:14px;margin:8px 0;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.15);cursor:pointer;${d === today ? "" : "opacity:.65;"}`);
    row.appendChild(mk("div", `align-self:stretch;width:10px;background:${type === "standing" ? "#4d96ff" : "#ffb84d"};`));
    const body = mk("div", "padding:10px 12px;flex:1;min-width:0;");
    body.appendChild(mk("div", "font:700 15px sans-serif;color:#222;", TYPE_NAME[type] + " 티켓"));
    body.appendChild(mk("div", "font:12px sans-serif;color:#667;margin-top:3px;", `${d}${d === today ? "  ·  오늘" : ""}`));
    body.appendChild(mk("div", "font:600 12px monospace;color:#99a;margin-top:2px;", "No. " + t.no));
    row.appendChild(body);
    row.appendChild(mk("div", "flex:none;padding:0 14px;font:700 20px sans-serif;color:#bbc;", "›"));
    row.addEventListener("click", () => { tkOpen = { d, type }; renderTickets(); PH.tlist.scrollTop = 0; });
    PH.tlist.appendChild(row);
  }
  if (!total) PH.tlist.appendChild(mk("div", "font:13px sans-serif;color:#889;text-align:center;padding:30px 10px;", "받은 티켓이 없어요. 티켓 부스에서 받아 보세요."));
  else if (!shown.length) PH.tlist.appendChild(mk("div", "font:13px sans-serif;color:#889;text-align:center;padding:30px 10px;", `${TYPE_NAME[tkFilter]} 티켓이 없어요.`));
}
/* ---- 티켓 확인 창: 큰 확인기에 카드를 끌어다 대면 초록불 ---- */
let tkCheckBusy = false;
function readerSVG() {
  return `<svg viewBox="0 0 300 300" width="260" height="260" style="position:absolute;left:0;top:0;">
<rect x="60" y="30" width="180" height="250" rx="22" fill="#3b4048"/>
<rect x="72" y="42" width="156" height="226" rx="16" fill="#2a2e34"/>
<rect id="rdScr" x="86" y="56" width="128" height="62" rx="9" fill="#2b3a55"/>
<text id="rdTxt" x="150" y="94" font-size="14" font-weight="700" fill="#fff" text-anchor="middle" font-family="sans-serif">티켓을 대 주세요</text>
<rect x="104" y="136" width="92" height="92" rx="14" fill="#1d2025" stroke="#4b515b" stroke-width="3"/>
<g fill="none" stroke="#8a93a2" stroke-width="3.5" stroke-linecap="round"><path d="M132 166 Q150 152 168 166"/><path d="M124 178 Q150 156 176 178"/><circle cx="150" cy="190" r="4" fill="#8a93a2"/></g>
<rect id="rdLed" x="86" y="242" width="128" height="14" rx="7" fill="#4d96ff"/>
</svg>`;
}
function openTicketCheck() {
  if (tkCheckBusy) return;
  const t = loadTickets()[todayKey()] || {};
  const types = ["standing", "seat"].filter((k) => t[k]);
  if (!types.length) { toast("오늘 사용할 티켓이 없어요. 티켓 부스에서 받아 주세요"); return; }
  tkCheckBusy = true;
  let cur = types[0];
  const ov = mk("div", "position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.45);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;");
  const dlg = mk("div", "width:min(92vw,330px);max-height:96vh;overflow:hidden;background:#fff;border-radius:18px;padding:14px 16px 14px;box-shadow:0 10px 30px rgba(0,0,0,.4);font-family:sans-serif;");
  ov.appendChild(dlg);
  const close = () => { ov.remove(); tkCheckBusy = false; };
  const head = mk("div", "display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;");
  head.appendChild(mk("div", "font:700 17px sans-serif;color:#222;", "티켓 확인"));
  const x = mk("button", "border:0;background:none;font:400 26px sans-serif;color:#555;padding:0 4px;line-height:1;", "×");
  x.type = "button"; x.addEventListener("click", close); head.appendChild(x);
  dlg.appendChild(head);
  const tabs = mk("div", "display:flex;gap:6px;justify-content:center;margin:2px 0 6px;");
  dlg.appendChild(tabs);
  const SW = 260, SH = 384;
  const sc = Math.min(1, Math.max(0.55, (innerHeight - 190) / SH));          /* 화면이 낮으면 줄여서 보여줌 */
  const holder = mk("div", `position:relative;width:${SW * sc}px;height:${SH * sc}px;margin:0 auto;`);
  const stage = mk("div", `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;transform:scale(${sc});transform-origin:0 0;touch-action:none;`);
  holder.appendChild(stage); dlg.appendChild(holder);
  stage.innerHTML = readerSVG();
  const led = stage.querySelector("#rdLed"), scr = stage.querySelector("#rdScr"), txt = stage.querySelector("#rdTxt");
  const msg = mk("div", "font:14px sans-serif;color:#333;text-align:center;line-height:1.5;margin-top:6px;min-height:44px;", "카드를 끌어서 기계에 대 주세요");
  dlg.appendChild(msg);
  const okBtn = mk("button", "display:none;width:100%;border:0;border-radius:10px;padding:12px 0;font:600 14px sans-serif;margin-top:6px;background:#222;color:#fff;", "확인");
  okBtn.type = "button"; okBtn.addEventListener("click", close); dlg.appendChild(okBtn);

  /* 끌 수 있는 카드 (앞면 그림) */
  const CW = 70, CH = 110, HOME = { x: 95, y: 270 }, SENSOR = { x: 130, y: 158 };   /* 센서 중심 */
  const cardEl = mk("div", `position:absolute;left:${HOME.x}px;top:${HOME.y}px;width:${CW}px;height:${CH}px;border-radius:9px;overflow:hidden;background:linear-gradient(160deg,#2b1f4a,#5a3a8a 55%,#a24a8f);box-shadow:0 5px 10px rgba(0,0,0,.35);border:2px solid #fff;box-sizing:border-box;touch-action:none;cursor:grab;transition:left .25s,top .25s;color:#ddd;font:700 10px sans-serif;display:flex;align-items:center;justify-content:center;`, "LUCY");
  const img = document.createElement("img");
  img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;";
  img.onerror = () => img.remove(); img.src = TK_FRONT_IMG; cardEl.appendChild(img);
  stage.appendChild(cardEl);
  let drag = null, done = false;
  const near = (cx, cy) => Math.hypot(cx - SENSOR.x, cy - SENSOR.y) < 52;
  const success = () => {
    done = true;
    cardEl.style.left = (SENSOR.x - CW / 2) + "px"; cardEl.style.top = (SENSOR.y - CH / 2 + 4) + "px"; cardEl.style.cursor = "default";
    led.setAttribute("fill", "#39d98a"); scr.setAttribute("fill", "#1f8f5f"); txt.textContent = "확인 완료";
    gatePass = true; passType = cur; gateEntered = false;          /* 인증 완료 → 문이 열려요 */
    tabs.style.visibility = "hidden";
    setTimeout(() => {
      msg.innerHTML = "";
      msg.appendChild(mk("div", "width:30px;height:30px;border-radius:50%;background:#2a8f8a;color:#fff;font:700 18px/30px sans-serif;margin:0 auto 4px;", "✓"));
      msg.appendChild(mk("div", "", "티켓이 인증되었습니다."));
      msg.appendChild(mk("div", "", "문이 열렸어요. 입장하세요!"));
      okBtn.style.display = "block";
    }, 600);
  };
  cardEl.addEventListener("pointerdown", (e) => {
    if (done) return;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: parseFloat(cardEl.style.left), oy: parseFloat(cardEl.style.top) };
    cardEl.style.transition = "none"; cardEl.style.cursor = "grabbing";
    try { cardEl.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  cardEl.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const nx = Math.max(-10, Math.min(SW - CW + 10, drag.ox + (e.clientX - drag.sx) / sc));
    const ny = Math.max(0, Math.min(SH - CH + 6, drag.oy + (e.clientY - drag.sy) / sc));
    cardEl.style.left = nx + "px"; cardEl.style.top = ny + "px";
    if (near(nx + CW / 2, ny + CH / 2)) { drag = null; success(); }
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; cardEl.style.transition = "left .25s,top .25s"; cardEl.style.cursor = "grab";
    cardEl.style.left = HOME.x + "px"; cardEl.style.top = HOME.y + "px";
  };
  cardEl.addEventListener("pointerup", release); cardEl.addEventListener("pointercancel", release);

  /* 티켓이 두 개면 종류 고르기 */
  const drawTabs = () => {
    tabs.textContent = "";
    if (types.length < 2) return;
    for (const k of types) {
      const on = k === cur;
      const b = mk("button", `border:0;border-radius:14px;padding:6px 14px;font:700 12px sans-serif;background:${on ? "#4d96ff" : "#e6e9f0"};color:${on ? "#fff" : "#556"};`, TYPE_NAME[k] + " 티켓");
      b.type = "button"; b.addEventListener("click", () => { if (!done) { cur = k; drawTabs(); } });
      tabs.appendChild(b);
    }
  };
  drawTabs();
  document.body.appendChild(ov);
}
const checkTicket = openTicketCheck;

/* ---- 3D: 부스 / 확인기 / 경비 / 문 ---- */
const tkMat = (c) => new THREE.MeshBasicMaterial({ color: c });
function tkBox(g, x, y, z, w, h, d, c) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tkMat(c));
  m.position.set(x, y, z); g.add(m); return m;
}
function tkSign(text, sub, w, h, bg) {
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = "bold 70px sans-serif"; x.fillText(text, c.width / 2, c.height * (sub ? 0.38 : 0.5), 480);
  if (sub) { x.font = "bold 40px sans-serif"; x.fillText(sub, c.width / 2, c.height * 0.74, 480); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
const staffOpts = { shirt: 0x1d2430, hair: 0x111111, face: 0, blush: false, hs: 0 };
const guardOpts = { shirt: 0x14161a, hair: 0x111111, face: 6, blush: false, hs: 0, shades: true };
const tkDoors = [], tkScreens = [];
function buildTicketArea() {
  for (const b of BOOTHS) {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z); g.rotation.y = b.rot;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tkBox(g, sx * 1.9, 1.5, sz * 1.9, 0.14, 3, 0.14, 0xdfe3e8);
    tkBox(g, 0, 1.3, -1.9, 3.8, 2.6, 0.1, 0xf4f4f4);                 /* 뒤 벽 */
    tkBox(g, -1.9, 1.3, 0, 0.1, 2.6, 3.8, 0xe9ecef);                 /* 옆 벽 */
    tkBox(g, 1.9, 1.3, 0, 0.1, 2.6, 3.8, 0xe9ecef);
    tkBox(g, 0, 0.02, 0, 3.9, 0.04, 3.9, 0xcfd4da);                  /* 바닥 천 */
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.3, 4), tkMat(b.color));
    roof.rotation.y = Math.PI / 4; roof.position.y = 3.65; g.add(roof);
    tkBox(g, 0, 3.0, 0, 4.2, 0.3, 4.2, 0xffffff);                    /* 처마 */
    tkBox(g, 0, 0.55, 1.35, 3.0, 1.1, 0.7, 0x8c93a0);                /* 카운터 */
    tkBox(g, 0, 1.12, 1.35, 3.1, 0.06, 0.8, 0xe9edf2);
    const sg = tkSign("TICKET", b.name, 3.6, 0.9, "#" + b.color.toString(16).padStart(6, "0"));
    sg.position.set(0, 2.45, 1.97); g.add(sg);
    scene.add(g);
    const staff = makeAvatar("스태프", staffOpts);
    staff.position.set(b.x + Math.sin(b.rot) * -0.2 + 0, 0, b.z + Math.cos(b.rot) * -0.2);
    staff.rotation.y = b.rot + Math.PI; scene.add(staff);   /* 부스 앞쪽을 봄 */
  }
  for (const m of MACHINES) {
    const g = new THREE.Group(); g.position.set(m.x, 0, m.z);
    tkBox(g, 0, 0.55, 0, 0.5, 1.1, 0.5, 0x3b4048);
    const head = tkBox(g, 0, 1.2, 0.1, 0.62, 0.42, 0.18, 0x2a2e34); head.rotation.x = -0.5;
    const scr = tkBox(g, 0, 1.2, 0.2, 0.5, 0.3, 0.02, 0x4d96ff); scr.rotation.x = -0.5; scr.position.z = 0.2;
    tkScreens.push(scr);
    scene.add(g);
  }
  for (const gd of GUARDS) {
    const a = makeAvatar("경비", guardOpts);
    a.position.set(gd.x, 0, gd.z); a.rotation.y = Math.PI; scene.add(a);   /* 광장(+z) 쪽을 봄 */
  }
  /* 문 (왼쪽/오른쪽 미닫이) */
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * DOOR_HW / 2, 0, DOOR_Z);
    tkBox(g, 0, 3, 0, DOOR_HW, 6, 0.25, 0x35506b);
    tkBox(g, 0, 6.05, 0, DOOR_HW + 0.1, 0.2, 0.35, 0x9aa3ad);
    tkBox(g, -s * (DOOR_HW / 2 - 0.15), 3, 0.15, 0.1, 6, 0.1, 0x9aa3ad);
    tkBox(g, 0, 1.1, 0.18, DOOR_HW - 0.6, 0.06, 0.06, 0xc9d0d8);
    scene.add(g); tkDoors.push({ g, s });
  }
}
try { buildTicketArea(); } catch (e) { console.log("티켓 구역 오류", e); }

/* 문 열고 닫기 + 안내 버튼 */
let doorAmt = 0, lastDoorHint = 0;
(function doorLoop() {
  /* 공연장에서 나오면(또는 확인만 하고 멀어지면) 문이 다시 닫혀요 → 다시 티켓 확인 필요 */
  if (gatePass && inGame) {
    const rr = Math.hypot(me.x, me.z);
    if (rr < R_WALL - 1.5) gateEntered = true;
    else if (gateEntered && rr > R_WALL + 3) {
      gatePass = false; passType = null; gateEntered = false;
      toast("공연장 밖으로 나왔어요. 다시 들어가려면 티켓 확인이 필요해요");
    } else if (!gateEntered && Math.hypot(me.x, me.z - DOOR_Z) > 40) {
      gatePass = false; passType = null;
      toast("입장하지 않아서 문이 닫혔어요. 다시 티켓 확인이 필요해요");
    }
  }
  const target = gatePass ? 1 : 0;
  doorAmt += (target - doorAmt) * 0.08;
  if (Math.abs(target - doorAmt) < 0.002) doorAmt = target;
  for (const d of tkDoors) d.g.position.x = d.s * (DOOR_HW / 2 + doorAmt * (DOOR_HW - 0.4));
  for (const sc of tkScreens) sc.material.color.setHex(gatePass ? 0x39d98a : 0x4d96ff);
  requestAnimationFrame(doorLoop);
})();
const actBtn = mk("button", "position:fixed;left:50%;bottom:235px;transform:translateX(-50%);z-index:45;display:none;border:0;border-radius:22px;background:#4d96ff;color:#fff;font:700 17px sans-serif;padding:13px 22px;box-shadow:0 3px 10px rgba(0,0,0,.4);");
actBtn.type = "button";
document.body.appendChild(actBtn);
let actFn = null;
actBtn.addEventListener("click", () => { if (actFn) actFn(); });
setInterval(() => {
  let label = "", fn = null;
  if (inGame && !phoneOpen) {
    let best = 3.2;
    for (const b of BOOTHS) {
      const fx = b.x + Math.sin(b.rot) * 3.2, fz = b.z + Math.cos(b.rot) * 3.2;
      const dd = Math.hypot(me.x - fx, me.z - fz);
      if (dd < best) { best = dd; label = `🎫 ${TYPE_NAME[b.type]} 티켓 받기`; fn = () => giveTicket(b.type); }
    }
    if (!fn && !gatePass) {
      for (const m of MACHINES) if (Math.hypot(me.x - m.x, me.z - m.z) < 3.5) { label = "🎫 티켓 확인"; fn = checkTicket; }
      if (!fn && Math.abs(me.x) < DOOR_HW + 1 && me.z > DOOR_Z && me.z < DOOR_Z + 3.5 && Date.now() - lastDoorHint > 5000) {
        lastDoorHint = Date.now(); toast("티켓 확인기에서 티켓을 확인해 주세요");
      }
    }
  }
  if (!fn && inGame && !phoneOpen) {
    for (const f of EXT.actions) { try { const r = f(); if (r) { label = r.label; fn = r.fn; break; } } catch (e) {} }
  }
  actFn = fn;
  actBtn.style.display = fn ? "block" : "none";
  if (fn) actBtn.textContent = label;
}, 200);
$("exitBtn").addEventListener("click", () => { gatePass = false; passType = null; gateEntered = false; });

/* 건물 밖에서는 영상 소리 끄기 (벽 안쪽에 들어오면 켬) */
let lastInside = null;
setInterval(() => {
  if (!inGame || !ytReady) { if (!inGame) lastInside = null; return; }
  const inside = Math.hypot(me.x, me.z) < R_WALL + 0.5 && gatePass;
  if (inside === lastInside) return;
  try {
    if (inside) { yt.unMute(); yt.setVolume(100); } else { yt.mute(); }
    lastInside = inside;
  } catch (e) {}
}, 300);

/* ============ 11. 입장 / 나가기 ============ */
let entering = false;
$("enterBtn").addEventListener("click", async () => {
  if (entering || inGame) return;
  entering = true;
  try {
    try { await ready; } catch (e) { toast("서버 연결에 실패했어요. 새로고침 해 주세요."); return; }
    let nm = tidyNick($("nick").value);
    if (!nm) nm = "관객" + Math.floor(Math.random() * 900 + 100);
    const pb = nickProblem(nm);
    if (pb) { toast(pb); return; }
    myName = nm;
    saveCust();
    Object.assign(me, { x: (Math.random() - 0.5) * 8, y: 0, z: 100, vy: 0, ry: Math.PI, speed: 0, onGround: true });
    yaw = 0; pitch = 0; myEm = ""; myEt = 0;
    if (avatar.g) scene.remove(avatar.g);
    avatar.g = makeAvatar("", avatarOpts());
    scene.add(avatar.g);
    inGame = true;
    setTimeout(cleanupOldChat, 3000 + Math.random() * 5000);   /* 오래된 채팅 정리 */
    document.body.classList.add("in");
    $("enter").style.display = "none";
    $("viewBtn").textContent = firstPerson ? "1인칭" : "3인칭";
    $("ctlBtn").textContent = "화면 조작 OFF";
    try { await ensureVideoStart(); } catch (e) { videoStart = serverNow(); }
    try { onDisconnect(myRef).remove(); } catch (e) {}
    sendState(true);
    syncVideo();
    setTimeout(tryClaim, 2500);                                 /* 영상이 나오기 시작하면 기준자 확인 */
    applyPlayers(lastPlayers);
  } finally {
    entering = false;
  }
});
$("exitBtn").addEventListener("click", () => {
  inGame = false;
  if (isHost) { remove(syncRef).catch(() => {}); isHost = false; }   /* 기준자가 나가면 다음 사람이 이어받아요 */
  setCtl(false);
  try { yt && yt.pauseVideo(); } catch (e) {}
  if (myRef) remove(myRef).catch(() => {});
  for (const id of Object.keys(remotes)) { scene.remove(remotes[id].g); delete remotes[id]; }
  if (avatar.g) { scene.remove(avatar.g); avatar.g = null; }
  running = false; $("runBtn").textContent = "달리기"; $("runBtn").style.background = "";
  document.body.classList.remove("in");
  $("enter").style.display = "";
});

/* ============ 12. 메인 루프 ============ */
/* ============ 11.5 홈 화면 (처음 + 나가기 후) ============ */
const NICK_KEY = "nick_v1";
const homeEl = mk("div", "position:fixed;inset:0;z-index:80;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:linear-gradient(160deg,#1b2340,#3b2a63 60%,#5a3a73);color:#fff;font-family:sans-serif;text-align:center;padding:20px;");
homeEl.appendChild(mk("div", "font-size:44px;", "🎤"));
homeEl.appendChild(mk("div", "font:800 32px sans-serif;letter-spacing:3px;", "LUCY CONCERT"));
homeEl.appendChild(mk("div", "font:600 15px sans-serif;opacity:.85;margin-top:-6px;", "온라인 루시 콘서트"));
const homeSub = mk("div", "font:500 12px sans-serif;opacity:.65;", "");
homeEl.appendChild(homeSub);
const homeCount = mk("div", "margin-top:6px;background:rgba(255,255,255,.14);border-radius:20px;padding:7px 16px;font:700 14px sans-serif;", "🟢 접속 확인 중…");
homeEl.appendChild(homeCount);
const homeEnter = mk("button", "margin-top:10px;width:min(78vw,280px);border:0;border-radius:26px;background:#ffd93d;color:#222;font:800 20px sans-serif;padding:15px 0;box-shadow:0 4px 14px rgba(0,0,0,.35);", "입장");
homeEnter.type = "button";
const homeCust = mk("button", "width:min(78vw,280px);border:2px solid rgba(255,255,255,.5);border-radius:26px;background:transparent;color:#fff;font:700 16px sans-serif;padding:11px 0;", "🧑 캐릭터 변경");
homeCust.type = "button";
homeEl.appendChild(homeEnter); homeEl.appendChild(homeCust);
homeEl.appendChild(mk("div", "position:absolute;bottom:16px;left:0;right:0;font:11px sans-serif;opacity:.55;", "비공식 팬 프로젝트"));
document.body.appendChild(homeEl);

let screenNow = "home";
function setScreen(s) {
  screenNow = s;
  homeEl.style.display = s === "home" ? "flex" : "none";
  $("enter").style.display = s === "custom" ? "" : "none";
  if (s === "home") {
    const nm = lsGet(NICK_KEY, "");
    homeSub.textContent = nm ? `닉네임: ${nm}` : "처음이시면 캐릭터를 꾸미고 입장해요";
    homeEnter.textContent = "입장";
  }
}
/* 캐릭터 꾸미기 화면에 '홈으로' 버튼 */
try {
  const box = $("enter").querySelector(".box") || $("enter");
  const back = mk("button", "display:block;margin:0 auto 8px;border:0;background:none;color:#fff;font:700 14px sans-serif;opacity:.85;", "← 홈으로");
  back.type = "button"; back.addEventListener("click", () => setScreen("home"));
  box.insertBefore(back, box.firstChild);
} catch (e) { console.log("홈으로 버튼 오류", e); }
{ const sv = lsGet(NICK_KEY, ""); if (sv) $("nick").value = sv; }

homeCust.addEventListener("click", () => setScreen("custom"));
homeEnter.addEventListener("click", () => {
  const sv = lsGet(NICK_KEY, "");
  if (!sv) { toast("먼저 닉네임을 정하고 캐릭터를 꾸며 주세요"); setScreen("custom"); return; }
  $("nick").value = sv;
  $("enterBtn").click();
});
/* 입장에 성공하면 화면 정리 + 닉네임 기억, 접속 인원 표시 */
setInterval(() => {
  if (inGame) { if (screenNow !== "game") setScreen("game"); if (myName) lsSet(NICK_KEY, myName); }
  if (screenNow === "home") {
    const n = Object.keys(lastPlayers || {}).length;
    homeCount.textContent = `🟢 지금 접속 중 ${n}명`;
  }
}, 500);
$("exitBtn").addEventListener("click", () => setScreen("home"));
setScreen("home");

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});
let last = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const k = dt * 60, T = now / 1000;

  if (inGame && avatar.g) {
    const sp = running ? RUN_SPEED : WALK_SPEED;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = fx * jy + rx * jx, mz = fz * jy + rz * jx;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    mx *= sp * k; mz *= sp * k;
    const ox = me.x, oz = me.z;
    const nx = me.x + mx, nz = me.z + mz;
    if (!blocked(nx, me.z) && heightAt(nx, me.z) <= me.y + STEP_UP) me.x = nx;
    if (!blocked(me.x, nz) && heightAt(me.x, nz) <= me.y + STEP_UP) me.z = nz;
    if (ml > 0.05) me.ry = Math.atan2(-mx, -mz);
    me.speed = Math.hypot(me.x - ox, me.z - oz) / Math.max(k, 0.001);

    me.vy -= GRAV * k; me.y += me.vy * k;
    const gh = heightAt(me.x, me.z);
    if (me.y <= gh) { me.y = gh; me.vy = 0; me.onGround = true; } else me.onGround = false;

    const g = avatar.g;
    g.position.set(me.x, me.y, me.z); g.rotation.y = me.ry; g.visible = !firstPerson;
    const em = myEm && (serverNow() - myEt) / 1000 < (EMOTE_DUR[myEm] || 0) ? myEm : "";
    animateAvatar(g, T, me.speed, em, myEt, running);

    const hy = me.y + 1.4;
    if (firstPerson) {
      camera.position.set(me.x, me.y + 1.45, me.z);
    } else {
      const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const cx = me.x - f.x * 6, cy = hy - f.y * 6, cz = me.z - f.z * 6;
      camera.position.set(cx, Math.max(cy, heightAt(cx, cz) + 0.4), cz);
    }
    camera.rotation.set(pitch, yaw, 0);
    sendState(false);

    for (const id of Object.keys(remotes)) {
      const r = remotes[id];
      if (r.tx === undefined) continue;
      const px = r.g.position.x, pz = r.g.position.z;
      r.g.position.x += (r.tx - px) * 0.2; r.g.position.y += (r.ty - r.g.position.y) * 0.2; r.g.position.z += (r.tz - pz) * 0.2;
      const dr = wrapAngle(r.try_ - r.g.rotation.y); r.g.rotation.y += dr * 0.2;
      const spd = Math.hypot(r.g.position.x - px, r.g.position.z - pz) / Math.max(k, 0.001);
      r.speed += (spd - r.speed) * 0.3;
      r.g.visible = serverNow() - r.t < 30000;   // 30초 넘게 신호 없으면 숨김
      animateAvatar(r.g, T, r.speed, r.em, r.et, r.speed > 0.15);
    }
  } else {
    camera.position.set(0, 9, 128);
    camera.rotation.set(-0.05, Math.sin(T * 0.1) * 0.15, 0);
    if (pRenderer && pAvatar) {
      pAvatar.rotation.y = Math.PI + Math.sin(T * 0.8) * 0.6;
      pRenderer.render(pScene, pCam);
    }
  }

  updateVideoQuad();
  renderer.render(scene, camera);
}
animate();

/* ============ 13. 확장 기능 불러오기 (파일 하나 = 기능 하나) ============ */
const EXT_CTX = {
  THREE, scene, camera, renderer, db, auth, ROOM, VIDEO_ID, EXT, PH, toast, me, ready,
  serverNow, hasBad, LINK_RE, cleanName, cleanMsg, bindWarn,
  getMyId: () => myId, getMyName: () => myName, getInGame: () => inGame, getIsAdmin: () => isAdmin, isAdminUid: (u) => ADMINS.has(u),
  getPhoneView: () => phoneView, showView, openPhone, closePhone,
  ACCT_KEYS, needGate, markGateShown: () => { gateShown = true; }, gateDone: () => gateResolve(),
};
setTimeout(() => { const b = document.getElementById("boot"); if (b) b.remove(); }, 20000);   /* 안전장치: 로딩 화면이 남지 않게 */
for (const f of ["./account.js", "./guestbook.js", "./photo.js", "./admin.js"]) {
  import(f + "?t=" + Date.now()).then((m) => m.init(EXT_CTX)).catch((e) => {
    console.log("확장 기능 오류", f, e);
    if (f === "./account.js") { const b = document.getElementById("boot"); if (b) b.remove(); }
    if (f === "./account.js" && !gateShown) gateResolve();      /* 계정 파일이 안 열려도 게스트로는 들어갈 수 있게 */
  });
}
