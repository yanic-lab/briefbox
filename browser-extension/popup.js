"use strict";

const DEFAULT_ENDPOINTS = [
  "http://localhost:8282",
  "http://127.0.0.1:8282",
  "http://127.0.0.1:18092"
];

const state = {
  serverUrl: "",
  adminToken: "",
  defaultCategorySlug: "",
  connected: false,
  categories: [],
  subscribedUrls: new Set(),
  activeTab: null,
  pageInfo: null,
  discoveredFeeds: []
};

function trimSlash(u) {
  return String(u || "").trim().replace(/\/+$/, "");
}

function normalizeUrlKey(u) {
  const raw = String(u || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const fakeid = parsed.searchParams.get("fakeid");
    if (parsed.hostname === "mp.weixin.qq.com" && fakeid) {
      return "wechat-fakeid:" + fakeid;
    }
    return (parsed.origin + parsed.pathname).replace(/\/+$/, "").toLowerCase() + parsed.search;
  } catch (_) {
    return raw.replace(/\/+$/, "").toLowerCase();
  }
}

function isSubscribed(url) {
  const key = normalizeUrlKey(url);
  return key ? state.subscribedUrls.has(key) : false;
}

function markSubscribed(url) {
  const key = normalizeUrlKey(url);
  if (key) state.subscribedUrls.add(key);
}

async function fetchJson(path, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 10000);
  const headers = Object.assign(
    {
      "X-Reader-Lang": "zh"
    },
    (options && options.headers) || {}
  );
  if (options && options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (state.adminToken) {
    headers["X-Admin-Token"] = state.adminToken;
  }
  try {
    const resp = await fetch(state.serverUrl + path, Object.assign({}, options || {}, {
      headers,
      signal: ctrl.signal
    }));
    const data = await resp.json().catch(() => ({}));
    return { ok: resp.ok, status: resp.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function showToast(msg, kind) {
  const el = document.getElementById("toastBanner");
  if (!msg) {
    el.hidden = true;
    return;
  }
  el.textContent = msg;
  el.className = "bb-toast " + (kind === "err" ? "is-err" : "is-ok");
  el.hidden = false;
}

function updateConnBadge(text, status) {
  const badge = document.getElementById("connBadge");
  badge.textContent = text;
  badge.className = "bb-conn-badge" + (status === "ok" ? " is-ok" : status === "err" ? " is-err" : "");
}

async function autoDetectEndpoint() {
  for (const ep of DEFAULT_ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1600);
    try {
      const resp = await fetch(ep + "/health", { signal: ctrl.signal });
      clearTimeout(timer);
      if (resp.ok) {
        return ep;
      }
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return "";
}

function renderCategories() {
  const sel = document.getElementById("categorySelect");
  const newCatRow = document.getElementById("newCatRow");
  sel.innerHTML = "";

  if (!state.categories.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "默认分类";
    sel.appendChild(opt);
  } else {
    for (const cat of state.categories) {
      const opt = document.createElement("option");
      opt.value = cat.slug;
      opt.textContent = cat.name + (typeof cat.feedCount === "number" ? ` (${cat.feedCount})` : "");
      sel.appendChild(opt);
    }
  }

  const newOpt = document.createElement("option");
  newOpt.value = "__new__";
  newOpt.textContent = "+ 新建分类…";
  sel.appendChild(newOpt);

  if (state.defaultCategorySlug && state.categories.some((c) => c.slug === state.defaultCategorySlug)) {
    sel.value = state.defaultCategorySlug;
  } else if (state.categories.length > 0) {
    sel.value = state.categories[0].slug;
  }
  newCatRow.hidden = sel.value !== "__new__";
}

function getSelectedCategoryPayload() {
  const sel = document.getElementById("categorySelect");
  if (sel.value === "__new__") {
    const newName = document.getElementById("newCategoryInput").value.trim();
    return { categorySlug: "", newCategoryName: newName || "未分类" };
  }
  return { categorySlug: sel.value || "", newCategoryName: "" };
}

async function connectServer() {
  updateConnBadge("连接中…", "checking");
  if (!state.serverUrl) {
    const found = await autoDetectEndpoint();
    state.serverUrl = found || DEFAULT_ENDPOINTS[0];
    document.getElementById("serverUrlInput").value = state.serverUrl;
    await chrome.storage.local.set({ serverUrl: state.serverUrl });
  }

  try {
    const res = await fetchJson("/api/bootstrap", { method: "GET" }, 4000);
    if (!res.ok || !res.data) {
      throw new Error((res.data && res.data.error) || "HTTP " + res.status);
    }
    state.connected = true;
    state.categories = Array.isArray(res.data.categories) ? res.data.categories : [];
    state.subscribedUrls.clear();
    for (const f of res.data.feeds || []) {
      markSubscribed(f.url);
    }
    renderCategories();

    const isDesktop = state.serverUrl.includes(":18092") || (res.data.license && res.data.license.edition === "desktop");
    updateConnBadge(isDesktop ? "已连接 桌面端" : "已连接 Docker", "ok");
    const totalFeeds = (res.data.feeds || []).length;
    document.getElementById("feedStatsText").textContent = `已订阅 ${totalFeeds} 个信息源`;
    return true;
  } catch (err) {
    state.connected = false;
    updateConnBadge("未连接服务", "err");
    document.getElementById("configPanel").hidden = false;
    return false;
  }
}

// Injected into the active webpage (isolated execution, zero persistent footprint)
function inspectPageDomInTab() {
  const feeds = [];
  const seen = new Set();

  function addFeed(url, title, kind) {
    if (!url) return;
    let abs = "";
    try {
      abs = new URL(url, location.href).href;
    } catch (_) {
      return;
    }
    if (!/^https?:\/\//i.test(abs) || seen.has(abs)) return;
    seen.add(abs);
    feeds.push({
      url: abs,
      title: String(title || document.title || location.hostname).trim(),
      kind: kind || "rss"
    });
  }

  // 1. <link rel="alternate"> tags
  const linkEls = document.querySelectorAll('link[rel~="alternate"][href]');
  for (const el of linkEls) {
    const type = String(el.getAttribute("type") || "").toLowerCase();
    const href = el.getAttribute("href") || "";
    if (
      type.includes("rss") ||
      type.includes("atom") ||
      type.includes("xml") ||
      type.includes("feed+json") ||
      type.includes("json")
    ) {
      if (type.includes("json") && !type.includes("feed") && !/feed|rss/i.test(href)) {
        continue;
      }
      const kind = type.includes("atom") ? "atom" : type.includes("json") ? "json" : "rss";
      addFeed(href, el.getAttribute("title") || document.title, kind);
    }
  }

  // 2. Visible RSS/Atom anchor links on the page
  const anchors = document.querySelectorAll('a[href]');
  let anchorChecks = 0;
  for (const a of anchors) {
    if (++anchorChecks > 240) break;
    const h = String(a.getAttribute("href") || "").trim();
    if (!h || h.startsWith("#") || h.startsWith("javascript:")) continue;
    if (/(?:^|\/)(?:rss|atom|feed|index)\.(?:xml|rss|atom|json)(?:\?.*)?$/i.test(h) || /\/(?:feed|rss)\/?$/i.test(h)) {
      const kind = /atom/i.test(h) ? "atom" : /json/i.test(h) ? "json" : "rss";
      addFeed(h, document.title, kind);
    }
  }

  // 3. Well-known platform rules (GitHub, Reddit, YouTube, Medium, Substack)
  const host = location.hostname.toLowerCase();
  const parts = location.pathname.split("/").filter(Boolean);
  if (host === "github.com") {
    if (parts.length >= 2) {
      const owner = parts[0];
      const repo = parts[1];
      addFeed(`https://github.com/${owner}/${repo}/releases.atom`, `${owner}/${repo} Releases`, "atom");
      addFeed(`https://github.com/${owner}/${repo}/commits.atom`, `${owner}/${repo} Commits`, "atom");
    } else if (parts.length === 1) {
      addFeed(`https://github.com/${parts[0]}.atom`, `${parts[0]} GitHub Activity`, "atom");
    }
  } else if (host.endsWith("reddit.com") && parts[0] === "r" && parts[1]) {
    addFeed(`https://www.reddit.com/r/${parts[1]}/.rss`, `r/${parts[1]} — Reddit`, "rss");
  } else if ((host === "www.youtube.com" || host === "youtube.com")) {
    const chLink = document.querySelector('link[itemprop="url"][href*="channel/UC"], meta[itemprop="channelId"][content]');
    if (chLink) {
      const cid = chLink.getAttribute("content") || (chLink.getAttribute("href") || "").split("channel/")[1];
      if (cid) {
        addFeed(`https://www.youtube.com/feeds/videos.xml?channel_id=${cid.split(/[/?]/)[0]}`, document.title, "atom");
      }
    }
  }

  // 4. Direct XML/JSON feed document open in tab
  const ct = (document.contentType || "").toLowerCase();
  if (ct.includes("xml") || ct.includes("rss") || ct.includes("atom")) {
    addFeed(location.href, document.title || location.hostname, "rss");
  }

  // 5. WeChat Official Account article & admin portal metadata
  let wechatMpToken = "";
  let isWechatAdmin = false;
  let wechatArticle = null;

  if (host === "mp.weixin.qq.com") {
    const urlObj = new URL(location.href);
    wechatMpToken = urlObj.searchParams.get("token") || "";
    if (!wechatMpToken) {
      const tokenLink = document.querySelector('a[href*="token="]');
      if (tokenLink) {
        const m = tokenLink.getAttribute("href").match(/[?&]token=(\d{5,20})/);
        if (m) wechatMpToken = m[1];
      }
    }
    if (!wechatMpToken) {
      const htmlHead = (document.documentElement.innerHTML || "").slice(0, 25000);
      const m = htmlHead.match(/["']?token["']?\s*[:=]\s*["']?(\d{6,20})["']?/);
      if (m) wechatMpToken = m[1];
    }

    if (location.pathname.startsWith("/s")) {
      const nameEl = document.querySelector("#js_name, .profile_nickname, .wx_follow_nickname");
      const metaAuthor = document.querySelector('meta[property="og:article:author"]');
      const aliasEl = document.querySelector(".profile_meta_value");
      const nickname = (nameEl && nameEl.textContent.trim()) || (metaAuthor && metaAuthor.getAttribute("content")) || "";
      wechatArticle = {
        url: location.href,
        nickname: nickname.trim(),
        alias: aliasEl ? aliasEl.textContent.trim() : "",
        title: document.title || ""
      };
    } else {
      isWechatAdmin = true;
    }
  }

  return {
    pageUrl: location.href,
    pageTitle: document.title || "",
    feeds,
    isWechatAdmin,
    wechatMpToken,
    wechatArticle
  };
}

async function subscribeFeedItem(feed, btnEl) {
  if (!state.connected) {
    showToast("请先连接并确认 BriefBox 服务已启动", "err");
    return;
  }
  const catPayload = getSelectedCategoryPayload();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "订阅中…";
  }
  try {
    const res = await fetchJson("/api/manage/feeds/add", {
      method: "POST",
      body: JSON.stringify({
        url: feed.url,
        title: feed.title || "",
        categorySlug: catPayload.categorySlug,
        newCategoryName: catPayload.newCategoryName
      })
    }, 15000);

    if (!res.ok || !res.data || !res.data.ok) {
      throw new Error((res.data && res.data.error) || "订阅失败");
    }

    const finalUrl = (res.data.feed && res.data.feed.url) || feed.url;
    markSubscribed(feed.url);
    markSubscribed(finalUrl);
    if (Array.isArray(res.data.categories)) {
      state.categories = res.data.categories;
      const chosenSlug = (res.data.feed && res.data.feed.categorySlug) || catPayload.categorySlug;
      if (chosenSlug) {
        state.defaultCategorySlug = chosenSlug;
        await chrome.storage.local.set({ defaultCategorySlug: chosenSlug });
      }
      renderCategories();
    }
    if (Array.isArray(res.data.feeds)) {
      document.getElementById("feedStatsText").textContent = `已订阅 ${res.data.feeds.length} 个信息源`;
    }

    if (btnEl) {
      btnEl.textContent = "✓ 已订阅";
      btnEl.className = "bb-btn bb-btn-done";
      btnEl.disabled = true;
    }
    showToast(`已订阅：${(res.data.feed && res.data.feed.title) || feed.title || finalUrl}`, "ok");
  } catch (err) {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = "+ 订阅";
    }
    showToast(err.message || "订阅失败", "err");
  }
}

function createFeedRowElement(feed) {
  const row = document.createElement("div");
  row.className = "bb-feed-item";

  const info = document.createElement("div");
  info.className = "bb-feed-info";

  const titleRow = document.createElement("div");
  titleRow.className = "bb-feed-title-row";

  const kindTag = document.createElement("span");
  const isWx = feed.kind === "wechat" || String(feed.url || "").includes("mp.weixin.qq.com");
  kindTag.className = "bb-kind-tag" + (isWx ? " is-wechat" : "");
  kindTag.textContent = isWx ? "公众号" : (feed.kind || "RSS");

  const titleSpan = document.createElement("span");
  titleSpan.className = "bb-feed-title";
  titleSpan.textContent = feed.title || feed.url;
  titleSpan.title = feed.title || feed.url;

  titleRow.appendChild(kindTag);
  titleRow.appendChild(titleSpan);

  const urlDiv = document.createElement("div");
  urlDiv.className = "bb-feed-url";
  urlDiv.textContent = feed.subtitle || feed.url;
  urlDiv.title = feed.url;

  info.appendChild(titleRow);
  info.appendChild(urlDiv);

  const btn = document.createElement("button");
  btn.type = "button";
  if (isSubscribed(feed.url)) {
    btn.className = "bb-btn bb-btn-done";
    btn.textContent = "✓ 已订阅";
    btn.disabled = true;
  } else {
    btn.className = isWx ? "bb-btn bb-btn-wechat" : "bb-btn bb-btn-primary";
    btn.textContent = "+ 订阅";
    btn.addEventListener("click", () => subscribeFeedItem(feed, btn));
  }

  row.appendChild(info);
  row.appendChild(btn);
  return row;
}

function renderFeedsList(containerId, feeds, emptyText) {
  const box = document.getElementById(containerId);
  box.innerHTML = "";
  if (!feeds || !feeds.length) {
    const empty = document.createElement("div");
    empty.className = "bb-empty";
    empty.textContent = emptyText || "当前页面未直接暴露 RSS 标签，可点击右上角「深度嗅探」";
    box.appendChild(empty);
    return;
  }
  for (const fd of feeds) {
    box.appendChild(createFeedRowElement(fd));
  }
}

async function runDeepSniff(targetUrl) {
  const url = targetUrl || (state.activeTab && state.activeTab.url) || "";
  if (!url || !/^https?:\/\//i.test(url)) {
    renderFeedsList("feedsList", [], "请在普通 http/https 网页上使用订阅嗅探");
    return;
  }
  if (!state.connected) return;

  const btn = document.getElementById("deepSniffBtn");
  btn.textContent = "嗅探中…";
  btn.disabled = true;
  try {
    const res = await fetchJson("/api/manage/discover", {
      method: "POST",
      body: JSON.stringify({ url })
    }, 14000);
    if (res.ok && res.data && Array.isArray(res.data.feeds) && res.data.feeds.length > 0) {
      const existing = new Set(state.discoveredFeeds.map((f) => f.url));
      for (const f of res.data.feeds) {
        if (!existing.has(f.url)) {
          state.discoveredFeeds.push({
            url: f.url,
            title: f.title || url,
            kind: f.kind || "rss"
          });
          existing.add(f.url);
        }
      }
      renderFeedsList("feedsList", state.discoveredFeeds);
    } else if (!state.discoveredFeeds.length) {
      renderFeedsList("feedsList", [], "该网页未提供标准 RSS/Atom 源");
    }
  } catch (_) {
    if (!state.discoveredFeeds.length) {
      renderFeedsList("feedsList", [], "深度嗅探超时或网页不支持 RSS");
    }
  } finally {
    btn.textContent = "🔍 深度嗅探";
    btn.disabled = false;
  }
}

async function handleSyncWechatCredentials() {
  if (!state.connected) {
    showToast("请先确认 BriefBox 服务已连接", "err");
    return;
  }
  const btn = document.getElementById("syncWechatCredBtn");
  const mpToken = (state.pageInfo && state.pageInfo.wechatMpToken) || "";

  btn.disabled = true;
  btn.textContent = "正在读取并校验凭证…";

  try {
    const cookies = await chrome.cookies.getAll({ url: "https://mp.weixin.qq.com/" });
    const domainCookies = await chrome.cookies.getAll({ domain: "mp.weixin.qq.com" });
    const mergedMap = new Map();
    for (const c of cookies.concat(domainCookies)) {
      if (c && c.name && c.value) {
        mergedMap.set(c.name, c.value);
      }
    }
    const cookieHeader = Array.from(mergedMap.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

    if (!mpToken || !cookieHeader) {
      throw new Error("未检测到已登录的公众号后台 Token，请先在当前网页扫码登录 mp.weixin.qq.com");
    }

    const res = await fetchJson("/api/wechat/config", {
      method: "POST",
      body: JSON.stringify({
        mpToken,
        mpCookie: cookieHeader,
        verify: true
      })
    }, 14000);

    if (!res.ok || !res.data || !res.data.ok) {
      throw new Error((res.data && res.data.error) || "凭证同步校验失败");
    }

    btn.textContent = "✓ 公众号凭证已同步并生效";
    document.getElementById("wechatSyncState").textContent = "Token " + mpToken + " 已就绪";
    showToast("微信公众号平台凭证已成功同步至 BriefBox！现在可直接搜索或一键订阅任意公众号。", "ok");
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "⚡ 一键同步公众号登录凭证到 BriefBox";
    showToast(err.message || "同步失败", "err");
  }
}

async function resolveWechatArticleCard(articleInfo) {
  const card = document.getElementById("wechatArticleCard");
  const box = document.getElementById("wechatAccountBox");
  const aliasEl = document.getElementById("wechatArticleAlias");

  card.hidden = false;
  aliasEl.textContent = articleInfo.nickname || "微信文章页";
  box.innerHTML = '<div class="bb-empty">正在解析该文章所属公众号订阅源…</div>';

  if (!state.connected) {
    box.innerHTML = '<div class="bb-empty">连接 BriefBox 后即可一键订阅此公众号</div>';
    return;
  }

  try {
    let res = await fetchJson("/api/wechat/search", {
      method: "POST",
      body: JSON.stringify({ query: articleInfo.url })
    }, 12000);

    if ((!res.ok || !res.data.accounts || !res.data.accounts.length) && articleInfo.nickname) {
      res = await fetchJson("/api/wechat/search", {
        method: "POST",
        body: JSON.stringify({ query: articleInfo.nickname })
      }, 12000);
    }

    box.innerHTML = "";
    if (res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      for (const acc of res.data.accounts.slice(0, 3)) {
        box.appendChild(createFeedRowElement({
          url: acc.feedUrl,
          title: acc.name || articleInfo.nickname || "微信公众号",
          subtitle: acc.alias ? `微信号: ${acc.alias}` : (acc.signature || acc.feedUrl),
          kind: "wechat"
        }));
      }
    } else {
      const hintMsg = (res.data && res.data.error)
        ? res.data.error
        : "需先配置公众号平台凭证或 WeWe-RSS 桥接服务：打开 mp.weixin.qq.com 扫码登录后点击本插件即可一键同步凭证。";
      const hintDiv = document.createElement("div");
      hintDiv.className = "bb-card-desc";
      hintDiv.textContent = hintMsg;
      const openMpBtn = document.createElement("button");
      openMpBtn.type = "button";
      openMpBtn.className = "bb-btn bb-btn-wechat bb-btn-block";
      openMpBtn.style.marginTop = "8px";
      openMpBtn.textContent = "前往 mp.weixin.qq.com 登录并一键同步凭证 ↗";
      openMpBtn.addEventListener("click", () => {
        chrome.tabs.create({ url: "https://mp.weixin.qq.com/" });
      });
      box.appendChild(hintDiv);
      box.appendChild(openMpBtn);
    }
  } catch (err) {
    box.innerHTML = "";
    const errDiv = document.createElement("div");
    errDiv.className = "bb-empty";
    errDiv.textContent = err.message || "公众号解析失败";
    box.appendChild(errDiv);
  }
}

async function handleManualSubmit() {
  const input = document.getElementById("manualInput");
  const raw = input.value.trim();
  const outBox = document.getElementById("manualResults");
  if (!raw) return;
  if (!state.connected) {
    showToast("请先连接 BriefBox 服务", "err");
    return;
  }

  const btn = document.getElementById("manualGoBtn");
  btn.disabled = true;
  btn.textContent = "处理中…";
  outBox.innerHTML = "";

  try {
    const isHttpUrl = /^https?:\/\//i.test(raw);
    const isWechatUrl = /^https?:\/\/mp\.weixin\.qq\.com\/s/i.test(raw);

    if (!isHttpUrl || isWechatUrl) {
      // Search WeChat Official Account by name or WeChat article URL
      const res = await fetchJson("/api/wechat/search", {
        method: "POST",
        body: JSON.stringify({ query: raw })
      }, 14000);
      if (!res.ok || !res.data || !res.data.ok) {
        throw new Error((res.data && res.data.error) || "未找到匹配公众号");
      }
      const accounts = res.data.accounts || [];
      if (!accounts.length) {
        renderFeedsList("manualResults", [], "未找到匹配的微信公众号");
      } else {
        renderFeedsList(
          "manualResults",
          accounts.slice(0, 6).map((a) => ({
            url: a.feedUrl,
            title: a.name,
            subtitle: a.alias ? `微信号: ${a.alias}` : (a.signature || a.feedUrl),
            kind: "wechat"
          }))
        );
      }
    } else {
      // Subscribe direct feed URL or auto-discover from webpage URL
      await subscribeFeedItem({ url: raw, title: "", kind: "rss" }, null);
      input.value = "";
    }
  } catch (err) {
    showToast(err.message || "请求失败", "err");
  } finally {
    btn.disabled = false;
    btn.textContent = "添加";
  }
}

async function scanActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs && tabs[0];
  state.activeTab = tab || null;

  if (!tab || !tab.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    renderFeedsList("feedsList", [], "当前标签页为浏览器系统页，也可展开下方「手动输入」订阅");
    return;
  }

  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: inspectPageDomInTab
    });
    const info = injected && injected[0] && injected[0].result;
    state.pageInfo = info || null;
  } catch (_) {
    state.pageInfo = {
      pageUrl: tab.url,
      pageTitle: tab.title || "",
      feeds: [],
      isWechatAdmin: tab.url.startsWith("https://mp.weixin.qq.com/") && !tab.url.includes("/s"),
      wechatMpToken: (new URL(tab.url)).searchParams.get("token") || "",
      wechatArticle: tab.url.startsWith("https://mp.weixin.qq.com/s")
        ? { url: tab.url, nickname: "", title: tab.title || "" }
        : null
    };
  }

  const info = state.pageInfo;
  if (info.isWechatAdmin) {
    const adminCard = document.getElementById("wechatAdminCard");
    adminCard.hidden = false;
    const syncState = document.getElementById("wechatSyncState");
    const descEl = document.getElementById("wechatAdminDesc");
    if (info.wechatMpToken) {
      syncState.textContent = `已捕获 Token (${info.wechatMpToken})`;
    } else {
      syncState.textContent = "等待登录";
      descEl.textContent = "请先在当前 mp.weixin.qq.com 页面扫码登录（个人订阅号/服务号均可），登录成功后再点下方按钮即可一键同步凭证。";
    }
  }

  if (info.wechatArticle) {
    await resolveWechatArticleCard(info.wechatArticle);
  }

  state.discoveredFeeds = Array.isArray(info.feeds) ? info.feeds.slice() : [];
  if (state.discoveredFeeds.length > 0) {
    renderFeedsList("feedsList", state.discoveredFeeds);
  } else if (!info.isWechatAdmin && !info.wechatArticle && state.connected) {
    await runDeepSniff(tab.url);
  } else {
    renderFeedsList("feedsList", [], info.wechatArticle ? "公众号订阅卡片已显示在上方" : "未在当前页面发现 RSS 链接");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const stored = await chrome.storage.local.get(["serverUrl", "adminToken", "defaultCategorySlug"]);
  state.serverUrl = trimSlash(stored.serverUrl || "");
  state.adminToken = String(stored.adminToken || "").trim();
  state.defaultCategorySlug = String(stored.defaultCategorySlug || "").trim();

  document.getElementById("serverUrlInput").value = state.serverUrl;
  document.getElementById("adminTokenInput").value = state.adminToken;

  document.getElementById("toggleConfigBtn").addEventListener("click", () => {
    const panel = document.getElementById("configPanel");
    panel.hidden = !panel.hidden;
  });

  document.getElementById("autoDetectBtn").addEventListener("click", async () => {
    const btn = document.getElementById("autoDetectBtn");
    btn.disabled = true;
    btn.textContent = "探测中…";
    const found = await autoDetectEndpoint();
    btn.disabled = false;
    btn.textContent = "自动探测";
    if (found) {
      document.getElementById("serverUrlInput").value = found;
      showToast("已探测到服务：" + found, "ok");
    } else {
      showToast("未探测到本地 8282 / 18092 端口服务", "err");
    }
  });

  document.getElementById("saveConfigBtn").addEventListener("click", async () => {
    state.serverUrl = trimSlash(document.getElementById("serverUrlInput").value) || DEFAULT_ENDPOINTS[0];
    state.adminToken = document.getElementById("adminTokenInput").value.trim();
    await chrome.storage.local.set({
      serverUrl: state.serverUrl,
      adminToken: state.adminToken
    });
    const ok = await connectServer();
    if (ok) {
      document.getElementById("configPanel").hidden = true;
      showToast("已保存并成功连接 BriefBox", "ok");
      await scanActiveTab();
    } else {
      showToast("无法连接到该 BriefBox 地址，请检查服务是否启动", "err");
    }
  });

  document.getElementById("categorySelect").addEventListener("change", async (e) => {
    const val = e.target.value;
    document.getElementById("newCatRow").hidden = val !== "__new__";
    if (val && val !== "__new__") {
      state.defaultCategorySlug = val;
      await chrome.storage.local.set({ defaultCategorySlug: val });
    }
  });

  document.getElementById("deepSniffBtn").addEventListener("click", () => runDeepSniff());
  document.getElementById("syncWechatCredBtn").addEventListener("click", handleSyncWechatCredentials);
  document.getElementById("manualGoBtn").addEventListener("click", handleManualSubmit);
  document.getElementById("manualInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleManualSubmit();
    }
  });

  document.getElementById("openReaderBtn").addEventListener("click", () => {
    let target = state.serverUrl || DEFAULT_ENDPOINTS[0];
    if (target.includes(":8282")) {
      target = target.replace(":8282", ":8280");
    }
    chrome.tabs.create({ url: target });
  });

  await connectServer();
  await scanActiveTab();
});
