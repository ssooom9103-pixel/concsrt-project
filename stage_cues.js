/* stage_cues.js — 영상별 무대 연출표
   영상 주소의 v= 뒤 글자(영상 ID)마다 시간표를 적어요. 시간은 "분:초" 로 적어요.
   한 줄에 아래 항목을 원하는 것만 적으면 돼요:
     ceil     : 📍 천장 핀조명(천장에서 내려오는 빛줄기) → "warm" "off"(끄기) "calm" "pink" "blue" "green" "purple" "gold" "red" "white" "rainbow" "sweep" "fan" "strobe"
                (세부 조절: { preset: "pink", opacity: 0.3, speed: 1, swing: 0.4, tilt: 0.5, count: 6, color: 0xffb7d1 })
                (예전 이름 pin: / lights: 도 ceil: 과 같은 뜻으로 그대로 써져요)
                (직접 조절: { color: 0xff66aa, opacity: 0.3(투명도), bright: 1.5(밝기 0~2.5), wmul: 1.5(굵기 배율), lenmul: 0.8(길이 배율), count: 8,
                  tiltDeg: 40(각도 0=바로 아래 ~ 80=객석쪽 수평), spread: 0.2(벌림), speed: 1, swing: 0.2, strobe: 4, rainbow: true,
                  sweep: { from: 70, to: 0, dur: 20, mode: "once" }  ← 각도가 70°에서 0°로 20초 동안 천천히 움직여요 (mode: "once" 한 번 / "pingpong" 왕복 / "loop" 반복) })
                (자리별 켜고 끄기: mask: [1,1,0,1,1,1,1,1,1,0,1,1]  ← 왼쪽부터 12자리, 1=켜짐 0=꺼짐 / fan: true 가운데 곧게·양끝 펼침, false 엇갈려 움직임)
     lamp     : 🏮 천장 조명기구(렌즈) → "off"(끄기) / "on"(원래 색) / 0xff66aa (색) / [0xff66aa, 0x66aaff] (번갈아) / { on: true, color: 0xff66aa, bright: 1 }
     floor    : 🔦 바닥 핀조명(무대 바닥에서 올라오는 빛줄기, 기본은 꺼져 있어요) — 천장 핀조명(ceil)과 똑같은 항목으로 조절해요
                "off" / 색 이름 "pink" "blue" … / { color: 0xff66aa, opacity: 0.3, bright: 1.5, wmul: 1, lenmul: 0.5, tiltDeg: 0(0=바로 위 ~ 80=객석쪽 수평),
                  spread: 0, speed: 0.5, swing: 0.1, mask: [1,0,1,…14자리], sweep: { from: 0, to: 70, dur: 20, mode: "once" } }
                (예전 aim: "up" / "crowd" 표기도 그대로 써져요)
     bg       : 🌈 배경조명(무대 전체의 밝기·색감) → "normal" "dim"(조금 어둡게) "dark"(많이 어둡게) "blackout"(깜깜) "pink" "red" "gold" "green" "blue" "purple"
                (세부 조절: { dim: 0.4, bgColor: 0xff9cc0, bgAmt: 0.6 }  dim 0=밝음 ~ 1=깜깜, bgAmt 0=색 없음 ~ 1=진하게)
     confetti : 알록달록 콘페티 — 무대 바닥 구역에서 객석쪽으로 쏴요. "burst"(전체 구역) / 2(크게) / "rain"(비 시작) / "stop"(비 멈춤)
                구역을 정하려면 { zones: 1 } / { zones: [1, 4] } / { zones: [2, 3], size: 2 }   (구역 1=왼쪽 끝 … 4=오른쪽 끝, 객석에서 무대를 볼 때 기준)
     fire     : 🔥 무대 바닥에서 불이 올라와요 (구역 1~4) — 2 (2번 구역) / [1, 4] / "all" / { zones: [2, 3], dur: 4, size: 1.5 } / "stop"
                (dur = 몇 초 동안 올라올지(기본 2.5초), size = 크기(기본 1))
     petals   : 🌸 분홍 벚꽃잎 — confetti 와 같은 방법 ("burst" / 2 / "rain" / "stop")
     fireworks: 불꽃놀이 (무대 위쪽·양옆 하늘에서 터져요)
                1, 3 (발 수, 색은 랜덤) / "finale"(마무리 연발)
                { n: 3, color: 0xff9bb5 } (색 지정) / { n: 5, color: [0xff9bb5, 0xffd36e] } (여러 색 중 랜덤)
                where: "left" / "right" / "top" 또는 ["left", "top"] (여러 곳 중 랜덤, 안 적으면 아무 곳)
                예) { n: 4, color: [0xff7fa8, 0xffc233], where: ["left", "right"] }
   조명과 꽃잎·콘페티 "비"는 다음 줄이 나올 때까지 계속 유지되고, 터뜨리기·불꽃은 그 순간에만 나와요.
   ★ 운영자 계정으로 들어가면 왼쪽 위 "🎛 연출" 버튼에서 직접 눌러 보고, 시간 기록을 켜면 아래 줄을 자동으로 적어 줘요. */

export const CUES = {
  /* 곡 1 영상 (예시예요. 실제 연출에 맞게 고쳐 주세요) */
  "CHLcfBuO9i8": [
    { at: "0:00", ceil: "calm" },
    { at: "0:20", ceil: "warm" },
    { at: "0:40", ceil: "pink", bg: "pink", floor: { preset: "pink", aim: "crowd" }, confetti: { zones: [1, 4] }, petals: "burst" },
    { at: "1:00", ceil: "rainbow", bg: "normal", floor: "off", petals: "rain" },
    { at: "1:30", ceil: "strobe", fire: { zones: [2, 3], dur: 3 }, fireworks: { n: 3, color: 0xff9bb5 } },
    { at: "1:45", ceil: "gold", fire: "all", petals: "stop", fireworks: "finale" },
  ],

  /* 새 영상은 이렇게 추가해요
  "영상ID": [
    { at: "0:00", ceil: "blue", bg: "dim" },
    { at: "0:50", ceil: "sweep", bg: "normal", confetti: "burst" },
  ],
  */
};

/* 연출표가 없는 영상에서 쓰는 기본 연출 */
export const DEFAULT_CUES = [{ at: "0:00", pin: "warm" }];
