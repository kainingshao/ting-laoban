import assert from 'node:assert';import * as E from '../public/engine.js';
// 随机、不连续的号码
const seatsOf=n=>{const a=Array.from({length:E.MAX},(_,i)=>i+1).sort(()=>Math.random()-.5).slice(0,n);return a.map(no=>({no,name:'甲'+no}))},P=t=>t.split('').map((name,i)=>({no:i+1,name}));
const st={},voted={};
for(let n=E.MIN;n<=E.MAX;n++){let good=0;const N=3000;
 for(let i=0;i<N;i++){const G=E.newGame(seatsOf(n),90,1);
  assert(G.boss!==G.killer&&G.target!==G.boss&&G.target!==G.killer&&E.SIGNALS.includes(G.sig));assert(E.cardFor(G,G.boss).sign===G.sig&&E.cardFor(G,G.killer).sign===G.sig);for(const s of G.seats)if(s!==G.boss&&s!==G.killer)assert.deepEqual(E.cardFor(G,s),{role:'good'});
  let k=0;while(G.phase!=='end'){assert(++k<20);
   const j=JSON.stringify(E.publicView(G));assert(!/"(boss|target|sig|sus|used|slip)":/.test(j),j);assert.equal(E.publicView(G).killer,G.log.length?G.killer:undefined); // 杀手第一次动手后才公开
   if(G.log.length)for(const s of E.actors(G))assert(!E.cands(G,s).includes(G.killer));if(G.phase==='vote')assert(!E.actors(G).includes(G.killer));
   const step=E.stepOf(G);
   for(const s of [...E.actors(G)]){
    if(G.phase!=='deal'){assert(!E.act(G,s,{pick:s}));assert(!E.act(G,s,{pick:99}));assert(!E.act(G,s,{}));if(E.mustPick(G,s))assert(!E.act(G,s,{pick:0}));
     if(E.naming(G)&&s===G.boss)assert(!E.act(G,s,{pick:G.used.find(x=>G.alive.includes(x))??99}));
     assert(E.legal(G,s).length)}
    const last=G.done.length===E.actors(G).length-1;
    assert(E.act(G,s,{pick:E.pickOne(E.legal(G,s))||1}));if(!last){assert(E.stepOf(G)===step);assert(!E.act(G,s,{pick:1}))}else assert(E.stepOf(G)!==step)}
  }
  assert(G.log.every(l=>l.pick!==G.killer));assert(!G.slip||G.win==='good');const ms=G.log.filter(l=>l.out==='miss');assert(ms.length<=2&&(ms.length<2||(G.win==='good'&&G.log.at(-1).out==='miss')));if(Object.keys(G.votes).length){voted[n]=1;assert(G.log.filter(l=>l.out==='hit').length===G.rounds&&G.alive.length===n-G.rounds&&G.alive.length-2>=2)}
  if(G.win==='good')good++}
 st[n]=Math.round(100*good/N)}
// 选错一次留在本回合，第二次选错好人赢
{const G=E.newGame(P('abcdefgh'),0,1);Object.assign(G,{boss:1,killer:2,target:3,used:[3],phase:'talk'});const all=(k,b)=>{for(const s of[...G.alive])assert(E.act(G,s,{pick:s===2?k:s===1?b:0}))};
assert(!E.act(G,1,{pick:3}));assert(!E.act(G,1,{pick:0}));   // 老板不能重复目标，也不能弃权
all(4,5);assert.equal(E.stepOf(G),'talk1.1');assert.equal(G.target,3);assert.deepEqual(G.used,[3]); // 选错：老板刚选的作废
assert(!E.act(G,2,{pick:4}));all(3,6);assert.equal(E.stepOf(G),'talk2.2');assert.equal(G.target,6);assert(!G.alive.includes(3)); // 杀中：直接进入下一回合
all(6,4);assert.equal(G.round,3);assert(!E.naming(G));all(5,0);assert.equal(E.stepOf(G),'end3.4');assert.equal(G.win,'good');assert.match(G.why,/第二次/)}
// 投票：只算好人的票；杀手已公开，不投票也不能被投
const mk=v=>{const G=E.newGame(P('abcdef'),0,1);Object.assign(G,{boss:1,killer:2,phase:'vote',round:G.rounds,alive:[1,2,3,4,5],log:[{r:1,pick:6,out:'hit'}],done:[],picks:{}});assert(!E.act(G,2,{pick:3}));assert(!E.act(G,3,{pick:2}));for(const[s,p]of v)assert(E.act(G,s,{pick:p}));return G};
assert.equal(mk([[1,3],[3,1],[4,1],[5,3]]).win,'good');      // 老板的票不算 → 1号 2 票，3号 1 票
assert.equal(mk([[1,3],[3,1],[4,3],[5,4]]).win,'boss');      // 平票
assert.match(mk([[1,4],[3,4],[4,3],[5,4]]).why,/他是好人/);
// 杀手公开前，老板误选杀手当目标，好人立刻赢；公开后选不了杀手
{const G=E.newGame(P('abcdefg'),0,1);Object.assign(G,{boss:1,killer:2,target:3,used:[3],phase:'talk'});for(const s of[...G.alive])assert(E.act(G,s,{pick:s===2?3:s===1?2:0}));assert.equal(G.phase,'end');assert.equal(G.win,'good');assert(E.publicView(G).slip)}
{const G=E.newGame(P('abcdefgh'),0,1);Object.assign(G,{boss:1,killer:2,target:3,used:[3],phase:'talk'});for(const s of[...G.alive])assert(E.act(G,s,{pick:s===2?3:s===1?4:0}));assert.equal(G.round,2);assert(!E.act(G,1,{pick:2}));assert(!E.act(G,5,{pick:2}))}
// 每次讨论后公布得票最多的人：只算好人的票，平票并列，中途公开信息里也有
{const G=E.newGame(P('abcdefg'),0,1);Object.assign(G,{boss:1,killer:2,target:3,used:[3],phase:'talk'});const v={1:5,2:3,3:1,4:1,5:6,6:0,7:6};for(const s of[...G.alive])assert(E.act(G,s,{pick:v[s]}));
assert.deepEqual(E.publicView(G).log[0],{r:1,pick:3,out:'hit',top:{s:[1,6],n:2}})}
// 最后一回合老板不用选目标
{const G=E.newGame(P('abcdef'),0,1);Object.assign(G,{boss:1,killer:2,target:3,used:[4,3],round:2,phase:'talk',log:[{r:1,pick:4,out:'hit'}]});for(const s of[...G.alive])assert(E.act(G,s,{pick:s===2?3:0}));assert.equal(G.phase,'vote')}
console.log('规则 ok；会打到投票的人数',Object.keys(voted).map(n=>n+'人'+E.roundsFor(+n)+'回合').join(' '));
