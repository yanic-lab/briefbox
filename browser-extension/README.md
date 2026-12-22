# BriefBox Chrome 浏览器一键订阅插件

零构建依赖、纯原生 Manifest V3 轻量扩展（`< 30 KB`，后台按需休眠 0 常驻内存）。

## 核心能力

1. **网页 RSS / Atom / JSON Feed 一键订阅**：自动扫描当前标签页 `<link rel="alternate">`、RSS 锚点以及 GitHub / Reddit / YouTube 等常见站点源；若页面未直接暴露标签，自动调用 BriefBox 服务端深度嗅探。
2. **微信公众号文章一键识别订阅**：打开任意 `mp.weixin.qq.com/s/...` 公众号文章时，自动识别所属公众号并提供一键订阅按钮。
3. **微信公众平台凭证一键同步**：在浏览器登录 `https://mp.weixin.qq.com`（免费注册的个人订阅号后台亦可）后，点击插件中的 **「⚡ 一键同步公众号登录凭证到 BriefBox」**，免手动复制 Cookie 与 Token。
4. **右键快捷菜单**：在网页任意位置或链接上右键选择 **「订阅此链接到 BriefBox」** 即可静默添加订阅。

## 安装步骤（Chrome / Edge / Arc / Brave）

1. 在浏览器地址栏打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`）。
2. 开启右上角的 **「开发者模式 (Developer mode)」**。
3. 点击左上角 **「加载已解压的扩展程序 (Load unpacked)」**。
4. 选择本仓库下的 `briefbox/browser-extension` 文件夹即可完成安装（建议点击浏览器扩展栏图钉图标将其固定到工具栏）。

## 连接地址说明

插件会自动探测本机正在运行的 BriefBox 实例：
- **本地 Docker 版**：`http://localhost:8282`（点击底部「打开 BriefBox ↗」会自动跳转至 Glance 面板 `:8280`）
- **macOS / Windows 桌面端**：`http://127.0.0.1:18092`
- **远程自托管服务器**：点击插件右上角 `⚙` 填入自定义服务地址与 `ADMIN_TOKEN` 即可。
