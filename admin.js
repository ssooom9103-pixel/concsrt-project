/* ============================================================
   운영자 (admin.js)
   - 운영자도 일반 사람처럼 아이디/비밀번호로 로그인해요 (account.js)
   - 로그인한 계정의 uid가 Firebase 데이터 admins/<uid> = true 에 있어야 운영자예요 (콘솔에서만 적을 수 있어요)
   - 운영자 기능은 서버(Firebase 규칙)가 다시 확인해요. 화면만 바꿔서는 쓸 수 없어요
     · 이름 옆 '운영자' 표시 (script.js)
     · 방명록 글 지우기 (guestbook.js)
     · 영상 처음부터 다시 / 영상 끄기·켜기 (이 파일)
   ============================================================ */
import { ref, set, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

export function init(ctx) {
  const { db, ROOM, PH, toast } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const videoRef = ref(db, `rooms/${ROOM}/video`);
  const offRef = ref(db, `rooms/${ROOM}/videoOff`);
  let videoOff = false;

  const foot = el("div", "margin:8px 0 4px;padding:10px 12px;background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.1);");
  (PH.me._body || PH.me).appendChild(foot);
  const mkBtn = (txt, css, fn) => { const b = el("button", "border:0;border-radius:12px;font:700 13px sans-serif;padding:10px 12px;" + css, txt); b.type = "button"; b.addEventListener("click", fn); return b; };

  function render() {
    foot.textContent = "";
    foot.style.display = ctx.getIsAdmin() ? "block" : "none";
    if (ctx.getIsAdmin()) {
      foot.appendChild(el("div", "font:700 13px sans-serif;color:#c22;margin-bottom:8px;", "운영자 모드"));
      const row = el("div", "display:flex;gap:8px;flex-wrap:wrap;");
      row.appendChild(mkBtn("영상 처음부터", "background:#eaf1ff;color:#2a5bd7;", async () => {
        try { await set(videoRef, { ...(ctx.getNow() || { id: ctx.VIDEO_ID, qk: "", bu: "", by: "", ti: "" }), startAt: ctx.serverNow() }); toast("지금 곡을 처음부터 다시 시작했어요"); }
        catch (e) { toast("실패했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
      }));
      row.appendChild(mkBtn("다음 곡으로", "background:#fff4d6;color:#a86a00;", () => { try { ctx.skipSong(); toast("다음 곡으로 넘겨요"); } catch (e) { toast("실패했어요"); } }));
      row.appendChild(mkBtn(videoOff ? "영상 다시 켜기" : "영상 끄기", videoOff ? "background:#e6f7ea;color:#1b7a3a;" : "background:#ffe3e3;color:#c22;", async () => {
        try {
          if (videoOff) { await set(videoRef, { ...(ctx.getNow() || { id: ctx.VIDEO_ID, qk: "", bu: "", by: "", ti: "" }), startAt: ctx.serverNow() }); await set(offRef, false); toast("영상을 다시 켰어요"); }
          else { await set(offRef, true); toast("영상을 껐어요"); }
        } catch (e) { toast("실패했어요 (Firebase 규칙 확인 필요)"); console.log(e); }
      }));
      foot.appendChild(row);
      foot.appendChild(el("div", "font:11px sans-serif;color:#889;margin-top:6px;", "방명록 글 지우기는 방명록 앱에서 글을 열면 나와요"));
    }
  }
  onValue(offRef, (s) => { videoOff = s.val() === true; render(); }, () => {});
  ctx.EXT.onAdmin.push(render);
  ctx.ready.then(render).catch(() => {});
}
