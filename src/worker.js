import { DurableObject } from 'cloudflare:workers';
import { newGame, act, actors, legal, mustPick, publicView, cardFor, roleOf, stepOf, rnd, pickOne, MIN, MAX, VER } from '../public/engine.js';
import { botName, isBot, pending, speak, moveBots } from './bots.js';

const TTL = 12 * 3600e3;          // 房间闲置多久后删除
const SECS = [120, 60, 180, 0];   // 讨论时间，第一个是默认；0 = 不限时
const freeNo = ps => { for (let n = 1; n <= MAX; n++) if (!ps.some(p => p.no === n)) return n; };
const seatOf = (G, key) => G ? G.seats.find(s => G.keys[s] === key) || 0 : 0;
const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 8);

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/api/new' && req.method === 'POST') {
      for (let i = 0; i < 30; i++) {
        const code = String(1000 + rnd(9000));
        if (await env.ROOM.getByName(code).create(code)) return Response.json({ code });
      }
      return new Response('full', { status: 503 });
    }
    const m = u.pathname.match(/^\/ws\/(\d{4})$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('need websocket', { status: 426 });
      const from = req.headers.get('Origin');
      if (from && new URL(from).host !== u.host) return new Response('bad origin', { status: 403 });
      return env.ROOM.getByName(m[1]).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

/* 一个房间 = 一个 Durable Object。发牌、校验、结算都在这里，
   每台手机只收到自己该看到的内容。key 是玩家浏览器里的随机密钥，不会发给别人。 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // 心跳不唤醒房间
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get('s')) || null;
      if (this.s && !SECS.includes(this.s.secs)) this.s.secs = SECS[0];
      if (this.s && this.s.ver !== VER) { // 旧版房间：补上号码，回到等人状态
        this.s.players.forEach(p => { p.no ||= freeNo(this.s.players); });
        Object.assign(this.s, { G: null, ver: VER });
      }
    });
  }

  async create(code) {
    if (this.s) return false;
    this.s = { ver: VER, code, secs: SECS[0], host: '', players: [], G: null, g: 0 };
    await this.save();
    return true;
  }
  async save() {
    await this.ctx.storage.put('s', this.s);
    await this.ctx.storage.setAlarm(Date.now() + TTL);
  }
  async alarm() {
    if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + TTL);
    await this.ctx.storage.deleteAll();
    this.s = null;
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    const socks = this.ctx.getWebSockets().length;
    if (!this.s || socks >= 60) {
      server.accept();
      server.send(JSON.stringify({ t: 'bye', m: this.s ? '房间太挤了，稍后再试' : '没有这个房间，可能已经过期' }));
      server.close(1000);
    } else this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  keyOf(ws) { return ws.deserializeAttachment()?.key || ''; }
  online(except) {
    return new Set(this.ctx.getWebSockets().filter(w => w !== except && w.readyState === 1).map(w => this.keyOf(w)).filter(Boolean));
  }
  // 房主掉线时，由第一个在线的人暂代
  hostKey(on) {
    const p = this.s.players;
    return on.has(this.s.host) && p.some(x => x.key === this.s.host) ? this.s.host : (p.find(x => on.has(x.key)) || {}).key || '';
  }
  viewFor(key, on) {
    const { code, secs, players, G } = this.s, host = this.hostKey(on);
    const seat = seatOf(G, key);
    return {
      t: 's', ver: VER, code, secs, now: Date.now(), host: key === host, seat,
      lobby: players.map(p => ({ no: p.no, name: p.name, bot: !!p.bot, on: p.bot || on.has(p.key), host: p.key === host, me: p.key === key })),
      v: G ? { ...publicView(G), say: G.say || [] } : null,
      off: G ? G.seats.filter(s => !isBot(G, s) && !on.has(G.keys[s])) : [],
      card: seat ? cardFor(G, seat) : null,
    };
  }
  push(except) {
    if (!this.s) return;
    const on = this.online(except);
    for (const ws of this.ctx.getWebSockets()) {
      const key = this.keyOf(ws);
      if (ws !== except && key) try { ws.send(JSON.stringify(this.viewFor(key, on))); } catch {}
    }
  }
  bye(key, m) {
    for (const ws of this.ctx.getWebSockets()) if (this.keyOf(ws) === key) try {
      ws.serializeAttachment({}); ws.send(JSON.stringify({ t: 'bye', m })); ws.close(1000);
    } catch {}
  }

  async webSocketMessage(ws, raw) {
    const s = this.s;
    if (!s || typeof raw !== 'string' || raw.length > 500) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const tell = t => ws.send(JSON.stringify({ t: 'err', m: t }));

    if (m.t === 'join') {
      const key = String(m.key || ''), name = cleanName(m.name);
      if (!/^[0-9a-f]{32}$/.test(key)) return;
      const p = s.players.find(x => x.key === key);
      if (p) { if (name && !s.G) p.name = name; }
      else {
        if (!name) return tell('先填你的名字');
        const b = s.players.findIndex(x => x.bot);
        if (s.players.length >= MAX && b >= 0) s.players.splice(b, 1); // 满员时真人顶替机器人
        if (s.players.length >= MAX) { ws.send(JSON.stringify({ t: 'bye', m: `房间满了，最多 ${MAX} 人` })); return ws.close(1000); }
        s.players.push({ key, name, no: freeNo(s.players) });
        s.host ||= key;
      }
      ws.serializeAttachment({ key });
      this.runBots();
      await this.save();
      return this.push();
    }

    const key = this.keyOf(ws), me = s.players.find(x => x.key === key);
    if (!me) return;
    const host = key === this.hostKey(this.online()), G = s.G;

    if (m.t === 'act' && G) {
      const seat = seatOf(G, key);
      if (!seat || m.g !== G.g || m.s !== stepOf(G) || !act(G, seat, { pick: m.pick })) return this.push();
    } else if (m.t === 'no' && !G) {
      if (!Number.isInteger(m.no) || m.no < 1 || m.no > MAX) return;
      if (s.players.some(p => p !== me && p.no === m.no)) return tell(`${m.no}号刚被选走了，换一个`);
      me.no = m.no;
    } else if (m.t === 'leave') {
      s.players = s.players.filter(x => x !== me);
      const human = s.players.find(x => !x.bot);
      if (s.host === key) s.host = human?.key || '';
      this.bye(key, '');
      if (!human) {
        clearTimeout(this.timer); this.timer = 0; await this.ctx.storage.deleteAll(); await this.ctx.storage.deleteAlarm(); this.s = null; return; }
    } else if (!host) return;
    else if (m.t === 'secs' && !G && SECS.includes(m.v)) s.secs = m.v;
    else if (m.t === 'kick' && !G) {
      const p = s.players.find(x => x.no === m.no);
      if (!p || p.name !== m.name || p.key === key) return;
      s.players.splice(s.players.indexOf(p), 1);
      this.bye(p.key, '你被移出了房间');
    } else if (m.t === 'bot' && !G) {
      if (s.players.length >= MAX) return tell(`最多 ${MAX} 人`);
      this.addBot();
    } else if (m.t === 'nobots' && !G) s.players = s.players.filter(p => !p.bot);
    else if (m.t === 'start' && !G) {
      while (m.fill === true && s.players.length < MIN) this.addBot();
      if (s.players.length < MIN) return tell(`至少 ${MIN} 人才能开始`);
      // 只有一个真人时可以指定自己的身份，方便测试
      const want = s.players.filter(p => !p.bot).length === 1 && ['good', 'boss', 'killer'].includes(m.want) ? m.want : '';
      s.g++;
      do s.G = newGame(s.players, s.secs, s.g); while (want && roleOf(s.G, me.no) !== want);
      s.G.keys = Object.fromEntries(s.players.map(p => [p.no, p.key]));
      s.G.bots = s.players.filter(p => p.bot).map(p => p.no);
    } else if (m.t === 'lobby' && G?.phase === 'end') s.G = null;
    else if (m.t === 'skip' && G && G.phase !== 'end' && m.g === G.g && m.s === stepOf(G)) this.skip(G);
    else return;
    this.runBots();
    await this.save();
    this.push();
  }
  addBot() {
    const ps = this.s.players;
    ps.push({ key: 'bot-' + ps.length + '-' + rnd(1e9), name: botName(ps), no: freeNo(ps), bot: true });
  }
  // 还有真人要选时，机器人马上选好；只剩机器人时放慢速度，让旁观的人看得清
  runBots() {
    const G = this.s?.G;
    if (!G?.bots?.length || G.phase === 'end') return;
    speak(G);
    const wait = pending(G);
    if (wait.some(s => !isBot(G, s))) return moveBots(G);
    if (wait.length && !this.timer) this.timer = setTimeout(async () => {
      this.timer = 0;
      const now = this.s?.G;
      if (!now || now.phase === 'end') return;
      if (pending(now).every(s => isBot(now, s))) moveBots(now);
      this.runBots();
      await this.save();
      this.push();
    }, G.phase === 'talk' ? 6000 : 3000);
  }
  // 有人掉线：没提交的人弃权；老板随机选下一个目标，杀手随机选一个
  skip(G) {
    const step = stepOf(G);
    for (const s of actors(G)) {
      if (stepOf(G) !== step) break;
      if (G.done.includes(s)) continue;
      act(G, s, { pick: mustPick(G, s) ? pickOne(legal(G, s).filter(x => x !== G.killer)) : 0 }); // 系统代选不会误选杀手
    }
  }
  webSocketClose(ws) { this.push(ws); }
  webSocketError(ws) { this.push(ws); }
}
