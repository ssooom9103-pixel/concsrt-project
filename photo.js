/* ============================================================
   사진 찍기 + 사진첩 (photo.js)
   - 화면 왼쪽 📷 버튼을 누르면 지금 보이는 3D 장면이 사진으로 찍혀요 (버튼·조이스틱 같은 화면 UI는 안 찍혀요)
   - 사진은 이 기기(브라우저 IndexedDB)에 저장돼요. 서버에는 올라가지 않아요
   - 폰의 📷 사진첩 앱에서 모아 보고, 'ㅁ 폰에 저장'으로 사진 앱/파일 앱에 저장해요
   - 참고: 유튜브 영상은 3D 장면 위에 따로 얹힌 화면이라 사진에는 안 찍혀요 (무대 화면 자리가 비어 보일 수 있어요)
   ============================================================ */
const DB_NAME = "lucy_photos_v1", STORE = "p";
const MAX_PHOTOS = 100;
const MAX_W = 1280;                          /* 사진 가로 최대 픽셀 (용량 때문에) */
const FRAME_KEY = "photoFrame_v1";
const KST = 9 * 3600 * 1000;

export function init(ctx) {
  const { renderer, scene, camera, PH, toast } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let frameOn = lsGet(FRAME_KEY, "on") !== "off";

  /* ---------------- 저장소 (IndexedDB, 안 되면 임시 메모리) ---------------- */
  let dbp = null, memOnly = false; const mem = [];
  const openDB = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE, { keyPath: "id" }); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => {
    const d = await openDB();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  async function listPhotos() {
    if (!memOnly) {
      try { const all = await tx("readonly", (s) => s.getAll()); return all.sort((a, b) => b.t - a.t); } catch (e) { memOnly = true; }
    }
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

  /* ---------------- 찍기 ---------------- */
  const pad2 = (n) => String(n).padStart(2, "0");
  const stamp = (t) => { const d = new Date(t + KST); return `${d.getUTCFullYear()}.${pad2(d.getUTCMonth() + 1)}.${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`; };
  async function capture() {
    renderer.render(scene, camera);                      /* 방금 그린 장면을 바로 복사 (같은 순간에 해야 화면이 비지 않아요) */
    const src = renderer.domElement;
    const sw = src.width, sh = src.height;
    if (!sw || !sh) throw new Error("no canvas");
    const k = Math.min(1, MAX_W / sw);
    const w = Math.round(sw * k), h = Math.round(sh * k);
    const cv = document.createElement("canvas");
    const now = ctx.serverNow();
    if (frameOn) {
      const pad = Math.round(w * 0.035), bottom = Math.round(w * 0.13);
      cv.width = w + pad * 2; cv.height = h + pad + bottom;
      const c = cv.getContext("2d");
      c.fillStyle = "#fffdf8"; c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(src, 0, 0, sw, sh, pad, pad, w, h);
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#333"; c.font = `bold ${Math.round(w * 0.032)}px sans-serif`;
      c.fillText(ctx.getMyName() || "관객", cv.width / 2, h + pad + bottom * 0.36);
      c.fillStyle = "#888"; c.font = `${Math.round(w * 0.024)}px sans-serif`;
      c.fillText(stamp(now), cv.width / 2, h + pad + bottom * 0.7);
    } else {
      cv.width = w; cv.height = h;
      cv.getContext("2d").drawImage(src, 0, 0, sw, sh, 0, 0, w, h);
    }
    const blob = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.88));
    if (!blob) throw new Error("no blob");
    return { id: now + "_" + Math.random().toString(36).slice(2, 6), t: now, blob };
  }

  /* ---------------- 폰에 저장 (공유창 → 이미지 저장) ---------------- */
  function saveToPhone(rec) {
    const name = `concert_${stamp(rec.t).replace(/[ :.]/g, "")}.jpg`;
    const file = new File([rec.blob], name, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch((e) => { if (!e || e.name !== "AbortError") downloadFile(rec.blob, name); });
      return;
    }
    downloadFile(rec.blob, name);
  }
  function downloadFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("사진을 내려받았어요 (파일 앱을 확인해 주세요)");
  }

  /* ---------------- 📷 버튼 + 찰칵 효과 + 미리보기 카드 ---------------- */
  const camBtn = el("button", "position:fixed;left:14px;top:174px;width:48px;height:48px;border-radius:15px;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:24px;z-index:40;display:none;", "📷");
  camBtn.type = "button"; camBtn.setAttribute("aria-label", "사진 찍기");
  document.body.appendChild(camBtn);
  setInterval(() => { camBtn.style.display = ctx.getInGame() ? "block" : "none"; }, 400);

  const flash = el("div", "position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:380;transition:opacity .35s;");
  document.body.appendChild(flash);
  let card = null, cardTimer = 0, cardUrl = "";
  function closeCard() {
    if (card) { card.remove(); card = null; }
    if (cardUrl) { URL.revokeObjectURL(cardUrl); cardUrl = ""; }
    clearTimeout(cardTimer);
  }
  function showCard(rec) {
    closeCard();
    cardUrl = URL.createObjectURL(rec.blob);
    card = el("div", "position:fixed;right:12px;bottom:250px;z-index:60;width:128px;background:#fff;border-radius:12px;padding:6px;box-shadow:0 4px 14px rgba(0,0,0,.4);font-family:sans-serif;");
    const im = el("img", "display:block;width:100%;border-radius:8px;"); im.src = cardUrl;
    const b1 = el("button", "display:block;width:100%;margin-top:6px;border:0;border-radius:9px;background:#4d96ff;color:#fff;font:700 12px sans-serif;padding:7px 0;", "폰에 저장");
    const b2 = el("button", "display:block;width:100%;margin-top:4px;border:0;border-radius:9px;background:#eef1f6;color:#223;font:700 12px sans-serif;padding:6px 0;", "닫기");
    b1.type = b2.type = "button";
    b1.addEventListener("click", () => { saveToPhone(rec); });
    b2.addEventListener("click", closeCard);
    card.append(im, b1, b2);
    document.body.appendChild(card);
    cardTimer = setTimeout(closeCard, 7000);
  }
  let shooting = false;
  camBtn.addEventListener("click", async () => {
    if (shooting) return; shooting = true;
    try {
      const list = await listPhotos();
      if (list.length >= MAX_PHOTOS) { toast(`사진첩이 가득 찼어요 (${MAX_PHOTOS}장). 사진첩에서 지운 뒤 찍어 주세요`); shooting = false; return; }
      const rec = await capture();
      flash.style.transition = "none"; flash.style.opacity = "0.85";
      requestAnimationFrame(() => { flash.style.transition = "opacity .35s"; flash.style.opacity = "0"; });
      const persisted = await addPhoto(rec);
      showCard(rec);
      if (!persisted) toast("이 기기에 저장 공간이 없어서 임시로만 보관돼요. 폰에 저장해 주세요");
      if (ctx.getPhoneView() === "pg") renderAlbum();
    } catch (e) { console.log("사진 오류", e); toast("사진을 찍지 못했어요"); }
    shooting = false;
  });

  /* ---------------- 사진첩 앱 ---------------- */
  const view = PH.pg;
  let detail = null, urls = [], armed = 0;
  const head = el("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = el("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button";
  back.addEventListener("click", () => { if (detail) { detail = null; renderAlbum(); } else ctx.showView("home"); });
  const title = el("div", "font:700 14px sans-serif;color:#222;flex:1;", "사진첩");
  const frameBtn = el("button", "border:0;border-radius:10px;background:#eef1f6;color:#223;font:700 11px sans-serif;padding:5px 8px;", "");
  frameBtn.type = "button";
  frameBtn.addEventListener("click", () => { frameOn = !frameOn; lsSet(FRAME_KEY, frameOn ? "on" : "off"); renderAlbum(); });
  head.append(back, title, frameBtn);
  const body = el("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px;min-height:0;");
  view.append(head, body);

  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  const mkUrl = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };

  async function renderAlbum() {
    const list = await listPhotos();
    if (ctx.getPhoneView() !== "pg") return;
    freeUrls(); body.textContent = "";
    frameBtn.textContent = frameOn ? "프레임 ON" : "프레임 OFF";
    frameBtn.style.display = detail ? "none" : "block";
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
  ctx.EXT.onView.pg = () => { detail = null; renderAlbum(); };
}
