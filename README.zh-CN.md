# BriefBox（简匣）

<p align="center">
  本地优先的三栏 RSS 与公众号私人情报中心（常驻内存约 20 MB，零第三方 Python 依赖）。<br/>
  支持 Windows / macOS / Linux 原生桌面端、Docker 独立运行，或内嵌至 Glance 仪表盘。
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="https://github.com/yanic-lab/briefbox/releases">安装包下载</a> ·
  <a href="#4-chrome--edge-浏览器一键订阅插件">浏览器插件</a> ·
  <a href="#内置情报源整合包">情报源整合包</a> ·
  <a href="#briefbox-pro-桌面终身版">BriefBox Pro</a> ·
  <a href="./LICENSE">AGPL-3.0</a>
</p>

<p align="center">
  <a href="https://github.com/yanic-lab/briefbox"><img src="https://img.shields.io/github/stars/yanic-lab/briefbox?style=for-the-badge&label=%E7%82%B9%E4%BA%AE_Star_%E6%94%AF%E6%8C%81&color=24292f" alt="在 GitHub 点亮 Star 支持" height="28" /></a>&nbsp;&nbsp;<a href="#打赏支持与赞助位"><img src="https://img.shields.io/badge/%E5%BE%AE%E4%BF%A1%E8%B5%9E%E8%B5%8F-%E8%AF%B7%E4%BD%9C%E8%80%85%E5%96%9D%E6%9D%AF%E5%92%96%E5%95%A1-07C160?style=for-the-badge" alt="微信扫码赞赏作者" height="28" /></a>&nbsp;&nbsp;<a href="https://ko-fi.com/yanic"><img src="https://img.shields.io/badge/Ko--fi-Tip_the_Author-FF5E5B?style=for-the-badge" alt="在 Ko-fi 打赏支持作者" height="28" /></a>
</p>

<p align="center">
  <img src="./docs/images/briefbox-preview.png" alt="BriefBox（简匣）三栏阅读与私人情报中心界面" width="100%" />
</p>

> 想象在早晨 8:30 打开桌面上的私人情报中心，一杯咖啡的时间快速扫完订阅的 RSS 与微信公众号；遇到外刊或长文，接入大模型 API 即可一键翻译、总结要点、过滤水文。不知道订阅什么？已内置 61 个高质量领域情报源与实时订阅热榜。极客玩法：Docker 部署全功能开放，将 BriefBox 放到 Glance 标签页联动使用，配合 Chrome 插件随时添加订阅。

---

## 核心特性

- **RSS 与微信公众号同屏订阅**：支持 RSS / Atom / JSON Feed 与微信公众号直连订阅；配合 [`browser-extension`](./browser-extension) Chrome 插件可自动嗅探网页源、识别公众号文章并一键同步登录态（也支持接入 WeWe-RSS 等桥接服务）。
- **接入大模型 API 辅助阅读**：直连 DeepSeek、OpenAI、Gemini、Claude、通义千问、Ollama 或自动接管本地 Magpie 网关，支持列表标题翻译、AI 降噪过滤、单篇要点总结与段落双语对照。
- **五色划词高亮与笔记沉淀**：正文划词即可五色高亮、添加批注，或将 AI 总结一键存入笔记，支持全局检索与导出 Markdown。
- **内置 61 个领域信源与订阅热榜**：自带 4 套垂直领域情报包与 6 大分类高订阅量中英文热榜，安装即读，支持批量管理与 OPML 导入导出。
- **经典三栏、快捷键与阅读排版**：NetNewsWire 式三栏交互 + 网页全文提取，支持全键盘操作（`j`/`k`、`m`、`s`、`e`、`a`、`t`、`b`）、7 款深浅色主题、自定义强调色与霞鹜文楷/衬线字体调节。
- **约 20 MB 内存 · 三端灵活运行**：纯 Python 3.12 标准库 + 本地 SQLite WAL；提供原生桌面安装包、Docker 独立网页端，以及 [Glance](https://github.com/glanceapp/glance) 内嵌标签页（增删订阅自动双向同步 `.yml`）。

23 秒晨间情报阅读演示（建议开启声音）：

https://github.com/user-attachments/assets/c22d8809-4a62-489b-9079-d2e2abc8de08

---

## 打赏支持与赞助位

如果 BriefBox 帮你省下了每天筛读信息的时间，点亮仓库右上角的 **Star** 就是最直接的支持；也欢迎通过微信扫码或 **[Ko-fi (ko-fi.com/yanic)](https://ko-fi.com/yanic)** 请作者喝杯咖啡（如需桌面端 Pro 离线解锁码，请前往下方 [BriefBox Pro](#briefbox-pro-桌面终身版) 自动发货链接获取）：

<table>
  <tr>
    <td align="center" valign="middle" width="260">
      <img src="./docs/images/reward-code.jpeg" alt="微信赞赏码" width="160" /><br/>
      <strong>微信扫码赞赏</strong><br/>
      <sub>一杯晨间美式，支持项目持续维护</sub>
    </td>
    <td align="center" valign="middle" width="260">
      <a href="https://ko-fi.com/yanic"><img src="https://img.shields.io/badge/Ko--fi-ko--fi.com%2Fyanic-FF5E5B?style=for-the-badge" alt="Ko-fi" height="30" /></a><br/><br/>
      <strong><a href="https://ko-fi.com/yanic">Ko-fi 在线打赏</a></strong><br/>
      <sub>支持海外银行卡与 PayPal</sub>
    </td>
  </tr>
</table>

中英文 README 顶部开放 2 个品牌赞助展示位（适合开发者工具、云主机或 AI 产品）：

<table>
  <tr>
    <td align="center" width="260">
      <a href="https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry">
        <strong>赞助展示位 #1</strong><br/>
        <sub>空缺中 — 点击联系投放</sub>
      </a>
    </td>
    <td align="center" width="260">
      <a href="https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry">
        <strong>赞助展示位 #2</strong><br/>
        <sub>空缺中 — 点击联系投放</sub>
      </a>
    </td>
  </tr>
</table>

洽谈赞助请提交 [Sponsor Inquiry Issue](https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry)，或在 [ko-fi.com/yanic](https://ko-fi.com/yanic) 留言附上品牌 Logo 与跳转链接。

---

## 快速开始

### 1. 原生桌面客户端（Windows / macOS / Linux）

前往 [GitHub Releases](https://github.com/yanic-lab/briefbox/releases) 下载安装包，内置本地引擎与 SQLite 存储，**无需安装 Docker 或 Python**：

- **macOS**：`BriefBox_x.x.x_aarch64.dmg`（Apple Silicon）或 `BriefBox_x.x.x_x64.dmg`（Intel，支持 macOS 11+）
  - *macOS 首次打开说明*：开源安装包采用 Ad-hoc 签名（未接入 Apple 付费公证），将 `BriefBox.app` 拖入「应用程序」文件夹后，如提示“已损坏，无法打开”，在终端执行一次 `xattr -cr /Applications/BriefBox.app` 即可正常启动。
- **Windows**：`BriefBox_x.x.x_x64-setup.exe` 或 `.msi`
- **Linux**：`BriefBox_x.x.x_amd64.AppImage` 或 `.deb`

### 2. 集成到现有 Glance 目录（保留原有看板，仅新增标签页入口）

在包含 Glance `docker-compose.yml` 的目录下执行：

```sh
curl -fsSL https://raw.githubusercontent.com/yanic-lab/briefbox/main/install.sh | sh
```

**无侵入联动原则（含使用 AI Agent 自动部署时的注意事项）**：
- **完整保留原有 Glance 看板与首页顺序**：安装程序会先备份原始 `glance.yml`，**不会拆分、覆盖或重排你现有的任何 Glance 页面**（你原有的主看板依然保持为默认首页 `/`），仅在 `pages:` 列表**末尾追加一个 `- $include: reader.yml` 标签页入口**（`/reader`）。
- **切勿用仓库内的 `demo-glance/config/glance.yml` 覆盖现有的 `glance.yml`**。若手动配置或由 AI Agent 协助接入现有 Glance，请严格按最小变更接入：
  1. 将 [`app/static/briefbox.css`](./app/static/briefbox.css) 与 [`app/static/briefbox.js`](./app/static/briefbox.js) 放入 Glance 挂载的 `/app/assets` 目录，在 `glance.yml` 中配置 `server.assets-path: /app/assets` 并在 `document.head` 引入这两个静态文件；
  2. 将 [`demo-glance/config/reader.yml`](./demo-glance/config/reader.yml) 放入 Glance 配置目录，并在你原有 `glance.yml` 的 `pages:` 列表**末尾追加 `- $include: reader.yml`**（保留原有全部看板项）；
  3. 在 `docker-compose.yml` 中新增 `briefbox` 服务，将同一个 Glance 配置目录挂载到 `/app/config`、数据目录挂载到 `/app/data`。Glance 中原有的 `type: rss` 订阅会自动同步至 BriefBox，而在 BriefBox 内新建的分类/情报包默认仅保存在 BriefBox 内部，不会往 Glance 顶栏塞入额外标签页（如需同步为顶栏标签页可显式设置环境变量 `GLANCE_SYNC_CATEGORY_TABS=true`）。

如需卸载并完整恢复原始配置备份：

```sh
docker run --rm -v "$(pwd):/workspace" ghcr.io/yanic-lab/briefbox:latest uninstall --dir /workspace
```

### 3. Docker 独立部署

```sh
docker run -d \
  --name briefbox \
  --restart unless-stopped \
  -p 8282:8092 \
  -v "$(pwd)/briefbox-config:/app/config" \
  -v "$(pwd)/briefbox-data:/app/data" \
  ghcr.io/yanic-lab/briefbox:latest
```

启动后访问 `http://localhost:8282`。

### 4. Chrome / Edge 浏览器一键订阅插件

仓库 [`browser-extension/`](./browser-extension) 目录内置了免构建的轻量扩展（支持 Chrome / Edge / Arc / Brave）：

1. **安装**：下载或克隆本仓库代码，在浏览器打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`）→ 开启右上角 **「开发者模式」** → 点击 **「加载已解压的扩展程序」** → 选择 `browser-extension` 文件夹（建议固定到工具栏）。
2. **连接**：打开插件会自动连接本机正在运行的桌面端（`127.0.0.1:18092`）或本地 Docker 版（`localhost:8282`）；若连接远程自托管服务器，点击插件右上角 `⚙` 填入服务地址与 `ADMIN_TOKEN` 即可。
3. **日常用法**：
   - **网页 RSS 嗅探**：浏览任意博客、资讯站或 GitHub / Reddit / YouTube 页面时点击插件，自动识别订阅源并可指定或新建分类一键加订（未直接暴露标签的站点可点 `🔍 深度嗅探`）。
   - **公众号一键订阅**：首先在浏览器登录 `mp.weixin.qq.com`（免费注册的个人订阅号后台即可），点开插件按 **「⚡ 一键同步公众号登录凭证到 BriefBox」** 免抓包完成授权；之后打开任意 `mp.weixin.qq.com/s/...` 公众号文章即可一键识别并订阅该公众号。
   - **右键快捷加订**：在任意网页空白处或链接上右键选择 **「发现并订阅当前网页到 BriefBox」** / **「订阅此链接到 BriefBox」**，图标角标亮起 `✓` 即添加成功。

---

## 云端自托管服务器参考

BriefBox 常驻内存约 20 MB，1 核 1G 轻量云服务器即可 24 小时抓取并在多设备间同步阅读（香港或海外节点可直接拉取海外一手 RSS 源）：

| 服务商 | 参考配置 | 说明 | 链接 |
| :--- | :--- | :--- | :--- |
| **雨云 (RainYun)** | 香港 / 美国轻量云 1C1G | 免备案，支持月付，直连海外 RSS 信源 | [雨云轻量服务器](https://www.rainyun.com/MTMyNjUwMg==_) |
| **腾讯云** | 轻量应用服务器 2C2G | 提供新加坡、硅谷及国内节点，自带 Docker 镜像 | [腾讯云轻量特惠](https://curl.qcloud.com/AdldO2aB) |
| **阿里云** | 轻量应用服务器 2C2G | 云小站特惠，香港与海外节点适合与 Glance 同机部署 | [阿里云小站特惠](https://www.aliyun.com/minisite/goods?userCode=c9opz1yk) |
| **RackNerd** | 1C1G KVM 年付 VPS | 海外低价年付方案（约 \$11/年） | [RackNerd 年付方案](https://my.racknerd.com/aff.php?aff=22929) |

---

## 内置情报源整合包

左栏点击 `情报包`（`Packs`）可一键导入 4 套人工筛选的一手信源（共 61 个订阅源），[`./packs/`](./packs/) 目录下同时提供独立 `.opml` 与带行情组件的 Glance `.yml` 文件：

| 名称 | 覆盖范围 | 代表信源 |
| :--- | :--- | :--- |
| **AI 与大模型前沿** (`ai-frontier`) | 实验室动态、论文与大模型工程 | OpenAI、Anthropic、Hugging Face、Simon Willison、Karpathy、Lil'Log、LangChain、Latent Space、机器之心 |
| **美股宏观与加密投研** (`macro-markets`) | 美联储政策、美股财报、宏观与加密资产 | 美联储公告、Yahoo Finance、CNBC、MarketWatch、Marginal Revolution、Wolf Street、CoinDesk |
| **独立开发与产品出海** (`indie-builders`) | 产品发布、SaaS 工程实践、自托管 | Hacker News、Product Hunt、Indie Hackers、GitHub Blog、Pragmatic Engineer、阮一峰、少数派、selfh.st |
| **全球硬件与数码极客** (`hardware-geek`) | 芯片评测、Homelab、Apple 与 PC 硬件 | Ars Technica、The Verge、Tom's Hardware、Phoronix、ServeTheHome、MacRumors、9to5Mac、Hackaday、iFixit |

---

## BriefBox Pro 桌面终身版

Docker 与 Glance 自托管版全功能无限制开放；桌面客户端提供免费版与一次性离线买断的 Pro 版：

| 功能 | Docker / Glance 自托管版 | 桌面免费版 (`Free`) | 桌面端 Pro 版 |
| :--- | :---: | :---: | :---: |
| 三栏阅读、全文提取、五色高亮笔记与快捷键 | 不限 | 支持 | 支持 |
| AI 翻译 / 总结 / 过滤、公众号订阅 & 实时热榜 | 不限 | 支持 | 支持 |
| OPML 导入导出、7 款主题配色 & `EN / 中文` 切换 | 不限 | 支持 | 支持 |
| 活跃订阅源数量上限 | 不限 | 最多 20 个 | 不限 |
| 内置四大领域情报源包（61 源） | 完整一键导入 | 每包免费试用 3 源 | 完整一键导入 |
| RSA-2048 纯离线激活（免账号 / 零遥测） | - | - | 一次买断永久有效 |

**[获取 BriefBox Pro 终身离线激活码（\$19 一次买断 · Ko-fi 自动发货）](https://ko-fi.com/s/002c51449c)** —— 付款后即时下载激活包，复制 `BBPRO-...` 激活码，点击桌面端右上角 `FREE / PRO` 徽章粘贴即可离线激活。

---

## 开源协议

基于 [GNU Affero General Public License v3.0 (AGPL-3.0-only)](./LICENSE) 开源。  
商业闭源授权或合作请通过 GitHub Issue、[@yanic-lab](https://github.com/yanic-lab) 或 [ko-fi.com/yanic](https://ko-fi.com/yanic) 联系。
