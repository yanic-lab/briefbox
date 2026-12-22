"use strict";

const DEFAULT_ENDPOINTS = [
  "http://localhost:8282",
  "http://127.0.0.1:8282",
  "http://127.0.0.1:18092"
];

function trimSlash(u) {
  return String(u || "").trim().replace(/\/+$/, "");
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 6000);
  try {
    return await fetch(url, Object.assign({}, options || {}, { signal: ctrl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function resolveServerConfig() {
  const stored = await chrome.storage.local.get(["serverUrl", "adminToken", "defaultCategorySlug"]);
  let serverUrl = trimSlash(stored.serverUrl);
  const adminToken = String(stored.adminToken || "").trim();
  const defaultCategorySlug = String(stored.defaultCategorySlug || "").trim();

  if (serverUrl) {
    return { serverUrl, adminToken, defaultCategorySlug };
  }

  for (const candidate of DEFAULT_ENDPOINTS) {
    try {
      const resp = await fetchWithTimeout(candidate + "/health", { method: "GET" }, 1600);
      if (resp.ok) {
        serverUrl = candidate;
        await chrome.storage.local.set({ serverUrl });
        break;
      }
    } catch (_) {}
  }

  return {
    serverUrl: serverUrl || DEFAULT_ENDPOINTS[0],
    adminToken,
    defaultCategorySlug
  };
}

function buildHeaders(adminToken) {
  const headers = {
    "Content-Type": "application/json",
    "X-Reader-Lang": "zh"
  };
  if (adminToken) {
    headers["X-Admin-Token"] = adminToken;
  }
  return headers;
}

function flashBadge(tabId, text, color) {
  const target = tabId ? { tabId } : {};
  chrome.action.setBadgeBackgroundColor(Object.assign({ color }, target)).catch(() => {});
  chrome.action.setBadgeText(Object.assign({ text }, target)).catch(() => {});
  setTimeout(() => {
    chrome.action.setBadgeText(Object.assign({ text: "" }, target)).catch(() => {});
  }, 3600);
}

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "briefbox-subscribe-link",
      title: "订阅此链接到 BriefBox",
      contexts: ["link"]
    });
    chrome.contextMenus.create({
      id: "briefbox-subscribe-page",
      title: "发现并订阅当前网页到 BriefBox",
      contexts: ["page"]
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const targetUrl = String(info.linkUrl || info.pageUrl || (tab && tab.url) || "").trim();
  const tabId = tab && tab.id ? tab.id : undefined;
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    flashBadge(tabId, "!", "#ef4444");
    return;
  }

  const cfg = await resolveServerConfig();
  const headers = buildHeaders(cfg.adminToken);
  flashBadge(tabId, "…", "#38bdf8");

  try {
    let subscribeUrl = targetUrl;
    let subscribeTitle = "";

    if (/^https?:\/\/mp\.weixin\.qq\.com\/s/i.test(targetUrl)) {
      const wxResp = await fetchWithTimeout(
        cfg.serverUrl + "/api/wechat/search",
        {
          method: "POST",
          headers,
          body: JSON.stringify({ query: targetUrl })
        },
        10000
      );
      const wxData = await wxResp.json().catch(() => ({}));
      if (wxResp.ok && wxData.accounts && wxData.accounts.length > 0) {
        subscribeUrl = wxData.accounts[0].feedUrl;
        subscribeTitle = wxData.accounts[0].name || "";
      }
    }

    const resp = await fetchWithTimeout(
      cfg.serverUrl + "/api/manage/feeds/add",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          url: subscribeUrl,
          title: subscribeTitle,
          categorySlug: cfg.defaultCategorySlug || ""
        })
      },
      12000
    );
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data.ok) {
      flashBadge(tabId, "✓", "#10b981");
    } else {
      flashBadge(tabId, "!", "#ef4444");
    }
  } catch (_) {
    flashBadge(tabId, "!", "#ef4444");
  }
});
