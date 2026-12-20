/* ============================================================
   곡 예약 (jukebox.js)
   - 폰의 "곡 예약" 앱: 지금 재생 중인 곡 / 대기열 / 예약할 수 있는 곡 목록
   - 포인트 없이: 한 사람당 동시에 2곡까지, 연속으로 두 번 예약은 안 돼요 (접속자 3명 이하일 땐 가능)
   - 예약 곡이 끝나면 다음 예약 곡이 이어지고, 예약이 없으면 기본 영상이 반복돼요
   - DB: rooms/<방>/queue/<키> = { u(예약자 uid), n(이름), s(영상 ID), ti(제목), t(예약 시각) }
   ============================================================ */
import { push, set, remove, onDisconnect } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

export async function init(ctx) {
  const { PH, EXT, toast, queueRef } = ctx;
  let M = {};
  try { M = await import("./songs.js?t=" + Date.now()); } catch (e) { console.log("곡 목록 오류", e); }
  const SONGS = M.SONGS || [], RULES = Object.assign({ maxPerPerson: 2, freeIfOnlineAtMost: 3 }, M.RULES || {});
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const view = PH.sg;
  if (!view) return;

  const head = el("div", "flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#fff;border-bottom:1px solid #dde;");
  const back = el("button", "border:0;background:none;font:700 20px sans-serif;color:#4d96ff;padding:0 6px 0 0;", "‹");
  back.type = "button"; back.addEventListener("click", () => ctx.showView("home"));
  head.appendChild(back); head.appendChild(el("div", "font:700 14px sans-serif;color:#222;flex:1;", "곡 예약"));
  const body = el("div", "flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px 12px;min-height:0;");
  view.appendChild(head); view.appendChild(body);

  const toSec = (v) => { if (v == null || v === "") return 0; if (typeof v === "number") return v; const p = String(v).trim().split(":").map(Number); return p.some((x) => !isFinite(x)) ? 0 : p.reduce((a, x) => a * 60 + x, 0); };
  SONGS.forEach((s) => { (s.tracks || []).forEach((t) => { t.id = s.id; t._a = toSec(t.start); t._b = toSec(t.end); }); s._a = 0; s._b = 0; });
  const openSet = new Set();
  const sameSong = (it, s) => it.s === s.id && (it.a || 0) === s._a && (it.b || 0) === s._b;
  const me = () => ctx.getMyId();
  const pending = () => ctx.getPendingQueue();
  const mine = () => pending().filter((it) => it.u === me());
  const card = (css) => el("div", "background:#fff;border-radius:14px;padding:10px 12px;margin:8px 0;box-shadow:0 1px 4px rgba(0,0,0,.12);" + (css || ""));
  const btn = (label, css, fn) => { const b = el("button", "border:0;border-radius:12px;padding:7px 12px;font:700 12px sans-serif;" + css, label); b.type = "button"; b.addEventListener("click", fn); return b; };

  /* 예약 가능한지 확인 */
  function reserveCheck(song) {
    const q = pending();
    if (mine().length >= RULES.maxPerPerson) return `한 사람이 동시에 ${RULES.maxPerPerson}곡까지 예약할 수 있어요`;
    if (q.some((it) => sameSong(it, song))) return "이미 대기열에 있는 곡이에요";
    const small = ctx.getOnlineCount() <= RULES.freeIfOnlineAtMost;
    if (!small) {
      const last = q.length ? q[q.length - 1].u : ((ctx.getNow() && ctx.getNow().bu) || "");
      if (last && last === me()) return "연속으로 두 번 예약할 수 없어요. 다른 사람이 예약한 뒤에 해 주세요";
    }
    return "";
  }
  let busy = false;
  async function reserve(song) {
    if (busy) return;
    const why = reserveCheck(song);
    if (why) { toast(why); return; }
    busy = true;
    try {
      const r = push(queueRef);
      await set(r, { u: me(), n: (ctx.getMyName() || "관객").slice(0, 20), s: song.id, a: song._a, b: song._b, ti: String(song.title || "").slice(0, 60), t: ctx.serverNow() });
      try { onDisconnect(r).remove(); } catch (e) {}                          /* 브라우저를 그냥 닫아도 내 대기 예약은 사라져요 */
      toast(`🎵 "${song.title}" 예약했어요`);
    } catch (e) { toast("예약하지 못했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
    busy = false;
  }
  async function cancel(it) {
    try { await remove(ctx.queueItemRef(it.key)); toast("예약을 취소했어요"); } catch (e) { toast("취소하지 못했어요"); console.log(e); }
  }

  function render() {
    body.textContent = "";
    const now = ctx.getNow();
    const c1 = card("background:linear-gradient(160deg,#2b1f4a,#5a3a8a);color:#fff;");
    c1.appendChild(el("div", "font:600 11px sans-serif;opacity:.8;", "지금 재생 중"));
    const playing = now && now.qk;
    const def = SONGS.find((s) => now && s.id === now.id);
    c1.appendChild(el("div", "font:800 16px sans-serif;margin:3px 0;", playing ? (now.ti || (def && def.title) || "예약 곡") : "기본 영상"));
    c1.appendChild(el("div", "font:600 11.5px sans-serif;opacity:.85;", playing ? `예약: ${now.by || "—"}` : "예약하면 바로 그 곡부터 이어서 재생돼요"));
    body.appendChild(c1);

    const q = pending();
    body.appendChild(el("div", "font:700 12px sans-serif;color:#556;margin:10px 2px 2px;", `대기열 ${q.length}곡 · 내 예약 ${mine().length}/${RULES.maxPerPerson}`));
    if (!q.length) body.appendChild(el("div", "font:600 12.5px sans-serif;color:#99a;text-align:center;padding:10px;", "대기 중인 곡이 없어요"));
    q.forEach((it, i) => {
      const row = card("display:flex;align-items:center;gap:8px;");
      row.appendChild(el("div", "font:800 14px sans-serif;color:#4d96ff;width:20px;", String(i + 1)));
      const mid = el("div", "flex:1;min-width:0;");
      mid.appendChild(el("div", "font:700 13.5px sans-serif;color:#222;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;", it.ti || it.s));
      mid.appendChild(el("div", "font:600 11px sans-serif;color:#889;", `예약: ${it.n || "—"}`));
      row.appendChild(mid);
      if (it.u === me() || ctx.getIsAdmin()) row.appendChild(btn("취소", "background:#ffe3e3;color:#c22;", () => cancel(it)));
      body.appendChild(row);
    });

    body.appendChild(el("div", "font:700 12px sans-serif;color:#556;margin:14px 2px 2px;", "곡 목록"));
    if (!SONGS.length) body.appendChild(el("div", "font:600 12.5px sans-serif;color:#99a;text-align:center;padding:10px;", "아직 곡이 없어요"));
    const songRow = (s, label, sub, indent) => {
      const row = card("display:flex;align-items:center;gap:8px;" + (indent ? "margin-left:14px;background:#f6f8ff;" : ""));
      const mid = el("div", "flex:1;min-width:0;");
      mid.appendChild(el("div", "font:700 13.5px sans-serif;color:#222;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;", label));
      if (sub) mid.appendChild(el("div", "font:600 11px sans-serif;color:#889;", sub));
      row.appendChild(mid);
      const queued = q.some((it) => sameSong(it, s));
      row.appendChild(btn(queued ? "대기 중" : "예약", queued ? "background:#e6e9f0;color:#889;" : "background:#4d96ff;color:#fff;", () => { if (!queued) reserve(s); }));
      body.appendChild(row);
    };
    SONGS.forEach((s, si) => {
      if (!(s.tracks && s.tracks.length)) { songRow(s, s.title, s.artist, false); return; }
      const open = openSet.has(si);
      const row = card("display:flex;align-items:center;gap:8px;cursor:pointer;");
      const mid = el("div", "flex:1;min-width:0;");
      mid.appendChild(el("div", "font:700 13.5px sans-serif;color:#222;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;", s.title));
      mid.appendChild(el("div", "font:600 11px sans-serif;color:#889;", `${s.artist ? s.artist + " · " : ""}곡 ${s.tracks.length}개`));
      row.appendChild(mid); row.appendChild(el("div", "font:700 16px sans-serif;color:#889;", open ? "▲" : "▼"));
      row.addEventListener("click", () => { if (open) openSet.delete(si); else openSet.add(si); render(); });
      body.appendChild(row);
      if (open) { songRow(s, "▶ 전체 (처음부터 끝까지)", s.title, true); s.tracks.forEach((t) => songRow(t, t.title, "", true)); }
    });
    body.appendChild(el("div", "font:11px sans-serif;color:#99a;text-align:center;line-height:1.5;margin:12px 0 4px;", "연속으로 두 번 예약은 안 돼요 (접속자가 적을 땐 가능)"));
  }
  EXT.onView.sg = render;
  EXT.onQueue.push(() => { if (ctx.getPhoneView() === "sg") render(); });
  EXT.onNow.push(() => { if (ctx.getPhoneView() === "sg") render(); });
}
