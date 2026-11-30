/* ============================================================
   방명록 (guestbook.js)
   - 스폰 지점 근처 방명록 판 앞에서만 글을 쓸 수 있어요 (폰에서는 보기·색 변경·삭제만)
   - 한 사람당 글 1개 (접속 아이디 기준). 하루 처음 쓰기 1번 + 수정 5번 = 하루 최대 6번 저장
     · 지우고 다시 쓰는 것도 횟수에 포함, 지우기는 횟수와 상관없이 언제든 가능
     · 색 바꾸기는 횟수에 안 들어가요
   - 글은 30일 뒤 자동으로 정리돼요
   - DB 위치: rooms/<ROOM>/guestbook/posts/<내 uid> = { n, m, c, dn, e, t, del? }
       n 이름 / m 글 / c 색 번호(0~5) / dn 한국 날짜 번호 / e 오늘 저장 횟수 / t 서버시간 / del 삭제 표시
   ============================================================ */
import {
  ref, get, set, update, remove, query, orderByChild, limitToLast, endAt, limitToFirst, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const COLORS = ["#fff59a", "#ffc9de", "#bfe8ff", "#c9f2c0", "#ffd9a8", "#dcc9ff"];
const MAX_LEN = 100;
const MAX_SAVES = 6;                       /* 하루 저장 가능 횟수 (처음 쓰기 1 + 수정 5) */
const TTL = 30 * 24 * 3600 * 1000;         /* 30일 */
const KST = 9 * 3600 * 1000;
const BOARD = { x: -14, z: 102, w: 5.6, h: 3.2 };   /* 방명록 판 위치: 스폰 옆으로 14m, 공연장에서 더 먼 쪽. 판 앞면은 +x(스폰 쪽 길)를 봐요 → 공연장 쪽에서는 옆면만 보여서 시야를 안 가려요 */

export function init(ctx) {
  const { THREE, scene, db, ROOM, EXT, PH, toast } = ctx;
  const postsRef = ref(db, `rooms/${ROOM}/guestbook/posts`);
  const myRef = () => ref(db, `rooms/${ROOM}/guestbook/posts/${ctx.getMyId()}`);
  const dayNum = () => Math.floor((ctx.serverNow() + KST) / 86400000);
  const dateText = (t) => { const d = new Date((t || ctx.serverNow()) + KST); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const BAD = (v) => ctx.hasBad(v) || ctx.LINK_RE.test(v);

  /* ---------------- 글 목록 읽기 ---------------- */
  let posts = [];                       /* 보이는 글 (최신순) */
  let loading = false;
  async function load() {
    if (loading) return; loading = true;
    try {
      const snap = await get(query(postsRef, orderByChild("t"), limitToLast(80)));
      const arr = [];
      snap.forEach((c) => {
        const v = c.val();
        if (!v || v.del || typeof v.m !== "string" || !v.m) return;
        if (ctx.serverNow() - (v.t || 0) > TTL) return;
        arr.push({
          uid: c.key, n: ctx.cleanName(v.n), m: ctx.cleanMsg(String(v.m).slice(0, MAX_LEN)),
          c: Math.max(0, Math.min(COLORS.length - 1, v.c | 0)), t: v.t || 0
        });
      });
      arr.sort((a, b) => b.t - a.t);
      posts = arr;
      drawBoard();
      if (ctx.getPhoneView() === "gb") renderPhone();
    } catch (e) { console.log("방명록 읽기 실패", e); }
    loading = false;
  }
  async function getMine() {
    const s = await get(myRef());
    return s.exists() ? s.val() : null;
  }
  /* 30일 지난 글 정리 (규칙이 허용하는 것만 지워져요) */
  async function cleanup() {
    try {
      const s = await get(query(postsRef, orderByChild("t"), endAt(ctx.serverNow() - TTL), limitToFirst(30)));
      s.forEach((c) => { remove(c.ref).catch(() => {}); });
    } catch (e) {}
  }

  /* ---------------- 3D 방명록 판 ---------------- */
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 585;
  const cx = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  const wrapLines = (c2, text, maxW, maxLines) => {
    const out = []; let line = "";
    for (const ch of Array.from(text)) {
      if (ch === "\n") { out.push(line); line = ""; }
      else {
        if (c2.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch;
      }
      if (out.length >= maxLines) break;
    }
    if (line && out.length < maxLines) out.push(line);
    return out.slice(0, maxLines);
  };
  function drawBoard() {
    cx.fillStyle = "#b98f58"; cx.fillRect(0, 0, 1024, 585);
    cx.fillStyle = "rgba(0,0,0,.08)";
    for (let y = 0; y < 585; y += 9) cx.fillRect(0, y, 1024, 2);
    cx.fillStyle = "#fff"; cx.font = "bold 40px sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle";
    cx.shadowColor = "rgba(0,0,0,.35)"; cx.shadowBlur = 6;
    cx.fillText("방명록", 512, 42);
    cx.shadowBlur = 0;
    const cols = 4, rows = 3, W = 214, H = 150, gx = 24, gy = 20, x0 = (1024 - (cols * W + (cols - 1) * gx)) / 2, y0 = 82;
    const list = posts.slice(0, cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (W + gx), y = y0 + row * (H + gy);
      cx.save();
      cx.translate(x + W / 2, y + H / 2);
      const p = list[i];
      cx.rotate(((i * 37) % 7 - 3) * 0.012);
      cx.shadowColor = "rgba(0,0,0,.3)"; cx.shadowBlur = 8; cx.shadowOffsetY = 3;
      cx.fillStyle = p ? COLORS[p.c] : "rgba(255,255,255,.18)";
      cx.fillRect(-W / 2, -H / 2, W, H);
      cx.shadowColor = "transparent";
      if (p) {
        cx.fillStyle = "#222"; cx.textAlign = "left"; cx.textBaseline = "top";
        cx.font = "bold 20px sans-serif";
        cx.fillText(p.n.length > 11 ? p.n.slice(0, 10) + "…" : p.n, -W / 2 + 12, -H / 2 + 10);
        cx.font = "17px sans-serif"; cx.fillStyle = "#333";
        wrapLines(cx, p.m, W - 24, 4).forEach((ln, k) => cx.fillText(ln, -W / 2 + 12, -H / 2 + 42 + k * 23));
      }
      cx.restore();
    }
    tex.needsUpdate = true;
  }
  {
    const g = new THREE.Group();
    g.position.set(BOARD.x, 0, BOARD.z);
    g.rotation.y = Math.PI / 2;                                 /* 90도 돌려서 앞면이 +x 쪽 */
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5a36 });
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), wood);
      post.position.set(sx * (BOARD.w / 2 - 0.1), 1.7, 0); g.add(post);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w + 0.3, BOARD.h + 0.3, 0.16), wood);
    frame.position.set(0, 2.35, 0); g.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 2.35, 0.09); g.add(face);
    scene.add(g);
    drawBoard();
  }
  /* 판에 부딪히지 않게 + 가까이 가면 '글쓰기' 버튼 */
  EXT.blockers.push((x, z) => Math.abs(x - BOARD.x) < 0.5 && Math.abs(z - BOARD.z) < BOARD.w / 2 + 0.3);
  EXT.actions.push(() => {
    const dd = Math.hypot(ctx.me.x - (BOARD.x + 2.6), ctx.me.z - BOARD.z);
    return dd < 3.6 ? { label: "📝 방명록 쓰기", fn: openWrite } : null;
  });

  /* ---------------- 글쓰기 창 (판 앞에서만) ---------------- */
  let writing = false;
  async function openWrite() {
    if (writing) return;
    if (!ctx.getMyId()) { toast("접속 중이에요. 잠시 뒤에 다시 눌러 주세요"); return; }
    writing = true;
    let cur = null;
    try { cur = await getMine(); } catch (e) { toast("방명록을 불러오지 못했어요"); writing = false; return; }
    const dn = dayNum();
    const alive = !!(cur && !cur.del && typeof cur.m === "string" && cur.m);
    const usedToday = cur && cur.dn === dn ? (cur.e | 0) : 0;
    let color = alive ? Math.max(0, Math.min(COLORS.length - 1, cur.c | 0)) : 0;

    const ov = el("div", "position:fixed;inset:0;z-index:400;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;font-family:sans-serif;");
    const box = el("div", "width:min(340px,92vw);max-height:94vh;overflow:auto;background:#fff;border-radius:20px;padding:16px;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.5);");
    ov.appendChild(box);
    box.appendChild(el("div", "text-align:center;font:700 16px sans-serif;color:#222;margin-bottom:10px;", "방명록 쓰기"));
    const note = el("div", "width:100%;aspect-ratio:1/1;box-sizing:border-box;padding:14px;display:flex;flex-direction:column;box-shadow:0 4px 12px rgba(0,0,0,.25);transform:rotate(-1deg);");
    const nm = el("div", "font:700 15px sans-serif;color:#222;margin-bottom:6px;", ctx.getMyName() || "관객");
    const ta = el("textarea", "flex:1;width:100%;border:0;outline:none;background:transparent;resize:none;font:16px sans-serif;line-height:1.45;color:#222;padding:0;");
    ta.maxLength = MAX_LEN; ta.placeholder = "오늘의 한마디를 남겨 보세요"; ta.value = alive ? cur.m : "";
    note.appendChild(nm); note.appendChild(ta); box.appendChild(note);
    const cnt = el("div", "text-align:right;font:600 12px sans-serif;color:#889;margin:6px 2px 0;");
    box.appendChild(cnt);
    const sw = el("div", "display:flex;gap:10px;justify-content:center;margin:10px 0;");
    const swBtns = COLORS.map((c, i) => {
      const b = el("button", `width:30px;height:30px;border-radius:50%;border:3px solid transparent;background:${c};padding:0;box-shadow:0 1px 3px rgba(0,0,0,.3);`);
      b.type = "button"; b.addEventListener("click", () => { color = i; paint(); });
      sw.appendChild(b); return b;
    });
    box.appendChild(sw);
    const info = el("div", "text-align:center;font:600 12.5px sans-serif;color:#667;min-height:34px;");
    box.appendChild(info);
    const btns = el("div", "display:flex;gap:8px;margin-top:10px;");
    const bClose = el("button", "flex:1;height:42px;border:0;border-radius:14px;background:#eef1f6;color:#223;font:700 14px sans-serif;", "닫기");
    const bDel = el("button", "flex:none;padding:0 14px;height:42px;border:0;border-radius:14px;background:#ffe3e3;color:#c22;font:700 14px sans-serif;", "지우기");
    const bSave = el("button", "flex:1.4;height:42px;border:0;border-radius:14px;background:#4d96ff;color:#fff;font:700 14px sans-serif;", alive ? "수정 저장" : "남기기");
    bClose.type = bDel.type = bSave.type = "button";
    btns.appendChild(bClose); if (alive) btns.appendChild(bDel); btns.appendChild(bSave);
    box.appendChild(btns);

    const left = MAX_SAVES - usedToday;                       /* 오늘 더 저장할 수 있는 횟수 */
    const refreshInfo = () => {
      const v = ta.value, bad = BAD(v);
      cnt.textContent = `${Array.from(v).length}/${MAX_LEN}`;
      if (bad) info.textContent = "사용할 수 없는 표현이나 링크가 들어 있어요";
      else if (left <= 0) info.textContent = "오늘은 더 저장할 수 없어요. 지우기와 색 바꾸기는 할 수 있어요";
      else if (!usedToday) info.textContent = "오늘 처음 남기는 글이에요. 하루에 5번까지 고칠 수 있어요";
      else info.textContent = `오늘 ${left}번 더 저장할 수 있어요`;
      info.style.color = bad ? "#e5232d" : "#667";
    };
    const paint = () => {
      note.style.background = COLORS[color];
      swBtns.forEach((b, i) => { b.style.borderColor = i === color ? "#333" : "transparent"; });
    };
    ctx.bindWarn(ta, BAD);
    ta.addEventListener("input", refreshInfo);
    paint(); refreshInfo();
    const close = () => { ov.remove(); writing = false; };
    bClose.addEventListener("click", close);

    let delArmed = 0;
    bDel.addEventListener("click", async () => {
      if (!delArmed) { delArmed = 1; bDel.textContent = "한 번 더"; setTimeout(() => { delArmed = 0; bDel.textContent = "지우기"; }, 3000); return; }
      try { await deletePost(cur); toast("방명록 글을 지웠어요"); close(); load(); }
      catch (e) { toast("지우지 못했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
    });
    let busy = false;
    bSave.addEventListener("click", async () => {
      if (busy) return;
      const text = ta.value.replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁠-⁤ ]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
      if (!text) { toast("내용을 적어 주세요"); return; }
      if (Array.from(text).length > MAX_LEN) { toast(`${MAX_LEN}자 이내로 적어 주세요`); return; }
      if (BAD(text)) { toast("사용할 수 없는 표현이나 링크가 들어 있어요"); return; }
      const sameText = alive && cur.m === text;
      busy = true;
      try {
        if (sameText && color !== (cur.c | 0)) {                    /* 색만 바꾸면 횟수에 안 들어가요 */
          await update(myRef(), { c: color }); toast("색을 바꿨어요");
        } else if (sameText) {
          toast("바뀐 내용이 없어요"); busy = false; return;
        } else {
          if (left <= 0) { toast("오늘은 더 저장할 수 없어요"); busy = false; return; }
          await set(myRef(), { n: ctx.getMyName() || "관객", m: text, c: color, dn, e: usedToday + 1, t: serverTimestamp() });
          toast(usedToday ? "수정했어요" : "방명록에 남겼어요");
        }
        close(); load();
      } catch (e) {
        busy = false; console.log("방명록 저장 실패", e);
        toast("저장하지 못했어요 (Firebase 규칙 확인 필요)");
      }
    });
    document.body.appendChild(ov);
  }

  /* 지우기: 글은 비우지만 오늘 저장 횟수는 그대로 남겨 둬요 */
  async function deletePost(cur) {
    if (!cur) return;
    await set(myRef(), { n: cur.n || ctx.getMyName() || "관객", m: "", c: cur.c | 0, dn: cur.dn | 0, e: cur.e | 0, t: serverTimestamp(), del: true });
  }

  /* ---------------- 폰 앱 (보기 + 색 바꾸기 + 지우기) ---------------- */
  const view = PH.gb;
  let detail = null;                    /* 크게 보는 글 */
  const head = el("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = el("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button";
  back.addEventListener("click", () => { if (detail) { detail = null; renderPhone(); } else ctx.showView("home"); });
  const title = el("div", "font:700 14px sans-serif;color:#222;flex:1;", "방명록");
  const refreshBtn = el("button", "border:0;background:none;font:700 16px sans-serif;color:#4d96ff;padding:0;", "⟳");
  refreshBtn.type = "button"; refreshBtn.addEventListener("click", () => { load(); toast("새로고침"); });
  head.appendChild(back); head.appendChild(title); head.appendChild(refreshBtn);
  const body = el("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px 12px;min-height:0;");
  view.appendChild(head); view.appendChild(body);

  function renderPhone() {
    body.textContent = "";
    title.textContent = detail ? "방명록" : `방명록 (${posts.length})`;
    refreshBtn.style.display = detail ? "none" : "block";
    if (detail) return renderDetail();
    body.appendChild(el("div", "font:600 11.5px sans-serif;color:#889;text-align:center;margin:2px 0 10px;", "글은 스폰 지점 근처 방명록 판 앞에서 쓸 수 있어요"));
    if (!posts.length) { body.appendChild(el("div", "text-align:center;color:#99a;font:600 13px sans-serif;margin-top:30px;", "아직 글이 없어요")); return; }
    const grid = el("div", "display:grid;grid-template-columns:repeat(2,1fr);gap:12px;");
    posts.forEach((p, i) => {
      const b = el("button", `border:0;padding:10px;aspect-ratio:1/1;background:${COLORS[p.c]};box-shadow:0 3px 8px rgba(0,0,0,.22);transform:rotate(${((i * 37) % 7 - 3) * 0.7}deg);display:flex;align-items:flex-start;justify-content:flex-start;text-align:left;`);
      b.type = "button";
      const mine = p.uid === ctx.getMyId();
      b.appendChild(el("div", "font:700 14px sans-serif;color:#222;word-break:break-all;line-height:1.3;max-height:100%;overflow:hidden;", (mine ? "★ " : "") + p.n));
      b.addEventListener("click", () => { detail = p; renderPhone(); });
      grid.appendChild(b);
    });
    body.appendChild(grid);
  }
  function renderDetail() {
    const p = detail, mine = p.uid === ctx.getMyId();
    const note = el("div", `width:min(100%,250px);aspect-ratio:1/1;margin:10px auto;box-sizing:border-box;padding:14px;background:${COLORS[p.c]};box-shadow:0 4px 12px rgba(0,0,0,.25);transform:rotate(-1deg);display:flex;flex-direction:column;`);
    note.appendChild(el("div", "font:700 15px sans-serif;color:#222;margin-bottom:6px;word-break:break-all;", p.n));
    note.appendChild(el("div", "flex:1;overflow:auto;font:15px sans-serif;line-height:1.45;color:#222;white-space:pre-wrap;word-break:break-all;", p.m));
    note.appendChild(el("div", "font:600 11px sans-serif;color:#555;text-align:right;margin-top:4px;", dateText(p.t)));
    body.appendChild(note);
    if (!mine) {
      if (ctx.getIsAdmin && ctx.getIsAdmin()) {                  /* 관리자: 다른 사람 글도 지울 수 있어요 (서버 규칙이 한 번 더 확인해요) */
        const ab = el("button", "display:block;margin:10px auto;border:0;border-radius:12px;background:#e5484d;color:#fff;font:700 13px sans-serif;padding:9px 18px;", "관리자: 이 글 지우기");
        ab.type = "button";
        let armed2 = 0;
        ab.addEventListener("click", async () => {
          if (!armed2) { armed2 = 1; ab.textContent = "한 번 더 누르면 지워요"; setTimeout(() => { armed2 = 0; ab.textContent = "관리자: 이 글 지우기"; }, 3000); return; }
          try { await remove(ref(db, `rooms/${ROOM}/guestbook/posts/${p.uid}`)); toast("글을 지웠어요"); detail = null; await load(); renderPhone(); }
          catch (e) { toast("지우지 못했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
        });
        body.appendChild(ab);
      }
      return;
    }
    const sw = el("div", "display:flex;gap:9px;justify-content:center;margin:12px 0;");
    COLORS.forEach((c, i) => {
      const b = el("button", `width:28px;height:28px;border-radius:50%;border:3px solid ${i === p.c ? "#333" : "transparent"};background:${c};padding:0;box-shadow:0 1px 3px rgba(0,0,0,.3);`);
      b.type = "button";
      b.addEventListener("click", async () => {
        try { await update(myRef(), { c: i }); p.c = i; const q = posts.find((x) => x.uid === p.uid); if (q) q.c = i; drawBoard(); renderPhone(); }
        catch (e) { toast("색을 바꾸지 못했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
      });
      sw.appendChild(b);
    });
    body.appendChild(el("div", "text-align:center;font:600 11.5px sans-serif;color:#889;", "내가 쓴 글 · 색은 언제든 바꿀 수 있어요"));
    body.appendChild(sw);
    const del = el("button", "display:block;margin:6px auto;border:0;border-radius:12px;background:#ffe3e3;color:#c22;font:700 13px sans-serif;padding:9px 18px;", "내 글 지우기");
    del.type = "button";
    let armed = 0;
    del.addEventListener("click", async () => {
      if (!armed) { armed = 1; del.textContent = "한 번 더 누르면 지워요"; setTimeout(() => { armed = 0; del.textContent = "내 글 지우기"; }, 3000); return; }
      try { const cur = await getMine(); await deletePost(cur); toast("방명록 글을 지웠어요"); detail = null; await load(); renderPhone(); }
      catch (e) { toast("지우지 못했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
    });
    body.appendChild(del);
    body.appendChild(el("div", "text-align:center;font:600 11px sans-serif;color:#99a;margin-top:6px;", "글 고치기는 방명록 판 앞에서만 할 수 있어요"));
  }
  EXT.onView.gb = () => { detail = null; renderPhone(); load(); };

  /* ---------------- 시작 ---------------- */
  ctx.ready.then(() => {
    load(); cleanup();
    setInterval(() => { if (ctx.getInGame()) load(); }, 120000);
  }).catch(() => {});
}
