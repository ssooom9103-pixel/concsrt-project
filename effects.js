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
  { id: "fLzOw2Lv7LM", title: "테스트 1", artist: "" },      /* dur: "분:초" 를 알면 꼭 적어 주세요 (예: dur: "3:20", ) */
  { id: "jOCUudqfW5g", title: "테스트 2", artist: "" },
  { id: "CHLcfBuO9i8", dur: "9:26", title: "곡 1", artist: "", tracks: [
      { title: "곡 1-1 (임시)", start: "0:00", end: "1:00" },
      { title: "곡 1-2 (임시)", start: "1:00", end: "2:00" },
    ] },
  { id: "_V1JxycIjzE", dur: "3:44", title: "곡 2", artist: "" },
  { id: "P7WuNFVA9D0", dur: "12:14", title: "곡 3", artist: "" },
  { id: "v8UP_9KCysg", dur: "10:31", title: "곡 4", artist: "" },
];

/* 예약 규칙 */
export const RULES = {
  maxPerPerson: 2,      // 한 사람이 동시에 대기열에 올릴 수 있는 곡 수
  freeIfOnlineAtMost: 3 // 접속자가 이 인원 이하일 때는 연속 예약 제한을 풀어요
};
