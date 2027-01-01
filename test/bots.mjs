import assert from 'node:assert';import * as E from '../public/engine.js';import{speak,moveBots}from'../src/bots.js';
const w={good:0,boss:0},why={};
for(let i=0;i<6000;i++){const n=E.MIN+i%10,ps=Array.from({length:n},(_,i)=>({no:i+1,name:'b'+i})),G=E.newGame(ps,0,1);G.bots=G.seats.slice();let k=0;
 while(G.phase!=='end'){assert(++k<30);speak(G);if(G.phase==='talk'){const now=G.say.filter(x=>x.k===G.log.length);assert(now.length===G.alive.length);
   const sig=now.filter(x=>x.a===G.sig);if(!G.log.length){assert(sig.length>=2&&sig.length<=3&&[G.boss,G.killer].every(s=>sig.some(x=>x.s===s)))}else assert(!sig.length);assert(now.find(x=>x.s===G.boss).t.includes(G.target+'号'));assert(now.every(x=>!x.t.includes('{')))}
  const st=E.stepOf(G);moveBots(G);assert(E.stepOf(G)!==st,'机器人卡住 '+st)}
 w[G.win]++;const y=G.why.replace(/\d+/g,'N');why[y]=(why[y]||0)+1}
// 真人当杀手或老板时，机器人同伙每回合都做暗号动作，而且只有他做
for(let i=0;i<2000;i++){const ps=Array.from({length:8},(_,i)=>({no:i+1,name:'b'+i})),G=E.newGame(ps,0,1),me=i%2?G.killer:G.boss,mate=i%2?G.boss:G.killer;G.bots=G.seats.filter(s=>s!==me);
 for(let k=0;G.phase!=='end'&&k<30;k++){speak(G);if(G.phase==='talk')assert.deepEqual(G.say.filter(x=>x.k===G.log.length&&x.a===G.sig).map(x=>x.s),[mate]);
  if(E.actors(G).includes(me))E.act(G,me,{pick:me===G.killer&&G.phase==='talk'?G.target:E.pickOne(E.legal(G,me).filter(x=>x!==G.killer))});moveBots(G)}assert.equal(G.phase,'end')}
console.log('机器人 ok',w,why);
