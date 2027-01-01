/* 规则引擎：服务器和页面共用，改规则只改这里。
   座位号就是玩家自己选的号码（1 到 15，可以不连续）。phase: deal → talk × 回合数 → vote → end。
   每次 talk 大家同时选一个号码：杀手选要杀的人，老板选下一个目标，好人投怀疑的老板。
   杀手公开杀人：第一次动手前身份保密，动手后公布“几号杀了几号”，从此身份公开，别人不能再选他。
   杀手选错时留在同一回合的 talk 再选；选错次数超过 MISSES，好人获胜。 */
export const VER = 5; // 改了页面和服务器之间的数据格式就加一，旧页面会自动刷新
export const MIN = 6, MAX = 15, MISSES = 1;
// 每回合刚好死一个好人。6 人 2 回合，7–9 人 3，10–12 人 4，13–15 人 5；投票时至少还有两个好人
export const roundsFor = n => 2 + Math.floor((n - 4) / 3);
// 上帝给老板和杀手的同一个暗号动作：坐着就能做，视频里也看得见
export const SIGNALS = ['摸耳朵', '托下巴', '揉鼻子', '挠头', '抱起胳膊', '看手表', '清嗓子', '连眨两下眼', '敲两下桌子', '转一下杯子',
  '扶眼镜或揉眼角', '伸懒腰', '搓手', '捂一下嘴', '挑眉毛', '摸后脖子', '整理衣领', '耸肩', '连点两下头', '拨头发', '摸手腕', '打哈欠', '叹一口气', '掰手指'];

export const rnd = n => { const a = new Uint32Array(1), m = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= m); return a[0] % n; };
export const pickOne = a => a[rnd(a.length)];

// players: [{ no: 号码, name }]
export function newGame(players, secs, g) {
  const seats = players.map(p => p.no).sort((a, b) => a - b), names = Object.fromEntries(players.map(p => [p.no, p.name]));
  const killer = pickOne(seats), boss = pickOne(seats.filter(s => s !== killer));
  const target = pickOne(seats.filter(s => s !== killer && s !== boss)); // 第一个目标一定不是杀手
  return { g, seats, names, secs, rounds: roundsFor(seats.length), killer, boss, target, used: [target], sig: pickOne(SIGNALS), alive: seats, round: 1, phase: 'deal', at: Date.now(), done: [], picks: {}, log: [], votes: {}, win: '', why: '' };
}
export const roleOf = (G, s) => s === G.killer ? 'killer' : s === G.boss ? 'boss' : 'good';
export const stepOf = V => V.phase + V.round + '.' + V.log.length;
export const misses = V => V.log.filter(l => l.out === 'miss').length;
// 已经公开的杀手；还没动手时是 0
export const known = V => V.log.length ? V.killer : 0;
// 所有活着的人一起选。第一次动手前，谁也看不出谁是杀手；最后投票时杀手已公开，不用投
export const actors = V => V.phase === 'deal' ? V.seats : V.phase === 'end' ? [] : V.phase === 'vote' ? V.alive.filter(s => s !== known(V)) : V.alive;
// 公开后的杀手，以及同一回合里刚选错的人（已证明是好人），对所有人都不可选
export const cands = (V, s) => V.alive.includes(s) ? V.alive.filter(x => x !== s && x !== known(V) && !(V.phase === 'talk' && V.log.some(l => l.r === V.round && l.pick === x))) : [];
// 老板在选下一个目标：最后一回合不用选
export const naming = V => V.phase === 'talk' && V.round < V.rounds;
// 谁的选择真正算数，不能弃权
export const mustPick = (G, s) => (G.phase === 'talk' && s === G.killer) || (naming(G) && s === G.boss);
export const legal = (G, s) => cands(G, s).filter(x => !(naming(G) && s === G.boss && G.used.includes(x)));

function go(G, phase) { G.phase = phase; G.done = []; G.picks = {}; G.at = Date.now(); }
function finish(G, win, why) { go(G, 'end'); G.win = win; G.why = why; }
const without = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(+k)));

export function act(G, s, a) {
  if (!actors(G).includes(s) || G.done.includes(s)) return false;
  if (G.phase !== 'deal') {
    if (a.pick === 0 ? mustPick(G, s) : !legal(G, s).includes(a.pick)) return false; // 0 = 弃权
    G.picks[s] = a.pick;
  }
  G.done.push(s);
  if (G.done.length < actors(G).length) return true;
  if (G.phase === 'deal') go(G, 'talk');
  else if (G.phase === 'talk') shoot(G);
  else count(G);
  return true;
}
// 得票最高的人（可能并列）和票数；0 是弃权
function topOf(votes) {
  const t = {};
  for (const v of Object.values(votes)) if (v) t[v] = (t[v] || 0) + 1;
  const n = Math.max(0, ...Object.values(t));
  return { s: Object.keys(t).filter(k => t[k] === n).map(Number), n };
}
function shoot(G) {
  const pick = G.picks[G.killer], next = naming(G) ? G.picks[G.boss] : 0, out = pick === G.boss ? 'boss' : pick === G.target ? 'hit' : 'miss';
  const sus = without(G.picks, G.boss, G.killer);                         // 好人这时怀疑谁是老板
  G.log.push({ r: G.round, pick, out, target: G.target, sus, top: topOf(sus) }); // top 当场公布
  if (out === 'boss') return finish(G, 'good', '杀手杀到了老板。');
  if (out === 'hit') G.alive = G.alive.filter(s => s !== pick);
  if (next === G.killer) return G.slip = true, finish(G, 'good', '老板误把杀手选成了下一个目标。');
  if (out === 'miss') return misses(G) > MISSES ? finish(G, 'good', '杀手第二次选错。') : go(G, 'talk'); // 同一回合再选，老板也重选
  if (!next) return go(G, 'vote');
  G.target = next; G.used.push(next); G.round++; go(G, 'talk');
}
function count(G) {
  G.votes = { ...G.picks };
  const { s: top, n: max } = topOf(without(G.votes, G.boss)); // 只算好人的票，老板的不算
  if (top.length === 1 && top[0] === G.boss) finish(G, 'good', `老板得了 ${max} 票，被投了出来。`);
  else finish(G, 'boss', top.length !== 1 ? '平票，老板没有被投出来。' : `${top[0]}号被投了出来，但他是好人。`);
}
// 发给所有人的公开信息。结束前不含老板、目标、暗号和怀疑记录；杀手在第一次动手后才有
export function publicView(G) {
  const { g, seats, names, secs, rounds, alive, round, phase, at, done, win, why } = G, end = phase === 'end';
  const V = { g, seats, names, secs, rounds, alive, round, phase, at, done, win, why, log: G.log.map(l => end ? l : { r: l.r, pick: l.pick, out: l.out, top: l.top }) };
  if (known(G) || end) V.killer = G.killer;
  if (end) Object.assign(V, { boss: G.boss, sig: G.sig, votes: G.votes, slip: !!G.slip });
  return V;
}
// 只发给本人的身份牌
export function cardFor(G, s) {
  const role = roleOf(G, s);
  if (role === 'good') return { role };
  const c = { role, sign: G.sig };
  return role === 'boss' ? { ...c, target: G.target, used: G.used } : c;
}
