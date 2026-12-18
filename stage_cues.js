/* stage_cues.js — 영상별 무대 연출표
   영상 주소의 v= 뒤 글자(영상 ID)마다 시간표를 적어요. 시간은 "분:초" 로 적어요.
   한 줄에 아래 항목을 원하는 것만 적으면 돼요:
     lights   : 조명 이름표 → "warm" "off" "calm" "pink" "blue" "green" "purple" "gold" "rainbow" "sweep" "fan" "strobe"
                (세부 조절: { preset: "pink", opacity: 0.3, speed: 1, swing: 0.4, tilt: 0.5, count: 6, color: 0xffb7d1 })
     confetti : 알록달록 콘페티 — "burst"(한 번 터뜨리기) / 2(크게 터뜨리기) / "rain"(비 시작) / "stop"(비 멈춤)
     petals   : 🌸 분홍 벚꽃잎 — confetti 와 같은 방법 ("burst" / 2 / "rain" / "stop")
     fireworks: 불꽃놀이 (무대 위쪽·양옆 하늘에서 터져요)
                1, 3 (발 수, 색은 랜덤) / "finale"(마무리 연발)
                { n: 3, color: 0xff9bb5 } (색 지정) / { n: 5, color: [0xff9bb5, 0xffd36e] } (여러 색 중 랜덤)
                where: "left" / "right" / "top" 또는 ["left", "top"] (여러 곳 중 랜덤, 안 적으면 아무 곳)
                예) { n: 4, color: [0xff7fa8, 0xffc233], where: ["left", "right"] }
     fog      : 🌫 바닥에 깔리는 안개 — "thin"(은은) / "on"(보통) / "thick"(짙게) / "off"(걷기). 천천히 퍼지고 천천히 사라져요
   조명과 꽃잎·콘페티 "비"는 다음 줄이 나올 때까지 계속 유지되고, 터뜨리기·불꽃은 그 순간에만 나와요.
   ★ 운영자 계정으로 들어가면 왼쪽 위 "🎛 연출" 버튼에서 직접 눌러 보고, 시간 기록을 켜면 아래 줄을 자동으로 적어 줘요. */

export const CUES = {
  /* 지금 테스트 영상 (예시예요. 실제 노래 영상을 넣으면 이 ID를 바꿔 주세요) */
  "2-P-NIiLiQc": [
    { at: "0:00", lights: "calm" },
    { at: "0:20", lights: "warm", fog: "thin" },
    { at: "0:40", lights: "pink", confetti: "burst", petals: "burst" },
    { at: "1:00", lights: "rainbow", petals: "rain" },
    { at: "1:30", lights: "strobe", fireworks: { n: 3, color: 0xff9bb5 } },
    { at: "1:45", lights: "gold", petals: "stop", fog: "off", fireworks: "finale" },
  ],

  /* 새 영상은 이렇게 추가해요
  "영상ID": [
    { at: "0:00", lights: "blue" },
    { at: "0:50", lights: "sweep", confetti: "burst" },
  ],
  */
};

/* 연출표가 없는 영상에서 쓰는 기본 연출 */
export const DEFAULT_CUES = [{ at: "0:00", lights: "warm" }];
