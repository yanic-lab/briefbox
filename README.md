# BriefBox

<p align="center">
  Local-first 3-pane RSS & personal intelligence desk (~20 MB RAM, zero external Python dependencies).<br/>
  Available as a native desktop app (macOS, Windows, Linux), standalone Docker container, or embedded Glance tab.
</p>

<p align="center">
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="https://github.com/yanic-lab/briefbox/releases">Releases</a> ·
  <a href="#feed-packs">Feed Packs</a> ·
  <a href="#briefbox-pro">BriefBox Pro</a> ·
  <a href="./LICENSE">AGPL-3.0</a>
</p>

<p align="center">
  <a href="https://github.com/yanic-lab/briefbox">
    <img src="https://img.shields.io/github/stars/yanic-lab/briefbox?style=for-the-badge&label=Star_on_GitHub&color=24292f" alt="Star BriefBox on GitHub" height="28" />
  </a>
  &nbsp;
  <a href="https://ko-fi.com/yanic">
    <img src="https://img.shields.io/badge/Ko--fi-Tip_the_Author-FF5E5B?style=for-the-badge" alt="Tip on Ko-fi" height="28" />
  </a>
  &nbsp;
  <a href="#sponsors--support">
    <img src="https://img.shields.io/badge/WeChat-Tip_via_QR-07C160?style=for-the-badge" alt="WeChat Tip QR Code" height="28" />
  </a>
</p>

<p align="center">
  <img src="./docs/images/briefbox-preview.png" alt="BriefBox 3-Pane Personal Intelligence Center" width="100%" />
</p>

---

## Overview

- **Three-pane layout**: NetNewsWire-style feeds, article stream, and reader view with full-text webpage extraction and keyboard shortcuts (`j`/`k`, `m`, `s`, `e`, `v`, `r`).
- **20 MB memory footprint**: Built on the Python 3.12 standard library and SQLite WAL. No external database or runtime dependencies.
- **Three deployment modes**: Native desktop app (Tauri v2), standalone Docker web service, or embedded inside [Glance](https://github.com/glanceapp/glance).
- **Two-way Glance YAML sync**: Adding, editing, or grouping feeds in the web UI writes directly back to your Glance `.yml` files.
- **Built-in feed packs & OPML**: Ships with 4 vertical feed packs (61 primary sources), OPML import/export, and an `EN / 中文` UI toggle.

Watch the 23-second morning workflow preview (sound on):

https://github.com/user-attachments/assets/c22d8809-4a62-489b-9079-d2e2abc8de08

---

## Sponsors & Support

If BriefBox saves you time, clicking **Star** at the top-right of this repository is the best free way to help more people discover it. You can also leave a voluntary tip via **[Ko-fi (ko-fi.com/yanic)](https://ko-fi.com/yanic)** or WeChat below (for the desktop Pro unlock key, use the instant checkout link under [BriefBox Pro](#briefbox-pro)):

<table>
  <tr>
    <td align="center" valign="middle" width="260">
      <a href="https://ko-fi.com/yanic">
        <img src="https://img.shields.io/badge/Ko--fi-ko--fi.com%2Fyanic-FF5E5B?style=for-the-badge" alt="Support on Ko-fi" height="30" />
      </a><br/><br/>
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

Download the installer for your OS from [GitHub Releases](https://github.com/yanic-lab/briefbox/releases):

- **macOS**: `BriefBox_x.x.x_aarch64.dmg` (Apple Silicon) or `BriefBox_x.x.x_x64.dmg` (Intel)
  - *macOS Gatekeeper note*: Because open-source builds are ad-hoc signed rather than Apple-notarized, macOS may report *"BriefBox.app is damaged and can't be opened"*. After dragging `BriefBox.app` into `/Applications`, run once in Terminal: `xattr -cr /Applications/BriefBox.app`
- **Windows**: `BriefBox_x.x.x_x64-setup.exe` or `.msi`
- **Linux**: `BriefBox_x.x.x_amd64.AppImage` or `.deb`

All data is stored locally in SQLite. No Docker or configuration files are needed. If BriefBox fits your daily workflow after trying it, consider clicking **Star** at the top-right of this page to bookmark the repo and follow new releases.

### 2. Integrate into an Existing Glance Directory

Run inside the directory containing your Glance `docker-compose.yml`:

```sh
curl -fsSL https://raw.githubusercontent.com/yanic-lab/briefbox/main/install.sh | sh
```

This backs up `glance.yml`, places `briefbox.css` and `briefbox.js` in `./assets`, appends the `briefbox` container service, and imports your existing Glance RSS feeds into the `/reader` tab.

To revert and restore original Glance backups:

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

Open `http://localhost:8282` in your browser. Includes three dark themes (`Midnight Teal`, `Deep Slate`, `GitHub Dark`).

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

BriefBox includes 4 built-in feed packs (61 primary RSS/Atom feeds) that can be installed from the `Packs` button in the left sidebar, or imported manually from [`./packs/`](./packs/) (`.opml` + Glance `.yml` pages):

| Pack | Scope | Sample Sources |
| :--- | :--- | :--- |
| **AI & LLM Frontier** (`ai-frontier`) | Lab announcements, papers, LLM engineering | OpenAI, Anthropic, Hugging Face, Simon Willison, Lil'Log, Karpathy, LangChain, Latent Space, `cs.AI`/`cs.CL` |
| **Global Macro, US Stocks & Crypto** (`macro-markets`) | Fed policy, equities, macro research, crypto | Fed Releases, Yahoo Finance, CNBC, MarketWatch, Investing.com, Marginal Revolution, Wolf Street, CoinDesk |
| **Indie Hacker & Product Engineering** (`indie-builders`) | Product launches, SaaS architecture, self-hosting | Hacker News, Product Hunt, Indie Hackers, GitHub Blog, Pragmatic Engineer, Jeff Geerling, selfh.st |
| **Global Hardware & Digital Gear** (`hardware-geek`) | Silicon reviews, homelab hardware, Apple/PC | Ars Technica, The Verge, Tom's Hardware, Phoronix, ServeTheHome, MacRumors, 9to5Mac, Hackaday, iFixit |

---

## BriefBox Pro

Self-hosted Docker and Glance deployments are unrestricted. The native desktop app offers a Free tier and an offline lifetime Pro unlock:

| Feature | Docker / Glance (`community`) | Desktop Free (`desktop`) | Desktop Pro |
| :--- | :---: | :---: | :---: |
| 3-Pane Reader, Full-Text Extract & Shortcuts | Unlimited | Included | Included |
| OPML Import / Export & `EN / 中文` UI | Unlimited | Included | Included |
| Active Feed Subscriptions | Unlimited | Up to 20 feeds | Unlimited |
| Built-in Vertical Feed Packs | Full 1-click install | 3-feed starter preview | Full 1-click install |
| Offline RSA-2048 Key (No Account / No Telemetry) | - | - | Lifetime license |

**[Purchase a BriefBox Pro Lifetime Key (\$19 one-time)](https://ko-fi.com/s/002c51449c)** — Instant download via Ko-fi Shop. Once you receive your `BBPRO-...` key, click the `FREE / PRO` badge in the desktop sidebar to activate offline.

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

---

## License

Released under the [GNU Affero General Public License v3.0 (AGPL-3.0-only)](./LICENSE).  
For commercial licensing inquiries, open an issue or reach out via [@yanic-lab](https://github.com/yanic-lab) / [ko-fi.com/yanic](https://ko-fi.com/yanic).
