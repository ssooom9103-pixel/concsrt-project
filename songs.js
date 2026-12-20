/* songs.js — 예약할 수 있는 노래 목록
   유튜브 주소가 https://www.youtube.com/watch?v=ABCDEFGHIJK 라면 영상 ID는 v= 뒤의 ABCDEFGHIJK (11글자) 예요.
   주소가 https://youtu.be/ABCDEFGHIJK 모양이면 youtu.be/ 뒤의 글자예요.

   ★ dur: "분:초" = 영상 전체 길이예요. 꼭 적어 주세요 (싱크와 곡 끝 판단에 써요). 유튜브 영상 아래에 보이는 길이를 그대로 적으면 돼요.

   ■ 영상 하나 = 한 줄 (폰 목록에는 영상 제목이 나와요)
     { id: "영상ID", title: "영상 제목", artist: "가수/설명" },
     → 영상 전체가 한 곡이에요. 누르면 바로 예약돼요.

   ■ 영상 안에 곡이 여러 개면 tracks 를 적어요 (영상 제목을 누르면 곡 목록이 펼쳐져요)
     { id: "영상ID", title: "영상 제목", tracks: [
         { title: "첫 곡 제목", start: "0:00", end: "3:40" },
         { title: "두번째 곡 제목", start: "3:40", end: "7:10" },
       ] },
     → 곡마다 따로 예약할 수 있고, 예약한 곡의 start~end 구간만 재생돼요.
     (start 와 end 는 "분:초". end 를 안 적으면 영상 끝까지)
     연출표(stage_cues.js)의 시간은 곡 기준이 아니라 "영상 전체 시간" 기준이에요. */
export const SONGS = [
  /* 플레이리스트: [2026 ISLAND ENCORE]
     dur 는 "분:초" (모르면 지워도 돼요). tracks 는 영상 안의 곡별 구간이에요 — 시작/끝 시간을 알려 주시면 채울게요. */
  { id: "CHLcfBuO9i8", dur: "9:26", title: "INTRO + 다시!", artist: "2026 ISLAND ENCORE" },   /* 구간 시간을 알려 주시면 tracks 를 넣을게요 */
  { id: "_V1JxycIjzE", dur: "3:44", title: "아마 괜찮을 너에게", artist: "2026 ISLAND ENCORE" },
  { id: "P7WuNFVA9D0", dur: "12:14", title: "INTRO + I Got U + 조깅 + knowhow", artist: "2026 ISLAND ENCORE", tracks: [
      { title: "I Got U", start: "0:00", end: "4:20" },
      { title: "조깅", start: "4:20", end: "7:31" },
      { title: "knowhow", start: "7:31", end: "12:14" },
    ] },
  { id: "v8UP_9KCysg", dur: "10:31", title: "INTRO + 바쁘거든 + Magic", artist: "2026 ISLAND ENCORE", tracks: [
      { title: "바쁘거든", start: "0:00", end: "4:50" },
      { title: "Magic", start: "4:50", end: "10:31" },
    ] },
  { id: "Tqp6BDUWGBU", dur: "2:55", title: "동문서답", artist: "2026 ISLAND ENCORE" },
];

/* 예약 규칙 */
export const RULES = {
  maxPerPerson: 2,      // 한 사람이 동시에 대기열에 올릴 수 있는 곡 수
  freeIfOnlineAtMost: 3 // 접속자가 이 인원 이하일 때는 연속 예약 제한을 풀어요
};
