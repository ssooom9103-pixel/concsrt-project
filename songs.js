/* songs.js — 예약할 수 있는 노래 목록
   유튜브 주소가 https://www.youtube.com/watch?v=ABCDEFGHIJK 라면 영상 ID는 v= 뒤의 ABCDEFGHIJK (11글자) 예요.
   주소가 https://youtu.be/ABCDEFGHIJK 모양이면 youtu.be/ 뒤의 글자예요.
   한 줄이 한 곡이고, 아래처럼 { id: "영상ID", title: "곡 제목", artist: "가수/설명" } 을 계속 추가하면 돼요. */
export const SONGS = [
  { id: "CHLcfBuO9i8", title: "곡 1", artist: "" },
  { id: "_V1JxycIjzE", title: "곡 2", artist: "" },
  { id: "P7WuNFVA9D0", title: "곡 3", artist: "" },
  { id: "v8UP_9KCysg", title: "곡 4", artist: "" },
  // { id: "영상ID", title: "곡 제목", artist: "가수" },
];

/* 예약 규칙 */
export const RULES = {
  maxPerPerson: 2,      // 한 사람이 동시에 대기열에 올릴 수 있는 곡 수
  freeIfOnlineAtMost: 3 // 접속자가 이 인원 이하일 때는 연속 예약 제한을 풀어요
};
