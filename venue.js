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
  count: 12,         // 빛줄기 개수
  opacity: 0.16,     // 진하기 (0.1 = 은은, 0.3 = 진함)
  color: 0xfff1a8,   // 색 (예: 0xffb7d1 분홍, 0xb7ecff 하늘색)
  width: 1.5,        // 빛줄기 굵기 (가운데 밝은 심은 이 값의 약 20%)
  length: 34,        // 빛줄기 길이
  speed: 0.5,        // 움직이는 속도 (0 = 멈춤)
  swing: 0.08,       // 좌우로 흔들리는 폭 (0 = 안 흔들림)
  tilt: 0.12,        // 앞쪽으로 기울어진 정도 (0 = 바로 아래)
  fan: true,         // true = 가운데는 곧게, 양끝은 바깥으로 살짝 펼쳐지는 모양 / false = 엇갈려 움직이는 모양
};

const WOOD = 0xb98a5a, WOOD_D = 0x7a5434, WOOD_L = 0xd9b27c, CREAM = 0xfff3d6;
const WARM = 0xffd978;

export function buildExterior(THREE, scene, P) {
  const { R_WALL, WALL_H, GATE, R_MAX, MAIN, RUNWAY, TBAR, SCREEN_W, SCREEN_H, SCREEN_POS, getMe, STAGE } = P;
  const solids = [];                       // 통과 못 하는 것들 (원 또는 회전 상자)
  const anims = [];                        // 매 프레임 움직이는 것들
  const step = (name, fn) => { try { fn(); } catch (e) { console.log("풍경 오류:", name, e); } };
  let seed = 20261218;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let collectStage = false; const allMats = [];                        // 모든 재질을 모아 둬요 (배경조명이 무대뿐 아니라 주변 전체의 색을 바꿔요)
  const basic = (o) => {
    const m = new THREE.MeshBasicMaterial(o);
    if (m.color && m.color.clone && o.blending !== THREE.AdditiveBlending) { const e = { m, c: m.color.clone(), stage: !!(collectStage && !o.transparent) }; allMats.push(e); m.userData = m.userData || {}; m.userData.e = e; }
    return m;
  };
  const baseOf = (m) => (m && m.userData && m.userData.e ? m.userData.e.c : (m ? m.color : null));   // 하늘 시간이 바꾸는 "원래 색"
  const TINT = new THREE.Color(1, 1, 1); let DIM = 0;                      // 배경조명: 색감(TINT)과 어두움(DIM)
  const applyTint = () => {
    const g = 1 - 0.6 * DIM, f = 1 - 0.88 * DIM;                            // 주변은 최대 60%, 무대는 최대 88%까지 어두워져요
    for (const e of allMats) e.m.color.copy(e.c).multiply(TINT).multiplyScalar(e.stage ? f : g);
  };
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

  /* ---------- 하늘 (접속한 기기의 시계에 맞춰 새벽/낮/노을/밤으로 바뀌어요 — 배경만 바뀌고 공연장은 늘 밝아요) ---------- */
  const bgMats = []; let seaMat = null, cloudMat = null, skyTex = null, skyCtx = null, skyHour = null, hourOverride = null;
  const ambMats = [], amb = (m) => { ambMats.push(m); return m; };      // 밤에 살짝 어두워지는 땅/나무 재질
  let starMat = null, starPts = null, starLevel = 0;
  const bgMat = (color) => { const m = basic({ color }); bgMats.push({ m, base: new THREE.Color(color) }); return m; };
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const K = (h, top, mid, hor, cloud, star, dark) => ({ h, top: rgb(top), mid: rgb(mid), hor: rgb(hor), cloud: rgb(cloud), star, dark });
  const SKYK = [                                            // 시간대별 하늘 색 (시, 위쪽, 가운데, 지평선, 구름, 별, 어두움)
    K(0, "#03061a", "#090f2e", "#141d46", "#363f6a", 1, 1),   K(5, "#1a2460", "#755ea0", "#ffa890", "#e8a8a8", 0.4, 0.5),
    K(7, "#5aa4ec", "#a7d6f7", "#ffe9cf", "#ffffff", 0, 0.1), K(12, "#4f9be6", "#8fcdf5", "#e8f2f8", "#ffffff", 0, 0),
    K(17, "#5aa0e0", "#b7d6ee", "#ffe3b8", "#fff6ea", 0, 0),  K(19, "#4a5ea8", "#e49a8a", "#ffc07a", "#ffb08a", 0.15, 0.3),
    K(21, "#070c26", "#151a46", "#3a3160", "#454a80", 0.85, 0.85), K(24, "#03061a", "#090f2e", "#141d46", "#363f6a", 1, 1),
  ];
  const keyAt = (hr) => {
    let i = 0; while (i < SKYK.length - 2 && hr >= SKYK[i + 1].h) i++;
    const a = SKYK[i], b = SKYK[i + 1], t = Math.max(0, Math.min(1, (hr - a.h) / (b.h - a.h)));
    const L = (x, y) => x.map((v, n) => v + (y[n] - v) * t);
    return { top: L(a.top, b.top), mid: L(a.mid, b.mid), hor: L(a.hor, b.hor), cloud: L(a.cloud, b.cloud), star: a.star + (b.star - a.star) * t, dark: a.dark + (b.dark - a.dark) * t };
  };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;
  const drawSky = (hr) => {
    const g = skyCtx, w = 1024, h = 512, hz = h / 2, k = keyAt(hr);
    let sd = 777; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;     // 매번 같은 별/구름 위치
    const gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, css(k.top)); gr.addColorStop(0.55, css(k.mid)); gr.addColorStop(1, css(k.hor));
    g.fillStyle = gr; g.fillRect(0, 0, w, hz);
    g.fillStyle = css(k.hor); g.fillRect(0, hz, w, hz);
    const body = (x, y, rad, c0, c1) => {                           // 해/달 (빛 번짐 + 동그라미)
      const gl = g.createRadialGradient(x, y, 0, x, y, rad * 6);
      gl.addColorStop(0, c0); gl.addColorStop(0.25, c1); gl.addColorStop(1, "rgba(255,230,180,0)");
      g.fillStyle = gl; g.fillRect(x - rad * 6, y - rad * 6, rad * 12, rad * 12);
    };
    const es = Math.sin(Math.PI * (hr - 6) / 12);                     // 해의 높이 (6시 뜸 ~ 18시 짐)
    if (es > -0.12) {
      const y = hz * (1 - 0.55 * (es * 0.8 + 0.1)), warm = Math.max(0, 1 - es * 2.2);
      body(w * 0.75, y, 20, `rgba(255,${246 - warm * 60 | 0},${210 - warm * 90 | 0},1)`, `rgba(255,${214 - warm * 40 | 0},${150 - warm * 30 | 0},.5)`);
    }
    const hm = ((hr - 18) % 24 + 24) % 24, em = Math.sin(Math.PI * hm / 12);   // 달 (18시 뜸 ~ 6시 짐)
    if (em > -0.12 && k.dark > 0.3) {
      const y = hz * (1 - 0.55 * (em * 0.8 + 0.1));
      body(w * 0.85, y, 11, "rgba(255,255,245,.95)", "rgba(220,230,255,.35)");
      g.fillStyle = "rgba(250,250,238,.98)"; g.beginPath(); g.arc(w * 0.85, y, 13, 0, 7); g.fill();
      g.fillStyle = "rgba(200,205,220,.5)"; g.beginPath(); g.arc(w * 0.85 + 4, y - 3, 3.5, 0, 7); g.arc(w * 0.85 - 4, y + 4, 2.5, 0, 7); g.fill();
    }
    const rbA = Math.max(0, 1 - Math.abs(hr - 12) / 5) * 0.55;       // 무지개는 낮에만
    if (rbA > 0.02) {
      const rb = ["#ff8a8a", "#ffb870", "#fff08a", "#9ee38f", "#8cc8ff", "#b69cff"];
      for (let i = 0; i < rb.length; i++) { g.strokeStyle = rb[i]; g.globalAlpha = rbA; g.lineWidth = 6; g.beginPath(); g.arc(w * 0.64, hz + 10, 125 - i * 5, Math.PI, 0); g.stroke(); }
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 22; i++) {                                    // 구름 (그림 끝에서 잘리지 않게 양쪽 끝을 이어서 그려요)
      const x = rr() * w, y = hz * (0.25 + rr() * 0.55), r = 20 + rr() * 30;
      for (let n = 0; n < 5; n++) {
        const cr = r * (0.7 + rr() * 0.5);
        for (const off of [0, -w]) {
          const cx = x + n * r * 0.55 + off;
          const rg = g.createRadialGradient(cx, y, 0, cx, y, cr);
          rg.addColorStop(0, css(k.cloud, 0.92)); rg.addColorStop(0.6, css(k.cloud, 0.7)); rg.addColorStop(1, css(k.cloud, 0));
          g.fillStyle = rg; g.beginPath(); g.ellipse(cx, y, cr, cr * 0.55, 0, 0, Math.PI * 2); g.fill();
        }
      }
    }
    skyTex.needsUpdate = true;
    starLevel = k.star; if (starPts) starPts.visible = k.star > 0.02;
    for (const m of ambMats) { const c = baseOf(m); if (c) c.setRGB(1 - 0.3 * k.dark, 1 - 0.27 * k.dark, 1 - 0.1 * k.dark); }
    // 바다·먼 섬·떠다니는 구름 색 맞추기 (공연장은 그대로)
    if (seaMat && baseOf(seaMat)) baseOf(seaMat).setRGB(1 - 0.7 * k.dark, 1 - 0.64 * k.dark, 1 - 0.4 * k.dark);
    if (cloudMat && baseOf(cloudMat)) baseOf(cloudMat).setRGB(k.cloud[0] / 255, k.cloud[1] / 255, k.cloud[2] / 255);
    for (const { m, base } of bgMats) {
      const c = baseOf(m); if (!c) continue;
      c.copy(base).multiplyScalar(1 - 0.6 * k.dark); c.b = Math.min(1, c.b * (1 + 0.25 * k.dark));
    }
    applyTint();
  };
  const skyUpdate = (force) => {
    if (!skyCtx) return;
    const d = new Date(), hr = hourOverride != null ? hourOverride : d.getHours() + d.getMinutes() / 60;
    if (!force && skyHour != null && Math.abs(hr - skyHour) < 0.05) return;
    skyHour = hr; drawSky(hr);
  };
  step("하늘", () => {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512; skyCtx = c.getContext("2d");
    skyTex = new THREE.CanvasTexture(c); skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24),
      basic({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.renderOrder = -10; scene.add(sky);
    // 별: 하늘 그림에 그리면 위쪽에서 길게 늘어나서, 동그란 점으로 따로 뿌려요
    const SN = 650, sp = new Float32Array(SN * 3), sc = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) {
      const th = rnd() * Math.PI * 2, y = 0.04 + rnd() * 0.96, rr2 = Math.sqrt(1 - y * y), R = 425, b = 0.45 + rnd() * 0.55;
      sp[i * 3] = Math.cos(th) * rr2 * R; sp[i * 3 + 1] = y * R; sp[i * 3 + 2] = Math.sin(th) * rr2 * R;
      sc[i * 3] = b; sc[i * 3 + 1] = b; sc[i * 3 + 2] = b * 0.95;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    const dot = canvasTex(32, 32, (g, w, h) => {
      const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.4, "rgba(255,255,255,.85)"); rg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    starMat = new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    starPts = new THREE.Points(sg, starMat); starPts.renderOrder = -9; starPts.frustumCulled = false; scene.add(starPts);
    anims.push((t) => { if (starMat) starMat.opacity = starLevel * (0.8 + 0.2 * Math.sin(t * 1.3)); });
    skyUpdate(true);
    setInterval(() => { try { skyUpdate(false); } catch (e) {} }, 30000);
    if (STAGE) STAGE.sky = { setHour: (h) => { hourOverride = h == null ? null : Number(h); skyUpdate(true); }, getHour: () => skyHour };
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
    seaMat = basic({ map: sea });
    flat(new THREE.CircleGeometry(700, 48), seaMat, -4.2);

    const cliff = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = "#c9a06a"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 22) { g.fillStyle = y % 44 ? "#b98f58" : "#d6b27c"; g.fillRect(0, y, w, 12); }
      g.fillStyle = "#8fc460"; g.fillRect(0, 0, w, 16);                  // 윗부분 풀
      g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, 16 + (x / 16 % 2) * 10); g.lineTo(w, 0); g.lineTo(0, 0); g.fill();
    }, [60, 1]);
    const R_ISL = R_MAX + 8;
    const wallM = new THREE.Mesh(new THREE.CylinderGeometry(R_ISL, R_ISL - 6, 9, 96, 1, true), amb(basic({ map: cliff, side: THREE.DoubleSide })));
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
    flat(new THREE.CircleGeometry(R_ISL, 96), amb(basic({ map: grass })), 0);

    // 공연장 안쪽 잔디 (줄무늬로 깎은 느낌)
    const turf = canvasTex(256, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#a8dc7c" : "#98d06c"; g.fillRect(0, i * h / 8, w, h / 8); }
    }, [16, 16]);
    amb(lay(flat(new THREE.CircleGeometry(R_WALL, 96), basic({ map: turf }), 0.03).material));

    // 입구 → 광장으로 이어지는 길 (벽돌)
    const brick = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#c9a874"; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
        const d = Math.floor(rnd() * 22) - 11;
        g.fillStyle = `rgb(${228 + d},${196 + d},${146 + d})`;
        g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
      }
    }, [3, 8]);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(14, R_MAX - R_WALL + 6), amb(lay(basic({ map: brick }))));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.06, R_WALL + (R_MAX - R_WALL + 6) / 2); scene.add(path);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), amb(lay(basic({ map: brick }))));   // 문 안쪽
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
      const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.7, 9, 24), bgMat(0xc9a06a));
      c.position.y = -4.5; g.add(c);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.4, 24), bgMat(0x9bd36f));
      cap.position.y = -0.2; g.add(cap);
      const hill = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bgMat(0x86c45f));
      hill.scale.y = 0.5 + rnd() * 0.4; g.add(hill);
      for (let t = 0; t < 3; t++) {
        const a = rnd() * 6.28, d = rad * (0.2 + rnd() * 0.5), s = 1.4 + rnd() * 1.2;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.4 * s, 2.2 * s, 6), bgMat(0x7b5b3c));
        tr.position.set(Math.cos(a) * d, 1.1 * s + 0.3, Math.sin(a) * d); g.add(tr);
        const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8 * s, 1), bgMat(0x6f9b57));
        lf.position.set(tr.position.x, 3.2 * s + 0.3, tr.position.z); g.add(lf);
      }
    }
    // 둥둥 떠다니는 구름
    const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
    const sph = new THREE.SphereGeometry(1, 10, 8), cm = cloudMat = basic({ color: 0xffffff });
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
  const SAG = 5, HALF = 27, PEAK = 25;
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

  collectStage = true;
  step("무대 바닥", () => {
    for (const p of [MAIN]) {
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
    }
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

  /* ---------- 큰 화면 틀 + 옆 화면 ---------- */
  step("화면", () => {
    const [sx, sy, sz] = SCREEN_POS;
    // 뒤 판 (화면 뒤에 보이는 어두운 나무)
    box(scene, 0, TOP + 11.2, Z_BACK - 1.0, 52, 22.4, 0.5, 0x6b4f35);
    // 큰 화면 검은 바탕 + 나무 테두리 (영상은 script.js 의 구멍에 비쳐요)
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W + 0.6, SCREEN_H + 0.6), basic({ color: 0x050505 }));
    dark.position.set(sx, sy, sz - 0.05); scene.add(dark);
    const bw = 0.55;
    box(scene, sx, sy + SCREEN_H / 2 + 0.3 + bw / 2, sz - 0.1, SCREEN_W + 0.6 + bw * 2, bw, 0.7, WOOD_L);
    box(scene, sx, sy - SCREEN_H / 2 - 0.3 - bw / 2, sz - 0.1, SCREEN_W + 0.6 + bw * 2, bw, 0.7, WOOD_L);
    for (const s of [-1, 1]) box(scene, sx + s * (SCREEN_W / 2 + 0.3 + bw / 2), sy, sz - 0.1, bw, SCREEN_H + 0.6 + bw * 2, 0.7, WOOD_L);
    // 옆 화면 2개: 영상 대신 부드럽게 변하는 무늬 (안쪽으로 살짝 기울어요)
    const pw = 8.6, ph = 14, CWD = 256, CHT = Math.round(256 * ph / pw);       // 화면 비율과 같은 그림 크기 (글자가 안 찌그러져요)
    const c = document.createElement("canvas"); c.width = CWD; c.height = CHT;
    const g = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    let t = 0;
    const paint = () => {                                                      // 영상을 방해하지 않게 차분한 색이 천천히 변해요
      t += 1;
      const gr = g.createLinearGradient(0, 0, CWD, CHT);
      const h1 = (215 + t * 2) % 360, h2 = (h1 + 55) % 360;
      gr.addColorStop(0, `hsl(${h1},50%,40%)`); gr.addColorStop(1, `hsl(${h2},55%,48%)`);
      g.fillStyle = gr; g.fillRect(0, 0, CWD, CHT);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "900 100px 'Arial Black', Arial, sans-serif";
      const k = (CWD * 0.66) / g.measureText(SIGN_TEXT).width;               // 글자 폭을 화면 폭의 66%로
      g.font = `900 ${Math.floor(100 * k)}px 'Arial Black', Arial, sans-serif`;
      g.fillStyle = "rgba(255,255,255,.92)"; g.fillText(SIGN_TEXT, CWD / 2, CHT / 2);
      g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(CWD * 0.2, CHT / 2 + 100 * k * 0.55, CWD * 0.6, 3);   // 글자 아래 얇은 선
      tex.needsUpdate = true;
    };
    paint(); setInterval(paint, 500);
    const syS = sy - 1.8;                                                      // 옆 화면 높이: 아래로 내릴 만큼 (숫자 키우면 더 내려가요)
    const xS = 16.3 + pw / 2;                                                  // 큰 기둥 바로 바깥
    for (const s of [-1, 1]) {
      const grp = new THREE.Group(); grp.position.set(s * xS, syS, sz - 0.1); scene.add(grp);
      box(grp, 0, 0, -0.15, pw + 0.3, ph + 0.3, 0.3, 0x2a2530);                // 얇은 어두운 테두리
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), basic({ map: tex })); p.position.z = 0.02; grp.add(p);
      const bot = syS - ph / 2 - 0.15;                                          // 화면 아래 받침 (무대 바닥까지)
      box(scene, s * xS, bot / 2, sz - 0.4, pw + 0.3, bot, 1.4, 0x3a2f2a);
    }
  });

  /* ---------- 나무 기둥 + 스피커 ---------- */
  step("기둥", () => {
    const pil = woodMat([1, 6], true);
    const pillar = (x, z, w) => {
      const top = roofY(Math.abs(x) + w) - 0.35, h = top - TOP;
      boxT(scene, x, TOP + h / 2, z, w, h, w, pil);
      box(scene, x, TOP + 0.4, z, w + 0.4, 0.8, w + 0.4, WOOD_L);       // 아래 받침
      box(scene, x, top - 0.3, z, w + 0.4, 0.6, w + 0.4, WOOD_L);       // 위 받침
    };
    for (const s of [-1, 1]) {
      pillar(s * 15.5, Z_BACK + 0.9, 1.4);                              // 큰 화면 양옆 굵은 기둥
      pillar(s * 20.2, Z_FRONT - 2.6, 1.0);                             // 앞쪽 모서리 기둥
      pillar(s * 25.4, Z_BACK + 0.9, 1.0);                              // 바깥 기둥 (땅까지)
    }
    // 스피커 줄 (기둥 바깥쪽에 매달림)
    const spk = basic({ color: 0x3f3b46 }), grill = basic({ color: 0x6f6a78 });
    for (const s of [-1, 1]) {
      const x = s * 15.5, z = Z_BACK + 2.4;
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
    anims.push((t) => { halo.material.opacity = (0.2 + Math.sin(t * 2.2) * 0.06) * (1 - DIM); });

    // 지붕 밑 조명 트러스 + 조명
    const tr = basic({ color: 0x4d4a54 });
    const lampInfo = [], LAMP_ORIG = [0xfff3b0, 0xffb7d1, 0xb7ecff];
    for (const z of [Z_BACK + 2.5, Z_BACK + 6, Z_BACK + 9.2]) {
      box(scene, 0, 21.6, z, 36, 0.4, 0.4, 0x4d4a54);
      box(scene, 0, 22.4, z, 36, 0.3, 0.3, 0x4d4a54);
      for (let x = -17; x <= 17; x += 4.25) {
        box(scene, x, 22.0, z, 0.2, 0.9, 0.2, 0x4d4a54);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.8, 10), basic({ color: 0x2f2d36 }));
        can.position.set(x, 21.0, z); scene.add(can);
        const col = Math.round(x / 4.25 + 20), lensMat = basic({ color: LAMP_ORIG[col % 3] });
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), lensMat);
        lens.rotation.x = Math.PI / 2; lens.position.set(x, 20.59, z); scene.add(lens);
        lampInfo.push({ m: lensMat, col, x, z, sp: null });
      }
    }
    // 노란 십자 빛줄기 — 기본값은 맨 위 LIGHT, 영상 연출(effects.js)이 STAGE.lights.set(...)으로 바꿔요
    const NB = Math.max(LIGHT.count, 12);
    const L = { on: LIGHT.on, count: LIGHT.count, color: LIGHT.color, colors: null, rainbow: false, opacity: LIGHT.opacity,
      speed: LIGHT.speed, swing: LIGHT.swing, tilt: LIGHT.tilt, strobe: 0, fan: LIGHT.fan, dim: 0, mask: null, suspend: false,
      bright: 1, wmul: 1, lenmul: 1, spread: 0, sweep: null, lamp: { on: true, color: null, bright: 1 } };
    /* 실제 공연 조명처럼: 밝고 가는 심(안쪽) + 은은한 바깥 빛 + 조명 끝의 밝은 점. 멀어질수록 옅어져요 */
    const glowTex = canvasTex(64, 64, (g, w, h) => {
      const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.18, "rgba(255,255,255,.8)"); rg.addColorStop(0.5, "rgba(255,255,255,.22)"); rg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    for (const li of lampInfo) {                                         // 천장 조명기구 렌즈 빛 (색을 바꾸면 은은하게 번져요)
      const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const sp = new THREE.Sprite(sm); sp.scale.set(2.6, 2.6, 1); sp.position.set(li.x, 20.3, li.z); sp.visible = false; scene.add(sp); li.sp = sp;
    }
    let lampKey = "";
    const applyLamps = () => {
      const lp = L.lamp || {}, key = JSON.stringify(lp);
      if (key === lampKey) return; lampKey = key;
      const on = lp.on !== false, br = lp.bright == null ? 1 : lp.bright;
      const cols = lp.color == null ? null : (Array.isArray(lp.color) ? lp.color : [lp.color]);
      for (const li of lampInfo) {
        const base = baseOf(li.m); if (!base) continue;
        if (!on) { base.setHex(0x1b1b20); li.sp.visible = false; continue; }
        if (!cols || !cols.length) { base.setHex(LAMP_ORIG[li.col % 3]); li.sp.visible = false; continue; }
        const c = cols[li.col % cols.length];
        base.setHex(c).multiplyScalar(Math.min(1, 0.35 + 0.65 * br));
        li.sp.material.color.setHex(c); li.sp.material.opacity = Math.min(1, 0.55 * br); li.sp.visible = br > 0.02;
      }
      applyTint();
    };
    const fadeCone = (geo, apexY, len) => {                              // 뾰족한 끝에서 멀어질수록 어두워지는 색 (겹쳐 그리는 방식이라 어두우면 안 보여요)
      try {
        const pa = geo.attributes.position, n = pa.count, ca = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const tt = Math.min(1, Math.abs(pa.getY(i) - apexY) / len), c = 1 - 0.97 * Math.pow(tt, 0.55); ca[i * 3] = ca[i * 3 + 1] = ca[i * 3 + 2] = c; }
        geo.setAttribute("color", new THREE.BufferAttribute(ca, 3));
      } catch (e) {}
    };
    const makeBeam = (len, rCore, rOut, up) => {
      const g = new THREE.Group(), parts = {}, cones = [];
      for (const [key, r, segs] of [["out", rOut, 18], ["core", rCore, 12]]) {
        const geo = new THREE.ConeGeometry(r, len, segs, 1, true);
        if (up) { geo.rotateX(Math.PI); fadeCone(geo, -len / 2, len); } else fadeCone(geo, len / 2, len);
        const mt = basic({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide });
        const cone = new THREE.Mesh(geo, mt); cone.position.y = up ? len / 2 : -len / 2; g.add(cone); parts[key] = mt; cones.push(cone);
      }
      const gm = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const gl = new THREE.Sprite(gm); gl.scale.set(up ? 1.8 : 2.4, up ? 1.8 : 2.4, 1); g.add(gl);
      return { g, out: parts.out, core: parts.core, glow: gm, cones, len, up, s: 1 };
    };
    const WHITE_ = new THREE.Color(1, 1, 1), tmpC = new THREE.Color();
    const setBeam = (B, color, op, br) => {                              // 색·진하기(투명도)·밝기 적용 (심은 색을 하얗게 섞어요). 진하기=바깥 빛, 밝기=가운데 심과 끝의 빛
      br = br == null ? 1 : br;
      B.out.color.copy(color); B.out.opacity = Math.min(1, op * 1.4);
      B.core.color.copy(color).lerp(WHITE_, 0.45); B.core.opacity = Math.min(1, op * 3.0 * br);
      B.glow.color.copy(color).lerp(WHITE_, 0.35); B.glow.opacity = Math.min(1, (0.25 + op * 2.6) * br);
    };
    const setWide = (B, w) => { if (B.w === w) return; B.w = w; for (const c of B.cones) { c.scale.x = w; c.scale.z = w; } };   // 빛줄기 굵기 배율
    const setLen = (B, s) => { if (B.s === s) return; B.s = s; for (const c of B.cones) { c.scale.y = s; c.position.y = (B.up ? 1 : -1) * B.len / 2 * s; } };   // 빛줄기 길이만 줄이고 늘려요
    const beams = [];
    for (let i = 0; i < NB; i++) {
      const B = makeBeam(LIGHT.length, LIGHT.width * 0.18, LIGHT.width * 0.7, false);
      B.g.position.set(NB > 1 ? -24 + i * 48 / (NB - 1) : 0, 20.6, Z_BACK + 6);
      scene.add(B.g); beams.push(B);
    }
    /* 바닥 핀조명: 무대 앞쪽 바닥에서 위쪽 또는 객석쪽으로 비춰요 (기본은 꺼져 있어요, effects.js 가 켜요) */
    const NF = 14;
    const LF = { on: false, count: NF, color: 0xfff1a8, colors: null, rainbow: false, opacity: 0.26, speed: 0.5, swing: 0.1, strobe: 0, bright: 1, wmul: 1, lenmul: 0.5, tilt: 0, spread: 0, sweep: null, mask: null, suspend: false };
    const fbeams = [], fixtures = [];
    const fixGeo = new THREE.BoxGeometry(1.2, 0.34, 0.5);
    for (let i = 0; i < NF; i++) {
      const B = makeBeam(24, 0.18, 0.55, true);
      const x = -20 + i * 40 / (NF - 1);
      B.g.position.set(x, TOP + 0.3, Z_FRONT - 1.8); B.g.visible = false; scene.add(B.g); fbeams.push(B);
      const fm = new THREE.MeshBasicMaterial({ color: 0x222226 }), fx = new THREE.Mesh(fixGeo, fm);    // 무대 바닥의 LED 조명 상자
      fx.position.set(x, TOP + 0.17, Z_FRONT - 1.8); scene.add(fx); fixtures.push(fm);
    }
    const tmp = new THREE.Color();
    const tintGoal = new THREE.Color(1, 1, 1), WHITE = new THREE.Color(1, 1, 1);
    anims.push((t, dt) => {                                               // 배경조명은 지연 없이 바로 바뀌어요
      const goal = Math.max(0, Math.min(1, L.dim || 0));
      tintGoal.setHex(L.bgColor == null ? 0xffffff : L.bgColor); tintGoal.lerp(WHITE, 1 - Math.max(0, Math.min(1, L.bgAmt || 0)));
      const tdiff = Math.abs(tintGoal.r - TINT.r) + Math.abs(tintGoal.g - TINT.g) + Math.abs(tintGoal.b - TINT.b);
      if (goal !== DIM || tdiff > 0.0005) { DIM = goal; TINT.copy(tintGoal); applyTint(); }
      applyLamps();
      let tiltNow = L.tilt;                                                   // 각도 움직임: from → to 로 천천히 (once 한 번 / pingpong 왕복 / loop 반복)
      const sw = L.sweep;
      if (sw && sw.dur > 0) {
        if (sw._t0 == null) sw._t0 = t;
        let u = (t - sw._t0) / sw.dur;
        if (sw.mode === "loop") u = u % 1; else if (sw.mode === "pingpong") { u = u % 2; u = u > 1 ? 2 - u : u; } else u = Math.min(1, u);
        u = u * u * (3 - 2 * u);
        tiltNow = sw.from + (sw.to - sw.from) * u;
      }
      L._tiltNow = tiltNow;
      beams.forEach((B, i) => {
        const g = B.g, show = L.on && !L.suspend && (L.mask ? !!L.mask[i] : i < Math.min(L.count, NB));
        g.visible = show;
        if (!show) return;
        setWide(B, L.wmul == null ? 1 : L.wmul); setLen(B, L.lenmul == null ? 1 : L.lenmul);
        const sp = L.speed, inward = g.position.x < 0 ? 1 : -1, spread = L.spread || 0;   // 가운데쪽(안쪽)으로 모이며 엇갈려요 → 무대 밖으로 안 나가요
        if (L.fan) {
          g.rotation.z = (i - (NB - 1) / 2) * (0.05 + spread * 0.1) + Math.sin(t * sp + i) * L.swing * 0.3;
          g.rotation.x = -tiltNow;                                         // 음수 = 객석(앞) 쪽으로 기울어요
        } else {
          g.rotation.z = inward * (i % 2 === 0 ? 0.3 + spread + Math.sin(t * sp + i) * L.swing : -0.05 + spread * 0.5 + Math.sin(t * sp + i) * L.swing * 0.7);
          g.rotation.x = -(tiltNow + Math.cos(t * sp * 0.8 + i * 0.7) * L.swing * 0.8);
        }
        if (L.rainbow) tmpC.setHSL(((t * 0.08 + i / NB) % 1), 0.9, 0.6);
        else if (L.colors && L.colors.length) tmpC.setHex(L.colors[i % L.colors.length]);
        else tmpC.setHex(L.color);
        let op = L.opacity;
        if (L.strobe > 0) op *= (Math.sin(t * L.strobe * Math.PI * 2 + i) > 0 ? 1.6 : 0.1);
        setBeam(B, tmpC, op, L.bright);
      });
      let ftilt = LF.tilt;                                                    // 바닥 조명도 천장 조명과 똑같이: 각도 움직임(sweep)
      const fs = LF.sweep;
      if (fs && fs.dur > 0) {
        if (fs._t0 == null) fs._t0 = t;
        let u = (t - fs._t0) / fs.dur;
        if (fs.mode === "loop") u = u % 1; else if (fs.mode === "pingpong") { u = u % 2; u = u > 1 ? 2 - u : u; } else u = Math.min(1, u);
        u = u * u * (3 - 2 * u);
        ftilt = fs.from + (fs.to - fs.from) * u;
      }
      LF._tiltNow = ftilt;
      fbeams.forEach((B, i) => {
        const g = B.g, show = LF.on && !LF.suspend && (LF.mask ? !!LF.mask[i] : i < Math.min(LF.count, NF));
        g.visible = show; fixtures[i].color.setHex(show ? 0xffffff : 0x222226);
        if (!show) return;
        setWide(B, LF.wmul == null ? 1 : LF.wmul); setLen(B, LF.lenmul == null ? 0.5 : LF.lenmul);
        const sp = LF.speed, sw = LF.swing, side = (i - (NF - 1) / 2);
        // 각도 0 = 바로 위, 80° = 객석쪽으로 거의 수평 (양끝은 바깥으로 살짝 펼쳐져요, 벌림으로 조절)
        g.rotation.x = Math.max(-0.05, ftilt + Math.sin(t * sp + i) * sw * 0.4);
        g.rotation.z = -side * (0.035 + (LF.spread || 0) * 0.1) + Math.sin(t * sp * 0.8 + i * 1.3) * sw * 0.5;
        if (LF.rainbow) tmpC.setHSL(((t * 0.08 + i / NF) % 1), 0.9, 0.6);
        else if (LF.colors && LF.colors.length) tmpC.setHex(LF.colors[i % LF.colors.length]);
        else tmpC.setHex(LF.color);
        let op = LF.opacity;
        if (LF.strobe > 0) op *= (Math.sin(t * LF.strobe * Math.PI * 2 + i) > 0 ? 1.6 : 0.1);
        setBeam(B, tmpC, op, LF.bright); fixtures[i].color.copy(tmpC).lerp(WHITE_, 0.5);
      });
    });
    if (STAGE) STAGE.lights = { set: (c) => { Object.assign(L, c); }, get: () => L, setFloor: (c) => { Object.assign(LF, c); }, getFloor: () => LF };
  });

  collectStage = false;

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
    }, [Math.round(R_WALL * 1.55), 1]);
    const fence = new THREE.Mesh(
      new THREE.CylinderGeometry(R_WALL + 0.2, R_WALL + 0.2, WALL_H, 192, 1, true, GATE, Math.PI * 2 - 2 * GATE),
      amb(basic({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })));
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
        g.fillStyle = "#fff3d6"; g.font = "bold 62px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("LUCY ISLAND", w / 2, h / 2 + 3);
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
  const LAMPS = [[-38, 78], [38, 78], [-52, 96], [52, 96]];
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
  const ARCH = { th: -0.95, r: 78 };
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
    const g = new THREE.Group(); g.position.set(-28, 0, 68); g.rotation.y = 0.45; scene.add(g);
    box(g, 0, 0.15, 0, 9, 0.3, 3, WOOD_L);
    const frame = box(g, 0, 3.0, 0, 8.6, 5.2, 0.35, WOOD); frame.rotation.x = -0.08;
    const img = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 4.5), slotMat("photo"));
    img.position.set(0, 3.0, 0.2); img.rotation.x = -0.08; g.add(img);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 32), basic({ color: CREAM }));
    disc.position.set(0, 0.15, 3.8); g.add(disc);
    box(g, 5.6, 1.0, 2.6, 0.15, 2.0, 0.15, WOOD_D);
    solids.push({ x: -28, z: 68, rot: 0.45, hx: 5, hz: 2 });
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
      const th = rnd() * Math.PI * 2, r = R_WALL + 14 + rnd() * (R_MAX - R_WALL - 22);
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 13 && z > R_WALL - 12) continue;                      // 입구로 가는 길
      if (Math.abs(x) < 16 && z > 76 && z < 102) continue;                    // 처음 서는 곳
      if (LAMPS.some(([lx, lz]) => far(x, z, lx, lz, 9))) continue;
      if (far(x, z, ARCH.r * Math.sin(ARCH.th), ARCH.r * Math.cos(ARCH.th), 17)) continue;
      if (far(x, z, -28, 68, 14) || far(x, z, 22, 70, 10) || far(x, z, -14, 90, 10)) continue;
      if (spots.some(([sx, sz]) => far(x, z, sx, sz, 14))) continue;
      spots.push([x, z]);
    }
    const N = spots.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 3, 6), amb(basic({ color: 0x7b5b3c })), N);
    const lump = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), amb(basic({ color: 0xffffff })), N * 3);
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
      const th = rnd() * Math.PI * 2, r = R_WALL + 8 + rnd() * (R_MAX - R_WALL - 12);
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 8 && z > R_WALL - 12) continue;
      m4.compose(new THREE.Vector3(x, 0.18, z), q, new THREE.Vector3(1, 1, 1)); fl.setMatrixAt(n, m4);
      cc.setHex([0xff9bb5, 0xffe08a, 0xffffff, 0xc9a7ff][n % 4]); fl.setColorAt(n, cc); n++;
    }
    fl.frustumCulled = false; if (fl.instanceColor) fl.instanceColor.needsUpdate = true; scene.add(fl);
  });

  /* ---------- 지정석 (무대 맞은편, 울타리를 따라 둥글게 놓인 계단식 관람석) ---------- */
  /* 입구(바로 앞 길)는 비워 두고, 양쪽으로 둥글게 놓였어요. 앞에서 한 칸씩(0.4m) 걸어 올라갈 수 있어요. */
  const SEAT = { r0: R_WALL - 1.8 - 8 * 1.8, depth: 1.8, n: 8, rise: 0.4, thA: 0.26, thB: 1.45 };       // thA~thB: 입구 정면에서 벌어진 각도(라디안), r0: 맨 앞줄 반지름
  SEAT.r1 = SEAT.r0 + SEAT.n * SEAT.depth;
  const seatH = (x, z) => {
    const r = Math.hypot(x, z);
    if (r < SEAT.r0 || r >= SEAT.r1) return 0;
    const th = Math.abs(Math.atan2(x, z));
    if (th < SEAT.thA || th > SEAT.thB) return 0;
    return (Math.floor((r - SEAT.r0) / SEAT.depth) + 1) * SEAT.rise;
  };
  if (STAGE) STAGE.seatH = seatH;
  step("지정석", () => {
    const S = SEAT, CON = 0xd8d2c4, EDGE = 0x2b5fb8, CH = 0x2f6fd6, METAL = 0x4a4650;
    const sector = (ri, ro, ta, tb, h, color, y0) => {                          // 둥근 띠 모양 단 (위로 h 만큼 솟아요)
      const sh = new THREE.Shape(), seg = Math.max(8, Math.round((tb - ta) * ro / 1.2));
      for (let k = 0; k <= seg; k++) { const t = ta + (tb - ta) * k / seg; const px = ro * Math.sin(t), py = -ro * Math.cos(t); k ? sh.lineTo(px, py) : sh.moveTo(px, py); }
      for (let k = seg; k >= 0; k--) { const t = ta + (tb - ta) * k / seg; sh.lineTo(ri * Math.sin(t), -ri * Math.cos(t)); }
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }), basic({ color }));
      m.rotation.x = -Math.PI / 2; m.position.y = y0 || 0; scene.add(m); return m;
    };
    for (const sg of [-1, 1]) {
      const ta = sg > 0 ? S.thA : -S.thB, tb = sg > 0 ? S.thB : -S.thA;
      for (let i = 0; i < S.n; i++) {
        const ri = S.r0 + i * S.depth, ro = ri + S.depth, h = (i + 1) * S.rise;
        sector(ri, ro, ta, tb, h, CON);
        sector(ri, ri + 0.1, ta, tb, 0.12, EDGE, h - 0.1);                      // 앞쪽 모서리의 파란 띠
      }
    }
    // 의자 (무대 쪽을 바라봐요)
    const spots = [];
    for (let i = 0; i < S.n; i++) {
      const h = (i + 1) * S.rise, rc = S.r0 + i * S.depth + S.depth * 0.72, step_ = 0.95 / rc, mid = (S.thA + S.thB) / 2;
      for (const sg of [-1, 1]) for (let t = S.thA + 0.7 / rc; t <= S.thB - 0.7 / rc + 1e-6; t += step_) {
        if (Math.abs(t - mid) < 1.0 / rc) continue;                             // 가운데 통로
        const x = sg * rc * Math.sin(t), z = rc * Math.cos(t), dx = 0 - x, dz = MAIN.cz - z;
        spots.push({ x, z, h, yaw: Math.atan2(-dx, -dz) });
      }
    }
    const total = spots.length;
    if (STAGE) STAGE.seatSpots = spots;                                          // 앉을 수 있는 자리 목록 (script.js 가 써요)
    const seatM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.66, 0.12, 0.52), basic({ color: CH }), total);
    const backM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.66, 0.56, 0.1), basic({ color: CH }), total);
    const stemM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.36, 0.1), basic({ color: METAL }), total);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
    spots.forEach((s, k) => {
      q.setFromAxisAngle(up, s.yaw);
      const bx = Math.sin(s.yaw) * 0.24, bz = Math.cos(s.yaw) * 0.24;           // 등받이는 의자 뒤쪽
      seatM.setMatrixAt(k, m4.compose(ps.set(s.x, s.h + 0.42, s.z), q, sc));
      backM.setMatrixAt(k, m4.compose(ps.set(s.x + bx, s.h + 0.78, s.z + bz), q, sc));
      stemM.setMatrixAt(k, m4.compose(ps.set(s.x, s.h + 0.18, s.z), q, sc));
    });
    for (const mm of [seatM, backM, stemM]) { mm.instanceMatrix.needsUpdate = true; mm.frustumCulled = false; scene.add(mm); }
  });

  step("하늘 색 맞추기", () => skyUpdate(true));
  if (STAGE) STAGE.info = { Z_BACK, Z_FRONT, TOP, MAIN, roofY, R_WALL, R_MAX };

  /* ---------- 통과 못 하게 막기 + 움직이는 것들 ---------- */
  const PR = 0.5;   // 캐릭터 크기
  let warned = false;
  const t0 = performance.now();
  const tick = () => {
    requestAnimationFrame(tick);
    const t = (performance.now() - t0) / 1000, dt = Math.min(0.1, t - (tick.last == null ? t : tick.last)); tick.last = t;
    for (const f of anims) { try { f(t, dt); } catch (e) {} }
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
