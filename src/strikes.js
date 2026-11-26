// Seconds in the authored Blender actions. Chain opens after the last damage sample.
export const STRIKES = {
 sword:[
  {clip:'CutA',time:.48,contact:.16,end:.255,chain:.34,travel:.34,damage:15,stop:.045,sound:'slashA'},
  {clip:'CutB',time:.52,contact:.19,end:.30,chain:.39,travel:.40,damage:18,stop:.052,sound:'slashB'},
  {clip:'Breaker',time:.72,contact:.31,end:.445,chain:.60,travel:.55,damage:29,stop:.085,sound:'slashHeavy'}
 ],
 axe:[
  {clip:'AxeA',time:.60,contact:.23,end:.34,chain:.46,travel:.32,damage:15,stop:.065,sound:'axeSwing'},
  {clip:'AxeB',time:.65,contact:.26,end:.385,chain:.52,travel:.37,damage:18,stop:.070,sound:'axeSwing'},
  {clip:'AxeBreaker',time:.90,contact:.40,end:.55,chain:.77,travel:.59,damage:29,stop:.095,sound:'axeSwing'}
 ],
 glaive:[
  {clip:'SpearA',time:.43,contact:.14,end:.215,chain:.30,travel:.40,damage:15,stop:.028,sound:'thrust'},
  {clip:'SpearB',time:.47,contact:.16,end:.245,chain:.35,travel:.34,damage:18,stop:.035,sound:'thrust'},
  {clip:'SpearBreaker',time:.67,contact:.28,end:.41,chain:.55,travel:.51,damage:29,stop:.064,sound:'thrust'}
 ]
};
