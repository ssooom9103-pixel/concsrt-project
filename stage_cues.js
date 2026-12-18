/* stage_cues.js — 영상별 무대 연출표
   영상 주소의 v= 뒤 글자(영상 ID)마다 시간표를 적어요. 시간은 "분:초" 로 적어요.
   한 줄에 아래 항목을 원하는 것만 적으면 돼요:
     lights   : 조명 이름표 → "warm" "off" "calm" "pink" "blue" "green" "purple" "gold" "rainbow" "sweep" "fan" "strobe"
                (세부 조절: { preset: "pink", opacity: 0.3, speed: 1, swing: 0.4, tilt: 0.5, count: 6, color: 0xffb7d1 })
     fog      : 연기 0(없음) ~ 1(진하게)   — 다음에 바꿀 때까지 유지돼요
     confetti : "burst"(한 번 터뜨리기) / 2(크게 터뜨리기) / "rain"(꽃잎 비 시작) / "stop"(비 멈춤)
     fireworks: 1, 3 (발 수) / "finale"(마무리 연발) / { n: 3, color: 0xff9bb5 }
   조명·연기·꽃잎비는 다음 줄이 나올 때까지 계속 유지되고, 터뜨리기·불꽃은 그 순간에만 나와요.
   ★ 운영자 계정으로 들어가면 왼쪽 위 "🎛 연출" 버튼에서 직접 눌러 보고, 시간 기록을 켜면 아래 줄을 자동으로 적어 줘요. */

export const CUES = {
  /* 지금 테스트 영상 (예시예요. 실제 노래 영상을 넣으면 이 ID를 바꿔 주세요) */
  "2-P-NIiLiQc": [
    { at: "0:00", lights: "calm", fog: 0.3 },
    { at: "0:20", lights: "warm" },
    { at: "0:40", lights: "pink", confetti: "burst" },
    { at: "1:00", lights: "rainbow", fog: 0.6, confetti: "rain" },
    { at: "1:30", lights: "strobe", fireworks: 3 },
    { at: "1:45", lights: "gold", confetti: "stop", fireworks: "finale" },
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
