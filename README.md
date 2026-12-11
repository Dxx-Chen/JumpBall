# Three.js 无限轨道弹球

> 面向玩家的完整说明文档（功能 / 运行环境 / 使用方法 / 创意点）见 [游戏说明.md](游戏说明.md)，本文偏技术实现。

一个用 three.js 搭的 3D 游戏：小球一边竖直自动弹跳，一边朝轨道深处（`-Z`）前进。轨道交替出现两种结构（第1关教学关除外：全同色长直板）：① 大方块 = 染色门，球落上去被染成该方块颜色；② 三条并排的竖条（小方块，竖着分三份、横向有间隔，粉 / 黄 / 蓝各一条）= 生死门，砸到与球不同色的竖条立即碎裂并炸开粒子，同色才能安全通过。大方块之间随机连刷 2~5 组竖条组，节奏不可预测。落进缝隙（前后或横向）则坠入太空。两种死亡都播放 1 秒死亡动画后弹出 GameOver 窗口，点「重新开始」重试本关。落地时若球在方块横向中心，得分倍率翻倍（×2→×4→×8…）；偏离则重置为 ×1。屏幕四周漂浮 360 颗同色环境粒子。一片轨道就是一个独立实例，逐片生成、逐片回收，运行期间零新增分配。背景接入 `public/sky/` 里的四段行星素材（Mars / Earth / Venus / Mercury），每跑一段距离就交叉淡化切换到下一个行星场景。全局共 5 关，按四颗行星取名 + 无限模式：火星启程 → 地球巡航 → 金星迷航 → 水星逃亡 → 无限模式，每关的轨道结构、黑洞触发跳数、鼠标灵敏度都是变数，跳够数刷出旋涡黑洞，进洞进入下一关，水星通关即弹出全部通关；无限模式无黑洞，永不结束。

## 运行

```bash
npm install
npm start
```

然后打开 http://localhost:5173 。`npm start` 还会打印同 Wi-Fi 手机可用的局域网地址（自动过滤 WSL/Docker 等虚拟网卡）。

> 不要直接双击 `index.html` 用 `file://` 打开：浏览器会以跨域策略拦截本地 ES 模块，页面只会是一片黑。必须通过 `npm start` 的 HTTP 服务访问。
>
> 手机浏览器要使用摄像头手势控球时，`getUserMedia` 要求安全上下文：先 `npm run cert`（需 PATH 有 openssl，Git for Windows 自带）生成自签证书，`npm start` 会追加监听 https（默认端口 +1），按提示接受证书警告即可。

## 操作

- **视角固定**：开局即正视角（球居中、道路笔直向屏幕深处延伸），不可旋转 / 缩放 / 平移，左键、滚轮、右键、双指均不影响相机
- 小球自动弹跳并沿轨道持续前进，左下角显示已跑距离
- `Space` 或点击右下角按钮：给它一个更大的向上冲量（每次把落点推进一排轨道，竖条组的 3 条算一排；同一次腾空累计最多推进 `MAX_AIR_JUMPS = 2` 排，落地后重置）
- 跳跃不改变前进速度，只把落点推进到下一个轨道，管「够不够得着」；跳跃后自动重算 `bounceVz`（前进速度）使其瞄准新目标轨道中心，防止前后跳距离不一致导致掉落
- 落点规则：大块（长直轨道）→ 把球染成该方块颜色（总是安全）；竖条（小方块）→ 球色与竖条色不同立即碎裂、同色安全通过；缝隙 → 坠入太空
- 中心得分：落地横向偏差 < 0.4 时倍率翻倍（×2→×4→×8…，封顶 `CENTER_MULTIPLIER_MAX = 64`），偏离重置 ×1；CENTER ×N 弹出提示
- 屏幕四周漂浮同色粒子（360颗），球色变化同步变色
- 移动鼠标让球左右偏移，对准想要的颜色竖条（视角已固定，按住左键拖拽同样控球）；灵敏度按屏宽换算（`src/steer-config.js`：横扫屏宽的 15%~60% 走完整条球道，全关卡统一，在设置里调），不再逐关变档。键盘 `A`/`D` 或 `←`/`→` 按住时以固定速度 `KEY_STEER_SPEED` 推目标点
- 自动暂停：窗口失焦、切走标签页、WebGL 上下文丢失时，游戏中自动进入暂停菜单；页面进入 bfcache（`pagehide` 的 `persisted`）时不销毁渲染器，返回后可继续
- 触屏：单指左右滑动控球（视角固定，无运镜手势）
- 手势模式：点「手势控球」或按 `H` 开启，MediaPipe Hands 21 关键点、本机 WASM 推理（`@mediapipe/tasks-vision`，模型 `public/models/hand_landmarker.task`，均从本地服务加载，无 CDN 依赖）——张开手掌左右移动按绝对位置控球（镜像 + 边缘死区 + EMA 平滑），握拳起跳（双帧确认、需重新张开才解锁下一次）；左上角小窗实时回显视频与骨架连线，开启后鼠标 / 触控让位，`Space` 与按钮不受影响。单机 file:// 版已打桩禁用
- 连击鼓励：每次安全落地（没死）屏幕上方中央弹出评价，落点偏离轨道片中心不到 `PERFECT_OFFSET` 为 `PERFECT`，贴边为 `GREAT`，下方显示 `x数量`；白字带外发光，发光色 = 当时球的颜色。字还在存续期内再次落地只累加数字、不换字。死亡（碎裂 / 坠落）时立即隐藏，GameOver 之后不再弹出
- 通关路线：本关累计安全碰撞达到 `LEVELS[i].bounces`（五关分别为 20 / 40 / 80 / 160 / ∞）后，非无限关卡正前方刷出一个 XY 平面的圆形旋涡黑洞（发光色 = 生成瞬间的球色，带吸积粒子卷入中心的特效）；球穿进黑洞圆盘即被螺旋吸入，动画后弹出胜利窗口，非终关按「下一关」继续，水星通关弹「您已全部通关」（再来一次 / 设置 / 退出）；没对准则黑洞会跳到球前方继续等，直到进洞。无限模式无黑洞，永不结束

## 死亡与重新开始

- 碎裂：碰到异色竖条瞬间球隐藏，`src/particles.js` 以球色炸开 `SHARD_COUNT = 120` 片四面体碎片，`SHATTER_SECONDS = 1` 秒动画期间慢慢感受死亡
- 坠落：落点不在任何轨道片上时球沿惯性继续下坠（前进速度依旧不变），同样 1 秒后弹窗
- 两种死法共用同一条流程：`hooks.onShatter` / `hooks.onFall` → `beginDeath(kind)` 起计时 → 计时结束 `hud.showGameOver(kind, distance, 关卡名)`（标题分别为「小球碎了」「坠入太空」，reason 带关卡名前缀）
- 「重新开始」按钮调用 `startLevel(levelIndex)` 重试本关：`track.reset(0, 关卡轨道模式)` + `ball.reset()` + 背景切到本关行星，HUD 距离 / 进度条 / 碰撞计数清零、黑洞回收，所有死法的重开逻辑完全一致（相机每帧由球深度推导，无需手动复位）
- 开局保护：`reset()` 播种三块同色开场大块（球的初始色 = 该颜色），前三跳球被染色为同色，安全通过；第四跳进入第一个竖条组开始生死判定

## 关卡系统

- `src/levels.js` 定义 5 关，按四颗行星主题取名 + 无限模式：第1关 火星启程（Mars）、第2关 地球巡航（Earth）、第3关 金星迷航（Venus）、第4关 水星逃亡（Mercury）、第5关 无限模式（INFINITY）；开新关时 `startLevel(index)` 用 `backdrop.switchTo(level.planet, 0)` 把背景直接切到对应行星
- 每关变数：`trackMode` 轨道结构、`bounces` 黑洞触发碰撞数、`sensitivity` 鼠标灵敏度、`infinite` 无限标记，全部是 `LEVELS` 里的字段，想改关卡就改这里
- 第1关 `stripRun = [1, 1]`：大块与单排竖条交替，需要判颜色的落地约占一半，是教学关；之后每关把两个大块之间的竖条排数加长（第2关 2~3、第3关 2~5、第4关 4~7、无限模式 5~9），大块是唯一的歇脚点，间隔越长越没得歇；目标跳数逐关翻倍（20 / 40 / 80 / 160 / ∞）。第5关 `infinite: true`，无黑洞永不结束，仅从关卡选择进入
- 横向灵敏度全关统一，按屏宽换算（见 `src/steer-config.js`），玩家在设置里自己调；旧版逐关 ×1.0 / 1.4 / 2.0 / 3.2 / 4.0 会让肌肉记忆每关作废，已取消
- 进度显示：左上 HUD 黄色 `#run-info` 行实时显示「第X关 名字 · 碰撞 n / 目标」（无限模式只显示碰撞数），达标后变成「跳进黑洞！」
- 胜利流转：吸入动画播完，非终关弹「通过「第X关 …」」+「下一关」，`onModalButton()` 走 `enterLevel(levelIndex + 1)`；第4关（水星）进洞弹独立的「您已全部通关」界面（`#allclear`），含「再来一次」（回第1关）/「设置」/「退出」（回主页）；第5关无限模式不参与主线流转
- 死亡流转：任何一关死亡 → GameOver（带关卡名 + 得分）→「重新开始」= 同关从 0 跳数重试，`enterLevel(levelIndex)`，与通关共用同一套复位逻辑
- 选关界面：右下角「关卡选择」按钮（或暂停菜单里的同名按钮）打开 `#level-select` 弹层；打开期间球物理、碎裂动画、死亡计时、鼠标控球全部暂停，「关闭」或 `Esc` 回到进入前的状态
- 卡片：每关一张 `<button class="level-card">`，显示「第X关」+ 关卡名 +「EN · 黑洞目标 N 跳」（无限模式显示「无尽挑战」），悬停边框与光晕用对应行星主题色（`SCENES[i].palette.rim`），点击 `onPickLevel(index)` → `enterLevel(index)` 立刻开局

## 界面与状态机

`src/ui.js` 只管面板显隐，玩法状态全在 `src/main.js` 的 `screen` 状态机里：

- 屏幕状态：`home`（主页）→ `countdown`（3 秒倒数）→ `playing` ⇄ `paused` / `levelselect` / `settings`，以及 `gameover` / `levelclear` / `allclear` 三种结算
- 只有 `playing` 推进模拟；其余状态球、黑洞、碎片、死亡计时、换景淡化、连击淡出全部冻结，但相机与渲染照常跑（主页背后仍能看到动态星空）
- 主页：「开始闯关」直接进第 1 关（先 `audio.unlock()` 解锁音频，这是页面首个用户手势），「设置」打开设置窗
- 暂停：右上角 `#pause` 按钮或 `Esc`；压暗画面（`body.is-paused::after`）同时弹出正常亮度的菜单（继续 / 关卡选择 / 设置 / 退出）；「继续」关菜单后倒数 3 秒再恢复
- 设置：音量滑杆、手势开关、手势灵敏度滑杆，左上角返回键回到打开它的界面（主页 / 暂停 / 通关）；三项都持久化到 `localStorage`（键 `jumpball2.*`）
- 退出：`window.close()` 通常被浏览器拦截，回落到 `goHome()`——关摄像头、复位游戏、回主页，可再次干净开跑（无需刷新）
- 解锁：`src/hud.js` 的 `isLevelUnlocked(index)` 测试期间恒为 true（四关全解锁，锁定样式 `.locked` 已备好），正式版把通关进度写在这里即可

## 漩涡黑洞与胜利

- 生成：每次安全落地在 `onLand` 里计数，达到本关 `LEVELS[i].bounces` 时 `blackhole.spawn(球当前深度, 球色)`，在正前方 `BLACKHOLE_AHEAD = 34` 单位、高度 `BLACKHOLE_CENTER_Y = 2.6` 处立起半径 `BLACKHOLE_RADIUS = 3` 的圆盘，盘面平行 XY 平面、正对来球
- 视觉：`src/blackhole.js` 用 ShaderMaterial 画对数螺旋臂（3 条臂向内旋转吸入），中心 0.36 倍半径是纯黑事件视界；外面叠一圈加法混合的柔光环，再加 110 个吸积粒子（越靠中心角速度越快、半径逐帧衰减，吞进视界后在外圈重新播种），配色取生成瞬间的球色
- 判定：每帧检测球深度是否穿越黑洞平面，穿越瞬间算 (横向X, 高度Y) 相对盘心的 XY 距离，落在 0.96R 内即捕获；没进洞不拦截，球照常弹跳
- 追球重刷：错过之后球把黑洞甩在身后，落后超过 `BLACKHOLE_RESPAWN_GAP = 10` 单位时黑洞瞬移到球前 34 单位重新淡入，一局之内胜利始终可达
- 吸入动画：`victoryPhase = 'sucking'` 冻结球物理（跳跃 / 鼠标 / 连击全部旁路），球沿 `r = r0·(1-t)²` 螺旋收拢、加速自旋、缩小到几乎为零，黑洞粒子同步加速（`uSuck`）；`VICTORY_SUCK_SECONDS = 0.9` 秒后隐藏球并 `hud.showVictory({ 关卡名, 距离, 碰撞数, hasNext })`
- 结算分两处：非终关复用 GameOver 面板（加 `.victory` 绿色变体，kicker VICTORY、标题「通过「第X关 …」」、按钮「下一关」）；终关走独立的 `#allclear`「您已全部通关」界面（再来一次 / 设置 / 退出）。两者都共用 `startLevel()` 复位逻辑，与死亡重开完全一致

## 目录结构

```
index.html              页面骨架：canvas、HUD、行星面板、GameOver 弹窗、选关弹层、importmap
styles/main.css         全部样式
src/main.js             引导：渲染器 / 场景 / 固定相机，装配各模块并跑主循环与屏幕状态机
src/config.js           全部可调常量（物理、轨道、雾效、换景距离）
src/scenes.js           四颗行星的素材路径、配色与资料卡
src/camera-fit.js       窄屏自动加宽相机视角，保证球贴边时仍在画面内
src/steer-config.js     鼠标 / 触屏横向灵敏度：按屏宽换算，全关卡统一
src/levels.js           五道关卡的变数：轨道模式、竖条密度、黑洞目标跳数、无限标记
src/track.js            轨道片环形缓冲：逐片生成、逐片回收、局部上传
src/ball.js             球体与弹跳解析物理 + 落点染色 / 碎裂 / 坠落判定
src/blackhole.js        漩涡黑洞：圆盘螺旋着色器、吸积粒子、平面穿越捕获判定
src/particles.js        碎裂粒子：实例化四面体碎片爆开动画
src/ball-particles.js   环境粒子：屏幕四周 360 颗同色光点，随球色同步变色
src/textures.js         程序化贴图：四套行星地表
src/backdrop.js         天空穹顶、地面、网格、灯光、调色板淡化、媒体生命周期
src/hud.js              距离 / 进度 HUD、行星面板、GameOver / 胜利弹窗与关卡选择卡片
src/ui.js               界面层：主页 / 暂停 / 设置 / 倒计时 / 通关面板的显隐与控件回显（不含玩法）
src/audio.js            WebAudio 实时合成音效：落地 / 起跳 / 通关 / 死亡 / 按钮音 + 音量持久化
src/settings.js         设置持久化：音量 / 手势开关 / 灵敏度的 localStorage 读写与归一化
src/gesture-config.js   手势映射参数与灵敏度换算（被 hands.js 与 main.js 共用，避免主包引入 wasm 路径）
src/hands.js            摄像头手势：MediaPipe Hands 推理循环、21 点骨架回显、控球 / 握拳手势判定
src/error-overlay.js    启动失败提示（普通脚本，先于模块执行）
public/sky/             四颗行星的天空背景素材（3 段视频 + 1 张图）
public/models/          hand_landmarker.task（手势模型 7.5MB，本地托管免 CDN）
tools/make-cert.mjs     生成手机 https 用自签证书（npm run cert）
server.js               零依赖的本地静态服务器（ESM，支持 HTTP Range）
```

- `node_modules/three` — 本地 three.js（`importmap` 直接指向它，不依赖 CDN，可离线运行）
- `public/sky/` 里的背景素材收在 `public/` 下，避免 `npm install` 时被清掉
- `src/` 下全是 ES 模块：浏览器靠 `index.html` 里的 `importmap` 解析 `three` 与 `@mediapipe/tasks-vision`（手势模块本身是懒加载的 `import('./hands.js')`，不开手势就零开销）；`package.json` 声明了 `"type": "module"`，所以 Node 也能直接 import 这些模块做无头验证（`server.js` 因此同样写成 ESM）
- 模块之间只有单向依赖：`main.js` → `backdrop/ball/track/hud/textures/particles` → `config/scenes`，`ball.js` 只通过 `track.extend()` / `track.centerOf()` / `track.indexOf()` / `track.colorOf()` / `track.isLong()` / `track.recycle()` 访问轨道

## 调弹跳手感

`src/config.js` 里的常量：

- `GRAVITY` — 重力加速度（负值，越小越快下落），固定值，是竖直方向唯一的运动参数
- `BOUNCE_SPEED` — 每次落地后弹起的初速度，决定弹跳高度，也就决定滞空时间
- `JUMP_SPEED` — 手动触发时的初速度
- `MAX_AIR_JUMPS` — 一次腾空内最多累计推进的轨道排数，防止连点把球顶出屏幕
- 横向灵敏度 — `src/steer-config.js` 的 `steerScale()`：横扫屏宽 × span 刚好走完整条球道，span 随设置滑杆在 `MOUSE_SPAN_MAX`（迟钝）与 `MOUSE_SPAN_MIN`（灵敏）之间插值；触屏的 span 再乘 `TOUCH_SPAN_FACTOR`
- `STEER_MAX_X` — 球横向可移动的最大偏移（默认 3，刚好覆盖最外侧竖条中心）
- `STEER_SMOOTH` — 球追横向目标点的平滑系数，越小跟得越急
- `SHATTER_SECONDS` — 死亡动画时长，同时是 GameOver 弹窗的延迟
- `SHARD_COUNT` — 碎裂粒子的碎片数量
- `COMBO_VISIBLE_SECONDS` — 连击鼓励（PERFECT / GREAT）在屏幕上停留的时长，最后 0.45 秒淡出；期间再次落地只加数字
- `PERFECT_OFFSET` — 非居中落地的评价阈值：落点偏离轨道片中心不到这个距离显示 `PERFECT`，否则 `GREAT`
- `JUMP_COOLDOWN_LANDINGS` — 跳跃冷却：每推进 1 排，之后要再安全落地这么多次才能再跳（跳 2 排按两倍计）。冷却中按跳会播一声短促低音
- `LEVELS`（`src/levels.js`）— 每关的 `bounces`（20 / 40 / 80 / 160 / ∞）、`stripRun`（两个大块之间连刷几组竖条）、`trackMode`、`infinite` 标记，关卡难度都在这里调
- `BLACKHOLE_AHEAD` / `BLACKHOLE_CENTER_Y` / `BLACKHOLE_RADIUS` — 黑洞刷出时距球的纵深、盘心高度、捕获半径
- `BLACKHOLE_RESPAWN_GAP` — 错过黑洞后，球把它甩开多少单位就触发前跳重刷
- `BLACKHOLE_PARTICLES` — 吸积粒子数量
- `VICTORY_SUCK_SECONDS` — 进洞后的螺旋吸入动画时长，播完弹胜利窗口
- 前进速度不是常量：每次落地后由「到下一片轨道中心的 Z 距离 ÷ 本次滞空时间」算出，所以轨道越疏球越快；`Space` 跳跃同样不动前进速度，但会按「下一个轨道中心」反解竖直初速，让滞空时间恰好飞到原本瞄准中心之后的那一片轨道（落点固定比不跳远一个轨道）；跳跃后自动 `aimAtLanding()` 重算前进速度
- 中心得分阈值（默认 0.4）见 `src/main.js` `onLand`；环境粒子数量与范围见 `src/ball-particles.js`

## 轨道参数

- `DECK_HEIGHT` — 轨道面高度；`LANDING_Y = RADIUS + DECK_HEIGHT` 是球心的落地基准面
- `TRACK_WIDTH` — 长直板 X 方向宽度（6，是球直径的两倍）
- `LONG_PIECE_LEN` — 长直板与竖条在 Z 方向的长度（都是 6），碎裂组因此和长直板一样是「一整排占位」，只是被竖着切开
- `LANE_WIDTH_X` / `LANE_SPACING_X` — 竖条的 X 宽度（2）与中心间距（2.8，即竖条之间 0.8 的缝）；正对球道中心的那条就是实际落点条
- 大块与竖条组不严格交替：每次大方块后随机生成 `LEVELS[i].stripRun` 组竖条组（`squareCountdown`），各关密度不同
- `GAP_MIN` / `GAP_MAX` — 相邻两片之间缝隙的随机区间（2 ~ 5），也是决定球速快慢的唯一变量
- `PIECE_POOL` — 轨道片实例池大小（48 片，实测同时存活约 18 片）
- `AHEAD_COVERAGE` / `BEHIND_COVERAGE` — 身前预生成距离与身后保留距离；前者必须大于雾效 `FOG_FAR`，否则会看到轨道片凭空出现
- `TRACK_COLORS` — 粉 `#ff68fd`、黄 `#ffe528`、蓝 `#15befc`
- `REBASE_STEP` / `REBASE_LIMIT` — 世界坐标重置步长与触发阈值

## 无限轨道是怎么做的

思路是「固定资源 + 环形回收」，而不是不停 new 对象：

- 轨道交替出现两类结构：① 大块 = 一整块 6 宽 6 长的生死门，粉/黄/蓝随机一色，球必须同色才能压；② 竖条组 = 3 条 2 宽 6 长的竖条并排站在球道前方（竖着分，不是沿前进方向串排），粉、黄、蓝各一条、互不相同，压中谁就变成谁的颜色
- 竖条组是生死关卡：预生成覆盖 70 单位，大方块把球染成新色后，接下来若干组竖条中只有与球同色的一条安全，其余异色即碎，横向缝 = 坠空
- 大方块是染色点：按关卡设定的间隔出现（`LEVELS[i].stripRun`），把球染成新颜色，总是安全通过
- 「一片轨道 = 一个实例」：三类轨道只决定生成时的片数与配色，生成之后每片独立记录 `center` / `length` / `color`，独立生成、独立回收，不再整组搬移
- 所有轨道片共用一个 48 实例的 `InstancedMesh`，每片颜色走 `instanceColor`（逐实例着色），全程 1 个 draw call
- 环形缓冲用两个单调递增的序号：`pieceHead`（下一片要生成的序号）与 `pieceTail`（最早还活着的序号），实例槽位 = `序号 % PIECE_POOL`
- 生成：身前不足 `AHEAD_COVERAGE = 70` 就补一片，新片中心 = 上一片中心 − 上一片半长 − 随机缝隙 − 本片半长
- 回收：整片退到球身后 `BEHIND_COVERAGE = 30` 之外，就把长度清零（矩阵缩放成 0）并让出槽位；正在瞄准的落点片永不会被回收
- 因此实例数、几何体、材质、贴图全程恒定，运行 1 小时和 1 秒占用的显存/内存一样
- 只重写有变化的那一片，并用 `addUpdateRange()` 对 `instanceMatrix` / `instanceColor` 做局部上传（1 个实例 = 16 个 float 矩阵 + 3 个 float 颜色），避免整块 buffer 重传
- 地面是沿 `z` 均匀的圆盘，直接跟着球平移就等于无限大；网格按 `GRID_CELL` 取整对齐后跟随，看起来完全静止
- 主光和轮廓光放进 `lightRig` 组跟随球移动，阴影相机因此可以收紧到 `±8`，投影更锐利
- 固定正视角：相机不用任何轨道控制器，每帧由球深度显式定位 `camera.position.set(0, CAM_HEIGHT, depth + CAM_BACK)` + `camera.lookAt(0, LANDING_Y, depth - CAM_LOOK_AHEAD)`，横向钉在轨道中轴线（x=0）所以道路永远笔直向屏幕深处延伸；rebase 与重开关卡也无需再手动平移相机
- 球的自转按无滑滚动算：`rotation.x += vz * dt / RADIUS`（`vz` 为负，所以是朝前滚）
- `InstancedMesh` 必须设 `frustumCulled = false`：它的包围球只在首次剔除时算一次，之后实例位置变了也不会更新，否则跑远了整条轨道会被误剔除
- 球色由落点规则驱动：`MeshStandardMaterial` 不带贴图，初始色取开场大块的颜色；落在大方块上球被染成该方块的颜色，落在竖条上做同色判定（异色触发 `hooks.onShatter` 碎裂）

## 弹跳弧线与落点判定

竖直方向走解析解而不是逐帧积分，所以和帧率完全无关：

- 一段弹跳弧由这几个量确定：起跳时刻 `bounceTime`、起跳位置 `bounceDepth` / `bounceHeight`、起跳竖直速度 `bounceSpeed`、前进速度 `bounceVz`、滞空时间 `flightTime`
- 常规弹跳的滞空时间固定为 `flightTime = -2 * BOUNCE_SPEED / GRAVITY`（约 0.833 s）；手动跳跃后用 `flightTimeFrom(height, speed)` 解一元二次方程算出新的滞空时间
- 起跳瞬间先量出到下一片轨道中心的 Z 距离，再令 `bounceVz = 距离 / flightTime`，弧线的终点因此必然落在中心上
- 每帧把 `deltaTime` 切段推进：不够落地就整段推进；够落地就正好推进到落地时刻、触发碰撞，再用剩下的时间跑下一段弧，落地瞬间不会被帧长量化
- 位置每帧由闭式公式给出：`z = bounceDepth + bounceVz * t`、`y = bounceHeight + bounceSpeed * t + 0.5 * GRAVITY * t²`
- 不跳跃时弧线始终瞄准轨道片中心，弧长恰好把球送到中心，等效于旧版「碰撞时把 `bounceDepth` 赋成中心」的效果，且落点不回拉
- 手动跳跃只把弧线的 Z 起点搬到当前位置（`bounceDepth += bounceVz * elapsed`）并重算滞空时间，`bounceVz` 保持不变；滞空变长后落点会顺势超出原瞄准中心，可能压在更靠前的轨道片上，也可能掉进缝隙
- 落地瞬间用 `track.indexOf(落点Z, 横向位置)` 判定实际所在的轨道片：缝隙（纵向或横向）= 坠入太空；大块 = 染成该块颜色；竖条 = 比对球色，异色碎裂
- 中心得分：落地时横向偏差 < 0.4 判为中心命中，倍率翻倍（×2→×4→×8…），偏离重置 ×1；`src/ball-particles.js` 提供落地爆散（30颗）与环境漂浮粒子（360颗）

## 内存回收

- 每帧零分配：位置用预分配的 `Float64Array` 存，矩阵用复用的 `Matrix4` 写，不产生临时对象（用 `Float32Array` 会在长距离后累积舍入漂移，实测 35000 单位后偏差约 0.002，双精度下降到 1e-11）
- `RoomEnvironment` 生成完环境贴图后立即 `disposeSubtree()` + `pmrem.dispose()`，不留下一次性的临时场景
- `pagehide` 时遍历场景释放所有 geometry / material / texture，关闭 AudioContext 并 `renderer.dispose()`
- 坐标重置：跑过 `REBASE_LIMIT = 4096` 单位后，把整个世界（球、灯光、轨道片、波纹）按 `REBASE_STEP = 64` 的整数倍平移回原点附近，避免长时间运行后浮点精度下降导致抖动（相机每帧由球深度重算，无需参与平移）

## 行星动态背景

- 每跑 `SCENE_DISTANCE = 150` m 自动切到下一颗行星，循环顺序 Mars → Earth → Venus → Mercury
- 背景是半径 400 的天空穹顶（`BackSide` 球体，`fog: false`、`toneMapped: false`），视频用 `VideoTexture` 贴上去并跟随相机移动；视角已锁定，所以星空不再有视差转动
- 换景用双穹顶交叉淡化：新穹顶透明度 0 → 1（`SCENE_FADE_SECONDS = 1.6`，smoothstep），完成后旧穹顶隐藏、旧纹理释放
- 雾色、地面色、主光/轮廓光/波纹颜色随场景同步插值，每颗行星一套配色
- 轨道两侧的地表也随场景更换：四套程序化地表纹理（火星锈尘带陨坑、地球植被与水洼、金星硫磺云斑、水星灰色陨坑原），用 `RepeatWrapping` 平铺满整个地面
- 地表换景不走透明度，而是给地面材质注入第二个贴图槽：`onBeforeCompile` 里替换 `map_fragment`，用 `mix(texture2D(map), texture2D(mapB), uMix)` 做交叉淡化，避免透明地面带来的阴影/排序问题
- 轨道两侧的网格线按行星调色（`palette.grid`），换景时与雾色一起插值
- 右上角面板显示行星编号、名称、四条资料（Distance / Year / Temperature / Atmosphere）、下一站、到下次换景的进度条，以及可点击的行星列表手动跳转
- GameOver 窗口是 DOM 遮罩（`#gameover`）：模糊背景 + 淡入动画，显示死因与本次距离，「重新开始」按钮与所有死法共用同一个 `restart()`
- `server.js` 支持 HTTP Range（`206 Partial Content`），视频可以边下边播、可 seek

### 媒体生命周期

- 同一时刻最多持有 3 份媒体：当前场景 + 下一场景（预载）+ 正在淡出的场景
- 换景时立刻释放「既非当前、也非下一个、也非淡出中」的媒体；淡出结束后再释放淡出那份
- 释放时 `video.pause()` + 移除 `src` + `load()` 中断下载，并 `texture.dispose()` 释放显存
- 四张地表纹理是启动时一次生成的静态资源（各 1024²，常驻显存约 4 MB/张），不参与运行时回收；运行时回收只针对视频媒体

## 打开后看不到球？

页面左上/中部会显示具体原因。常见情况：

- 用了 `file://` 直接打开 `index.html` → 改用 `npm start` + http://localhost:5173
- 没装依赖 → 执行 `npm install`，确认 `node_modules/three/build/three.module.js` 存在
- npm 全局缓存目录不可写导致安装失败 → 改用工作区内缓存：`npm install --cache .npm-cache`
- 之前版本走 `cdn.jsdelivr.net`，该域名在部分网络下 SSL 握手失败 → 现已改为本地 `node_modules`，不再受影响
- 浏览器未开启硬件加速导致 WebGL 上下文创建失败 → 在浏览器设置中开启
