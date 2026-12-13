# BriefBox（简匣）

<p align="center">
  本地优先的三栏 RSS 与私人情报中心（常驻内存约 20 MB，零第三方 Python 依赖）。<br/>
  支持 Windows / macOS / Linux 原生桌面端、Docker 独立运行，或内嵌至 Glance 仪表盘。
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="https://github.com/yanic-lab/briefbox/releases">安装包下载</a> ·
  <a href="#内置情报源整合包">情报源整合包</a> ·
  <a href="#briefbox-pro-桌面终身版">BriefBox Pro</a> ·
  <a href="./LICENSE">AGPL-3.0</a>
</p>

<p align="center">
  <a href="https://github.com/yanic-lab/briefbox">
    <img src="https://img.shields.io/github/stars/yanic-lab/briefbox?style=for-the-badge&label=%E7%82%B9%E4%BA%AE_Star_%E6%94%AF%E6%8C%81&color=24292f" alt="在 GitHub 点亮 Star 支持" height="28" />
  </a>
  &nbsp;
  <a href="#打赏支持与赞助位">
    <img src="https://img.shields.io/badge/%E5%BE%AE%E4%BF%A1%E8%B5%9E%E8%B5%8F-%E8%AF%B7%E4%BD%9C%E8%80%85%E5%96%9D%E6%9D%AF%E5%92%96%E5%95%A1-07C160?style=for-the-badge" alt="微信扫码赞赏作者" height="28" />
  </a>
  &nbsp;
  <a href="https://ko-fi.com/yanic">
    <img src="https://img.shields.io/badge/Ko--fi-Tip_the_Author-FF5E5B?style=for-the-badge" alt="在 Ko-fi 打赏支持作者" height="28" />
  </a>
</p>

<p align="center">
  <img src="./docs/images/briefbox-preview.png" alt="BriefBox（简匣）三栏阅读与私人情报中心界面" width="100%" />
</p>

---

## 核心特性

- **经典三栏布局**：延续 NetNewsWire 阅读交互（左栏订阅源、中栏列表检索、右栏阅读与网页全文提取），支持键盘快捷键（`j`/`k`、`m`、`s`、`e`、`v`、`r`）。
- **约 20 MB 内存占用**：仅依赖 Python 3.12 标准库与本地 SQLite WAL，无需额外部署数据库。
- **三种运行方式**：提供 Windows / macOS / Linux 原生桌面安装包（Tauri v2）、Docker 独立网页端，以及 [Glance](https://github.com/glanceapp/glance) 内嵌标签页。
- **Glance 配置双向同步**：在网页端增删订阅源或管理分类标签时，自动同步回写 Glance 的 `.yml` 配置文件。
- **内置信源包与双语界面**：自带 4 套垂直领域信源包（61 个一手源），支持 OPML 导入导出与右上角 `EN / 中文` 切换。

23 秒晨间情报阅读场景演示（建议开启声音）：

https://github.com/user-attachments/assets/c22d8809-4a62-489b-9079-d2e2abc8de08

---

## 打赏支持与赞助位

如果 BriefBox 帮你省下了每天筛读信息的时间，点亮仓库右上角的 **Star** 就是最直接的免费支持；也欢迎通过微信扫码或 **[Ko-fi (ko-fi.com/yanic)](https://ko-fi.com/yanic)** 请作者喝杯咖啡（赞赏纯属自愿；如需桌面端离线解锁码，请前往下方 [BriefBox Pro](#briefbox-pro-桌面终身版) 自动发货链接获取）：

<table>
  <tr>
    <td align="center" valign="middle" width="260">
      <img src="./docs/images/reward-code.jpeg" alt="微信赞赏码" width="160" /><br/>
      <strong>微信扫码赞赏</strong><br/>
      <sub>一杯晨间美式，支持项目持续维护</sub>
    </td>
    <td align="center" valign="middle" width="260">
      <a href="https://ko-fi.com/yanic">
        <img src="https://img.shields.io/badge/Ko--fi-ko--fi.com%2Fyanic-FF5E5B?style=for-the-badge" alt="Ko-fi" height="30" />
      </a><br/><br/>
      <strong><a href="https://ko-fi.com/yanic">Ko-fi 在线打赏</a></strong><br/>
      <sub>支持海外银行卡与 PayPal</sub>
    </td>
  </tr>
</table>

同时中英文 README 顶部开放 2 个品牌赞助展示位（适合开发者工具、云主机或 AI 产品）：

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

如需洽谈赞助展示位，请直接提交 [Sponsor Inquiry Issue](https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry)，或在 [ko-fi.com/yanic](https://ko-fi.com/yanic) 留言附上品牌 Logo 与跳转链接。

---

## 快速开始

### 1. 原生桌面客户端（Windows / macOS / Linux）

前往 [GitHub Releases](https://github.com/yanic-lab/briefbox/releases) 下载对应系统的安装包，无需安装 Docker 或编写配置文件：

- **macOS**：`BriefBox_x.x.x_aarch64.dmg`（Apple Silicon）或 `BriefBox_x.x.x_x64.dmg`（Intel）
  - *macOS 打开提示*：开源安装包采用 Ad-hoc 签名（暂未接入 Apple 付费公证），浏览器下载后如弹窗提示“已损坏，无法打开”，拖入「应用程序」文件夹后在终端执行一次 `xattr -cr /Applications/BriefBox.app` 即可正常启动。
- **Windows**：`BriefBox_x.x.x_x64-setup.exe` 或 `.msi`
- **Linux**：`BriefBox_x.x.x_amd64.AppImage` 或 `.deb`

下载试用后如果觉得顺手，欢迎在仓库右上角点一颗 **Star**，既能帮更多人发现 BriefBox，也能在 GitHub 动态中收到后续版本更新提醒。

### 2. 集成到现有 Glance 目录

在包含 Glance `docker-compose.yml` 的目录下执行：

```sh
curl -fsSL https://raw.githubusercontent.com/yanic-lab/briefbox/main/install.sh | sh
```

脚本会自动备份原有 `glance.yml`、复制前端静态文件到 `./assets`、写入 `briefbox` 服务并读取现有的 Glance RSS 订阅源。

如需卸载并恢复原有 Glance 配置备份：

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

启动后访问 `http://localhost:8282`，顶部可切换三款深色主题（`午夜青`、`深板岩`、`GitHub 深色`）。

---

## 云端自托管服务器参考

BriefBox 常驻内存约 20 MB，1 核 1G 的入门云服务器即可 24 小时稳定抓取并在手机、平板与电脑间同步阅读（海外或香港节点可直接拉取海外一手 RSS 源）：

| 服务商 | 参考配置 | 说明 | 链接 |
| :--- | :--- | :--- | :--- |
| **雨云 (RainYun)** | 香港 / 美国轻量云 1C1G | 免备案，支持月付，直连海外 RSS 信源 | [雨云轻量服务器](https://www.rainyun.com/MTMyNjUwMg==_) |
| **腾讯云** | 轻量应用服务器 2C2G | 提供新加坡、硅谷及国内节点，自带 Docker 镜像 | [腾讯云轻量特惠](https://curl.qcloud.com/AdldO2aB) |
| **阿里云** | 轻量应用服务器 2C2G | 云小站专享特惠，香港与海外节点适合与 Glance 同机部署 | [阿里云小站特惠](https://www.aliyun.com/minisite/goods?userCode=c9opz1yk) |
| **RackNerd** | 1C1G KVM 年付 VPS | 海外低价年付方案（约 \$11/年） | [RackNerd 年付方案](https://my.racknerd.com/aff.php?aff=22929) |

---

## 内置情报源整合包

左栏底部点击 `情报包`（`Packs`）可一键导入 4 套人工筛选的一手信源（共 61 个订阅源），[`./packs/`](./packs/) 目录下也提供了独立 `.opml` 与带行情组件的 Glance `.yml` 文件：

| 名称 | 覆盖范围 | 代表信源 |
| :--- | :--- | :--- |
| **AI 与大模型前沿** (`ai-frontier`) | 实验室动态、论文与大模型工程 | OpenAI、Anthropic、Hugging Face、Simon Willison、Karpathy、Lil'Log、LangChain、Latent Space、机器之心 |
| **美股宏观与加密投研** (`macro-markets`) | 美联储政策、美股财报、宏观与加密资产 | 美联储公告、Yahoo Finance、CNBC、MarketWatch、Marginal Revolution、Wolf Street、CoinDesk |
| **独立开发与产品出海** (`indie-builders`) | 产品发布、SaaS 工程实践、自托管 | Hacker News、Product Hunt、Indie Hackers、GitHub Blog、Pragmatic Engineer、阮一峰、少数派、selfh.st |
| **全球硬件与数码极客** (`hardware-geek`) | 芯片评测、Homelab、Apple 与 PC 硬件 | Ars Technica、The Verge、Tom's Hardware、Phoronix、ServeTheHome、MacRumors、9to5Mac、Hackaday、iFixit |

---

## BriefBox Pro 桌面终身版

Docker 与 Glance 自托管版本无任何限制；桌面客户端提供免费版与一次性离线买断的 Pro 版：

| 功能 | Docker / Glance 自托管版 | 桌面免费版 (`Free`) | 桌面端 Pro 版 |
| :--- | :---: | :---: | :---: |
| 三栏阅读、网页全文提取与快捷键 | 不限 | 支持 | 支持 |
| OPML 导入导出 & `EN / 中文` 切换 | 不限 | 支持 | 支持 |
| 订阅源数量上限 | 不限 | 最多 20 个 | 不限 |
| 内置四大领域情报源包 | 完整一键导入 | 每包免费试用 3 源 | 完整一键导入 |
| RSA-2048 纯离线激活（免账号 / 零遥测） | - | - | 一次买断永久有效 |

**[获取 BriefBox Pro 终身离线激活码（\$19 一次买断 · Ko-fi 自动发货）](https://ko-fi.com/s/002c51449c)** —— 付款后即时下载激活包，复制其中的 `BBPRO-...` 激活码，点击桌面端左下角 `FREE / PRO` 徽章粘贴即可本地离线激活。

---

## 开源协议

基于 [GNU Affero General Public License v3.0 (AGPL-3.0-only)](./LICENSE) 开源。  
商业闭源授权或合作请通过 GitHub Issue、[@yanic-lab](https://github.com/yanic-lab) 或 [ko-fi.com/yanic](https://ko-fi.com/yanic) 联系。
