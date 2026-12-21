/* ============================================================
   guide.js — 처음 온 사람을 위한 안내 카드
   - 게스트로 처음 들어왔을 때 / 계정을 처음 만들고 들어왔을 때 입장하면 한 번 보여줘요.
   - 폰 첫 화면의 ❓ 도움말 에서 언제든 다시 볼 수 있어요.
   - '봤음' 표시는 이 기기에 저장해요 (게스트는 기기마다 한 번, 계정은 계정마다 한 번).
   - 카드 내용은 아래 CARDS 에서 고치세요. {guest}: 게스트에게만 보이는 줄, {member}: 회원에게만 보이는 줄.
   ============================================================ */

const CARDS = [
  { ic: "🎫", title: "공연장에 들어가기", lines: [
    "입구 앞 부스에서 🎫 티켓 받기를 눌러요.",
    "티켓 확인기 앞에서 🎫 티켓 확인을 누르면 문이 열려요.",
    "안으로 들어가면 큰 화면에서 영상이 나와요. 다 같이 같은 장면을 봐요!" ] },
  { ic: "📺", title: "영상이 이상할 때", lines: [
    "【영상 새로고침】 영상이 멈추거나 다른 사람과 장면이 다르면 눌러요. 다시 맞춰 줘요. 광고가 끝난 뒤에도 눌러 주세요.",
    "【화면 조작 OFF/ON】 평소에는 OFF예요 (캐릭터를 움직일 수 있어요). 광고 건너뛰기나 소리 켜기처럼 영상 화면을 직접 눌러야 할 때만 ON으로 바꿔요. 60초 뒤에 자동으로 OFF가 돼요." ] },
  { ic: "🪧", title: "꾸미고 표현하기", lines: [
    "화면 아래 가운데 칸을 누르면 슬로건을 들어요. ✏를 누르면 글, 배경, 색을 마음대로 꾸밀 수 있어요.",
    "감정 표현 버튼으로 박수치고 손을 흔들어요.",
    "의자 가까이 가면 💺 앉기 버튼이 나와요. 앉으면 3인칭으로 바뀌고, 조이스틱을 움직이면 일어나요." ] },
  { ic: "📱", title: "폰 앱", lines: [
    "💬 채팅   🎫 티켓   📝 방명록",
    "📷 사진첩   🎵 곡 예약   👤 내 정보",
    "처음 화면에서 ❓ 도움말을 누르면 이 안내를 다시 볼 수 있어요." ] },
  { ic: "👤", title: "계정", lines: [
    "{guest}게스트로 하면 나갔다 올 때 슬로건과 티켓 같은 기록이 사라져요. 내 정보에서 계정을 만들면 저장돼요.",
    "{member}계정에 슬로건, 캐릭터, 티켓 기록이 저장돼요. 다른 기기에서도 같은 아이디로 들어오면 그대로예요.",
    "{member}비밀번호는 잊으면 되찾을 수 없으니 꼭 기억해 두세요." ] },
];

export function init(ctx) {
  const { GUIDE } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const seenKey = () => ctx.isMember() ? "guide_seen_m_" + (ctx.getMyId() || "") : "guide_seen_guest";
  const markSeen = () => { try { localStorage.setItem(seenKey(), "1"); } catch (e) {} };
  const wasSeen = () => { try { return localStorage.getItem(seenKey()) === "1"; } catch (e) { return false; } };
  let openNow = false;

  function open() {
    if (openNow) return; openNow = true;
    const member = ctx.isMember();
    const cards = CARDS.map((c) => ({ ic: c.ic, title: c.title, lines: c.lines.filter((l) => !(l.startsWith("{guest}") && member) && !(l.startsWith("{member}") && !member)).map((l) => l.replace(/^\{(guest|member)\}/, "")) }));
    let i = 0;
    const ov = el("div", "position:fixed;inset:0;z-index:485;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-family:sans-serif;padding:10px;box-sizing:border-box;touch-action:pan-y;");
    const box = el("div", "width:min(360px,100%);background:#fff;border-radius:22px;padding:22px 20px 16px;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.5);color:#222;text-align:center;");
    const ic = el("div", "font-size:54px;line-height:1.1;");
    const ti = el("div", "font:800 19px sans-serif;margin:8px 0 12px;");
    const body = el("div", "text-align:left;font:15px/1.6 sans-serif;color:#334;min-height:150px;display:flex;flex-direction:column;gap:9px;");
    const dots = el("div", "display:flex;justify-content:center;gap:6px;margin:12px 0;");
    const row = el("div", "display:flex;gap:8px;");
    const mkB = (t, css, fn) => { const b = el("button", "border:0;border-radius:13px;font:700 15px sans-serif;padding:13px 0;" + css, t); b.type = "button"; b.addEventListener("click", fn); return b; };
    const skip = mkB("건너뛰기", "flex:1;background:#eef1f6;color:#556;", () => close());
    const prev = mkB("이전", "flex:1;background:#eef1f6;color:#223;", () => go(i - 1));
    const next = mkB("다음", "flex:2;background:#4d96ff;color:#fff;", () => { if (i >= cards.length - 1) close(); else go(i + 1); });
    row.append(skip, prev, next);
    box.append(ic, ti, body, dots, row); ov.appendChild(box);
    function go(n) {
      i = Math.max(0, Math.min(cards.length - 1, n));
      const c = cards[i];
      ic.textContent = c.ic; ti.textContent = c.title; body.textContent = "";
      c.lines.forEach((l) => body.appendChild(el("div", "background:#f4f6fb;border-radius:12px;padding:9px 12px;", l)));
      dots.textContent = ""; cards.forEach((_, k) => dots.appendChild(el("div", `width:${k === i ? 18 : 7}px;height:7px;border-radius:4px;background:${k === i ? "#4d96ff" : "#cfd6e4"};`)));
      const last = i === cards.length - 1;
      next.textContent = last ? "시작하기" : "다음";
      prev.style.display = i === 0 ? "none" : "block"; skip.style.display = i === 0 ? "block" : "none";
    }
    function close() { ov.remove(); openNow = false; markSeen(); }
    let sx = null;                                                       /* 옆으로 밀어서 넘기기 */
    ov.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    ov.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1)); }, { passive: true });
    go(0); document.body.appendChild(ov);
  }
  GUIDE.open = open;

  /* 입장한 뒤 처음이면 자동으로 보여줘요 */
  let wasIn = false, timer = 0;
  setInterval(() => {
    const inG = !!ctx.getInGame();
    if (inG && !wasIn) { clearTimeout(timer); timer = setTimeout(() => { if (ctx.getInGame() && !wasSeenNow()) { markSeen(); open(); } }, 1500); }
    wasIn = inG;
  }, 400);
  const wasSeenNow = () => wasSeen();
}
