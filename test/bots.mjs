import assert from 'node:assert';import * as E from '../public/engine.js';import{speak,moveBots,pending,isBot}from'../src/bots.js';
const w={good:0,boss:0},why={};
for(let i=0;i<6000;i++){const n=E.MIN+i%10,ps=Array.from({length:n},(_,i)=>({no:i+1,name:'b'+i})),G=E.newGame(ps,0,1);G.bots=G.seats.slice();let k=0;
 while(G.phase!=='end'){assert(++k<30);speak(G);if(G.phase==='talk'){const now=G.say.filter(x=>x.k===G.log.length);assert(now.length===G.alive.length);
   assert(now.every(x=>(x.a===G.sig)===(E.roleOf(G,x.s)!=='good')));assert(now.find(x=>x.s===G.boss).t.includes(G.target+'号'));assert(now.every(x=>!x.t.includes('{')))}
  const st=E.stepOf(G);moveBots(G);assert(E.stepOf(G)!==st,'机器人卡住 '+st)}
 w[G.win]++;const y=G.why.replace(/\d+/g,'N');why[y]=(why[y]||0)+1}
console.log('机器人 ok',w,why);
