/* BriefBox (简匣) — Personal Intelligence Center & 3-Pane RSS UI
 * Default UI language: English ("en"), with 1-click EN/中文 toggle in the top-right corner.
 */
(function () {
  "use strict";

  const STORAGE_KEYS = {
    lang: "nnw_lang",
    sidebarMode: "nnw_sidebar_mode",
    collapsed: "nnw_collapsed_folders",
    fontSize: "nnw_font_size",
    serif: "nnw_use_serif",
  };

  const SESSION_TOKEN_KEY = "nnw_admin_token";

  const I18N = {
    en: {
      sidebarAria: "Subscription layout mode",
      modeFolders: "Folders",
      modeFlat: "All",
      syncBtn: "Sync",
      syncNowTip: "Sync feeds now (Shortcut: r)",
      lastSyncTip: (t) => `Last synced: ${t} (Shortcut: r)`,
      smartSection: "Intelligence Views",
      smartToday: "Today",
      smartAllUnread: "All Unread",
      smartStarred: "Starred",
      smartAll: "All Briefings",
      subsSection: (n) => `Feeds (${n})`,
      addFeedMini: "+ Feed",
      addFeedMiniTip: "Add RSS / Atom subscription",
      packsMini: "Packs",
      packsMiniTip: "1-click Curated Intelligence Packs",
      manageTabsMini: "Tabs",
      manageTabsMiniTip: "Manage category tabs & OPML",
      toggleFolderTip: "Expand / Collapse folder",
      quickAddCatTip: "Add feed to this category",
      quickManageCatTip: "Manage category tabs",
      emptyFolder: "No feeds yet",
      editFeedTip: "Edit feed or move category",
      delFeedTip: "Unsubscribe",
      fetchErrTip: (e) => `Last fetch error: ${e}`,
      mobileBackFeeds: "‹ Feeds",
      mobileBackList: "‹ List",
      filterAll: "All",
      filterUnread: "Unread",
      markScopeReadBtn: "✓ Read",
      markScopeReadTip: "Mark all items in current list as read",
      searchPlaceholder: "Search briefings, keywords, or sources…",
      clearSearchTip: "Clear search",
      connFailedTitle: "Connection Failed",
      connFailedMsg: (base, err) => `Could not reach ${base} (${err})`,
      retryBtn: "Retry",
      loadingList: "Loading briefings…",
      emptyListTitle: "No Briefings",
      emptySyncingHint: "Syncing intelligence feeds in the background, please wait…",
      emptyFilterHint: "No items match the current filter",
      unreadDotTip: "Unread",
      starredMarkTip: "Starred",
      justNow: "now",
      yesterday: "Yesterday",
      readerViewLabel: "BriefBox · Personal Intelligence Center",
      serifBtn: "Serif",
      serifTip: "Toggle serif / sans-serif font",
      fontDecTip: "Decrease font size",
      fontIncTip: "Increase font size",
      langSwitchTip: "Switch UI language (English / 中文)",
      emptyDetailTitle: "Select a briefing to read",
      emptyDetailSub: "Subscribe to custom feeds, install curated Intelligence Packs, or manage tabs from the left sidebar",
      scPrevNext: "Prev / Next",
      scRead: "Read / Unread",
      scStar: "Star",
      scExtract: "Reader Mode",
      scOpen: "Open Original",
      scSync: "Sync Feeds",
      markUnreadBtn: "○ Unread",
      markReadBtn: "● Read",
      toggleReadTip: "Toggle read / unread (Shortcut: m)",
      starredBtn: "★ Starred",
      starBtn: "☆ Star",
      toggleStarTip: "Toggle star (Shortcut: s)",
      extractingBtn: "Extracting…",
      extractedActiveBtn: "✓ Reader",
      extractBtn: "Reader",
      extractTip: "Extract full article from webpage (Shortcut: e)",
      openOriginalBtn: "Original ↗",
      openOriginalTip: "Open original webpage in new tab (Shortcut: v)",
      loadingDetail: "Loading briefing…",
      noContent: "(No content available)",
      authorPrefix: (a) => `By ${a}`,
      truncatedHint: "This source only provides a short summary. Extract the full webpage text to read inline.",
      extractFullBtn: "Extract Full Text",
      defaultFeedFallback: "Feed",
      defaultListFallback: "Briefings",

      // Pro & Packs
      proBadgeActive: "✦ PRO",
      freeBadgeQuota: (cur, lim) => `FREE ${cur}/${lim}`,
      proPillTip: "BriefBox Pro License Status",
      modalPacksTitle: "Curated Intelligence Packs",
      modalPacksHint: "Turn BriefBox into a ready-made domain intelligence terminal in one click.",
      packInstalledStat: (inst, tot) => `${inst} / ${tot} active`,
      packInstallFullBtn: (tot) => `+ Install Full Pack (${tot})`,
      packAllInstalledBtn: "✓ All Installed",
      packStarterBtn: (n) => `Try Free Starter (${n})`,
      packUnlockFullBtn: (tot) => `✦ Unlock Full Pack (${tot})`,
      toastPackInstalled: (added) => `Installed ${added} intelligence sources`,

      modalProTitle: "Unlock BriefBox Pro",
      modalProSubtitle: "One-time offline license key — zero cloud tracking, lifetime updates.",
      proPerk1: "✓ Unlimited RSS & Atom subscriptions (removes 20-feed desktop cap)",
      proPerk2: "✓ 1-click full Curated Intelligence Packs (AI, Global Markets, Indie Dev, Hardware)",
      proPerk3: "✓ 100% local & offline RSA-2048 cryptographic key activation",
      proActiveInfo: (serial, plan, label) => `Active License: ${serial} (${plan.toUpperCase()}) · ${label}`,
      labelLicenseKey: "BriefBox Pro License Key",
      placeholderLicenseKey: "BBPRO-eyJwcm9kdWN0IjoiYnJpZWZib3gi...",
      getProKeyBtn: "Get License Key ↗",
      activateProBtn: "Activate Pro",
      activatingBtn: "Verifying…",
      deactivateBtn: "Remove Key",
      toastProActivated: "BriefBox Pro activated! Thank you for your support.",

      // Feed & Category Modals
      modalAddFeedTitle: "Add Intelligence Source (RSS / Atom)",
      modalEditFeedTitle: "Edit Subscription",
      modalFeedHint: "Automatically syncs across BriefBox and Glance navigation tabs.",
      labelFeedUrl: "RSS / Atom Feed URL",
      placeholderFeedUrl: "https://example.com/feed.xml",
      detectingBtn: "Detecting…",
      detectTitleBtn: "Detect Title",
      errEnterUrlFirst: "Please enter an RSS feed URL first",
      labelFeedTitle: "Source Title",
      labelFeedTitleOpt: "Source Title (leave blank to auto-detect)",
      placeholderFeedTitle: "e.g. OpenAI News / Ars Technica",
      labelFeedCat: "Category Tab",
      unsubscribeBtn: "Unsubscribe",
      cancelBtn: "Cancel",
      savingBtn: "Saving…",
      saveChangesBtn: "Save Changes",
      addSubBtn: "Add Source",

      modalUnsubTitle: "Confirm Unsubscribe",
      unsubQuestion: (t) => `Unsubscribe from "${t}"?`,
      unsubHint: (u) => `URL: ${u}\nRemoves this feed from BriefBox and Glance pages.`,
      keepBtn: "Keep",
      deletingBtn: "Removing…",
      confirmUnsubBtn: "Unsubscribe",

      modalCatsTitle: "Manage Category Tabs & OPML",
      modalCatsHint: "Each category maps to an independent section (and syncs 1-to-1 with Glance's top navigation bar).",
      catFeedCount: (n) => `${n} feed${n === 1 ? "" : "s"}`,
      moveUpTip: "Move tab up",
      moveDownTip: "Move tab down",
      renameBtn: "Rename",
      deleteBtn: "Delete",
      saveBtn: "Save",
      renamePlaceholder: "Enter new tab name",
      deleteCatPrompt: (name, count) =>
        count > 0
          ? `Delete tab "${name}" (${count} feed${count === 1 ? "" : "s"}):`
          : `Delete empty tab "${name}"?`,
      migrateToOpt: (name) => `Move feeds to "${name}"`,
      deleteWithFeedsOpt: "Delete tab along with its exclusive feeds",
      processingBtn: "Processing…",
      confirmDeleteTabBtn: "Delete Tab",
      addCatLabel: "New Category Tab",
      newCatNamePlaceholder: "Tab name (e.g. AI Frontier / Macro)",
      newCatSlugPlaceholder: "URL slug (optional, e.g. ai)",
      createTabBtn: "+ Add Tab",
      opmlLabel: "OPML Backup & Migration",
      importOpmlBtn: "Import OPML",
      exportOpmlBtn: "Export OPML",
      doneBtn: "Done",

      modalAuthTitle: "Admin Authentication",
      modalAuthHint: "This instance requires an ADMIN_TOKEN to modify feeds or category tabs.",
      placeholderAuthToken: "Enter ADMIN_TOKEN",
      unlockBtn: "Unlock",

      toastFeedSaved: "Subscription updated",
      toastFeedAdded: "Intelligence source added",
      toastFeedDeleted: "Unsubscribed",
      toastTabCreated: (n) => `Created tab "${n}"`,
      toastTabReordered: "Tab order updated",
      toastTabRenamed: (n) => `Renamed to "${n}"`,
      toastTabDeleted: "Category tab deleted",
      toastOpmlImported: (added, skipped) => `Imported ${added} feeds (${skipped} skipped)`,
      toastReloadManual: " (restart Glance if top nav doesn't refresh automatically)",
    },

    zh: {
      sidebarAria: "订阅源排列方式",
      modeFolders: "分类",
      modeFlat: "平铺",
      syncBtn: "刷新",
      syncNowTip: "立即刷新情报源 (快捷键 r)",
      lastSyncTip: (t) => `上次同步: ${t} (快捷键 r)`,
      smartSection: "情报视图",
      smartToday: "今日更新",
      smartAllUnread: "全部未读",
      smartStarred: "星标收藏",
      smartAll: "全部简报",
      subsSection: (n) => `订阅 (${n})`,
      addFeedMini: "+ 订阅",
      addFeedMiniTip: "新增 RSS / Atom 情报源",
      packsMini: "情报包",
      packsMiniTip: "一键导入垂直领域精选情报包",
      manageTabsMini: "标签页",
      manageTabsMiniTip: "管理分类标签页与 OPML 导入导出",
      toggleFolderTip: "展开 / 收起分类",
      quickAddCatTip: "在此分类下新增订阅",
      quickManageCatTip: "管理标签页分类",
      emptyFolder: "暂无订阅源",
      editFeedTip: "编辑订阅或移动分类",
      delFeedTip: "取消订阅",
      fetchErrTip: (e) => `上次抓取异常: ${e}`,
      mobileBackFeeds: "‹ 订阅",
      mobileBackList: "‹ 列表",
      filterAll: "全部",
      filterUnread: "未读",
      markScopeReadBtn: "✓ 已读",
      markScopeReadTip: "将当前列表全部标为已读",
      searchPlaceholder: "搜索情报标题、摘要或来源…",
      clearSearchTip: "清空搜索",
      connFailedTitle: "连接 BriefBox 服务失败",
      connFailedMsg: (base, err) => `无法访问 ${base} (${err})`,
      retryBtn: "重试连接",
      loadingList: "正在加载情报列表…",
      emptyListTitle: "列表为空",
      emptySyncingHint: "后台正在同步情报源，请稍候…",
      emptyFilterHint: "当前筛选条件下没有内容",
      unreadDotTip: "未读",
      starredMarkTip: "已加星标",
      justNow: "刚刚",
      yesterday: "昨天",
      readerViewLabel: "BriefBox（简匣）· 私人情报中心",
      serifBtn: "衬线",
      serifTip: "切换衬线 / 无衬线正文字体",
      fontDecTip: "缩小字号",
      fontIncTip: "放大字号",
      langSwitchTip: "切换界面语言 (English / 中文)",
      emptyDetailTitle: "选择一条简报开始阅读",
      emptyDetailSub: "可在左栏一键导入行业精选「情报包」、新增 RSS 订阅或管理分类标签页",
      scPrevNext: "上下篇",
      scRead: "已读/未读",
      scStar: "星标收藏",
      scExtract: "提取全文",
      scOpen: "打开原文",
      scSync: "刷新情报",
      markUnreadBtn: "○ 标为未读",
      markReadBtn: "● 标为已读",
      toggleReadTip: "切换已读/未读 (快捷键 m)",
      starredBtn: "★ 已星标",
      starBtn: "☆ 星标",
      toggleStarTip: "收藏/取消星标 (快捷键 s)",
      extractingBtn: "提取中…",
      extractedActiveBtn: "✓ 阅读模式",
      extractBtn: "阅读模式",
      extractTip: "抓取原网页正文内容 (快捷键 e)",
      openOriginalBtn: "原文 ↗",
      openOriginalTip: "在浏览器新标签页打开原文 (快捷键 v)",
      loadingDetail: "正在加载正文…",
      noContent: "（暂无正文内容）",
      authorPrefix: (a) => `作者：${a}`,
      truncatedHint: "该情报源仅输出了摘要，可点击提取原网页完整正文继续阅读。",
      extractFullBtn: "提取网页全文",
      defaultFeedFallback: "情报源",
      defaultListFallback: "简报列表",

      // Pro & Packs
      proBadgeActive: "✦ PRO",
      freeBadgeQuota: (cur, lim) => `免费版 ${cur}/${lim}`,
      proPillTip: "BriefBox Pro 授权状态",
      modalPacksTitle: "精选垂直领域「私人情报包」",
      modalPacksHint: "无需费心搜集信源，一键将 BriefBox 配置为专业领域的实时情报工作台。",
      packInstalledStat: (inst, tot) => `已订阅 ${inst} / ${tot}`,
      packInstallFullBtn: (tot) => `+ 一键导入全套 (${tot} 源)`,
      packAllInstalledBtn: "✓ 已全部添加",
      packStarterBtn: (n) => `免费试用精选 (${n} 源)`,
      packUnlockFullBtn: (tot) => `✦ 解锁全套情报包 (${tot} 源)`,
      toastPackInstalled: (added) => `成功导入 ${added} 个精选情报源`,

      modalProTitle: "激活 BriefBox Pro（简匣专业版）",
      modalProSubtitle: "一次性离线激活码买断 · 零云端追踪 · 本地永久有效",
      proPerk1: "✓ 解锁无限数量 RSS / Atom 情报源订阅（解除桌面免费版 20 源上限）",
      proPerk2: "✓ 一键导入四大垂直行业完整情报包（AI 前沿 / 美股宏观加密 / 独立开发 / 硬件极客）",
      proPerk3: "✓ 纯本地 RSA-2048 非对称加密离线校验，断网可用",
      proActiveInfo: (serial, plan, label) => `当前已激活：${serial} (${plan.toUpperCase()}) · ${label}`,
      labelLicenseKey: "BriefBox Pro 离线激活码",
      placeholderLicenseKey: "粘贴 BBPRO- 开头的激活码...",
      getProKeyBtn: "获取激活码 ↗",
      activateProBtn: "立即激活",
      activatingBtn: "校验中…",
      deactivateBtn: "移除授权",
      toastProActivated: "BriefBox Pro 已成功激活！感谢支持独立开发。",

      // Feed & Category Modals
      modalAddFeedTitle: "新增情报订阅源 (RSS / Atom)",
      modalEditFeedTitle: "编辑情报订阅源",
      modalFeedHint: "保存后自动同步至对应分类标签页与 Glance 配置。",
      labelFeedUrl: "RSS / Atom 订阅地址",
      placeholderFeedUrl: "https://example.com/feed.xml",
      detectingBtn: "识别中…",
      detectTitleBtn: "识别标题",
      errEnterUrlFirst: "请先填写 RSS 地址",
      labelFeedTitle: "情报源名称",
      labelFeedTitleOpt: "情报源名称（留空将自动从 RSS 提取）",
      placeholderFeedTitle: "例如：机器之心 / 少数派 / OpenAI News",
      labelFeedCat: "所属标签页分类",
      unsubscribeBtn: "取消订阅",
      cancelBtn: "取消",
      savingBtn: "保存同步中…",
      saveChangesBtn: "保存修改",
      addSubBtn: "添加订阅",

      modalUnsubTitle: "确认取消订阅",
      unsubQuestion: (t) => `确定要取消订阅「${t}」吗？`,
      unsubHint: (u) => `地址：${u}\n取消后将从 BriefBox 及对应分类页同步移除。`,
      keepBtn: "保留",
      deletingBtn: "删除中…",
      confirmUnsubBtn: "确认取消订阅",

      modalCatsTitle: "管理标签页分类与 OPML",
      modalCatsHint: "每个分类对应一个独立情报专题（在 Glance 中与顶部导航栏标签页一一同步）。",
      catFeedCount: (n) => `${n} 个源`,
      moveUpTip: "前移标签页",
      moveDownTip: "后移标签页",
      renameBtn: "重命名",
      deleteBtn: "删除",
      saveBtn: "保存",
      renamePlaceholder: "输入新的标签页名称",
      deleteCatPrompt: (name, count) =>
        count > 0 ? `删除标签页「${name}」（含 ${count} 个订阅源）：` : `确认删除空标签页「${name}」？`,
      migrateToOpt: (name) => `迁移到「${name}」`,
      deleteWithFeedsOpt: "不迁移，连同专属订阅源一并删除",
      processingBtn: "处理中…",
      confirmDeleteTabBtn: "确认删除标签页",
      addCatLabel: "新增标签页分类",
      newCatNamePlaceholder: "分类名称（如：AI 前沿 / 宏观投研）",
      newCatSlugPlaceholder: "英文路径（选填，如 ai）",
      createTabBtn: "+ 新增",
      opmlLabel: "OPML 订阅备份与迁移",
      importOpmlBtn: "导入 OPML",
      exportOpmlBtn: "导出 OPML",
      doneBtn: "完成",

      modalAuthTitle: "验证管理口令",
      modalAuthHint: "当前服务端启用了 ADMIN_TOKEN 保护，请输入管理口令以继续操作。",
      placeholderAuthToken: "输入 ADMIN_TOKEN",
      unlockBtn: "确认解锁",

      toastFeedSaved: "已保存订阅修改",
      toastFeedAdded: "已添加情报订阅源",
      toastFeedDeleted: "已取消订阅",
      toastTabCreated: (n) => `已创建标签页「${n}」`,
      toastTabReordered: "标签页顺序已更新",
      toastTabRenamed: (n) => `已重命名为「${n}」`,
      toastTabDeleted: "已删除标签页分类",
      toastOpmlImported: (added, skipped) => `成功导入 ${added} 个情报源（跳过重复/超限 ${skipped} 个）`,
      toastReloadManual: "（若顶部导航未刷新，重启 Glance 即可生效）",
    },
  };

  function readStorage(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v !== null ? JSON.parse(v) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function readAdminToken() {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function writeAdminToken(tok) {
    try {
      sessionStorage.setItem(SESSION_TOKEN_KEY, tok);
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRelativeTime(unixSec, dict) {
    if (!unixSec) return "";
    const now = Math.floor(Date.now() / 1000);
    const diff = Math.max(0, now - unixSec);
    if (diff < 60) return dict.justNow;
    if (diff < 3600) return Math.floor(diff / 60) + "m";
    if (diff < 86400) return Math.floor(diff / 3600) + "h";
    if (diff < 172800) return dict.yesterday;
    const d = new Date(unixSec * 1000);
    const curYear = new Date().getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() === curYear ? `${mm}-${dd}` : `${d.getFullYear()}-${mm}-${dd}`;
  }

  function formatFullTime(unixSec) {
    if (!unixSec) return "";
    const d = new Date(unixSec * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
  }

  function resolveSafeUrl(raw, baseUrl, allowMailto) {
    if (!raw) return "";
    const trimmed = String(raw).trim();
    if (
      !trimmed ||
      trimmed.startsWith("javascript:") ||
      trimmed.startsWith("vbscript:") ||
      trimmed.startsWith("data:text")
    ) {
      return "";
    }
    try {
      const u = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
      if (allowMailto && u.protocol === "mailto:") return u.href;
      return "";
    } catch (_) {
      return "";
    }
  }

  const ALLOWED_TAGS = new Set([
    "p", "div", "span", "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li", "blockquote", "pre", "code",
    "img", "a", "strong", "b", "em", "i", "u", "s", "del",
    "br", "hr", "figure", "figcaption",
    "table", "thead", "tbody", "tr", "th", "td", "sup", "sub",
  ]);

  const DROP_SUBTREE_TAGS = new Set([
    "script", "style", "iframe", "object", "embed", "form",
    "input", "button", "textarea", "select", "noscript", "svg",
    "canvas", "link", "meta", "head", "title",
  ]);

  function sanitizeArticleHtml(rawHtml, baseUrl, noContentText) {
    const str = String(rawHtml || "").trim();
    if (!str) return `<p>${escapeHtml(noContentText)}</p>`;

    if (!/<[a-z][\s\S]*>/i.test(str)) {
      return str
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`)
        .join("");
    }

    const parser = new DOMParser();
    const inertDoc = parser.parseFromString(str, "text/html");
    const outDoc = document.implementation.createHTMLDocument("");

    function cleanNode(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return outDoc.createTextNode(node.nodeValue || "");
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
      }

      const tag = node.tagName.toLowerCase();
      if (DROP_SUBTREE_TAGS.has(tag)) {
        return null;
      }

      if (tag === "img") {
        const w = parseInt(node.getAttribute("width") || "0", 10);
        const h = parseInt(node.getAttribute("height") || "0", 10);
        if ((w === 1 && h === 1) || (w > 0 && w <= 2 && h > 0 && h <= 2)) {
          return null;
        }
        const rawSrc =
          node.getAttribute("data-src") ||
          node.getAttribute("data-original") ||
          node.getAttribute("data-lazy-src") ||
          node.getAttribute("src") ||
          "";
        const safeSrc = resolveSafeUrl(rawSrc, baseUrl, false);
        if (!safeSrc) return null;

        const img = outDoc.createElement("img");
        img.setAttribute("src", safeSrc);
        const alt = node.getAttribute("alt");
        if (alt) img.setAttribute("alt", alt.slice(0, 200));
        img.setAttribute("referrerpolicy", "no-referrer");
        img.setAttribute("loading", "lazy");
        img.setAttribute("decoding", "async");
        return img;
      }

      if (!ALLOWED_TAGS.has(tag)) {
        const frag = outDoc.createDocumentFragment();
        for (const child of Array.from(node.childNodes)) {
          const cleaned = cleanNode(child);
          if (cleaned) frag.appendChild(cleaned);
        }
        return frag;
      }

      const el = outDoc.createElement(tag);
      if (tag === "a") {
        const safeHref = resolveSafeUrl(node.getAttribute("href"), baseUrl, true);
        if (safeHref) {
          el.setAttribute("href", safeHref);
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        }
      } else if (tag === "td" || tag === "th") {
        const colspan = parseInt(node.getAttribute("colspan") || "0", 10);
        const rowspan = parseInt(node.getAttribute("rowspan") || "0", 10);
        if (colspan > 1 && colspan <= 12) el.setAttribute("colspan", String(colspan));
        if (rowspan > 1 && rowspan <= 12) el.setAttribute("rowspan", String(rowspan));
      }

      for (const child of Array.from(node.childNodes)) {
        const cleaned = cleanNode(child);
        if (cleaned) el.appendChild(cleaned);
      }
      return el;
    }

    const wrapper = outDoc.createElement("div");
    for (const child of Array.from(inertDoc.body.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) wrapper.appendChild(cleaned);
    }
    return wrapper.innerHTML || `<p>${escapeHtml(noContentText)}</p>`;
  }

  function monogramOf(title) {
    const clean = String(title || "").trim();
    if (!clean) return "B";
    return Array.from(clean)[0].toUpperCase();
  }

  function faviconUrlOf(domain) {
    if (!domain || domain.includes("localhost") || domain.includes("github-trending")) {
      return "";
    }
    return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`;
  }

  const SYSTEM_HREFS = new Set(["/home", "/reader", "/subscriptions"]);

  function syncGlanceNavbarDom(categories) {
    if (!Array.isArray(categories)) return;
    const desktopNav = document.querySelector("nav.desktop-navigation");
    if (!desktopNav) return;

    const existingLinks = Array.from(desktopNav.querySelectorAll("a.nav-item"));
    const findExisting = (href) => existingLinks.find((a) => a.getAttribute("href") === href);

    const homeLink = findExisting("/home");
    const readerLink = findExisting("/reader");
    const subsLink = findExisting("/subscriptions");

    const curPath = window.location.pathname || "/reader";
    const items = [];
    if (homeLink) items.push({ name: homeLink.textContent.trim(), href: "/home" });
    if (readerLink) items.push({ name: readerLink.textContent.trim(), href: "/reader" });
    for (const c of categories) {
      if (!SYSTEM_HREFS.has(`/${c.slug}`)) {
        items.push({ name: c.name, href: `/${c.slug}` });
      }
    }
    if (subsLink) items.push({ name: subsLink.textContent.trim(), href: "/subscriptions" });

    const htmlStr = items
      .map((it) => {
        const isCurrent = curPath === it.href;
        const cls = isCurrent ? "nav-item nav-item-current" : "nav-item";
        const aria = isCurrent ? ' aria-current="page"' : "";
        return `<a href="${escapeHtml(it.href)}" class="${cls}"${aria}><div class="nav-item-text">${escapeHtml(it.name)}</div></a>`;
      })
      .join("\n");

    desktopNav.innerHTML = htmlStr;
    const mobileNav = document.querySelector(".mobile-navigation-page-links");
    if (mobileNav) mobileNav.innerHTML = htmlStr;
  }

  function mountReader(root) {
    if (root.dataset.mounted === "1") return;
    root.dataset.mounted = "1";

    const host = window.location.hostname || "127.0.0.1";
    const rawAttrBase = root.getAttribute("data-api-base");
    const apiBase = (rawAttrBase !== null ? rawAttrBase : `http://${host}:8282`).replace(/\/+$/, "");

    const savedLang = readStorage(STORAGE_KEYS.lang, "en");
    const state = {
      lang: savedLang === "zh" ? "zh" : "en",
      license: { edition: "community", isPro: true, plan: "community", feedLimit: null, purchaseUrl: "" },
      packs: [],
      categories: [],
      feeds: [],
      counts: { allTotal: 0, allUnread: 0, todayTotal: 0, todayUnread: 0, starred: 0 },
      syncStatus: { syncing: false, lastSyncAt: 0, feedCount: 0, authRequired: false, autoReload: true },
      sidebarMode: readStorage(STORAGE_KEYS.sidebarMode, "folders"),
      collapsedFolders: new Set(readStorage(STORAGE_KEYS.collapsed, [])),
      selectedScope: "all_unread",
      initialAutoSelected: false,
      unreadOnly: false,
      searchQuery: "",
      entries: [],
      loadingEntries: true,
      selectedEntryId: null,
      activeEntry: null,
      loadingDetail: false,
      useExtracted: false,
      extracting: false,
      fontSize: Number(readStorage(STORAGE_KEYS.fontSize, 16)) || 16,
      isSerif: Boolean(readStorage(STORAGE_KEYS.serif, false)),
      mobilePane: "feeds",
      errorMsg: "",
      modal: null,
      pendingRetryFn: null,
    };

    function t() {
      return I18N[state.lang] || I18N.en;
    }

    function renderLangButtonHtml(extraCls) {
      const enCls = state.lang === "en" ? "nnw-lang-opt is-active" : "nnw-lang-opt";
      const zhCls = state.lang === "zh" ? "nnw-lang-opt is-active" : "nnw-lang-opt";
      return `
        <button type="button" class="nnw-lang-switch${extraCls ? " " + extraCls : ""}" data-action="toggle-lang" title="${escapeHtml(t().langSwitchTip)}">
          <span class="${enCls}">EN</span>
          <span class="nnw-lang-sep">/</span>
          <span class="${zhCls}">中文</span>
        </button>
      `;
    }

    function renderLicensePillHtml() {
      const lic = state.license;
      if (!lic || (lic.edition === "community" && !lic.serial)) {
        return "";
      }
      const dict = t();
      if (lic.isPro) {
        return `<button type="button" class="nnw-pro-pill is-pro" data-action="open-pro-modal" title="${escapeHtml(dict.proPillTip)}">${escapeHtml(dict.proBadgeActive)}</button>`;
      }
      const label = dict.freeBadgeQuota(state.feeds.length, lic.feedLimit || 20);
      return `<button type="button" class="nnw-pro-pill" data-action="open-pro-modal" title="${escapeHtml(dict.proPillTip)}">${escapeHtml(label)}</button>`;
    }

    root.style.setProperty("--nnw-article-size", `${state.fontSize}px`);
    root.dataset.mobilePane = state.mobilePane;

    root.addEventListener(
      "error",
      (ev) => {
        if (ev.target && ev.target.tagName === "IMG") {
          ev.target.style.display = "none";
        }
      },
      true
    );

    root.innerHTML = `
      <aside class="nnw-pane nnw-pane-feeds">
        <div class="nnw-toolbar" id="nnw-sidebar-toolbar"></div>
        <div class="nnw-scroll nnw-sidebar-body" id="nnw-sidebar-scroll"></div>
      </aside>

      <section class="nnw-pane nnw-pane-list">
        <div class="nnw-toolbar" id="nnw-list-toolbar"></div>
        <div class="nnw-search-bar">
          <div class="nnw-search-box">
            <span class="nnw-search-icon">⌕</span>
            <input type="text" class="nnw-search-input" id="nnw-search-input" autocomplete="off" />
            <span class="nnw-search-clear" id="nnw-search-clear" style="display:none;">×</span>
          </div>
        </div>
        <div class="nnw-scroll" id="nnw-list-scroll"></div>
      </section>

      <article class="nnw-pane nnw-pane-detail">
        <div class="nnw-toolbar" id="nnw-detail-toolbar"></div>
        <div class="nnw-scroll nnw-article-scroll" id="nnw-detail-scroll"></div>
      </article>

      <input type="file" id="nnw-opml-file-input" accept=".opml,.xml,text/xml" style="display:none;" />
      <div id="nnw-modal-host"></div>
      <div id="nnw-toast-host"></div>
    `;

    const elSidebarToolbar = root.querySelector("#nnw-sidebar-toolbar");
    const elSidebar = root.querySelector("#nnw-sidebar-scroll");
    const elListToolbar = root.querySelector("#nnw-list-toolbar");
    const elListScroll = root.querySelector("#nnw-list-scroll");
    const elDetailToolbar = root.querySelector("#nnw-detail-toolbar");
    const elDetailScroll = root.querySelector("#nnw-detail-scroll");
    const elSearchInput = root.querySelector("#nnw-search-input");
    const elSearchClear = root.querySelector("#nnw-search-clear");
    const elOpmlInput = root.querySelector("#nnw-opml-file-input");
    const elModalHost = root.querySelector("#nnw-modal-host");
    const elToastHost = root.querySelector("#nnw-toast-host");

    let toastTimer = null;
    function showToast(msg) {
      if (toastTimer) clearTimeout(toastTimer);
      elToastHost.innerHTML = `<div class="nnw-toast">${escapeHtml(msg)}</div>`;
      toastTimer = setTimeout(() => {
        elToastHost.innerHTML = "";
      }, 2800);
    }

    async function apiFetch(path, options) {
      const opts = Object.assign({}, options || {});
      const headers = Object.assign({}, opts.headers || {});
      headers["X-Reader-Lang"] = state.lang;
      const tok = readAdminToken();
      if (tok) {
        headers["X-Admin-Token"] = tok;
      }
      opts.headers = headers;

      const res = await fetch(apiBase + path, opts);
      let data = {};
      try {
        data = await res.json();
      } catch (_) {}

      if (res.status === 401 && data.authRequired) {
        const err = new Error(data.error || "Unauthorized");
        err.isAuthError = true;
        throw err;
      }
      if (res.status === 402 && data.upgradeRequired) {
        const err = new Error(data.error || "Pro required");
        err.isUpgradeError = true;
        throw err;
      }
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      return data;
    }

    function activeCategorySlugFallback() {
      if (state.selectedScope.startsWith("category_slug:")) {
        return state.selectedScope.slice("category_slug:".length);
      }
      if (state.selectedScope.startsWith("feed:")) {
        const fid = state.selectedScope.slice("feed:".length);
        const fd = state.feeds.find((x) => x.id === fid);
        if (fd && fd.categorySlug) return fd.categorySlug;
      }
      return (state.categories[0] && state.categories[0].slug) || "";
    }

    function currentScopeTitle() {
      const dict = t();
      const s = state.selectedScope;
      if (s === "all_unread") return dict.smartAllUnread;
      if (s === "today") return dict.smartToday;
      if (s === "starred") return dict.smartStarred;
      if (s === "all") return dict.smartAll;
      if (s.startsWith("category_slug:")) {
        const slug = s.slice("category_slug:".length);
        const cat = state.categories.find((c) => c.slug === slug);
        return cat ? cat.name : slug;
      }
      if (s.startsWith("feed:")) {
        const fid = s.slice("feed:".length);
        const f = state.feeds.find((x) => x.id === fid);
        return f ? f.title : dict.defaultFeedFallback;
      }
      return dict.defaultListFallback;
    }

    function renderToolbarsAndSearch() {
      const dict = t();
      const syncTip = state.syncStatus.lastSyncAt
        ? dict.lastSyncTip(formatFullTime(state.syncStatus.lastSyncAt))
        : dict.syncNowTip;

      elSidebarToolbar.innerHTML = `
        <div class="nnw-segmented" role="tablist" aria-label="${escapeHtml(dict.sidebarAria)}">
          <button type="button" class="nnw-seg-btn${state.sidebarMode === "folders" ? " is-active" : ""}" data-action="sidebar-mode" data-mode="folders">${escapeHtml(dict.modeFolders)}</button>
          <button type="button" class="nnw-seg-btn${state.sidebarMode === "flat" ? " is-active" : ""}" data-action="sidebar-mode" data-mode="flat">${escapeHtml(dict.modeFlat)}</button>
        </div>
        <div class="nnw-toolbar-group">
          <button type="button" class="nnw-btn" data-action="sync" title="${escapeHtml(syncTip)}">
            <span class="nnw-sync-icon${state.syncStatus.syncing ? " nnw-spin" : ""}">↻</span>
            <span>${escapeHtml(dict.syncBtn)}</span>
          </button>
          ${renderLangButtonHtml("nnw-mobile-only")}
        </div>
      `;

      const effectiveUnread = state.selectedScope === "all_unread" ? "1" : state.unreadOnly ? "1" : "0";
      const disAttr = state.selectedScope === "all_unread" ? "disabled" : "";

      elListToolbar.innerHTML = `
        <div class="nnw-toolbar-group" style="min-width:0;flex:1;">
          <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="feeds">${escapeHtml(dict.mobileBackFeeds)}</button>
          <span class="nnw-toolbar-title">${escapeHtml(currentScopeTitle())}</span>
        </div>
        <div class="nnw-toolbar-group">
          <div class="nnw-segmented">
            <button type="button" class="nnw-seg-btn${effectiveUnread === "0" ? " is-active" : ""}" data-action="filter-unread" data-unread="0" ${disAttr}>${escapeHtml(dict.filterAll)}</button>
            <button type="button" class="nnw-seg-btn${effectiveUnread === "1" ? " is-active" : ""}" data-action="filter-unread" data-unread="1" ${disAttr}>${escapeHtml(dict.filterUnread)}</button>
          </div>
          <button type="button" class="nnw-btn" data-action="mark-scope-read" title="${escapeHtml(dict.markScopeReadTip)}">${escapeHtml(dict.markScopeReadBtn)}</button>
        </div>
      `;

      elSearchInput.placeholder = dict.searchPlaceholder;
      elSearchClear.title = dict.clearSearchTip;
    }

    function renderSidebar() {
      renderToolbarsAndSearch();
      const dict = t();
      const c = state.counts;

      const smartRows = [
        { scope: "today", icon: "☀", label: dict.smartToday, count: c.todayUnread },
        { scope: "all_unread", icon: "●", label: dict.smartAllUnread, count: c.allUnread },
        { scope: "starred", icon: "★", label: dict.smartStarred, count: c.starred },
        { scope: "all", icon: "≡", label: dict.smartAll, count: 0 },
      ];

      let htmlParts = [`<div class="nnw-section-label"><span>${escapeHtml(dict.smartSection)}</span></div>`];
      for (const sm of smartRows) {
        const sel = state.selectedScope === sm.scope ? " is-selected" : "";
        const badge = sm.count > 0 ? `<span class="nnw-badge">${sm.count}</span>` : "";
        htmlParts.push(`
          <div class="nnw-nav-row${sel}" data-scope="${escapeHtml(sm.scope)}">
            <span class="nnw-smart-icon">${sm.icon}</span>
            <span class="nnw-nav-label">${escapeHtml(sm.label)}</span>
            ${badge}
          </div>
        `);
      }

      htmlParts.push(`
        <div class="nnw-section-label">
          <span>${escapeHtml(dict.subsSection(state.feeds.length))}</span>
          <span class="nnw-section-actions">
            <button type="button" class="nnw-mini-btn" data-action="open-add-feed" title="${escapeHtml(dict.addFeedMiniTip)}">${escapeHtml(dict.addFeedMini)}</button>
            <button type="button" class="nnw-mini-btn" data-action="open-packs-modal" title="${escapeHtml(dict.packsMiniTip)}">${escapeHtml(dict.packsMini)}</button>
            <button type="button" class="nnw-mini-btn" data-action="open-cat-manager" title="${escapeHtml(dict.manageTabsMiniTip)}">${escapeHtml(dict.manageTabsMini)}</button>
          </span>
        </div>
      `);

      if (state.sidebarMode === "flat") {
        const sorted = [...state.feeds].sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN"));
        for (const fd of sorted) {
          htmlParts.push(renderFeedRowHtml(fd, dict));
        }
      } else {
        const feedsBySlug = new Map();
        for (const cat of state.categories) {
          feedsBySlug.set(cat.slug, []);
        }
        for (const fd of state.feeds) {
          const slug = fd.categorySlug || "";
          if (!feedsBySlug.has(slug)) feedsBySlug.set(slug, []);
          feedsBySlug.get(slug).push(fd);
        }

        for (const cat of state.categories) {
          const list = feedsBySlug.get(cat.slug) || [];
          const catScope = `category_slug:${cat.slug}`;
          const isCollapsed = state.collapsedFolders.has(cat.slug);
          const sumUnread = list.reduce((acc, x) => acc + (x.unreadCount || 0), 0);
          const sel = state.selectedScope === catScope ? " is-selected" : "";
          const badge = sumUnread > 0 ? `<span class="nnw-badge">${sumUnread}</span>` : "";

          htmlParts.push(`
            <div class="nnw-nav-row nnw-folder-row${sel}" data-scope="${escapeHtml(catScope)}">
              <span class="nnw-folder-chevron${isCollapsed ? " is-collapsed" : ""}" data-toggle-folder="${escapeHtml(cat.slug)}" title="${escapeHtml(dict.toggleFolderTip)}">▾</span>
              <span class="nnw-nav-label">${escapeHtml(cat.name)}</span>
              <span class="nnw-row-actions">
                <button type="button" class="nnw-row-act-btn" data-quick-add-cat="${escapeHtml(cat.slug)}" title="${escapeHtml(dict.quickAddCatTip)}">+</button>
                <button type="button" class="nnw-row-act-btn" data-action="open-cat-manager" title="${escapeHtml(dict.quickManageCatTip)}">⚙</button>
              </span>
              ${badge}
            </div>
            <div class="nnw-folder-children${isCollapsed ? " is-collapsed" : ""}">
              ${
                list.length
                  ? list.map((fd) => renderFeedRowHtml(fd, dict)).join("")
                  : `<div style="padding:4px 8px 6px 24px;font-size:11.5px;color:var(--color-text-subdue);">${escapeHtml(dict.emptyFolder)}</div>`
              }
            </div>
          `);
        }
      }

      elSidebar.innerHTML = htmlParts.join("");
    }

    function renderFeedRowHtml(fd, dict) {
      const fScope = `feed:${fd.id}`;
      const sel = state.selectedScope === fScope ? " is-selected" : "";
      const badge = fd.unreadCount > 0 ? `<span class="nnw-badge">${fd.unreadCount}</span>` : "";
      const errDot = fd.lastError
        ? `<span class="nnw-feed-err" title="${escapeHtml(dict.fetchErrTip(fd.lastError))}"></span>`
        : "";
      const fav = faviconUrlOf(fd.domain);
      const favImg = fav
        ? `<img src="${escapeHtml(fav)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : "";
      const tip = fd.lastError ? `${fd.title} (${fd.lastError})` : `${fd.title}\n${fd.url}`;

      return `
        <div class="nnw-nav-row${sel}" data-scope="${escapeHtml(fScope)}" title="${escapeHtml(tip)}">
          <span class="nnw-feed-icon">
            <span>${escapeHtml(monogramOf(fd.title))}</span>
            ${favImg}
          </span>
          <span class="nnw-nav-label">${escapeHtml(fd.title)}</span>
          <span class="nnw-row-actions">
            <button type="button" class="nnw-row-act-btn" data-edit-feed="${escapeHtml(fd.id)}" title="${escapeHtml(dict.editFeedTip)}">✎</button>
            <button type="button" class="nnw-row-act-btn is-danger" data-delete-feed="${escapeHtml(fd.id)}" title="${escapeHtml(dict.delFeedTip)}">×</button>
          </span>
          ${errDot}
          ${badge}
        </div>
      `;
    }

    function renderEntryList() {
      renderToolbarsAndSearch();
      const dict = t();

      if (state.errorMsg) {
        elListScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-empty-title">${escapeHtml(dict.connFailedTitle)}</div>
            <div>${escapeHtml(state.errorMsg)}</div>
            <button type="button" class="nnw-btn nnw-btn-primary" data-action="retry-bootstrap">${escapeHtml(dict.retryBtn)}</button>
          </div>
        `;
        return;
      }

      if (state.loadingEntries) {
        elListScroll.innerHTML = `<div class="nnw-empty"><div>${escapeHtml(dict.loadingList)}</div></div>`;
        return;
      }

      if (!state.entries.length) {
        const hint = state.syncStatus.syncing ? dict.emptySyncingHint : dict.emptyFilterHint;
        elListScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-empty-title">${escapeHtml(dict.emptyListTitle)}</div>
            <div>${escapeHtml(hint)}</div>
          </div>
        `;
        return;
      }

      const showFeedName = !state.selectedScope.startsWith("feed:");
      elListScroll.innerHTML = state.entries
        .map((it) => {
          const readCls = it.isRead ? " is-read" : "";
          const selCls = it.id === state.selectedEntryId ? " is-selected" : "";
          const dot = !it.isRead ? `<span class="nnw-unread-dot" title="${escapeHtml(dict.unreadDotTip)}"></span>` : "";
          const star = it.isStarred ? `<span class="nnw-star-mark" title="${escapeHtml(dict.starredMarkTip)}">★</span>` : "";
          const feedLabel = showFeedName ? escapeHtml(it.feedTitle) : escapeHtml(it.author || it.feedTitle);
          const summaryHtml = it.summary
            ? `<div class="nnw-entry-summary">${escapeHtml(it.summary)}</div>`
            : "";

          return `
            <div class="nnw-entry-row${readCls}${selCls}" data-entry-id="${escapeHtml(it.id)}">
              <div class="nnw-entry-indicators">${dot}${star}</div>
              <div class="nnw-entry-main">
                <div class="nnw-entry-meta">
                  <span class="nnw-entry-feed">${feedLabel}</span>
                  <span class="nnw-entry-time">${escapeHtml(formatRelativeTime(it.publishedAt, dict))}</span>
                </div>
                <div class="nnw-entry-title">${escapeHtml(it.title)}</div>
                ${summaryHtml}
              </div>
            </div>
          `;
        })
        .join("");
    }

    function renderDetail() {
      const dict = t();
      const entry = state.activeEntry;

      if (!entry) {
        elDetailToolbar.innerHTML = `
          <div class="nnw-detail-meta-left">
            <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${escapeHtml(dict.mobileBackList)}</button>
            <span class="nnw-detail-date">${escapeHtml(dict.readerViewLabel)}</span>
          </div>
          <div class="nnw-toolbar-group">
            <button type="button" class="nnw-btn${state.isSerif ? " is-active" : ""}" data-action="toggle-serif" title="${escapeHtml(dict.serifTip)}">${escapeHtml(dict.serifBtn)}</button>
            <button type="button" class="nnw-btn" data-action="font-dec" title="${escapeHtml(dict.fontDecTip)}">A-</button>
            <button type="button" class="nnw-btn" data-action="font-inc" title="${escapeHtml(dict.fontIncTip)}">A+</button>
            ${renderLicensePillHtml()}
            ${renderLangButtonHtml("")}
          </div>
        `;
        elDetailScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-empty-title">${escapeHtml(dict.emptyDetailTitle)}</div>
            <div>${escapeHtml(dict.emptyDetailSub)}</div>
            <div class="nnw-shortcuts">
              <span><kbd class="nnw-kbd">j</kbd>/<kbd class="nnw-kbd">k</kbd> ${escapeHtml(dict.scPrevNext)}</span>
              <span><kbd class="nnw-kbd">m</kbd> ${escapeHtml(dict.scRead)}</span>
              <span><kbd class="nnw-kbd">s</kbd> ${escapeHtml(dict.scStar)}</span>
              <span><kbd class="nnw-kbd">e</kbd> ${escapeHtml(dict.scExtract)}</span>
              <span><kbd class="nnw-kbd">v</kbd> ${escapeHtml(dict.scOpen)}</span>
              <span><kbd class="nnw-kbd">r</kbd> ${escapeHtml(dict.scSync)}</span>
            </div>
          </div>
        `;
        return;
      }

      const readBtnLabel = entry.isRead ? dict.markUnreadBtn : dict.markReadBtn;
      const starBtnLabel = entry.isStarred ? dict.starredBtn : dict.starBtn;
      const extractActive = state.useExtracted && Boolean(entry.extractedHtml);
      const extractLabel = state.extracting
        ? dict.extractingBtn
        : extractActive
        ? dict.extractedActiveBtn
        : dict.extractBtn;

      elDetailToolbar.innerHTML = `
        <div class="nnw-detail-meta-left">
          <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${escapeHtml(dict.mobileBackList)}</button>
          <span class="nnw-detail-source-pill" title="${escapeHtml(entry.feedTitle)}">${escapeHtml(entry.feedTitle)}</span>
          <span class="nnw-detail-date">${escapeHtml(formatFullTime(entry.publishedAt))}</span>
        </div>
        <div class="nnw-toolbar-group">
          <button type="button" class="nnw-btn" data-action="toggle-read" title="${escapeHtml(dict.toggleReadTip)}">${escapeHtml(readBtnLabel)}</button>
          <button type="button" class="nnw-btn${entry.isStarred ? " is-active" : ""}" data-action="toggle-star" title="${escapeHtml(dict.toggleStarTip)}">${escapeHtml(starBtnLabel)}</button>
          <button type="button" class="nnw-btn${extractActive ? " is-active" : ""}" data-action="toggle-extract" ${state.extracting ? "disabled" : ""} title="${escapeHtml(dict.extractTip)}">${escapeHtml(extractLabel)}</button>
          <button type="button" class="nnw-btn${state.isSerif ? " is-active" : ""}" data-action="toggle-serif" title="${escapeHtml(dict.serifTip)}">${escapeHtml(dict.serifBtn)}</button>
          <button type="button" class="nnw-btn" data-action="font-dec" title="${escapeHtml(dict.fontDecTip)}">A-</button>
          <button type="button" class="nnw-btn" data-action="font-inc" title="${escapeHtml(dict.fontIncTip)}">A+</button>
          <a class="nnw-btn nnw-btn-primary" href="${escapeHtml(resolveSafeUrl(entry.url, "", false) || "#")}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(dict.openOriginalTip)}">${escapeHtml(dict.openOriginalBtn)}</a>
          ${renderLicensePillHtml()}
          ${renderLangButtonHtml("")}
        </div>
      `;

      if (state.loadingDetail) {
        elDetailScroll.innerHTML = `<div class="nnw-empty"><div>${escapeHtml(dict.loadingDetail)}</div></div>`;
        return;
      }

      const rawBody = extractActive ? entry.extractedHtml : entry.contentHtml;
      const cleanBody = sanitizeArticleHtml(rawBody, entry.url, dict.noContent);
      const plainLen = (rawBody || "").replace(/<[^>]+>/g, "").trim().length;
      const showTruncatedHint = !extractActive && plainLen < 200 && entry.url;

      const authorSpan = entry.author
        ? `<span>${escapeHtml(dict.authorPrefix(entry.author))}</span><span>·</span>`
        : "";
      const safeOriginal = resolveSafeUrl(entry.url, "", false) || "#";

      elDetailScroll.innerHTML = `
        <div class="nnw-article-container${state.isSerif ? " is-serif" : ""}">
          <a class="nnw-article-headline" href="${escapeHtml(safeOriginal)}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(entry.title)}
          </a>
          <div class="nnw-article-byline">
            <span>${escapeHtml(entry.feedTitle)}</span>
            <span>·</span>
            ${authorSpan}
            <span>${escapeHtml(formatFullTime(entry.publishedAt))}</span>
          </div>
          <div class="nnw-prose">${cleanBody}</div>
          ${
            showTruncatedHint
              ? `<div class="nnw-extract-hint">
                   <span>${escapeHtml(dict.truncatedHint)}</span>
                   <button type="button" class="nnw-btn nnw-btn-primary" data-action="toggle-extract">${escapeHtml(dict.extractFullBtn)}</button>
                 </div>`
              : ""
          }
        </div>
      `;
    }

    function renderAll() {
      renderSidebar();
      renderEntryList();
      renderDetail();
      renderModal();
    }

    // ---------------- Modal Rendering ----------------
    function renderModal() {
      const m = state.modal;
      if (!m) {
        elModalHost.innerHTML = "";
        return;
      }
      const dict = t();

      if (m.type === "pro") {
        const lic = state.license || {};
        const hasSerial = Boolean(lic.serial);
        const buyUrl = resolveSafeUrl(lic.purchaseUrl, "", false) || "https://github.com/yanic-lab/briefbox";
        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalProTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <form id="nnw-pro-form" class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.modalProSubtitle)}</div>
                ${m.notice ? `<div class="nnw-alert">${escapeHtml(m.notice)}</div>` : ""}
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div class="nnw-pro-perks">
                  <div>${escapeHtml(dict.proPerk1)}</div>
                  <div>${escapeHtml(dict.proPerk2)}</div>
                  <div>${escapeHtml(dict.proPerk3)}</div>
                </div>
                ${
                  hasSerial
                    ? `<div class="nnw-modal-hint" style="color:var(--color-primary);font-weight:600;">
                         ${escapeHtml(dict.proActiveInfo(lic.serial, lic.plan || "lifetime", lic.label || "Pro"))}
                       </div>`
                    : ""
                }
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-pro-key-input">${escapeHtml(dict.labelLicenseKey)}</label>
                  <input id="nnw-pro-key-input" class="nnw-input" type="text" required placeholder="${escapeHtml(dict.placeholderLicenseKey)}" value="${escapeHtml(m.key || "")}" />
                </div>
              </form>
              <div class="nnw-modal-footer">
                ${
                  hasSerial
                    ? `<button type="button" class="nnw-btn-danger" data-action="deactivate-pro" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.deactivateBtn)}</button>`
                    : `<a class="nnw-btn-outline" href="${escapeHtml(buyUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(dict.getProKeyBtn)}</a>`
                }
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal">${escapeHtml(dict.cancelBtn)}</button>
                  <button type="submit" form="nnw-pro-form" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>
                    ${escapeHtml(m.saving ? dict.activatingBtn : dict.activateProBtn)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "packs") {
        const isPro = Boolean(state.license && state.license.isPro);
        const cardsHtml = (state.packs || [])
          .map((pk) => {
            const pName = state.lang === "zh" ? pk.nameZh : pk.nameEn;
            const pDesc = state.lang === "zh" ? pk.descZh : pk.descEn;
            const allDone = pk.installedCount >= pk.totalCount;
            const tags = (pk.sampleTitles || [])
              .map((st) => `<span class="nnw-pack-tag">${escapeHtml(st)}</span>`)
              .join("");

            let actionBtns = "";
            if (allDone) {
              actionBtns = `<button type="button" class="nnw-btn-outline" disabled>${escapeHtml(dict.packAllInstalledBtn)}</button>`;
            } else if (isPro) {
              actionBtns = `<button type="button" class="nnw-btn-solid" data-install-pack="${escapeHtml(pk.id)}" data-mode="full" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.packInstallFullBtn(pk.totalCount))}</button>`;
            } else {
              actionBtns = `
                <div class="nnw-toolbar-group">
                  <button type="button" class="nnw-btn-outline" data-install-pack="${escapeHtml(pk.id)}" data-mode="starter" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.packStarterBtn(pk.starterCount))}</button>
                  <button type="button" class="nnw-btn-solid" data-action="open-pro-modal">${escapeHtml(dict.packUnlockFullBtn(pk.totalCount))}</button>
                </div>
              `;
            }

            return `
              <div class="nnw-pack-card">
                <div class="nnw-pack-top">
                  <div class="nnw-pack-title-row">
                    <span>${escapeHtml(pk.icon)}</span>
                    <span>${escapeHtml(pName)}</span>
                  </div>
                  <span class="nnw-cat-slug">${escapeHtml(dict.packInstalledStat(pk.installedCount, pk.totalCount))}</span>
                </div>
                <div class="nnw-pack-desc">${escapeHtml(pDesc)}</div>
                <div class="nnw-pack-tags">${tags}</div>
                <div class="nnw-pack-actions">
                  <span></span>
                  ${actionBtns}
                </div>
              </div>
            `;
          })
          .join("");

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal nnw-modal-wide" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalPacksTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <div class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.modalPacksHint)}</div>
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div class="nnw-pack-grid">${cardsHtml}</div>
              </div>
              <div class="nnw-modal-footer">
                <span></span>
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal">${escapeHtml(dict.doneBtn)}</button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "auth") {
        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalAuthTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <form id="nnw-auth-form" class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.modalAuthHint)}</div>
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <input id="nnw-auth-token-input" class="nnw-input" type="password" required placeholder="${escapeHtml(dict.placeholderAuthToken)}" />
              </form>
              <div class="nnw-modal-footer">
                <span></span>
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal">${escapeHtml(dict.cancelBtn)}</button>
                  <button type="submit" form="nnw-auth-form" class="nnw-btn-solid">${escapeHtml(dict.unlockBtn)}</button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "feed") {
        const isEdit = Boolean(m.feedId);
        const catOptions = state.categories
          .map(
            (c) =>
              `<option value="${escapeHtml(c.slug)}" ${c.slug === m.categorySlug ? "selected" : ""}>${escapeHtml(c.name)} (/${escapeHtml(c.slug)})</option>`
          )
          .join("");

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(isEdit ? dict.modalEditFeedTitle : dict.modalAddFeedTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <form id="nnw-feed-form" class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.modalFeedHint)}</div>
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-f-url">${escapeHtml(dict.labelFeedUrl)}</label>
                  <div class="nnw-input-row">
                    <input id="nnw-f-url" class="nnw-input" type="url" required placeholder="${escapeHtml(dict.placeholderFeedUrl)}" value="${escapeHtml(m.url || "")}" />
                    <button type="button" class="nnw-btn-outline" data-action="discover-feed" ${m.discovering || m.saving ? "disabled" : ""}>
                      ${escapeHtml(m.discovering ? dict.detectingBtn : dict.detectTitleBtn)}
                    </button>
                  </div>
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-f-title">${escapeHtml(isEdit ? dict.labelFeedTitle : dict.labelFeedTitleOpt)}</label>
                  <input id="nnw-f-title" class="nnw-input" type="text" ${isEdit ? "required" : ""} placeholder="${escapeHtml(dict.placeholderFeedTitle)}" value="${escapeHtml(m.title || "")}" />
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-f-cat">${escapeHtml(dict.labelFeedCat)}</label>
                  <select id="nnw-f-cat" class="nnw-select">${catOptions}</select>
                </div>
              </form>
              <div class="nnw-modal-footer">
                ${
                  isEdit
                    ? `<button type="button" class="nnw-btn-danger" data-delete-feed="${escapeHtml(m.feedId)}" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.unsubscribeBtn)}</button>`
                    : `<span></span>`
                }
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                  <button type="submit" form="nnw-feed-form" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>
                    ${escapeHtml(m.saving ? dict.savingBtn : isEdit ? dict.saveChangesBtn : dict.addSubBtn)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "delete-feed") {
        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalUnsubTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <div class="nnw-modal-body">
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div style="font-size:13.5px;font-weight:600;color:var(--color-text-highlight);">
                  ${escapeHtml(dict.unsubQuestion(m.title))}
                </div>
                <div class="nnw-modal-hint" style="word-break:break-all;white-space:pre-line;">${escapeHtml(dict.unsubHint(m.url))}</div>
              </div>
              <div class="nnw-modal-footer">
                <span></span>
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.keepBtn)}</button>
                  <button type="button" class="nnw-btn-danger" data-action="confirm-delete-feed" ${m.saving ? "disabled" : ""}>
                    ${escapeHtml(m.saving ? dict.deletingBtn : dict.confirmUnsubBtn)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "categories") {
        const totalCats = state.categories.length;
        const rowsHtml = state.categories
          .map((cat, idx) => {
            const isRenaming = m.renamingSlug === cat.slug;
            const isDeleting = m.deletingSlug === cat.slug;
            const otherCats = state.categories.filter((c) => c.slug !== cat.slug);

            let subPanel = "";
            if (isRenaming) {
              subPanel = `
                <div class="nnw-cat-subpanel">
                  <div class="nnw-input-row">
                    <input type="text" class="nnw-input" id="nnw-cat-rename-input" value="${escapeHtml(m.renameVal || cat.name)}" placeholder="${escapeHtml(dict.renamePlaceholder)}" />
                    <button type="button" class="nnw-btn-solid" data-cat-save-rename="${escapeHtml(cat.slug)}" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.saveBtn)}</button>
                    <button type="button" class="nnw-btn-outline" data-action="cat-cancel-sub" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                  </div>
                </div>
              `;
            } else if (isDeleting) {
              const migrateOptions = otherCats
                .map((oc) => `<option value="${escapeHtml(oc.slug)}">${escapeHtml(dict.migrateToOpt(oc.name))}</option>`)
                .join("");
              subPanel = `
                <div class="nnw-cat-subpanel">
                  <div style="color:var(--color-text-paragraph);">
                    ${escapeHtml(dict.deleteCatPrompt(cat.name, cat.feedCount))}
                  </div>
                  ${
                    cat.feedCount > 0
                      ? `<select class="nnw-select" id="nnw-cat-delete-mode">
                           ${migrateOptions}
                           <option value="">${escapeHtml(dict.deleteWithFeedsOpt)}</option>
                         </select>`
                      : ""
                  }
                  <div class="nnw-input-row" style="justify-content:flex-end;">
                    <button type="button" class="nnw-btn-outline" data-action="cat-cancel-sub" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                    <button type="button" class="nnw-btn-danger" data-cat-confirm-delete="${escapeHtml(cat.slug)}" ${m.saving ? "disabled" : ""}>
                      ${escapeHtml(m.saving ? dict.processingBtn : dict.confirmDeleteTabBtn)}
                    </button>
                  </div>
                </div>
              `;
            }

            return `
              <div class="nnw-cat-card">
                <div class="nnw-cat-card-main">
                  <div class="nnw-cat-info">
                    <span class="nnw-cat-name">${escapeHtml(cat.name)}</span>
                    <span class="nnw-cat-slug">/${escapeHtml(cat.slug)}</span>
                    <span class="nnw-cat-count">${escapeHtml(dict.catFeedCount(cat.feedCount))}</span>
                  </div>
                  <div class="nnw-toolbar-group">
                    <button type="button" class="nnw-btn" data-cat-move="${escapeHtml(cat.slug)}" data-dir="up" ${idx === 0 || m.saving ? "disabled" : ""} title="${escapeHtml(dict.moveUpTip)}">↑</button>
                    <button type="button" class="nnw-btn" data-cat-move="${escapeHtml(cat.slug)}" data-dir="down" ${idx === totalCats - 1 || m.saving ? "disabled" : ""} title="${escapeHtml(dict.moveDownTip)}">↓</button>
                    <button type="button" class="nnw-btn" data-cat-start-rename="${escapeHtml(cat.slug)}" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.renameBtn)}</button>
                    <button type="button" class="nnw-btn" data-cat-start-delete="${escapeHtml(cat.slug)}" ${totalCats <= 1 || m.saving ? "disabled" : ""} style="color:var(--color-negative);">${escapeHtml(dict.deleteBtn)}</button>
                  </div>
                </div>
                ${subPanel}
              </div>
            `;
          })
          .join("");

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal nnw-modal-wide" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalCatsTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">×</button>
              </div>
              <div class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.modalCatsHint)}</div>
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div class="nnw-cat-list">${rowsHtml}</div>
                <form id="nnw-cat-add-form" class="nnw-cat-add-box">
                  <label class="nnw-label">${escapeHtml(dict.addCatLabel)}</label>
                  <div class="nnw-input-row">
                    <input type="text" class="nnw-input" id="nnw-new-cat-name" required placeholder="${escapeHtml(dict.newCatNamePlaceholder)}" value="${escapeHtml(m.newName || "")}" style="flex:1.4;" />
                    <input type="text" class="nnw-input" id="nnw-new-cat-slug" placeholder="${escapeHtml(dict.newCatSlugPlaceholder)}" value="${escapeHtml(m.newSlug || "")}" style="flex:1;" />
                    <button type="submit" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.createTabBtn)}</button>
                  </div>
                </form>
                <div class="nnw-opml-bar">
                  <span class="nnw-label">${escapeHtml(dict.opmlLabel)}</span>
                  <div class="nnw-toolbar-group">
                    <button type="button" class="nnw-btn-outline" data-action="import-opml" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.importOpmlBtn)}</button>
                    <a class="nnw-btn-outline" href="${escapeHtml(apiBase)}/api/manage/opml/export" download="briefbox-subscriptions.opml">${escapeHtml(dict.exportOpmlBtn)}</a>
                  </div>
                </div>
              </div>
              <div class="nnw-modal-footer">
                <span></span>
                <div class="nnw-modal-footer-right">
                  <button type="button" class="nnw-btn-outline" data-action="close-modal">${escapeHtml(dict.doneBtn)}</button>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    }

    function openProModal(noticeMsg) {
      state.modal = {
        type: "pro",
        key: "",
        saving: false,
        notice: noticeMsg || "",
        error: "",
      };
      renderModal();
      const inp = root.querySelector("#nnw-pro-key-input");
      if (inp) inp.focus();
    }

    function openPacksModal() {
      state.modal = {
        type: "packs",
        saving: false,
        error: "",
      };
      renderModal();
    }

    function promptAdminAuth(retryCallback) {
      state.pendingRetryFn = retryCallback || null;
      state.modal = { type: "auth", error: "" };
      renderModal();
      const inp = root.querySelector("#nnw-auth-token-input");
      if (inp) inp.focus();
    }

    function openAddFeedModal(presetCategorySlug) {
      state.modal = {
        type: "feed",
        feedId: "",
        url: "",
        title: "",
        categorySlug: presetCategorySlug || activeCategorySlugFallback(),
        discovering: false,
        saving: false,
        error: "",
      };
      renderModal();
      const inp = root.querySelector("#nnw-f-url");
      if (inp) inp.focus();
    }

    function openEditFeedModal(feedId) {
      const fd = state.feeds.find((x) => x.id === feedId);
      if (!fd) return;
      state.modal = {
        type: "feed",
        feedId: fd.id,
        url: fd.url,
        title: fd.title,
        categorySlug: fd.categorySlug || activeCategorySlugFallback(),
        discovering: false,
        saving: false,
        error: "",
      };
      renderModal();
    }

    function openDeleteFeedModal(feedId) {
      const fd = state.feeds.find((x) => x.id === feedId);
      if (!fd) return;
      state.modal = {
        type: "delete-feed",
        feedId: fd.id,
        title: fd.title,
        url: fd.url,
        saving: false,
        error: "",
      };
      renderModal();
    }

    function openCategoryManagerModal() {
      state.modal = {
        type: "categories",
        renamingSlug: "",
        renameVal: "",
        deletingSlug: "",
        newName: "",
        newSlug: "",
        saving: false,
        error: "",
      };
      renderModal();
    }

    function applyServerMeta(meta) {
      if (meta.license) state.license = meta.license;
      if (meta.packs) state.packs = meta.packs;
      if (meta.categories) {
        state.categories = meta.categories;
        syncGlanceNavbarDom(state.categories);
      }
      if (meta.counts) state.counts = meta.counts;
      if (meta.feeds) state.feeds = meta.feeds;
      if (meta.syncStatus) state.syncStatus = meta.syncStatus;
      renderSidebar();
      renderDetail();
    }

    function adjustLocalUnread(feedId, publishedAt, delta) {
      state.counts.allUnread = Math.max(0, (state.counts.allUnread || 0) + delta);
      const todayCutoff = Math.floor(Date.now() / 1000) - 86400;
      if (publishedAt >= todayCutoff) {
        state.counts.todayUnread = Math.max(0, (state.counts.todayUnread || 0) + delta);
      }
      const fd = state.feeds.find((x) => x.id === feedId);
      if (fd) {
        fd.unreadCount = Math.max(0, (fd.unreadCount || 0) + delta);
      }
      renderSidebar();
    }

    async function loadBootstrap(loadListAfter) {
      try {
        const data = await apiFetch("/api/bootstrap");
        state.errorMsg = "";
        applyServerMeta(data);

        if (!state.initialAutoSelected) {
          state.initialAutoSelected = true;
          if ((state.counts.allUnread || 0) > 0) {
            state.selectedScope = "all_unread";
          } else if ((state.counts.todayTotal || 0) > 0) {
            state.selectedScope = "today";
          } else {
            state.selectedScope = "all";
          }
          renderSidebar();
        }

        if (loadListAfter) {
          await loadEntries();
        }
      } catch (err) {
        state.errorMsg = t().connFailedMsg(apiBase || window.location.origin, err.message);
        state.loadingEntries = false;
        renderEntryList();
      }
    }

    async function loadEntries() {
      state.loadingEntries = true;
      renderEntryList();
      try {
        const qs = new URLSearchParams({
          scope: state.selectedScope,
          unread_only: state.unreadOnly ? "1" : "0",
          q: state.searchQuery,
          limit: "150",
        });
        const data = await apiFetch(`/api/entries?${qs.toString()}`);
        state.entries = data.entries || [];
        state.errorMsg = "";
      } catch (err) {
        state.errorMsg = err.message;
      } finally {
        state.loadingEntries = false;
        renderEntryList();
      }
    }

    async function selectEntry(entryId) {
      const rowItem = state.entries.find((x) => x.id === entryId);
      if (!rowItem) return;

      state.selectedEntryId = entryId;
      state.useExtracted = false;
      state.extracting = false;
      state.mobilePane = "detail";
      root.dataset.mobilePane = "detail";

      const wasUnread = !rowItem.isRead;
      if (wasUnread) {
        rowItem.isRead = true;
        adjustLocalUnread(rowItem.feedId, rowItem.publishedAt, -1);
      }
      renderEntryList();

      const domRow = elListScroll.querySelector(`[data-entry-id="${CSS.escape(entryId)}"]`);
      if (domRow) {
        domRow.scrollIntoView({ block: "nearest" });
      }

      state.loadingDetail = true;
      renderDetail();

      try {
        const data = await apiFetch(`/api/entries/${entryId}?mark_read=${wasUnread ? "1" : "0"}`);
        if (state.selectedEntryId !== entryId) return;
        state.activeEntry = data.entry;
        state.loadingDetail = false;
        if (data.counts || data.feeds || data.categories) {
          applyServerMeta(data);
        }
        elDetailScroll.scrollTop = 0;
        renderDetail();
      } catch (_) {
        state.loadingDetail = false;
        renderDetail();
      }
    }

    async function toggleActiveRead() {
      const entry = state.activeEntry;
      if (!entry) return;
      const nextRead = !entry.isRead;
      entry.isRead = nextRead;
      const listItem = state.entries.find((x) => x.id === entry.id);
      if (listItem) listItem.isRead = nextRead;
      adjustLocalUnread(entry.feedId, entry.publishedAt, nextRead ? -1 : 1);
      renderEntryList();
      renderDetail();

      try {
        const data = await apiFetch("/api/entries/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [entry.id], isRead: nextRead }),
        });
        applyServerMeta(data);
      } catch (_) {}
    }

    async function toggleActiveStar() {
      const entry = state.activeEntry;
      if (!entry) return;
      const nextStar = !entry.isStarred;
      entry.isStarred = nextStar;
      const listItem = state.entries.find((x) => x.id === entry.id);
      if (listItem) listItem.isStarred = nextStar;
      state.counts.starred = Math.max(0, (state.counts.starred || 0) + (nextStar ? 1 : -1));
      renderSidebar();
      renderEntryList();
      renderDetail();

      try {
        const data = await apiFetch(`/api/entries/${entry.id}/star`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isStarred: nextStar }),
        });
        applyServerMeta(data);
      } catch (_) {}
    }

    async function toggleExtractFulltext() {
      const entry = state.activeEntry;
      if (!entry || state.extracting) return;

      if (state.useExtracted) {
        state.useExtracted = false;
        renderDetail();
        return;
      }

      if (entry.extractedHtml) {
        state.useExtracted = true;
        renderDetail();
        return;
      }

      state.extracting = true;
      renderDetail();
      try {
        const data = await apiFetch(`/api/entries/${entry.id}/extract`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (state.activeEntry && state.activeEntry.id === entry.id && data.extractedHtml) {
          state.activeEntry.extractedHtml = data.extractedHtml;
          state.useExtracted = true;
        }
      } catch (_) {
      } finally {
        state.extracting = false;
        renderDetail();
      }
    }

    async function markCurrentScopeRead() {
      const unreadInList = state.entries.filter((x) => !x.isRead);
      if (!unreadInList.length && state.selectedScope !== "all_unread") return;

      for (const it of state.entries) {
        it.isRead = true;
      }
      if (state.activeEntry) {
        state.activeEntry.isRead = true;
      }
      renderEntryList();
      renderDetail();

      try {
        const payload = state.searchQuery
          ? { ids: unreadInList.map((x) => x.id), isRead: true }
          : { scope: state.selectedScope, isRead: true };
        const data = await apiFetch("/api/entries/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        applyServerMeta(data);
      } catch (_) {}
    }

    async function triggerSync() {
      if (state.syncStatus.syncing) return;
      state.syncStatus.syncing = true;
      renderToolbarsAndSearch();
      try {
        await apiFetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ force: false }),
        });
        pollSyncUntilDone();
      } catch (_) {
        state.syncStatus.syncing = false;
        renderToolbarsAndSearch();
      }
    }

    let syncPollTimer = null;
    function pollSyncUntilDone() {
      if (syncPollTimer) clearTimeout(syncPollTimer);
      syncPollTimer = setTimeout(async () => {
        try {
          const data = await apiFetch("/api/bootstrap");
          applyServerMeta(data);
          if (data.syncStatus && data.syncStatus.syncing) {
            pollSyncUntilDone();
          } else {
            await loadEntries();
          }
        } catch (_) {
          state.syncStatus.syncing = false;
          renderToolbarsAndSearch();
        }
      }, 2200);
    }

    elOpmlInput.addEventListener("change", async () => {
      const file = elOpmlInput.files && elOpmlInput.files[0];
      elOpmlInput.value = "";
      if (!file) return;

      const text = await file.text();
      if (state.modal && state.modal.type === "categories") {
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
      }
      try {
        const data = await apiFetch("/api/manage/opml/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ opml: text }),
        });
        applyServerMeta(data);
        if (state.modal && state.modal.type === "categories") {
          state.modal.saving = false;
          renderModal();
        }
        if (data.added > 0) {
          pollSyncUntilDone();
        }
        showToast(t().toastOpmlImported(data.added || 0, data.skipped || 0));
      } catch (err) {
        if (err.isUpgradeError) {
          openProModal(err.message);
          return;
        }
        if (err.isAuthError) {
          promptAdminAuth(() => openCategoryManagerModal());
          return;
        }
        if (state.modal && state.modal.type === "categories") {
          state.modal.saving = false;
          state.modal.error = err.message;
          renderModal();
        }
      }
    });

    root.addEventListener("submit", async (ev) => {
      if (ev.target.id === "nnw-pro-form" && state.modal && state.modal.type === "pro") {
        ev.preventDefault();
        const inp = root.querySelector("#nnw-pro-key-input");
        const keyVal = (inp && inp.value.trim()) || "";
        if (!keyVal) return;
        state.modal.key = keyVal;
        state.modal.saving = true;
        state.modal.error = "";
        state.modal.notice = "";
        renderModal();
        try {
          const data = await apiFetch("/api/license/activate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: keyVal }),
          });
          state.modal = null;
          renderModal();
          applyServerMeta(data);
          showToast(t().toastProActivated);
        } catch (err) {
          if (state.modal && state.modal.type === "pro") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      if (ev.target.id === "nnw-auth-form" && state.modal && state.modal.type === "auth") {
        ev.preventDefault();
        const inp = root.querySelector("#nnw-auth-token-input");
        const val = (inp && inp.value.trim()) || "";
        if (!val) return;
        writeAdminToken(val);
        const retry = state.pendingRetryFn;
        state.pendingRetryFn = null;
        state.modal = null;
        renderModal();
        if (retry) retry();
        return;
      }

      if (ev.target.id === "nnw-feed-form" && state.modal && state.modal.type === "feed") {
        ev.preventDefault();
        const urlEl = root.querySelector("#nnw-f-url");
        const titleEl = root.querySelector("#nnw-f-title");
        const catEl = root.querySelector("#nnw-f-cat");
        const savedModalSnapshot = Object.assign({}, state.modal, {
          url: (urlEl && urlEl.value.trim()) || "",
          title: (titleEl && titleEl.value.trim()) || "",
          categorySlug: (catEl && catEl.value) || "",
        });
        state.modal = Object.assign({}, savedModalSnapshot, { saving: true, error: "" });
        renderModal();

        const isEdit = Boolean(savedModalSnapshot.feedId);
        try {
          const endpoint = isEdit ? "/api/manage/feeds/update" : "/api/manage/feeds/add";
          const payload = isEdit
            ? {
                id: savedModalSnapshot.feedId,
                url: savedModalSnapshot.url,
                title: savedModalSnapshot.title,
                categorySlug: savedModalSnapshot.categorySlug,
              }
            : {
                url: savedModalSnapshot.url,
                title: savedModalSnapshot.title,
                categorySlug: savedModalSnapshot.categorySlug,
              };
          const data = await apiFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const targetFeedId = data.feedId;
          state.modal = null;
          renderModal();
          applyServerMeta(data);
          if (!isEdit && targetFeedId) {
            state.selectedScope = `feed:${targetFeedId}`;
            renderSidebar();
          }
          await loadEntries();
          showToast(isEdit ? t().toastFeedSaved : t().toastFeedAdded);
        } catch (err) {
          if (err.isUpgradeError) {
            openProModal(err.message);
            return;
          }
          if (err.isAuthError) {
            promptAdminAuth(() => {
              state.modal = Object.assign({}, savedModalSnapshot, { saving: false });
              renderModal();
            });
            return;
          }
          if (state.modal) {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      if (ev.target.id === "nnw-cat-add-form" && state.modal && state.modal.type === "categories") {
        ev.preventDefault();
        const nameEl = root.querySelector("#nnw-new-cat-name");
        const slugEl = root.querySelector("#nnw-new-cat-slug");
        const name = (nameEl && nameEl.value.trim()) || "";
        const slug = (slugEl && slugEl.value.trim()) || "";
        if (!name) return;

        state.modal.newName = name;
        state.modal.newSlug = slug;
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();

        try {
          const data = await apiFetch("/api/manage/categories/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, slug }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "categories") {
            state.modal.newName = "";
            state.modal.newSlug = "";
            state.modal.saving = false;
            state.modal.error = "";
            renderModal();
          }
          showToast(t().toastTabCreated(name));
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openCategoryManagerModal());
            return;
          }
          if (state.modal) {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
      }
    });

    root.addEventListener("click", async (ev) => {
      if (ev.target.dataset && ev.target.dataset.modalBackdrop === "1") {
        if (!state.modal || !state.modal.saving) {
          state.modal = null;
          renderModal();
        }
        return;
      }

      const installPackBtn = ev.target.closest("[data-install-pack]");
      if (installPackBtn && state.modal && state.modal.type === "packs") {
        const packId = installPackBtn.dataset.installPack;
        const mode = installPackBtn.dataset.mode || "full";
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/packs/install", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ packId, mode }),
          });
          applyServerMeta(data);
          if (data.categorySlug) {
            state.selectedScope = `category_slug:${data.categorySlug}`;
            renderSidebar();
          }
          if (state.modal && state.modal.type === "packs") {
            state.modal.saving = false;
            renderModal();
          }
          if (data.added > 0) {
            pollSyncUntilDone();
          }
          showToast(t().toastPackInstalled(data.added || 0));
        } catch (err) {
          if (err.isUpgradeError) {
            openProModal(err.message);
            return;
          }
          if (err.isAuthError) {
            promptAdminAuth(() => openPacksModal());
            return;
          }
          if (state.modal && state.modal.type === "packs") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      const quickAddCat = ev.target.closest("[data-quick-add-cat]");
      if (quickAddCat) {
        ev.stopPropagation();
        openAddFeedModal(quickAddCat.dataset.quickAddCat);
        return;
      }

      const editFeedBtn = ev.target.closest("[data-edit-feed]");
      if (editFeedBtn) {
        ev.stopPropagation();
        openEditFeedModal(editFeedBtn.dataset.editFeed);
        return;
      }

      const delFeedBtn = ev.target.closest("[data-delete-feed]");
      if (delFeedBtn) {
        ev.stopPropagation();
        openDeleteFeedModal(delFeedBtn.dataset.deleteFeed);
        return;
      }

      const catMoveBtn = ev.target.closest("[data-cat-move]");
      if (catMoveBtn && state.modal && state.modal.type === "categories") {
        const slug = catMoveBtn.dataset.catMove;
        const direction = catMoveBtn.dataset.dir;
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/categories/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug, direction }),
          });
          applyServerMeta(data);
          state.modal.saving = false;
          renderModal();
          showToast(t().toastTabReordered);
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openCategoryManagerModal());
            return;
          }
          state.modal.saving = false;
          state.modal.error = err.message;
          renderModal();
        }
        return;
      }

      const catStartRename = ev.target.closest("[data-cat-start-rename]");
      if (catStartRename && state.modal && state.modal.type === "categories") {
        const slug = catStartRename.dataset.catStartRename;
        const cat = state.categories.find((c) => c.slug === slug);
        state.modal.renamingSlug = slug;
        state.modal.renameVal = cat ? cat.name : "";
        state.modal.deletingSlug = "";
        state.modal.error = "";
        renderModal();
        const inp = root.querySelector("#nnw-cat-rename-input");
        if (inp) inp.focus();
        return;
      }

      const catSaveRename = ev.target.closest("[data-cat-save-rename]");
      if (catSaveRename && state.modal && state.modal.type === "categories") {
        const slug = catSaveRename.dataset.catSaveRename;
        const inp = root.querySelector("#nnw-cat-rename-input");
        const newName = (inp && inp.value.trim()) || "";
        if (!newName) return;
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/categories/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug, name: newName }),
          });
          applyServerMeta(data);
          state.modal.saving = false;
          state.modal.renamingSlug = "";
          renderModal();
          renderEntryList();
          showToast(t().toastTabRenamed(newName));
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openCategoryManagerModal());
            return;
          }
          state.modal.saving = false;
          state.modal.error = err.message;
          renderModal();
        }
        return;
      }

      const catStartDelete = ev.target.closest("[data-cat-start-delete]");
      if (catStartDelete && state.modal && state.modal.type === "categories") {
        state.modal.deletingSlug = catStartDelete.dataset.catStartDelete;
        state.modal.renamingSlug = "";
        state.modal.error = "";
        renderModal();
        return;
      }

      const catConfirmDelete = ev.target.closest("[data-cat-confirm-delete]");
      if (catConfirmDelete && state.modal && state.modal.type === "categories") {
        const slug = catConfirmDelete.dataset.catConfirmDelete;
        const selEl = root.querySelector("#nnw-cat-delete-mode");
        const moveToSlug = selEl ? selEl.value : "";
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/categories/delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug, moveToSlug }),
          });
          if (state.selectedScope === `category_slug:${slug}`) {
            state.selectedScope = "all_unread";
          }
          applyServerMeta(data);
          state.modal.saving = false;
          state.modal.deletingSlug = "";
          renderModal();
          await loadEntries();
          showToast(t().toastTabDeleted);
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openCategoryManagerModal());
            return;
          }
          state.modal.saving = false;
          state.modal.error = err.message;
          renderModal();
        }
        return;
      }

      const folderToggle = ev.target.closest("[data-toggle-folder]");
      if (folderToggle) {
        ev.stopPropagation();
        const catSlug = folderToggle.dataset.toggleFolder;
        if (state.collapsedFolders.has(catSlug)) {
          state.collapsedFolders.delete(catSlug);
        } else {
          state.collapsedFolders.add(catSlug);
        }
        writeStorage(STORAGE_KEYS.collapsed, Array.from(state.collapsedFolders));
        renderSidebar();
        return;
      }

      const actionBtn = ev.target.closest("[data-action]");
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === "toggle-lang") {
          state.lang = state.lang === "en" ? "zh" : "en";
          writeStorage(STORAGE_KEYS.lang, state.lang);
          renderAll();
          return;
        }
        if (act === "open-pro-modal") {
          ev.stopPropagation();
          openProModal("");
          return;
        }
        if (act === "deactivate-pro" && state.modal && state.modal.type === "pro") {
          state.modal.saving = true;
          renderModal();
          try {
            const data = await apiFetch("/api/license/deactivate", { method: "POST", body: "{}" });
            state.modal = null;
            renderModal();
            applyServerMeta(data);
          } catch (_) {
            state.modal.saving = false;
            renderModal();
          }
          return;
        }
        if (act === "open-packs-modal") {
          ev.stopPropagation();
          openPacksModal();
          return;
        }
        if (act === "open-add-feed") {
          ev.stopPropagation();
          openAddFeedModal("");
          return;
        }
        if (act === "open-cat-manager") {
          ev.stopPropagation();
          openCategoryManagerModal();
          return;
        }
        if (act === "import-opml") {
          elOpmlInput.click();
          return;
        }
        if (act === "close-modal") {
          state.modal = null;
          renderModal();
          return;
        }
        if (act === "cat-cancel-sub" && state.modal && state.modal.type === "categories") {
          state.modal.renamingSlug = "";
          state.modal.deletingSlug = "";
          state.modal.error = "";
          renderModal();
          return;
        }
        if (act === "discover-feed" && state.modal && state.modal.type === "feed") {
          const urlEl = root.querySelector("#nnw-f-url");
          const titleEl = root.querySelector("#nnw-f-title");
          const catEl = root.querySelector("#nnw-f-cat");
          state.modal.url = (urlEl && urlEl.value.trim()) || "";
          state.modal.title = (titleEl && titleEl.value.trim()) || "";
          state.modal.categorySlug = (catEl && catEl.value) || state.modal.categorySlug;
          if (!state.modal.url) {
            state.modal.error = t().errEnterUrlFirst;
            renderModal();
            return;
          }
          state.modal.discovering = true;
          state.modal.error = "";
          renderModal();
          try {
            const res = await apiFetch("/api/manage/discover", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: state.modal.url }),
            });
            if (state.modal && state.modal.type === "feed") {
              state.modal.title = res.title || state.modal.title;
              state.modal.discovering = false;
              renderModal();
            }
          } catch (err) {
            if (err.isAuthError) {
              const snap = Object.assign({}, state.modal, { discovering: false });
              promptAdminAuth(() => {
                state.modal = snap;
                renderModal();
              });
              return;
            }
            if (state.modal && state.modal.type === "feed") {
              state.modal.discovering = false;
              state.modal.error = err.message;
              renderModal();
            }
          }
          return;
        }
        if (act === "confirm-delete-feed" && state.modal && state.modal.type === "delete-feed") {
          const delId = state.modal.feedId;
          state.modal.saving = true;
          state.modal.error = "";
          renderModal();
          try {
            const data = await apiFetch("/api/manage/feeds/delete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: delId }),
            });
            state.modal = null;
            renderModal();
            if (state.selectedScope === `feed:${delId}`) {
              state.selectedScope = "all_unread";
            }
            if (state.activeEntry && state.activeEntry.feedId === delId) {
              state.activeEntry = null;
              state.selectedEntryId = null;
              renderDetail();
            }
            applyServerMeta(data);
            await loadEntries();
            showToast(t().toastFeedDeleted);
          } catch (err) {
            if (err.isAuthError) {
              promptAdminAuth(() => openDeleteFeedModal(delId));
              return;
            }
            if (state.modal) {
              state.modal.saving = false;
              state.modal.error = err.message;
              renderModal();
            }
          }
          return;
        }
        if (act === "sidebar-mode") {
          state.sidebarMode = actionBtn.dataset.mode;
          writeStorage(STORAGE_KEYS.sidebarMode, state.sidebarMode);
          renderSidebar();
          return;
        }
        if (act === "sync") {
          triggerSync();
          return;
        }
        if (act === "filter-unread") {
          state.unreadOnly = actionBtn.dataset.unread === "1";
          elListScroll.scrollTop = 0;
          loadEntries();
          return;
        }
        if (act === "mark-scope-read") {
          markCurrentScopeRead();
          return;
        }
        if (act === "toggle-read") {
          toggleActiveRead();
          return;
        }
        if (act === "toggle-star") {
          toggleActiveStar();
          return;
        }
        if (act === "toggle-extract") {
          toggleExtractFulltext();
          return;
        }
        if (act === "toggle-serif") {
          state.isSerif = !state.isSerif;
          writeStorage(STORAGE_KEYS.serif, state.isSerif);
          renderDetail();
          return;
        }
        if (act === "font-dec" || act === "font-inc") {
          state.fontSize = Math.min(22, Math.max(13, state.fontSize + (act === "font-inc" ? 1 : -1)));
          writeStorage(STORAGE_KEYS.fontSize, state.fontSize);
          root.style.setProperty("--nnw-article-size", `${state.fontSize}px`);
          return;
        }
        if (act === "retry-bootstrap") {
          loadBootstrap(true);
          return;
        }
        if (act === "mobile-nav") {
          state.mobilePane = actionBtn.dataset.pane || "feeds";
          root.dataset.mobilePane = state.mobilePane;
          return;
        }
      }

      const scopeRow = ev.target.closest("[data-scope]");
      if (scopeRow) {
        state.selectedScope = scopeRow.dataset.scope;
        state.mobilePane = "list";
        root.dataset.mobilePane = "list";
        elListScroll.scrollTop = 0;
        renderSidebar();
        loadEntries();
        return;
      }

      const entryRow = ev.target.closest("[data-entry-id]");
      if (entryRow) {
        selectEntry(entryRow.dataset.entryId);
      }
    });

    let searchTimer = null;
    elSearchInput.addEventListener("input", () => {
      const val = elSearchInput.value.trim();
      elSearchClear.style.display = val ? "inline" : "none";
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.searchQuery = val;
        elListScroll.scrollTop = 0;
        loadEntries();
      }, 220);
    });

    elSearchClear.addEventListener("click", () => {
      elSearchInput.value = "";
      elSearchClear.style.display = "none";
      state.searchQuery = "";
      loadEntries();
    });

    function openExternalUrl(rawUrl) {
      const safe = resolveSafeUrl(rawUrl, "", false);
      if (!safe) return;
      if (state.license && state.license.edition === "desktop") {
        apiFetch("/api/system/open-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: safe }),
        }).catch(() => {});
        return;
      }
      window.open(safe, "_blank", "noopener,noreferrer");
    }

    document.addEventListener("click", (ev) => {
      if (!state.license || state.license.edition !== "desktop") return;
      const extLink = ev.target && ev.target.closest ? ev.target.closest('a[target="_blank"]') : null;
      if (extLink && extLink.href) {
        ev.preventDefault();
        openExternalUrl(extLink.href);
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (!document.body.contains(root)) return;
      if (ev.key === "Escape" && state.modal && !state.modal.saving) {
        state.modal = null;
        renderModal();
        return;
      }
      if (state.modal) return;

      const activeTag = (document.activeElement && document.activeElement.tagName) || "";
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.altKey
      ) {
        return;
      }

      if (ev.key === "j" || ev.key === "ArrowDown") {
        if (!state.entries.length) return;
        ev.preventDefault();
        const idx = state.entries.findIndex((x) => x.id === state.selectedEntryId);
        const nextIdx = Math.min(state.entries.length - 1, idx + 1);
        selectEntry(state.entries[nextIdx].id);
      } else if (ev.key === "k" || ev.key === "ArrowUp") {
        if (!state.entries.length) return;
        ev.preventDefault();
        const idx = state.entries.findIndex((x) => x.id === state.selectedEntryId);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        selectEntry(state.entries[prevIdx].id);
      } else if (ev.key === "m") {
        toggleActiveRead();
      } else if (ev.key === "s") {
        toggleActiveStar();
      } else if (ev.key === "e") {
        toggleExtractFulltext();
      } else if (ev.key === "v") {
        if (state.activeEntry && state.activeEntry.url) {
          openExternalUrl(state.activeEntry.url);
        }
      } else if (ev.key === "r") {
        triggerSync();
      }
    });

    renderAll();
    loadBootstrap(true).then(() => {
      if (state.syncStatus.syncing) {
        pollSyncUntilDone();
      }
    });

    setInterval(() => {
      if (document.visibilityState === "visible" && !state.syncStatus.syncing && !state.modal) {
        loadBootstrap(false);
      }
    }, 120000);
  }

  function scanAndMount() {
    const root = document.getElementById("briefbox-root") || document.getElementById("nnw-reader-root");
    if (root) {
      mountReader(root);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scanAndMount);
  } else {
    scanAndMount();
  }

  const observer = new MutationObserver(() => {
    scanAndMount();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
