# 听老板的

A hidden-role party game for 6–15 players, one phone each. Scan a QR code to join. No accounts, no app.

6–15 人，每人一部手机，扫码进房，不用注册。在线玩：https://ting-laoban.play8.workers.dev

## 玩法

- 一名老板、一名杀手，其他都是好人，开局时身份全部保密。系统给老板和杀手同一个暗号动作，两人靠动作相认。
- 老板知道一个目标号码，在自由讨论时暗示杀手。讨论完，所有活着的人同时选一个号码：杀手选要杀的人，老板选下一回合的目标，好人投怀疑的老板。
- 杀手公开杀人：每次公布“几号杀了几号”，第一次动手后杀手身份公开，只剩老板藏着。
- 杀中目标，目标死亡，进入下一回合。选错没人死，同一回合重选，整局只能错一次。杀到老板、第二次选错，或者老板误选了杀手，好人立刻获胜。
- 每次选完公布得票最多的人和票数，只算好人的票。
- 回合数看人数：6 人 2 回合，7–9 人 3，10–12 人 4，13–15 人 5。最后投票只算好人的票，老板得票单独最高，好人获胜，否则老板和杀手获胜。
- 号码自己选。倒计时结束会响铃并语音提醒，不强制结束。
- 人不够可以加机器人，一个人也能试玩，还能指定自己的身份。机器人听不见说话，会用文字写出动作和发言。

## 代码

| 文件 | 说明 |
| --- | --- |
| `public/engine.js` | 全部规则，服务器和网页共用：回合数 `roundsFor`、可选错次数 `MISSES`、暗号动作 `SIGNALS` |
| `src/worker.js` | Cloudflare Worker 接口和房间。每个房间是一个 Durable Object，用 WebSocket 同步，闲置 12 小时自动清掉 |
| `src/bots.js` | 试玩用的机器人：听懂目标的概率 `HIT`、投中老板的概率 `VOTE` |
| `public/index.html` | 网页，没有构建步骤 |
| `test/` | 模拟几万局，检查规则、不会卡死、公开信息里没有身份 |

身份只在服务器上，每个玩家只会收到自己的牌，结束后才公布。

## 运行和部署

```sh
npm install
npm test         # 规则和机器人测试
npm run dev      # 本地试玩 http://localhost:8787
npm run deploy   # 部署到自己的 Cloudflare 账号，第一次会让你登录
```

部署后的地址是 `https://<name>.<你的子域>.workers.dev`，`name` 在 `wrangler.jsonc` 里改。

## 第三方内容

- `public/qrcode.js`：[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4，MIT 许可
- 网页字体从 Google Fonts 加载：Archivo、Noto Sans SC、ZCOOL QingKe HuangYou，均为 OFL 许可
