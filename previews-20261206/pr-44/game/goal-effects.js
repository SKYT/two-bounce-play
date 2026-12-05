// Presentation-only presets built from the existing hoop rings and particles.
export const goalEffects = [
  {label:'민트 펄스',color:'#78f4c0',rings:1,dots:8,shape:'ring'},
  {label:'스카이 더블',color:'#81ddff',rings:2,dots:8,shape:'ring'},
  {label:'바이올렛 스파크',color:'#c5a1ff',rings:1,dots:16,shape:'ray'},
  {label:'코랄 웨이브',color:'#ff9381',rings:2,dots:10,shape:'arc'},
  {label:'앰버 크라운',color:'#ffcc61',rings:1,dots:12,shape:'crown'},
  {label:'아쿠아 스플래시',color:'#62e7e9',rings:2,dots:14,shape:'ray'},
  {label:'로즈 트윈',color:'#ff9dca',rings:2,dots:16,shape:'crown'},
  {label:'인디고 오빗',color:'#a6abff',rings:3,dots:12,shape:'arc'},
  {label:'선셋 플레어',color:'#ffb573',rings:2,dots:20,shape:'ray'},
  {label:'골든 피날레',color:'#ffe58b',rings:3,dots:20,shape:'crown'}
];
export function goalEffect(goals) {
  return goalEffects[Math.min(9,Math.floor(goals/10)-1)] ?? null;
}
export function goalMilestone(goals) {
  return Number.isInteger(goals) && goals>=10 && goals<=100 && goals%10===0;
}
export function nextGoalMilestone(goals) {
  return goals>=100 ? null : (Math.floor(goals/10)+1)*10;
}
