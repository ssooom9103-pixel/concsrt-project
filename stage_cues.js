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
                (세부: { zones: [1, 4], size: 2, shapes: ["star", "heart"], colors: [0xff5f8f, 0xffd75e] } — 모양: "square"(네모) "rect"(직사각) "circle"(동그라미) "star"(별) "heart"(하트) "triangle"(삼각형) "ribbon"(리본), 안 적으면 직사각·동그라미·별 / colors 를 안 적으면 파스텔)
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
  /* INTRO + 다시! (9:26) */
  "CHLcfBuO9i8": [
    { at: "0:00", ceil: { opacity: 0.13, bright: 0.15, wmul: 3, lenmul: 1, fan: true, mask: [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0], tiltDeg: 0, spread: -0.4, speed: 0, swing: 0, color: 0x59aafb }, lamp: "off", floor: "off", bg: { dim: 1, bgColor: 0x0f0f0f, bgAmt: 0.7 } },
    { at: "1:00", ceil: { opacity: 0.38, bright: 0.1, wmul: 0.7, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1], tiltDeg: 30, spread: -0.38, speed: 0.35, swing: 0.03, color: 0x5239a8 }, lamp: { color: 0x5239a8, bright: 1 }, floor: { color: 0x5239a8, opacity: 0.21, bright: 0.3, wmul: 1.45, lenmul: 0.55, tiltDeg: 24, spread: 0, mask: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], speed: 0.5, swing: 0.1 }, bg: { dim: 0.76, bgColor: 0x5239a8, bgAmt: 0.89 } },
    { at: "1:45", ceil: { opacity: 0.24, bright: 0.8, wmul: 0.65, lenmul: 0.65, fan: true, mask: [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1], tiltDeg: 32, spread: 0, speed: 0.5, swing: 0.08, color: 0x83c0fc }, lamp: { color: 0x83c0fc, bright: 1 }, floor: { color: 0x2f94fa, opacity: 0.3, bright: 1.35, wmul: 0.8, lenmul: 0.55, tiltDeg: 71, spread: 0, mask: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], speed: 0.5, swing: 0.1 }, bg: { dim: 0.47, bgColor: 0x5239a8, bgAmt: 0.7 } },
    { at: "2:48", ceil: { opacity: 0.11, bright: 0, wmul: 0.7, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], tiltDeg: 7, spread: 0, speed: 0.5, swing: 0.08, color: 0xfb59fb }, lamp: { color: 0xfdadfd, bright: 1 }, floor: { color: 0xfc83fc, opacity: 0.1, bright: 0.25, wmul: 0.95, lenmul: 0.55, tiltDeg: 22, spread: -0.16, mask: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], speed: 0, swing: 0.05 }, bg: { dim: 0.1, bgColor: 0xfdadfd, bgAmt: 0.77 } },
    { at: "3:23", ceil: { opacity: 0.11, bright: 1.05, wmul: 0.95, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1], tiltDeg: 7, spread: 0, speed: 0, swing: 0, color: 0xfff1a8, strobe: 1 }, lamp: { color: 0xfbaa59, bright: 1 }, floor: { color: 0xfff1a8, opacity: 0.16, bright: 0.9, wmul: 0.55, lenmul: 0.65, tiltDeg: 22, spread: -0.16, mask: [1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1], speed: 0, swing: 0, strobe: 1 }, bg: { dim: 0, bgColor: 0xfcc083, bgAmt: 0.7 } },
    { at: "3:32", ceil: { opacity: 0.17, bright: 1, wmul: 1, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1], tiltDeg: 7, spread: 0, speed: 0, swing: 0, color: 0xadd5fd, strobe: 0.5 }, lamp: { color: 0xadd5fd, bright: 1 }, floor: { color: 0xadd5fd, opacity: 0.16, bright: 0.9, wmul: 0.55, lenmul: 0.65, tiltDeg: 22, spread: -0.16, mask: [1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1], speed: 0, swing: 0, strobe: 1 }, bg: { dim: 0, bgColor: 0xadadfd, bgAmt: 0.97 } },
    { at: "3:55.5", ceil: { opacity: 0.5, bright: 0, wmul: 3, lenmul: 1, fan: true, mask: [0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], tiltDeg: 36, spread: -0.38, speed: 0, swing: 0, color: 0x067ff8 }, lamp: "off", floor: { color: 0x0454a4, opacity: 0.29, bright: 0, wmul: 3, lenmul: 0.65, tiltDeg: 67, spread: -0.16, mask: [0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0], speed: 0, swing: 0 }, bg: { dim: 0.54, bgColor: 0x0f0f0f, bgAmt: 0.9 } },
    { at: "3:59", ceil: { opacity: 0.24, bright: 1, wmul: 0.55, lenmul: 0.7, fan: true, mask: [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1], tiltDeg: 29, spread: 0, speed: 0, swing: 0, color: 0x0606f8 }, lamp: { color: 0x0606f8, bright: 1 }, floor: { color: 0x0606f8, opacity: 0.42, bright: 0.35, wmul: 0.8, lenmul: 0.65, tiltDeg: 67, spread: -0.16, mask: [1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1], speed: 0, swing: 0 }, bg: { dim: 0, bgColor: 0x59aafb, bgAmt: 0.7 } },
    { at: "5:29", ceil: { opacity: 0.2, bright: 1.25, wmul: 0.6, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], tiltDeg: 18, spread: -0.36, speed: 0.1, swing: 0.12, color: 0xfafafa, strobe: 6 }, lamp: "off", floor: { color: 0x0606f8, opacity: 0.02, bright: 0.35, wmul: 0.8, lenmul: 0.65, tiltDeg: 67, spread: -0.16, mask: [1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1], speed: 0, swing: 0 }, bg: { dim: 1, bgColor: 0x0f0f0f, bgAmt: 1 } },
    { at: "5:41", fire: { dur: 1.5 } },
    { at: "5:41", ceil: { opacity: 0.19, bright: 0.85, wmul: 1.3, lenmul: 1, fan: true, mask: [1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1], tiltDeg: 14, spread: -0.12, speed: 0.75, swing: 0.09, color: 0x59aafb }, lamp: { color: 0x59aafb, bright: 1 }, floor: "off", bg: { dim: 0, bgColor: 0xd7ebfe, bgAmt: 0.32 } },
    { at: "8:01", ceil: { opacity: 0.16, bright: 1, wmul: 1, lenmul: 0.65, fan: true, mask: [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0], tiltDeg: 74, spread: 0.6, speed: 0.5, swing: 0.08, color: 0x2f2ffa }, lamp: { color: 0x2f2ffa, bright: 1 }, floor: { color: 0x2f2ffa, opacity: 0.34, bright: 0.35, wmul: 0.8, lenmul: 0.65, tiltDeg: 80, spread: -0.16, mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], speed: 0, swing: 0 }, bg: { dim: 0.47, bgColor: 0xd7d7fe, bgAmt: 0.7 } },
    { at: "8:20", ceil: { opacity: 0.25, bright: 0, wmul: 1, lenmul: 0.95, fan: true, mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], tiltDeg: 63, spread: 0.2, speed: 0.5, swing: 0.08, color: 0x8383fc }, lamp: { color: 0xcc3754, bright: 1 }, floor: { color: 0xcc3754, opacity: 0.02, bright: 0.35, wmul: 0.8, lenmul: 0.65, tiltDeg: 80, spread: -0.16, mask: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], speed: 0, swing: 0 }, bg: { dim: 0, bgColor: 0xcc3754, bgAmt: 0.28 } },
    { at: "8:41.9", confetti: { zones: [1, 2], shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "8:44", confetti: { zones: [3, 4], shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "8:45.9", confetti: { zones: 1, shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "8:46.5", confetti: { zones: 2, shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "8:47", confetti: { zones: 3, shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "8:47.5", confetti: { zones: 4, shapes: ["star"], colors: [0xffd75e, 0xffe9a3, 0xffc233, 0xfff1a8], size: 1.6 } },
    { at: "9:20", ceil: "off", lamp: { color: null, bright: 1 }, floor: "off", bg: { dim: 0.78, bgColor: 0x292929, bgAmt: 0.89 } },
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
