/* ============================================================
   계정 (account.js)
   - 시작 화면: '게스트로 시작' / '로그인'  (로그인 창 안에 '아이디 만들기')
   - 아이디(영문·숫자 4~16자) + 비밀번호로 가입/로그인. 이메일은 받지 않아요
     · Firebase가 이메일 모양의 계정 이름을 요구해서, 안에서만  아이디@AUTH_DOMAIN  으로 바꿔서 써요 (사용자에게는 안 보여요)
   - 로그인한 사람은 폰 속 정보(닉네임·상태 메시지·꾸미기·티켓·설정)가 서버(users/<uid>/data)에 저장돼요
     · 불러오기는 script.js가 시작할 때 해요 (ACCT_KEYS), 올리기는 이 파일이 20초마다/화면을 닫을 때 해요
   - 게스트는 서버에 저장하지 않아요 (이 기기에만 임시 저장)
   - 내 정보 맨 아래: 로그아웃 / 계정 삭제 / (게스트) 계정 만들기
   ============================================================ */
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, linkWithCredential,
  EmailAuthProvider, reauthenticateWithCredential, deleteUser
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, set, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const AUTH_DOMAIN = "walwal.com";                  /* 안에서만 쓰는 이메일 뒷부분 (사용자에게 안 보여요) */
const ID_RE = /^[a-z0-9]{4,16}$/;
const RESERVED_IDS = ["admin", "administrator", "root", "system", "staff", "manager", "moderator", "master", "owner", "support", "guest", "ssooom9103"];
const MIN_PW = 8;

const PRIVACY = [
  ["모으는 정보", "아이디, 비밀번호(암호화되어 Firebase에 보관돼요. 운영자도 볼 수 없어요), 닉네임, 상태 메시지, 캐릭터 꾸미기, 티켓 기록, 화면 설정, 게임 안에서 쓴 채팅과 방명록이에요."],
  ["모으지 않는 정보", "이메일, 전화번호, 실명, 주소, 연락처는 받지 않아요."],
  ["사진", "게임에서 찍은 사진은 내 기기에만 저장되고 서버에 올라가지 않아요."],
  ["다른 사람에게 보이는 정보", "닉네임, 캐릭터 모습, 채팅, 방명록은 접속한 다른 사람에게 보여요. 아이디는 다른 사람에게 보이지 않아요."],
  ["보관 기간", "채팅은 6시간, 방명록은 30일이 지나면 지워져요. 계정 정보는 계정을 삭제할 때까지 보관돼요."],
  ["삭제", "내 정보 아래의 ‘계정 삭제’를 누르면 서버에 저장된 계정 정보가 지워져요."],
  ["비밀번호", "비밀번호를 잊으면 되찾을 수 없어요. 그럴 때는 새 아이디를 만들어야 해요."],
  ["기타", "서비스를 위해 Google Firebase를 사용하며, 접속 기록(IP 등)을 Firebase가 처리할 수 있어요. 이 서비스는 비공식 팬 프로젝트예요."],
];

export function init(ctx) {
  const { db, auth, ROOM, PH, toast } = ctx;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
  const toEmail = (id) => `${id.toLowerCase()}@${AUTH_DOMAIN}`;
  const isMember = () => !!(auth.currentUser && !auth.currentUser.isAnonymous);
  const memberId = () => (auth.currentUser && auth.currentUser.email ? auth.currentUser.email.split("@")[0] : "");

  const errText = (e) => {
    const c = (e && e.code) || "";
    if (/invalid-credential|wrong-password|user-not-found/.test(c)) return "아이디나 비밀번호가 맞지 않아요";
    if (/email-already-in-use|credential-already-in-use/.test(c)) return "이미 사용 중인 아이디예요";
    if (/weak-password/.test(c)) return `비밀번호가 너무 약해요 (${MIN_PW}자 이상)`;
    if (/too-many-requests/.test(c)) return "시도가 너무 많아요. 잠시 뒤에 다시 해 주세요";
    if (/network/.test(c)) return "인터넷 연결을 확인해 주세요";
    if (/operation-not-allowed/.test(c)) return "Firebase에서 아이디/비밀번호 로그인이 켜져 있지 않아요";
    if (/invalid-email/.test(c)) return "사용할 수 없는 아이디예요";
    if (/requires-recent-login/.test(c)) return "보안을 위해 다시 로그인한 뒤 해 주세요";
    return "처리하지 못했어요 (" + c + ")";
  };

  /* ---------------- 폰 속 정보 ↔ 서버 ---------------- */
  const dataRef = () => ref(db, `users/${auth.currentUser.uid}/data`);
  const readLocal = () => {
    const o = {};
    for (const [k, key] of ctx.ACCT_KEYS) {
      let v = null; try { v = localStorage.getItem(key); } catch (e) {}
      if (v == null) continue;
      if (k === "tk") {                                       /* 티켓은 최근 60일만 */
        try { const all = JSON.parse(v) || {}, keep = {}; Object.keys(all).sort().slice(-60).forEach((d) => { keep[d] = all[d]; }); v = JSON.stringify(keep); } catch (e) {}
      }
      if (v.length > 30000) continue;
      o[k] = v;
    }
    return o;
  };
  let lastJson = "";
  async function syncUp(force) {
    if (!isMember()) return;
    const o = readLocal(), j = JSON.stringify(o);
    if (!force && j === lastJson) return;
    try { await set(dataRef(), o); lastJson = j; } catch (e) { console.log("계정 저장 실패", e); }
  }
  setInterval(() => syncUp(false), 20000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") syncUp(false); });
  addEventListener("pagehide", () => syncUp(false));

  /* ---------------- 공통 창 ---------------- */
  const inCss = "display:block;width:100%;box-sizing:border-box;height:44px;border:1px solid #ccd;border-radius:12px;padding:0 12px;font:16px sans-serif;margin-bottom:8px;background:#fff;color:#222;";
  const mkBtn = (txt, css, fn) => { const b = el("button", "border:0;border-radius:13px;font:700 14px sans-serif;padding:12px 14px;" + css, txt); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; };
  function modal(titleText, buildBody) {
    const ov = el("div", "position:fixed;inset:0;z-index:520;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-family:sans-serif;padding:10px;box-sizing:border-box;");
    const box = el("div", "width:min(360px,100%);max-height:94vh;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#fff;border-radius:18px;padding:16px;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.5);color:#222;");
    box.appendChild(el("div", "text-align:center;font:800 17px sans-serif;margin-bottom:12px;", titleText));
    ov.appendChild(box);
    const close = () => ov.remove();
    buildBody(box, close);
    document.body.appendChild(ov);
    return { close, box };
  }
  const pwField = (placeholder, autocomplete) => {
    const wrap = el("div", "position:relative;");
    const inp = el("input", inCss + "padding-right:48px;"); inp.type = "password"; inp.placeholder = placeholder; inp.autocomplete = autocomplete;
    const eye = el("button", "position:absolute;right:6px;top:4px;width:36px;height:36px;border:0;background:none;font-size:18px;", "👁"); eye.type = "button"; eye.setAttribute("aria-label", "비밀번호 보기");
    eye.addEventListener("click", () => { inp.type = inp.type === "password" ? "text" : "password"; });
    wrap.append(inp, eye);
    return { wrap, inp };
  };
  const idField = () => {
    const inp = el("input", inCss); inp.type = "text"; inp.placeholder = "아이디 (영문·숫자 4~16자)"; inp.maxLength = 16;
    inp.autocomplete = "username"; inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off"); inp.spellcheck = false;
    inp.addEventListener("input", () => { inp.value = inp.value.replace(/[^a-zA-Z0-9]/g, ""); });
    return inp;
  };
  const msgBox = () => el("div", "min-height:18px;font:600 12.5px sans-serif;color:#e5232d;margin:2px 2px 8px;line-height:1.4;");

  function privacyBox(h) {
    const b = el("div", `max-height:${h}px;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#f4f6fb;border-radius:12px;padding:10px 12px;margin:8px 0;font:12px sans-serif;line-height:1.55;color:#445;`);
    b.appendChild(el("div", "font:800 12.5px sans-serif;margin-bottom:4px;color:#223;", "개인정보 안내"));
    PRIVACY.forEach(([t, d]) => { b.appendChild(el("div", "font:800 12px sans-serif;margin-top:6px;color:#223;", t)); b.appendChild(el("div", "", d)); });
    return b;
  }
  const openPrivacy = () => modal("개인정보 안내", (box, close) => { box.appendChild(privacyBox(340)); box.appendChild(mkBtn("닫기", "display:block;width:100%;background:#eef1f6;color:#223;margin-top:8px;", close)); });

  /* ---------------- 로그인 ---------------- */
  function openLogin() {
    modal("로그인", (box, close) => {
      const id = idField(), pw = pwField("비밀번호", "current-password"), msg = msgBox();
      box.append(id, pw.wrap, msg);
      box.appendChild(el("div", "font:600 11.5px sans-serif;color:#889;margin:0 2px 10px;line-height:1.45;", "로그인하면 이 계정에 저장된 정보(닉네임·꾸미기·티켓 등)로 바뀌어요."));
      const bL = mkBtn("로그인", "display:block;width:100%;background:#4d96ff;color:#fff;", async () => {
        msg.textContent = "";
        const v = id.value.trim().toLowerCase();
        if (!ID_RE.test(v)) { msg.textContent = "아이디는 영문과 숫자 4~16자예요"; return; }
        if (!pw.inp.value) { msg.textContent = "비밀번호를 입력해 주세요"; return; }
        bL.disabled = true; bL.textContent = "확인 중…";
        try {
          await signInWithEmailAndPassword(auth, toEmail(v), pw.inp.value);
          toast("로그인했어요");
          setTimeout(() => location.reload(), 400);
        } catch (e) { bL.disabled = false; bL.textContent = "로그인"; msg.textContent = errText(e); }
      });
      box.appendChild(bL);
      box.appendChild(mkBtn("아이디 만들기", "display:block;width:100%;background:#fff;color:#4d96ff;border:2px solid #4d96ff;margin-top:8px;", () => { close(); openSignup(); }));
      const row = el("div", "display:flex;justify-content:space-between;margin-top:10px;");
      row.append(mkBtn("취소", "background:none;color:#889;padding:6px;font-weight:600;", close), mkBtn("개인정보 안내", "background:none;color:#889;padding:6px;font-weight:600;", openPrivacy));
      box.appendChild(row);
      setTimeout(() => id.focus(), 50);
    });
  }

  /* ---------------- 가입 / 게스트 계정 연결 ---------------- */
  function openSignup() {
    const linking = !!(auth.currentUser && auth.currentUser.isAnonymous);
    modal("아이디 만들기", (box, close) => {
      const id = idField(), pw = pwField(`비밀번호 (${MIN_PW}자 이상)`, "new-password"), pw2 = pwField("비밀번호 확인", "new-password"), msg = msgBox();
      box.append(id, pw.wrap, pw2.wrap);
      const warn = el("div", "background:#fff1f1;border:1px solid #ffc9c9;border-radius:12px;padding:10px 12px;margin:2px 0 4px;font:800 13px sans-serif;color:#d12;line-height:1.45;", "⚠ 비밀번호를 잊으면 되찾을 수 없어요. 꼭 기억해 두세요.");
      box.appendChild(warn);
      box.appendChild(privacyBox(130));
      const lab = el("label", "display:flex;align-items:flex-start;gap:8px;font:600 13px sans-serif;margin:8px 2px;color:#334;line-height:1.4;");
      const ck = el("input", "width:20px;height:20px;flex:none;margin:0;"); ck.type = "checkbox";
      lab.append(ck, el("span", "", "비밀번호를 되찾을 수 없다는 것과 개인정보 안내를 확인했어요"));
      box.append(lab, msg);
      const bS = mkBtn("가입하기", "display:block;width:100%;background:#4d96ff;color:#fff;", async () => {
        msg.textContent = "";
        const v = id.value.trim().toLowerCase();
        if (!ID_RE.test(v)) { msg.textContent = "아이디는 영문과 숫자 4~16자예요"; return; }
        if (RESERVED_IDS.includes(v)) { msg.textContent = "사용할 수 없는 아이디예요"; return; }
        if (pw.inp.value.length < MIN_PW) { msg.textContent = `비밀번호는 ${MIN_PW}자 이상이에요`; return; }
        if (pw.inp.value !== pw2.inp.value) { msg.textContent = "비밀번호가 서로 달라요"; return; }
        if (!ck.checked) { msg.textContent = "안내를 확인하고 체크해 주세요"; return; }
        bS.disabled = true; bS.textContent = "만드는 중…";
        try {
          if (linking) await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(toEmail(v), pw.inp.value));   /* 게스트 아이디에 계정을 붙여요 (기록 유지) */
          else await createUserWithEmailAndPassword(auth, toEmail(v), pw.inp.value);
          await syncUp(true);                                    /* 지금 폰 속 정보를 계정에 올려요 */
          toast("아이디를 만들었어요");
          setTimeout(() => location.reload(), 400);
        } catch (e) { bS.disabled = false; bS.textContent = "가입하기"; msg.textContent = errText(e); }
      });
      box.appendChild(bS);
      box.appendChild(mkBtn("취소", "display:block;width:100%;background:none;color:#889;margin-top:4px;font-weight:600;", close));
      setTimeout(() => id.focus(), 50);
    });
  }

  /* ---------------- 시작 화면 (게스트로 시작 / 로그인) ---------------- */
  if (ctx.needGate()) {
    ctx.markGateShown();
    const gate = el("div", "position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:linear-gradient(160deg,#1b2340,#3b2a63 60%,#5a3a73);color:#fff;font-family:sans-serif;text-align:center;padding:20px;");
    gate.appendChild(el("div", "font-size:44px;", "🎤"));
    gate.appendChild(el("div", "font:800 32px sans-serif;letter-spacing:3px;", "LUCY CONCERT"));
    gate.appendChild(el("div", "font:600 15px sans-serif;opacity:.85;margin-top:-6px;", "온라인 루시 콘서트"));
    const gb = mkBtn("게스트로 시작", "margin-top:14px;width:min(78vw,280px);border-radius:26px;background:#ffd93d;color:#222;font:800 19px sans-serif;padding:15px 0;box-shadow:0 4px 14px rgba(0,0,0,.35);");
    gate.appendChild(gb);
    gate.appendChild(el("div", "width:min(78vw,280px);font:600 12px sans-serif;line-height:1.5;color:#ffd0d0;", "⚠ 게스트는 기록이 저장되지 않아요. 사파리 데이터를 지우거나 다른 기기에서 접속하면 닉네임·꾸미기·티켓이 사라져요."));
    const lb = mkBtn("로그인", "width:min(78vw,280px);border-radius:26px;background:transparent;color:#fff;border:2px solid rgba(255,255,255,.55);font:700 16px sans-serif;padding:11px 0;margin-top:4px;", openLogin);
    gate.appendChild(lb);
    gate.appendChild(el("div", "position:absolute;bottom:16px;left:0;right:0;font:11px sans-serif;opacity:.55;", "비공식 팬 프로젝트"));
    gb.addEventListener("click", () => {
      modal("게스트로 시작할까요?", (box, close) => {
        box.appendChild(el("div", "font:600 14px sans-serif;line-height:1.6;color:#334;margin-bottom:12px;text-align:center;", "게스트로 플레이하면 기록이 서버에 저장되지 않아요.\n이 기기에만 임시로 남고, 사파리 데이터를 지우거나 다른 기기에서 접속하면 사라져요.")).style.whiteSpace = "pre-line";
        box.appendChild(mkBtn("그래도 게스트로 시작", "display:block;width:100%;background:#ffd93d;color:#222;", () => { close(); gate.remove(); ctx.gateDone(); }));
        box.appendChild(mkBtn("로그인하기", "display:block;width:100%;background:#4d96ff;color:#fff;margin-top:8px;", () => { close(); openLogin(); }));
        box.appendChild(mkBtn("취소", "display:block;width:100%;background:none;color:#889;margin-top:4px;font-weight:600;", close));
      });
    });
    document.body.appendChild(gate);
  }

  /* ---------------- 내 정보 맨 아래 ---------------- */
  const foot = el("div", "margin:8px 0 4px;padding:10px 12px;background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.1);");
  (PH.me._body || PH.me).appendChild(foot);
  function renderFoot() {
    foot.textContent = "";
    if (isMember()) {
      foot.appendChild(el("div", "font:700 13px sans-serif;color:#223;margin-bottom:8px;", `로그인됨: ${memberId()}`));
      foot.appendChild(el("div", "font:11.5px sans-serif;color:#667;margin-bottom:8px;line-height:1.45;", "닉네임·꾸미기·티켓 등 폰 속 정보가 계정에 저장돼요."));
      const row = el("div", "display:flex;gap:8px;flex-wrap:wrap;");
      row.append(
        mkBtn("로그아웃", "background:#eef1f6;color:#223;padding:9px 12px;font-size:13px;", async () => { await syncUp(false); try { await signOut(auth); } catch (e) {} location.reload(); }),
        mkBtn("계정 삭제", "background:#ffe3e3;color:#c22;padding:9px 12px;font-size:13px;", openDelete),
        mkBtn("개인정보 안내", "background:none;color:#889;padding:9px 6px;font-size:12px;font-weight:600;", openPrivacy));
      foot.appendChild(row);
    } else {
      foot.appendChild(el("div", "font:700 13px sans-serif;color:#c22;margin-bottom:6px;", "게스트로 플레이 중이에요"));
      foot.appendChild(el("div", "font:11.5px sans-serif;color:#667;margin-bottom:8px;line-height:1.5;", "기록이 서버에 저장되지 않아요. 이 기기에만 임시로 남고, 사파리 데이터를 지우거나 다른 기기에서 접속하면 사라져요."));
      const row = el("div", "display:flex;gap:8px;flex-wrap:wrap;");
      row.append(
        mkBtn("아이디 만들기", "background:#4d96ff;color:#fff;padding:9px 12px;font-size:13px;", openSignup),
        mkBtn("로그인", "background:#eef1f6;color:#223;padding:9px 12px;font-size:13px;", openLogin),
        mkBtn("개인정보 안내", "background:none;color:#889;padding:9px 6px;font-size:12px;font-weight:600;", openPrivacy));
      foot.appendChild(row);
    }
  }
  ctx.ready.then(renderFoot).catch(() => {});
  const boot = document.getElementById("boot"); if (boot) boot.remove();   /* index.html의 처음 로딩 화면은 시작 화면이 뜨면 치워요 */
  PH.me.addEventListener("click", () => {});

  /* ---------------- 계정 삭제 ---------------- */
  function openDelete() {
    modal("계정 삭제", (box, close) => {
      box.appendChild(el("div", "font:600 13.5px sans-serif;line-height:1.6;color:#334;margin-bottom:10px;", "계정과 서버에 저장된 정보(닉네임·꾸미기·티켓 등)가 지워져요. 되돌릴 수 없어요.\n방명록에 쓴 글은 30일 안에 자동으로 사라져요.")).style.whiteSpace = "pre-line";
      const pw = pwField("비밀번호 확인", "current-password"), msg = msgBox();
      box.append(pw.wrap, msg);
      const bD = mkBtn("계정 삭제", "display:block;width:100%;background:#e5484d;color:#fff;", async () => {
        msg.textContent = "";
        if (!pw.inp.value) { msg.textContent = "비밀번호를 입력해 주세요"; return; }
        bD.disabled = true; bD.textContent = "지우는 중…";
        try {
          const u = auth.currentUser, uid = u.uid;
          await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, pw.inp.value));
          try { await remove(ref(db, `users/${uid}`)); } catch (e) {}
          try { await remove(ref(db, `rooms/${ROOM}/players/${uid}`)); } catch (e) {}
          await deleteUser(u);
          toast("계정을 삭제했어요");
          setTimeout(() => location.reload(), 500);
        } catch (e) { bD.disabled = false; bD.textContent = "계정 삭제"; msg.textContent = errText(e); }
      });
      box.append(bD, mkBtn("취소", "display:block;width:100%;background:none;color:#889;margin-top:4px;font-weight:600;", close));
    });
  }
}
