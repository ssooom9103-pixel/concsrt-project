/* venue.js — 루시 아일랜드: 잔디 섬 위의 야외 무대 (1칸 = 1m)
   실제 공연 무대의 구조(큰 화면 3개, 나무 기둥, 둥근 나무 지붕, 런웨이 + 십자 무대)에
   동화 같은 그림책 분위기(하늘색 하늘, 구름, 잔디, 무지개)를 섞었어요. */

/* ★ 간판 글씨는 여기만 바꾸면 돼요 */
export const SIGN_TEXT = "LUCY";

/* 나중에 이미지를 올리면 여기에 경로를 적어요. 예: photo: "images/photo.jpg"
   비워 두면 임시 그림이 보여요. 권장 비율(가로:세로) - photo 1.8:1 / ticket 1.8:1 */
export const IMAGES = {
  triangle: "",   // (지금은 안 씀)
  banner: "",     // (지금은 안 씀)
  photo: "",      // 포토존 보드
  ticket: "",     // 티켓 안내 이미지
};

/* ★ 무대 조명(노란 빛줄기) 설정 — 여기 숫자만 바꾸면 돼요 */
export const LIGHT = {
  on: true,          // false 면 빛줄기가 사라져요
  count: 10,         // 빛줄기 개수
  opacity: 0.14,     // 진하기 (0.05 = 은은, 0.3 = 진함)
  color: 0xfff1a8,   // 색 (예: 0xffb7d1 분홍, 0xb7ecff 하늘색)
  width: 2.2,        // 빛줄기 굵기
  length: 50,        // 빛줄기 길이
  speed: 0.5,        // 움직이는 속도 (0 = 멈춤)
  swing: 0.18,       // 좌우로 흔들리는 폭 (0 = 안 흔들림)
  tilt: 0.55,        // 앞쪽으로 기울어진 정도
};

const WOOD = 0xb98a5a, WOOD_D = 0x7a5434, WOOD_L = 0xd9b27c, CREAM = 0xfff3d6;
const WARM = 0xffd978;

export function buildExterior(THREE, scene, P) {
  const { R_WALL, WALL_H, GATE, R_MAX, MAIN, RUNWAY, TBAR, SCREEN_W, SCREEN_H, SCREEN_POS, getMe } = P;
  const solids = [];                       // 통과 못 하는 것들 (원 또는 회전 상자)
  const anims = [];                        // 매 프레임 움직이는 것들
  const step = (name, fn) => { try { fn(); } catch (e) { console.log("풍경 오류:", name, e); } };
  let seed = 20261218;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const canvasTex = (w, h, draw, rep) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  };
  const box = (parent, x, y, z, w, h, d, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic({ color }));
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const boxT = (parent, x, y, z, w, h, d, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const flat = (geo, mat, y) => {                  // 땅에 눕히기
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m;
  };
  const lay = (o) => { o.polygonOffset = true; o.polygonOffsetFactor = -1; o.polygonOffsetUnits = -1; return o; };
  const hex = (n) => "#" + n.toString(16).padStart(6, "0");

  /* ---------- 공통 나무 무늬 ---------- */
  const woodTex = (base, dark, rep, vertical) => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = dark; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const p = (i + 0.5) * (vertical ? w : h) / 6;
      g.globalAlpha = 0.55;
      g.beginPath(); if (vertical) { g.moveTo(p, 0); g.lineTo(p, h); } else { g.moveTo(0, p); g.lineTo(w, p); }
      g.stroke();
    }
    g.globalAlpha = 0.18; g.fillStyle = dark;
    for (let i = 0; i < 22; i++) g.fillRect(rnd() * w, rnd() * h, vertical ? 2 : 14, vertical ? 14 : 2);
    g.globalAlpha = 1;
  }, rep);
  const woodMat = (rep, vertical) => basic({ map: woodTex(hex(WOOD), hex(WOOD_D), rep, vertical), side: THREE.DoubleSide });

  /* ---------- 이미지 자리 (이미지를 안 넣으면 파스텔 임시 그림) ---------- */
  const placeholder = () => canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#8fd0f7"); gr.addColorStop(1, "#ffe3b8");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = "#9bd36f"; g.beginPath(); g.ellipse(w * 0.3, h, w * 0.6, h * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#86c45f"; g.beginPath(); g.ellipse(w * 0.85, h, w * 0.5, h * 0.22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,.9)";
    for (const [x, y, r] of [[60, 60, 22], [92, 56, 28], [128, 62, 20]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  });
  const slotMat = (kind) => {
    const m = basic({ map: placeholder(), side: THREE.DoubleSide });
    const url = IMAGES[kind];
    if (url) {
      new THREE.TextureLoader().load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; m.map = t; m.needsUpdate = true;
      }, undefined, () => {});
    }
    return m;
  };

  /* ---------- 하늘 (낮 → 노을 느낌, 무대 뒤로 해와 무지개) ---------- */
  step("하늘", () => {
    const tex = canvasTex(2048, 1024, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h / 2);
      gr.addColorStop(0, "#4f9be6"); gr.addColorStop(0.55, "#8fcdf5");
      gr.addColorStop(0.85, "#d9ecf6"); gr.addColorStop(1, "#ffe9c9");
      g.fillStyle = gr; g.fillRect(0, 0, w, h / 2);
      g.fillStyle = "#cfe9b8"; g.fillRect(0, h / 2, w, h / 2);
      const U = (u) => u * w, hz = h / 2;
      // 해 (무대 뒤쪽 = -z 방향 = u 0.75)
      const sx = U(0.75), sy = hz * 0.82;
      const sun = g.createRadialGradient(sx, sy, 0, sx, sy, 240);
      sun.addColorStop(0, "rgba(255,246,200,1)"); sun.addColorStop(0.12, "rgba(255,236,170,.95)");
      sun.addColorStop(0.3, "rgba(255,214,150,.45)"); sun.addColorStop(1, "rgba(255,214,150,0)");
      g.fillStyle = sun; g.fillRect(0, 0, w, hz);
      // 무지개
      const rb = ["#ff8a8a", "#ffb870", "#fff08a", "#9ee38f", "#8cc8ff", "#b69cff"];
      const rx = U(0.64), ry = hz + 20;
      for (let i = 0; i < rb.length; i++) {
        g.strokeStyle = rb[i]; g.globalAlpha = 0.55; g.lineWidth = 10;
        g.beginPath(); g.arc(rx, ry, 250 - i * 9, Math.PI, 0); g.stroke();
      }
      g.globalAlpha = 1;
      // 구름
      for (let i = 0; i < 22; i++) {
        const x = rnd() * w, y = hz * (0.25 + rnd() * 0.55), r = 40 + rnd() * 60;
        for (let k = 0; k < 5; k++) {
          const cx = x + k * r * 0.55, cr = r * (0.7 + rnd() * 0.5);
          const rg = g.createRadialGradient(cx, y, 0, cx, y, cr);
          rg.addColorStop(0, "rgba(255,255,255,0.92)"); rg.addColorStop(0.6, "rgba(255,255,255,0.7)"); rg.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = rg; g.beginPath(); g.ellipse(cx, y, cr, cr * 0.55, 0, 0, Math.PI * 2); g.fill();
        }
      }
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24),
      basic({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.renderOrder = -10; scene.add(sky);
  });

  /* ---------- 바다 + 섬 (잔디 / 절벽) ---------- */
  step("섬", () => {
    const sea = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#74c8ea"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 3; g.lineCap = "round";
      for (let i = 0; i < 18; i++) {
        const x = rnd() * w, y = rnd() * h;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 6, x + 22, y); g.stroke();
      }
    }, [40, 40]);
    flat(new THREE.CircleGeometry(700, 48), basic({ map: sea }), -4.2);

    const cliff = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = "#c9a06a"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 22) { g.fillStyle = y % 44 ? "#b98f58" : "#d6b27c"; g.fillRect(0, y, w, 12); }
      g.fillStyle = "#8fc460"; g.fillRect(0, 0, w, 16);                  // 윗부분 풀
      g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, 16 + (x / 16 % 2) * 10); g.lineTo(w, 0); g.lineTo(0, 0); g.fill();
    }, [60, 1]);
    const R_ISL = R_MAX + 8;
    const wallM = new THREE.Mesh(new THREE.CylinderGeometry(R_ISL, R_ISL - 6, 9, 96, 1, true), basic({ map: cliff, side: THREE.DoubleSide }));
    wallM.position.y = -4.5; scene.add(wallM);

    const grass = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#9bd36f"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = i % 2 ? "rgba(120,190,85,.5)" : "rgba(175,225,120,.5)";
        g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 26, 8 + rnd() * 14, rnd() * 3, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 14; i++) {
        g.fillStyle = ["#fff", "#ffd1e0", "#fff2a6"][i % 3];
        const x = rnd() * w, y = rnd() * h;
        g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f7b73c"; g.beginPath(); g.arc(x, y, 1, 0, Math.PI * 2); g.fill();
      }
    }, [46, 46]);
    flat(new THREE.CircleGeometry(R_ISL, 96), basic({ map: grass }), 0);

    // 공연장 안쪽 잔디 (줄무늬로 깎은 느낌)
    const turf = canvasTex(256, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#a8dc7c" : "#98d06c"; g.fillRect(0, i * h / 8, w, h / 8); }
    }, [16, 16]);
    lay(flat(new THREE.CircleGeometry(R_WALL, 96), basic({ map: turf }), 0.03).material);

    // 입구 → 광장으로 이어지는 길 (벽돌)
    const brick = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#c9a874"; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
        const d = Math.floor(rnd() * 22) - 11;
        g.fillStyle = `rgb(${228 + d},${196 + d},${146 + d})`;
        g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
      }
    }, [3, 8]);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(14, 80), lay(basic({ map: brick })));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.06, R_WALL + 40); scene.add(path);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), lay(basic({ map: brick })));   // 문 안쪽
    inner.rotation.x = -Math.PI / 2; inner.position.set(0, 0.06, R_WALL - 12); scene.add(inner);

    // 섬 가장자리 울타리
    const N = 110, posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), basic({ color: CREAM }), N);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      m4.makeTranslation((R_MAX + 1) * Math.sin(th), 0.6, (R_MAX + 1) * Math.cos(th)); posts.setMatrixAt(i, m4);
    }
    scene.add(posts);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R_MAX + 1, 0.09, 6, 160), basic({ color: CREAM }));
    rail.rotation.x = Math.PI / 2; rail.position.y = 1.0; scene.add(rail);
  });

  /* ---------- 멀리 떠 있는 작은 섬 + 구름 ---------- */
  step("먼 섬", () => {
    for (let k = 0; k < 11; k++) {
      const th = (k / 11) * Math.PI * 2 + rnd() * 0.4, r = 215 + rnd() * 110, rad = 20 + rnd() * 26;
      const g = new THREE.Group(); g.position.set(r * Math.sin(th), 0, r * Math.cos(th)); scene.add(g);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.7, 9, 24), basic({ color: 0xc9a06a }));
      c.position.y = -4.5; g.add(c);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.4, 24), basic({ color: 0x9bd36f }));
      cap.position.y = -0.2; g.add(cap);
      const hill = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), basic({ color: 0x86c45f }));
      hill.scale.y = 0.5 + rnd() * 0.4; g.add(hill);
      for (let t = 0; t < 3; t++) {
        const a = rnd() * 6.28, d = rad * (0.2 + rnd() * 0.5), s = 1.4 + rnd() * 1.2;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.4 * s, 2.2 * s, 6), basic({ color: 0x7b5b3c }));
        tr.position.set(Math.cos(a) * d, 1.1 * s + 0.3, Math.sin(a) * d); g.add(tr);
        const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8 * s, 1), basic({ color: 0x6f9b57 }));
        lf.position.set(tr.position.x, 3.2 * s + 0.3, tr.position.z); g.add(lf);
      }
    }
    // 둥둥 떠다니는 구름
    const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
    const sph = new THREE.SphereGeometry(1, 10, 8), cm = basic({ color: 0xffffff });
    for (let i = 0; i < 20; i++) {
      const th = rnd() * Math.PI * 2, r = 130 + rnd() * 250, y = 75 + rnd() * 70;
      const c = new THREE.Group(); c.position.set(r * Math.sin(th), y, r * Math.cos(th)); cloudGroup.add(c);
      const s = 7 + rnd() * 8;
      for (const [dx, dy, ds] of [[0, 0, 1], [1.1, -0.15, 0.8], [-1.1, -0.2, 0.8], [0.4, 0.4, 0.7]]) {
        const m = new THREE.Mesh(sph, cm); m.scale.set(s * ds * 1.3, s * ds * 0.8, s * ds); m.position.set(dx * s, dy * s, 0); c.add(m);
      }
    }
    anims.push(() => { cloudGroup.rotation.y += 0.00006; });
  });

  /* ============================================================
     무대
     ============================================================ */
  const SAG = 5, HALF = 34, PEAK = 25;
  const RR = (HALF * HALF + SAG * SAG) / (2 * SAG);                   // 지붕 곡률 반지름
  const CY = PEAK - RR;                                               // 곡선의 중심 높이
  const roofY = (x) => CY + Math.sqrt(Math.max(0, RR * RR - x * x));  // x 위치의 지붕 높이
  const Z_BACK = MAIN.cz - MAIN.hd, Z_FRONT = MAIN.cz + MAIN.hd;      // -36, -24
  const TOP = MAIN.top;

  /* ---------- 무대 바닥 3개 (메인 / 런웨이 / 십자 무대) ---------- */
  const stageTex = (rep) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#3b2f36"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "#4a3b43" : "#413339"; g.fillRect(i * w / 8 + 1, 0, w / 8 - 2, h);
    }
    const gl = g.createLinearGradient(0, 0, w, h);                           // 반짝이는 느낌
    gl.addColorStop(0.2, "rgba(255,230,200,0)"); gl.addColorStop(0.5, "rgba(255,235,210,.22)"); gl.addColorStop(0.8, "rgba(255,230,200,0)");
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
  }, rep);
  const barrPosts = [];
  const barrMat = basic({ color: 0xaeb9c6 });
  const barricade = (x0, z0, x1, z1) => {                                       // 은색 펜스 (한 변)
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    for (const y of [0.55, 1.05]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), barrMat);
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.rotation.y = -Math.atan2(dz, dx); scene.add(m);
    }
    const n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= n; i++) barrPosts.push([x0 + dx * i / n, z0 + dz * i / n]);
  };
  const barRect = (x0, x1, z0, z1) => { barricade(x0, z0, x1, z0); barricade(x1, z0, x1, z1); barricade(x1, z1, x0, z1); barricade(x0, z1, x0, z0); };

  step("무대 바닥", () => {
    for (const p of [MAIN, RUNWAY, TBAR]) {
      const g = new THREE.Group(); scene.add(g);
      const sk = woodMat([Math.max(2, p.hw * 2 / 3), 1], true);
      box(g, p.cx, p.top / 2, p.cz, p.hw * 2, p.top, p.hd * 2, WOOD_D);                // 몸통
      const tex = stageTex([p.hw * 2 / 4, p.hd * 2 / 4]);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(p.hw * 2 - 0.2, p.hd * 2 - 0.2), basic({ map: tex }));
      top.rotation.x = -Math.PI / 2; top.position.set(p.cx, p.top + 0.03, p.cz); g.add(top);
      // 가장자리 나무 띠
      const e = 0.28;
      box(g, p.cx, p.top - 0.12, p.cz - p.hd, p.hw * 2 + 0.2, 0.3, e, WOOD_L);
      box(g, p.cx, p.top - 0.12, p.cz + p.hd, p.hw * 2 + 0.2, 0.3, e, WOOD_L);
      box(g, p.cx - p.hw, p.top - 0.12, p.cz, e, 0.3, p.hd * 2, WOOD_L);
      box(g, p.cx + p.hw, p.top - 0.12, p.cz, e, 0.3, p.hd * 2, WOOD_L);
      // 앞쪽 널빤지 무늬
      const front = new THREE.Mesh(new THREE.PlaneGeometry(p.hw * 2, p.top - 0.3), sk);
      front.position.set(p.cx, (p.top - 0.3) / 2, p.cz + p.hd + 0.02); g.add(front);
      // 은색 펜스 (예전과 같은 간격)
      const m = 0.8;
      barRect(p.cx - p.hw - m, p.cx + p.hw + m, p.cz - p.hd - m, p.cz + p.hd + m);
    }
    // 런웨이 양옆 작은 전구
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 8, 6), basic({ color: WARM }), 40);
    const m4 = new THREE.Matrix4(); let n = 0;
    for (const sx of [-1, 1]) for (let z = RUNWAY.cz - RUNWAY.hd + 1; z < RUNWAY.cz + RUNWAY.hd; z += 2) {
      m4.makeTranslation(RUNWAY.cx + sx * (RUNWAY.hw - 0.2), RUNWAY.top + 0.14, z); bulbs.setMatrixAt(n++, m4);
    }
    bulbs.count = n; scene.add(bulbs);
    // 드럼 단상 (무대 가운데 뒤쪽, 낮은 나무 단상)
    const dr = new THREE.Group(); scene.add(dr);
    box(dr, 0, TOP + 0.3, Z_BACK + 3.2, 9, 0.6, 5, WOOD);
    box(dr, 0, TOP + 0.62, Z_BACK + 3.2, 8.6, 0.06, 4.6, 0x4a3b43);
  });

  /* ---------- 무대 양 끝 계단 + 난간 ---------- */
  step("계단", () => {
    for (const s of [-1, 1]) {
      const z = Z_FRONT - 3;
      for (let k = 0; k < 4; k++) {
        const h = 0.4 * (k + 1), x = s * (MAIN.hw + 0.4 + (3 - k) * 0.8 + 0.4);
        box(scene, x, h / 2, z, 0.8, h, 3.0, k % 2 ? WOOD_L : WOOD);
      }
      for (const dz of [-1.6, 1.6]) {
        box(scene, s * (MAIN.hw + 2.0), 0.55, z + dz, 0.12, 1.1, 0.12, CREAM);
        box(scene, s * (MAIN.hw + 1.5), 1.05, z + dz, 3.3, 0.08, 0.08, CREAM);
      }
    }
  });

  /* ---------- 객석 구역 (펜스 칸막이 + 바닥 글자) ---------- */
  step("객석 구역", () => {
    const zone = (x0, x1, z0, z1, label, color) => {           // 울타리 없이 바닥 표시만 (은은한 글자 + 얇은 테두리)
      const t = canvasTex(256, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const rg = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.62);
        rg.addColorStop(0, color + "55"); rg.addColorStop(1, color + "00");
        g.fillStyle = rg; g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 3; g.lineCap = "round";
        const m = 20, L = 34;                                  // 네 모서리 ㄱ자 표시
        for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [w - m, h - m, -1, -1], [m, h - m, 1, -1]]) {
          g.beginPath(); g.moveTo(cx + sx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * L); g.stroke();
        }
        g.beginPath(); g.arc(w / 2, h / 2, 62, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.7)"; g.stroke();
        g.fillStyle = "rgba(255,255,255,.95)"; g.shadowColor = color; g.shadowBlur = 14;
        g.font = "300 84px 'Helvetica Neue', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(label, w / 2, h / 2 + 4);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), lay(basic({ map: t, transparent: true, opacity: 0.9, depthWrite: false })));
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.08, (z0 + z1) / 2); scene.add(m);
    };
    zone(-20, -5.6, -22, -6, "L", "#ff8fb0"); zone(5.6, 20, -22, -6, "U", "#ffc15e");
    zone(-12.5, -0.6, 17, 28, "C", "#6fd1a0"); zone(0.6, 12.5, 17, 28, "Y", "#7fb0ff");
  });

  step("펜스 기둥", () => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), barrMat, barrPosts.length);
    const m4 = new THREE.Matrix4();
    barrPosts.forEach(([x, z], i) => { m4.makeTranslation(x, 0.575, z); im.setMatrixAt(i, m4); });
    scene.add(im);
  });

  /* ---------- 큰 화면 틀 + 옆 화면 ---------- */
  step("화면", () => {
    const [sx, sy, sz] = SCREEN_POS;
    // 뒤 판 (화면 뒤에 보이는 어두운 나무)
    box(scene, 0, TOP + 11.2, Z_BACK - 0.55, HALF * 2 + 0.6, 22.4, 0.5, 0x4a3a2c);
    // 큰 화면 검은 바탕 + 나무 테두리 (영상은 script.js 의 구멍에 비쳐요)
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W + 0.6, SCREEN_H + 0.6), basic({ color: 0x050505 }));
    dark.position.set(sx, sy, sz - 0.05); scene.add(dark);
    const bw = 0.55;
    box(scene, sx, sy + SCREEN_H / 2 + 0.3 + bw / 2, sz - 0.1, SCREEN_W + 0.6 + bw * 2, bw, 0.7, WOOD_L);
    box(scene, sx, sy - SCREEN_H / 2 - 0.3 - bw / 2, sz - 0.1, SCREEN_W + 0.6 + bw * 2, bw, 0.7, WOOD_L);
    for (const s of [-1, 1]) box(scene, sx + s * (SCREEN_W / 2 + 0.3 + bw / 2), sy, sz - 0.1, bw, SCREEN_H + 0.6 + bw * 2, 0.7, WOOD_L);
    // 옆 화면 2개: 영상 대신 부드럽게 변하는 무늬 (안쪽으로 살짝 기울어요)
    const pw = 14, ph = SCREEN_H + 2.5, CWD = 224, CHT = 310;
    const c = document.createElement("canvas"); c.width = CWD; c.height = CHT;
    const g = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    let t = 0;
    const paint = () => {
      t += 1;
      const gr = g.createLinearGradient(0, 0, CWD, CHT);
      const h1 = (200 + t * 3) % 360, h2 = (h1 + 70) % 360;
      gr.addColorStop(0, `hsl(${h1},80%,72%)`); gr.addColorStop(1, `hsl(${h2},85%,76%)`);
      g.fillStyle = gr; g.fillRect(0, 0, CWD, CHT);
      g.fillStyle = "rgba(255,255,255,.35)";
      for (let i = 0; i < 5; i++) {
        const cx = (i * 61 + t * 5) % 280 - 30, cy = 50 + i * 58;
        g.beginPath(); g.arc(cx, cy, 20, 0, 7); g.arc(cx + 22, cy + 4, 15, 0, 7); g.arc(cx - 20, cy + 6, 14, 0, 7); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,.9)"; g.font = "bold 40px sans-serif"; g.textAlign = "center";
      g.fillText(SIGN_TEXT, CWD / 2, CHT / 2);
      tex.needsUpdate = true;
    };
    paint(); setInterval(paint, 400);
    const cyS = sy + 1.25;                                                    // 옆 화면 중심 높이 (살짝 위로)
    for (const s of [-1, 1]) {
      const grp = new THREE.Group(); grp.position.set(s * (SCREEN_W / 2 + 0.9 + pw / 2), cyS, sz - 0.1); grp.rotation.y = -s * 0.2; scene.add(grp);
      box(grp, 0, 0, -0.15, pw + 0.6, ph + 0.6, 0.3, WOOD_L);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), basic({ map: tex })); p.position.z = 0.02; grp.add(p);
      const bot = cyS - ph / 2 - 0.3;                                         // 화면 아래 나무 받침 (땅까지)
      box(scene, s * (SCREEN_W / 2 + 0.9 + pw / 2), bot / 2, sz - 0.4, pw + 0.6, bot, 1.6, WOOD_D);
    }
  });

  /* ---------- 나무 기둥 + 스피커 ---------- */
  step("기둥", () => {
    const pil = woodMat([1, 6], true);
    const pillar = (x, z, w) => {
      const top = roofY(x) - 0.2, h = top - TOP;
      boxT(scene, x, TOP + h / 2, z, w, h, w, pil);
      box(scene, x, TOP + 0.4, z, w + 0.4, 0.8, w + 0.4, WOOD_L);       // 아래 받침
      box(scene, x, top - 0.3, z, w + 0.4, 0.6, w + 0.4, WOOD_L);       // 위 받침
    };
    for (const s of [-1, 1]) {
      pillar(s * 15.5, Z_BACK + 0.9, 1.4);                              // 큰 화면 양옆 굵은 기둥
      pillar(s * 20.4, Z_FRONT - 0.6, 1.0);                             // 앞쪽 모서리 기둥
      pillar(s * 33.2, Z_BACK + 0.9, 1.2);                              // 바깥 기둥 (땅까지)
    }
    // 바깥 기둥 아래쪽을 땅까지 이어요
    for (const s of [-1, 1]) { box(scene, s * 33.2, TOP / 2, Z_BACK + 0.9, 1.2, TOP, 1.2, WOOD_D); }
    // 스피커 줄 (기둥 바깥쪽에 매달림)
    const spk = basic({ color: 0x3f3b46 }), grill = basic({ color: 0x6f6a78 });
    for (const s of [-1, 1]) {
      const x = s * 17.6, z = Z_BACK + 1.6;
      box(scene, x, roofY(x) - 1.2, z, 0.12, 2.4, 0.12, 0x555555);
      for (let i = 0; i < 8; i++) {
        const y = roofY(x) - 2.6 - i * 1.05;
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.1), spk);
        b.position.set(x, y, z); b.rotation.x = 0.03 * i; scene.add(b);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.75), grill);
        f.position.set(x, y, z + 0.56); f.rotation.x = 0.03 * i; scene.add(f);
      }
    }
  });

  /* ---------- 둥근 나무 지붕 + 간판 + 전구 ---------- */
  step("지붕", () => {
    const a = Math.asin(HALF / RR), len = Z_FRONT - 0.3 - (Z_BACK - 1.0);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(RR, RR, len, 96, 1, true, Math.PI - a, 2 * a),
      woodMat([1, 6], true));
    roof.rotation.x = Math.PI / 2;                                       // 축을 z 방향으로
    roof.position.set(0, CY, (Z_FRONT - 0.3 + Z_BACK - 1.0) / 2); scene.add(roof);

    // 앞 가림판 (곡선 띠)
    const FT = 3.6, RI = RR - FT;
    const sh = new THREE.Shape();
    sh.absarc(0, CY, RR, Math.PI / 2 - a, Math.PI / 2 + a, false);
    sh.absarc(0, CY, RI, Math.PI / 2 + a, Math.PI / 2 - a, true);
    const fas = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: false, curveSegments: 64 }),
      woodMat([0.06, 0.06], false));
    // 뒤쪽 가림판도 같이 (옆에서 봤을 때 비어 보이지 않게)
    fas.position.z = Z_FRONT - 1.1; scene.add(fas);
    const fasB = fas.clone(); fasB.position.z = Z_BACK - 1.0; scene.add(fasB);
    const zf = Z_FRONT - 1.1 + 0.8;                                      // 앞면 위치

    // 간판
    const frame = box(scene, 0, PEAK - FT / 2, zf + 0.1, 13.2, 2.9, 0.25, WOOD_D);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 2.4), basic({
      map: canvasTex(1024, 195, (g, w, h) => {
        g.fillStyle = "#4a3224"; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#f7d98f"; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
        g.font = "900 150px 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.lineJoin = "round"; g.strokeStyle = "#7a3b2e"; g.lineWidth = 16; g.strokeText(SIGN_TEXT, w / 2, h / 2 + 8);
        g.fillStyle = "#fff3d6"; g.fillText(SIGN_TEXT, w / 2, h / 2 + 8);
        g.fillStyle = "#ffd978";
        for (const [x, y, r] of [[80, 60, 9], [940, 130, 9], [120, 140, 6], [900, 55, 6]]) {
          g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        }
      })
    }));
    sign.position.set(0, PEAK - FT / 2, zf + 0.26); scene.add(sign);

    // 전구 줄 (가림판 아래쪽 곡선 + 위쪽 곡선)
    const N = Math.round(2 * a * RI / 1.0), M = Math.round(2 * a * RR / 1.4);
    const small = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), basic({ color: WARM }), N + M);
    const halo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.62, 8, 6),
      basic({ color: 0xffd070, transparent: true, opacity: 0.22, depthWrite: false }), N + M);
    const m4 = new THREE.Matrix4(); let n = 0;
    const put = (rad, i, cnt, z) => {
      const ang = Math.PI / 2 - a + (2 * a) * (i + 0.5) / cnt;
      m4.makeTranslation(rad * Math.cos(ang), CY + rad * Math.sin(ang), z);
      small.setMatrixAt(n, m4); halo.setMatrixAt(n, m4); n++;
    };
    for (let i = 0; i < N; i++) put(RI - 0.15, i, N, zf + 0.25);
    for (let i = 0; i < M; i++) put(RR + 0.12, i, M, zf - 0.2);
    scene.add(small); scene.add(halo);
    // 반짝반짝
    anims.push((t) => { halo.material.opacity = 0.2 + Math.sin(t * 2.2) * 0.06; });

    // 지붕 밑 조명 트러스 + 조명
    const tr = basic({ color: 0x4d4a54 });
    for (const z of [Z_BACK + 2.5, Z_BACK + 6, Z_BACK + 9.2]) {
      box(scene, 0, 21.6, z, 36, 0.4, 0.4, 0x4d4a54);
      box(scene, 0, 22.4, z, 36, 0.3, 0.3, 0x4d4a54);
      for (let x = -17; x <= 17; x += 4.25) {
        box(scene, x, 22.0, z, 0.2, 0.9, 0.2, 0x4d4a54);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.8, 10), basic({ color: 0x2f2d36 }));
        can.position.set(x, 21.0, z); scene.add(can);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), basic({ color: [0xfff3b0, 0xffb7d1, 0xb7ecff][Math.round(x / 4.25 + 20) % 3] }));
        lens.rotation.x = Math.PI / 2; lens.position.set(x, 20.59, z); scene.add(lens);
      }
    }
    // 노란 십자 빛줄기 (설정은 맨 위 LIGHT)
    if (LIGHT.on && LIGHT.count > 0) {
      const beamMat = basic({ color: LIGHT.color, transparent: true, opacity: LIGHT.opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const beams = [], n = LIGHT.count;
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group(); g.position.set(n > 1 ? -18 + i * 36 / (n - 1) : 0, 20.6, Z_BACK + 6);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(LIGHT.width, LIGHT.length, 14, 1, true), beamMat);
        cone.position.y = -LIGHT.length / 2;                                // 뾰족한 끝이 조명 쪽
        g.add(cone); scene.add(g); beams.push(g);
      }
      anims.push((t) => {
        beams.forEach((g, i) => {
          const dir = i % 2 ? 1 : -1, sp = LIGHT.speed;
          g.rotation.z = dir * (0.35 + Math.sin(t * sp + i) * LIGHT.swing);
          g.rotation.x = LIGHT.tilt + Math.cos(t * sp * 0.8 + i * 0.7) * LIGHT.swing * 0.8;
        });
      });
    }
  });

  /* ============================================================
     입구 + 울타리 (공연장 영역을 감싸요)
     ============================================================ */
  step("울타리", () => {
    const tex = canvasTex(64, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) {
        const x = i * 32 + 3;
        g.fillStyle = i ? "#e9c58c" : "#f6e2b4";
        g.beginPath(); g.moveTo(x, h); g.lineTo(x, 22); g.lineTo(x + 13, 4); g.lineTo(x + 26, 22); g.lineTo(x + 26, h); g.closePath(); g.fill();
        g.strokeStyle = "#a9794a"; g.lineWidth = 2; g.stroke();
      }
      g.fillStyle = "#a9794a"; g.fillRect(0, 50, w, 6); g.fillRect(0, 96, w, 6);
    }, [96, 1]);
    const fence = new THREE.Mesh(
      new THREE.CylinderGeometry(R_WALL + 0.2, R_WALL + 0.2, WALL_H, 192, 1, true, GATE, Math.PI * 2 - 2 * GATE),
      basic({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    fence.position.y = WALL_H / 2; scene.add(fence);
  });

  step("입구", () => {
    const zc = R_WALL * Math.cos(GATE) + 0.9, xp = R_WALL * Math.sin(GATE) + 0.9;
    const pil = woodMat([1, 3], true);
    for (const s of [-1, 1]) {
      boxT(scene, s * xp, 3.6, zc, 1.1, 7.2, 1.1, pil);
      box(scene, s * xp, 0.4, zc, 1.6, 0.8, 1.6, WOOD_L);
      solids.push({ x: s * xp, z: zc, r: 0.9 });
    }
    box(scene, 0, 7.3, zc, xp * 2 + 2, 0.7, 0.9, WOOD_D);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(xp * 2 - 1.2, 1.4), basic({
      map: canvasTex(1024, 100, (g, w, h) => {
        g.fillStyle = "#4a3224"; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#f7d98f"; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = "#fff3d6"; g.font = "bold 58px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("ENTRANCE  ·  입장", w / 2, h / 2 + 3);
      })
    }));
    sign.position.set(0, 8.4, zc + 0.1); scene.add(sign);
    box(scene, -xp + 0.1, 8.4, zc, 0.15, 1.8, 0.15, WOOD_D); box(scene, xp - 0.1, 8.4, zc, 0.15, 1.8, 0.15, WOOD_D);
    // 깃발 줄
    bunting(0, 7.0, zc + 0.6, -xp, 7.1, zc + 0.6, 12);
    // 전구
    const N = 20, bl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), basic({ color: WARM }), N);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) { m4.makeTranslation(-xp + (i + 0.5) * (2 * xp) / N, 6.8, zc + 0.55); bl.setMatrixAt(i, m4); }
    scene.add(bl);
  });

  /* 깃발 줄 */
  function bunting(x0, y0, z0, x1, y1, z1, n) {
    // 두 점 사이에 처진 줄 + 삼각 깃발 (x0 가 중앙 → x1 까지, 반대쪽도 같이)
    const cols = [0xff8a8a, 0xffd36e, 0x8fd4a0, 0x8cc8ff, 0xc9a7ff];
    const pos = [], col = [], c = new THREE.Color();
    for (const [ax, ay, az, bx, by, bz] of [[x0, y0, z0, x1, y1, z1], [x0, y0, z0, -x1, y1, z1]]) {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const y = ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.7;
        const w = Math.abs(bx - ax) / n * 0.8;
        pos.push(x - w / 2, y, z, x + w / 2, y, z, x, y - 0.8, z);
        c.setHex(cols[i % cols.length]); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(geo, basic({ vertexColors: true, side: THREE.DoubleSide })));
  }

  /* ---------- 입구 옆 안내판 (티켓 이미지 + 안내) ---------- */
  step("티켓 안내", () => {
    const put = (theta, w, h, material) => {
      const r = R_WALL + 3.4;
      const g = new THREE.Group(); g.position.set(r * Math.sin(theta), 0, r * Math.cos(theta)); g.rotation.y = theta; scene.add(g);
      for (const s of [-1, 1]) box(g, s * (w / 2 + 0.1), 2.6, 0, 0.3, 5.2, 0.3, WOOD_D);
      box(g, 0, 3.6, -0.1, w + 0.6, h + 0.6, 0.25, WOOD_D);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); pl.position.set(0, 3.6, 0.05); g.add(pl);
      solids.push({ x: g.position.x, z: g.position.z, rot: theta, hx: w / 2 + 0.3, hz: 0.4 });
    };
    put(-0.45, 6.4, 3.5, slotMat("ticket"));
    const info = basic({
      map: canvasTex(512, 284, (g, w, h) => {
        g.fillStyle = "#3b2c24"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#f7d98f"; g.fillRect(40, 92, 120, 4);
        g.fillStyle = "#fff3d6"; g.font = "bold 54px sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("티켓 안내", 40, 56);
        g.fillStyle = "#ffe6b0"; g.font = "bold 40px sans-serif"; g.fillText("공연 예정", 40, 140);
        g.fillStyle = "#cdb48c"; g.font = "28px sans-serif"; g.fillText("일정과 장소는 추후 공개", 40, 200);
      })
    });
    put(-0.30, 6.0, 3.3, info);
  });

  /* ---------- 가로등 ---------- */
  const LAMPS = [[-48, 92], [48, 92], [-68, 112], [68, 112]];
  step("가로등", () => {
    for (const [x, z] of LAMPS) {
      box(scene, x, 3.5, z, 0.3, 7, 0.3, WOOD_D);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), basic({ color: 0xfff0b8 })); lamp.position.set(x, 7.4, z); scene.add(lamp);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), basic({ color: 0xffe08a, transparent: true, opacity: 0.2, depthWrite: false })); halo.position.copy(lamp.position); scene.add(halo);
      box(scene, x, 8.3, z, 1.2, 0.2, 1.2, WOOD_D);
      solids.push({ x, z, r: 0.6 });
    }
  });

  /* ---------- 무지개 문 (지난번 초승달 자리) ---------- */
  const ARCH = { th: -0.95, r: 88 };
  step("무지개 조형물", () => {
    const cols = [0xff8a8a, 0xffb870, 0xffe88a, 0x9ee38f, 0x8cc8ff, 0xb69cff];
    const g = new THREE.Group();
    g.position.set(ARCH.r * Math.sin(ARCH.th), 0, ARCH.r * Math.cos(ARCH.th)); g.rotation.y = ARCH.th; scene.add(g);
    cols.forEach((c, i) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(10 - i * 0.85, 0.46, 8, 40, Math.PI), basic({ color: c }));
      g.add(t);
    });
    for (const s of [-1, 1]) {                                            // 양 끝 구름
      for (const [dx, dz, r] of [[0, 0, 1.6], [1.1, 0.3, 1.2], [-1.1, 0.2, 1.1]]) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), basic({ color: 0xffffff }));
        cl.position.set(s * 7.6 + dx, r * 0.7, dz); g.add(cl);
      }
      const cs = Math.cos(ARCH.th), sn = Math.sin(ARCH.th);
      solids.push({ x: g.position.x + s * 7.6 * cs, z: g.position.z - s * 7.6 * sn, r: 2.0 });
    }
  });

  /* ---------- 포토존 ---------- */
  step("포토존", () => {
    const g = new THREE.Group(); g.position.set(-32, 0, 80); g.rotation.y = 0.45; scene.add(g);
    box(g, 0, 0.15, 0, 9, 0.3, 3, WOOD_L);
    const frame = box(g, 0, 3.0, 0, 8.6, 5.2, 0.35, WOOD); frame.rotation.x = -0.08;
    const img = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 4.5), slotMat("photo"));
    img.position.set(0, 3.0, 0.2); img.rotation.x = -0.08; g.add(img);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 32), basic({ color: CREAM }));
    disc.position.set(0, 0.15, 3.8); g.add(disc);
    box(g, 5.6, 1.0, 2.6, 0.15, 2.0, 0.15, WOOD_D);
    solids.push({ x: -32, z: 80, rot: 0.45, hx: 5, hz: 2 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), slotMat("ticket"));
    s.position.set(5.6, 2.4, 2.7); g.add(s);
    // 꽃 장식
    for (let i = 0; i < 14; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), basic({ color: [0xff9bb5, 0xffe08a, 0xffffff][i % 3] }));
      f.position.set(-4.2 + i * 0.64, 0.5 + (i % 2) * 0.15, 1.6); g.add(f);
    }
  });

  /* ---------- 나무 + 꽃 (울타리 바깥 잔디) ---------- */
  step("나무", () => {
    const spots = [];
    let tries = 0;
    const far = (x, z, px, pz, d) => Math.hypot(x - px, z - pz) < d;
    while (spots.length < 46 && tries++ < 8000) {
      const th = rnd() * Math.PI * 2, r = 76 + rnd() * 58;
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 13 && z > 50) continue;                             // 입구로 가는 길
      if (Math.abs(x) < 16 && z > 90 && z < 116) continue;                   // 처음 서는 곳
      if (LAMPS.some(([lx, lz]) => far(x, z, lx, lz, 9))) continue;
      if (far(x, z, ARCH.r * Math.sin(ARCH.th), ARCH.r * Math.cos(ARCH.th), 17)) continue;
      if (far(x, z, -32, 80, 14) || far(x, z, 26, 82, 10) || far(x, z, -14, 102, 10)) continue;
      if (spots.some(([sx, sz]) => far(x, z, sx, sz, 14))) continue;
      spots.push([x, z]);
    }
    const N = spots.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 3, 6), basic({ color: 0x7b5b3c }), N);
    const lump = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), basic({ color: 0xffffff }), N * 3);
    trunk.frustumCulled = false; lump.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const pal = ["#79c260", "#8ed06a", "#68b256", "#9bd870", "#f4b8c8"];   // 가끔 분홍 벚나무
    const LUMPS = [[0, 5.2, 0, 2.7], [1.6, 4.3, 0.7, 1.9], [-1.5, 4.6, -0.8, 2.0]];
    spots.forEach(([x, z], i) => {
      const s = 0.9 + rnd() * 0.6;
      solids.push({ x, z, r: 1.3 * s });
      m4.compose(new THREE.Vector3(x, 1.5 * s, z), q, new THREE.Vector3(s, s, s)); trunk.setMatrixAt(i, m4);
      const base = pal[rnd() < 0.15 ? 4 : Math.floor(rnd() * 4)];
      LUMPS.forEach(([dx, dy, dz, ls], k) => {
        m4.compose(new THREE.Vector3(x + dx * s, dy * s, z + dz * s), q, new THREE.Vector3(ls * s, ls * s * 0.9, ls * s));
        lump.setMatrixAt(i * 3 + k, m4);
        c.set(base); if (k > 0) c.offsetHSL(0, 0, -0.05);
        lump.setColorAt(i * 3 + k, c);
      });
    });
    trunk.instanceMatrix.needsUpdate = true; lump.instanceMatrix.needsUpdate = true;
    if (lump.instanceColor) lump.instanceColor.needsUpdate = true;
    scene.add(trunk); scene.add(lump);

    // 꽃
    const F = 360, fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 6, 5), basic({ color: 0xffffff }), F);
    let n = 0; const cc = new THREE.Color();
    while (n < F) {
      const th = rnd() * Math.PI * 2, r = 70 + rnd() * 66;
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 8 && z > 50) continue;
      m4.compose(new THREE.Vector3(x, 0.18, z), q, new THREE.Vector3(1, 1, 1)); fl.setMatrixAt(n, m4);
      cc.setHex([0xff9bb5, 0xffe08a, 0xffffff, 0xc9a7ff][n % 4]); fl.setColorAt(n, cc); n++;
    }
    fl.frustumCulled = false; if (fl.instanceColor) fl.instanceColor.needsUpdate = true; scene.add(fl);
  });

  /* ============================================================
     공연장 안 꾸미기 (조명줄 / 매점 / 꽃밭 / 풍선 / 깃발 / 꽃잎 / 열기구)
     ============================================================ */
  const onPlatform = (x, z, m) => [MAIN, RUNWAY, TBAR].some((p) => Math.abs(x - p.cx) < p.hw + m && Math.abs(z - p.cz) < p.hd + m);
  const pastel = [0xff9bb5, 0xffd36e, 0x8fd4a0, 0x8cc8ff, 0xc9a7ff, 0xffffff];

  /* 반짝이는 조명줄 (기둥 사이에 처진 전구) */
  step("조명줄", () => {
    const pole = (x, z, h) => {
      box(scene, x, h / 2, z, 0.35, h, 0.35, WOOD_D);
      box(scene, x, h + 0.1, z, 0.7, 0.25, 0.7, WOOD_L);
      solids.push({ x, z, r: 0.5 });
    };
    const lines = [], H = 7.5;
    const PZ = [-14, 6, 26, 44];
    for (const s of [-1, 1]) {
      PZ.forEach((z) => pole(s * 30, z, H));
      for (let i = 0; i < PZ.length - 1; i++) lines.push([s * 30, PZ[i], s * 30, PZ[i + 1], 2.2]);
    }
    for (const z of [6, 26, 44]) lines.push([-30, z, 30, z, 3.4]);
    let total = 0; for (const l of lines) total += Math.round(Math.hypot(l[2] - l[0], l[3] - l[1]) / 1.1);
    const bl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), basic({ color: WARM }), total);
    const hl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), basic({ color: 0xffd070, transparent: true, opacity: 0.2, depthWrite: false }), total);
    const m4 = new THREE.Matrix4(); let n = 0;
    for (const [x0, z0, x1, z1, sag] of lines) {
      const k = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1);
      for (let i = 0; i < k; i++) {
        const t = (i + 0.5) / k;
        m4.makeTranslation(x0 + (x1 - x0) * t, H - Math.sin(t * Math.PI) * sag, z0 + (z1 - z0) * t);
        bl.setMatrixAt(n, m4); hl.setMatrixAt(n, m4); n++;
      }
    }
    scene.add(bl); scene.add(hl);
    anims.push((t) => { hl.material.opacity = 0.18 + Math.sin(t * 1.7) * 0.06; });
    bunting(0, H - 0.3, 35, 30, H - 0.3, 35, 14);          // 가운데 깃발 줄
  });

  /* 매점 (줄무늬 차양) */
  step("매점", () => {
    const awn = (c1, c2) => canvasTex(128, 64, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * 16, 0, 16, h); }
    });
    const stalls = [[-46, 30, "#ff9bb5"], [46, 30, "#8cc8ff"], [-48, 6, "#ffd36e"], [48, 6, "#8fd4a0"]];
    for (const [x, z, col] of stalls) {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(-x, -z); scene.add(g);
      box(g, 0, 0.55, 0, 4.2, 1.1, 1.6, WOOD);
      box(g, 0, 1.15, 0.1, 4.4, 0.12, 1.9, WOOD_L);
      for (const sx of [-1, 1]) box(g, sx * 2.0, 1.6, -0.7, 0.15, 3.2, 0.15, WOOD_D);
      box(g, 0, 1.6, -0.85, 4.1, 3.0, 0.1, 0xf6e6c6);
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), basic({ map: awn(col, "#fff6e0"), side: THREE.DoubleSide }));
      roof.position.set(0, 3.2, 0.35); roof.rotation.x = -Math.PI / 2 + 0.28; g.add(roof);
      for (let i = 0; i < 9; i++) {                                         // 진열한 간식/굿즈
        const it = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), basic({ color: pastel[i % pastel.length] }));
        it.position.set(-1.6 + i * 0.4, 1.4, 0.15); g.add(it);
      }
      solids.push({ x, z, rot: g.rotation.y, hx: 2.3, hz: 1.0 });
    }
  });

  /* 꽃밭 + 벤치 (울타리 안쪽) */
  step("꽃밭", () => {
    const spots = [];
    for (let i = 0; i < 22; i++) {
      const th = -Math.PI + 0.45 + (i / 22) * (Math.PI * 2 - 0.9);
      if (Math.abs(th) < 0.28) continue;
      const r = R_WALL - 4.5, x = r * Math.sin(th), z = r * Math.cos(th);
      if (onPlatform(x, z, 3) || z < -30) continue;
      spots.push([x, z, th]);
    }
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), basic({ color: 0xffffff }), spots.length * 14);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); let n = 0;
    for (const [x, z] of spots) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 0.7, 20), basic({ color: WOOD_L })); ring.position.set(x, 0.35, z); scene.add(ring);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.72, 20), basic({ color: 0x7ec35c })); soil.position.set(x, 0.37, z); scene.add(soil);
      for (let k = 0; k < 14; k++) {
        const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 1.6;
        m4.compose(new THREE.Vector3(x + Math.cos(a) * d, 0.85 + rnd() * 0.25, z + Math.sin(a) * d), q, new THREE.Vector3(1, 1, 1));
        fl.setMatrixAt(n, m4); c.setHex(pastel[Math.floor(rnd() * 5)]); fl.setColorAt(n, c); n++;
      }
      solids.push({ x, z, r: 2.1 });
    }
    fl.frustumCulled = false; if (fl.instanceColor) fl.instanceColor.needsUpdate = true; scene.add(fl);
    // 벤치 (플랜터 사이)
    for (let i = 0; i < spots.length - 1; i += 3) {
      const th = (spots[i][2] + spots[i + 1][2]) / 2, r = R_WALL - 4.5, x = r * Math.sin(th), z = r * Math.cos(th);
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = th + Math.PI; scene.add(g);
      box(g, 0, 0.5, 0, 2.4, 0.15, 0.7, WOOD); box(g, 0, 0.95, -0.3, 2.4, 0.6, 0.12, WOOD);
      for (const sx of [-1, 1]) box(g, sx * 1.05, 0.25, 0, 0.12, 0.5, 0.6, WOOD_D);
      solids.push({ x, z, rot: th + Math.PI, hx: 1.3, hz: 0.5 });
    }
  });

  /* 풍선 묶음 */
  step("풍선", () => {
    const clusters = [[-26, 36], [26, 36], [-38, -6], [38, -6], [-24, 52], [24, 52], [-30, -22], [30, -22]];
    const all = [];
    for (const [x, z] of clusters) {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      box(g, 0, 0.2, 0, 0.8, 0.4, 0.8, WOOD_D);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05, d = 0.5 + (i % 2) * 0.5, h = 4.6 + (i % 3) * 0.9;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), basic({ color: pastel[i % 5] }));
        b.scale.y = 1.2; b.position.set(Math.cos(a) * d, h, Math.sin(a) * d); g.add(b);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, h, 4), basic({ color: 0xffffff }));
        st.position.set(Math.cos(a) * d * 0.5, h / 2, Math.sin(a) * d * 0.5); g.add(st);
      }
      all.push(g);
    }
    anims.push((t) => all.forEach((g, i) => { g.rotation.z = Math.sin(t * 0.8 + i) * 0.03; g.rotation.x = Math.cos(t * 0.7 + i) * 0.03; }));
  });

  /* 런웨이 양옆 깃발 */
  step("깃발", () => {
    const flags = [];
    for (const s of [-1, 1]) for (const z of [-20, -8, 4]) {
      const x = s * 6.2;
      box(scene, x, 3, z, 0.15, 6, 0.15, WOOD_D);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3), basic({ color: pastel[Math.abs(z + s) % 5], side: THREE.DoubleSide }));
      f.geometry.translate(1.2, 0, 0);
      f.position.set(x, 5.2, z); scene.add(f); flags.push(f);
    }
    anims.push((t) => flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 2 + i) * 0.35; }));
  });

  /* 땅에 흩어진 꽃잎 (콘페티) */
  step("꽃잎", () => {
    const N = 420, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2), basic({ color: 0xffffff, side: THREE.DoubleSide }), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); let n = 0, tries = 0;
    while (n < N && tries++ < 5000) {
      const x = (rnd() - 0.5) * 70, z = -26 + rnd() * 70;
      if (onPlatform(x, z, 1.5)) continue;
      e.set(-Math.PI / 2, 0, rnd() * 6.28); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, 0.1, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(n, m4);
      c.setHex([0xffb3c8, 0xfff0d2, 0xffd9a0, 0xffc2d6][n % 4]); im.setColorAt(n, c); n++;
    }
    im.count = n; im.frustumCulled = false; if (im.instanceColor) im.instanceColor.needsUpdate = true; scene.add(im);
  });

  /* 울타리 안쪽 나무 */
  step("안쪽 나무", () => {
    const spots = [[-52, 20], [52, 20], [-54, -4], [54, -4], [-44, -26], [44, -26], [-36, 46], [36, 46]];
    for (const [x, z] of spots) {
      const s = 1.0 + rnd() * 0.3;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.5 * s, 3 * s, 6), basic({ color: 0x7b5b3c })); tr.position.set(x, 1.5 * s, z); scene.add(tr);
      for (const [dx, dy, dz, ls] of [[0, 5.2, 0, 2.7], [1.6, 4.3, 0.7, 1.9], [-1.5, 4.6, -0.8, 2.0]]) {
        const l = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), basic({ color: rnd() < 0.3 ? 0xf4b8c8 : 0x79c260 }));
        l.scale.set(ls * s, ls * s * 0.9, ls * s); l.position.set(x + dx * s, dy * s, z + dz * s); scene.add(l);
      }
      solids.push({ x, z, r: 1.3 * s });
    }
  });

  /* 하늘 위 열기구 */
  step("열기구", () => {
    const tex = canvasTex(256, 128, (g, w, h) => {
      const cols = ["#ff8a8a", "#fff3d6", "#8cc8ff", "#fff3d6", "#ffd36e", "#fff3d6"];
      for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
    });
    const g = new THREE.Group(); scene.add(g);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), basic({ map: tex })); ball.scale.y = 1.15; ball.position.y = 9; g.add(ball);
    const bas = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.2), basic({ color: WOOD })); bas.position.y = -0.2; g.add(bas);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 6.4, 4), basic({ color: 0x7a5434 })); r.position.set(a * 0.9, 3.2, b * 0.9); g.add(r);
    }
    anims.push((t) => {
      const a = t * 0.012 + 2.2;
      g.position.set(Math.sin(a) * 105, 48 + Math.sin(t * 0.3) * 2, Math.cos(a) * 105); g.rotation.y = a;
    });
  });

  /* ---------- 통과 못 하게 막기 + 움직이는 것들 ---------- */
  const PR = 0.5;   // 캐릭터 크기
  let warned = false;
  const t0 = performance.now();
  const tick = () => {
    requestAnimationFrame(tick);
    const t = (performance.now() - t0) / 1000;
    for (const f of anims) { try { f(t); } catch (e) {} }
    let me = null;
    try { me = getMe && getMe(); } catch (e) { if (!warned) { warned = true; console.log("충돌 오류", e); } }
    if (!me || typeof me.x !== "number" || typeof me.z !== "number") return;
    for (let pass = 0; pass < 2; pass++) {
      for (const o of solids) {
        if (o.r) {
          const dx = me.x - o.x, dz = me.z - o.z, rr = o.r + PR, d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 0.0001;
            me.x = o.x + (dx / d) * rr; me.z = o.z + (dz / d) * rr;
          }
        } else {
          const c = Math.cos(o.rot), n = Math.sin(o.rot);
          const dx = me.x - o.x, dz = me.z - o.z;
          const lx = dx * c - dz * n, lz = dx * n + dz * c;
          const ox = o.hx + PR - Math.abs(lx), oz = o.hz + PR - Math.abs(lz);
          if (ox > 0 && oz > 0) {
            let nx = lx, nz = lz;
            if (ox < oz) nx = (lx < 0 ? -1 : 1) * (o.hx + PR); else nz = (lz < 0 ? -1 : 1) * (o.hz + PR);
            me.x = o.x + nx * c + nz * n; me.z = o.z - nx * n + nz * c;
          }
        }
      }
    }
  };
  requestAnimationFrame(tick);
}
