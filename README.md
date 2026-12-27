# Steam 游戏速查面板 · Steam 客户端专用扩展

> ⚠️ **本插件只适合直接放入 Steam 客户端使用，不适用于 Chrome / Edge 等普通浏览器。**
> **唯一安装方法**：在 Steam 客户端选择任一链接 → 按住 `Ctrl` + 右键 → 选择「在新选项卡中打开」→ 在地址栏输入 `chrome://extensions` → 打开 Steam 客户端浏览器的扩展管理 → 将下载的 `.crx` 文件拖入，即完成安装。详见下方 [安装](#安装唯一方法)。

打开任意 Steam 商店游戏页时，在页面右侧自动插入一个信息面板，展示七项内容：

| # | 功能 | 数据源 | 说明 |
|---|------|--------|------|
| 1 | 史低价格 | **Steam 国区口径**：ITAD（需 key，取 Steam 档位 `storeLow`）→ 本地观测累积 | 给出 Steam 国区史低，同时显示国区/美区当前价与折扣。v1.1.6 起已移除 CheapShark 数据源（其接口在扩展环境稳定返回 429） |
| 2 | 家庭库是否已有 | **Steam 客户端本地文件**优先，网页登录态补充 | 区分「本人拥有」「家庭共享借入」「未拥有」 |
| 3 | DLC 是否单独下载 | Steam appdetails 的 dlc 列表 | 逐条列出 DLC，区分「原声/画集类独立下载项」与「随本体安装项」 |
| 4 | 是否在 XGP 会员库 | 内置 Game Pass 目录（631 款）+ 超过 24 小时自动更新 | 本地离线比对，命中即显示匹配的目录名称 |
| 5 | 是否有 D 加密 | **Steam 商店页官方披露节点**（`div.DRM_notice`，零网络） | 直接读 Valve 强制发行商填写的「包含第三方 DRM: …」字段；无该节点即未披露。PCGamingWiki / SteamDB 仅在页面未就绪时兜底 |
| 6 | 是否在 Epic 免费过 | **内置 Epic 免费历史快照**（`epic-free-history.json`，离线，超过 24 小时自动更新） | 完全以该快照为准，不再查 ITAD。按 Steam appid 精确匹配；仅对没有 appid 的记录做名称与版本后缀匹配（如「Dishonored」↔「Dishonored - Definitive Edition」）。命中即显示「曾免费 / 当前免费中 / 即将免费」+ 次数与时段，并标注命中方式。免登录、无需 key |
| 7 | Steam Deck 兼容性 | **Steam 官方兼容性接口** `resolved_category` | 只显示「已验证 / 可玩 / 不支持」，不点击商店页「了解更多」，也不读取平均帧率。接口结论在 CN/US/TR/DE 下一致，不依赖账号是否显示 Deck 区块；页面有官方文案时作兜底。结果缓存 24 小时。注：接口 `frame_resolved_*` 中的 frame 指 Valve 新硬件「Steam Frame」，与帧率无关 |

### 功能 6 的 Epic 免费匹配（v1.1.11：完全以离线快照为准）

原实现只查 ITAD `/games/giveaways/v1`，该端点收录的是第三方限时赠送 / bundle（Humble、Fanatical、GOG 等），
而 Epic 官方每周喜加一在 ITAD 里记成「Epic 商店（shop 16）0 元 / -100%」的价格记录，
因此无论怎么改字符串匹配都查不到（典型症状：`Dishonored` 在 Epic 送过却显示「未在 Epic 免费」）。

现在**完全以 `epic-free-history.json` 离线快照为准**（708 条，覆盖 2018-12 ~ 2026-12；其中 603 条带精确
Steam appid，其余 105 条按名称匹配）：

- 名称归一化：大小写、标点、HTML 实体、`®™©` 统一。
- 版本后缀白名单：仅当长标题比短标题多出的词全为版本修饰词（如 `Definitive Edition`、`Enhanced Edition`、
  `Game of the Year Edition`）时才认作同一款游戏，因此 `Dishonored` ↔ `Dishonored - Definitive Edition` 命中，
  而 `Dishonored` ↔ `Dishonored: Death of the Outsider`、`Subnautica` ↔ `Subnautica: Below Zero` 不命中。
- **防误配**：带 appid 的记录只按 appid 判定，不参与名称近似匹配；短于 6 字符或 8 字符以内的单词名
  不参与近似匹配，避免把同名 / 续作 / DLC 误判成免费。

面板详情会显示「命中记录 / 匹配方式 / 免费次数 / 最近时段 / 数据范围」，便于核对。

### 两个离线数据库的 24 小时自动更新（v1.1.11）

打开任意 Steam 商店页时，后台会先检查 `epic-free-history.json` 与 `xgp-catalog.json` 的 `updated`
字段；**距今超过 24 小时就先更新数据库再做判定**（Chrome/Edge 下另有每 24 小时的 alarm）。

| 数据库 | 更新来源（按顺序回退） | 存储位置 |
|---|---|---|
| Epic 免费快照 | 仓库每日 CI（`update-epic-history.yml`）生成的 `epic-free-history.json` → jsDelivr CDN → raw.githubusercontent.com → 实时解析 nerdzap Epic 免费历史页 | `chrome.storage.local.epicHistory` |
| XGP 游戏目录 | `catalog.gamepass.com` sigls → `displaycatalog.mp.microsoft.com` 批量换名（6 组并发） | `chrome.storage.local.xgpCatalog` |

- 仓库的 `update-epic-history.yml` 每天 UTC 03:00（北京时间 11:00）抓取 Epic 免费历史并更新快照，
  仅在有新增赠送时提交；因此扩展端通常一个 JSON 请求即可拿到最新快照。
- 远端不可用时自动回退到直连 nerdzap 解析；全部失败则沿用本地快照，并在 1 小时内冷却重试，
  不会每次开页都重复请求。
- 更新后的结果缓存键带上快照 `updated` 日期，所以数据库一更新，旧的「未免费 / 不在库」结论立即失效，
  无需手动清缓存。
- ITAD key 现在只用于功能 1 的国区史低，与 Epic / XGP 无关。

### 功能 7 的兼容性读取（v1.1.9）

Steam 商店页是否渲染 Deck 兼容区块取决于账号商店地区 / 客户端上下文，部分账号看不到。扩展改为直接读官方接口 `ajaxgetdeckappcompatibilityreport` 的 `resolved_category`，因此所有账号显示一致：

| 接口值 | 面板显示 |
|---|---|
| 3 | 已验证 |
| 2 | 可玩 |
| 1 | 不支持 |
| 0 / 无数据 | 未评级 / 无数据 |

- 不再点击「了解更多」，不再读取或显示平均帧率，也不会因误点评测面板链接跳转到 Steam 新闻页。
- 接口失败时退回到页面上的官方兼容性文案；两者都没有才显示「未评级 / 未提供」。
- 结论缓存 24 小时，点面板「重新检测」可立即复查。

## 安装（唯一方法）

**本插件仅支持 Steam 客户端内置浏览器，没有 Chrome / Edge 侧载、Millennium / Extendium 等其他安装方式。请严格按以下步骤操作：**

1. 到 [Releases](https://github.com/jmac1990cn/steam-info-panel/releases) 下载最新的 `.crx` 文件（例如 `steam-info-panel-1.1.11.crx`）。
2. 在 **Steam 客户端**中选择任一链接，**按住 `Ctrl` 再右键**，在菜单中选择 **「在新选项卡中打开」**（Open in New Tab）。
3. 在新打开的选项卡地址栏中输入 `chrome://extensions` 并回车，打开 **Steam 客户端浏览器**的扩展管理页面。
4. 将下载好的 `.crx` 文件**拖入**该扩展管理页面，按提示确认，即完成安装。

> Steam 客户端基于 Chromium（CEF），上述入口是进入其扩展管理页面的唯一方式。普通 Chrome / Edge 浏览器不适用；本仓库源码包（zip）也不是安装介质，请勿按常规浏览器扩展的方式加载。
>
> 本仓库**不含** `.pem` 打包私钥：`.pem` 用于保持同一扩展 ID，属私密文件，请自行保管、勿上传公开仓库。CRX 由 CI 自动构建并发布到 Releases，扩展 ID 保持一致，覆盖更新可保留设置与缓存。

## 本地家庭库数据（离线判定，推荐配置）

在面板底部 **「⚙ 设置」** 中导入 Steam 客户端的两个本地文件后，即使不登录网页版，也能判定「本人拥有」与「家庭共享借入」：

| 文件 | 路径 | 作用 |
|---|---|---|
| `packageinfo.vdf` | `Steam\appcache\packageinfo.vdf` | 按 package 的 `owner` 字段区分本人与借入（**推荐，能识别家庭共享**） |
| `localconfig.vdf` | `Steam\userdata\<steamid>\config\localconfig.vdf` | 本人库中的 appid 清单 |

判定规则：把出现次数最多的 `owner` 视为本人 SteamID，其余 owner 名下的游戏标记为「家庭共享借入」。导入的数据保存在本地浏览器存储中，不会上传。

## 国区史低配置

- **精确国区史低**：在 [isthereanydeal.com/apps/my](https://isthereanydeal.com/apps/my/) 免费注册获取 API key（登录后进入 My Apps 创建应用即得），填入面板底部 **「⚙ 设置」** → 该项显示 Steam 商店（`shop 61`）在中国区的历史最低价（ITAD 的 `storeLow`）
- **未配置 key**：插件会把每次访问时抓到的国区当前价记录下来，累积成「本地观测最低价」，并注明观测起始日期
- **v1.1.6 起**：移除 CheapShark 数据源，史低统一由 ITAD 提供。原因：其 `/games?steamAppID` 端点对通用浏览器 UA 稳定返回 429 `API misuse`，而扩展 `fetch` 中 `User-Agent` 属 forbidden header 无法可靠覆盖，重试与冷却都无意义
- **v1.1.9 起**：功能 7 改为只显示 Deck 兼容性结论，不再点击「了解更多」读取帧率（详见上文「功能 7 的兼容性读取」）
- **v1.1.10 起**：功能 6 改为「内置 Epic 免费历史快照 + ITAD 在线补充」，修复 Epic 送过却显示「未在 Epic 免费」的问题
- **v1.1.11 起**：功能 6 完全以 `epic-free-history.json` 离线快照为准（移除 ITAD 在线补充）；Epic 快照与 XGP 目录均在超过 24 小时后于打开商城页时先自动更新（详见上文「两个离线数据库的 24 小时自动更新」）
- 若 Steam 在国区当前无在售（ITAD 不返回 Steam 档位），自动回退为「ITAD·全商店」史低并在面板标注，避免把第三方商店价误当成 Steam 史低

### ITAD 接口调用方式（v1.0.1 修正）

ITAD API v2 的取数是两步，**方法不能搞错**：

| 步骤 | 方法 | 端点 | 说明 |
|---|---|---|---|
| 1 | `GET` | `/games/lookup/v1?key=&appid=` | Steam appid → ITAD 游戏 UUID（返回 `{found, game:{id}}`） |
| 2 | `POST` | `/games/prices/v3?key=&country=CN&shops=61` | body 为 UUID 的 JSON 数组，返回 `historyLow`（all/y1/m3）与 `deals[]`（含 `price` / `storeLow` / `cut`） |

**405 排查**：`prices/v3`、`historylow/v1`、`storelow/v2` 等端点只接受 `POST`，用 `GET` 调用会返回 `405 Method Not Allowed`；`lookup/v1` 则是 `GET`。旧版代码还引用了不存在的 `/games/lowest/v2`（404）。v1.0.1 已全部改用正确链路。

**403 排查**：key 未填、无效或过期；少部分端点需要在 ITAD 后台申请额外授权。


## 面板内嵌设置（Steam 客户端专用）

Steam 客户端基于 CEF，其扩展选项页不可用，点击「扩展程序选项」会让客户端闪退；扩展管理入口只能按上方步骤用 `chrome://extensions` 进入。
因此 v1.0.2 起把常用设置搬进了商店页的侧边面板：面板底部 **「⚙ 设置」** 可展开，内嵌提供

- ITAD API key 的填写与保存（走 `getSettings` / `setSettings` 消息，与选项页同一份数据）
- 一键清除全部缓存并重新检测
- 「完整设置页」入口（**仅普通浏览器环境可用**；Steam 客户端下只给出提示，不尝试跳转）

同时 v1.0.2 移除了 `options_ui.open_in_tab`，避免扩展自动新开选项标签页触发客户端异常。

> **Steam 客户端里请一律使用面板内的「⚙ 设置」，不要点击扩展的「选项」。**

## Game Pass 目录每周更新

- 插件内置 631 款目录（2026-09-15 抓取），开箱即用
- 超过 24 小时自动更新：打开商店页、扩展唤醒或点击「重新检测」时按 `updated` 判断，Steam 客户端（无 `chrome.alarms`）同样生效
- 面板底部「⚙ 设置」中可手动点击「在线更新目录」立即刷新（6 组并发换名，通常数十秒）

## 已知局限

- **家庭共享**无 Steam 官方接口：本地 `packageinfo.vdf` 判定最准；仅靠网页时是综合推断
- **DLC 下载方式**为启发式判定：准确结论需看 SteamDB 的 DLC 页，确认该 DLC 的 depot 是否挂在本体 app 之下
- **XGP 目录**来自 Game Pass 主机全量目录，未单独区分 PC 阵容
- **D 加密**直读 Steam 商店页原生披露节点 `div.DRM_notice`（「包含第三方 DRM: Denuvo」）—— Valve 的官方字段，**零网络、零第三方依赖**（不再受 SteamDB 451 / PCGW 失败影响），Steam 客户端 CEF 下同样有效。该节点不存在即表示 Steam 未披露第三方 DRM。仅当页面 DOM 未就绪时才降级到 PCGamingWiki / SteamDB 兜底。DRM 结果缓存 24 小时，换游戏或点「重新检测」清空缓存后才会重新判定
- 本地观测史低的准确性取决于你访问该游戏页的频次，早期可能偏高
- **Steam 客户端里无法打开扩展选项页**：该环境的扩展选项页不可用，点「扩展程序选项」会导致客户端闪退。请改用面板内的「⚙ 设置」（v1.0.2 起提供）
- 年龄分级游戏在未通过年龄验证时，商店页会先跳 `/agecheck/`，此时面板不注入（需先在页面完成年龄确认）

## 目录结构

```
steam-info-panel/
├── manifest.json          # MV3 清单
├── background.js          # 后台服务：跨域请求、VDF 解析、缓存、24h 数据库更新
├── content.js             # 页面注入与面板渲染
├── content.css            # 面板样式（Steam 深色风格）
├── epic-free-history.json # 内置 Epic 免费历史快照（708 条，24h 自动更新）
├── xgp-catalog.json       # 内置 Game Pass 目录（631 条，24h 自动更新）
├── options.html / .js     # 选项页：缓存、ITAD key、本地数据导入、目录更新
└── icons/                 # 扩展图标
```

## 权限

- `storage`、`alarms`
- 跨域访问：`store.steampowered.com`、`api.steampowered.com`、`steamdb.info`、`www.pcgamingwiki.com`、`catalog.gamepass.com`、`displaycatalog.mp.microsoft.com`、`api.isthereanydeal.com`、`cdn.jsdelivr.net`、`raw.githubusercontent.com`、`nerdzap.com`

缓存时效：价格 6 小时 · 库存 10 分钟 · DLC / GamePass 12 小时 · DRM 24 小时 · Epic 免费 24 小时 · Steam Deck 兼容性 24 小时 · Epic 快照与 Game Pass 目录超过 24 小时自动更新。

## 自动构建与发布

本仓库已配置 GitHub Actions（`.github/workflows/build-release.yml`）：**给仓库打 `vX.Y.Z` 格式的 tag 并推送，CI 会自动打包并发布到 [Releases](https://github.com/jmac1990cn/steam-info-panel/releases)**。也可在 Actions 页面手动触发（填入版本号）。

- 安装产物：`steam-info-panel-X.Y.Z.crx` —— **唯一可用于安装的产物**，下载后按上方「安装」步骤拖入 Steam 客户端扩展管理页
- 同时发布 `steam-info-panel-X.Y.Z.zip`：源码整目录压缩（`manifest.json` / `*.js` / `*.html` / `*.css` / `xgp-catalog.json` / `icons/`），仅供备份 / 查阅，**不是安装介质**
- 自动排除：`dist/`、`backup/`、`DEVLOG.md`、`.pem` 私钥、`.git`、`.github`
- 包内 `manifest.json` 的 `version` 会被自动同步为该次 tag 的版本号

> **CRX 自动打包已启用**：把本地 `steam-info-panel.pem` 内容存入仓库 Secrets（`CRX_PRIVATE_KEY`），CI 即自动生成 `steam-info-panel-X.Y.Z.crx` 一并发布（扩展 ID 与本地 `.pem` 一致，设置/缓存可跨版本保留）。私钥仅存于 Secrets，不进代码仓库。

### 发布步骤

```bash
# 本地改完代码后
git add -A && git commit -m "描述"
git push

# 打 tag 即触发自动构建与发布
git tag v1.1.0
git push origin v1.1.0
```
