// Lines are [speaker, text]. An empty list skips the scene without an extra tap.
export const episode = {
  title: '루프톱의 첫 골',
  chapter: '스토리 · 첫 경기',
  cover: './art/rooftop.webp', // relative to game/
  targetGoals: 1,
  objective: '첫 골 넣기',
  successTitle: '첫 골 성공!',
  failureTitle: '첫 골에 다시 도전하세요',
  opening: [
    ['라라', '왔네. 해 지기 전에 한 판 할래?'],
    ['쎄미', '좋지. 첫 슛은 내가 쏠게.']
  ],
  firstMiss: {
    secondBounce: ['라라', '거기서 다시!'],
    freeThrow: ['라라', '밖으로 나갔네. 자유투 라인에서 다시!']
  },
  ending: [
    ['라라', '내일도 이 시간에 올 거지?'],
    ['쎄미', '내일은 네 기록도 깰 건데?']
  ]
};
