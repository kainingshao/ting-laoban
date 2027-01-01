/* 试玩用的机器人。只在服务器上运行，走和真人一样的 act()，不能绕过规则。
   它们听不见真人说话，所以把动作和报的号码写成文字给大家看。 */
import { act, actors, known, legal, stepOf, roleOf, rnd, pickOne, SIGNALS } from '../public/engine.js';

const HIT = 80, VOTE = 35;        // 机器人杀手听懂目标的概率、机器人好人投中老板的概率（%）
const LINES = ['我怀疑 {n}号。', '{n}号一直很安静。', '大家看看 {n}号的表情。', '{n}号刚才有点怪。', '我觉得 {n}号像好人。', '先别管 {n}号。', '{n}号，你说句话。'];
const chance = p => rnd(100) < p;

export const botName = players => { for (let i = 0; ; i++) { const n = '机器人' + String.fromCharCode(65 + i); if (!players.some(p => p.name === n)) return n; } };
export const isBot = (G, s) => !!G.bots?.includes(s);
export const pending = G => actors(G).filter(s => !G.done.includes(s));

// 讨论开始时每个活着的机器人做一个动作、报一个号码。老板报的是真目标，其他人随便报。
// 老板和杀手都是机器人时没有真人要靠动作相认，就加点干扰：有时好人也碰巧做暗号动作，杀手公开后两人不再做
export function speak(G) {
  if (!G.bots?.length || G.phase !== 'talk' || G.spoke === stepOf(G)) return;
  G.spoke = stepOf(G);
  const both = isBot(G, G.boss) && isBot(G, G.killer), hide = both && known(G);
  const odd = both && !hide && chance(60) ? pickOne(G.alive.filter(x => isBot(G, x) && roleOf(G, x) === 'good')) : 0;
  const decoy = pickOne(SIGNALS.filter(x => x !== G.sig)); // 好人里也常有两人动作一样，用来干扰
  for (const s of G.alive.filter(x => isBot(G, x))) {
    const good = roleOf(G, s) === 'good';
    const n = s === G.boss ? G.target : pickOne(legal(G, s));
    (G.say ||= []).push({ r: G.round, k: G.log.length, s, a: s === odd || (!good && !hide) ? G.sig : chance(50) ? decoy : pickOne(SIGNALS.filter(x => x !== G.sig)), t: pickOne(LINES).replace('{n}', n) });
  }
}
function choose(G, s) {
  const ok = legal(G, s), role = roleOf(G, s);
  if (G.phase === 'talk' && role === 'killer') return ok.includes(G.target) && chance(HIT) ? G.target : pickOne(ok);
  if (G.phase === 'talk' && role === 'boss') return pickOne(ok.filter(x => x !== G.killer));
  if (role === 'good') return ok.includes(G.boss) && chance(VOTE) ? G.boss : pickOne(ok);
  return pickOne(ok);
}
export function moveBots(G) {
  const step = stepOf(G);
  for (const s of pending(G).filter(x => isBot(G, x))) { if (stepOf(G) !== step) break; act(G, s, { pick: G.phase === 'deal' ? 0 : choose(G, s) }); }
}
