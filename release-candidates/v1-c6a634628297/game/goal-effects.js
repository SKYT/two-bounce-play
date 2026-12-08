// Goal count selects motion and color independently. Pure presentation: never changes scoring.
/** @type {Array<[string, string, number, string[]]>} */
export const goalEffects = [
  ['fire','불꽃',380,['#b73325','#ff8315','#fff0a4']],
  ['lightning','번개',270,['#7455e9','#66daff','#f5fcff']],
  ['mist','안개',680,['#427384','#5fb69e','#cbffe6']],
  ['water','물',470,['#1958ab','#1cb7f4','#dbfaff']],
  ['ice','얼음',500,['#267ab4','#6ad1e9','#ebfbff']],
  ['wind','바람',490,['#389583','#84d4c6','#f0ffe7']],
  ['earth','대지',510,['#694129','#cc833d','#ffd181']],
  ['forest','숲',580,['#256647','#70bb43','#e0fa7c']],
  ['shadow','그림자',460,['#32205f','#8750b8','#edbeff']],
  ['star','별빛',640,['#ac6527','#ffc843','#fff6cb']]
];
/** @type {Array<[string, string[]|null]>} */
export const goalPalettes = [
  ['기본',null],['네온',['#ed169e','#1cdafa','#e5ff65']],
  ['오로라',['#8053cb','#3fe1cf','#ffc5e9']],['노을',['#812048','#ff6880','#ffcb95']],
  ['극지',['#2e5aa9','#8acbff','#f0f7ff']],['용암',['#992332','#ff5521','#ffcf49']],
  ['에메랄드',['#167452','#4be39b','#ecfa85']],['심해',['#263dcc','#29b8d8','#eaf9ec']],
  ['우주',['#6333ce','#e751c7','#fff2ff']],['황금',['#ac6c1d','#ffbd24','#fff3bc']]
];
export function goalEffect(goals) {
  if (!Number.isSafeInteger(goals)||goals<10)return null;
  const index=Math.floor(goals/10)-1;
  const round=Math.floor(index/goalEffects.length);
  const [id,label,duration,base]=goalEffects[index%goalEffects.length];
  const [palette,alternate]=goalPalettes[round%goalPalettes.length];
  return {id,label,duration,round,palette,colors:alternate??base};
}
export const goalMilestone = goals => Number.isSafeInteger(goals)&&goals>=10&&goals%10===0;
export const nextGoalMilestone = goals => Math.max(10,(Math.floor(goals/10)+1)*10);
