# 祝尼魔提醒 · Junimo Alerts

DSH 网页界面的角落宠物插件。宠物是星露谷的祝尼魔，主要用途是**在会话需要你处理、或回复结束时提醒你**，可选接入模型给每轮回复生成一句话摘要。

- 不读取、不上传任何数据，不联网（AI 播报关闭时）
- 所有素材内嵌在 `client.js`，无外部文件、无 CDN 依赖
- 声音、动画、气泡全部本地运行

![提醒卡片](docs/card-recap.webp)

*上图为实际运行截图：祝尼魔 + 表情气泡 + 展开后的卡片（第一行会话名，第二行摘要）。*

---

## 功能

### 1. 提醒

| 触发条件 | 表现 |
| --- | --- |
| 某个会话出现**审批 / 权限请求** | "!"气泡（常驻直到处理完）+ 原声两声啾 |
| 某个会话**回复完成** | 笑脸气泡 + 原声升调三声啾 |
| 审批出现后 **90 秒**仍未处理 | 「啾啾、啾啾」四声 + 卡片「会话名 / 审批还在等处理」，每 90 秒最多一次 |
| 会话处于 running，但**转录连续 4 分钟没有新内容** | "?"气泡 + 四声啾 + 卡片「会话名 / 会话好像卡住了」 |

**"卡住"的判定**：不是看运行时长，而是看转录是否还在增长。数据由宿主读取会话事件流得出（`POST /api/junimo-pet/activity`），有输出就不算卡住；读不到数据时不报警，避免误报。

**提醒的撤回**：会话一旦有进展（回复落地、审批被处理、转录继续增长），提醒卡片自动消失，并恢复成提醒出现之前的那张卡片（通常是上一轮的摘要）。

### 2. AI 播报（默认关闭）

每轮回复结束时，调用**你指定的模型**生成一句话摘要，显示在卡片里。

- 第一行：会话名
- 第二行：一句话结论（≤30 字）
- 点开卡片可展开最多 3 条要点

**关闭时零消耗**：不读会话、不发请求、不加载模型列表。蹦跳、声音、表情、两条提醒全部照常工作。

**模型独立于会话**：在菜单里选择 provider / 模型并保存，主对话换模型不会影响它。

### 3. 智能体工具 `junimo_emote`

模型可以让祝尼魔做表情、发声、显示一句话：

```json
{ "emote": "heart", "sound": "done", "note": "测试全过了" }
```

- `emote`：12 个游戏表情之一（`alert` / `question` / `heart` / `sleep` / `happy` / `x` / `note` / `angry` / `blush` / `pause` / `sad` / `game`）
- `sound`：`none` / `alert` / `done` / `hello` / `error`
- `note`：可选，≤40 字，显示在卡片里

---

## 交互

| 操作 | 效果 |
| --- | --- |
| 拖动 | 移动位置，坐标保存在 `localStorage` |
| 左键点击 | 啾一声 + 随机表情；若卡片被叉掉过，则重新常显 |
| 右键 | 打开菜单 |
| 点菜单外部 / Esc | 关闭菜单 |

### 右键菜单

| 菜单项 | 说明 |
| --- | --- |
| 声音 | 声音总开关 |
| 试听提醒 | 播放一遍审批提示音，不受静音开关影响 |
| 颜色 | 8 种：绿 / 黄 / 橙 / 红 / 粉 / 紫 / 蓝 / 青 |
| 心情气泡 | 关闭后不再随机冒表情，功能性气泡保留 |
| 静止 | 停止蹦跳，换成一张站立帧；声音和气泡照常 |
| AI 播报 | 默认关闭。打开时展开模型列表 |
| 模型 | 选择 AI 播报使用的 provider / 模型，选中即保存 |
| 大小 | 72 / 96 / 128 px，卡片与气泡同步缩放 |

菜单默认向上展开，空间不足时自动改为向下 / 右 / 左，并限制在视口内。菜单打开时表情气泡自动隐藏。

### 卡片

- 出现后常显，之后仅在鼠标悬停于祝尼魔时显示
- 右上角叉号可立即关闭
- 关闭后：鼠标移上去会重新显示，移开消失；点击祝尼魔可再次常显
- 默认在祝尼魔下方，空间不足时换到上方 / 右 / 左
- 拖动祝尼魔时卡片跟随重新定位
- 点击卡片可展开 / 收起要点

---

## 声音

使用游戏原声 `junimoMeep1`（单个音效，内嵌为 base64 WAV，约 17 KB），通过变速和重复组合出不同提示：

| 场景 | 处理 |
| --- | --- |
| 审批出现 | 原调两声 |
| 回复完成 | 升调三声（1.0 / 1.12 / 1.26 倍速） |
| 两条"催"提醒 | 四声（1.02 倍速，分两组） |
| 点击宠物 | 略升高一声 |
| 出错 | 降调两声 |

浏览器要求用户手势后才能播放音频，页面首次点击 / 按键之后声音才会解锁。音频解码失败时退回 WebAudio 合成的音型。

---

## 视觉

- **像素画**：取自游戏 `Junimo.xnb` 的 8 帧跳跃循环，16×16 一帧，运行时展开为 SVG `rect`（`shape-rendering: crispEdges`）
- **表情气泡**：取自游戏 12 张表情贴图，14×14 格，无尾巴
- **字体**：内嵌 Zpix（最像素），子集化后约 216 KB，base64 内嵌
- **动画**：跳跃与气泡由 JS 定时器驱动，不使用 CSS 动画

---

## AI 播报的实现与成本

### 上下文控制

| 手段 | 数值 |
| --- | --- |
| 摘录总上限 | 2400 字 |
| 单轮正文上限 | 700 字 |
| 参与摘录的轮数 | 最多 6 轮，从最新一轮往前取，整轮进整轮出 |
| 每轮工具条目 | 最多 8 条，附在 `[动作]` 行 |
| 系统提示 | 249 字 |
| 输出上限 | `maxTokens: 220` |

每轮摘录会附带一行 `[动作]`，列出该轮调用的工具和涉及的文件，用较少字数保留关键信息。

单次成本约为：输入上限 2000 token（通常 800–1500），输出通常 80–150 字。

### 模型选择

模型目录来自 `ctx.llm.listProviders()` 和 `ctx.llm.listModels(provider)`，仅在首次打开选择器时请求一次，之后内存缓存。真实目录为空时退到内置兜底项（标记 `fallback: true`）。

失败（超时、模型不可用、余额不足）时不显示卡片，仅在浏览器控制台输出一行原因。

---

## 安装

### 从 GitHub 安装

```bash
git clone https://github.com/err510/dsh-junimo-pet.git
```

然后在 DSH 中执行：

```
plugin_manager → install_bundle → <克隆下来的 junimo-pet 目录绝对路径>
```

例如：

```
/Users/<用户名>/dsh-junimo-pet
```

安装时 DSH 会以 `link:` 方式把该目录接入当前 profile，因此**不要删除或移动克隆目录**，否则插件会失效。

更新：

```bash
cd junimo-pet && git pull
```

修改 `client.js` 后刷新页面即可生效；修改 `host.js` 或 `index.js` 需重启 DSH。

### 卸载

```
plugin_manager → remove_bundle → @local/dsh-junimo-pet
```

---

## 目录结构

```
junimo-pet/
├── package.json        # bundle 清单（dsh.bundle.patch + dsh.client）
├── cordis.patch.yml    # 插件注册行
├── index.js            # Host 入口：注册路由与工具
├── host.js             # Host 实现：读会话、调模型、命令队列、活动探测
├── client.js           # 浏览器侧全部实现
├── icon.svg            # 插件图标
├── locale/             # 插件列表名称与简介
├── docs/               # 截图
├── test/
│   ├── nudge-timeline.mjs   # 提醒时序测试（假时钟）
│   └── excerpt-budget.mjs   # 摘录预算测试
├── LICENSE
└── README.md
```

---

## 宿主接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/junimo-pet/summary` | 入参 `{sessionId, title, provider, model}`，返回 `{ok, line, points}` |
| `POST` | `/api/junimo-pet/activity` | 入参 `{sessions: [id]}`，返回每个会话的静默毫秒数 |
| `GET` | `/api/junimo-pet/commands?since=N` | 取 `junimo_emote` 命令队列 |
| `GET` | `/api/junimo-pet/models` | provider / 模型目录 |
| `GET` | `/api/junimo-pet/health` | `{ok, llm}` |
| `GET` | `/api/junimo-pet/diag` | 诊断信息 |

读会话：`ctx.get('sessionQuery').readSurface(sessionId)`；调模型：`ctx.get('llm').stream(...)`；HTTP：`ctx.webServer.register`；工具：`ctx.get('tools').register`。

---

## 实现要点

- **提醒来源**：合并 `ctx.sessions.status`、`uiSession.sessionStatus`、`uiSession.pendingInteractions` 三处快照，订阅变化并以 900 ms 轮询兜底
- **首次不触发**：页面加载时先记录各会话现状，只有状态真正变化才提醒
- **计时起点**：90 秒从状态实际变化的时间戳算起
- **两种会话 id 形式**：`session-<uuid>` 与裸 `<uuid>`，请求时自动兼容
- **悬浮层**：注册到 `shell.overlay`，容器 `pointer-events: none`，宠物本体 `pointer-events: auto`

---

## 测试

```bash
node test/nudge-timeline.mjs    # 25 项断言
node test/excerpt-budget.mjs
```

`nudge-timeline.mjs` 用同步假时钟驱动真实 `client.js`，将 90 秒和 4 分钟压缩到毫秒级，覆盖审批提醒、卡住提醒、长任务不误报、提醒撤回与卡片恢复等场景。

---

## 版权

- **游戏素材**：祝尼魔像素帧、12 张表情气泡、`junimoMeep1` 音效均取自 Stardew Valley，版权归 ConcernedApe 所有。本插件仅供个人使用，仓库不对这些素材授予任何权利。
- **Zpix 像素字体**：SIL Open Font License 1.1
- **代码**：MIT，见 `LICENSE`
