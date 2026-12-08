// Temporary narrative; each episode is data-driven and reuses the rooftop art.
function stage(chapter,title,targetGoals,objective,mission,defenseDifficulty,opening,ending) {
  return {chapter:'스토리 · '+chapter,title,cover:'./art/rooftop.webp',targetGoals,objective,mission,
    ...(defenseDifficulty?{defenseDifficulty,defenseIntro:'수비 유형과 다음 수비 예고를 확인하세요.'}:{}),
    successTitle:'미션 성공!',failureTitle:'미션에 다시 도전하세요',opening,
    firstMiss:{secondBounce:['라라','다음 슛의 성공 구간을 확인하자.'],freeThrow:['쌔미','자유투 라인에서 다시 시작하자.']},ending};
}
export const fourth=stage('네 번째 경기','리듬을 찾아서',3,'3연속 득점',
  {kind:'streak',target:3,maxAttempts:12},null,
  [['라라','이번엔 세 골을 연속으로 넣어 봐.']],[['쌔미','리듬을 찾았어!']]);
export const fifth=stage('다섯 번째 경기','정확한 한 방',2,'PERFECT 2회',
  {kind:'perfect',target:2,maxAttempts:10},null,
  [['쌔미','성공 구간의 정중앙을 노려 보자.']],[['라라','정확한 슛이었어.']]);
export const sixth=stage('여섯 번째 경기','루프톱 챌린지',4,'수비벽 공략 4회',
  {kind:'counter',target:4,maxAttempts:12},'challenge',
  [['라라','높은 벽부터 복합 벽까지. 배운 기술을 활용해 봐.']],[['쌔미','오늘의 도전 완료!']]);
