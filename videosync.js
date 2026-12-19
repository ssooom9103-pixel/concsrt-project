/* ============================================================
   videosync.js — 영상 싱크 맞추기 (처음부터 새로 짠 버전)

   목표: 여러 사람이 같은 순간에 같은 장면을 봐요.
   기준은 하나: 서버 시계. "곡이 시작된 시각(startAt)" 으로 지금 나와야 할 위치를 모두가 똑같이 계산해요.
   → 먼저 온 사람도, 나중에 온 사람도 같은 시계를 따라가니까 같은 장면이 돼요.

   동작 (1초마다 tick):
   1) 곡이 바뀌었으면 → 영상을 한 번만 새로 불러와요 (불러올 때 "지금 위치"에서 시작)
   2) 광고 중이면 → 아무것도 안 해요 (광고가 끝나면 아래 3~4번으로 따라잡아요)
   3) 재생 중이 아니면 → 지금 위치로 옮기고 재생
   4) 재생 중이면 어긋난 정도(drift)를 봐요
        · 0.4초 이내       → 그대로 (정상)
        · 0.4 ~ 2.5초      → 위치를 옮기지 않고 재생 속도를 살짝 바꿔서(1.25배 / 0.75배) 조용히 따라잡아요
        · 2.5초 넘게 차이  → 위치를 옮겨요 (5초에 한 번까지만)
   5) 위치를 옮기면 유튜브가 자료를 받는 동안 멈춰서 그만큼 뒤처지는데,
      그 늦는 정도를 기기마다 스스로 배워서(lead) 다음번엔 그만큼 앞으로 가서 옮겨요.
   ============================================================ */
export function createSync(opt) {
  /* opt: {
       getPlayer()        → YT.Player (없으면 null)
       now()              → 서버 시계 (ms)
       getTarget()        → { key, id, startAt(ms), a(초), loop(true/false), dur(초, 0=모름), top(초, 끝 위치) } 또는 null
       isAd()             → 지금 광고가 나오는지
       isPaused()         → 동기화를 쉬어야 하는지 (영상 끔, 화면조작 중, 게임 밖 등)
       onLog(text)        → 디버그 기록 (선택)
     } */
  const S = { lead: 0.7, lastSeek: -1e9, loadedKey: null, learn: false, rate: 1, last: "-", loadedAt: -1e9 };
  const log = (t) => { S.last = t; try { opt.onLog && opt.onLog(t); } catch (e) {} };
  const TOL_SEEK = 2, SEEK_GAP = 3000;          /* 배속은 쓰지 않아요: 1.5초 넘게 어긋나면 위치만 옮겨요 */

  function pos() {                                       /* 지금 나와야 할 위치(초). 모르면 null */
    const T = opt.getTarget(); if (!T) return null;
    const sec = T.a + (opt.now() - T.startAt) / 1000;
    if (T.loop) { if (!T.dur) return sec; return ((sec % T.dur) + T.dur) % T.dur; }   /* 길이를 아직 모르면 반복 없이 흐른 시간 그대로 */
    const top = T.top || Infinity;
    return Math.max(T.a, Math.min(sec, top - 0.3));
  }
  const setRate = (P, r) => { if (S.rate === r) return; S.rate = r; try { P.setPlaybackRate(r); } catch (e) {} };
  function seek(P, p, why) {
    S.lastSeek = opt.now();
    setRate(P, 1);
    try { P.seekTo(p + S.lead, true); P.playVideo(); } catch (e) {}
    log(`${why}: ${p.toFixed(1)}s로 이동 (앞당김 ${S.lead.toFixed(1)})`);
  }
  function load(P, T) {
    S.loadedKey = T.key; S.lastSeek = opt.now(); S.fresh = true; S.rate = 1; S.loadedAt = opt.now();
    const p = pos();
    try { P.loadVideoById({ videoId: T.id, startSeconds: Math.max(0, (p == null ? T.a : p) + S.lead) }); } catch (e) {}
    log(`영상 불러옴: ${(p == null ? T.a : p).toFixed(1)}s부터`);
  }

  function tick(force) {
    const P = opt.getPlayer(); if (!P || opt.isPaused()) return;
    const T = opt.getTarget(); if (!T) return;
    if (S.loadedKey !== T.key) { load(P, T); return; }
    if (opt.isAd()) { log("광고 중 (기다려요)"); return; }
    let st; try { st = P.getPlayerState(); } catch (e) { return; }
    const p = pos();
    const now = opt.now();
    if (p == null) { if (st !== 1 && st !== 3) { try { P.playVideo(); } catch (e) {} } return; }   /* 길이를 몰라서 위치 계산 불가 → 일단 재생 */
    if (force) { seek(P, p, "바로 맞춤"); return; }
    if (st === 3) return;                                 /* 불러오는 중 */
    if (st !== 1) { if (now - S.lastSeek > 2000) seek(P, p, "재생 시작"); return; }
    let ct; try { ct = P.getCurrentTime(); } catch (e) { return; }
    const d = ct - p;                                     /* 음수 = 내가 늦음 */
    if (S.learn && now - S.lastSeek > 2500) {             /* 옮긴 직후 얼마나 늦었는지 배워요 */
      S.learn = false;
      if (Math.abs(d) > 0.4 && Math.abs(d) < 8) { S.lead = Math.max(0, Math.min(8, S.lead - d * 0.85)); log(`앞당김 조정 → ${S.lead.toFixed(1)}`); }
    }
    const ad = Math.abs(d);
    if (S.fresh) { S.fresh = false; if (ad > 1) { seek(P, p, "처음 재생 위치 바로잡기"); return; } }   /* 불러온 뒤 처음 재생될 때(광고 직후 포함) 엉뚱한 위치(예: 처음)면 기다리지 않고 바로 옮겨요 */
    setRate(P, 1);
    if (ad > TOL_SEEK && now - S.lastSeek > SEEK_GAP) seek(P, p, `차이 ${d.toFixed(1)}s`);
  }
  return {
    tick: () => tick(false),
    force: () => tick(true),                              /* 지금 당장 맞추기 (버튼, 곡 변경 등) */
    pos, state: () => S,
    loadedKey: () => S.loadedKey,
    reset: () => { S.loadedKey = null; },
  };
}
