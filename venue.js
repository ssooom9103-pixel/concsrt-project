/* venue.js — 공연장 외관 / 광장 / 하늘 (올림픽체조경기장 느낌, 실제 크기 기준: 1칸 = 1m) */

/* 나중에 이미지를 올리면 여기에 경로를 적어요. 예: triangle: "images/triangle.jpg"
   비워 두면 붉은 임시 그림이 보여요.
   권장 비율(가로:세로) - triangle 1.6:1 (건물 앞 큰 삼각형) / photo 1.8:1 / ticket 1.8:1 */
export const IMAGES = {
  triangle: "",   // 건물 입구 위 큰 삼각형 속 이미지
  banner: "",     // (지금은 안 씀)
  photo: "",      // 포토존 보드
  ticket: "",     // 티켓 안내 이미지
};
const PLAZA_R = 140;   // 걸어 다닐 수 있는 광장 반지름 (script.js의 R_MAX와 같게)
const RED_A = "#c4472c", RED_B = "#6d1616", RED_SOLID = 0x8a2424;   // 붉은색 (나중에 바꾸기)

export function buildExterior(THREE, scene, P) {
  const { R_WALL, WALL_H, GATE, getMe } = P;
  const CONC_R = R_WALL + 22;   // 건물 앞 회색 콘크리트 폭
  const solids = [];   // 통과 못 하는 것들 (원 또는 회전 상자)
  const step = (name, fn) => { try { fn(); } catch (e) { console.log("외관 오류:", name, e); } };
  let seed = 20261129;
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

  /* ---------- 이미지 자리 (이미지를 안 넣으면 붉은 임시 그림) ---------- */
  const placeholder = () => canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.35, h * 0.3, 10, w * 0.5, h * 0.5, w * 0.8);
    gr.addColorStop(0, RED_A); gr.addColorStop(1, RED_B);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,200,150,0.18)"; g.lineWidth = 6;
    for (let i = -2; i < 6; i++) {
      g.beginPath(); g.moveTo(i * 60, h);
      g.bezierCurveTo(i * 60 + 80, h * 0.6, i * 60 - 40, h * 0.3, i * 60 + 120, 0); g.stroke();
    }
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

  /* ---------- 하늘 ---------- */
  step("하늘", () => {
    const tex = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#4f9be6"); gr.addColorStop(0.42, "#9fd0f5");
      gr.addColorStop(0.5, "#e4f1f8"); gr.addColorStop(1, "#e4f1f8");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const x = rnd() * w, y = h * (0.2 + rnd() * 0.25), r = 40 + rnd() * 60;
        for (let k = 0; k < 5; k++) {
          const cx = x + k * r * 0.5;
          const rg = g.createRadialGradient(cx, y, 0, cx, y, r);
          rg.addColorStop(0, "rgba(255,255,255,0.85)"); rg.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = rg; g.beginPath(); g.ellipse(cx, y, r, r * 0.45, 0, 0, Math.PI * 2); g.fill();
        }
      }
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16),
      basic({ map: tex, side: THREE.BackSide, depthWrite: false }));
    sky.renderOrder = -10; scene.add(sky);
  });

  /* ---------- 바닥: 잔디 + 큰 사각 벽돌 광장 + 건물 앞 회색 콘크리트 ---------- */
  step("바닥", () => {
    const grass = new THREE.Mesh(new THREE.RingGeometry(R_WALL - 0.1, 380, 96), basic({ color: 0xb7c98c }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; scene.add(grass);

    const pave = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#6f6a63"; g.fillRect(0, 0, w, h);
      const T = 256;
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 2; tx++) {
          const rust = (tx + ty) % 2 === 1;
          const base = rust ? [150, 144, 138] : [176, 171, 163];
          g.save();
          g.beginPath(); g.rect(tx * T + 2, ty * T + 2, T - 4, T - 4); g.clip();
          for (let r = 0; r < 16; r++) {
            for (let c = -1; c < 9; c++) {
              const d = Math.floor(rnd() * 14) - 7;
              g.fillStyle = `rgb(${base[0] + d},${base[1] + d},${base[2] + d})`;
              g.fillRect(tx * T + c * 32 + (r % 2) * 16 + 1, ty * T + r * 16 + 1, 30, 14);
            }
          }
          g.restore();
        }
      }
    }, [23, 23]);
    pave.center.set(0.5, 0.5); pave.rotation = Math.PI / 4;
    const plaza = new THREE.Mesh(new THREE.RingGeometry(R_WALL - 0.1, PLAZA_R, 96), basic({ map: pave }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = -0.015; scene.add(plaza);

    const conc = new THREE.Mesh(new THREE.RingGeometry(R_WALL + 0.3, CONC_R, 96), basic({ color: 0xbebdb8 }));
    conc.rotation.x = -Math.PI / 2; conc.position.y = 0.01; scene.add(conc);
  });

  /* ---------- 건물 바깥 벽 (루버 띠 + 로비 유리) ---------- */
  step("바깥 벽", () => {
    const tex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = "#d8dce0"; g.fillRect(0, 0, w, h * 0.12);
      for (let y = h * 0.12; y < h * 0.62; y += 10) {
        g.fillStyle = "#1e2530"; g.fillRect(0, y, w, 6);
        g.fillStyle = "#3a4552"; g.fillRect(0, y + 6, w, 4);
      }
      g.fillStyle = "#f1eee6"; g.fillRect(0, h * 0.62, w, h * 0.08);
      g.fillStyle = "#f3f0e8"; g.fillRect(0, h * 0.70, w, h * 0.30);
      for (let x = 0; x < w; x += 64) {
        g.fillStyle = "#a9bec5"; g.fillRect(x + 6, h * 0.74, 52, h * 0.20);
        g.fillStyle = "#c9bfa6"; g.fillRect(x, h * 0.70, 4, h * 0.30);
      }
    }, [14, 1]);
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(R_WALL, R_WALL, WALL_H, 96, 1, true, GATE, Math.PI * 2 - 2 * GATE),
      basic({ map: tex }));
    wall.position.y = WALL_H / 2; scene.add(wall);
  });

  /* ---------- 출입구: 위 가림보 + 간판 + 작은 캐노피 (문 높이 6m) ---------- */
  step("출입구", () => {
    const gw = 2 * R_WALL * Math.sin(GATE) + 0.4;
    const gz = Math.sqrt(R_WALL * R_WALL - (gw / 2) * (gw / 2));
    box(scene, 0, 13, gz, gw, 14, 1.6, 0x232a33);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(gw - 1, 0.9), basic({
      map: canvasTex(1024, 72, (g, w, h) => {
        g.fillStyle = "#232a33"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#f2efe6"; g.font = "bold 46px sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("2-1 GATE  ·  출입구", w / 2, h / 2 + 3);
      })
    }));
    sign.position.set(0, 6.5, gz + 0.85); scene.add(sign);
    box(scene, 0, 5.6, R_WALL + 3.2, 18, 0.35, 5.5, 0xe3d7bc);          // 캐노피
    box(scene, -8.5, 2.8, R_WALL + 5.5, 0.5, 5.6, 0.5, 0xf1eee6);       // 기둥
    box(scene, 8.5, 2.8, R_WALL + 5.5, 0.5, 5.6, 0.5, 0xf1eee6);
    solids.push({ x: -8.5, z: R_WALL + 5.5, r: 0.6 }, { x: 8.5, z: R_WALL + 5.5, r: 0.6 });
  });

  /* ---------- 건물 앞 큰 삼각형들 (지붕선에서 땅까지 내려오는 톱니 모양) ---------- */
  step("삼각형", () => {
    const TOP = WALL_H + 3, BOT = 0, DT = 0.4, PH = 0.03;             // BOT=0: 아래 꼭짓점이 땅에 닿음
    const rAt = (y) => R_WALL + 1.0 + 0.2 * y;                         // 위로 갈수록 앞으로 튀어나옴
    const Pt = (th, y) => [rAt(y) * Math.sin(th), y, rAt(y) * Math.cos(th)];
    const white = basic({ color: 0xf4f4f0 });
    const beam = (a, b, w) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
      const dir = B.clone().sub(A), len = dir.length();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, len), white);
      m.position.copy(A).add(B).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
      scene.add(m);
    };
    const perf = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#cfd3d6"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#4b5661";
      for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
        g.beginPath(); g.arc(x + 8 + ((y / 16) % 2) * 4, y + 8, 3.2, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = "#8d98a3";
      for (let i = 0; i < 9; i++) g.fillRect(rnd() * (w - 40), rnd() * (h - 30), 36, 22);
    }, [4, 2]);
    const perfMat = basic({ map: perf, side: THREE.DoubleSide });
    const imgMat = slotMat("triangle");
    for (let i = -4; i <= 4; i++) {
      const a = (i - 0.5) * DT + PH, b = (i + 0.5) * DT + PH;
      const v = [Pt(a, TOP), Pt(b, TOP), Pt(b, BOT)];                   // 위왼쪽, 위오른쪽, 아래오른쪽(땅)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v.flat()), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0]), 2));
      scene.add(new THREE.Mesh(geo, i === 0 ? imgMat : perfMat));
      beam(v[0], v[1], 0.4); beam(v[1], v[2], 0.4); beam(v[2], v[0], 0.4);
      /* 땅에 닿는 곳의 흰 받침 */
      const foot = box(scene, v[2][0], 0.5, v[2][2], 1.8, 1.0, 1.8, 0xf4f4f0); foot.rotation.y = b;
      solids.push({ x: v[2][0], z: v[2][2], r: 1.2 });
      /* 세로 변 중간에서 바깥 바닥으로 내려오는 받침 기둥 */
      const gx = (R_WALL + 10) * Math.sin(b), gz2 = (R_WALL + 10) * Math.cos(b);
      beam(Pt(b, 13), [gx, 0, gz2], 0.35);
      solids.push({ x: gx, z: gz2, r: 0.8 });
    }
  });

  /* ---------- 건물 입구 왼쪽: 티켓 안내 (이미지 + 안내 판) ---------- */
  step("티켓 안내", () => {
    const put = (theta, y, w, h, material) => {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.3), basic({ color: 0x232a33 }));
      const r1 = R_WALL + 0.25, r2 = R_WALL + 0.5;
      fr.position.set(r1 * Math.sin(theta), y, r1 * Math.cos(theta)); fr.rotation.y = theta; scene.add(fr);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      pl.position.set(r2 * Math.sin(theta), y, r2 * Math.cos(theta)); pl.rotation.y = theta; scene.add(pl);
    };
    put(-0.42, 3.4, 7, 3.9, slotMat("ticket"));
    const info = basic({
      map: canvasTex(512, 284, (g, w, h) => {
        g.fillStyle = "#16202c"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#6fb7b0"; g.fillRect(40, 92, 120, 4);
        g.fillStyle = "#ffffff"; g.font = "bold 54px sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
        g.fillText("티켓 안내", 40, 56);
        g.fillStyle = "#cfe0ee"; g.font = "bold 40px sans-serif"; g.fillText("공연 예정", 40, 140);
        g.fillStyle = "#9fb3c4"; g.font = "28px sans-serif"; g.fillText("일정과 장소는 추후 공개", 40, 200);
      })
    });
    put(-0.30, 3.4, 6.6, 3.6, info);
  });

  /* ---------- 높은 흰 조명 기둥 ---------- */
  const LAMPS = [[-48, 92], [48, 92], [-68, 112], [68, 112]];
  step("조명 기둥", () => {
    for (const [x, z] of LAMPS) {
      box(scene, x, 10, z, 0.4, 20, 0.4, 0xf2f2ee);
      const d = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.5, 20), basic({ color: 0xdfe3e6 }));
      d.position.set(x, 20.3, z); scene.add(d);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 20), basic({ color: 0xfff6d8 }));
      l.position.set(x, 20.0, z); scene.add(l);
      solids.push({ x, z, r: 0.7 });
    }
  });

  /* ---------- 붉은 초승달 조형물 (왼쪽 광장, 끝 높이 약 13m / 폭 약 38m) ---------- */
  const CRES = { th: -0.95, r: 88 };
  step("초승달 조형물", () => {
    const d = Math.PI / 180;
    const Ro = 20, tipA = 20 * d, thick = 5.5;
    const tx = Ro * Math.cos(tipA), ty = -Ro * Math.sin(tipA), yb = -Ro + thick;
    const c = (yb * yb - tx * tx - ty * ty) / (2 * (yb - ty));    // 안쪽 곡선의 중심 높이
    const ri = c - yb;                                             // 안쪽 곡선의 반지름
    const aR = Math.atan2(ty - c, tx), aL = Math.atan2(ty - c, -tx);
    const sh = new THREE.Shape();
    sh.absarc(0, 0, Ro, Math.PI + tipA, 2 * Math.PI - tipA, false);   // 바깥 곡선
    sh.absarc(0, c, ri, aR, aL, true);                                 // 안쪽 곡선 (끝이 뾰족해짐)
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false, curveSegments: 48 });
    geo.translate(0, Ro, -0.45);                                       // 가장 낮은 곳이 땅에 닿게
    const m = new THREE.Mesh(geo, basic({ color: RED_SOLID, side: THREE.DoubleSide }));
    m.position.set(CRES.r * Math.sin(CRES.th), 0, CRES.r * Math.cos(CRES.th)); m.rotation.y = CRES.th; scene.add(m);
    solids.push({ x: m.position.x, z: m.position.z, rot: CRES.th, hx: 8.5, hz: 1.2 });
  });

  /* ---------- 포토존 ---------- */
  step("포토존", () => {
    const g = new THREE.Group(); g.position.set(-32, 0, 80); g.rotation.y = 0.45; scene.add(g);
    box(g, 0, 0.15, 0, 9, 0.3, 3, 0xd7c08c);
    const frame = box(g, 0, 3.0, 0, 8.6, 5.2, 0.35, 0xe9e2d0); frame.rotation.x = -0.08;
    const img = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 4.5), slotMat("photo"));
    img.position.set(0, 3.0, 0.2); img.rotation.x = -0.08; g.add(img);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 32), basic({ color: 0xe9dcc0 }));
    disc.position.set(0, 0.15, 3.8); g.add(disc);
    box(g, 5.6, 1.0, 2.6, 0.15, 2.0, 0.15, 0x4a4036);
    solids.push({ x: -32, z: 80, rot: 0.45, hx: 5, hz: 2 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), slotMat("ticket"));
    s.position.set(5.6, 2.4, 2.7); g.add(s);
  });

  /* ---------- 나무 (적게, 광장 바깥쪽 잔디에만) ---------- */
  step("나무", () => {
    const spots = [];
    let tries = 0;
    while (spots.length < 12 && tries++ < 4000) {
      const th = (rnd() - 0.5) * 5.2, r = 118 + rnd() * 16;
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 16 && z > 50) continue;                       // 입구로 가는 길은 비움
      if (LAMPS.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 10)) continue;
      if (Math.hypot(x - CRES.r * Math.sin(CRES.th), z - CRES.r * Math.cos(CRES.th)) < 16) continue;
      if (Math.hypot(x + 32, z - 80) < 14) continue;
      if (spots.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 18)) continue;
      spots.push([x, z]);
    }
    const N = spots.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 3, 6), basic({ color: 0x7b5b3c }), N);
    const lump = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), basic({ color: 0xffffff }), N * 3);
    trunk.frustumCulled = false; lump.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const pal = ["#6f9b57", "#86ae65", "#5d8a4c", "#7fa85c"];
    const LUMPS = [[0, 5.2, 0, 2.7], [1.6, 4.3, 0.7, 1.9], [-1.5, 4.6, -0.8, 2.0]];
    spots.forEach(([x, z], i) => {
      const s = 0.85 + rnd() * 0.5;
      solids.push({ x, z, r: 1.3 * s });
      m4.compose(new THREE.Vector3(x, 1.5 * s, z), q, new THREE.Vector3(s, s, s)); trunk.setMatrixAt(i, m4);
      const base = pal[Math.floor(rnd() * pal.length)];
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
  });

  /* ---------- 예전 외관 숨기기 + 지붕 줄무늬 ---------- */
  step("예전 외관 숨김", () => {
    const roofTex = canvasTex(64, 512, (g, w, h) => {
      g.fillStyle = "#e4e8ec"; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = "#aeb5bd"; g.fillRect(0, y, w, 5);
        g.fillStyle = "#f7f9fb"; g.fillRect(0, y + 5, w, 2);
      }
    });
    const near = (a, b) => Math.abs((a >> 16 & 255) - (b >> 16 & 255)) <= 2 &&
      Math.abs((a >> 8 & 255) - (b >> 8 & 255)) <= 2 && Math.abs((a & 255) - (b & 255)) <= 2;
    scene.traverse((o) => {
      if (!o.material || Array.isArray(o.material) || !o.material.color || !o.geometry) return;
      const h = o.material.color.getHex(), t = o.geometry.type;
      if (o.isInstancedMesh && near(h, 0xcfd6de)) o.visible = false;
      else if (o.isMesh && t === "CylinderGeometry" && near(h, 0xe8eef5)) o.visible = false;
      else if (o.isMesh && t === "CircleGeometry" && near(h, 0xcfe3bd)) o.visible = false;
      else if (o.isMesh && t === "SphereGeometry" && near(h, 0xf3f6fa)) {
        const R = o.geometry.parameters.radius;
        const pos = o.geometry.attributes.position, uv = o.geometry.attributes.uv;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / R + 1) / 2, (pos.getZ(i) / R + 1) / 2);
        uv.needsUpdate = true;
        o.material.map = roofTex; o.material.color.set(0xffffff); o.material.needsUpdate = true;
      }
    });
  });

  /* ---------- 통과 못 하게 막기 (나무, 기둥, 포토존, 초승달) ---------- */
  const PR = 0.5;   // 캐릭터 크기
  let warned = false;
  const tick = () => {
    requestAnimationFrame(tick);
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
