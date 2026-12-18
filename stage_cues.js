/* stage_cues.js — 영상별 무대 연출표
   영상 주소의 v= 뒤 글자(영상 ID)마다 시간표를 적어요. 시간은 "분:초" 로 적어요.
   한 줄에 아래 항목을 원하는 것만 적으면 돼요:
     ceil     : 📍 천장 핀조명(천장에서 내려오는 빛줄기) → "warm" "off"(끄기) "calm" "pink" "blue" "green" "purple" "gold" "red" "white" "rainbow" "sweep" "fan" "strobe"
                (세부 조절: { preset: "pink", opacity: 0.3, speed: 1, swing: 0.4, tilt: 0.5, count: 6, color: 0xffb7d1 })
                (예전 이름 pin: / lights: 도 ceil: 과 같은 뜻으로 그대로 써져요)
     floor    : 🔦 바닥 핀조명(무대 바닥에서 위쪽·객석쪽으로 비추는 빛줄기, 기본은 꺼져 있어요)
                "off" / 색 이름 "pink" "blue" … (위쪽과 객석쪽을 번갈아) / { preset: "pink", aim: "up" } 위쪽만 / { preset: "gold", aim: "crowd" } 객석쪽만
                (aim: "up" 위쪽, "crowd" 객석쪽, "both" 번갈아. opacity, speed, swing, color, count 도 세부 조절 가능)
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
