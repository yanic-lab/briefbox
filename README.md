# BriefBox

<p align="center">
  Local-first 3-pane RSS, newsletter &amp; personal intelligence desk (~20 MB RAM, zero external Python dependencies).<br/>
  Available as a native desktop app (macOS, Windows, Linux), standalone Docker container, or embedded Glance tab.
</p>

<p align="center">
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="https://github.com/yanic-lab/briefbox/releases">Releases</a> ·
  <a href="#4-chrome--edge-browser-extension">Browser Extension</a> ·
  <a href="#feed-packs">Feed Packs</a> ·
  <a href="#briefbox-pro">BriefBox Pro</a> ·
  <a href="./LICENSE">AGPL-3.0</a>
</p>

<p align="center">
  <a href="https://github.com/yanic-lab/briefbox"><img src="https://img.shields.io/github/stars/yanic-lab/briefbox?style=for-the-badge&label=Star_on_GitHub&color=24292f" alt="Star BriefBox on GitHub" height="28" /></a>&nbsp;&nbsp;<a href="https://ko-fi.com/yanic"><img src="https://img.shields.io/badge/Ko--fi-Tip_the_Author-FF5E5B?style=for-the-badge" alt="Tip on Ko-fi" height="28" /></a>&nbsp;&nbsp;<a href="#sponsors--support"><img src="https://img.shields.io/badge/WeChat-Tip_via_QR-07C160?style=for-the-badge" alt="WeChat Tip QR Code" height="28" /></a>
</p>

<p align="center">
  <img src="./docs/images/briefbox-preview.png" alt="BriefBox 3-Pane Personal Intelligence Center" width="100%" />
</p>

> Picture opening your personal intelligence desk at 8:30 AM and catching up on RSS feeds and WeChat Official Accounts over a cup of coffee—with your own LLM API plugged in for 1-click translation, summaries, and noise filtering. Not sure what to follow? Start right away with 61 built-in domain sources and live subscription rankings. Geek setup: deploy via Docker with all features unlocked, embed BriefBox inside a Glance tab with two-way sync, and add feeds from any webpage with the Chrome extension.

---

## Overview

- **RSS & WeChat Official Accounts in one inbox**: Subscribe to standard RSS / Atom / JSON Feeds alongside WeChat Official Accounts, paired with a `< 30 KB` [`browser-extension`](./browser-extension) for 1-click feed discovery and credential sync.
- **Bring-your-own LLM reading assistant**: Connect DeepSeek, OpenAI, Gemini, Claude, Qwen, Ollama, or auto-detect a local Magpie gateway for batch headline translation, AI noise filtering, TL;DR summaries, and bilingual paragraphs.
- **5-color inline highlights & Markdown notes**: Select any sentence to highlight in 5 colors, attach reading notes, or save AI summaries directly to an exportable Markdown notebook.
- **61 built-in sources & live rankings**: Ships with 4 curated domain feed packs and 6 high-subscriber ranking boards, plus batch feed management and OPML import/export.
- **Fast 3-pane triage & custom typography**: NetNewsWire-style layout with full-text webpage extraction, keyboard shortcuts (`j`/`k`, `m`, `s`, `e`, `a`, `t`, `b`), 7 dark/light themes, custom accent colors, and reading typography controls.
- **~20 MB RAM across 3 deployment modes**: Built purely on the Python 3.12 standard library and SQLite WAL—run as a native Tauri v2 desktop app, standalone Docker service, or embedded [Glance](https://github.com/glanceapp/glance) tab with two-way `.yml` sync.

Watch the 23-second morning workflow preview (sound on):

https://github.com/user-attachments/assets/c22d8809-4a62-489b-9079-d2e2abc8de08

---

## Sponsors & Support

If BriefBox saves you time, clicking **Star** at the top-right of this repository is the best free way to help more people discover it. You can also leave a voluntary tip via **[Ko-fi (ko-fi.com/yanic)](https://ko-fi.com/yanic)** or WeChat below (for the desktop Pro unlock key, use the instant checkout link under [BriefBox Pro](#briefbox-pro)):

<table>
  <tr>
    <td align="center" valign="middle" width="260">
      <a href="https://ko-fi.com/yanic"><img src="https://img.shields.io/badge/Ko--fi-ko--fi.com%2Fyanic-FF5E5B?style=for-the-badge" alt="Support on Ko-fi" height="30" /></a><br/><br/>
      <strong><a href="https://ko-fi.com/yanic">Tip on Ko-fi</a></strong><br/>
      <sub>Cards &amp; PayPal · One-time or monthly</sub>
    </td>
    <td align="center" valign="middle" width="260">
      <img src="./docs/images/reward-code.jpeg" alt="WeChat Appreciation QR Code" width="160" /><br/>
      <strong>WeChat Tip (微信赞赏)</strong><br/>
      <sub>Scan with WeChat to buy a morning coffee</sub>
    </td>
  </tr>
</table>

Commercial sponsors can place a logo and link at the top of both the English and Chinese READMEs:

<table>
  <tr>
    <td align="center" width="260">
      <a href="https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry">
        <strong>Sponsor Slot #1</strong><br/>
        <sub>Available — Click to inquire</sub>
      </a>
    </td>
    <td align="center" width="260">
      <a href="https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry">
        <strong>Sponsor Slot #2</strong><br/>
        <sub>Available — Click to inquire</sub>
      </a>
    </td>
  </tr>
</table>

To book a sponsor slot, open a [Sponsor Inquiry Issue](https://github.com/yanic-lab/briefbox/issues/new?title=Sponsor+Placement+Inquiry) or leave a note via [ko-fi.com/yanic](https://ko-fi.com/yanic) with your logo URL and target link.

---

## Quick Start

### 1. Desktop App (macOS / Windows / Linux)

Download the installer for your OS from [GitHub Releases](https://github.com/yanic-lab/briefbox/releases)—includes a bundled local engine and SQLite storage, **no Docker or Python required**:

- **macOS**: `BriefBox_x.x.x_aarch64.dmg` (Apple Silicon) or `BriefBox_x.x.x_x64.dmg` (Intel, macOS 11+)
  - *macOS Gatekeeper note*: Open-source builds use ad-hoc signing rather than paid Apple notarization. After dragging `BriefBox.app` into `/Applications`, if macOS reports *"BriefBox.app is damaged and can't be opened"*, run once in Terminal: `xattr -cr /Applications/BriefBox.app`
- **Windows**: `BriefBox_x.x.x_x64-setup.exe` or `.msi`
- **Linux**: `BriefBox_x.x.x_amd64.AppImage` or `.deb`

### 2. Integrate into an Existing Glance Directory (Keep Existing Dashboards)

Run inside the directory containing your Glance `docker-compose.yml`:

```sh
curl -fsSL https://raw.githubusercontent.com/yanic-lab/briefbox/main/install.sh | sh
```

**Non-destructive by design (also applies when using an AI agent to configure Glance + BriefBox)**:
- **Preserves all existing Glance dashboards & page order**: `install.sh` backs up `glance.yml` before editing, leaves your existing inline or `$include` Glance pages untouched (so your primary Glance dashboard remains `/`), and **only appends `- $include: reader.yml` as a new `BriefBox` tab at the end of `pages:`**.
- **Do NOT replace `glance.yml` with `demo-glance/config/glance.yml`** when integrating into an existing Glance setup. If configuring manually (or via an AI agent):
  1. Copy [`app/static/briefbox.css`](./app/static/briefbox.css) and [`app/static/briefbox.js`](./app/static/briefbox.js) into Glance's mounted `/app/assets` folder, set `server.assets-path: /app/assets`, and reference both files under `document.head`.
  2. Save [`demo-glance/config/reader.yml`](./demo-glance/config/reader.yml) into Glance's config folder and **append `- $include: reader.yml` at the end of your existing `pages:` list** (never replace existing `pages:`).
  3. Add the `briefbox` container mounting the same Glance config directory to `/app/config` and `./briefbox-data:/app/data`. Existing `type: rss` widgets in Glance are automatically imported into BriefBox, while folders created inside BriefBox stay inside BriefBox without cluttering Glance's top navigation bar.

To revert and restore backups:

```sh
docker run --rm -v "$(pwd):/workspace" ghcr.io/yanic-lab/briefbox:latest uninstall --dir /workspace
```

### 3. Standalone Docker Container

```sh
docker run -d \
  --name briefbox \
  --restart unless-stopped \
  -p 8282:8092 \
  -v "$(pwd)/briefbox-config:/app/config" \
  -v "$(pwd)/briefbox-data:/app/data" \
  ghcr.io/yanic-lab/briefbox:latest
```

Open `http://localhost:8282` in your browser.

### 4. Chrome / Edge Browser Extension

A zero-build Manifest V3 companion extension lives in [`browser-extension/`](./browser-extension) (works with Chrome, Edge, Arc, and Brave):

1. **Install**: Clone or download this repository, open `chrome://extensions/` (or `edge://extensions/`), turn on **Developer mode**, click **Load unpacked**, and select the `browser-extension` folder.
2. **Connect**: The extension auto-detects a local Desktop app (`127.0.0.1:18092`) or Docker instance (`localhost:8282`). For a remote self-hosted server, click `⚙` in the popup header to enter your server URL and `ADMIN_TOKEN`.
3. **How to use**:
   - **Webpage RSS discovery**: Click the toolbar icon on any blog, news site, GitHub, Reddit, or YouTube page to detect RSS / Atom / JSON feeds (or run deep server sniffing) and subscribe into an existing or new category tab.
   - **WeChat Official Accounts**: Sign in once to `mp.weixin.qq.com` (a free personal account works) and click the 1-click credential sync button in the popup; after that, opening any `mp.weixin.qq.com/s/...` article lets you subscribe to its Official Account in one click.
   - **Right-click menu**: Right-click any page or link and select **Subscribe to BriefBox** for background 1-click adding (`✓` badge confirms success).

---

## Self-Hosting on a Low-Cost VPS

Because BriefBox idles at ~20 MB RAM, a 1 GB VPS is enough to keep BriefBox and Glance polling feeds 24/7 across your devices.

| Provider | Entry Plan | Notes | Link |
| :--- | :--- | :--- | :--- |
| **RackNerd** | 1 vCPU / 1 GB KVM | Low annual pricing (~\$11/yr), suitable for lightweight Docker stacks | [RackNerd Deals](https://my.racknerd.com/aff.php?aff=22929) |
| **RainYun** | 1 vCPU / 1 GB Cloud | Flexible monthly Hong Kong & US nodes with direct feed connectivity | [RainYun Cloud](https://www.rainyun.com/MTMyNjUwMg==_) |
| **Tencent Cloud** | 2 vCPU / 2 GB Lighthouse | Global & Asia-Pacific nodes with pre-installed Docker images | [Tencent Lighthouse](https://curl.qcloud.com/AdldO2aB) |
| **Alibaba Cloud** | 2 vCPU / 2 GB Simple Server | High-bandwidth Hong Kong & overseas regions | [Alibaba Cloud](https://www.aliyun.com/minisite/goods?userCode=c9opz1yk) |

---

## Feed Packs

BriefBox includes 4 built-in feed packs (61 primary RSS/Atom feeds) installable from `Packs` in the left sidebar, or manually from [`./packs/`](./packs/) (`.opml` + Glance `.yml` pages):

| Pack | Scope | Sample Sources |
| :--- | :--- | :--- |
| **AI & LLM Frontier** (`ai-frontier`) | Lab announcements, papers, LLM engineering | OpenAI, Anthropic, Hugging Face, Simon Willison, Lil'Log, Karpathy, LangChain, Latent Space, `cs.AI`/`cs.CL` |
| **Global Macro, US Stocks & Crypto** (`macro-markets`) | Fed policy, equities, macro research, crypto | Fed Releases, Yahoo Finance, CNBC, MarketWatch, Investing.com, Marginal Revolution, Wolf Street, CoinDesk |
| **Indie Hacker & Product Engineering** (`indie-builders`) | Product launches, SaaS architecture, self-hosting | Hacker News, Product Hunt, Indie Hackers, GitHub Blog, Pragmatic Engineer, Jeff Geerling, selfh.st |
| **Global Hardware & Digital Gear** (`hardware-geek`) | Silicon reviews, homelab hardware, Apple/PC | Ars Technica, The Verge, Tom's Hardware, Phoronix, ServeTheHome, MacRumors, 9to5Mac, Hackaday, iFixit |

---

## BriefBox Pro

Self-hosted Docker and Glance deployments have all features unlocked with no limits. The native desktop app offers a Free tier and an offline lifetime Pro unlock:

| Feature | Docker / Glance (`community`) | Desktop Free (`desktop`) | Desktop Pro |
| :--- | :---: | :---: | :---: |
| 3-Pane Reader, Full-Text Extract, Highlights & Notes | Unlimited | Included | Included |
| Bring-Your-Own LLM AI, WeChat Feeds & Live Rankings | Unlimited | Included | Included |
| OPML Import / Export, 7 Themes & `EN / 中文` UI | Unlimited | Included | Included |
| Active Feed Subscriptions | Unlimited | Up to 20 feeds | Unlimited |
| Built-in Vertical Feed Packs (61 sources) | Full 1-click install | 3-feed starter preview | Full 1-click install |
| Offline RSA-2048 Key (No Account / No Telemetry) | - | - | Lifetime license |

**[Purchase a BriefBox Pro Lifetime Key (\$19 one-time)](https://ko-fi.com/s/002c51449c)** — Instant download via Ko-fi Shop. Paste your `BBPRO-...` key into the `FREE / PRO` badge in the desktop toolbar to activate offline.

---

## Building from Source

```sh
# Run unit tests
python3 -m unittest discover -s tests -v

# Run standalone web mode locally on http://127.0.0.1:8092
CONFIG_DIR=./demo-glance/config DATA_DIR=./data python3 app/briefbox_service.py

# Build Tauri v2 desktop installer (requires Python 3.12 + PyInstaller, Node 20+, Rust 1.77+)
pip install pyinstaller
python3 tools/build_sidecar.py
cd desktop && npm install && npm run build
```

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `EDITION` | `community` | `community` (Docker/Glance, unlimited) or `desktop` (Tauri sidecar with Free/Pro tiering) |
| `PORT` | `8092` | HTTP port (`127.0.0.1` in `desktop` mode, `0.0.0.0` in container mode) |
| `CONFIG_DIR` | `/app/config` | Directory containing Glance YAML files |
| `DATA_DIR` | `/app/data` | Directory for the SQLite database (`briefbox.db`) |
| `SYNC_INTERVAL_SEC` | `1200` | Background RSS polling interval in seconds |
| `ADMIN_TOKEN` | *(empty)* | Optional token protecting feed/category write APIs on public networks |
| `ALLOW_PRIVATE_NETWORK` | `false` | Allow fetching RSS feeds on private LAN / RFC1918 addresses |
| `ALLOWED_INTERNAL_HOSTS` | *(empty)* | Comma-separated internal Docker hostnames allowed for local RSS bridges |
| `GLANCE_SYNC_CATEGORY_TABS` | `false` | Keep `false` so new BriefBox folders stay inside the `/reader` tab without adding extra top-level Glance tabs; set `true` to also append new folders to `glance.yml` |

---

## License

Released under the [GNU Affero General Public License v3.0 (AGPL-3.0-only)](./LICENSE).  
For commercial licensing inquiries, open an issue or reach out via [@yanic-lab](https://github.com/yanic-lab) / [ko-fi.com/yanic](https://ko-fi.com/yanic).
