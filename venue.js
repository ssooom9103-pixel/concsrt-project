/* venue.js — 공연장 외관 / 광장 / 하늘 (KSPO 돔 느낌, 직접 만든 모양) */

/* 나중에 이미지를 올리면 여기에 경로를 적어요. 예: triangle: "images/triangle.jpg"
   비워 두면 붉은 임시 그림이 보여요.
   권장 비율(가로:세로) - triangle 1.4:1 / banner 0.38:1(세로로 긴 것) / photo 1.8:1 / ticket 1.8:1 */
export const IMAGES = {
  triangle: "",   // 건물 앞 큰 삼각형 속 이미지
  banner: "",     // 가로등 붉은 깃발
  photo: "",      // 포토존 보드
  ticket: "",     // 티켓 안내 이미지
};
const RED_A = "#c4472c", RED_B = "#6d1616", RED_SOLID = 0x8a2424;   // 붉은색 (나중에 바꾸기)

export function buildExterior(THREE, scene, P) {
  const { R_WALL, WALL_H, GATE, getMe } = P;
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

  /* ---------- 바닥: 잔디 + 벽돌 광장 + 붉은 갈색 링 길 ---------- */
  step("바닥", () => {
    const grass = new THREE.Mesh(new THREE.CircleGeometry(380, 64), basic({ color: 0xb7c98c }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; scene.add(grass);

    const pave = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#bdb8aa"; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 16; r++) {
        for (let c = -1; c < 8; c++) {
          const l = 66 + Math.floor(rnd() * 9);
          g.fillStyle = `hsl(40,9%,${l}%)`;
          g.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14);
        }
      }
    }, [23, 23]);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(150, 64), basic({ map: pave }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = -0.015; scene.add(plaza);

    const ring = new THREE.Mesh(new THREE.RingGeometry(R_WALL + 0.3, R_WALL + 9, 96), basic({ color: 0xb25a42 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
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
      g.fillStyle = "#e5dbc3"; g.fillRect(0, h * 0.70, w, h * 0.30);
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

  /* ---------- 출입구: 위 가림보 + 간판 + 캐노피 ---------- */
  step("출입구", () => {
    const gw = 2 * R_WALL * Math.sin(GATE) + 0.4;
    const gz = Math.sqrt(R_WALL * R_WALL - (gw / 2) * (gw / 2));
    box(scene, 0, 16.5, gz, gw, 11, 1.6, 0x232a33);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(gw - 0.8, 1.6), basic({
      map: canvasTex(1024, 160, (g, w, h) => {
        g.fillStyle = "#232a33"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#f2efe6"; g.font = "bold 70px sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("2-1 GATE  ·  출입구", w / 2, h / 2 + 4);
      })
    }));
    sign.position.set(0, 13.2, gz + 0.85); scene.add(sign);
    box(scene, 0, 10.4, R_WALL + 4.5, 26, 0.5, 9, 0xe3d7bc);           // 캐노피
    box(scene, -12.5, 5.1, R_WALL + 8.5, 0.5, 10.2, 0.5, 0xf1eee6);    // 기둥
    box(scene, 12.5, 5.1, R_WALL + 8.5, 0.5, 10.2, 0.5, 0xf1eee6);
    solids.push({ x: -12.5, z: R_WALL + 8.5, r: 0.7 }, { x: 12.5, z: R_WALL + 8.5, r: 0.7 });
  });

  /* ---------- 건물 앞 큰 삼각형들 ---------- */
  step("삼각형", () => {
    const zl = (y) => 2.5 + 0.28 * y;                                   // 위로 갈수록 앞으로 기울어짐
    const group = (theta) => {
      const g = new THREE.Group();
      g.position.set(R_WALL * Math.sin(theta), 0, R_WALL * Math.cos(theta));
      g.rotation.y = theta; scene.add(g); return g;
    };
    const white = basic({ color: 0xf4f4f0 });
    const beam = (parent, a, b, w) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
      const dir = B.clone().sub(A), len = dir.length();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, len), white);
      m.position.copy(A).add(B).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
      parent.add(m);
    };
    const tri = (parent, p1, p2, p3, material, struts) => {
      const v = [p1, p2, p3].map(([x, y]) => [x, y, zl(y)]);
      const xs = v.map((p) => p[0]), ys = v.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v.flat()), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(
        new Float32Array(v.flatMap(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)])), 2));
      parent.add(new THREE.Mesh(geo, material));
      const o = (p) => [p[0], p[1], p[2] + 0.12];
      beam(parent, o(v[0]), o(v[1]), 0.45); beam(parent, o(v[1]), o(v[2]), 0.45); beam(parent, o(v[2]), o(v[0]), 0.45);
      (struts || []).forEach(([vi, gx, gz]) => beam(parent, o(v[vi]), [gx, 0, gz], 0.4));
    };
    const perf = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = "#c3c8cc"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#47525d";
      for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) g.fillRect(x + 3, y + 4, 9, 7);
    }, [5, 4]);
    // 왼쪽: 타공판 삼각형
    tri(group(-0.36), [-15, 2], [15, 2], [-15, 29], basic({ map: perf, side: THREE.DoubleSide }),
      [[2, -15, 22], [1, 17, 12]]);
    // 가운데: 이미지 삼각형
    tri(group(0.14), [-17, 31], [17, 31], [17, 6], slotMat("triangle"),
      [[0, -19, 24], [1, 19, 18]]);
    // 오른쪽: 단색 붉은 삼각형 (나중에 색/이미지 교체)
    tri(group(0.50), [-14, 29], [14, 29], [14, 4], basic({ color: RED_SOLID, side: THREE.DoubleSide }),
      [[0, -16, 22], [1, 16, 20]]);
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
    put(-0.27, 5.2, 9, 5, slotMat("ticket"));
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
    put(-0.17, 5.2, 8.5, 4.7, info);
  });

  /* ---------- 가로등 + 붉은 깃발 ---------- */
  const LAMPS = [[-14, 106], [14, 106], [-28, 122], [28, 122], [-14, 138], [14, 138], [-30, 152], [30, 152], [-46, 110], [46, 110]];
  step("가로등", () => {
    for (const [x, z] of LAMPS) {
      const dir = Math.sign(x);
      box(scene, x, 5, z, 0.28, 10, 0.28, 0x1f252d);
      solids.push({ x, z, r: 0.7 });
      box(scene, x - dir * 1.2, 9.7, z, 2.5, 0.2, 0.2, 0x1f252d);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 5), slotMat("banner"));
      flag.position.set(x - dir * 2.3, 7.0, z); scene.add(flag);
    }
  });

  /* ---------- 포토존 ---------- */
  step("포토존", () => {
    const g = new THREE.Group(); g.position.set(-42, 0, 112); g.rotation.y = 0.55; scene.add(g);
    box(g, 0, 0.2, 0, 15, 0.4, 4.5, 0xd7c08c);
    const frame = box(g, 0, 4.9, 0, 14.2, 8.2, 0.5, 0xe9e2d0); frame.rotation.x = -0.08;
    const img = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 7.2), slotMat("photo"));
    img.position.set(0, 4.9, 0.28); img.rotation.x = -0.08; g.add(img);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.4, 32), basic({ color: 0xe9dcc0 }));
    disc.position.set(0, 0.2, 5.5); g.add(disc);
    box(g, 9.5, 1.6, 4, 0.2, 3.2, 0.2, 0x4a4036);
    solids.push({ x: -42, z: 112, rot: 0.55, hx: 8, hz: 2.8 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), slotMat("ticket"));
    s.position.set(9.5, 3.8, 4.15); g.add(s);
  });

  /* ---------- 나무 (둥근 로우폴리) ---------- */
  step("나무", () => {
    const spots = [];
    let tries = 0;
    while (spots.length < 46 && tries++ < 3000) {
      const th = (rnd() - 0.5) * 3.0, r = 108 + rnd() * 76;
      const x = r * Math.sin(th), z = r * Math.cos(th);
      if (Math.abs(x) < 13 && z > 92) continue;                       // 입구로 가는 길은 비움
      if (LAMPS.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 6)) continue;
      if (Math.hypot(x + 42, z - 112) < 13) continue;                 // 포토존 근처
      if (spots.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 7)) continue;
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

  /* ---------- 흰 화단 블록 (광장 가장자리) ---------- */
  step("블록", () => {
    const spots = [];
    for (let th = -0.9; th <= 0.9; th += 0.12) if (Math.abs(th) > 0.2) spots.push(th);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1.2, 1.6), basic({ color: 0xdedbd2 }), spots.length);
    inst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((th, i) => {
      e.set(0, th, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(120 * Math.sin(th), 0.6, 120 * Math.cos(th)), q, new THREE.Vector3(1, 1, 1));
      inst.setMatrixAt(i, m4);
      solids.push({ x: 120 * Math.sin(th), z: 120 * Math.cos(th), r: 1.5 });
    });
    inst.instanceMatrix.needsUpdate = true; scene.add(inst);
  });

  /* ---------- 예전 외관(흰 벽, 핀, 초록 바닥) 숨기기 ---------- */
  step("예전 외관 숨김", () => {
    const near = (a, b) => Math.abs((a >> 16 & 255) - (b >> 16 & 255)) <= 2 &&
      Math.abs((a >> 8 & 255) - (b >> 8 & 255)) <= 2 && Math.abs((a & 255) - (b & 255)) <= 2;
    scene.traverse((o) => {
      if (!o.material || Array.isArray(o.material) || !o.material.color || !o.geometry) return;
      const h = o.material.color.getHex(), t = o.geometry.type;
      if (o.isInstancedMesh && near(h, 0xcfd6de)) o.visible = false;
      else if (o.isMesh && t === "CylinderGeometry" && near(h, 0xe8eef5)) o.visible = false;
      else if (o.isMesh && t === "CircleGeometry" && o.geometry.parameters.radius === 190) o.visible = false;
      else if (o.isMesh && t === "SphereGeometry" && near(h, 0xf3f6fa)) o.material.color.set(0xdfe3e8);
    });
  });

  /* ---------- 통과 못 하게 막기 (나무, 가로등, 포토존, 화단, 기둥) ---------- */
  const PR = 0.6;   // 캐릭터 크기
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
