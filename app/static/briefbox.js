/* BriefBox (简匣) — Personal Intelligence Center & 3-Pane RSS UI
 * Default UI language: English ("en"), with 1-click EN/中文 toggle in the top-right corner.
 */
(function () {
  "use strict";

  const APP_VERSION = "1.1.5";
  const GITHUB_RELEASE_API = "https://api.github.com/repos/yanic-lab/briefbox/releases/latest";
  const GITHUB_RELEASES_URL = "https://github.com/yanic-lab/briefbox/releases";
  const UPDATE_CHECK_INTERVAL_MS = 12 * 3600 * 1000;
  const DOCKER_UPGRADE_CMD = "docker compose pull && docker compose up -d";

  const STORAGE_KEYS = {
    lang: "nnw_lang",
    sidebarMode: "nnw_sidebar_mode",
    collapsed: "nnw_collapsed_folders",
    uiFontSize: "nnw_ui_font_size",
    fontSize: "nnw_font_size",
    serif: "nnw_use_serif",
    uiSettings: "nnw_ui_settings_v1",
    deskSnapshot: "nnw_desk_snapshot_v1",
    updatePrefs: "nnw_update_prefs_v1",
    updateCache: "nnw_update_cache_v1",
  };

  const DEFAULT_UI_SETTINGS = {
    theme: "midnight-teal",
    accentColor: "",
    customBgColor: "",
    uiFont: "system-sans",
    customUiFont: "",
    articleFont: "follow-ui",
    customArticleFont: "",
    uiFontSize: 15,
    fontSize: 16,
    lineHeight: "normal",
    contentWidth: "normal",
  };

  const THEME_PRESETS = [
    { id: "midnight-teal", bg: "#181d25", dot: "#5ed3c6", light: false, en: "Midnight Teal", zh: "午夜青", subEn: "Dark · Default", subZh: "深色 · 默认" },
    { id: "deep-slate", bg: "#1d232b", dot: "#7ab8f5", light: false, en: "Deep Slate", zh: "深板岩", subEn: "Dark · Cool Blue", subZh: "深色 · 冷灰蓝" },
    { id: "github-dark", bg: "#101419", dot: "#58a6ff", light: false, en: "GitHub Dark", zh: "极夜黑", subEn: "Dark · High Contrast", subZh: "深色 · 高对比" },
    { id: "obsidian", bg: "#0b0c0f", dot: "#a78bfa", light: false, en: "Obsidian OLED", zh: "曜石纯黑", subEn: "Dark · Pure Black", subZh: "深色 · 纯黑护眼" },
    { id: "warm-espresso", bg: "#201c17", dot: "#f59e0b", light: false, en: "Warm Espresso", zh: "暖棕夜读", subEn: "Dark · Warm Amber", subZh: "深色 · 暖琥珀" },
    { id: "paper-light", bg: "#f3f5f8", dot: "#0969da", light: true, en: "Paper Light", zh: "浅色纸感", subEn: "Light · Clean Day", subZh: "浅色 · 清爽日间" },
    { id: "warm-sepia", bg: "#efe8dc", dot: "#b45309", light: true, en: "Warm Sepia", zh: "羊皮护眼", subEn: "Light · Book Paper", subZh: "浅色 · 纸书质感" },
  ];

  const ACCENT_SWATCHES = [
    "#5ed3c6",
    "#58a6ff",
    "#818cf8",
    "#10b981",
    "#f59e0b",
    "#f43f5e",
    "#a855f7",
    "#06b6d4",
    "#0969da",
    "#b45309",
  ];

  const FONT_STACKS = {
    "system-sans":
      '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif',
    "modern-sans":
      '"Inter", "HarmonyOS Sans SC", "MiSans", "OPPO Sans", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
    "editorial-serif":
      '"Charter", "Iowan Old Style", "Georgia", "Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", "STSong", "SimSun", serif',
    wenkai:
      '"LXGW WenKai", "LXGW WenKai Screen", "Kaiti SC", "STKaiti", "KaiTi", serif',
    "geek-mono":
      '"JetBrains Mono", "SF Mono", "Fira Code", "Cascadia Code", "Consolas", "PingFang SC", monospace',
  };

  const SESSION_TOKEN_KEY = "nnw_admin_token";

  // Authentic Lucide Icons (https://github.com/lucide-icons/lucide) — 24x24, 1.75px stroke
  const LUCIDE_PATHS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    "star-filled": '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor"/>',
    highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    "trending-up": '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    "list-checks": '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    folders: '<path d="M20 17a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.9a2 2 0 0 1-1.69-.9l-.81-1.2a2 2 0 0 0-1.67-.9H8a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2Z"/><path d="M2 8v11a2 2 0 0 0 2 2h14"/>',
    "folder-open": '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    "refresh-cw": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    "check-check": '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>',
    circle: '<circle cx="12" cy="12" r="9"/>',
    "circle-check": '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
    "book-open-text": '<path d="M12 7v14"/><path d="M16 12h2"/><path d="M16 8h2"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/><path d="M6 12h2"/><path d="M6 8h2"/>',
    "notebook-text": '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9.5 8h5"/><path d="M9.5 12H16"/><path d="M9.5 16H14"/>',
    languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    "list-filter": '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',
    cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
    waypoints: '<circle cx="12" cy="4.5" r="2.5"/><path d="m10.2 6.3-3.9 3.9"/><circle cx="4.5" cy="12" r="2.5"/><path d="M7 12h10"/><circle cx="19.5" cy="12" r="2.5"/><path d="m13.8 17.7 3.9-3.9"/><circle cx="12" cy="19.5" r="2.5"/>',
    "message-square": '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    "pen-line": '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
    type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
    "external-link": '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    "trash-2": '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    "arrow-up": '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    "arrow-down": '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
    rss: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>',
    keyboard: '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
    "hard-drive": '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>',
    "bar-chart-3": '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    "code-2": '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
    award: '<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>',
  };

  function lucide(name, size, extraCls) {
    const sz = size || 14;
    const cls = extraCls ? `nnw-lucide ${extraCls}` : "nnw-lucide";
    const inner = LUCIDE_PATHS[name] || LUCIDE_PATHS.circle;
    return `<svg class="${cls}" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  function categoryIconName(id) {
    const map = {
      "zh-top": "trending-up",
      "global-tech": "globe",
      "ai-llm": "cpu",
      "ai-frontier": "cpu",
      "indie-blogs": "pen-line",
      "indie-builders": "terminal",
      "macro-finance": "bar-chart-3",
      "macro-markets": "bar-chart-3",
      "dev-open": "code-2",
      "hardware-geek": "hard-drive",
    };
    return map[id] || "rss";
  }

  const I18N = {
    en: {
      sidebarAria: "Subscription layout mode",
      modeFolders: "Folders",
      modeFlat: "Flat",
      syncBtn: "Sync",
      syncNowTip: "Sync feeds now (Shortcut: r)",
      lastSyncTip: (t) => `Last synced: ${t} (Shortcut: r)`,
      smartSection: "Intelligence Views",
      smartToday: "Today",
      smartAllUnread: "All Unread",
      smartStarred: "Starred",
      smartNotes: "Notes & Highlights",
      smartAll: "All Briefings",
      subsSectionTitle: "Feeds",
      subsSection: (n) => `Feeds (${n})`,
      winMinTip: "Minimize",
      winMaxTip: "Maximize / Restore",
      winCloseTip: "Close",
      addFeedMini: "Add Subscription",
      addFeedMiniTip: "Add RSS / Atom / JSON or WeChat Official Account",
      batchMini: "Batch",
      batchMiniTip: "Batch import, batch edit & batch delete subscriptions",
      packsMini: "Packs",
      packsMiniTip: "1-click Curated Intelligence Packs",
      manageTabsMini: "Tabs",
      manageTabsMiniTip: "Manage category tabs & OPML",
      settingsBtnTip: "Settings: Theme colors, fonts & preferences (Shortcut: ,)",
      settingsShortBtn: "Settings",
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
      markScopeReadBtn: "Mark Read",
      markScopeReadTip: "Mark all items in current list as read",
      searchPlaceholder: "Search briefings, keywords, or sources…",
      clearSearchTip: "Clear search",
      connFailedTitle: "Connection Failed",
      connFailedMsg: (base, err) => `Could not reach ${base} (${err})`,
      dmgMoveHint: "Running from a read-only DMG or translocated path. Please drag BriefBox.app into /Applications and reopen.",
      retryBtn: "Retry",
      restartEngineBtn: "Restart Local Engine",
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
      markUnreadBtn: "Unread",
      markReadBtn: "Read",
      toggleReadTip: "Toggle read / unread (Shortcut: m)",
      starredBtn: "Starred",
      starBtn: "Star",
      toggleStarTip: "Toggle star (Shortcut: s)",
      extractingBtn: "Extracting…",
      extractedActiveBtn: "Full Text",
      extractBtn: "Full Text",
      extractTip: "Extract full article from webpage (Shortcut: e)",
      openOriginalBtn: "Original",
      openOriginalTip: "Open original webpage in new tab (Shortcut: v)",
      loadingDetail: "Loading briefing…",
      loadingDetailEngineBooting: "Starting local BriefBox service — loading article automatically…",
      detailLoadFailedTitle: "Unable to load briefing",
      noContent: "(No content available)",
      authorPrefix: (a) => `By ${a}`,
      truncatedHint: "This source only provides a short summary. Extract the full webpage text to read inline.",
      extractFullBtn: "Extract Full Text",
      defaultFeedFallback: "Feed",
      defaultListFallback: "Briefings",

      // Pro & Packs
      proBadgeActive: "PRO",
      freeBadgeQuota: (cur, lim) => `FREE ${cur}/${lim}`,
      proPillTip: "BriefBox Pro License Status",
      modalPacksTitle: "Curated Intelligence Packs",
      modalPacksHint: "Turn BriefBox into a ready-made domain intelligence terminal in one click.",
      packInstalledStat: (inst, tot) => `${inst} / ${tot} active`,
      packInstallFullBtn: (tot) => `Install Full Pack (${tot})`,
      packAllInstalledBtn: "All Installed",
      packStarterBtn: (n) => `Try Free Starter (${n})`,
      packUnlockFullBtn: (tot) => `Unlock Full Pack (${tot})`,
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

      // Settings Page
      settingsTitle: "Settings & Appearance",
      backToReaderBtn: "← Back to Reader",
      resetDefaultsBtn: "Reset Defaults",
      toastSettingsReset: "Appearance and typography reset to defaults",
      setNavAppearance: "Theme & Colors",
      setNavTypography: "Fonts & Reading",
      setNavFeeds: "Batch & Data",
      setNavAbout: "Updates & About",
      setShortcutsTitle: "Keyboard Shortcuts & License",
      updCardTitle: "Software Version & Updates",
      updCardDesc: "Lightweight client-side check via GitHub Releases — notifies quietly with a dot on the Settings icon.",
      updCheckBtn: "Check for Updates",
      updCheckingBtn: "Checking…",
      updUpToDate: "Up to date",
      updNeverChecked: "Not checked yet",
      updLastChecked: (t) => `Last checked: ${t}`,
      updNewBadge: (v) => `New version v${v} available`,
      updGearTipSuffix: (v) => ` · Update v${v} available`,
      updAutoCheckLabel: "Automatically check for updates in background (every 12 hours)",
      updProxyLabel: "GitHub Download Acceleration Prefix (optional, HTTPS only)",
      updProxyPlaceholder: "e.g. https://ghfast.top (leave empty for direct GitHub)",
      updProxySavedToast: "Update acceleration prefix saved",
      updProxyInvalidToast: "Acceleration prefix must start with https:// and point to a public domain",
      updDownloadAssetBtn: (label, mb) => `Download ${label}${mb ? ` (${mb} MB)` : ""}`,
      updOpenReleaseBtn: "Release Page",
      updDockerHint: "Pull the latest image to upgrade your Docker / Glance deployment:",
      updCopyDockerBtn: "Copy Upgrade Command",
      updDockerCopiedToast: "Docker upgrade command copied",
      updToastLatest: (v) => `Already on the latest version (v${v})`,
      updToastFound: (v) => `New version v${v} is available`,
      setThemeCardTitle: "Color Theme Presets",
      setThemeCardDesc: "Choose a dark or light workspace palette, then customize accent or background colors freely.",
      themeFollowHost: "Follow Host",
      themeFollowHostSub: "Inherit Glance theme",
      setAccentTitle: "Custom Theme Accent Color",
      setAccentDesc: "Highlights unread dots, selected items, primary buttons, and links.",
      usePresetColorBtn: "Use Theme Default",
      setCustomBgTitle: "Custom Workspace Background",
      setCustomBgDesc: "Optional custom background color — surfaces, borders, and text contrast adapt automatically.",
      usePresetBgBtn: "Use Preset Background",
      setPreviewTitle: "Live Appearance & Typography Preview",
      previewSampleSource: "BriefBox Intelligence",
      previewSampleHeadline: "Local-First Personal Intelligence Desk — Custom Theme & Typography",
      previewSampleBody: "Clean three-pane reading workflow with instant keyboard navigation, customizable accent colors, and tailored typography for effortless daily signal triage.",
      setUiFontTitle: "Interface Font (UI)",
      setUiFontDesc: "Applies across sidebars, timelines, toolbars, and dialogs.",
      setArticleFontTitle: "Article Reading Font",
      setArticleFontDesc: "Applies to briefing headlines and body prose in the reading pane.",
      fontOptFollowUi: "Same as Interface Font",
      fontOptSystemSans: "System Sans (SF Pro / PingFang / YaHei)",
      fontOptModernSans: "Modern Humanist Sans (Inter / HarmonyOS / MiSans)",
      fontOptSerif: "Editorial Serif (Charter / Georgia / Songti)",
      fontOptWenkai: "Calligraphic Kaiti (LXGW WenKai / Kaiti)",
      fontOptMono: "Developer Monospace (JetBrains Mono / SF Mono)",
      fontOptCustom: "Custom Local / System Font…",
      customFontPlaceholder: 'e.g. LXGW WenKai, Source Han Serif SC, Georgia',
      detectLocalFontsBtn: "Load Installed Fonts",
      localFontsLoaded: (n) => `Detected ${n} installed fonts`,
      setLayoutTitle: "Font Sizes, Line Spacing & Reading Width",
      setLayoutDesc: "Adjust global interface text/control size independently from article reading typography.",
      labelUiFontSize: (px) => `Interface & Control Size (${px}px)`,
      labelFontSize: (px) => `Article Font Size (${px}px)`,
      labelLineHeight: "Line Height",
      lhCompact: "Compact (1.6)",
      lhNormal: "Balanced (1.78)",
      lhRelaxed: "Relaxed (1.95)",
      labelContentWidth: "Reading Measure",
      cwNormal: "Standard (700px)",
      cwWide: "Wide (860px)",
      cwFull: "Full Width",
      setBatchCardTitle: "Subscription Batch Tools & Backup",
      setBatchCardDesc: "Import multiple feeds at once, batch edit URLs/categories, clean up broken feeds, or export OPML.",
      openBatchImportBtn: "+ Batch Import RSS",
      openBatchManageBtn: "Batch Edit / Delete Feeds",
      openCatTabsBtn: "Manage Category Tabs",
      scSettings: "Open Settings",
      engineBootingHint: "Starting local BriefBox engine…",

      // Batch Import, Batch Edit & Batch Delete
      tabSingleAdd: "Single Source",
      tabBatchImport: "Batch Import RSS",
      tabBatchManage: (n) => `Batch Edit & Delete (${n})`,
      modalBatchTitle: "Subscription Batch Center",
      batchImportHint: 'Paste multiple RSS / Atom / JSON Feed URLs (one per line, "Title, https://...", Markdown [Title](URL), or raw OPML XML), or load from a file.',
      batchImportPlaceholder: "https://openai.com/news/rss.xml\nArs Technica, https://arstechnica.com/feed/\n[selfh.st](https://selfh.st/rss/)",
      loadFromFileBtn: "Load File (.opml / .txt / .csv)",
      batchCatAutoOpt: "Auto (Preserve OPML folders / Imported tab)",
      batchCatNewOpt: "+ Create New Category Tab…",
      batchNewCatPlaceholder: "Enter new category tab name",
      batchFetchTitlesLabel: "Auto-detect titles for untitled feed URLs",
      startBatchImportBtn: "Import Feeds",
      importingBtn: "Importing…",
      batchImportDoneSummary: (added, skipped, failed) =>
        `Imported ${added} feeds · ${skipped} skipped (duplicate/quota) · ${failed} failed`,
      batchSearchPlaceholder: "Filter feeds by title or URL…",
      batchAllCatsOpt: "All Categories",
      batchAllStatusOpt: "All Status",
      batchErrOnlyOpt: (n) => `Fetch Errors Only (${n})`,
      batchInlineEditBtn: "Inline Edit Table",
      batchSelectAllLabel: (n) => `Select visible (${n})`,
      batchInvertBtn: "Invert",
      batchClearSelBtn: "Clear",
      batchSelectedStat: (n) => `${n} selected`,
      batchActMoveBtn: "Move Category",
      batchActReplaceBtn: "Find & Replace",
      batchActDeleteBtn: (n) => `Delete (${n})`,
      batchMovePrompt: (n) => `Move ${n} selected feeds to category:`,
      applyMoveBtn: "Apply Move",
      batchReplacePrompt: (n) => `Batch modify ${n} selected feeds:`,
      replaceScopeUrl: "Feed URL",
      replaceScopeTitle: "Feed Title",
      replaceScopeBoth: "URL & Title",
      findPlaceholder: "Find text (e.g. https://rsshub.app)",
      replacePlaceholder: "Replace with (e.g. https://my-rss.io)",
      prefixPlaceholder: "Optional: prepend title prefix",
      applyReplaceBtn: "Apply Changes",
      batchDeleteConfirmPrompt: (n) => `Permanently unsubscribe ${n} selected feeds and remove their cached articles?`,
      confirmBatchDeleteBtn: (n) => `Confirm Delete (${n})`,
      saveInlineEditsBtn: (n) => `Save Inline Edits (${n})`,
      colTitle: "Title",
      colUrl: "Feed URL",
      colCategory: "Category",
      colStats: "Unread / Total",
      noFeedsMatchFilter: "No subscriptions match the current filter.",
      toastBatchImported: (n) => `Batch imported ${n} feeds`,
      toastBatchUpdated: (n) => `Updated ${n} subscriptions`,
      toastBatchDeleted: (n) => `Deleted ${n} subscriptions`,

      // Rankings & WeChat Official Accounts
      rankingsMini: "Rankings",
      rankingsMiniTip: "Explore most-subscribed RSS rankings & leaderboards",
      tabRankings: "Top Feed Rankings",
      tabCuratedPacks: "Domain Packs",
      modalRankingsTitle: "Popular & Authoritative Feed Rankings",
      rankingsHint: "See what thousands of readers subscribe to — curated authority charts plus live Feedly subscriber count search.",
      rankSearchPlaceholder: "Search any keyword or #topic by real subscriber count (e.g. rust, #design, podcast)…",
      rankSearchBtn: "Search Live",
      rankClearBtn: "Reset",
      rankLiveTopicBtn: "Refresh Live Counts",
      rankLoading: "Loading subscriber rankings…",
      rankSubsFmt: (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k subscribers` : `${n} subscribers`),
      rankVelFmt: (v) => `~${v}/wk`,
      rankSubBtn: "Subscribe",
      rankSubbedBtn: "Subscribed",
      rankBatchSubBtn: (n) => `Subscribe Selected (${n})`,
      rankTargetCatLabel: "Add to:",
      rankLiveBadge: "Live Feedly Subscriber Ranking",
      rankCuratedBadge: "Curated Authority Leaderboard",

      tabWechatAdd: "WeChat MP",
      setNavWechat: "WeChat Feeds",
      modalWechatTitle: "Subscribe to WeChat Official Accounts",
      wechatModalHint: "Search by WeChat account name or paste any mp.weixin.qq.com/s/... article link.",
      wxStatusMpOk: "MP Direct: Ready",
      wxStatusMpExp: "MP Direct: Expired",
      wxStatusMpOff: "MP Direct: Not Configured",
      wxStatusBridgeOk: "Bridge: Connected",
      wxStatusBridgeOff: "Bridge: None",
      wxConfigJumpBtn: "Configure Channels",
      wxSearchPlaceholder: "Account name (e.g. 机器之心) or https://mp.weixin.qq.com/s/...",
      wxSearchBtn: "Search",
      wxSearchingBtn: "Searching…",
      wxLoadBridgeListBtn: "Browse Bridge Feeds",
      wxChannelMpTag: "MP Direct",
      wxChannelBridgeTag: "WeWe/Bridge",
      wxNoResults: "No matching WeChat accounts found.",
      setWxMpTitle: "Channel A · Built-in WeChat MP Direct (Zero Extra Containers)",
      setWxMpDesc: "Log into mp.weixin.qq.com in Chrome and click 1-Click Sync in the BriefBox Chrome Extension, or paste your MP Token & Cookie below.",
      labelWxToken: "WeChat MP Token (digits from mp.weixin.qq.com URL)",
      placeholderWxToken: "e.g. 1284930211",
      labelWxCookie: "WeChat MP Session Cookie",
      placeholderWxCookie: "Paste Cookie header from logged-in mp.weixin.qq.com (or sync via Chrome Extension)",
      labelWxInterval: "Minimum Refresh Interval (minutes, anti-rate-limit)",
      saveWxMpBtn: "Save & Verify MP Auth",
      clearWxMpBtn: "Clear MP Auth",
      toastWxSaved: "WeChat channel settings saved",
      setWxBridgeTitle: "Channel B · Self-Hosted Bridge (WeWe-RSS / we-mp-rss / RSSHub)",
      setWxBridgeDesc: "Optional: connect your local/LAN WeWe-RSS server (automatically whitelisted for local access).",
      labelWxBridgeUrl: "Bridge Base URL",
      placeholderWxBridgeUrl: "e.g. http://localhost:4000",
      labelWxBridgeAuth: "Bridge Auth Code (optional AUTH_CODE)",
      placeholderWxBridgeAuth: "Optional AUTH_CODE",
      saveWxBridgeBtn: "Save Bridge Config",
      openWxSubBtn: "Subscribe WeChat Account",

      // v4: AI & Highlights / Notes
      setNavAi: "LLM & AI",
      aiSumBtn: "Summary",
      aiSumTip: "Token-frugal TL;DR & key takeaways (Shortcut: a)",
      aiSumLoading: "Summarizing…",
      aiTransBtn: "Bilingual",
      aiTransTip: "Paragraph-by-paragraph bilingual translation (Shortcut: t)",
      aiTransLoading: "Translating…",
      notesDrawerBtn: "Notes",
      notesDrawerTip: "Toggle article highlights & notes drawer (Shortcut: b)",
      typoBtn: "Type",
      typoBtnTip: "Font style, size & line spacing",
      aiCardTitle: "Key Takeaways",
      aiCachedTag: "Cached · 0 Tokens",
      aiSaveAsNoteBtn: "Save to Notes",
      aiRegenBtn: "Refresh",
      bilingualMoreBtn: (rem) => `Translate remaining ${rem} paragraphs`,
      aiFilterBtn: "Smart Filter",
      aiFilteringBtn: "Filtering…",
      batchTitleTransBtn: "Translate Titles",
      foldedNoiseBanner: (n) => `Folded ${n} low-signal items based on your filter rules`,
      foldedExpandBtn: "Expand",
      foldedCollapseBtn: "Hide",
      aiTopBadge: "Pick",
      hlNoteBtn: "Note",
      hlExplainBtn: "Explain",
      hlCopyBtn: "Copy",
      hlDeleteBtn: "Delete",
      hlPlaceholder: "Add your note or #tags (Cmd/Ctrl+Enter to save, leave empty for pure highlight)…",
      hlSaveBtn: "Save",
      hlDeletedUndoMsg: "Highlight deleted",
      undoBtn: "Undo",
      hlRestoredMsg: "Highlight restored",
      hlCopiedMsg: "Copied selection",
      notesCopiedMdMsg: "Copied notes as Markdown",
      drawerTitle: "Article Notes",
      drawerEmpty: "Select any text in the article to highlight in 5 colors or jot down a note.",
      addPageNoteBtn: "Add Article Note",
      copyMdBtn: "Copy MD",
      exportMdBtn: "Export .md",
      exportJsonBtn: "Export .json",
      notebookTitle: "All Highlights & Notes",
      notebookAllColors: "All Colors",
      notebookSearchPlaceholder: "Search highlighted quotes, notes, or #tags…",
      notebookJumpBtn: "Open Article",
      setAiPresetTitle: "LLM Provider Templates & Magpie Takeover",
      setAiPresetDesc: "Zero third-party SDKs. Supports local yetone/magpie unified gateway auto-takeover and config/llm.json sync.",
      detectMagpieBtn: "Detect Local Magpie",
      magpieConnected: (origin) => `Magpie Gateway Active (${origin}) · Multi-Account Failover Ready`,
      magpieNotFound: "Local Magpie (:3425) not detected — start Magpie or choose a direct provider below",
      labelAiBaseUrl: "API Base URL",
      labelAiKey: "API Key (stored locally, masked in UI)",
      labelAiModel: "Primary Model (Summary & Article Translation)",
      labelAiFastModel: "Fast/Cheap Model (Optional — Batch Filtering & Titles)",
      labelAiMaxChars: (n) => `Single-Article Input Budget (${n} chars — HTML stripped automatically)`,
      labelAiTargetLang: "Target Output Language",
      labelMagpieAuto: "Allow automatic takeover when local Magpie gateway (127.0.0.1:3425) is running",
      testAiConnBtn: "Test Connection",
      testingAiBtn: "Testing…",
      saveAiCfgBtn: "Save AI Settings",
      toastAiSaved: "LLM & AI settings saved (synced to config/llm.json)",
      setAiFilterCardTitle: "Token-Frugal Smart Filter Rules",
      setAiFilterCardDesc: "Stage 1 runs 0-token local keywords; Stage 2 batches 25 titles + 80-char snippets into 1 lightweight call.",
      labelAiFilterEnable: "Enable Smart Noise Filter bar in timeline",
      labelAiFilterPrompt: "Natural-Language Triage Preference",
      labelBlockKws: "0-Token Block Keywords (comma separated)",
      labelBoostKws: "0-Token Priority Keywords (comma separated)",
      usageSummaryText: (tin, tout, hits) => `Today: ${tin + tout} tokens (${tin} in / ${tout} out) · Cache saved ${hits} duplicate calls`,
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
      smartNotes: "划线与笔记",
      smartAll: "全部简报",
      subsSectionTitle: "订阅源",
      subsSection: (n) => `订阅源 (${n})`,
      winMinTip: "最小化",
      winMaxTip: "最大化 / 还原",
      winCloseTip: "关闭",
      addFeedMini: "添加订阅",
      addFeedMiniTip: "新增 RSS / Atom / JSON 或微信公众号订阅",
      batchMini: "批量管理",
      batchMiniTip: "批量导入 RSS、批量修改分类/地址与批量删除订阅源",
      packsMini: "精选包",
      packsMiniTip: "一键导入垂直领域精选情报包",
      manageTabsMini: "栏目管理",
      manageTabsMiniTip: "管理分类标签页与 OPML 导入导出",
      settingsBtnTip: "打开设置页：自定义主题色、字体与阅读偏好 (快捷键 ,)",
      settingsShortBtn: "设置",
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
      markScopeReadBtn: "全部已读",
      markScopeReadTip: "将当前列表全部标为已读",
      searchPlaceholder: "搜索情报标题、摘要或来源…",
      clearSearchTip: "清空搜索",
      connFailedTitle: "连接 BriefBox 服务失败",
      connFailedMsg: (base, err) => `无法访问 ${base} (${err})`,
      dmgMoveHint: "检测到当前在 DMG 磁盘镜像或临时隔离目录中运行，请先将 BriefBox.app 拖入「应用程序 (/Applications)」文件夹后再打开。",
      retryBtn: "重试连接",
      restartEngineBtn: "重启本地服务",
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
      markUnreadBtn: "未读",
      markReadBtn: "已读",
      toggleReadTip: "切换已读/未读 (快捷键 m)",
      starredBtn: "已收藏",
      starBtn: "收藏",
      toggleStarTip: "收藏/取消星标 (快捷键 s)",
      extractingBtn: "提取中…",
      extractedActiveBtn: "全文",
      extractBtn: "全文",
      extractTip: "抓取原网页正文内容 (快捷键 e)",
      openOriginalBtn: "原文",
      openOriginalTip: "在浏览器新标签页打开原文 (快捷键 v)",
      loadingDetail: "正在加载正文…",
      loadingDetailEngineBooting: "本地服务正在启动，就绪后将自动加载正文…",
      detailLoadFailedTitle: "正文加载未完成",
      noContent: "（暂无正文内容）",
      authorPrefix: (a) => `作者：${a}`,
      truncatedHint: "该情报源仅输出了摘要，可点击提取原网页完整正文继续阅读。",
      extractFullBtn: "提取网页全文",
      defaultFeedFallback: "情报源",
      defaultListFallback: "简报列表",

      // Pro & Packs
      proBadgeActive: "PRO",
      freeBadgeQuota: (cur, lim) => `免费版 ${cur}/${lim}`,
      proPillTip: "BriefBox Pro 授权状态",
      modalPacksTitle: "精选垂直领域情报包",
      modalPacksHint: "无需费心搜集信源，一键将 BriefBox 配置为专业领域的实时情报工作台。",
      packInstalledStat: (inst, tot) => `已订阅 ${inst} / ${tot}`,
      packInstallFullBtn: (tot) => `一键导入全套 (${tot} 源)`,
      packAllInstalledBtn: "已全部添加",
      packStarterBtn: (n) => `免费试用精选 (${n} 源)`,
      packUnlockFullBtn: (tot) => `解锁全套情报包 (${tot} 源)`,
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

      // Settings Page
      settingsTitle: "设置 · 外观、大模型与偏好",
      backToReaderBtn: "返回阅读",
      resetDefaultsBtn: "恢复默认设置",
      toastSettingsReset: "已恢复默认主题色与字体排版设置",
      setNavAppearance: "外观与主题色",
      setNavTypography: "字体与阅读排版",
      setNavFeeds: "批量管理与数据",
      setNavAbout: "更新与关于",
      setShortcutsTitle: "键盘快捷键与授权",
      updCardTitle: "软件版本与自动更新",
      updCardDesc: "纯前端直连 GitHub Releases 检查更新，发现新版本仅在左栏设置图标亮起圆点提醒，不打断阅读。",
      updCheckBtn: "检查更新",
      updCheckingBtn: "正在检查…",
      updUpToDate: "当前已是最新版本",
      updNeverChecked: "尚未检查",
      updLastChecked: (t) => `上次检查：${t}`,
      updNewBadge: (v) => `发现新版本 v${v}`,
      updGearTipSuffix: (v) => ` · 发现新版本 v${v}`,
      updAutoCheckLabel: "启动时自动在后台检查新版本（每 12 小时静默检查一次）",
      updProxyLabel: "GitHub 下载加速前缀（可选，解决国内下载安装包慢）",
      updProxyPlaceholder: "例如 https://ghfast.top（留空则直连 GitHub 官方源）",
      updProxySavedToast: "已保存更新加速配置",
      updProxyInvalidToast: "加速前缀必须以 https:// 开头且不能指向本机或内网地址",
      updDownloadAssetBtn: (label, mb) => `下载 ${label}${mb ? ` (${mb} MB)` : ""}`,
      updOpenReleaseBtn: "前往 Release 页面",
      updDockerHint: "网页版 / Docker 部署请在宿主机执行以下命令拉取最新镜像升级：",
      updCopyDockerBtn: "复制升级命令",
      updDockerCopiedToast: "已复制 Docker 升级命令",
      updToastLatest: (v) => `当前已是最新版本 (v${v})`,
      updToastFound: (v) => `发现新版本 v${v}，可点击下载升级`,
      setThemeCardTitle: "界面色彩主题预设",
      setThemeCardDesc: "支持多款深色与浅色护眼基底主题，并可在此基础上自由定制任意主题色与背景色。",
      themeFollowHost: "跟随宿主页面",
      themeFollowHostSub: "继承 Glance 主题配色",
      setAccentTitle: "自定义主题强调色",
      setAccentDesc: "用于未读圆点、选中高亮、主操作按钮、徽章及正文链接色彩。",
      usePresetColorBtn: "恢复主题默认色",
      setCustomBgTitle: "自定义工作区背景色",
      setCustomBgDesc: "可选自定义界面底色，卡片层级、边框与文字明暗对比度将自动适配。",
      usePresetBgBtn: "恢复预设底色",
      setPreviewTitle: "主题色与字体实时预览",
      previewSampleSource: "BriefBox 简匣情报",
      previewSampleHeadline: "本地优先的三栏私人情报中心 —— 自定义主题色与阅读字体预览",
      previewSampleBody: "延续经典三栏高效阅读流，支持键盘快捷键翻阅、自由定制专属主题色彩与中英文排版字体，让每日高信噪比信息筛读更加愉悦。",
      setUiFontTitle: "界面全局字体",
      setUiFontDesc: "应用于左栏订阅树、中栏列表、工具栏与设置弹窗。",
      setArticleFontTitle: "正文阅读字体",
      setArticleFontDesc: "应用于右栏文章标题与正文段落排版。",
      fontOptFollowUi: "跟随界面全局字体",
      fontOptSystemSans: "系统默认无衬线 (SF Pro / 苹方 / 微软雅黑)",
      fontOptModernSans: "现代人文黑体 (Inter / HarmonyOS Sans / MiSans)",
      fontOptSerif: "典雅衬线 · 宋体 (Charter / 思源宋体 / 宋体)",
      fontOptWenkai: "书卷楷体 · 文楷 (霞鹜文楷 / 楷体)",
      fontOptMono: "极客等宽字体 (JetBrains Mono / SF Mono)",
      fontOptCustom: "自定义本机字体名称…",
      customFontPlaceholder: "输入本机字体名，如：LXGW WenKai, 霞鹜文楷, 思源宋体",
      detectLocalFontsBtn: "读取本机已装字体",
      localFontsLoaded: (n) => `已识别 ${n} 款本机字体`,
      setLayoutTitle: "界面与正文字号、行高及版心",
      setLayoutDesc: "可统一调整除正文外的界面与操作字号，并独立微调长文阅读字号、行距与行宽。",
      labelUiFontSize: (px) => `界面与操作字号 (${px}px)`,
      labelFontSize: (px) => `正文阅读字号 (${px}px)`,
      labelLineHeight: "正文行距",
      lhCompact: "紧凑 (1.6)",
      lhNormal: "标准 (1.78)",
      lhRelaxed: "宽松 (1.95)",
      labelContentWidth: "阅读版心宽度",
      cwNormal: "标准 (700px)",
      cwWide: "宽屏 (860px)",
      cwFull: "铺满全宽",
      setBatchCardTitle: "订阅源批量工具与数据备份",
      setBatchCardDesc: "支持多行链接/文件批量导入 RSS、批量移动分类、批量替换订阅地址或一键清理失效源。",
      openBatchImportBtn: "+ 批量导入 RSS",
      openBatchManageBtn: "批量修改 / 批量删除订阅源",
      openCatTabsBtn: "管理分类标签页",
      scSettings: "打开设置页",
      engineBootingHint: "正在启动本地 BriefBox 引擎…",

      // Batch Import, Batch Edit & Batch Delete
      tabSingleAdd: "单个添加",
      tabBatchImport: "批量导入 RSS",
      tabBatchManage: (n) => `批量修改与删除 (${n})`,
      modalBatchTitle: "订阅源批量管理中心",
      batchImportHint: "支持每行粘贴一个 RSS / Atom / JSON Feed 地址，或「名称, https://...」、Markdown 链接 [名称](URL)，也可直接粘贴 OPML XML 内容或从文件加载。",
      batchImportPlaceholder: "https://openai.com/news/rss.xml\n少数派, https://sspai.com/feed\n[阮一峰的网络日志](https://www.ruanyifeng.com/blog/atom.xml)",
      loadFromFileBtn: "从文件加载 (.opml / .txt / .csv)",
      batchCatAutoOpt: "智能归类（保留 OPML 原分类 / 默认导入分类）",
      batchCatNewOpt: "+ 新建分类标签页…",
      batchNewCatPlaceholder: "输入新建分类标签页名称",
      batchFetchTitlesLabel: "自动联网抓取并识别未填写名称的订阅源标题",
      startBatchImportBtn: "开始批量导入",
      importingBtn: "正在导入…",
      batchImportDoneSummary: (added, skipped, failed) =>
        `成功导入 ${added} 个订阅源 · 跳过重复/超额 ${skipped} 个 · 失败 ${failed} 个`,
      batchSearchPlaceholder: "按名称或 URL 筛选订阅源…",
      batchAllCatsOpt: "全部分类",
      batchAllStatusOpt: "全部状态",
      batchErrOnlyOpt: (n) => `仅看抓取异常源 (${n})`,
      batchInlineEditBtn: "行内表格编辑",
      batchSelectAllLabel: (n) => `全选当前列表 (${n})`,
      batchInvertBtn: "反选",
      batchClearSelBtn: "清空",
      batchSelectedStat: (n) => `已选 ${n} 项`,
      batchActMoveBtn: "批量移动分类",
      batchActReplaceBtn: "批量替换地址/名称",
      batchActDeleteBtn: (n) => `批量删除 (${n})`,
      batchMovePrompt: (n) => `将选中的 ${n} 个订阅源批量移动到：`,
      applyMoveBtn: "确认移动",
      batchReplacePrompt: (n) => `批量修改选中的 ${n} 个订阅源：`,
      replaceScopeUrl: "订阅地址 (URL)",
      replaceScopeTitle: "订阅名称 (Title)",
      replaceScopeBoth: "地址与名称同时替换",
      findPlaceholder: "查找内容（例如 https://rsshub.app）",
      replacePlaceholder: "替换为（例如 https://my-rss.io）",
      prefixPlaceholder: "可选：统一添加名称前缀（如 [AI] ）",
      applyReplaceBtn: "执行批量修改",
      batchDeleteConfirmPrompt: (n) => `确定要批量取消订阅选中的 ${n} 个源并清理其本地缓存文章吗？`,
      confirmBatchDeleteBtn: (n) => `确认删除 (${n})`,
      saveInlineEditsBtn: (n) => `保存行内修改 (${n} 项)`,
      colTitle: "订阅源名称",
      colUrl: "订阅地址 URL",
      colCategory: "所属分类",
      colStats: "未读 / 总数",
      noFeedsMatchFilter: "没有符合当前筛选条件的订阅源",
      toastBatchImported: (n) => `已批量导入 ${n} 个订阅源`,
      toastBatchUpdated: (n) => `已批量修改 ${n} 个订阅源`,
      toastBatchDeleted: (n) => `已批量删除 ${n} 个订阅源`,

      // Rankings & WeChat Official Accounts
      rankingsMini: "热门榜单",
      rankingsMiniTip: "查看全网权威与高人气订阅排行榜，看看大家都在订什么",
      tabRankings: "热门订阅排行榜",
      tabCuratedPacks: "垂直领域情报包",
      modalRankingsTitle: "全网热门与权威订阅排行榜",
      rankingsHint: "汇总中文与全球订阅人数最高的一手权威信源，同时支持按关键词实时检索公开订阅热度排行。",
      rankSearchPlaceholder: "输入任意关键词或 #话题 实时查询全网订阅人数排行（如：rust / 播客 / #design）…",
      rankSearchBtn: "实时检索",
      rankClearBtn: "重置",
      rankLiveTopicBtn: "刷新实时订阅数",
      rankLoading: "正在加载订阅热度排行榜…",
      rankSubsFmt: (n) =>
        n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 1 : 2).replace(/\.0$/, "")}万 人订阅` : `${n} 人订阅`,
      rankVelFmt: (v) => `周更 ~${v} 篇`,
      rankSubBtn: "订阅",
      rankSubbedBtn: "已订阅",
      rankBatchSubBtn: (n) => `批量订阅已选 (${n})`,
      rankTargetCatLabel: "订阅至分类：",
      rankLiveBadge: "实时公开订阅数排行 (Feedly Cloud)",
      rankCuratedBadge: "权威高订阅精选榜单",

      tabWechatAdd: "微信公众号",
      setNavWechat: "微信公众号",
      modalWechatTitle: "订阅微信公众号",
      wechatModalHint: "支持直接按公众号名称搜索，或粘贴任意一篇微信公众号文章链接（https://mp.weixin.qq.com/s/...）自动识别。",
      wxStatusMpOk: "公众平台直连：已就绪",
      wxStatusMpExp: "公众平台直连：凭证过期",
      wxStatusMpOff: "公众平台直连：未配置",
      wxStatusBridgeOk: "桥接服务：已配置",
      wxStatusBridgeOff: "桥接服务：未配置",
      wxConfigJumpBtn: "配置公众号通道",
      wxSearchPlaceholder: "输入公众号名称（如：机器之心 / 晚点LatePost）或粘贴微信文章链接…",
      wxSearchBtn: "搜索 / 识别",
      wxSearchingBtn: "识别中…",
      wxLoadBridgeListBtn: "浏览桥接服务列表",
      wxChannelMpTag: "内置直连",
      wxChannelBridgeTag: "WeWe/桥接",
      wxNoResults: "未找到匹配的微信公众号",
      setWxMpTitle: "通道一 · 内置微信公众平台轻量直连（免部署外部服务）",
      setWxMpDesc: "用 Chrome 登录一次 mp.weixin.qq.com（个人免费注册订阅号即可），点击 BriefBox Chrome 插件即可「一键同步登录凭证」；也可在下方手动填入 Token 与 Cookie。",
      labelWxToken: "公众平台 Token（登录后网址中的 token= 数字串）",
      placeholderWxToken: "例如：1284930211",
      labelWxCookie: "公众平台登录 Cookie",
      placeholderWxCookie: "粘贴已登录 mp.weixin.qq.com 的 Cookie（推荐使用 Chrome 插件一键同步）",
      labelWxInterval: "公众号最小刷新间隔（分钟，温和防风控建议 ≥ 60）",
      saveWxMpBtn: "保存并验证直连凭证",
      clearWxMpBtn: "清除直连凭证",
      toastWxSaved: "微信公众号通道配置已保存",
      setWxBridgeTitle: "通道二 · 外部桥接服务联动（WeWe-RSS / we-mp-rss / RSSHub）",
      setWxBridgeDesc: "如果你在本机或局域网部署了 WeWe-RSS 等服务，填入地址后将自动放行内网访问并支持一键拉取公众号列表。",
      labelWxBridgeUrl: "桥接服务地址",
      placeholderWxBridgeUrl: "例如：http://localhost:4000",
      labelWxBridgeAuth: "桥接访问授权码（选填 AUTH_CODE）",
      placeholderWxBridgeAuth: "选填 AUTH_CODE",
      saveWxBridgeBtn: "保存桥接配置",
      openWxSubBtn: "去订阅微信公众号",

      // v4: AI & Highlights / Notes
      setNavAi: "大模型与 AI",
      aiSumBtn: "摘要",
      aiSumTip: "省 Token 提取核心结论与要点 (快捷键 a)",
      aiSumLoading: "总结中…",
      aiTransBtn: "双语",
      aiTransTip: "按自然段双语对照翻译，自动跳过代码块 (快捷键 t)",
      aiTransLoading: "翻译中…",
      notesDrawerBtn: "笔记",
      notesDrawerTip: "展开/收起本文划线与笔记抽屉 (快捷键 b)",
      typoBtn: "排版",
      typoBtnTip: "字体风格、字号与行距调节",
      aiCardTitle: "要点摘要",
      aiCachedTag: "本地缓存命中 · 0 Token",
      aiSaveAsNoteBtn: "转存为笔记",
      aiRegenBtn: "重新生成",
      bilingualMoreBtn: (rem) => `继续翻译剩余 ${rem} 段`,
      aiFilterBtn: "智能降噪",
      aiFilteringBtn: "筛选中…",
      batchTitleTransBtn: "标题批译",
      foldedNoiseBanner: (n) => `已按您的降噪规则折叠 ${n} 篇低信噪比条目`,
      foldedExpandBtn: "展开查看",
      foldedCollapseBtn: "收起折叠",
      aiTopBadge: "精选",
      hlNoteBtn: "批注",
      hlExplainBtn: "译/释",
      hlCopyBtn: "复制",
      hlDeleteBtn: "删除",
      hlPlaceholder: "记录思考或 #标签（Cmd/Ctrl+Enter 保存，留空为纯划线）…",
      hlSaveBtn: "保存",
      hlDeletedUndoMsg: "已删除该条划线笔记",
      undoBtn: "撤销",
      hlRestoredMsg: "已无损恢复划线笔记",
      hlCopiedMsg: "已复制选中文字",
      notesCopiedMdMsg: "已复制 Markdown 格式笔记（可直接粘贴至 Obsidian / Notion）",
      drawerTitle: "本文划线与笔记",
      drawerEmpty: "在左侧正文中用鼠标选中任意文字，即可弹出五色荧光笔划线或记录批注。",
      addPageNoteBtn: "写整篇笔记",
      copyMdBtn: "复制 MD",
      exportMdBtn: "导出 .md",
      exportJsonBtn: "导出 .json",
      notebookTitle: "全局划线与笔记本",
      notebookAllColors: "全部颜色",
      notebookSearchPlaceholder: "搜索历史划线原文、批注内容或 #标签…",
      notebookJumpBtn: "跳转原文",
      setAiPresetTitle: "大模型厂商预设与 Magpie 接管",
      setAiPresetDesc: "零第三方重型 SDK，支持一键探测本地 yetone/magpie 网关多账号池化接管，并自动双向同步 config/llm.json。",
      detectMagpieBtn: "探测本地 Magpie 网关",
      magpieConnected: (origin) => `已连接 Magpie 网关 (${origin}) · 多订阅轮询与故障转移已接管`,
      magpieNotFound: "暂未探测到本机 Magpie (:3425) 服务，请启动 Magpie 或直接选择下方厂商填入 API Key",
      labelAiBaseUrl: "API 接口地址 (Base URL)",
      labelAiKey: "API Key（本地安全存储，界面脱敏）",
      labelAiModel: "主力模型 (用于长文要点摘要与正文双语翻译)",
      labelAiFastModel: "极速省流模型 (选填 — 专用于列表过滤与标题批译，更省钱)",
      labelAiMaxChars: (n) => `单篇输入字符预算 (${n} 字 — 自动剥离 HTML 标签省 55%+ Token)`,
      labelAiTargetLang: "AI 输出与翻译目标语言",
      labelMagpieAuto: "当本机运行 Magpie 网关 (127.0.0.1:3425) 时允许自动接管请求",
      testAiConnBtn: "测试连通性",
      testingAiBtn: "测试中…",
      saveAiCfgBtn: "保存大模型配置",
      toastAiSaved: "大模型与 AI 配置已保存（已同步写入 config/llm.json）",
      setAiFilterCardTitle: "省 Token 智能降噪过滤规则",
      setAiFilterCardDesc: "第一级运行 0-Token 本地关键词秒筛；第二级仅打包 25 条「标题 + 80字摘要」合并单次请求打分，绝不后台盲跑全文。",
      labelAiFilterEnable: "在文章列表顶部开启「智能降噪」过滤栏",
      labelAiFilterPrompt: "自然语言筛选与折叠偏好",
      labelBlockKws: "0-Token 本地直接折叠屏蔽词（逗号分隔，如：抽奖, 限时特惠）",
      labelBoostKws: "0-Token 本地优先精选关注词（逗号分隔，如：Rust, 架构复盘）",
      usageSummaryText: (tin, tout, hits) => `今日消耗 ${tin + tout} tokens（输入 ${tin} / 输出 ${tout}）· 本地缓存已为您省下 ${hits} 次重复调用`,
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

  function isWechatCdnImage(urlStr) {
    try {
      const h = new URL(urlStr).hostname.toLowerCase();
      return (
        h === "mmbiz.qpic.cn" ||
        h === "mmbiz.qlogo.cn" ||
        h === "wx.qlogo.cn" ||
        h.endsWith(".qpic.cn") ||
        h.endsWith(".qlogo.cn")
      );
    } catch (_) {
      return false;
    }
  }

  function sanitizeArticleHtml(rawHtml, baseUrl, noContentText, proxyApiBase) {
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

        const finalSrc =
          proxyApiBase !== undefined && isWechatCdnImage(safeSrc)
            ? `${proxyApiBase}/api/proxy/media?url=${encodeURIComponent(safeSrc)}`
            : safeSrc;

        const img = outDoc.createElement("img");
        img.setAttribute("src", finalSrc);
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

  function normalizeHexColor(val) {
    const s = String(val || "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s)) {
      return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return "";
  }

  function hexToRgb(hex) {
    const clean = normalizeHexColor(hex);
    if (!clean) return null;
    return {
      r: parseInt(clean.slice(1, 3), 16),
      g: parseInt(clean.slice(3, 5), 16),
      b: parseInt(clean.slice(5, 7), 16),
    };
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h /= 6;
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function computeContrastColor(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return "#0f161e";
    const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return lum > 0.58 ? "#0f161e" : "#ffffff";
  }

  function deriveCustomBgPalette(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return null;
    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const isLight = l > 52;
    const clampL = (v) => Math.max(2, Math.min(99, v));
    const textSat = Math.round(s * (isLight ? 0.35 : 0.45));
    if (isLight) {
      return {
        scheme: "light",
        "--color-background": `hsl(${h}, ${s}%, ${l}%)`,
        "--color-widget-background": `hsl(${h}, ${Math.max(0, s - 4)}%, ${clampL(l + 3)}%)`,
        "--color-reader-surface": `hsl(${h}, ${Math.max(0, s - 6)}%, ${clampL(l + 6)}%)`,
        "--color-widget-background-highlight": `hsl(${h}, ${s}%, ${clampL(l - 4)}%)`,
        "--color-widget-content-border": `hsl(${h}, ${Math.min(40, s + 2)}%, ${clampL(l - 12)}%)`,
        "--color-popover-background": `hsl(${h}, ${Math.max(0, s - 4)}%, ${clampL(l + 5)}%)`,
        "--color-popover-border": `hsl(${h}, ${Math.min(40, s + 4)}%, ${clampL(l - 18)}%)`,
        "--color-separator": `hsl(${h}, ${s}%, ${clampL(l - 7)}%)`,
        "--color-text-highlight": `hsl(${h}, ${textSat}%, 10%)`,
        "--color-text-paragraph": `hsl(${h}, ${textSat}%, 18%)`,
        "--color-text-base": `hsl(${h}, ${textSat}%, 28%)`,
        "--color-text-base-muted": `hsl(${h}, ${textSat}%, 39%)`,
        "--color-text-subdue": `hsl(${h}, ${textSat}%, 50%)`,
      };
    }
    return {
      scheme: "dark",
      "--color-background": `hsl(${h}, ${s}%, ${l}%)`,
      "--color-widget-background": `hsl(${h}, ${s}%, ${clampL(l + 2)}%)`,
      "--color-reader-surface": `hsl(${h}, ${s}%, ${clampL(l + 4)}%)`,
      "--color-widget-background-highlight": `hsl(${h}, ${s}%, ${clampL(l + 6)}%)`,
      "--color-widget-content-border": `hsl(${h}, ${s}%, ${clampL(l + 8)}%)`,
      "--color-popover-background": `hsl(${h}, ${Math.min(50, s + 3)}%, ${clampL(l + 4)}%)`,
      "--color-popover-border": `hsl(${h}, ${s}%, ${clampL(l + 14)}%)`,
      "--color-separator": `hsl(${h}, ${s}%, ${clampL(l + 6)}%)`,
      "--color-text-highlight": `hsl(${h}, ${textSat}%, 93%)`,
      "--color-text-paragraph": `hsl(${h}, ${textSat}%, 82%)`,
      "--color-text-base": `hsl(${h}, ${textSat}%, 68%)`,
      "--color-text-base-muted": `hsl(${h}, ${textSat}%, 58%)`,
      "--color-text-subdue": `hsl(${h}, ${textSat}%, 43%)`,
    };
  }

  function buildCustomFontStack(rawNames, fallbackStack) {
    const clean = String(rawNames || "")
      .replace(/[;{}<>\\]/g, " ")
      .trim();
    if (!clean) return fallbackStack;
    const parts = clean
      .split(",")
      .map((p) => p.trim().replace(/^["']+|["']+$/g, ""))
      .filter(Boolean)
      .map((p) => (/^[a-zA-Z-]+$/.test(p) ? p : `"${p}"`));
    if (!parts.length) return fallbackStack;
    return `${parts.join(", ")}, ${fallbackStack}`;
  }

  const CUSTOM_BG_VARS = [
    "--color-background",
    "--color-widget-background",
    "--color-reader-surface",
    "--color-widget-background-highlight",
    "--color-widget-content-border",
    "--color-popover-background",
    "--color-popover-border",
    "--color-separator",
    "--color-text-highlight",
    "--color-text-paragraph",
    "--color-text-base",
    "--color-text-base-muted",
    "--color-text-subdue",
  ];

  function parseSemverTuple(verStr) {
    const clean = String(verStr || "").trim().replace(/^[vV]/, "");
    if (!clean) return [0, 0, 0, 0];
    const [corePart, prePart] = clean.split("-", 2);
    const nums = corePart
      .split("+")[0]
      .split(".")
      .slice(0, 3)
      .map((seg) => {
        const m = seg.trim().match(/^(\d+)/);
        return m ? Number(m[1]) : 0;
      });
    while (nums.length < 3) nums.push(0);
    nums.push(prePart ? 0 : 1);
    return nums;
  }

  function isNewerSemver(remoteVer, currentVer) {
    if (!remoteVer) return false;
    const r = parseSemverTuple(remoteVer);
    const c = parseSemverTuple(currentVer);
    for (let i = 0; i < 4; i++) {
      if (r[i] > c[i]) return true;
      if (r[i] < c[i]) return false;
    }
    return false;
  }

  function sanitizeUpdateProxyPrefix(rawVal) {
    const s = String(rawVal || "").trim();
    if (!s) return { ok: true, value: "" };
    let u = null;
    try {
      u = new URL(s);
    } catch (_) {
      return { ok: false, value: "" };
    }
    if (u.protocol !== "https:" || u.username || u.password) {
      return { ok: false, value: "" };
    }
    const h = (u.hostname || "").toLowerCase();
    if (
      !h ||
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return { ok: false, value: "" };
    }
    const cleanPath = (u.pathname || "").replace(/\/+$/, "");
    return { ok: true, value: `https://${u.host}${cleanPath}` };
  }

  function buildProxiedGithubAssetUrl(assetUrl, proxyPrefix) {
    const raw = String(assetUrl || "").trim();
    const px = String(proxyPrefix || "").trim().replace(/\/+$/, "");
    if (!raw || !px) return raw;
    if (/^https:\/\/(github\.com|objects\.githubusercontent\.com)\//i.test(raw)) {
      return `${px}/${raw}`;
    }
    return raw;
  }

  function detectMacCpuArchHint() {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (gl) {
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
        if (/Apple M\d|Apple GPU/i.test(renderer)) return "arm64";
        if (/Intel|AMD|Radeon/i.test(renderer)) return "x64";
      }
    } catch (_) {}
    return "";
  }

  function matchDesktopUpdateAssets(assets, platformOs, macArchHint) {
    if (!Array.isArray(assets) || !assets.length) return [];
    const usable = assets.filter((a) => {
      const n = String((a && a.name) || "").toLowerCase();
      return a && a.url && n && !/\.(sig|sha256|txt|json|yml|yaml)$/.test(n);
    });

    if (platformOs === "windows") {
      const exe =
        usable.find((a) => /setup\.exe$/i.test(a.name) && /(x64|x86_64)/i.test(a.name)) ||
        usable.find((a) => /\.exe$/i.test(a.name)) ||
        usable.find((a) => /\.msi$/i.test(a.name));
      return exe ? [{ label: "Windows x64 (.exe)", asset: exe, primary: true }] : [];
    }

    if (platformOs === "linux") {
      const appImg =
        usable.find((a) => /\.appimage$/i.test(a.name) && /(amd64|x86_64|x64)/i.test(a.name)) ||
        usable.find((a) => /\.appimage$/i.test(a.name));
      const deb = usable.find((a) => /\.deb$/i.test(a.name));
      const out = [];
      if (appImg) out.push({ label: "Linux AppImage", asset: appImg, primary: true });
      if (deb) out.push({ label: "Linux .deb", asset: deb, primary: !appImg });
      return out;
    }

    // macOS: find Apple Silicon & Intel DMGs
    const armDmg = usable.find((a) => /\.dmg$/i.test(a.name) && /(aarch64|arm64)/i.test(a.name));
    const intelDmg = usable.find((a) => /\.dmg$/i.test(a.name) && /(x64|x86_64|intel)/i.test(a.name));
    const out = [];
    if (macArchHint === "x64") {
      if (intelDmg) out.push({ label: "macOS Intel (.dmg)", asset: intelDmg, primary: true });
      if (armDmg) out.push({ label: "macOS Apple Silicon (.dmg)", asset: armDmg, primary: !intelDmg });
    } else {
      if (armDmg) out.push({ label: "macOS Apple Silicon (.dmg)", asset: armDmg, primary: true });
      if (intelDmg) out.push({ label: "macOS Intel (.dmg)", asset: intelDmg, primary: !armDmg });
    }
    if (!out.length) {
      const anyDmg = usable.find((a) => /\.dmg$/i.test(a.name));
      if (anyDmg) out.push({ label: "macOS (.dmg)", asset: anyDmg, primary: true });
    }
    return out;
  }

  function mountReader(root) {
    if (root.dataset.mounted === "1") return;
    root.dataset.mounted = "1";

    const host = window.location.hostname || "127.0.0.1";
    const rawAttrBase = root.getAttribute("data-api-base");
    let apiBase = (rawAttrBase !== null ? rawAttrBase : `http://${host}:8282`).replace(/\/+$/, "");
    const isDesktopHost =
      root.getAttribute("data-edition") === "desktop" || Boolean(window.__TAURI__ && window.__TAURI__.core);
    const tauriCore = isDesktopHost && window.__TAURI__ && window.__TAURI__.core ? window.__TAURI__.core : null;
    const hasTauriInvoke = Boolean(tauriCore && typeof tauriCore.invoke === "function");
    let tauriEngineFetchUnsupported = false;
    const isFullbleedHost = root.getAttribute("data-fullbleed") === "1";
    const isStandaloneShell =
      isDesktopHost || isFullbleedHost || Boolean(document.querySelector(".bb-app-bar"));

    function detectHostPlatform() {
      if (!isDesktopHost) return "web";
      const attrOs = (root.getAttribute("data-host-os") || "").trim().toLowerCase();
      if (attrOs) return attrOs;
      const ua = `${navigator.platform || ""} ${navigator.userAgent || ""}`.toLowerCase();
      if (ua.includes("win")) return "windows";
      if (ua.includes("linux")) return "linux";
      return "macos";
    }
    let hostPlatform = detectHostPlatform();
    root.setAttribute("data-bb-platform", hostPlatform);

    function syncMacFullscreenAttr() {
      if (hostPlatform !== "macos") {
        root.removeAttribute("data-bb-fullscreen");
        return;
      }
      const isFs =
        Boolean(document.fullscreenElement) ||
        (window.screen &&
          window.innerWidth >= window.screen.width &&
          window.innerHeight >= window.screen.height);
      if (isFs) root.setAttribute("data-bb-fullscreen", "1");
      else root.removeAttribute("data-bb-fullscreen");
    }
    syncMacFullscreenAttr();
    window.addEventListener("resize", syncMacFullscreenAttr);
    document.addEventListener("fullscreenchange", syncMacFullscreenAttr);

    const savedLang = readStorage(STORAGE_KEYS.lang, "en");
    const legacyUiFontSize = Number(readStorage(STORAGE_KEYS.uiFontSize, 15)) || 15;
    const legacyFontSize = Number(readStorage(STORAGE_KEYS.fontSize, 16)) || 16;
    const legacySerif = Boolean(readStorage(STORAGE_KEYS.serif, false));
    let legacyTheme = "midnight-teal";
    try {
      legacyTheme = localStorage.getItem("bb_standalone_theme") || (isStandaloneShell ? "midnight-teal" : "host-default");
    } catch (_) {}

    const initialUiSettings = Object.assign(
      {},
      DEFAULT_UI_SETTINGS,
      {
        theme: legacyTheme,
        uiFontSize: legacyUiFontSize,
        fontSize: legacyFontSize,
        articleFont: legacySerif ? "editorial-serif" : "follow-ui",
      },
      readStorage(STORAGE_KEYS.uiSettings, {}) || {}
    );

    const cachedSnapshot = readStorage(STORAGE_KEYS.deskSnapshot, null);

    const savedUpdatePrefs = Object.assign(
      { autoCheck: true, githubProxy: "" },
      readStorage(STORAGE_KEYS.updatePrefs, {}) || {}
    );
    const savedUpdateCache = Object.assign(
      {
        lastCheckedAt: 0,
        latestVersion: "",
        releaseUrl: GITHUB_RELEASES_URL,
        releaseNotes: "",
        publishedAt: "",
        assets: [],
      },
      readStorage(STORAGE_KEYS.updateCache, {}) || {}
    );
    const macArchHint = hostPlatform === "macos" ? detectMacCpuArchHint() : "";

    const state = {
      lang: savedLang === "zh" ? "zh" : "en",
      uiSettings: initialUiSettings,
      updatePrefs: savedUpdatePrefs,
      updateCache: savedUpdateCache,
      updateChecking: false,
      updateError: "",
      localFonts: [],
      activeView: "reader",
      settingsTab: "appearance",
      engineReady: !isDesktopHost,
      engineConnecting: isDesktopHost,
      license: (cachedSnapshot && cachedSnapshot.license) || {
        edition: isDesktopHost ? "desktop" : "community",
        isPro: !isDesktopHost,
        plan: isDesktopHost ? "free" : "community",
        feedLimit: isDesktopHost ? 20 : null,
        purchaseUrl: "",
      },
      packs: (cachedSnapshot && cachedSnapshot.packs) || [],
      wechat: (cachedSnapshot && cachedSnapshot.wechat) || {
        hasMpAuth: false,
        mpStatus: "unconfigured",
        bridgeUrl: "",
        hasBridge: false,
        minSyncIntervalMin: 60,
      },
      ai: (cachedSnapshot && cachedSnapshot.ai) || {
        provider: "magpie",
        protocol: "openai",
        baseUrl: "http://127.0.0.1:3425/v1",
        hasApiKey: false,
        apiKeyPreview: "",
        model: "deepseek-chat",
        fastModel: "",
        targetLang: "zh-CN",
        maxInputChars: 3600,
        magpieAutoTakeover: true,
        filterEnabled: false,
        filterPrompt: "",
        blockKeywords: "",
        boostKeywords: "",
        configured: false,
        usage: { todayTokensIn: 0, todayTokensOut: 0, cacheHits: 0 },
        presets: [],
      },
      magpieProbe: null,
      aiTestStatus: "",
      aiTesting: false,
      categories: (cachedSnapshot && cachedSnapshot.categories) || [],
      feeds: (cachedSnapshot && cachedSnapshot.feeds) || [],
      counts: (cachedSnapshot && cachedSnapshot.counts) || {
        allTotal: 0,
        allUnread: 0,
        todayTotal: 0,
        todayUnread: 0,
        starred: 0,
        notes: 0,
      },
      syncStatus: { syncing: false, lastSyncAt: 0, feedCount: 0, authRequired: false, autoReload: true },
      sidebarMode: readStorage(STORAGE_KEYS.sidebarMode, "folders"),
      collapsedFolders: new Set(readStorage(STORAGE_KEYS.collapsed, [])),
      selectedScope: (cachedSnapshot && cachedSnapshot.selectedScope) || "all_unread",
      initialAutoSelected: Boolean(cachedSnapshot && cachedSnapshot.selectedScope),
      unreadOnly: false,
      searchQuery: "",
      entries: (cachedSnapshot && Array.isArray(cachedSnapshot.entries) && cachedSnapshot.entries) || [],
      loadingEntries: !(cachedSnapshot && Array.isArray(cachedSnapshot.entries)),
      selectedEntryId: null,
      activeEntry: null,
      loadingDetail: false,
      detailErrorMsg: "",
      useExtracted: false,
      extracting: false,
      uiFontSize: Number(initialUiSettings.uiFontSize) || 15,
      fontSize: Number(initialUiSettings.fontSize) || 16,
      isSerif: initialUiSettings.articleFont === "editorial-serif",
      mobilePane: "feeds",
      errorMsg: "",
      modal: null,
      pendingRetryFn: null,
      typoMenuOpen: false,
      notesDrawerOpen: false,
      aiSummaryOpen: false,
      aiSummaryLoading: false,
      bilingualOpen: false,
      bilingualLoading: false,
      bilingualMap: {},
      bilingualTranslatedCount: 0,
      titleTransOpen: false,
      titleTransLoading: false,
      titleTransMap: {},
      aiFilterActive: false,
      aiFilterLoading: false,
      aiVerdicts: {},
      showFoldedNoise: false,
      globalNotebookView: false,
      globalNotes: [],
      globalNotesLoading: false,
      noteFilterColor: "",
      noteFilterQuery: "",
      hlPopover: null,
      lastUndoAction: null,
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

    function renderSidebarHeaderLeftHtml() {
      if (hostPlatform === "macos") {
        return `<div class="nnw-macos-traffic-spacer" data-tauri-drag-region aria-hidden="true"></div>`;
      }
      return `
        <div class="nnw-brand-compact" data-tauri-drag-region>
          <span class="nnw-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none" shape-rendering="geometricPrecision">
              <rect x="2" y="2" width="60" height="60" rx="15" fill="#2EC4B6"/>
              <rect x="5" y="5" width="54" height="54" rx="12" fill="#0F161E"/>
              <rect x="11" y="14" width="10" height="36" rx="2.2" fill="#182632"/>
              <rect x="13" y="19" width="6" height="3.5" rx="1" fill="#38D9C0"/>
              <rect x="13" y="26.5" width="6" height="3" rx="1" fill="#7691A8"/>
              <rect x="13" y="33.5" width="6" height="3" rx="1" fill="#7691A8"/>
              <rect x="23" y="14" width="13" height="36" rx="2.2" fill="#1E2E3C"/>
              <rect x="25.2" y="19" width="8.6" height="4.5" rx="1" fill="#38D9C0"/>
              <rect x="25.2" y="27" width="8.6" height="3.5" rx="1" fill="#E8F1F8"/>
              <rect x="25.2" y="34" width="8.6" height="3.5" rx="1" fill="#E8F1F8"/>
              <rect x="38" y="14" width="15" height="36" rx="2.2" fill="#141F29"/>
              <rect x="40.5" y="19" width="10" height="4" rx="1" fill="#E8F1F8"/>
              <rect x="40.5" y="26.5" width="10" height="2.6" rx="0.85" fill="#7691A8"/>
              <rect x="40.5" y="31.5" width="10" height="2.6" rx="0.85" fill="#7691A8"/>
              <rect x="40.5" y="36.5" width="10" height="2.6" rx="0.85" fill="#7691A8"/>
            </svg>
          </span>
          <span class="nnw-brand-title" data-tauri-drag-region>BriefBox</span>
        </div>
      `;
    }

    function renderWinControlsHtml() {
      if (hostPlatform !== "windows") return "";
      const dict = t();
      return `
        <div class="nnw-win-controls">
          <button type="button" class="nnw-win-btn" data-action="win-minimize" title="${escapeHtml(dict.winMinTip || "Minimize")}" aria-label="Minimize">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.2"><line x1="1" y1="5" x2="9" y2="5"/></svg>
          </button>
          <button type="button" class="nnw-win-btn" data-action="win-maximize" title="${escapeHtml(dict.winMaxTip || "Maximize")}" aria-label="Maximize">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="1.5" y="1.5" width="7" height="7" rx="0.8"/></svg>
          </button>
          <button type="button" class="nnw-win-btn is-close" data-action="win-close" title="${escapeHtml(dict.winCloseTip || "Close")}" aria-label="Close">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"><line x1="1.8" y1="1.8" x2="8.2" y2="8.2"/><line x1="8.2" y1="1.8" x2="1.8" y2="8.2"/></svg>
          </button>
        </div>
      `;
    }

    root.style.setProperty("--nnw-ui-size", `${state.uiFontSize}px`);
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
        <div class="nnw-toolbar" id="nnw-sidebar-toolbar" data-tauri-drag-region></div>
        <div class="nnw-scroll nnw-sidebar-body" id="nnw-sidebar-scroll"></div>
      </aside>

      <section class="nnw-pane nnw-pane-list">
        <div class="nnw-toolbar" id="nnw-list-toolbar" data-tauri-drag-region></div>
        <div class="nnw-search-bar">
          <div class="nnw-search-box">
            <span class="nnw-search-icon">${lucide("search", 13)}</span>
            <input type="text" class="nnw-search-input" id="nnw-search-input" autocomplete="off" />
            <span class="nnw-search-clear" id="nnw-search-clear" style="display:none;">${lucide("x", 13)}</span>
          </div>
        </div>
        <div class="nnw-list-aibar" id="nnw-list-aibar"></div>
        <div class="nnw-scroll" id="nnw-list-scroll"></div>
      </section>

      <article class="nnw-pane nnw-pane-detail">
        <div class="nnw-toolbar" id="nnw-detail-toolbar" data-tauri-drag-region></div>
        <div class="nnw-detail-workspace">
          <div class="nnw-scroll nnw-article-scroll" id="nnw-detail-scroll"></div>
          <aside class="nnw-notes-drawer is-hidden" id="nnw-notes-drawer"></aside>
        </div>
      </article>

      <section class="nnw-settings-page is-hidden" id="nnw-settings-page"></section>

      <input type="file" id="nnw-opml-file-input" accept=".opml,.xml,text/xml" style="display:none;" />
      <input type="file" id="nnw-batch-file-input" accept=".opml,.xml,.txt,.csv,text/xml,text/plain" style="display:none;" />
      <div class="nnw-hl-popover is-hidden" id="nnw-hl-popover"></div>
      <div id="nnw-modal-host"></div>
      <div id="nnw-toast-host"></div>
    `;

    const elSidebarToolbar = root.querySelector("#nnw-sidebar-toolbar");
    const elSidebar = root.querySelector("#nnw-sidebar-scroll");
    const elListToolbar = root.querySelector("#nnw-list-toolbar");
    const elListAiBar = root.querySelector("#nnw-list-aibar");
    const elListScroll = root.querySelector("#nnw-list-scroll");
    const elDetailToolbar = root.querySelector("#nnw-detail-toolbar");
    const elDetailScroll = root.querySelector("#nnw-detail-scroll");
    const elNotesDrawer = root.querySelector("#nnw-notes-drawer");
    const elHlPopover = root.querySelector("#nnw-hl-popover");
    const elSettingsPage = root.querySelector("#nnw-settings-page");
    const elSearchInput = root.querySelector("#nnw-search-input");
    const elSearchClear = root.querySelector("#nnw-search-clear");
    const elOpmlInput = root.querySelector("#nnw-opml-file-input");
    const elBatchFileInput = root.querySelector("#nnw-batch-file-input");
    const elModalHost = root.querySelector("#nnw-modal-host");
    const elToastHost = root.querySelector("#nnw-toast-host");

    function applyUiSettingsToDom(ui) {
      const cfg = Object.assign({}, DEFAULT_UI_SETTINGS, ui || {});
      const themeId = cfg.theme || "midnight-teal";
      const targets = isStandaloneShell ? [root, document.documentElement] : [root];

      if (themeId === "host-default" && !isStandaloneShell) {
        root.removeAttribute("data-bb-theme");
      } else {
        const effTheme = themeId === "host-default" ? "midnight-teal" : themeId;
        for (const el of targets) {
          el.setAttribute("data-bb-theme", effTheme);
        }
        window.dispatchEvent(new CustomEvent("bb:theme-synced", { detail: { theme: effTheme } }));
      }

      const customBg = normalizeHexColor(cfg.customBgColor);
      const bgPalette = customBg ? deriveCustomBgPalette(customBg) : null;
      for (const el of targets) {
        if (bgPalette) {
          el.style.setProperty("color-scheme", bgPalette.scheme);
          for (const k of CUSTOM_BG_VARS) {
            el.style.setProperty(k, bgPalette[k]);
          }
        } else {
          el.style.removeProperty("color-scheme");
          for (const k of CUSTOM_BG_VARS) {
            el.style.removeProperty(k);
          }
        }
      }

      const customAccent = normalizeHexColor(cfg.accentColor);
      for (const el of targets) {
        if (customAccent) {
          el.style.setProperty("--color-primary", customAccent);
          el.style.setProperty("--color-primary-contrast", computeContrastColor(customAccent));
        } else {
          el.style.removeProperty("--color-primary");
          el.style.removeProperty("--color-primary-contrast");
        }
      }

      const uiStack =
        cfg.uiFont === "custom"
          ? buildCustomFontStack(cfg.customUiFont, FONT_STACKS["system-sans"])
          : FONT_STACKS[cfg.uiFont] || FONT_STACKS["system-sans"];

      let artStack = uiStack;
      if (cfg.articleFont && cfg.articleFont !== "follow-ui") {
        artStack =
          cfg.articleFont === "custom"
            ? buildCustomFontStack(cfg.customArticleFont, FONT_STACKS["editorial-serif"])
            : FONT_STACKS[cfg.articleFont] || uiStack;
      }

      root.style.setProperty("--nnw-ui-font", uiStack);
      root.style.setProperty("--nnw-article-font", artStack);
      if (isStandaloneShell) {
        document.documentElement.style.setProperty("--bb-ui-font", uiStack);
      }

      const uiSize = Math.max(12, Math.min(19, Number(cfg.uiFontSize) || 15));
      state.uiFontSize = uiSize;
      root.style.setProperty("--nnw-ui-size", `${uiSize}px`);

      const fSize = Math.max(13, Math.min(24, Number(cfg.fontSize) || 16));
      state.fontSize = fSize;
      state.isSerif = cfg.articleFont === "editorial-serif";
      root.style.setProperty("--nnw-article-size", `${fSize}px`);

      const lhMap = { compact: "1.6", normal: "1.78", relaxed: "1.95" };
      root.style.setProperty("--nnw-article-line-height", lhMap[cfg.lineHeight] || "1.78");

      const cwMap = { normal: "700px", wide: "860px", full: "100%" };
      root.style.setProperty("--nnw-article-max-width", cwMap[cfg.contentWidth] || "700px");
    }

    let settingsSaveTimer = null;
    function persistUiSettings(patch, syncRemote) {
      state.uiSettings = Object.assign({}, DEFAULT_UI_SETTINGS, state.uiSettings, patch || {});
      writeStorage(STORAGE_KEYS.uiSettings, state.uiSettings);
      writeStorage(STORAGE_KEYS.uiFontSize, state.uiSettings.uiFontSize);
      writeStorage(STORAGE_KEYS.fontSize, state.uiSettings.fontSize);
      writeStorage(STORAGE_KEYS.serif, state.uiSettings.articleFont === "editorial-serif");
      applyUiSettingsToDom(state.uiSettings);

      if (syncRemote !== false) {
        if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
        settingsSaveTimer = setTimeout(() => {
          apiFetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uiSettings: state.uiSettings }),
          }).catch(() => {});
        }, 320);
      }
    }

    function saveDeskSnapshot() {
      writeStorage(STORAGE_KEYS.deskSnapshot, {
        license: state.license,
        packs: state.packs,
        categories: state.categories,
        feeds: state.feeds,
        counts: state.counts,
        selectedScope: state.selectedScope,
        entries: (state.entries || []).slice(0, 60),
      });
    }

    applyUiSettingsToDom(state.uiSettings);

    let toastTimer = null;
    function showToast(msg, undoLabel, onUndo) {
      if (toastTimer) clearTimeout(toastTimer);
      state.lastUndoAction = typeof onUndo === "function" ? onUndo : null;
      const undoHtml =
        undoLabel && state.lastUndoAction
          ? `<button type="button" class="nnw-toast-undo" data-action="toast-undo">${lucide("rotate-ccw", 12)}<span>${escapeHtml(undoLabel)}</span></button>`
          : "";
      elToastHost.innerHTML = `<div class="nnw-toast"><span>${escapeHtml(msg)}</span>${undoHtml}</div>`;
      toastTimer = setTimeout(() => {
        elToastHost.innerHTML = "";
        state.lastUndoAction = null;
      }, undoHtml ? 5200 : 2800);
    }

    async function rawApiRequest(path, opts) {
      const reqOpts = opts || {};
      if (hasTauriInvoke && !tauriEngineFetchUnsupported) {
        try {
          const resp = await tauriCore.invoke("engine_fetch", {
            path,
            method: reqOpts.method || "GET",
            headers: reqOpts.headers || {},
            body: typeof reqOpts.body === "string" ? reqOpts.body : null,
          });
          const status = Number(resp && resp.status) || 502;
          const bodyText = String((resp && resp.body) || "");
          const respHeaders = (resp && resp.headers) || {};
          return {
            ok: status >= 200 && status < 300,
            status,
            text: async () => bodyText,
            json: async () => JSON.parse(bodyText),
            blob: async () =>
              new Blob([bodyText], {
                type: respHeaders["content-type"] || "application/octet-stream",
              }),
          };
        } catch (ipcErr) {
          const msg = String((ipcErr && ipcErr.message) || ipcErr || "");
          if (/engine_fetch.*not found|unknown command/i.test(msg)) {
            tauriEngineFetchUnsupported = true;
          } else {
            throw new Error(msg);
          }
        }
      }
      return fetch(apiBase + path, reqOpts);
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

      const res = await rawApiRequest(path, opts);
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
      if (s === "notes") return dict.smartNotes;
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

    function hasAvailableUpdate() {
      const latest = state.updateCache && state.updateCache.latestVersion;
      return Boolean(latest && isNewerSemver(latest, APP_VERSION));
    }

    function persistUpdatePrefs(patch) {
      state.updatePrefs = Object.assign({ autoCheck: true, githubProxy: "" }, state.updatePrefs, patch || {});
      writeStorage(STORAGE_KEYS.updatePrefs, state.updatePrefs);
    }

    async function checkAppUpdates(manual) {
      if (state.updateChecking) return;
      state.updateChecking = true;
      state.updateError = "";
      if (state.activeView === "settings") renderSettingsPage();

      try {
        const res = await fetch(GITHUB_RELEASE_API, {
          method: "GET",
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!res.ok) {
          throw new Error(res.status === 403 ? "GitHub API rate limit (HTTP 403)" : `HTTP ${res.status}`);
        }
        const rel = await res.json();
        const tag = String((rel && rel.tag_name) || "").trim();
        const latestVer = tag.replace(/^[vV]/, "");
        if (!latestVer) throw new Error("Invalid release tag");

        const assets = Array.isArray(rel.assets)
          ? rel.assets.map((a) => ({
              name: String((a && a.name) || ""),
              url: String((a && a.browser_download_url) || ""),
              size: Number((a && a.size) || 0),
            }))
          : [];

        state.updateCache = {
          lastCheckedAt: Math.floor(Date.now() / 1000),
          latestVersion: latestVer,
          releaseUrl: String(rel.html_url || GITHUB_RELEASES_URL),
          releaseNotes: String(rel.body || "").trim().slice(0, 6000),
          publishedAt: String(rel.published_at || ""),
          assets,
        };
        writeStorage(STORAGE_KEYS.updateCache, state.updateCache);
        renderToolbarsAndSearch();
        if (state.activeView === "settings") renderSettingsPage();

        if (manual) {
          if (hasAvailableUpdate()) {
            showToast(t().updToastFound(latestVer));
          } else {
            showToast(t().updToastLatest(APP_VERSION));
          }
        }
      } catch (err) {
        state.updateError = String((err && err.message) || err || "Update check failed");
        if (state.activeView === "settings") renderSettingsPage();
        if (manual) showToast(state.updateError);
      } finally {
        state.updateChecking = false;
        if (state.activeView === "settings") renderSettingsPage();
      }
    }

    function renderToolbarsAndSearch() {
      const dict = t();
      const engineWarming = isDesktopHost && !state.engineReady && state.engineConnecting;
      const syncTip = engineWarming
        ? dict.engineBootingHint
        : state.syncStatus.lastSyncAt
        ? dict.lastSyncTip(formatFullTime(state.syncStatus.lastSyncAt))
        : dict.syncNowTip;
      const updAvail = hasAvailableUpdate();
      const gearTip = updAvail
        ? dict.settingsBtnTip + dict.updGearTipSuffix(state.updateCache.latestVersion)
        : dict.settingsBtnTip;
      const gearDotHtml = updAvail ? `<span class="nnw-update-dot" aria-hidden="true"></span>` : "";

      elSidebarToolbar.innerHTML = `
        ${renderSidebarHeaderLeftHtml()}
        <div class="nnw-toolbar-group">
          <button type="button" class="nnw-btn nnw-btn-ghost" data-action="sync" title="${escapeHtml(syncTip)}">
            <span class="nnw-sync-icon${state.syncStatus.syncing || engineWarming ? " nnw-spin" : ""}">${lucide("refresh-cw", 13)}</span>
            <span>${escapeHtml(dict.syncBtn)}</span>
          </button>
          <button type="button" class="nnw-btn nnw-btn-ghost nnw-btn-icon-only nnw-settings-gear-btn" data-action="open-settings" title="${escapeHtml(gearTip)}">${lucide("settings", 14)}${gearDotHtml}</button>
          ${renderLangButtonHtml("nnw-mobile-only")}
        </div>
      `;

      const effectiveUnread = state.selectedScope === "all_unread" ? "1" : state.unreadOnly ? "1" : "0";
      const disAttr = state.selectedScope === "all_unread" ? "disabled" : "";

      elListToolbar.innerHTML = `
        <div class="nnw-toolbar-group" style="min-width:0;flex:1;" data-tauri-drag-region>
          <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="feeds">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackFeeds.replace(/^‹\s*/, ""))}</span></button>
          <span class="nnw-toolbar-title" data-tauri-drag-region>${escapeHtml(currentScopeTitle())}</span>
        </div>
        <div class="nnw-toolbar-group">
          <div class="nnw-segmented">
            <button type="button" class="nnw-seg-btn${effectiveUnread === "0" ? " is-active" : ""}" data-action="filter-unread" data-unread="0" ${disAttr}>${escapeHtml(dict.filterAll)}</button>
            <button type="button" class="nnw-seg-btn${effectiveUnread === "1" ? " is-active" : ""}" data-action="filter-unread" data-unread="1" ${disAttr}>${escapeHtml(dict.filterUnread)}</button>
          </div>
          <button type="button" class="nnw-btn nnw-btn-ghost" data-action="mark-scope-read" title="${escapeHtml(dict.markScopeReadTip)}">${lucide("check-check", 13)}<span>${escapeHtml(dict.markScopeReadBtn)}</span></button>
        </div>
      `;

      if (elListAiBar) {
        elListAiBar.innerHTML = `
          <div class="nnw-toolbar-group">
            <button type="button" class="nnw-btn nnw-ai-chip${state.aiFilterActive ? " is-active" : ""}" data-action="toggle-ai-filter" ${state.aiFilterLoading ? "disabled" : ""}>
              ${lucide("list-filter", 12)}
              <span>${escapeHtml(state.aiFilterLoading ? dict.aiFilteringBtn : dict.aiFilterBtn)}</span>
            </button>
            <button type="button" class="nnw-btn nnw-ai-chip${state.titleTransOpen ? " is-active" : ""}" data-action="toggle-title-trans" ${state.titleTransLoading ? "disabled" : ""}>
              ${lucide("languages", 12)}
              <span>${escapeHtml(state.titleTransLoading ? dict.aiTransLoading : dict.batchTitleTransBtn)}</span>
            </button>
          </div>
        `;
      }

      elSearchInput.placeholder = dict.searchPlaceholder;
      elSearchClear.title = dict.clearSearchTip;
    }

    function renderSidebar() {
      renderToolbarsAndSearch();
      const dict = t();
      const c = state.counts;

      const smartRows = [
        { scope: "today", icon: "sun", label: dict.smartToday, count: c.todayUnread },
        { scope: "all_unread", icon: "inbox", label: dict.smartAllUnread, count: c.allUnread },
        { scope: "starred", icon: "star", label: dict.smartStarred, count: c.starred },
        { scope: "notes", icon: "highlighter", label: dict.smartNotes, count: c.notes || 0 },
        { scope: "all", icon: "layers", label: dict.smartAll, count: 0 },
      ];

      let htmlParts = [`<div class="nnw-section-label"><span>${escapeHtml(dict.smartSection)}</span></div>`];
      for (const sm of smartRows) {
        const sel = state.selectedScope === sm.scope ? " is-selected" : "";
        const badge = sm.count > 0 ? `<span class="nnw-badge">${sm.count}</span>` : "";
        htmlParts.push(`
          <div class="nnw-nav-row${sel}" data-scope="${escapeHtml(sm.scope)}">
            <span class="nnw-smart-icon">${lucide(sm.icon, 14)}</span>
            <span class="nnw-nav-label">${escapeHtml(sm.label)}</span>
            ${badge}
          </div>
        `);
      }

      htmlParts.push(`
        <div class="nnw-sidebar-dock">
          <button type="button" class="nnw-dock-primary" data-action="open-add-feed" title="${escapeHtml(dict.addFeedMiniTip)}">
            ${lucide("plus", 14)}
            <span>${escapeHtml(dict.addFeedMini)}</span>
          </button>
          <div class="nnw-dock-grid">
            <button type="button" class="nnw-dock-btn" data-action="open-rankings-modal" title="${escapeHtml(dict.rankingsMiniTip)}">
              ${lucide("trending-up", 13)}
              <span>${escapeHtml(dict.rankingsMini)}</span>
            </button>
            <button type="button" class="nnw-dock-btn" data-action="open-packs-modal" title="${escapeHtml(dict.packsMiniTip)}">
              ${lucide("package", 13)}
              <span>${escapeHtml(dict.packsMini)}</span>
            </button>
            <button type="button" class="nnw-dock-btn" data-action="open-batch-manager" title="${escapeHtml(dict.batchMiniTip)}">
              ${lucide("list-checks", 13)}
              <span>${escapeHtml(dict.batchMini)}</span>
            </button>
            <button type="button" class="nnw-dock-btn" data-action="open-cat-manager" title="${escapeHtml(dict.manageTabsMiniTip)}">
              ${lucide("folders", 13)}
              <span>${escapeHtml(dict.manageTabsMini)}</span>
            </button>
          </div>
        </div>
        <div class="nnw-section-label nnw-feeds-section-head">
          <span class="nnw-section-label-left">
            <span>${escapeHtml(dict.subsSectionTitle || "Feeds")}</span>
            <span class="nnw-sec-count">${state.feeds.length}</span>
          </span>
          <div class="nnw-feed-mode-switch" role="tablist" aria-label="${escapeHtml(dict.sidebarAria)}">
            <button type="button" class="nnw-feed-mode-btn${state.sidebarMode === "folders" ? " is-active" : ""}" data-action="sidebar-mode" data-mode="folders">${escapeHtml(dict.modeFolders)}</button>
            <button type="button" class="nnw-feed-mode-btn${state.sidebarMode === "flat" ? " is-active" : ""}" data-action="sidebar-mode" data-mode="flat">${escapeHtml(dict.modeFlat)}</button>
          </div>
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
              <span class="nnw-folder-chevron${isCollapsed ? " is-collapsed" : ""}" data-toggle-folder="${escapeHtml(cat.slug)}" title="${escapeHtml(dict.toggleFolderTip)}">${lucide("chevron-down", 12)}</span>
              <span class="nnw-nav-label">${escapeHtml(cat.name)}</span>
              <span class="nnw-row-actions">
                <button type="button" class="nnw-row-act-btn" data-quick-add-cat="${escapeHtml(cat.slug)}" title="${escapeHtml(dict.quickAddCatTip)}">${lucide("plus", 12)}</button>
                <button type="button" class="nnw-row-act-btn" data-action="open-cat-manager" title="${escapeHtml(dict.quickManageCatTip)}">${lucide("settings", 12)}</button>
              </span>
              ${badge}
            </div>
            <div class="nnw-folder-children${isCollapsed ? " is-collapsed" : ""}">
              ${
                list.length
                  ? list.map((fd) => renderFeedRowHtml(fd, dict)).join("")
                  : `<div style="padding:4px 8px 6px 24px;font-size:var(--nnw-fs-xs);color:var(--color-text-subdue);">${escapeHtml(dict.emptyFolder)}</div>`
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
            <button type="button" class="nnw-row-act-btn" data-edit-feed="${escapeHtml(fd.id)}" title="${escapeHtml(dict.editFeedTip)}">${lucide("pen-line", 12)}</button>
            <button type="button" class="nnw-row-act-btn is-danger" data-delete-feed="${escapeHtml(fd.id)}" title="${escapeHtml(dict.delFeedTip)}">${lucide("trash-2", 12)}</button>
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
        const retryLabel = isDesktopHost ? dict.restartEngineBtn || dict.retryBtn : dict.retryBtn;
        elListScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-empty-title">${escapeHtml(dict.connFailedTitle)}</div>
            <div style="white-space:pre-line;max-width:320px;line-height:1.55;">${escapeHtml(state.errorMsg)}</div>
            <button type="button" class="nnw-btn nnw-btn-primary" data-action="retry-bootstrap">${escapeHtml(retryLabel)}</button>
          </div>
        `;
        return;
      }

      if (state.loadingEntries) {
        const msg = state.engineConnecting ? dict.engineBootingHint : dict.loadingList;
        elListScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-loading-inline">
              <span class="nnw-loader-ring" aria-hidden="true"></span>
              <span>${escapeHtml(msg)}</span>
            </div>
          </div>
        `;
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
      const foldedRows = [];
      const mainRows = [];

      for (const it of state.entries) {
        const verdict = state.aiFilterActive ? state.aiVerdicts[it.id] : null;
        if (verdict && verdict.action === "fold" && it.id !== state.selectedEntryId) {
          foldedRows.push(it);
        } else {
          mainRows.push(it);
        }
      }

      function renderOneEntryRow(it, isFoldedItem) {
        const readCls = it.isRead ? " is-read" : "";
        const selCls = it.id === state.selectedEntryId ? " is-selected" : "";
        const dot = !it.isRead ? `<span class="nnw-unread-dot" title="${escapeHtml(dict.unreadDotTip)}"></span>` : "";
        const star = it.isStarred ? `<span class="nnw-star-mark" title="${escapeHtml(dict.starredMarkTip)}">${lucide("star-filled", 11)}</span>` : "";
        const feedLabel = showFeedName ? escapeHtml(it.feedTitle) : escapeHtml(it.author || it.feedTitle);
        const rawTrTitle =
          state.titleTransOpen && state.titleTransMap[it.id] ? String(state.titleTransMap[it.id]).trim() : "";
        const trTitle =
          rawTrTitle && rawTrTitle !== String(it.title || "").trim()
            ? `<div class="nnw-entry-tr">${escapeHtml(rawTrTitle)}</div>`
            : "";
        const summaryHtml = it.summary
          ? `<div class="nnw-entry-summary">${escapeHtml(it.summary)}</div>`
          : "";
        const verdict = state.aiFilterActive ? state.aiVerdicts[it.id] : null;
        const badges = [];
        if (it.noteCount > 0) {
          badges.push(`<span class="nnw-micro-pill is-note">${lucide("highlighter", 10)}<span>${it.noteCount}</span></span>`);
        }
        if (verdict && verdict.action === "top") {
          badges.push(`<span class="nnw-micro-pill is-top">${lucide("award", 10)}<span>${escapeHtml(dict.aiTopBadge)}</span></span>`);
        } else if (isFoldedItem && verdict && verdict.reason) {
          badges.push(`<span class="nnw-micro-pill">${escapeHtml(verdict.reason)}</span>`);
        }

        return `
          <div class="nnw-entry-row${readCls}${selCls}" data-entry-id="${escapeHtml(it.id)}"${isFoldedItem ? ' style="opacity:0.74;"' : ""}>
            <div class="nnw-entry-indicators">${dot}${star}</div>
            <div class="nnw-entry-main">
              <div class="nnw-entry-meta">
                <span class="nnw-entry-feed">${feedLabel}</span>
                <span class="nnw-toolbar-group" style="gap:4px;">
                  ${badges.join("")}
                  <span class="nnw-entry-time">${escapeHtml(formatRelativeTime(it.publishedAt, dict))}</span>
                </span>
              </div>
              <div class="nnw-entry-title">${escapeHtml(it.title)}</div>
              ${trTitle}
              ${summaryHtml}
            </div>
          </div>
        `;
      }

      let foldedHeaderHtml = "";
      if (foldedRows.length > 0) {
        foldedHeaderHtml = `
          <div class="nnw-folded-banner" data-action="toggle-folded-noise">
            <span class="nnw-toolbar-group">
              ${lucide("list-filter", 13)}
              <span>${escapeHtml(dict.foldedNoiseBanner(foldedRows.length))}</span>
            </span>
            <span style="color:var(--color-primary);font-weight:600;">${escapeHtml(state.showFoldedNoise ? dict.foldedCollapseBtn : dict.foldedExpandBtn)}</span>
          </div>
          ${state.showFoldedNoise ? foldedRows.map((it) => renderOneEntryRow(it, true)).join("") : ""}
        `;
      }

      elListScroll.innerHTML = foldedHeaderHtml + mainRows.map((it) => renderOneEntryRow(it, false)).join("");
    }

    function renderTypoPopoverHtml(dict) {
      const ui = state.uiSettings || DEFAULT_UI_SETTINGS;
      const cls = state.typoMenuOpen ? "nnw-typo-pop" : "nnw-typo-pop is-hidden";
      return `
        <div class="nnw-typo-wrap">
          <button type="button" class="nnw-btn${state.typoMenuOpen ? " is-active" : ""}" data-action="toggle-typo-menu" title="${escapeHtml(dict.typoBtnTip)}">
            ${lucide("type", 13)}
            <span>${escapeHtml(dict.typoBtn)}</span>
            ${lucide("chevron-down", 11)}
          </button>
          <div class="${cls}">
            <div class="nnw-typo-row">
              <span>${escapeHtml(dict.serifBtn)}</span>
              <button type="button" class="nnw-btn${state.isSerif ? " is-active" : ""}" style="min-height:calc(25px + var(--nnw-ui-delta));" data-action="toggle-serif">${escapeHtml(dict.serifBtn)}</button>
            </div>
            <div class="nnw-typo-row">
              <span data-typo-fontsize-label>${escapeHtml(dict.labelFontSize(state.fontSize))}</span>
              <div class="nnw-toolbar-group">
                <button type="button" class="nnw-btn" style="min-height:calc(25px + var(--nnw-ui-delta));padding:0 8px;" data-action="font-dec">A-</button>
                <button type="button" class="nnw-btn" style="min-height:calc(25px + var(--nnw-ui-delta));padding:0 8px;" data-action="font-inc">A+</button>
              </div>
            </div>
            <div class="nnw-typo-row">
              <span>${escapeHtml(dict.labelLineHeight)}</span>
              <div class="nnw-segmented">
                <button type="button" class="nnw-seg-btn${ui.lineHeight === "compact" ? " is-active" : ""}" data-set-lh="compact">1.6</button>
                <button type="button" class="nnw-seg-btn${ui.lineHeight === "normal" ? " is-active" : ""}" data-set-lh="normal">1.8</button>
                <button type="button" class="nnw-seg-btn${ui.lineHeight === "relaxed" ? " is-active" : ""}" data-set-lh="relaxed">2.0</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    function refreshTypoPopoverDom() {
      const wrap = elDetailToolbar && elDetailToolbar.querySelector(".nnw-typo-wrap");
      if (!wrap) return;
      const dict = t();
      const ui = state.uiSettings || DEFAULT_UI_SETTINGS;
      const fsLabel = wrap.querySelector("[data-typo-fontsize-label]");
      if (fsLabel) fsLabel.textContent = dict.labelFontSize(state.fontSize);
      const serifBtn = wrap.querySelector('[data-action="toggle-serif"]');
      if (serifBtn) serifBtn.classList.toggle("is-active", Boolean(state.isSerif));
      for (const btn of wrap.querySelectorAll("[data-set-lh]")) {
        btn.classList.toggle("is-active", btn.dataset.setLh === (ui.lineHeight || "normal"));
      }
    }

    function collectProseTextSegments(proseEl) {
      const segments = [];
      let fullText = "";
      const walker = document.createTreeWalker(
        proseEl,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            const p = node.parentElement;
            if (!p) return NodeFilter.FILTER_REJECT;
            if (p.closest(".nnw-bilingual-p, .nnw-hl-chip")) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );
      let cur = walker.nextNode();
      while (cur) {
        const val = cur.nodeValue || "";
        if (val.length > 0) {
          const start = fullText.length;
          fullText += val;
          segments.push({ node: cur, start, end: fullText.length });
        }
        cur = walker.nextNode();
      }
      return { fullText, segments };
    }

    function resolveHighlightSpanInText(fullText, hl) {
      const exact = String(hl.exactText || "");
      if (!exact) return null;
      const candidates = [];
      let pos = fullText.indexOf(exact);
      while (pos !== -1) {
        candidates.push({ start: pos, end: pos + exact.length });
        pos = fullText.indexOf(exact, pos + 1);
      }
      if (!candidates.length) {
        const normExact = exact.replace(/\s+/g, " ").trim();
        if (normExact.length >= 4) {
          const idx = fullText.indexOf(normExact);
          if (idx !== -1) candidates.push({ start: idx, end: idx + normExact.length });
        }
      }
      if (!candidates.length) return null;
      if (candidates.length === 1) return candidates[0];

      const pref = String(hl.prefixText || "");
      const suff = String(hl.suffixText || "");
      const targetOff = Number(hl.startOffset);
      let best = candidates[0];
      let bestScore = -1e9;
      for (const c of candidates) {
        let score = 0;
        if (pref) {
          const actualPref = fullText.slice(Math.max(0, c.start - pref.length), c.start);
          if (actualPref === pref) score += 50;
          else if (actualPref.endsWith(pref.slice(-12))) score += 22;
        }
        if (suff) {
          const actualSuff = fullText.slice(c.end, c.end + suff.length);
          if (actualSuff === suff) score += 50;
          else if (actualSuff.startsWith(suff.slice(0, 12))) score += 22;
        }
        if (targetOff >= 0) {
          score -= Math.abs(c.start - targetOff) * 0.02;
        }
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best;
    }

    function applyHighlightsToProse(proseEl, highlights) {
      if (!proseEl || !Array.isArray(highlights) || !highlights.length) return;
      const { fullText, segments } = collectProseTextSegments(proseEl);
      if (!fullText || !segments.length) return;

      const resolved = [];
      for (const hl of highlights) {
        const span = resolveHighlightSpanInText(fullText, hl);
        if (span && span.end > span.start) {
          resolved.push({ hl, start: span.start, end: span.end });
        }
      }
      resolved.sort((a, b) => b.start - a.start);

      let lastCeiling = Infinity;
      for (const item of resolved) {
        if (item.end > lastCeiling) continue;
        lastCeiling = item.start;
        const { hl, start, end } = item;
        const overlapping = [];
        for (const seg of segments) {
          if (seg.end > start && seg.start < end && seg.node.parentNode) {
            overlapping.push(seg);
          }
        }
        for (let i = overlapping.length - 1; i >= 0; i--) {
          const seg = overlapping[i];
          const localStart = Math.max(0, start - seg.start);
          const localEnd = Math.min(seg.node.nodeValue.length, end - seg.start);
          if (localEnd <= localStart) continue;

          let targetNode = seg.node;
          if (localEnd < targetNode.nodeValue.length) {
            targetNode.splitText(localEnd);
          }
          if (localStart > 0) {
            targetNode = targetNode.splitText(localStart);
          }
          const mark = document.createElement("mark");
          mark.className = "nnw-hl";
          mark.dataset.hlId = hl.id;
          mark.dataset.hlColor = hl.color || "amber";
          targetNode.parentNode.insertBefore(mark, targetNode);
          mark.appendChild(targetNode);

          if (i === overlapping.length - 1 && hl.noteText) {
            const chip = document.createElement("span");
            chip.className = "nnw-hl-chip";
            chip.dataset.hlId = hl.id;
            chip.title = hl.noteText;
            chip.innerHTML = lucide("message-square", 10);
            mark.insertAdjacentElement("afterend", chip);
          }
        }
      }
    }

    function applyBilingualToProse(proseEl, dict) {
      if (!proseEl || !state.bilingualOpen) return;
      proseEl.querySelectorAll(".nnw-bilingual-p, .nnw-bilingual-more").forEach((n) => n.remove());
      const blocks = Array.from(proseEl.querySelectorAll("p, li, blockquote")).filter((el) => {
        if (el.closest("pre, code, .nnw-bilingual-p")) return false;
        const txt = (el.textContent || "").trim();
        return txt.length >= 18;
      });
      let translatedSoFar = 0;
      blocks.forEach((blk, idx) => {
        const tr = state.bilingualMap[String(idx)];
        if (tr) {
          translatedSoFar = Math.max(translatedSoFar, idx + 1);
          const div = document.createElement("div");
          div.className = "nnw-bilingual-p";
          div.textContent = tr;
          blk.insertAdjacentElement("afterend", div);
        }
      });
      const rem = blocks.length - translatedSoFar;
      if (rem > 0 && translatedSoFar > 0) {
        const moreWrap = document.createElement("div");
        moreWrap.className = "nnw-bilingual-more";
        moreWrap.style.margin = "14px 0";
        moreWrap.innerHTML = `<button type="button" class="nnw-btn nnw-btn-primary" data-action="bilingual-more" ${state.bilingualLoading ? "disabled" : ""}>${lucide("languages", 13)}<span>${escapeHtml(dict.bilingualMoreBtn(rem))}</span></button>`;
        proseEl.appendChild(moreWrap);
      }
    }

    function renderNotesDrawer() {
      if (!elNotesDrawer) return;
      const entry = state.activeEntry;
      if (!entry || !state.notesDrawerOpen || state.globalNotebookView) {
        elNotesDrawer.classList.add("is-hidden");
        elNotesDrawer.innerHTML = "";
        return;
      }
      elNotesDrawer.classList.remove("is-hidden");
      const dict = t();
      const hls = Array.isArray(entry.highlights) ? entry.highlights : [];
      const cardsHtml = hls.length
        ? hls
            .map((h) => {
              const tagsHtml = (h.tags || [])
                .map((tg) => `<span class="nnw-note-tag">#${escapeHtml(tg)}</span>`)
                .join("");
              return `
                <div class="nnw-note-card" data-note-card-id="${escapeHtml(h.id)}">
                  <div class="nnw-note-card-head">
                    <span>${escapeHtml(formatRelativeTime(h.updatedAt || h.createdAt, dict))}</span>
                    <span class="nnw-toolbar-group" style="gap:3px;">
                      <button type="button" class="nnw-row-act-btn" data-edit-hl="${escapeHtml(h.id)}" title="${escapeHtml(dict.hlNoteBtn)}">${lucide("pen-line", 11)}</button>
                      <button type="button" class="nnw-row-act-btn is-danger" data-del-hl="${escapeHtml(h.id)}" title="${escapeHtml(dict.hlDeleteBtn)}">${lucide("trash-2", 11)}</button>
                    </span>
                  </div>
                  ${
                    h.exactText
                      ? `<div class="nnw-note-quote" data-color="${escapeHtml(h.color || "amber")}" data-jump-hl="${escapeHtml(h.id)}">${escapeHtml(h.exactText)}</div>`
                      : ""
                  }
                  ${h.noteText ? `<div class="nnw-note-body">${escapeHtml(h.noteText)}</div>` : ""}
                  ${tagsHtml ? `<div class="nnw-note-tags">${tagsHtml}</div>` : ""}
                </div>
              `;
            })
            .join("")
        : `<div class="nnw-empty" style="padding:28px 12px;font-size:var(--nnw-fs-md);"><div>${escapeHtml(dict.drawerEmpty)}</div></div>`;

      elNotesDrawer.innerHTML = `
        <div class="nnw-drawer-head">
          <span class="nnw-toolbar-title" style="font-size:var(--nnw-fs-base);display:inline-flex;align-items:center;gap:6px;">
            ${lucide("highlighter", 13)}
            <span>${escapeHtml(dict.drawerTitle)} (${hls.length})</span>
          </span>
          <div class="nnw-toolbar-group" style="gap:4px;">
            ${
              hls.length
                ? `<button type="button" class="nnw-btn" style="min-height:calc(24px + var(--nnw-ui-delta));padding:0 7px;font-size:var(--nnw-fs-xs);" data-action="copy-entry-notes-md" title="${escapeHtml(dict.copyMdBtn)}">${lucide("copy", 11)}<span>MD</span></button>`
                : ""
            }
            <button type="button" class="nnw-btn nnw-btn-icon-only" style="min-height:calc(24px + var(--nnw-ui-delta));min-width:calc(24px + var(--nnw-ui-delta));" data-action="toggle-notes-drawer">${lucide("x", 13)}</button>
          </div>
        </div>
        <div style="padding:8px 10px 0;">
          <button type="button" class="nnw-btn" style="width:100%;min-height:calc(28px + var(--nnw-ui-delta));" data-action="add-article-note">
            ${lucide("pen-line", 12)}
            <span>${escapeHtml(dict.addPageNoteBtn)}</span>
          </button>
        </div>
        <div class="nnw-drawer-body">${cardsHtml}</div>
      `;
    }

    function renderGlobalNotebookDetail(dict) {
      elNotesDrawer.classList.add("is-hidden");
      const colors = ["", "amber", "emerald", "sky", "violet", "rose"];
      const colorFilterHtml = colors
        .map((c) => {
          const isAct = state.noteFilterColor === c;
          if (!c) {
            return `<button type="button" class="nnw-btn${isAct ? " is-active" : ""}" style="height:25px;" data-note-color-filter="">${escapeHtml(dict.notebookAllColors)}</button>`;
          }
          return `<button type="button" class="nnw-hl-dot${isAct ? " is-active" : ""}" data-color="${c}" data-note-color-filter="${c}"></button>`;
        })
        .join("");

      const filtered = (state.globalNotes || []).filter((h) => {
        if (state.noteFilterColor && h.color !== state.noteFilterColor) return false;
        if (state.noteFilterQuery) {
          const ql = state.noteFilterQuery.toLowerCase();
          const hay = `${h.exactText} ${h.noteText} ${h.articleTitle} ${(h.tags || []).join(" ")}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      });

      elDetailToolbar.innerHTML = `
        <div class="nnw-detail-meta-left" data-tauri-drag-region>
          <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
          <span class="nnw-toolbar-title" style="display:inline-flex;align-items:center;gap:6px;" data-tauri-drag-region>
            ${lucide("highlighter", 14)}
            <span data-tauri-drag-region>${escapeHtml(dict.notebookTitle)} (${filtered.length})</span>
          </span>
        </div>
        <div class="nnw-toolbar-group">
          <button type="button" class="nnw-btn nnw-btn-ghost" data-action="copy-global-notes-md">${lucide("copy", 13)}<span>${escapeHtml(dict.copyMdBtn)}</span></button>
          <button type="button" class="nnw-btn nnw-btn-ghost" data-action="export-notes-md">${lucide("download", 13)}<span>${escapeHtml(dict.exportMdBtn)}</span></button>
          <button type="button" class="nnw-btn nnw-btn-ghost" data-action="export-notes-json">${lucide("download", 13)}<span>${escapeHtml(dict.exportJsonBtn)}</span></button>
          ${renderLangButtonHtml("")}
          ${renderWinControlsHtml()}
        </div>
      `;

      const listCards = state.globalNotesLoading
        ? `<div class="nnw-empty"><div>${escapeHtml(dict.loadingList)}</div></div>`
        : filtered.length
        ? filtered
            .map((h) => {
              const tagsHtml = (h.tags || [])
                .map((tg) => `<span class="nnw-note-tag">#${escapeHtml(tg)}</span>`)
                .join("");
              return `
                <div class="nnw-note-card">
                  <div class="nnw-note-card-head">
                    <span style="font-weight:600;color:var(--color-text-highlight);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                      ${escapeHtml(h.articleTitle || h.feedTitle || "")}
                    </span>
                    <span class="nnw-toolbar-group" style="gap:5px;flex-shrink:0;">
                      <span>${escapeHtml(formatFullTime(h.updatedAt || h.createdAt))}</span>
                      <button type="button" class="nnw-btn" style="min-height:calc(22px + var(--nnw-ui-delta));padding:0 7px;font-size:var(--nnw-fs-2xs);" data-open-note-entry="${escapeHtml(h.entryId)}" data-jump-hl="${escapeHtml(h.id)}">${escapeHtml(dict.notebookJumpBtn)}</button>
                      <button type="button" class="nnw-row-act-btn" data-edit-hl="${escapeHtml(h.id)}">${lucide("pen-line", 11)}</button>
                      <button type="button" class="nnw-row-act-btn is-danger" data-del-hl="${escapeHtml(h.id)}">${lucide("trash-2", 11)}</button>
                    </span>
                  </div>
                  ${h.exactText ? `<div class="nnw-note-quote" data-color="${escapeHtml(h.color || "amber")}">${escapeHtml(h.exactText)}</div>` : ""}
                  ${h.noteText ? `<div class="nnw-note-body">${escapeHtml(h.noteText)}</div>` : ""}
                  ${tagsHtml ? `<div class="nnw-note-tags">${tagsHtml}</div>` : ""}
                </div>
              `;
            })
            .join("")
        : `<div class="nnw-empty"><div>${escapeHtml(dict.drawerEmpty)}</div></div>`;

      elDetailScroll.innerHTML = `
        <div class="nnw-article-container" style="display:flex;flex-direction:column;gap:12px;">
          <div class="nnw-input-row" style="flex-wrap:wrap;justify-content:space-between;">
            <div class="nnw-toolbar-group" style="gap:7px;">${colorFilterHtml}</div>
            <input type="text" id="nnw-notebook-q" class="nnw-input" style="max-width:260px;height:30px;" placeholder="${escapeHtml(dict.notebookSearchPlaceholder)}" value="${escapeHtml(state.noteFilterQuery || "")}" />
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">${listCards}</div>
        </div>
      `;
    }

    function renderDetail() {
      const dict = t();
      if (state.globalNotebookView) {
        renderGlobalNotebookDetail(dict);
        return;
      }

      const entry = state.activeEntry;
      const previewRow =
        entry || (state.selectedEntryId ? state.entries.find((x) => x.id === state.selectedEntryId) : null);

      if (state.loadingDetail) {
        elNotesDrawer.classList.add("is-hidden");
        const metaLeftHtml = previewRow
          ? `
            <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
            ${previewRow.feedTitle ? `<span class="nnw-detail-source-pill" title="${escapeHtml(previewRow.feedTitle)}" data-tauri-drag-region>${escapeHtml(previewRow.feedTitle)}</span>` : ""}
            ${previewRow.publishedAt ? `<span class="nnw-detail-date" data-tauri-drag-region>${escapeHtml(formatFullTime(previewRow.publishedAt))}</span>` : ""}
          `
          : `
            <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
            <span class="nnw-detail-date" data-tauri-drag-region>${escapeHtml(dict.readerViewLabel)}</span>
          `;
        elDetailToolbar.innerHTML = `
          <div class="nnw-detail-meta-left" data-tauri-drag-region>${metaLeftHtml}</div>
          <div class="nnw-toolbar-group">
            ${renderTypoPopoverHtml(dict)}
            ${renderLicensePillHtml()}
            ${renderLangButtonHtml("")}
            ${renderWinControlsHtml()}
          </div>
        `;
        const loadingText =
          isDesktopHost && !state.engineReady ? dict.loadingDetailEngineBooting : dict.loadingDetail;
        const previewHeaderHtml =
          previewRow && previewRow.title
            ? `
              <div class="nnw-article-headline">${escapeHtml(previewRow.title)}</div>
              <div class="nnw-article-byline">
                ${previewRow.feedTitle ? `<span>${escapeHtml(previewRow.feedTitle)}</span>` : ""}
                ${previewRow.author ? `<span>·</span><span>${escapeHtml(dict.authorPrefix(previewRow.author))}</span>` : ""}
                ${previewRow.publishedAt ? `<span>·</span><span>${escapeHtml(formatFullTime(previewRow.publishedAt))}</span>` : ""}
              </div>
            `
            : `
              <div class="nnw-skeleton-block" style="margin-bottom:22px;">
                <div class="nnw-skeleton-line is-title" style="width:78%;"></div>
                <div class="nnw-skeleton-line" style="width:42%;"></div>
              </div>
            `;
        elDetailScroll.innerHTML = `
          <div class="nnw-article-container nnw-detail-loading-wrap${state.isSerif ? " is-serif" : ""}">
            ${previewHeaderHtml}
            <div class="nnw-detail-loading-banner" role="status" aria-live="polite">
              <span class="nnw-loader-ring" aria-hidden="true"></span>
              <span>${escapeHtml(loadingText)}</span>
            </div>
            <div class="nnw-skeleton-group" aria-hidden="true">
              <div class="nnw-skeleton-block">
                <div class="nnw-skeleton-line" style="width:96%;"></div>
                <div class="nnw-skeleton-line" style="width:91%;"></div>
                <div class="nnw-skeleton-line" style="width:76%;"></div>
              </div>
              <div class="nnw-skeleton-block">
                <div class="nnw-skeleton-line" style="width:94%;"></div>
                <div class="nnw-skeleton-line" style="width:85%;"></div>
                <div class="nnw-skeleton-line" style="width:62%;"></div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (!entry && state.detailErrorMsg && state.selectedEntryId) {
        elNotesDrawer.classList.add("is-hidden");
        elDetailToolbar.innerHTML = `
          <div class="nnw-detail-meta-left" data-tauri-drag-region>
            <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
            <span class="nnw-detail-date" data-tauri-drag-region>${escapeHtml((previewRow && previewRow.feedTitle) || dict.readerViewLabel)}</span>
          </div>
          <div class="nnw-toolbar-group">
            ${renderTypoPopoverHtml(dict)}
            ${renderLicensePillHtml()}
            ${renderLangButtonHtml("")}
            ${renderWinControlsHtml()}
          </div>
        `;
        elDetailScroll.innerHTML = `
          <div class="nnw-empty">
            <div class="nnw-empty-title">${escapeHtml(dict.detailLoadFailedTitle)}</div>
            <div style="white-space:pre-line;max-width:420px;line-height:1.55;">${escapeHtml(state.detailErrorMsg)}</div>
            <button type="button" class="nnw-btn nnw-btn-primary" data-action="retry-detail">${escapeHtml(dict.retryBtn)}</button>
          </div>
        `;
        return;
      }

      if (!entry) {
        elNotesDrawer.classList.add("is-hidden");
        elDetailToolbar.innerHTML = `
          <div class="nnw-detail-meta-left" data-tauri-drag-region>
            <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
            <span class="nnw-detail-date" data-tauri-drag-region>${escapeHtml(dict.readerViewLabel)}</span>
          </div>
          <div class="nnw-toolbar-group">
            ${renderTypoPopoverHtml(dict)}
            ${renderLicensePillHtml()}
            ${renderLangButtonHtml("")}
            ${renderWinControlsHtml()}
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
              <span><kbd class="nnw-kbd">a</kbd> ${escapeHtml(dict.aiSumBtn)}</span>
              <span><kbd class="nnw-kbd">t</kbd> ${escapeHtml(dict.aiTransBtn)}</span>
              <span><kbd class="nnw-kbd">b</kbd> ${escapeHtml(dict.notesDrawerBtn)}</span>
              <span><kbd class="nnw-kbd">,</kbd> ${escapeHtml(dict.scSettings)}</span>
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
      const hlList = Array.isArray(entry.highlights) ? entry.highlights : [];
      const hlCount = hlList.length;

      elDetailToolbar.innerHTML = `
        <div class="nnw-detail-meta-left" data-tauri-drag-region>
          <button type="button" class="nnw-btn nnw-mobile-back" data-action="mobile-nav" data-pane="list">${lucide("chevron-left", 13)}<span>${escapeHtml(dict.mobileBackList.replace(/^‹\s*/, ""))}</span></button>
          <span class="nnw-detail-source-pill" title="${escapeHtml(entry.feedTitle)}" data-tauri-drag-region>${escapeHtml(entry.feedTitle)}</span>
          <span class="nnw-detail-date" data-tauri-drag-region>${escapeHtml(formatFullTime(entry.publishedAt))}</span>
        </div>
        <div class="nnw-toolbar-group">
          <div class="nnw-capsule">
            <button type="button" class="nnw-btn" data-action="toggle-read" title="${escapeHtml(dict.toggleReadTip)}">
              ${lucide(entry.isRead ? "circle-check" : "circle", 13)}
              <span>${escapeHtml(readBtnLabel)}</span>
            </button>
            <button type="button" class="nnw-btn${entry.isStarred ? " is-star-active" : ""}" data-action="toggle-star" title="${escapeHtml(dict.toggleStarTip)}">
              ${lucide(entry.isStarred ? "star-filled" : "star", 13)}
              <span>${escapeHtml(starBtnLabel)}</span>
            </button>
            <button type="button" class="nnw-btn${extractActive ? " is-active" : ""}" data-action="toggle-extract" ${state.extracting ? "disabled" : ""} title="${escapeHtml(dict.extractTip)}">
              ${lucide("book-open-text", 13)}
              <span>${escapeHtml(extractLabel)}</span>
            </button>
          </div>

          <div class="nnw-capsule">
            <button type="button" class="nnw-btn${state.aiSummaryOpen ? " is-active" : ""}" data-action="toggle-ai-summary" ${state.aiSummaryLoading ? "disabled" : ""} title="${escapeHtml(dict.aiSumTip)}">
              ${lucide("notebook-text", 13)}
              <span>${escapeHtml(state.aiSummaryLoading ? dict.aiSumLoading : dict.aiSumBtn)}</span>
            </button>
            <button type="button" class="nnw-btn${state.bilingualOpen ? " is-active" : ""}" data-action="toggle-bilingual" ${state.bilingualLoading ? "disabled" : ""} title="${escapeHtml(dict.aiTransTip)}">
              ${lucide("languages", 13)}
              <span>${escapeHtml(state.bilingualLoading ? dict.aiTransLoading : dict.aiTransBtn)}</span>
            </button>
          </div>

          <button type="button" class="nnw-btn nnw-btn-ghost${hlCount > 0 || state.notesDrawerOpen ? " is-note-active" : ""}" data-action="toggle-notes-drawer" title="${escapeHtml(dict.notesDrawerTip)}">
            ${lucide("highlighter", 13)}
            <span>${escapeHtml(dict.notesDrawerBtn)}${hlCount > 0 ? ` (${hlCount})` : ""}</span>
          </button>

          ${renderTypoPopoverHtml(dict)}

          <a class="nnw-btn nnw-btn-ghost" href="${escapeHtml(resolveSafeUrl(entry.url, "", false) || "#")}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(dict.openOriginalTip)}">
            <span>${escapeHtml(dict.openOriginalBtn)}</span>
            ${lucide("external-link", 12)}
          </a>
          ${renderLicensePillHtml()}
          ${renderLangButtonHtml("")}
          ${renderWinControlsHtml()}
        </div>
      `;

      const rawBody = extractActive ? entry.extractedHtml : entry.contentHtml;
      const cleanBody = sanitizeArticleHtml(rawBody, entry.url, dict.noContent, apiBase);
      const plainLen = (rawBody || "").replace(/<[^>]+>/g, "").trim().length;
      const showTruncatedHint = !extractActive && plainLen < 200 && entry.url;

      const authorSpan = entry.author
        ? `<span>${escapeHtml(dict.authorPrefix(entry.author))}</span><span>·</span>`
        : "";
      const safeOriginal = resolveSafeUrl(entry.url, "", false) || "#";

      let aiSummaryHtml = "";
      if (state.aiSummaryLoading) {
        aiSummaryHtml = `
          <div class="nnw-ai-card">
            <div class="nnw-ai-card-title">${lucide("notebook-text", 14)}<span>${escapeHtml(dict.aiSumLoading)}</span></div>
          </div>
        `;
      } else if (state.aiSummaryOpen && entry.aiSummary && entry.aiSummary.summary) {
        const sObj = entry.aiSummary.summary;
        const metaTxt = entry.aiSummary.cached
          ? dict.aiCachedTag
          : `${(entry.aiSummary.tokensIn || 0) + (entry.aiSummary.tokensOut || 0)} tokens`;
        const bulletsHtml = (sObj.bullets || [])
          .map((b) => `<li>${escapeHtml(b)}</li>`)
          .join("");
        const tagsHtml = (sObj.tags || [])
          .map((tg) => `<span class="nnw-note-tag">#${escapeHtml(tg)}</span>`)
          .join("");
        aiSummaryHtml = `
          <div class="nnw-ai-card">
            <div class="nnw-ai-card-head">
              <span class="nnw-ai-card-title">
                ${lucide("notebook-text", 14)}
                <span>${escapeHtml(dict.aiCardTitle)}</span>
                ${entry.aiSummary.model ? `<span class="nnw-ai-meta-pill">${escapeHtml(entry.aiSummary.model)}</span>` : ""}
              </span>
              <span class="nnw-toolbar-group">
                <span class="nnw-ai-meta-pill">${escapeHtml(metaTxt)}</span>
                <button type="button" class="nnw-btn" style="min-height:calc(23px + var(--nnw-ui-delta));padding:0 7px;font-size:var(--nnw-fs-xs);" data-action="save-ai-as-note">${lucide("highlighter", 11)}<span>${escapeHtml(dict.aiSaveAsNoteBtn)}</span></button>
                <button type="button" class="nnw-btn" style="min-height:calc(23px + var(--nnw-ui-delta));padding:0 7px;font-size:var(--nnw-fs-xs);" data-action="regen-ai-summary">${lucide("refresh-cw", 11)}</button>
              </span>
            </div>
            ${sObj.tldr ? `<div class="nnw-ai-tldr">${escapeHtml(sObj.tldr)}</div>` : ""}
            ${bulletsHtml ? `<ul class="nnw-ai-bullets">${bulletsHtml}</ul>` : ""}
            ${tagsHtml ? `<div class="nnw-note-tags">${tagsHtml}</div>` : ""}
          </div>
        `;
      }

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
          ${aiSummaryHtml}
          <div class="nnw-prose" id="nnw-active-prose">${cleanBody}</div>
          ${
            showTruncatedHint
              ? `<div class="nnw-extract-hint">
                   <span>${escapeHtml(dict.truncatedHint)}</span>
                   <button type="button" class="nnw-btn nnw-btn-primary" data-action="toggle-extract">${lucide("book-open-text", 13)}<span>${escapeHtml(dict.extractFullBtn)}</span></button>
                 </div>`
              : ""
          }
        </div>
      `;

      const proseEl = elDetailScroll.querySelector("#nnw-active-prose");
      if (proseEl) {
        applyHighlightsToProse(proseEl, hlList);
        applyBilingualToProse(proseEl, dict);
      }
      renderNotesDrawer();
    }

    function renderLivePreviewHtml(dict) {
      return `
        <div class="nnw-set-card">
          <div class="nnw-set-card-head">
            <div>
              <div class="nnw-set-title">${escapeHtml(dict.setPreviewTitle)}</div>
            </div>
          </div>
          <div class="nnw-live-preview">
            <div class="nnw-live-preview-top">
              <div class="nnw-toolbar-group">
                <span class="nnw-unread-dot"></span>
                <span class="nnw-detail-source-pill">${escapeHtml(dict.previewSampleSource)}</span>
              </div>
              <div class="nnw-toolbar-group">
                <span class="nnw-badge" style="background:var(--color-primary);color:var(--color-primary-contrast,var(--color-background));">12</span>
                <button type="button" class="nnw-btn-solid" style="min-height:calc(26px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);padding:0 10px;">BriefBox</button>
              </div>
            </div>
            <div class="nnw-live-preview-headline">${escapeHtml(dict.previewSampleHeadline)}</div>
            <div class="nnw-live-preview-body">${escapeHtml(dict.previewSampleBody)}</div>
          </div>
        </div>
      `;
    }

    function renderSettingsPage() {
      if (state.activeView !== "settings") {
        elSettingsPage.classList.add("is-hidden");
        elSettingsPage.innerHTML = "";
        return;
      }
      elSettingsPage.classList.remove("is-hidden");
      const dict = t();
      const ui = state.uiSettings || DEFAULT_UI_SETTINGS;
      const tab = state.settingsTab || "appearance";

      const presetList = isStandaloneShell
        ? THEME_PRESETS
        : [
            {
              id: "host-default",
              bg: "#1b212a",
              dot: "#5ed3c6",
              en: dict.themeFollowHost,
              zh: dict.themeFollowHost,
              subEn: dict.themeFollowHostSub,
              subZh: dict.themeFollowHostSub,
            },
            ...THEME_PRESETS,
          ];

      const activePresetObj = THEME_PRESETS.find((p) => p.id === ui.theme) || THEME_PRESETS[0];
      const currentAccentVal = normalizeHexColor(ui.accentColor) || activePresetObj.dot;
      const currentBgVal = normalizeHexColor(ui.customBgColor) || activePresetObj.bg;

      let mainHtml = "";
      if (tab === "appearance") {
        const themeCards = presetList
          .map((p) => {
            const pName = state.lang === "zh" ? p.zh : p.en;
            const pSub = state.lang === "zh" ? p.subZh : p.subEn;
            const isAct = ui.theme === p.id && !ui.customBgColor;
            return `
              <button type="button" class="nnw-theme-card${isAct ? " is-active" : ""}" data-set-theme="${escapeHtml(p.id)}">
                <span class="nnw-theme-chip" style="background:${escapeHtml(p.bg)};">
                  <span class="nnw-theme-chip-dot" style="background:${escapeHtml(p.dot)};"></span>
                </span>
                <span class="nnw-theme-meta">
                  <span class="nnw-theme-name">${escapeHtml(pName)}</span>
                  <span class="nnw-theme-sub">${escapeHtml(pSub)}</span>
                </span>
              </button>
            `;
          })
          .join("");

        const swatchesHtml = ACCENT_SWATCHES.map((hex) => {
          const isAct = normalizeHexColor(ui.accentColor) === hex;
          return `<button type="button" class="nnw-color-swatch${isAct ? " is-active" : ""}" data-set-accent="${escapeHtml(hex)}" style="background:${escapeHtml(hex)};" title="${escapeHtml(hex)}"></button>`;
        }).join("");

        mainHtml = `
          <div class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setThemeCardTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setThemeCardDesc)}</div>
              </div>
            </div>
            <div class="nnw-theme-grid">${themeCards}</div>
          </div>

          <div class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setAccentTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setAccentDesc)}</div>
              </div>
              ${
                ui.accentColor
                  ? `<button type="button" class="nnw-btn-outline" data-action="reset-accent-color">${escapeHtml(dict.usePresetColorBtn)}</button>`
                  : ""
              }
            </div>
            <div class="nnw-color-row">
              <div class="nnw-color-swatches">${swatchesHtml}</div>
              <div class="nnw-color-picker-box">
                <input type="color" id="nnw-picker-accent" class="nnw-color-picker" value="${escapeHtml(currentAccentVal)}" />
                <input type="text" id="nnw-hex-accent" class="nnw-hex-input" maxlength="7" value="${escapeHtml(ui.accentColor || currentAccentVal)}" placeholder="#5ed3c6" />
              </div>
            </div>
          </div>

          <div class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setCustomBgTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setCustomBgDesc)}</div>
              </div>
              ${
                ui.customBgColor
                  ? `<button type="button" class="nnw-btn-outline" data-action="reset-bg-color">${escapeHtml(dict.usePresetBgBtn)}</button>`
                  : ""
              }
            </div>
            <div class="nnw-color-row">
              <div class="nnw-color-picker-box">
                <input type="color" id="nnw-picker-bg" class="nnw-color-picker" value="${escapeHtml(currentBgVal)}" />
                <input type="text" id="nnw-hex-bg" class="nnw-hex-input" maxlength="7" value="${escapeHtml(ui.customBgColor || currentBgVal)}" placeholder="#181d25" />
              </div>
            </div>
          </div>

          ${renderLivePreviewHtml(dict)}
        `;
      } else if (tab === "typography") {
        const uiFontOpts = [
          ["system-sans", dict.fontOptSystemSans],
          ["modern-sans", dict.fontOptModernSans],
          ["editorial-serif", dict.fontOptSerif],
          ["wenkai", dict.fontOptWenkai],
          ["geek-mono", dict.fontOptMono],
          ["custom", dict.fontOptCustom],
        ]
          .map(
            ([val, label]) =>
              `<option value="${escapeHtml(val)}" ${ui.uiFont === val ? "selected" : ""}>${escapeHtml(label)}</option>`
          )
          .join("");

        const artFontOpts = [
          ["follow-ui", dict.fontOptFollowUi],
          ["system-sans", dict.fontOptSystemSans],
          ["modern-sans", dict.fontOptModernSans],
          ["editorial-serif", dict.fontOptSerif],
          ["wenkai", dict.fontOptWenkai],
          ["geek-mono", dict.fontOptMono],
          ["custom", dict.fontOptCustom],
        ]
          .map(
            ([val, label]) =>
              `<option value="${escapeHtml(val)}" ${ui.articleFont === val ? "selected" : ""}>${escapeHtml(label)}</option>`
          )
          .join("");

        const canQueryLocal = typeof window.queryLocalFonts === "function";
        const datalistHtml = state.localFonts.length
          ? `<datalist id="nnw-local-fonts-list">${state.localFonts
              .map((fn) => `<option value="${escapeHtml(fn)}"></option>`)
              .join("")}</datalist>`
          : "";

        mainHtml = `
          ${datalistHtml}
          <div class="nnw-set-grid-2">
            <div class="nnw-set-card">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setUiFontTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setUiFontDesc)}</div>
              </div>
              <select class="nnw-select" id="nnw-set-ui-font">${uiFontOpts}</select>
              <div class="nnw-field">
                <input
                  type="text"
                  class="nnw-input"
                  id="nnw-set-custom-ui-font"
                  list="nnw-local-fonts-list"
                  placeholder="${escapeHtml(dict.customFontPlaceholder)}"
                  value="${escapeHtml(ui.customUiFont || "")}"
                />
                ${
                  canQueryLocal
                    ? `<div><button type="button" class="nnw-btn-outline" data-action="detect-local-fonts" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);">${escapeHtml(dict.detectLocalFontsBtn)}</button></div>`
                    : ""
                }
              </div>
            </div>

            <div class="nnw-set-card">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setArticleFontTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setArticleFontDesc)}</div>
              </div>
              <select class="nnw-select" id="nnw-set-article-font">${artFontOpts}</select>
              <div class="nnw-field">
                <input
                  type="text"
                  class="nnw-input"
                  id="nnw-set-custom-article-font"
                  list="nnw-local-fonts-list"
                  placeholder="${escapeHtml(dict.customFontPlaceholder)}"
                  value="${escapeHtml(ui.customArticleFont || "")}"
                />
              </div>
            </div>
          </div>

          <div class="nnw-set-card">
            <div>
              <div class="nnw-set-title">${escapeHtml(dict.setLayoutTitle)}</div>
              <div class="nnw-set-desc">${escapeHtml(dict.setLayoutDesc)}</div>
            </div>
            <div class="nnw-set-grid-2">
              <div class="nnw-field">
                <label class="nnw-label" id="nnw-set-uifontsize-label" for="nnw-set-uifontsize-range">${escapeHtml(dict.labelUiFontSize(ui.uiFontSize || 15))}</label>
                <div class="nnw-input-row">
                  <button type="button" class="nnw-btn-outline" data-action="ui-font-dec" style="min-height:calc(30px + var(--nnw-ui-delta));">A-</button>
                  <input type="range" id="nnw-set-uifontsize-range" min="12" max="19" step="1" value="${escapeHtml(ui.uiFontSize || 15)}" style="flex:1;accent-color:var(--color-primary);" />
                  <button type="button" class="nnw-btn-outline" data-action="ui-font-inc" style="min-height:calc(30px + var(--nnw-ui-delta));">A+</button>
                </div>
              </div>

              <div class="nnw-field">
                <label class="nnw-label" id="nnw-set-fontsize-label" for="nnw-set-fontsize-range">${escapeHtml(dict.labelFontSize(ui.fontSize))}</label>
                <div class="nnw-input-row">
                  <button type="button" class="nnw-btn-outline" data-action="font-dec" style="min-height:calc(30px + var(--nnw-ui-delta));">A-</button>
                  <input type="range" id="nnw-set-fontsize-range" min="13" max="24" step="1" value="${escapeHtml(ui.fontSize)}" style="flex:1;accent-color:var(--color-primary);" />
                  <button type="button" class="nnw-btn-outline" data-action="font-inc" style="min-height:calc(30px + var(--nnw-ui-delta));">A+</button>
                </div>
              </div>

              <div class="nnw-field">
                <label class="nnw-label">${escapeHtml(dict.labelLineHeight)}</label>
                <div class="nnw-segmented" style="width:fit-content;">
                  <button type="button" class="nnw-seg-btn${ui.lineHeight === "compact" ? " is-active" : ""}" data-set-lh="compact">${escapeHtml(dict.lhCompact)}</button>
                  <button type="button" class="nnw-seg-btn${ui.lineHeight === "normal" ? " is-active" : ""}" data-set-lh="normal">${escapeHtml(dict.lhNormal)}</button>
                  <button type="button" class="nnw-seg-btn${ui.lineHeight === "relaxed" ? " is-active" : ""}" data-set-lh="relaxed">${escapeHtml(dict.lhRelaxed)}</button>
                </div>
              </div>

              <div class="nnw-field">
                <label class="nnw-label">${escapeHtml(dict.labelContentWidth)}</label>
                <div class="nnw-segmented" style="width:fit-content;">
                  <button type="button" class="nnw-seg-btn${ui.contentWidth === "normal" ? " is-active" : ""}" data-set-cw="normal">${escapeHtml(dict.cwNormal)}</button>
                  <button type="button" class="nnw-seg-btn${ui.contentWidth === "wide" ? " is-active" : ""}" data-set-cw="wide">${escapeHtml(dict.cwWide)}</button>
                  <button type="button" class="nnw-seg-btn${ui.contentWidth === "full" ? " is-active" : ""}" data-set-cw="full">${escapeHtml(dict.cwFull)}</button>
                </div>
              </div>
            </div>
          </div>

          ${renderLivePreviewHtml(dict)}
        `;
      } else if (tab === "feeds") {
        mainHtml = `
          <div class="nnw-set-card">
            <div>
              <div class="nnw-set-title">${escapeHtml(dict.setBatchCardTitle)}</div>
              <div class="nnw-set-desc">${escapeHtml(dict.setBatchCardDesc)}</div>
            </div>
            <div class="nnw-color-row">
              <button type="button" class="nnw-btn-solid" data-action="open-rankings-modal">${escapeHtml(dict.tabRankings)}</button>
              <button type="button" class="nnw-btn-outline" data-action="open-batch-import">${escapeHtml(dict.openBatchImportBtn)}</button>
              <button type="button" class="nnw-btn-outline" data-action="open-batch-manager">${escapeHtml(dict.openBatchManageBtn)}</button>
              <button type="button" class="nnw-btn-outline" data-action="open-cat-manager">${escapeHtml(dict.openCatTabsBtn)}</button>
              <button type="button" class="nnw-btn-outline" data-action="export-opml">${escapeHtml(dict.exportOpmlBtn)}</button>
            </div>
          </div>
        `;
      } else if (tab === "wechat") {
        const wx = state.wechat || {};
        const mpOk = wx.hasMpAuth && wx.mpStatus !== "expired";
        const mpBadgeCls = mpOk ? "nnw-wx-pill is-ok" : wx.mpStatus === "expired" ? "nnw-wx-pill is-warn" : "nnw-wx-pill";
        const mpBadgeTxt = mpOk ? dict.wxStatusMpOk : wx.mpStatus === "expired" ? dict.wxStatusMpExp : dict.wxStatusMpOff;

        mainHtml = `
          <form id="nnw-set-wx-mp-form" class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setWxMpTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setWxMpDesc)}</div>
              </div>
              <span class="${mpBadgeCls}">${escapeHtml(mpBadgeTxt)}${wx.mpTokenPreview ? " · " + escapeHtml(wx.mpTokenPreview) : ""}</span>
            </div>
            <div class="nnw-set-grid-2">
              <div class="nnw-field">
                <label class="nnw-label" for="nnw-wx-token">${escapeHtml(dict.labelWxToken)}</label>
                <input type="text" id="nnw-wx-token" class="nnw-input" placeholder="${escapeHtml(dict.placeholderWxToken)}" />
              </div>
              <div class="nnw-field">
                <label class="nnw-label" for="nnw-wx-interval">${escapeHtml(dict.labelWxInterval)}</label>
                <input type="number" id="nnw-wx-interval" class="nnw-input" min="15" max="720" value="${escapeHtml(wx.minSyncIntervalMin || 60)}" />
              </div>
            </div>
            <div class="nnw-field">
              <label class="nnw-label" for="nnw-wx-cookie">${escapeHtml(dict.labelWxCookie)}</label>
              <textarea id="nnw-wx-cookie" class="nnw-textarea" style="min-height:84px;" placeholder="${escapeHtml(dict.placeholderWxCookie)}"></textarea>
            </div>
            <div class="nnw-color-row">
              <button type="submit" class="nnw-btn-solid">${escapeHtml(dict.saveWxMpBtn)}</button>
              ${
                wx.hasMpAuth
                  ? `<button type="button" class="nnw-btn-danger" data-action="clear-wx-mp">${escapeHtml(dict.clearWxMpBtn)}</button>`
                  : ""
              }
              <button type="button" class="nnw-btn-outline" data-action="open-wechat-modal">${escapeHtml(dict.openWxSubBtn)}</button>
            </div>
          </form>

          <form id="nnw-set-wx-bridge-form" class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setWxBridgeTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setWxBridgeDesc)}</div>
              </div>
              <span class="${wx.hasBridge ? "nnw-wx-pill is-ok" : "nnw-wx-pill"}">${escapeHtml(
                wx.hasBridge ? dict.wxStatusBridgeOk : dict.wxStatusBridgeOff
              )}</span>
            </div>
            <div class="nnw-set-grid-2">
              <div class="nnw-field">
                <label class="nnw-label" for="nnw-wx-bridge-url">${escapeHtml(dict.labelWxBridgeUrl)}</label>
                <input type="url" id="nnw-wx-bridge-url" class="nnw-input" placeholder="${escapeHtml(dict.placeholderWxBridgeUrl)}" value="${escapeHtml(wx.bridgeUrl || "")}" />
              </div>
              <div class="nnw-field">
                <label class="nnw-label" for="nnw-wx-bridge-auth">${escapeHtml(dict.labelWxBridgeAuth)}</label>
                <input type="password" id="nnw-wx-bridge-auth" class="nnw-input" placeholder="${escapeHtml(dict.placeholderWxBridgeAuth)}" />
              </div>
            </div>
            <div class="nnw-color-row">
              <button type="submit" class="nnw-btn-solid">${escapeHtml(dict.saveWxBridgeBtn)}</button>
            </div>
          </form>
        `;
      } else if (tab === "ai") {
        const ai = state.ai || {};
        const presets = Array.isArray(ai.presets) && ai.presets.length ? ai.presets : [
          { id: "magpie", nameZh: "Magpie 本地网关", nameEn: "Magpie Gateway", descZh: "127.0.0.1:3425 多订阅池化", descEn: "Local gateway", baseUrl: "http://127.0.0.1:3425/v1", protocol: "openai", defaultModel: "deepseek-chat", defaultFastModel: "" },
          { id: "deepseek", nameZh: "DeepSeek", nameEn: "DeepSeek", descZh: "deepseek-chat", descEn: "deepseek-chat", baseUrl: "https://api.deepseek.com/v1", protocol: "openai", defaultModel: "deepseek-chat", defaultFastModel: "deepseek-chat" },
          { id: "openai", nameZh: "OpenAI", nameEn: "OpenAI", descZh: "gpt-4.1-mini", descEn: "gpt-4.1-mini", baseUrl: "https://api.openai.com/v1", protocol: "openai", defaultModel: "gpt-4.1-mini", defaultFastModel: "gpt-4.1-nano" },
          { id: "gemini", nameZh: "Google Gemini", nameEn: "Google Gemini", descZh: "gemini-2.5-flash", descEn: "gemini-2.5-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", protocol: "openai", defaultModel: "gemini-2.5-flash", defaultFastModel: "gemini-2.5-flash-lite" },
          { id: "claude", nameZh: "Anthropic Claude", nameEn: "Anthropic Claude", descZh: "claude-haiku-4-5", descEn: "claude-haiku-4-5", baseUrl: "https://api.anthropic.com/v1", protocol: "anthropic", defaultModel: "claude-haiku-4-5", defaultFastModel: "claude-haiku-4-5" },
          { id: "qwen", nameZh: "通义千问 Qwen", nameEn: "Alibaba Qwen", descZh: "qwen-plus", descEn: "qwen-plus", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", protocol: "openai", defaultModel: "qwen-plus", defaultFastModel: "qwen-turbo" },
          { id: "siliconflow", nameZh: "硅基流动 SiliconFlow", nameEn: "SiliconFlow", descZh: "开源模型聚合", descEn: "Open-weights", baseUrl: "https://api.siliconflow.cn/v1", protocol: "openai", defaultModel: "deepseek-ai/DeepSeek-V3", defaultFastModel: "Qwen/Qwen2.5-7B-Instruct" },
          { id: "ollama", nameZh: "Ollama 本地模型", nameEn: "Ollama Local", descZh: "127.0.0.1:11434", descEn: "Local LLM", baseUrl: "http://127.0.0.1:11434/v1", protocol: "openai", defaultModel: "qwen2.5:7b", defaultFastModel: "qwen2.5:3b" },
          { id: "custom", nameZh: "自定义兼容接口", nameEn: "Custom Endpoint", descZh: "OpenRouter / 自建网关", descEn: "Custom API", baseUrl: "", protocol: "openai", defaultModel: "", defaultFastModel: "" },
        ];

        const presetCardsHtml = presets
          .map((p) => {
            const pName = state.lang === "zh" ? p.nameZh : p.nameEn;
            const pDesc = state.lang === "zh" ? p.descZh : p.descEn;
            const isAct = (ai.provider || "magpie") === p.id;
            const iconName = p.id === "magpie" ? "waypoints" : p.id === "ollama" ? "terminal" : "cpu";
            return `
              <button type="button" class="nnw-llm-card${isAct ? " is-active" : ""}" data-select-ai-preset="${escapeHtml(p.id)}">
                <span class="nnw-llm-card-name">${lucide(iconName, 13)}<span>${escapeHtml(pName)}</span></span>
                <span class="nnw-llm-card-sub">${escapeHtml(pDesc)}</span>
              </button>
            `;
          })
          .join("");

        const mpProbe = state.magpieProbe;
        let magpieBannerHtml = "";
        if (mpProbe && mpProbe.detected) {
          magpieBannerHtml = `
            <div class="nnw-wx-status-bar" style="border-color:var(--color-positive, #52d18e);">
              <span class="nnw-toolbar-group" style="color:var(--color-positive, #52d18e);font-weight:600;">
                ${lucide("waypoints", 14)}
                <span>${escapeHtml(dict.magpieConnected(mpProbe.gatewayOrigin))}</span>
              </span>
              <button type="button" class="nnw-btn" style="height:26px;" data-action="detect-magpie">${lucide("refresh-cw", 12)}<span>${escapeHtml(dict.detectMagpieBtn)}</span></button>
            </div>
          `;
        } else {
          magpieBannerHtml = `
            <div class="nnw-wx-status-bar">
              <span style="color:var(--color-text-base);">${escapeHtml(mpProbe ? dict.magpieNotFound : dict.setAiPresetDesc)}</span>
              <button type="button" class="nnw-btn nnw-btn-primary" style="height:26px;" data-action="detect-magpie">${lucide("waypoints", 12)}<span>${escapeHtml(dict.detectMagpieBtn)}</span></button>
            </div>
          `;
        }

        const magpieModels = (mpProbe && Array.isArray(mpProbe.models)) ? mpProbe.models : [];
        const modelDatalist = magpieModels.length
          ? `<datalist id="nnw-ai-models-list">${magpieModels.map((mId) => `<option value="${escapeHtml(mId)}"></option>`).join("")}</datalist>`
          : "";
        const usage = ai.usage || { todayTokensIn: 0, todayTokensOut: 0, cacheHits: 0 };

        mainHtml = `
          ${modelDatalist}
          <form id="nnw-set-ai-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="nnw-set-card">
              <div class="nnw-set-card-head">
                <div>
                  <div class="nnw-set-title">${escapeHtml(dict.setAiPresetTitle)}</div>
                  <div class="nnw-set-desc">${escapeHtml(dict.usageSummaryText(usage.todayTokensIn || 0, usage.todayTokensOut || 0, usage.cacheHits || 0))}</div>
                </div>
                ${ai.apiKeyPreview ? `<span class="nnw-wx-pill is-ok">Key: ${escapeHtml(ai.apiKeyPreview)}</span>` : ""}
              </div>

              ${magpieBannerHtml}
              <div class="nnw-llm-grid">${presetCardsHtml}</div>

              <div class="nnw-set-grid-2">
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-baseurl">${escapeHtml(dict.labelAiBaseUrl)}</label>
                  <input type="url" id="nnw-ai-baseurl" class="nnw-input" value="${escapeHtml(ai.baseUrl || "")}" placeholder="https://api.deepseek.com/v1" />
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-apikey">${escapeHtml(dict.labelAiKey)}</label>
                  <input type="password" id="nnw-ai-apikey" class="nnw-input" placeholder="${escapeHtml(ai.apiKeyPreview || "sk-... / magpie")}" />
                </div>
              </div>

              <div class="nnw-set-grid-2">
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-model">${escapeHtml(dict.labelAiModel)}</label>
                  <input type="text" id="nnw-ai-model" class="nnw-input" list="nnw-ai-models-list" value="${escapeHtml(ai.model || "")}" placeholder="deepseek-chat / gpt-4.1-mini" />
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-fastmodel">${escapeHtml(dict.labelAiFastModel)}</label>
                  <input type="text" id="nnw-ai-fastmodel" class="nnw-input" list="nnw-ai-models-list" value="${escapeHtml(ai.fastModel || "")}" placeholder="Optional fast/free model" />
                </div>
              </div>

              <div class="nnw-set-grid-2">
                <div class="nnw-field">
                  <label class="nnw-label" id="nnw-ai-maxchars-label" for="nnw-ai-maxchars">${escapeHtml(dict.labelAiMaxChars(ai.maxInputChars || 3600))}</label>
                  <input type="range" id="nnw-ai-maxchars" min="1500" max="12000" step="300" value="${escapeHtml(ai.maxInputChars || 3600)}" style="accent-color:var(--color-primary);" />
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-lang">${escapeHtml(dict.labelAiTargetLang)}</label>
                  <select id="nnw-ai-lang" class="nnw-select">
                    <option value="zh-CN" ${(ai.targetLang || "zh-CN") === "zh-CN" ? "selected" : ""}>简体中文 (zh-CN)</option>
                    <option value="zh-TW" ${ai.targetLang === "zh-TW" ? "selected" : ""}>繁體中文 (zh-TW)</option>
                    <option value="en" ${ai.targetLang === "en" ? "selected" : ""}>English (en)</option>
                    <option value="ja" ${ai.targetLang === "ja" ? "selected" : ""}>日本語 (ja)</option>
                  </select>
                </div>
              </div>

              <label class="nnw-checkbox-label">
                <input type="checkbox" id="nnw-ai-magpie-auto" ${ai.magpieAutoTakeover !== false ? "checked" : ""} />
                <span>${escapeHtml(dict.labelMagpieAuto)}</span>
              </label>

              ${state.aiTestStatus ? `<div class="nnw-batch-summary" style="border-color:var(--color-primary);">${escapeHtml(state.aiTestStatus)}</div>` : ""}

              <div class="nnw-color-row">
                <button type="submit" class="nnw-btn-solid">${escapeHtml(dict.saveAiCfgBtn)}</button>
                <button type="button" class="nnw-btn-outline" data-action="test-ai-conn" ${state.aiTesting ? "disabled" : ""}>
                  ${escapeHtml(state.aiTesting ? dict.testingAiBtn : dict.testAiConnBtn)}
                </button>
              </div>
            </div>

            <div class="nnw-set-card">
              <div>
                <div class="nnw-set-title">${escapeHtml(dict.setAiFilterCardTitle)}</div>
                <div class="nnw-set-desc">${escapeHtml(dict.setAiFilterCardDesc)}</div>
              </div>
              <label class="nnw-checkbox-label">
                <input type="checkbox" id="nnw-ai-filter-enable" ${ai.filterEnabled ? "checked" : ""} />
                <span>${escapeHtml(dict.labelAiFilterEnable)}</span>
              </label>
              <div class="nnw-field">
                <label class="nnw-label" for="nnw-ai-filter-prompt">${escapeHtml(dict.labelAiFilterPrompt)}</label>
                <textarea id="nnw-ai-filter-prompt" class="nnw-textarea" style="min-height:66px;">${escapeHtml(ai.filterPrompt || "")}</textarea>
              </div>
              <div class="nnw-set-grid-2">
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-block-kws">${escapeHtml(dict.labelBlockKws)}</label>
                  <input type="text" id="nnw-ai-block-kws" class="nnw-input" value="${escapeHtml(ai.blockKeywords || "")}" placeholder="抽奖, 限时特惠, 广告" />
                </div>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-ai-boost-kws">${escapeHtml(dict.labelBoostKws)}</label>
                  <input type="text" id="nnw-ai-boost-kws" class="nnw-input" value="${escapeHtml(ai.boostKeywords || "")}" placeholder="Rust, 架构, Paper" />
                </div>
              </div>
              <div class="nnw-color-row">
                <button type="submit" class="nnw-btn-solid">${escapeHtml(dict.saveAiCfgBtn)}</button>
              </div>
            </div>
          </form>
        `;
      } else {
        const lic = state.license || {};
        const isDeskEdition = isDesktopHost || lic.edition === "desktop";
        const upd = state.updateCache || {};
        const prefs = state.updatePrefs || { autoCheck: true, githubProxy: "" };
        const updAvail = hasAvailableUpdate();
        const lastChkText = upd.lastCheckedAt
          ? dict.updLastChecked(formatFullTime(upd.lastCheckedAt))
          : dict.updNeverChecked;

        let updStatusBannerHtml = "";
        if (updAvail) {
          const safeRelUrl = resolveSafeUrl(upd.releaseUrl, "", false) || GITHUB_RELEASES_URL;
          const pubDateTxt = upd.publishedAt ? upd.publishedAt.slice(0, 10) : "";
          const notesHtml = upd.releaseNotes
            ? `<div class="nnw-update-notes">${escapeHtml(upd.releaseNotes)}</div>`
            : "";

          let actionAreaHtml = "";
          if (isDeskEdition) {
            const matched = matchDesktopUpdateAssets(
              upd.assets || [],
              hostPlatform === "web" ? "macos" : hostPlatform,
              macArchHint
            );
            const dlBtnsHtml = matched
              .map((mItem) => {
                const mb = mItem.asset.size > 0 ? (mItem.asset.size / (1024 * 1024)).toFixed(1) : "";
                const dlUrl = buildProxiedGithubAssetUrl(mItem.asset.url, prefs.githubProxy);
                const btnCls = mItem.primary ? "nnw-btn-solid" : "nnw-btn-outline";
                return `<a class="${btnCls}" href="${escapeHtml(dlUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:calc(30px + var(--nnw-ui-delta));font-size:var(--nnw-fs-md);gap:5px;text-decoration:none;">
                  ${lucide("download", 13)}
                  <span>${escapeHtml(dict.updDownloadAssetBtn(mItem.label, mb))}</span>
                </a>`;
              })
              .join("");

            actionAreaHtml = `
              <div class="nnw-color-row">
                ${dlBtnsHtml}
                <a class="nnw-btn-outline" href="${escapeHtml(safeRelUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:calc(30px + var(--nnw-ui-delta));font-size:var(--nnw-fs-md);gap:5px;">
                  <span>${escapeHtml(dict.updOpenReleaseBtn)}</span>
                  ${lucide("external-link", 12)}
                </a>
              </div>
            `;
          } else {
            actionAreaHtml = `
              <div style="font-size:var(--nnw-fs-sm);color:var(--color-text-base);">${escapeHtml(dict.updDockerHint)}</div>
              <div class="nnw-code-copy-row">
                <code>${escapeHtml(DOCKER_UPGRADE_CMD)}</code>
                <button type="button" class="nnw-btn-outline" style="min-height:calc(27px + var(--nnw-ui-delta));padding:0 10px;font-size:var(--nnw-fs-sm);gap:4px;" data-action="copy-docker-upgrade">
                  ${lucide("copy", 12)}
                  <span>${escapeHtml(dict.updCopyDockerBtn)}</span>
                </button>
              </div>
              <div class="nnw-color-row">
                <a class="nnw-btn-outline" href="${escapeHtml(safeRelUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:calc(29px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);gap:5px;">
                  <span>${escapeHtml(dict.updOpenReleaseBtn)}</span>
                  ${lucide("external-link", 12)}
                </a>
              </div>
            `;
          }

          updStatusBannerHtml = `
            <div class="nnw-update-banner">
              <div class="nnw-update-banner-head">
                <span class="nnw-update-new-title">
                  ${lucide("package", 14)}
                  <span>${escapeHtml(dict.updNewBadge(upd.latestVersion))}</span>
                </span>
                ${pubDateTxt ? `<span style="font-size:var(--nnw-fs-xs);color:var(--color-text-subdue);font-family:var(--nnw-font-mono);">${escapeHtml(pubDateTxt)}</span>` : ""}
              </div>
              ${notesHtml}
              ${actionAreaHtml}
            </div>
          `;
        } else if (state.updateError) {
          updStatusBannerHtml = `<div class="nnw-alert">${escapeHtml(state.updateError)}</div>`;
        } else if (upd.lastCheckedAt) {
          updStatusBannerHtml = `
            <div style="display:flex;align-items:center;gap:6px;font-size:var(--nnw-fs-md);color:var(--color-positive);">
              ${lucide("circle-check", 14)}
              <span>${escapeHtml(dict.updUpToDate)} (v${escapeHtml(APP_VERSION)})</span>
            </div>
          `;
        }

        mainHtml = `
          <div class="nnw-set-card">
            <div class="nnw-set-card-head">
              <div>
                <div class="nnw-set-title" style="display:flex;align-items:center;gap:8px;">
                  <span>${escapeHtml(dict.updCardTitle)}</span>
                  <span class="nnw-ai-meta-pill">v${escapeHtml(APP_VERSION)}</span>
                </div>
                <div class="nnw-set-desc">${escapeHtml(dict.updCardDesc)}</div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0;">
                <button type="button" class="nnw-btn-outline" style="min-height:calc(30px + var(--nnw-ui-delta));font-size:var(--nnw-fs-md);gap:5px;" data-action="check-updates" ${state.updateChecking ? "disabled" : ""}>
                  <span class="${state.updateChecking ? "nnw-spin" : ""}" style="display:inline-flex;">${lucide("refresh-cw", 12)}</span>
                  <span>${escapeHtml(state.updateChecking ? dict.updCheckingBtn : dict.updCheckBtn)}</span>
                </button>
                <span style="font-size:var(--nnw-fs-2xs);color:var(--color-text-subdue);">${escapeHtml(lastChkText)}</span>
              </div>
            </div>

            ${updStatusBannerHtml}

            <div style="padding-top:10px;border-top:1px solid var(--color-separator);display:flex;flex-direction:column;gap:12px;">
              <label class="nnw-checkbox-label">
                <input type="checkbox" id="nnw-upd-autocheck" ${prefs.autoCheck !== false ? "checked" : ""} />
                <span>${escapeHtml(dict.updAutoCheckLabel)}</span>
              </label>

              <div class="nnw-field">
                <label class="nnw-label" for="nnw-upd-proxy">${escapeHtml(dict.updProxyLabel)}</label>
                <div class="nnw-input-row">
                  <input type="url" id="nnw-upd-proxy" class="nnw-input" value="${escapeHtml(prefs.githubProxy || "")}" placeholder="${escapeHtml(dict.updProxyPlaceholder)}" />
                  <button type="button" class="nnw-btn-outline" data-action="save-update-proxy">${escapeHtml(dict.saveBtn || "Save")}</button>
                </div>
              </div>
            </div>
          </div>

          <div class="nnw-set-card">
            <div class="nnw-set-title">${escapeHtml(dict.setShortcutsTitle)}</div>
            <div class="nnw-shortcuts" style="justify-content:flex-start;max-width:none;">
              <span><kbd class="nnw-kbd">j</kbd>/<kbd class="nnw-kbd">k</kbd> ${escapeHtml(dict.scPrevNext)}</span>
              <span><kbd class="nnw-kbd">m</kbd> ${escapeHtml(dict.scRead)}</span>
              <span><kbd class="nnw-kbd">s</kbd> ${escapeHtml(dict.scStar)}</span>
              <span><kbd class="nnw-kbd">e</kbd> ${escapeHtml(dict.scExtract)}</span>
              <span><kbd class="nnw-kbd">a</kbd> ${escapeHtml(dict.aiSumBtn)}</span>
              <span><kbd class="nnw-kbd">t</kbd> ${escapeHtml(dict.aiTransBtn)}</span>
              <span><kbd class="nnw-kbd">b</kbd> ${escapeHtml(dict.notesDrawerBtn)}</span>
              <span><kbd class="nnw-kbd">v</kbd> ${escapeHtml(dict.scOpen)}</span>
              <span><kbd class="nnw-kbd">r</kbd> ${escapeHtml(dict.scSync)}</span>
              <span><kbd class="nnw-kbd">,</kbd> ${escapeHtml(dict.scSettings)}</span>
            </div>
            ${
              lic.edition === "desktop" || lic.serial
                ? `<div class="nnw-color-row" style="padding-top:8px;border-top:1px solid var(--color-separator);">
                     <button type="button" class="nnw-btn-solid" data-action="open-pro-modal">${escapeHtml(
                       lic.isPro ? dict.proBadgeActive : dict.modalProTitle
                     )}</button>
                   </div>`
                : ""
            }
          </div>
        `;
      }

      elSettingsPage.innerHTML = `
        <div class="nnw-settings-topbar" data-tauri-drag-region>
          <div class="nnw-toolbar-group" data-tauri-drag-region>
            <button type="button" class="nnw-btn-outline" data-action="close-settings" style="min-height:calc(30px + var(--nnw-ui-delta));display:inline-flex;align-items:center;gap:5px;">
              ${lucide("arrow-left", 13)}
              <span>${escapeHtml(dict.backToReaderBtn)}</span>
            </button>
            <span class="nnw-toolbar-title" style="margin-left:6px;display:inline-flex;align-items:center;gap:6px;" data-tauri-drag-region>
              ${lucide("settings", 15)}
              <span data-tauri-drag-region>${escapeHtml(dict.settingsTitle)}</span>
            </span>
          </div>
          <div class="nnw-toolbar-group">
            <button type="button" class="nnw-btn-outline" data-action="reset-ui-settings" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);">${escapeHtml(dict.resetDefaultsBtn)}</button>
            ${renderLangButtonHtml("")}
            ${renderWinControlsHtml()}
          </div>
        </div>
        <div class="nnw-settings-layout">
          <nav class="nnw-settings-nav">
            <button type="button" class="nnw-settings-nav-btn${tab === "appearance" ? " is-active" : ""}" data-settings-tab="appearance">${lucide("palette", 14)}<span>${escapeHtml(dict.setNavAppearance)}</span></button>
            <button type="button" class="nnw-settings-nav-btn${tab === "typography" ? " is-active" : ""}" data-settings-tab="typography">${lucide("type", 14)}<span>${escapeHtml(dict.setNavTypography)}</span></button>
            <button type="button" class="nnw-settings-nav-btn${tab === "ai" ? " is-active" : ""}" data-settings-tab="ai">${lucide("cpu", 14)}<span>${escapeHtml(dict.setNavAi)}</span></button>
            <button type="button" class="nnw-settings-nav-btn${tab === "wechat" ? " is-active" : ""}" data-settings-tab="wechat">${lucide("message-square", 14)}<span>${escapeHtml(dict.setNavWechat)}</span></button>
            <button type="button" class="nnw-settings-nav-btn${tab === "feeds" ? " is-active" : ""}" data-settings-tab="feeds">${lucide("rss", 14)}<span>${escapeHtml(dict.setNavFeeds)}</span></button>
            <button type="button" class="nnw-settings-nav-btn${tab === "about" ? " is-active" : ""}" data-settings-tab="about">
              ${lucide("package", 14)}
              <span style="flex:1;">${escapeHtml(dict.setNavAbout)}</span>
              ${hasAvailableUpdate() ? `<span class="nnw-update-nav-pill">v${escapeHtml(state.updateCache.latestVersion)}</span>` : ""}
            </button>
          </nav>
          <div class="nnw-settings-main">
            <div class="nnw-settings-inner">${mainHtml}</div>
          </div>
        </div>
      `;
    }

    function openSettingsPage(tabName) {
      state.activeView = "settings";
      if (tabName) state.settingsTab = tabName;
      renderSettingsPage();
    }

    function closeSettingsPage() {
      state.activeView = "reader";
      renderSettingsPage();
      renderAll();
    }

    function renderAll() {
      renderSidebar();
      renderEntryList();
      renderDetail();
      renderSettingsPage();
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
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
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
                    ${lucide(categoryIconName(pk.id), 15)}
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
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              <div class="nnw-tab-strip">
                <button type="button" class="nnw-tab-btn" data-action="open-rankings-modal">${escapeHtml(dict.tabRankings)}</button>
                <button type="button" class="nnw-tab-btn is-active">${escapeHtml(dict.tabCuratedPacks)}</button>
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

      if (m.type === "rankings") {
        const subUrlSet = new Set(state.feeds.map((f) => f.url));
        const catsHtml = (m.categories || [])
          .map((c) => {
            const cname = state.lang === "zh" ? c.nameZh : c.nameEn;
            const isAct = !m.query && m.category === c.id;
            return `<button type="button" class="nnw-rank-chip${isAct ? " is-active" : ""}" data-rank-cat="${escapeHtml(c.id)}">${lucide(categoryIconName(c.id), 13)}<span>${escapeHtml(cname)}</span></button>`;
          })
          .join("");

        const selUrls = m.selectedUrls || new Set();
        const catOpts = state.categories
          .map(
            (c) =>
              `<option value="${escapeHtml(c.slug)}" ${c.slug === m.targetCategorySlug ? "selected" : ""}>${escapeHtml(c.name)} (/${escapeHtml(c.slug)})</option>`
          )
          .join("");

        let listHtml = "";
        if (m.loading) {
          listHtml = `<div style="padding:36px;text-align:center;color:var(--color-text-subdue);">${escapeHtml(dict.rankLoading)}</div>`;
        } else if (!(m.items && m.items.length)) {
          listHtml = `<div style="padding:36px;text-align:center;color:var(--color-text-subdue);">${escapeHtml(dict.noFeedsMatchFilter)}</div>`;
        } else {
          listHtml = m.items
            .map((it) => {
              const rankCls = it.rank <= 3 ? ` is-top-${it.rank}` : "";
              const isSubbed = Boolean(it.isSubscribed || subUrlSet.has(it.url));
              const isChecked = selUrls.has(it.url) && !isSubbed;
              const fav = faviconUrlOf(it.domain);
              const favImg = fav
                ? `<img src="${escapeHtml(fav)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
                : "";
              const safeSite = resolveSafeUrl(it.siteUrl || it.url, "", false) || "#";
              const subsLabel = it.subscribers > 0 ? dict.rankSubsFmt(it.subscribers) : "";
              const velLabel = it.velocity > 0 ? dict.rankVelFmt(it.velocity) : "";

              return `
                <div class="nnw-rank-row">
                  <input type="checkbox" data-rank-check="${escapeHtml(it.url)}" ${isChecked ? "checked" : ""} ${isSubbed || m.saving ? "disabled" : ""} />
                  <span class="nnw-rank-num${rankCls}">${it.rank}</span>
                  <span class="nnw-feed-icon" style="width:24px;height:24px;border-radius:6px;">
                    <span>${escapeHtml(monogramOf(it.title))}</span>
                    ${favImg}
                  </span>
                  <div class="nnw-rank-info">
                    <div class="nnw-rank-title-line">
                      <a class="nnw-rank-title" href="${escapeHtml(safeSite)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.title)}</a>
                      ${subsLabel ? `<span class="nnw-rank-subs-pill">${lucide("trending-up", 11)} ${escapeHtml(subsLabel)}</span>` : ""}
                      ${velLabel ? `<span class="nnw-rank-vel">${escapeHtml(velLabel)}</span>` : ""}
                    </div>
                    ${it.desc ? `<div class="nnw-rank-desc">${escapeHtml(it.desc)}</div>` : `<div class="nnw-batch-url-cell">${escapeHtml(it.url)}</div>`}
                  </div>
                  ${
                    isSubbed
                      ? `<button type="button" class="nnw-btn-outline" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);" disabled>${escapeHtml(dict.rankSubbedBtn)}</button>`
                      : `<button type="button" class="nnw-btn-solid" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);padding:0 11px;" data-rank-sub-url="${escapeHtml(it.url)}" data-rank-sub-title="${escapeHtml(it.title)}" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.rankSubBtn)}</button>`
                  }
                </div>
              `;
            })
            .join("");
        }

        const selCount = Array.from(selUrls).filter((u) => !subUrlSet.has(u)).length;
        const badgeSource = m.source === "live" ? dict.rankLiveBadge : dict.rankCuratedBadge;

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal nnw-modal-xl" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalRankingsTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              <div class="nnw-tab-strip">
                <button type="button" class="nnw-tab-btn is-active">${escapeHtml(dict.tabRankings)}</button>
                <button type="button" class="nnw-tab-btn" data-action="open-packs-modal">${escapeHtml(dict.tabCuratedPacks)}</button>
              </div>
              <div class="nnw-modal-body">
                <div class="nnw-input-row" style="justify-content:space-between;flex-wrap:wrap;">
                  <span class="nnw-modal-hint">${escapeHtml(dict.rankingsHint)}</span>
                  <span class="nnw-cat-slug">${escapeHtml(badgeSource)}</span>
                </div>
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div class="nnw-rank-cats">${catsHtml}</div>
                <form id="nnw-rank-search-form" class="nnw-input-row">
                  <input type="text" id="nnw-rank-q" class="nnw-input" placeholder="${escapeHtml(dict.rankSearchPlaceholder)}" value="${escapeHtml(m.query || "")}" />
                  <button type="submit" class="nnw-btn-solid" ${m.loading ? "disabled" : ""}>${escapeHtml(dict.rankSearchBtn)}</button>
                  ${
                    m.query
                      ? `<button type="button" class="nnw-btn-outline" data-action="rank-clear-query">${escapeHtml(dict.rankClearBtn)}</button>`
                      : `<button type="button" class="nnw-btn-outline" data-action="rank-refresh-live" ${m.loading ? "disabled" : ""}>${escapeHtml(dict.rankLiveTopicBtn)}</button>`
                  }
                </form>
                <div class="nnw-rank-list">${listHtml}</div>
              </div>
              <div class="nnw-modal-footer">
                <div class="nnw-input-row">
                  <span style="font-size:var(--nnw-fs-sm);color:var(--color-text-subdue);white-space:nowrap;">${escapeHtml(dict.rankTargetCatLabel)}</span>
                  <select id="nnw-rank-target-cat" class="nnw-select" style="width:185px;min-height:calc(30px + var(--nnw-ui-delta));">${catOpts}</select>
                </div>
                <div class="nnw-modal-footer-right">
                  ${
                    selCount > 0
                      ? `<button type="button" class="nnw-btn-solid" data-action="rank-batch-subscribe" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.rankBatchSubBtn(selCount))}</button>`
                      : ""
                  }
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
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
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
        const modeStrip = !isEdit
          ? `<div class="nnw-tab-strip">
               <button type="button" class="nnw-tab-btn is-active">${escapeHtml(dict.tabSingleAdd)}</button>
               <button type="button" class="nnw-tab-btn" data-action="open-wechat-modal">${escapeHtml(dict.tabWechatAdd)}</button>
               <button type="button" class="nnw-tab-btn" data-action="open-batch-import">${escapeHtml(dict.tabBatchImport)}</button>
             </div>`
          : "";

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(isEdit ? dict.modalEditFeedTitle : dict.modalAddFeedTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              ${modeStrip}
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
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              <div class="nnw-modal-body">
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <div style="font-size:var(--nnw-fs-lg);font-weight:600;color:var(--color-text-highlight);">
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
                    <button type="button" class="nnw-btn" data-cat-move="${escapeHtml(cat.slug)}" data-dir="up" ${idx === 0 || m.saving ? "disabled" : ""} title="${escapeHtml(dict.moveUpTip)}">${lucide("arrow-up", 13)}</button>
                    <button type="button" class="nnw-btn" data-cat-move="${escapeHtml(cat.slug)}" data-dir="down" ${idx === totalCats - 1 || m.saving ? "disabled" : ""} title="${escapeHtml(dict.moveDownTip)}">${lucide("arrow-down", 13)}</button>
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
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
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
                    <button type="button" class="nnw-btn-outline" data-action="export-opml" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.exportOpmlBtn)}</button>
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
        return;
      }

      if (m.type === "batch") {
        const tab = m.tab || "manage";
        let bodyHtml = "";
        let footerLeftHtml = `<span></span>`;
        let footerRightHtml = `<button type="button" class="nnw-btn-outline" data-action="close-modal" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.doneBtn)}</button>`;

        if (tab === "import") {
          const catOpts = [
            `<option value="__auto__" ${m.categorySlug === "__auto__" ? "selected" : ""}>${escapeHtml(dict.batchCatAutoOpt)}</option>`,
            ...state.categories.map(
              (c) =>
                `<option value="${escapeHtml(c.slug)}" ${c.slug === m.categorySlug ? "selected" : ""}>${escapeHtml(c.name)} (/${escapeHtml(c.slug)})</option>`
            ),
            `<option value="__new__" ${m.categorySlug === "__new__" ? "selected" : ""}>${escapeHtml(dict.batchCatNewOpt)}</option>`,
          ].join("");

          let resultHtml = "";
          if (m.importResult) {
            const r = m.importResult;
            const failedRows = (r.failed || [])
              .map(
                (f) =>
                  `<div style="font-size:var(--nnw-fs-xs);color:var(--color-negative);word-break:break-all;">• ${escapeHtml(f.url)} — ${escapeHtml(f.error)}</div>`
              )
              .join("");
            resultHtml = `
              <div class="nnw-batch-summary">
                <div style="font-weight:600;">${escapeHtml(dict.batchImportDoneSummary(r.added || 0, r.skipped || 0, r.failedCount || 0))}</div>
                ${failedRows}
              </div>
            `;
          }

          bodyHtml = `
            <form id="nnw-batch-import-form" class="nnw-modal-body">
              <div class="nnw-modal-hint">${escapeHtml(dict.batchImportHint)}</div>
              ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
              ${resultHtml}
              <div class="nnw-field">
                <div class="nnw-input-row" style="justify-content:space-between;">
                  <label class="nnw-label" for="nnw-batch-import-text">${escapeHtml(dict.tabBatchImport)}</label>
                  <button type="button" class="nnw-btn-outline" data-action="load-batch-file" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);display:inline-flex;align-items:center;gap:5px;" ${m.saving ? "disabled" : ""}>
                    ${lucide("folder-open", 13)}
                    <span>${escapeHtml(dict.loadFromFileBtn)}</span>
                  </button>
                </div>
                <textarea id="nnw-batch-import-text" class="nnw-textarea" placeholder="${escapeHtml(dict.batchImportPlaceholder)}">${escapeHtml(m.importText || "")}</textarea>
              </div>
              <div class="nnw-set-grid-2">
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-batch-import-cat">${escapeHtml(dict.labelFeedCat)}</label>
                  <select id="nnw-batch-import-cat" class="nnw-select">${catOpts}</select>
                </div>
                ${
                  m.categorySlug === "__new__"
                    ? `<div class="nnw-field">
                         <label class="nnw-label" for="nnw-batch-new-cat">${escapeHtml(dict.addCatLabel)}</label>
                         <input type="text" id="nnw-batch-new-cat" class="nnw-input" required placeholder="${escapeHtml(dict.batchNewCatPlaceholder)}" value="${escapeHtml(m.newCategoryName || "")}" />
                       </div>`
                    : ""
                }
              </div>
              <label class="nnw-checkbox-label">
                <input type="checkbox" id="nnw-batch-fetch-titles" ${m.fetchTitles !== false ? "checked" : ""} />
                <span>${escapeHtml(dict.batchFetchTitlesLabel)}</span>
              </label>
            </form>
          `;
          footerRightHtml = `
            <button type="button" class="nnw-btn-outline" data-action="close-modal" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
            <button type="submit" form="nnw-batch-import-form" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>
              ${escapeHtml(m.saving ? dict.importingBtn : dict.startBatchImportBtn)}
            </button>
          `;
        } else {
          const errTotal = state.feeds.filter((f) => Boolean(f.lastError)).length;
          const filtered = getFilteredBatchFeeds(m);
          const selSet = m.selectedIds || new Set();
          const selCount = Array.from(selSet).filter((id) => state.feeds.some((f) => f.id === id)).length;
          const allFilteredSelected = filtered.length > 0 && filtered.every((f) => selSet.has(f.id));
          const dirtyCount = countDirtyInlineDrafts(m);

          const catFilterOpts = [
            `<option value="" ${!m.filterCat ? "selected" : ""}>${escapeHtml(dict.batchAllCatsOpt)}</option>`,
            ...state.categories.map(
              (c) =>
                `<option value="${escapeHtml(c.slug)}" ${m.filterCat === c.slug ? "selected" : ""}>${escapeHtml(c.name)}</option>`
            ),
          ].join("");

          let actionSubPanel = "";
          if (m.actionPanel === "move" && selCount > 0) {
            const moveCatOpts = [
              ...state.categories.map(
                (c) =>
                  `<option value="${escapeHtml(c.slug)}" ${m.moveCatSlug === c.slug ? "selected" : ""}>${escapeHtml(c.name)} (/${escapeHtml(c.slug)})</option>`
              ),
              `<option value="__new__" ${m.moveCatSlug === "__new__" ? "selected" : ""}>${escapeHtml(dict.batchCatNewOpt)}</option>`,
            ].join("");
            actionSubPanel = `
              <form id="nnw-batch-move-form" class="nnw-batch-action-panel">
                <div class="nnw-label">${escapeHtml(dict.batchMovePrompt(selCount))}</div>
                <div class="nnw-input-row">
                  <select id="nnw-batch-move-cat" class="nnw-select" style="flex:1;">${moveCatOpts}</select>
                  ${
                    m.moveCatSlug === "__new__"
                      ? `<input type="text" id="nnw-batch-move-newcat" class="nnw-input" required placeholder="${escapeHtml(dict.batchNewCatPlaceholder)}" value="${escapeHtml(m.moveNewCatName || "")}" style="flex:1;" />`
                      : ""
                  }
                  <button type="submit" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.applyMoveBtn)}</button>
                  <button type="button" class="nnw-btn-outline" data-action="batch-cancel-panel" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                </div>
              </form>
            `;
          } else if (m.actionPanel === "replace" && selCount > 0) {
            actionSubPanel = `
              <form id="nnw-batch-replace-form" class="nnw-batch-action-panel">
                <div class="nnw-label">${escapeHtml(dict.batchReplacePrompt(selCount))}</div>
                <div class="nnw-set-grid-2">
                  <select id="nnw-batch-rep-target" class="nnw-select">
                    <option value="url" ${m.replaceTarget === "url" ? "selected" : ""}>${escapeHtml(dict.replaceScopeUrl)}</option>
                    <option value="title" ${m.replaceTarget === "title" ? "selected" : ""}>${escapeHtml(dict.replaceScopeTitle)}</option>
                    <option value="both" ${m.replaceTarget === "both" ? "selected" : ""}>${escapeHtml(dict.replaceScopeBoth)}</option>
                  </select>
                  <input type="text" id="nnw-batch-prefix" class="nnw-input" placeholder="${escapeHtml(dict.prefixPlaceholder)}" value="${escapeHtml(m.titlePrefix || "")}" />
                </div>
                <div class="nnw-input-row">
                  <input type="text" id="nnw-batch-find" class="nnw-input" placeholder="${escapeHtml(dict.findPlaceholder)}" value="${escapeHtml(m.findText || "")}" />
                  <input type="text" id="nnw-batch-replace" class="nnw-input" placeholder="${escapeHtml(dict.replacePlaceholder)}" value="${escapeHtml(m.replaceText || "")}" />
                  <button type="submit" class="nnw-btn-solid" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.applyReplaceBtn)}</button>
                  <button type="button" class="nnw-btn-outline" data-action="batch-cancel-panel" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                </div>
              </form>
            `;
          } else if (m.actionPanel === "confirm-delete" && selCount > 0) {
            actionSubPanel = `
              <div class="nnw-batch-action-panel" style="border-color:var(--color-negative);">
                <div style="font-weight:600;color:var(--color-text-highlight);">${escapeHtml(dict.batchDeleteConfirmPrompt(selCount))}</div>
                <div class="nnw-input-row" style="justify-content:flex-end;">
                  <button type="button" class="nnw-btn-outline" data-action="batch-cancel-panel" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
                  <button type="button" class="nnw-btn-danger" data-action="confirm-batch-delete" ${m.saving ? "disabled" : ""}>
                    ${escapeHtml(m.saving ? dict.deletingBtn : dict.confirmBatchDeleteBtn(selCount))}
                  </button>
                </div>
              </div>
            `;
          }

          const rowsHtml = renderBatchTableRowsHtml(filtered, m, dict);

          bodyHtml = `
            <div class="nnw-modal-body">
              ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
              <div class="nnw-batch-toolbar">
                <div class="nnw-batch-filters">
                  <input type="text" id="nnw-batch-search" class="nnw-input" style="max-width:230px;height:30px;" placeholder="${escapeHtml(dict.batchSearchPlaceholder)}" value="${escapeHtml(m.filterQuery || "")}" />
                  <select id="nnw-batch-filter-cat" class="nnw-select" style="width:150px;height:30px;">${catFilterOpts}</select>
                  <select id="nnw-batch-filter-status" class="nnw-select" style="width:165px;height:30px;">
                    <option value="all" ${m.filterStatus !== "error" ? "selected" : ""}>${escapeHtml(dict.batchAllStatusOpt)}</option>
                    <option value="error" ${m.filterStatus === "error" ? "selected" : ""}>${escapeHtml(dict.batchErrOnlyOpt(errTotal))}</option>
                  </select>
                </div>
                <button type="button" class="nnw-btn${m.inlineEdit ? " is-active" : ""}" data-action="toggle-batch-inline" style="border-color:var(--color-widget-content-border);height:30px;">
                  ${lucide("pen-line", 13)}
                  <span>${escapeHtml(dict.batchInlineEditBtn)}</span>
                </button>
              </div>

              <div class="nnw-batch-selbar" id="nnw-batch-selbar">
                <div class="nnw-toolbar-group" style="flex-wrap:wrap;">
                  <label class="nnw-checkbox-label">
                    <input type="checkbox" data-action="batch-select-all" ${allFilteredSelected ? "checked" : ""} />
                    <span>${escapeHtml(dict.batchSelectAllLabel(filtered.length))}</span>
                  </label>
                  <button type="button" class="nnw-btn" data-action="batch-invert-sel">${escapeHtml(dict.batchInvertBtn)}</button>
                  <button type="button" class="nnw-btn" data-action="batch-clear-sel">${escapeHtml(dict.batchClearSelBtn)}</button>
                  <span class="nnw-badge">${escapeHtml(dict.batchSelectedStat(selCount))}</span>
                </div>
                <div class="nnw-toolbar-group" style="flex-wrap:wrap;">
                  <button type="button" class="nnw-btn-outline" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);" data-action="batch-open-panel" data-panel="move" ${selCount === 0 || m.saving ? "disabled" : ""}>${escapeHtml(dict.batchActMoveBtn)}</button>
                  <button type="button" class="nnw-btn-outline" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);" data-action="batch-open-panel" data-panel="replace" ${selCount === 0 || m.saving ? "disabled" : ""}>${escapeHtml(dict.batchActReplaceBtn)}</button>
                  <button type="button" class="nnw-btn-danger" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);" data-action="batch-open-panel" data-panel="confirm-delete" ${selCount === 0 || m.saving ? "disabled" : ""}>${escapeHtml(dict.batchActDeleteBtn(selCount))}</button>
                </div>
              </div>

              ${actionSubPanel}

              <div class="nnw-batch-table-wrap">
                <table class="nnw-batch-table">
                  <thead>
                    <tr>
                      <th style="width:34px;"></th>
                      <th>${escapeHtml(dict.colTitle)}</th>
                      <th>${escapeHtml(dict.colUrl)}</th>
                      <th style="width:140px;">${escapeHtml(dict.colCategory)}</th>
                      <th style="width:92px;">${escapeHtml(dict.colStats)}</th>
                    </tr>
                  </thead>
                  <tbody id="nnw-batch-tbody">${rowsHtml}</tbody>
                </table>
              </div>
            </div>
          `;

          if (m.inlineEdit && dirtyCount > 0) {
            footerLeftHtml = `<span style="font-size:var(--nnw-fs-sm);color:var(--color-primary);font-weight:600;">${escapeHtml(dict.saveInlineEditsBtn(dirtyCount))}</span>`;
            footerRightHtml = `
              <button type="button" class="nnw-btn-outline" data-action="close-modal" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.cancelBtn)}</button>
              <button type="button" class="nnw-btn-solid" data-action="save-batch-inline" ${m.saving ? "disabled" : ""}>
                ${escapeHtml(m.saving ? dict.savingBtn : dict.saveInlineEditsBtn(dirtyCount))}
              </button>
            `;
          }
        }

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal nnw-modal-xl" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalBatchTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              <div class="nnw-tab-strip">
                <button type="button" class="nnw-tab-btn${tab === "manage" ? " is-active" : ""}" data-action="switch-batch-tab" data-tab="manage">${escapeHtml(dict.tabBatchManage(state.feeds.length))}</button>
                <button type="button" class="nnw-tab-btn${tab === "import" ? " is-active" : ""}" data-action="switch-batch-tab" data-tab="import">${escapeHtml(dict.tabBatchImport)}</button>
              </div>
              ${bodyHtml}
              <div class="nnw-modal-footer">
                ${footerLeftHtml}
                <div class="nnw-modal-footer-right">${footerRightHtml}</div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (m.type === "wechat") {
        const wx = state.wechat || {};
        const mpOk = wx.hasMpAuth && wx.mpStatus !== "expired";
        const mpCls = mpOk ? "nnw-wx-pill is-ok" : wx.mpStatus === "expired" ? "nnw-wx-pill is-warn" : "nnw-wx-pill";
        const mpTxt = mpOk ? dict.wxStatusMpOk : wx.mpStatus === "expired" ? dict.wxStatusMpExp : dict.wxStatusMpOff;
        const subUrlSet = new Set(state.feeds.map((f) => f.url));

        const catOptions = state.categories
          .map(
            (c) =>
              `<option value="${escapeHtml(c.slug)}" ${c.slug === m.categorySlug ? "selected" : ""}>${escapeHtml(c.name)} (/${escapeHtml(c.slug)})</option>`
          )
          .join("");

        let resultsHtml = "";
        if (m.items && m.items.length) {
          resultsHtml = `<div class="nnw-rank-list" style="max-height:290px;">${m.items
            .map((it) => {
              const isSubbed = Boolean(it.isSubscribed || subUrlSet.has(it.url));
              const avSrc =
                it.avatar && isWechatCdnImage(it.avatar)
                  ? `${apiBase}/api/proxy/media?url=${encodeURIComponent(it.avatar)}`
                  : resolveSafeUrl(it.avatar || "", "", false);
              const avImg = avSrc ? `<img src="${escapeHtml(avSrc)}" alt="" loading="lazy" />` : "";
              const chTag = it.channel === "bridge" ? dict.wxChannelBridgeTag : dict.wxChannelMpTag;

              return `
                <div class="nnw-rank-row">
                  <span class="nnw-wx-avatar">
                    <span>${escapeHtml(monogramOf(it.title))}</span>
                    ${avImg}
                  </span>
                  <div class="nnw-rank-info">
                    <div class="nnw-rank-title-line">
                      <span class="nnw-rank-title">${escapeHtml(it.title)}</span>
                      <span class="nnw-cat-slug">${escapeHtml(chTag)}</span>
                      ${it.alias ? `<span class="nnw-rank-vel">@${escapeHtml(it.alias)}</span>` : ""}
                    </div>
                    ${it.signature ? `<div class="nnw-rank-desc">${escapeHtml(it.signature)}</div>` : ""}
                  </div>
                  ${
                    isSubbed
                      ? `<button type="button" class="nnw-btn-outline" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);" disabled>${escapeHtml(dict.rankSubbedBtn)}</button>`
                      : `<button type="button" class="nnw-btn-solid" style="min-height:calc(28px + var(--nnw-ui-delta));font-size:var(--nnw-fs-sm);padding:0 11px;" data-wx-sub-url="${escapeHtml(it.url)}" data-wx-sub-title="${escapeHtml(it.title)}" ${m.saving ? "disabled" : ""}>${escapeHtml(dict.rankSubBtn)}</button>`
                  }
                </div>
              `;
            })
            .join("")}</div>`;
        } else if (m.searched && !m.notice && !m.error) {
          resultsHtml = `<div style="padding:20px;text-align:center;color:var(--color-text-subdue);">${escapeHtml(dict.wxNoResults)}</div>`;
        }

        elModalHost.innerHTML = `
          <div class="nnw-modal-backdrop" data-modal-backdrop="1">
            <div class="nnw-modal nnw-modal-wide" role="dialog" aria-modal="true">
              <div class="nnw-modal-header">
                <span class="nnw-modal-title">${escapeHtml(dict.modalWechatTitle)}</span>
                <button type="button" class="nnw-modal-close" data-action="close-modal">${lucide("x", 15)}</button>
              </div>
              <div class="nnw-tab-strip">
                <button type="button" class="nnw-tab-btn" data-action="open-add-feed">${escapeHtml(dict.tabSingleAdd)}</button>
                <button type="button" class="nnw-tab-btn is-active">${escapeHtml(dict.tabWechatAdd)}</button>
                <button type="button" class="nnw-tab-btn" data-action="open-batch-import">${escapeHtml(dict.tabBatchImport)}</button>
              </div>
              <div class="nnw-modal-body">
                <div class="nnw-modal-hint">${escapeHtml(dict.wechatModalHint)}</div>
                <div class="nnw-wx-status-bar">
                  <div class="nnw-toolbar-group" style="flex-wrap:wrap;">
                    <span class="${mpCls}">${escapeHtml(mpTxt)}</span>
                    <span class="${wx.hasBridge ? "nnw-wx-pill is-ok" : "nnw-wx-pill"}">${escapeHtml(
                      wx.hasBridge ? dict.wxStatusBridgeOk : dict.wxStatusBridgeOff
                    )}</span>
                  </div>
                  <button type="button" class="nnw-btn-outline" style="min-height:calc(26px + var(--nnw-ui-delta));font-size:var(--nnw-fs-xs);" data-action="jump-wechat-settings">${escapeHtml(dict.wxConfigJumpBtn)}</button>
                </div>
                ${m.notice ? `<div class="nnw-batch-summary" style="border-color:var(--color-primary);">${escapeHtml(m.notice)}</div>` : ""}
                ${m.error ? `<div class="nnw-alert">${escapeHtml(m.error)}</div>` : ""}
                <form id="nnw-wx-search-form" class="nnw-input-row">
                  <input type="text" id="nnw-wx-query" class="nnw-input" required placeholder="${escapeHtml(dict.wxSearchPlaceholder)}" value="${escapeHtml(m.query || "")}" />
                  <button type="submit" class="nnw-btn-solid" ${m.searching ? "disabled" : ""}>
                    ${escapeHtml(m.searching ? dict.wxSearchingBtn : dict.wxSearchBtn)}
                  </button>
                  ${
                    wx.hasBridge
                      ? `<button type="button" class="nnw-btn-outline" data-action="wx-load-bridge-feeds" ${m.searching ? "disabled" : ""}>${escapeHtml(dict.wxLoadBridgeListBtn)}</button>`
                      : ""
                  }
                </form>
                <div class="nnw-field">
                  <label class="nnw-label" for="nnw-wx-cat">${escapeHtml(dict.labelFeedCat)}</label>
                  <select id="nnw-wx-cat" class="nnw-select">${catOptions}</select>
                </div>
                ${resultsHtml}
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
    }

    function getFilteredBatchFeeds(m) {
      const q = String(m.filterQuery || "").trim().toLowerCase();
      const cat = String(m.filterCat || "");
      const onlyErr = m.filterStatus === "error";
      return state.feeds.filter((fd) => {
        if (cat && fd.categorySlug !== cat) return false;
        if (onlyErr && !fd.lastError) return false;
        if (q) {
          const hay = `${fd.title} ${fd.url} ${fd.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function countDirtyInlineDrafts(m) {
      if (!m || !m.drafts) return 0;
      let cnt = 0;
      for (const fd of state.feeds) {
        const d = m.drafts[fd.id];
        if (!d) continue;
        if (d.title !== fd.title || d.url !== fd.url || d.categorySlug !== fd.categorySlug) {
          cnt += 1;
        }
      }
      return cnt;
    }

    function renderBatchTableRowsHtml(filtered, m, dict) {
      if (!filtered.length) {
        return `<tr><td colspan="5" style="padding:26px;text-align:center;color:var(--color-text-subdue);">${escapeHtml(dict.noFeedsMatchFilter)}</td></tr>`;
      }
      const selSet = m.selectedIds || new Set();
      return filtered
        .map((fd) => {
          const checked = selSet.has(fd.id);
          const errDot = fd.lastError
            ? `<span class="nnw-feed-err" style="display:inline-block;margin-right:5px;" title="${escapeHtml(dict.fetchErrTip(fd.lastError))}"></span>`
            : "";
          if (m.inlineEdit) {
            const draft = (m.drafts && m.drafts[fd.id]) || {
              title: fd.title,
              url: fd.url,
              categorySlug: fd.categorySlug,
            };
            const catOpts = state.categories
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.slug)}" ${c.slug === draft.categorySlug ? "selected" : ""}>${escapeHtml(c.name)}</option>`
              )
              .join("");
            return `
              <tr class="${checked ? "is-checked" : ""}" data-batch-row-id="${escapeHtml(fd.id)}">
                <td><input type="checkbox" data-batch-check="${escapeHtml(fd.id)}" ${checked ? "checked" : ""} /></td>
                <td><input type="text" class="nnw-batch-inline-input" data-inline-field="title" data-feed-id="${escapeHtml(fd.id)}" value="${escapeHtml(draft.title)}" /></td>
                <td><input type="text" class="nnw-batch-inline-input" data-inline-field="url" data-feed-id="${escapeHtml(fd.id)}" value="${escapeHtml(draft.url)}" /></td>
                <td><select class="nnw-batch-inline-input" data-inline-field="categorySlug" data-feed-id="${escapeHtml(fd.id)}">${catOpts}</select></td>
                <td style="font-family:var(--nnw-font-mono);font-size:var(--nnw-fs-xs);color:var(--color-text-subdue);">${errDot}${fd.unreadCount || 0} / ${fd.totalCount || 0}</td>
              </tr>
            `;
          }
          return `
            <tr class="${checked ? "is-checked" : ""}" data-batch-toggle-row="${escapeHtml(fd.id)}" style="cursor:pointer;">
              <td><input type="checkbox" data-batch-check="${escapeHtml(fd.id)}" ${checked ? "checked" : ""} /></td>
              <td style="font-weight:600;color:var(--color-text-highlight);">${errDot}${escapeHtml(fd.title)}</td>
              <td class="nnw-batch-url-cell" title="${escapeHtml(fd.url)}">${escapeHtml(fd.url)}</td>
              <td><span class="nnw-cat-slug">${escapeHtml(fd.category)}</span></td>
              <td style="font-family:var(--nnw-font-mono);font-size:var(--nnw-fs-xs);color:var(--color-text-subdue);">${fd.unreadCount || 0} / ${fd.totalCount || 0}</td>
            </tr>
          `;
        })
        .join("");
    }

    function openBatchModal(initialTab, presetCategorySlug) {
      state.modal = {
        type: "batch",
        tab: initialTab || "manage",
        importText: "",
        categorySlug: presetCategorySlug || "__auto__",
        newCategoryName: "",
        fetchTitles: true,
        importResult: null,
        filterQuery: "",
        filterCat: "",
        filterStatus: "all",
        selectedIds: new Set(),
        inlineEdit: false,
        drafts: {},
        actionPanel: "",
        moveCatSlug: activeCategorySlugFallback(),
        moveNewCatName: "",
        replaceTarget: "url",
        findText: "",
        replaceText: "",
        titlePrefix: "",
        saving: false,
        error: "",
      };
      renderModal();
    }

    async function exportOpml() {
      try {
        const headers = { "X-Reader-Lang": state.lang };
        const tok = readAdminToken();
        if (tok) headers["X-Admin-Token"] = tok;
        const res = await rawApiRequest("/api/manage/opml/export", { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "briefbox-subscriptions.opml";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      } catch (err) {
        showToast(err.message || "Export failed");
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

    async function loadRankingsData(catId, queryStr, liveFlag) {
      if (!state.modal || state.modal.type !== "rankings") return;
      state.modal.loading = true;
      state.modal.error = "";
      renderModal();
      try {
        const qs = new URLSearchParams({
          category: catId || "zh-top",
          q: queryStr || "",
          live: liveFlag ? "1" : "0",
        });
        const data = await apiFetch(`/api/discover/rankings?${qs.toString()}`);
        if (state.modal && state.modal.type === "rankings") {
          state.modal.categories = data.categories || state.modal.categories || [];
          state.modal.items = data.items || [];
          state.modal.source = data.source || "curated";
          state.modal.loading = false;
          renderModal();
        }
      } catch (err) {
        if (state.modal && state.modal.type === "rankings") {
          state.modal.loading = false;
          state.modal.error = err.message;
          renderModal();
        }
      }
    }

    function openRankingsModal(initialCat) {
      const cat = initialCat || (state.lang === "zh" ? "zh-top" : "global-tech");
      state.modal = {
        type: "rankings",
        category: cat,
        query: "",
        source: "curated",
        categories: [],
        items: [],
        selectedUrls: new Set(),
        targetCategorySlug: activeCategorySlugFallback(),
        loading: true,
        saving: false,
        error: "",
      };
      renderModal();
      loadRankingsData(cat, "", false);
    }

    async function executeWechatSearch(queryText) {
      if (!state.modal || state.modal.type !== "wechat") return;
      state.modal.query = queryText;
      state.modal.searching = true;
      state.modal.error = "";
      state.modal.notice = "";
      renderModal();
      try {
        const data = await apiFetch("/api/wechat/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: queryText }),
        });
        if (data.wechat) state.wechat = data.wechat;
        if (state.modal && state.modal.type === "wechat") {
          state.modal.searching = false;
          state.modal.searched = true;
          state.modal.items = data.items || [];
          state.modal.notice = data.notice || "";
          renderModal();
        }
      } catch (err) {
        if (err.isAuthError) {
          promptAdminAuth(() => openWechatModal(queryText, state.modal && state.modal.categorySlug));
          return;
        }
        if (state.modal && state.modal.type === "wechat") {
          state.modal.searching = false;
          state.modal.searched = true;
          state.modal.error = err.message;
          renderModal();
        }
      }
    }

    function openWechatModal(presetQuery, presetCategorySlug) {
      state.modal = {
        type: "wechat",
        query: presetQuery || "",
        categorySlug: presetCategorySlug || activeCategorySlugFallback(),
        searching: false,
        searched: false,
        saving: false,
        items: [],
        notice: "",
        error: "",
      };
      renderModal();
      const inp = root.querySelector("#nnw-wx-query");
      if (inp) inp.focus();
      if (presetQuery) {
        executeWechatSearch(presetQuery);
      }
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
      if (meta.wechat) state.wechat = meta.wechat;
      if (meta.ai) {
        const wasInit = !state._aiBooted;
        state._aiBooted = true;
        state.ai = meta.ai;
        if (wasInit && meta.ai.filterEnabled) {
          state.aiFilterActive = true;
        }
      }
      if (meta.uiSettings && !localStorage.getItem(STORAGE_KEYS.uiSettings)) {
        state.uiSettings = Object.assign({}, DEFAULT_UI_SETTINGS, meta.uiSettings);
        writeStorage(STORAGE_KEYS.uiSettings, state.uiSettings);
        applyUiSettingsToDom(state.uiSettings);
      }
      if (meta.packs) state.packs = meta.packs;
      if (meta.categories) {
        state.categories = meta.categories;
        syncGlanceNavbarDom(state.categories);
      }
      if (meta.counts) state.counts = meta.counts;
      if (meta.feeds) state.feeds = meta.feeds;
      if (meta.syncStatus) state.syncStatus = meta.syncStatus;
      saveDeskSnapshot();
      renderSidebar();
      renderDetail();
      if (state.activeView === "settings") {
        renderSettingsPage();
      }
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

    let engineBootWaiters = [];
    const pendingOptimisticReadIds = new Set();
    let entriesReqSeq = 0;

    function resolveEngineBootWaiters(ok) {
      const list = engineBootWaiters;
      engineBootWaiters = [];
      for (const fn of list) {
        try {
          fn(ok);
        } catch (_) {}
      }
    }

    function ensureEngineReady() {
      if (!isDesktopHost || state.engineReady) return Promise.resolve(true);
      const p = new Promise((resolve) => {
        engineBootWaiters.push(resolve);
      });
      if (!state.engineConnecting) {
        state.engineConnecting = true;
        state.errorMsg = "";
        renderToolbarsAndSearch();
        loadBootstrap(false, 0, false);
      }
      return p;
    }

    async function loadBootstrap(loadListAfter, retryAttempt, autoRestarted) {
      const attempt = Number(retryAttempt) || 0;
      const didRestart = Boolean(autoRestarted);
      try {
        const data = await apiFetch("/api/bootstrap");
        state.engineReady = true;
        state.engineConnecting = false;
        state.errorMsg = "";
        applyServerMeta(data);

        if (!state.initialAutoSelected && !state.selectedEntryId) {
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

        resolveEngineBootWaiters(true);
        renderToolbarsAndSearch();

        if (loadListAfter) {
          await loadEntries();
        }
        if (state.selectedEntryId && !state.activeEntry && !state.loadingDetail) {
          selectEntry(state.selectedEntryId);
        }
      } catch (err) {
        let diagSuffix = "";
        if (isDesktopHost) {
          let engStatus = null;
          if (hasTauriInvoke) {
            try {
              engStatus = await tauriCore.invoke("get_engine_status");
              if (engStatus && engStatus.apiBase) {
                apiBase = String(engStatus.apiBase).replace(/\/+$/, "");
                root.setAttribute("data-api-base", apiBase);
              }
            } catch (_) {}
          }

          if (engStatus) {
            if ((engStatus.alive || engStatus.ready) && attempt < 140) {
              const delayMs = attempt < 10 ? 80 : attempt < 30 ? 150 : 250;
              await new Promise((r) => setTimeout(r, delayMs));
              return loadBootstrap(loadListAfter, attempt + 1, didRestart);
            }
            if (!engStatus.alive && !engStatus.ready && !didRestart && hasTauriInvoke) {
              try {
                const restarted = await tauriCore.invoke("restart_engine");
                if (restarted && restarted.apiBase) {
                  apiBase = String(restarted.apiBase).replace(/\/+$/, "");
                  root.setAttribute("data-api-base", apiBase);
                }
                await new Promise((r) => setTimeout(r, 180));
                return loadBootstrap(loadListAfter, attempt + 1, true);
              } catch (_) {}
            }
            if (engStatus.inDmgOrTranslocated) {
              diagSuffix = "\n" + t().dmgMoveHint;
            } else if (engStatus.logTail || engStatus.spawnError) {
              const rawTail = String(engStatus.logTail || engStatus.spawnError || "").trim();
              const lastLine = rawTail.split(/\r?\n/).filter(Boolean).slice(-1)[0] || "";
              if (lastLine) diagSuffix = "\n" + lastLine.slice(0, 180);
            }
          } else if (attempt < 110) {
            const delayMs = attempt < 10 ? 80 : attempt < 30 ? 150 : 240;
            await new Promise((r) => setTimeout(r, delayMs));
            return loadBootstrap(loadListAfter, attempt + 1, didRestart);
          }
        }
        state.engineConnecting = false;
        state.errorMsg = t().connFailedMsg(apiBase || window.location.origin, err.message) + diagSuffix;
        state.loadingEntries = false;
        resolveEngineBootWaiters(false);
        renderToolbarsAndSearch();
        renderEntryList();
      }
    }

    async function loadEntries() {
      const reqSeq = ++entriesReqSeq;
      if (!state.entries.length) {
        state.loadingEntries = true;
        renderEntryList();
      }
      if (isDesktopHost && !state.engineReady) {
        const readyOk = await ensureEngineReady();
        if (reqSeq !== entriesReqSeq) return;
        if (!readyOk) {
          state.loadingEntries = false;
          renderEntryList();
          return;
        }
      }
      try {
        const qs = new URLSearchParams({
          scope: state.selectedScope,
          unread_only: state.unreadOnly ? "1" : "0",
          q: state.searchQuery,
          limit: "150",
        });
        const data = await apiFetch(`/api/entries?${qs.toString()}`);
        if (reqSeq !== entriesReqSeq) return;
        const incoming = data.entries || [];
        if (pendingOptimisticReadIds.size > 0) {
          for (const it of incoming) {
            if (it && pendingOptimisticReadIds.has(it.id)) {
              it.isRead = true;
            }
          }
        }
        state.entries = incoming;
        state.errorMsg = "";
        if (!state.searchQuery) {
          saveDeskSnapshot();
        }
      } catch (err) {
        if (reqSeq !== entriesReqSeq) return;
        state.errorMsg = err.message;
      } finally {
        if (reqSeq === entriesReqSeq) {
          state.loadingEntries = false;
          renderEntryList();
        }
      }
    }

    async function selectEntry(entryId, jumpHlId) {
      let rowItem = state.entries.find((x) => x.id === entryId);

      state.initialAutoSelected = true;
      state.globalNotebookView = false;
      state.selectedEntryId = entryId;
      state.detailErrorMsg = "";
      if (!state.activeEntry || state.activeEntry.id !== entryId) {
        state.activeEntry = null;
      }
      state.useExtracted = false;
      state.extracting = false;
      state.aiSummaryLoading = false;
      state.aiSummaryOpen = false;
      state.bilingualOpen = false;
      state.bilingualLoading = false;
      state.bilingualMap = {};
      state.typoMenuOpen = false;
      closeHlPopover();
      state.mobilePane = "detail";
      root.dataset.mobilePane = "detail";

      const wasUnread = rowItem ? !rowItem.isRead : false;
      if (rowItem && wasUnread) {
        rowItem.isRead = true;
        pendingOptimisticReadIds.add(entryId);
        adjustLocalUnread(rowItem.feedId, rowItem.publishedAt, -1);
      }
      renderEntryList();

      const domRow = elListScroll.querySelector(`[data-entry-id="${CSS.escape(entryId)}"]`);
      if (domRow) {
        domRow.scrollIntoView({ block: "nearest" });
      }

      state.loadingDetail = true;
      renderDetail();

      if (isDesktopHost && !state.engineReady) {
        const bootOk = await ensureEngineReady();
        if (state.selectedEntryId !== entryId) {
          pendingOptimisticReadIds.delete(entryId);
          return;
        }
        if (!bootOk) {
          pendingOptimisticReadIds.delete(entryId);
          const curRow = state.entries.find((x) => x.id === entryId);
          if (curRow && wasUnread && curRow.isRead) {
            curRow.isRead = false;
            adjustLocalUnread(curRow.feedId, curRow.publishedAt, 1);
            renderEntryList();
          }
          state.loadingDetail = false;
          state.detailErrorMsg = state.errorMsg || t().connFailedTitle;
          renderDetail();
          return;
        }
        renderDetail();
      }

      try {
        let data;
        try {
          data = await apiFetch(`/api/entries/${entryId}?mark_read=${wasUnread ? "1" : "0"}`);
        } catch (firstErr) {
          if (isDesktopHost && state.selectedEntryId === entryId) {
            await new Promise((r) => setTimeout(r, 180));
            if (state.selectedEntryId !== entryId) {
              pendingOptimisticReadIds.delete(entryId);
              return;
            }
            data = await apiFetch(`/api/entries/${entryId}?mark_read=${wasUnread ? "1" : "0"}`);
          } else {
            throw firstErr;
          }
        }
        pendingOptimisticReadIds.delete(entryId);
        if (state.selectedEntryId !== entryId) return;
        state.activeEntry = data.entry;
        state.aiSummaryOpen = Boolean(data.entry && data.entry.aiSummary);
        state.loadingDetail = false;
        state.detailErrorMsg = "";
        if (data.counts || data.feeds || data.categories) {
          applyServerMeta(data);
        }
        elDetailScroll.scrollTop = 0;
        renderDetail();
        if (jumpHlId) {
          setTimeout(() => scrollToHighlightInDom(jumpHlId), 60);
        }
      } catch (err) {
        pendingOptimisticReadIds.delete(entryId);
        if (state.selectedEntryId !== entryId) return;
        const curRow = state.entries.find((x) => x.id === entryId);
        if (curRow && wasUnread && curRow.isRead) {
          curRow.isRead = false;
          adjustLocalUnread(curRow.feedId, curRow.publishedAt, 1);
          renderEntryList();
        }
        state.loadingDetail = false;
        state.detailErrorMsg = String((err && err.message) || err || t().detailLoadFailedTitle);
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
      if (isDesktopHost && !state.engineReady) {
        const readyOk = await ensureEngineReady();
        if (!readyOk) {
          state.syncStatus.syncing = false;
          renderToolbarsAndSearch();
          return;
        }
      }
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

    elBatchFileInput.addEventListener("change", async () => {
      const file = elBatchFileInput.files && elBatchFileInput.files[0];
      elBatchFileInput.value = "";
      if (!file) return;
      const text = await file.text();
      if (!state.modal || state.modal.type !== "batch") {
        openBatchModal("import");
      }
      state.modal.tab = "import";
      state.modal.importText = state.modal.importText ? `${state.modal.importText.trim()}\n${text}` : text;
      state.modal.error = "";
      renderModal();
    });

    root.addEventListener("input", (ev) => {
      const id = ev.target && ev.target.id;
      if (id === "nnw-picker-accent") {
        const hex = normalizeHexColor(ev.target.value);
        if (hex) {
          persistUiSettings({ accentColor: hex });
          const txt = root.querySelector("#nnw-hex-accent");
          if (txt) txt.value = hex;
        }
        return;
      }
      if (id === "nnw-hex-accent") {
        const hex = normalizeHexColor(ev.target.value);
        if (hex) {
          persistUiSettings({ accentColor: hex });
          const pk = root.querySelector("#nnw-picker-accent");
          if (pk) pk.value = hex;
        }
        return;
      }
      if (id === "nnw-picker-bg") {
        const hex = normalizeHexColor(ev.target.value);
        if (hex) {
          persistUiSettings({ customBgColor: hex });
          const txt = root.querySelector("#nnw-hex-bg");
          if (txt) txt.value = hex;
        }
        return;
      }
      if (id === "nnw-hex-bg") {
        const hex = normalizeHexColor(ev.target.value);
        if (hex) {
          persistUiSettings({ customBgColor: hex });
          const pk = root.querySelector("#nnw-picker-bg");
          if (pk) pk.value = hex;
        }
        return;
      }
      if (id === "nnw-set-custom-ui-font") {
        const val = ev.target.value;
        persistUiSettings({ customUiFont: val, uiFont: val.trim() ? "custom" : state.uiSettings.uiFont });
        const sel = root.querySelector("#nnw-set-ui-font");
        if (sel && val.trim()) sel.value = "custom";
        return;
      }
      if (id === "nnw-set-custom-article-font") {
        const val = ev.target.value;
        persistUiSettings({
          customArticleFont: val,
          articleFont: val.trim() ? "custom" : state.uiSettings.articleFont,
        });
        const sel = root.querySelector("#nnw-set-article-font");
        if (sel && val.trim()) sel.value = "custom";
        return;
      }
      if (id === "nnw-set-uifontsize-range") {
        const px = Math.max(12, Math.min(19, Number(ev.target.value) || 15));
        persistUiSettings({ uiFontSize: px });
        const lbl = root.querySelector("#nnw-set-uifontsize-label");
        if (lbl) lbl.textContent = t().labelUiFontSize(px);
        return;
      }
      if (id === "nnw-set-fontsize-range") {
        const px = Math.max(13, Math.min(24, Number(ev.target.value) || 16));
        persistUiSettings({ fontSize: px });
        const lbl = root.querySelector("#nnw-set-fontsize-label");
        if (lbl) lbl.textContent = t().labelFontSize(px);
        refreshTypoPopoverDom();
        return;
      }
      if (id === "nnw-batch-import-text" && state.modal && state.modal.type === "batch") {
        state.modal.importText = ev.target.value;
        return;
      }
      if (id === "nnw-batch-search" && state.modal && state.modal.type === "batch") {
        state.modal.filterQuery = ev.target.value;
        const tbody = root.querySelector("#nnw-batch-tbody");
        if (tbody) {
          tbody.innerHTML = renderBatchTableRowsHtml(getFilteredBatchFeeds(state.modal), state.modal, t());
        }
        return;
      }
      const inlineField = ev.target && ev.target.dataset && ev.target.dataset.inlineField;
      if (inlineField && state.modal && state.modal.type === "batch") {
        const fid = ev.target.dataset.feedId;
        const fd = state.feeds.find((f) => f.id === fid);
        if (!fd) return;
        if (!state.modal.drafts[fid]) {
          state.modal.drafts[fid] = { title: fd.title, url: fd.url, categorySlug: fd.categorySlug };
        }
        state.modal.drafts[fid][inlineField] = ev.target.value;
      }
    });

    root.addEventListener("change", (ev) => {
      const id = ev.target && ev.target.id;
      if (id === "nnw-upd-autocheck") {
        persistUpdatePrefs({ autoCheck: Boolean(ev.target.checked) });
        return;
      }
      if (id === "nnw-upd-proxy") {
        const check = sanitizeUpdateProxyPrefix(ev.target.value);
        if (check.ok) {
          persistUpdatePrefs({ githubProxy: check.value });
        }
        return;
      }
      if (id === "nnw-set-ui-font") {
        persistUiSettings({ uiFont: ev.target.value });
        renderSettingsPage();
        renderDetail();
        return;
      }
      if (id === "nnw-set-article-font") {
        persistUiSettings({ articleFont: ev.target.value });
        renderSettingsPage();
        renderDetail();
        return;
      }
      if (id === "nnw-batch-import-cat" && state.modal && state.modal.type === "batch") {
        state.modal.categorySlug = ev.target.value;
        renderModal();
        return;
      }
      if (id === "nnw-batch-filter-cat" && state.modal && state.modal.type === "batch") {
        state.modal.filterCat = ev.target.value;
        renderModal();
        return;
      }
      if (id === "nnw-batch-filter-status" && state.modal && state.modal.type === "batch") {
        state.modal.filterStatus = ev.target.value;
        renderModal();
        return;
      }
      if (id === "nnw-batch-move-cat" && state.modal && state.modal.type === "batch") {
        state.modal.moveCatSlug = ev.target.value;
        renderModal();
        return;
      }
      const inlineField = ev.target && ev.target.dataset && ev.target.dataset.inlineField;
      if (inlineField && state.modal && state.modal.type === "batch") {
        const fid = ev.target.dataset.feedId;
        const fd = state.feeds.find((f) => f.id === fid);
        if (fd) {
          if (!state.modal.drafts[fid]) {
            state.modal.drafts[fid] = { title: fd.title, url: fd.url, categorySlug: fd.categorySlug };
          }
          state.modal.drafts[fid][inlineField] = ev.target.value;
          renderModal();
        }
        return;
      }
      const checkFid = ev.target && ev.target.dataset && ev.target.dataset.batchCheck;
      if (checkFid && state.modal && state.modal.type === "batch") {
        if (ev.target.checked) state.modal.selectedIds.add(checkFid);
        else state.modal.selectedIds.delete(checkFid);
        renderModal();
        return;
      }
      const rankCheckUrl = ev.target && ev.target.dataset && ev.target.dataset.rankCheck;
      if (rankCheckUrl && state.modal && state.modal.type === "rankings") {
        if (ev.target.checked) state.modal.selectedUrls.add(rankCheckUrl);
        else state.modal.selectedUrls.delete(rankCheckUrl);
        renderModal();
        return;
      }
      if (id === "nnw-rank-target-cat" && state.modal && state.modal.type === "rankings") {
        state.modal.targetCategorySlug = ev.target.value;
        return;
      }
      if (id === "nnw-wx-cat" && state.modal && state.modal.type === "wechat") {
        state.modal.categorySlug = ev.target.value;
      }
    });

    root.addEventListener("submit", async (ev) => {
      if (ev.target.id === "nnw-rank-search-form" && state.modal && state.modal.type === "rankings") {
        ev.preventDefault();
        const qVal = ((root.querySelector("#nnw-rank-q") || {}).value || "").trim();
        state.modal.query = qVal;
        loadRankingsData(state.modal.category, qVal, Boolean(qVal));
        return;
      }

      if (ev.target.id === "nnw-wx-search-form" && state.modal && state.modal.type === "wechat") {
        ev.preventDefault();
        const qVal = ((root.querySelector("#nnw-wx-query") || {}).value || "").trim();
        if (qVal) executeWechatSearch(qVal);
        return;
      }

      if (ev.target.id === "nnw-set-ai-form") {
        ev.preventDefault();
        const ai = state.ai || {};
        const payload = {
          provider: ai.provider || "magpie",
          protocol: ai.protocol || "openai",
          baseUrl: ((root.querySelector("#nnw-ai-baseurl") || {}).value || "").trim(),
          model: ((root.querySelector("#nnw-ai-model") || {}).value || "").trim(),
          fastModel: ((root.querySelector("#nnw-ai-fastmodel") || {}).value || "").trim(),
          maxInputChars: Number((root.querySelector("#nnw-ai-maxchars") || {}).value || 3600),
          targetLang: ((root.querySelector("#nnw-ai-lang") || {}).value || "zh-CN").trim(),
          magpieAutoTakeover: Boolean((root.querySelector("#nnw-ai-magpie-auto") || {}).checked),
          filterEnabled: Boolean((root.querySelector("#nnw-ai-filter-enable") || {}).checked),
          filterPrompt: ((root.querySelector("#nnw-ai-filter-prompt") || {}).value || "").trim(),
          blockKeywords: ((root.querySelector("#nnw-ai-block-kws") || {}).value || "").trim(),
          boostKeywords: ((root.querySelector("#nnw-ai-boost-kws") || {}).value || "").trim(),
        };
        const keyInput = ((root.querySelector("#nnw-ai-apikey") || {}).value || "").trim();
        if (keyInput) payload.apiKey = keyInput;
        try {
          const data = await apiFetch("/api/ai/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (data.ai) {
            state.ai = data.ai;
            state.aiFilterActive = Boolean(data.ai.filterEnabled);
          }
          renderSettingsPage();
          renderEntryList();
          showToast(t().toastAiSaved);
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openSettingsPage("ai"));
            return;
          }
          showToast(err.message);
        }
        return;
      }

      if (ev.target.id === "nnw-set-wx-mp-form") {
        ev.preventDefault();
        const tok = ((root.querySelector("#nnw-wx-token") || {}).value || "").trim();
        const ck = ((root.querySelector("#nnw-wx-cookie") || {}).value || "").trim();
        const iv = Number((root.querySelector("#nnw-wx-interval") || {}).value || 60);
        const payload = { minSyncIntervalMin: iv };
        if (tok) payload.mpToken = tok;
        if (ck) payload.mpCookie = ck;
        if (tok && ck) payload.verify = true;
        try {
          const data = await apiFetch("/api/wechat/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (data.wechat) state.wechat = data.wechat;
          renderSettingsPage();
          showToast(t().toastWxSaved);
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openSettingsPage("wechat"));
            return;
          }
          showToast(err.message);
        }
        return;
      }

      if (ev.target.id === "nnw-set-wx-bridge-form") {
        ev.preventDefault();
        const bUrl = ((root.querySelector("#nnw-wx-bridge-url") || {}).value || "").trim();
        const bAuthEl = root.querySelector("#nnw-wx-bridge-auth");
        const payload = { bridgeUrl: bUrl };
        if (bAuthEl && bAuthEl.value.trim()) {
          payload.bridgeAuthCode = bAuthEl.value.trim();
        } else if (!bUrl) {
          payload.bridgeAuthCode = "";
        }
        try {
          const data = await apiFetch("/api/wechat/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (data.wechat) state.wechat = data.wechat;
          renderSettingsPage();
          showToast(t().toastWxSaved);
        } catch (err) {
          if (err.isAuthError) {
            promptAdminAuth(() => openSettingsPage("wechat"));
            return;
          }
          showToast(err.message);
        }
        return;
      }
      if (ev.target.id === "nnw-batch-import-form" && state.modal && state.modal.type === "batch") {
        ev.preventDefault();
        const txtEl = root.querySelector("#nnw-batch-import-text");
        const catEl = root.querySelector("#nnw-batch-import-cat");
        const newCatEl = root.querySelector("#nnw-batch-new-cat");
        const fetchEl = root.querySelector("#nnw-batch-fetch-titles");

        const rawText = (txtEl && txtEl.value.trim()) || "";
        const catSlug = (catEl && catEl.value) || "__auto__";
        const newCategoryName = catSlug === "__new__" ? (newCatEl && newCatEl.value.trim()) || "" : "";
        const fetchTitles = fetchEl ? Boolean(fetchEl.checked) : true;

        state.modal.importText = rawText;
        state.modal.categorySlug = catSlug;
        state.modal.newCategoryName = newCategoryName;
        state.modal.fetchTitles = fetchTitles;
        state.modal.saving = true;
        state.modal.error = "";
        state.modal.importResult = null;
        renderModal();

        try {
          const data = await apiFetch("/api/manage/feeds/batch-import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: rawText,
              categorySlug: catSlug === "__new__" ? "" : catSlug,
              newCategoryName,
              fetchTitles,
            }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.importText = "";
            state.modal.importResult = {
              added: data.added || 0,
              skipped: data.skipped || 0,
              failedCount: data.failedCount || 0,
              failed: data.failed || [],
            };
            renderModal();
          }
          if (data.added > 0) {
            pollSyncUntilDone();
            await loadEntries();
          }
          showToast(t().toastBatchImported(data.added || 0));
        } catch (err) {
          if (err.isUpgradeError) {
            openProModal(err.message);
            return;
          }
          if (err.isAuthError) {
            const snap = Object.assign({}, state.modal, { saving: false });
            promptAdminAuth(() => {
              state.modal = snap;
              renderModal();
            });
            return;
          }
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      if (ev.target.id === "nnw-batch-move-form" && state.modal && state.modal.type === "batch") {
        ev.preventDefault();
        const catEl = root.querySelector("#nnw-batch-move-cat");
        const newCatEl = root.querySelector("#nnw-batch-move-newcat");
        const catVal = (catEl && catEl.value) || "";
        const newCatName = catVal === "__new__" ? (newCatEl && newCatEl.value.trim()) || "" : "";
        const ids = Array.from(state.modal.selectedIds || []);
        if (!ids.length) return;

        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/feeds/batch-update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ids,
              categorySlug: catVal === "__new__" ? "" : catVal,
              newCategoryName: newCatName,
            }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.actionPanel = "";
            renderModal();
          }
          await loadEntries();
          showToast(t().toastBatchUpdated(data.updated || 0));
        } catch (err) {
          if (err.isAuthError) {
            const snap = Object.assign({}, state.modal, { saving: false });
            promptAdminAuth(() => {
              state.modal = snap;
              renderModal();
            });
            return;
          }
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      if (ev.target.id === "nnw-batch-replace-form" && state.modal && state.modal.type === "batch") {
        ev.preventDefault();
        const repTarget = (root.querySelector("#nnw-batch-rep-target") || {}).value || "url";
        const findText = (root.querySelector("#nnw-batch-find") || {}).value || "";
        const replaceText = (root.querySelector("#nnw-batch-replace") || {}).value || "";
        const titlePrefix = (root.querySelector("#nnw-batch-prefix") || {}).value || "";
        const ids = Array.from(state.modal.selectedIds || []);
        if (!ids.length) return;

        state.modal.replaceTarget = repTarget;
        state.modal.findText = findText;
        state.modal.replaceText = replaceText;
        state.modal.titlePrefix = titlePrefix;
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();

        try {
          const data = await apiFetch("/api/manage/feeds/batch-update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids, replaceTarget: repTarget, findText, replaceText, titlePrefix }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.actionPanel = "";
            state.modal.selectedIds = new Set();
            renderModal();
          }
          await loadEntries();
          showToast(t().toastBatchUpdated(data.updated || 0));
        } catch (err) {
          if (err.isAuthError) {
            const snap = Object.assign({}, state.modal, { saving: false });
            promptAdminAuth(() => {
              state.modal = snap;
              renderModal();
            });
            return;
          }
          if (state.modal && state.modal.type === "batch") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }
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

      const rankCatBtn = ev.target.closest("[data-rank-cat]");
      if (rankCatBtn && state.modal && state.modal.type === "rankings") {
        const catId = rankCatBtn.dataset.rankCat;
        state.modal.category = catId;
        state.modal.query = "";
        loadRankingsData(catId, "", false);
        return;
      }

      const rankSubBtn = ev.target.closest("[data-rank-sub-url]");
      if (rankSubBtn && state.modal && state.modal.type === "rankings") {
        const fUrl = rankSubBtn.dataset.rankSubUrl;
        const fTitle = rankSubBtn.dataset.rankSubTitle || "";
        const catSlug = state.modal.targetCategorySlug || activeCategorySlugFallback();
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/feeds/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: fUrl, title: fTitle, categorySlug: catSlug }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "rankings") {
            state.modal.saving = false;
            state.modal.selectedUrls.delete(fUrl);
            renderModal();
          }
          await loadEntries();
          showToast(t().toastFeedAdded);
        } catch (err) {
          if (err.isUpgradeError) {
            openProModal(err.message);
            return;
          }
          if (err.isAuthError) {
            promptAdminAuth(() => openRankingsModal(state.modal && state.modal.category));
            return;
          }
          if (state.modal && state.modal.type === "rankings") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      const wxSubBtn = ev.target.closest("[data-wx-sub-url]");
      if (wxSubBtn && state.modal && state.modal.type === "wechat") {
        const fUrl = wxSubBtn.dataset.wxSubUrl;
        const fTitle = wxSubBtn.dataset.wxSubTitle || "";
        const catSlug = state.modal.categorySlug || activeCategorySlugFallback();
        state.modal.saving = true;
        state.modal.error = "";
        renderModal();
        try {
          const data = await apiFetch("/api/manage/feeds/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: fUrl, title: fTitle, categorySlug: catSlug }),
          });
          applyServerMeta(data);
          if (state.modal && state.modal.type === "wechat") {
            state.modal.saving = false;
            renderModal();
          }
          await loadEntries();
          showToast(t().toastFeedAdded);
        } catch (err) {
          if (err.isUpgradeError) {
            openProModal(err.message);
            return;
          }
          if (err.isAuthError) {
            promptAdminAuth(() => openWechatModal(state.modal && state.modal.query, catSlug));
            return;
          }
          if (state.modal && state.modal.type === "wechat") {
            state.modal.saving = false;
            state.modal.error = err.message;
            renderModal();
          }
        }
        return;
      }

      const setTabBtn = ev.target.closest("[data-settings-tab]");
      if (setTabBtn) {
        state.settingsTab = setTabBtn.dataset.settingsTab || "appearance";
        renderSettingsPage();
        return;
      }

      const setThemeBtn = ev.target.closest("[data-set-theme]");
      if (setThemeBtn) {
        persistUiSettings({ theme: setThemeBtn.dataset.setTheme, customBgColor: "" });
        renderSettingsPage();
        return;
      }

      const setAccentBtn = ev.target.closest("[data-set-accent]");
      if (setAccentBtn) {
        persistUiSettings({ accentColor: setAccentBtn.dataset.setAccent });
        renderSettingsPage();
        return;
      }

      const setLhBtn = ev.target.closest("[data-set-lh]");
      if (setLhBtn) {
        persistUiSettings({ lineHeight: setLhBtn.dataset.setLh });
        refreshTypoPopoverDom();
        if (state.activeView === "settings") renderSettingsPage();
        return;
      }

      const setCwBtn = ev.target.closest("[data-set-cw]");
      if (setCwBtn) {
        persistUiSettings({ contentWidth: setCwBtn.dataset.setCw });
        renderSettingsPage();
        return;
      }

      const batchToggleRow = ev.target.closest("[data-batch-toggle-row]");
      if (
        batchToggleRow &&
        state.modal &&
        state.modal.type === "batch" &&
        !ev.target.closest("input,select,button")
      ) {
        const fid = batchToggleRow.dataset.batchToggleRow;
        if (state.modal.selectedIds.has(fid)) state.modal.selectedIds.delete(fid);
        else state.modal.selectedIds.add(fid);
        renderModal();
        return;
      }

      const actionBtn = ev.target.closest("[data-action]");
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === "win-minimize" || act === "win-maximize" || act === "win-close") {
          const cmdAct =
            act === "win-minimize"
              ? "minimize"
              : act === "win-maximize"
              ? "toggle_maximize"
              : "close";
          if (hasTauriInvoke) {
            tauriCore.invoke("window_control", { action: cmdAct }).catch(() => {});
          } else if (window.__TAURI__ && window.__TAURI__.window && window.__TAURI__.window.getCurrentWindow) {
            const win = window.__TAURI__.window.getCurrentWindow();
            if (cmdAct === "minimize" && win.minimize) win.minimize();
            else if (cmdAct === "toggle_maximize" && win.toggleMaximize) win.toggleMaximize();
            else if (cmdAct === "close" && win.close) win.close();
          }
          return;
        }
        if (act === "open-settings") {
          ev.stopPropagation();
          openSettingsPage(hasAvailableUpdate() ? "about" : undefined);
          return;
        }
        if (act === "check-updates") {
          checkAppUpdates(true);
          return;
        }
        if (act === "save-update-proxy") {
          const inp = root.querySelector("#nnw-upd-proxy");
          const raw = (inp && inp.value) || "";
          const check = sanitizeUpdateProxyPrefix(raw);
          if (!check.ok) {
            showToast(t().updProxyInvalidToast);
            return;
          }
          persistUpdatePrefs({ githubProxy: check.value });
          renderSettingsPage();
          showToast(t().updProxySavedToast);
          return;
        }
        if (act === "copy-docker-upgrade") {
          navigator.clipboard
            .writeText(DOCKER_UPGRADE_CMD)
            .then(() => showToast(t().updDockerCopiedToast))
            .catch(() => {});
          return;
        }
        if (act === "close-settings") {
          closeSettingsPage();
          return;
        }
        if (act === "reset-ui-settings") {
          persistUiSettings(Object.assign({}, DEFAULT_UI_SETTINGS));
          renderAll();
          showToast(t().toastSettingsReset);
          return;
        }
        if (act === "reset-accent-color") {
          persistUiSettings({ accentColor: "" });
          renderSettingsPage();
          return;
        }
        if (act === "reset-bg-color") {
          persistUiSettings({ customBgColor: "" });
          renderSettingsPage();
          return;
        }
        if (act === "detect-local-fonts") {
          if (typeof window.queryLocalFonts === "function") {
            try {
              const fonts = await window.queryLocalFonts();
              const names = Array.from(new Set(fonts.map((f) => f.family).filter(Boolean))).sort();
              state.localFonts = names;
              renderSettingsPage();
              showToast(t().localFontsLoaded(names.length));
            } catch (_) {}
          }
          return;
        }
        if (act === "open-batch-manager") {
          ev.stopPropagation();
          openBatchModal("manage");
          return;
        }
        if (act === "open-batch-import") {
          ev.stopPropagation();
          const presetCat = (state.modal && state.modal.categorySlug) || "";
          openBatchModal("import", presetCat);
          return;
        }
        if (act === "switch-batch-tab" && state.modal && state.modal.type === "batch") {
          state.modal.tab = actionBtn.dataset.tab || "manage";
          state.modal.error = "";
          renderModal();
          return;
        }
        if (act === "load-batch-file") {
          elBatchFileInput.click();
          return;
        }
        if (act === "toggle-batch-inline" && state.modal && state.modal.type === "batch") {
          state.modal.inlineEdit = !state.modal.inlineEdit;
          renderModal();
          return;
        }
        if (act === "batch-select-all" && state.modal && state.modal.type === "batch") {
          const visible = getFilteredBatchFeeds(state.modal);
          const allChecked = visible.length > 0 && visible.every((f) => state.modal.selectedIds.has(f.id));
          for (const f of visible) {
            if (allChecked) state.modal.selectedIds.delete(f.id);
            else state.modal.selectedIds.add(f.id);
          }
          renderModal();
          return;
        }
        if (act === "batch-invert-sel" && state.modal && state.modal.type === "batch") {
          const visible = getFilteredBatchFeeds(state.modal);
          for (const f of visible) {
            if (state.modal.selectedIds.has(f.id)) state.modal.selectedIds.delete(f.id);
            else state.modal.selectedIds.add(f.id);
          }
          renderModal();
          return;
        }
        if (act === "batch-clear-sel" && state.modal && state.modal.type === "batch") {
          state.modal.selectedIds.clear();
          state.modal.actionPanel = "";
          renderModal();
          return;
        }
        if (act === "batch-open-panel" && state.modal && state.modal.type === "batch") {
          const p = actionBtn.dataset.panel || "";
          state.modal.actionPanel = state.modal.actionPanel === p ? "" : p;
          state.modal.error = "";
          renderModal();
          return;
        }
        if (act === "batch-cancel-panel" && state.modal && state.modal.type === "batch") {
          state.modal.actionPanel = "";
          state.modal.error = "";
          renderModal();
          return;
        }
        if (act === "confirm-batch-delete" && state.modal && state.modal.type === "batch") {
          const ids = Array.from(state.modal.selectedIds || []);
          if (!ids.length) return;
          state.modal.saving = true;
          state.modal.error = "";
          renderModal();
          try {
            const data = await apiFetch("/api/manage/feeds/batch-delete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ids }),
            });
            if (state.selectedScope.startsWith("feed:")) {
              const curFid = state.selectedScope.slice("feed:".length);
              if (ids.includes(curFid)) state.selectedScope = "all_unread";
            }
            if (state.activeEntry && ids.includes(state.activeEntry.feedId)) {
              state.activeEntry = null;
              state.selectedEntryId = null;
            }
            applyServerMeta(data);
            if (state.modal && state.modal.type === "batch") {
              state.modal.saving = false;
              state.modal.selectedIds.clear();
              state.modal.actionPanel = "";
              renderModal();
            }
            await loadEntries();
            showToast(t().toastBatchDeleted(data.deleted || ids.length));
          } catch (err) {
            if (err.isAuthError) {
              const snap = Object.assign({}, state.modal, { saving: false });
              promptAdminAuth(() => {
                state.modal = snap;
                renderModal();
              });
              return;
            }
            if (state.modal && state.modal.type === "batch") {
              state.modal.saving = false;
              state.modal.error = err.message;
              renderModal();
            }
          }
          return;
        }
        if (act === "save-batch-inline" && state.modal && state.modal.type === "batch") {
          const updates = [];
          for (const fd of state.feeds) {
            const d = state.modal.drafts && state.modal.drafts[fd.id];
            if (!d) continue;
            if (d.title !== fd.title || d.url !== fd.url || d.categorySlug !== fd.categorySlug) {
              updates.push({
                id: fd.id,
                title: String(d.title || "").trim(),
                url: String(d.url || "").trim(),
                categorySlug: d.categorySlug,
              });
            }
          }
          if (!updates.length) return;
          state.modal.saving = true;
          state.modal.error = "";
          renderModal();
          try {
            const data = await apiFetch("/api/manage/feeds/batch-update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ updates }),
            });
            applyServerMeta(data);
            if (state.modal && state.modal.type === "batch") {
              state.modal.saving = false;
              state.modal.drafts = {};
              state.modal.inlineEdit = false;
              renderModal();
            }
            await loadEntries();
            showToast(t().toastBatchUpdated(data.updated || updates.length));
          } catch (err) {
            if (err.isAuthError) {
              const snap = Object.assign({}, state.modal, { saving: false });
              promptAdminAuth(() => {
                state.modal = snap;
                renderModal();
              });
              return;
            }
            if (state.modal && state.modal.type === "batch") {
              state.modal.saving = false;
              state.modal.error = err.message;
              renderModal();
            }
          }
          return;
        }
        if (act === "export-opml") {
          exportOpml();
          return;
        }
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
        if (act === "open-rankings-modal") {
          ev.stopPropagation();
          openRankingsModal();
          return;
        }
        if (act === "rank-clear-query" && state.modal && state.modal.type === "rankings") {
          state.modal.query = "";
          loadRankingsData(state.modal.category, "", false);
          return;
        }
        if (act === "rank-refresh-live" && state.modal && state.modal.type === "rankings") {
          loadRankingsData(state.modal.category, state.modal.query, true);
          return;
        }
        if (act === "rank-batch-subscribe" && state.modal && state.modal.type === "rankings") {
          const subSet = new Set(state.feeds.map((f) => f.url));
          const itemsToSub = (state.modal.items || [])
            .filter((it) => state.modal.selectedUrls.has(it.url) && !subSet.has(it.url))
            .map((it) => ({ url: it.url, title: it.title }));
          if (!itemsToSub.length) return;
          state.modal.saving = true;
          state.modal.error = "";
          renderModal();
          try {
            const data = await apiFetch("/api/manage/feeds/batch-import", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                items: itemsToSub,
                categorySlug: state.modal.targetCategorySlug || activeCategorySlugFallback(),
                fetchTitles: false,
              }),
            });
            applyServerMeta(data);
            if (state.modal && state.modal.type === "rankings") {
              state.modal.saving = false;
              state.modal.selectedUrls.clear();
              renderModal();
            }
            if (data.added > 0) {
              pollSyncUntilDone();
              await loadEntries();
            }
            showToast(t().toastBatchImported(data.added || 0));
          } catch (err) {
            if (err.isUpgradeError) {
              openProModal(err.message);
              return;
            }
            if (err.isAuthError) {
              promptAdminAuth(() => openRankingsModal(state.modal && state.modal.category));
              return;
            }
            if (state.modal && state.modal.type === "rankings") {
              state.modal.saving = false;
              state.modal.error = err.message;
              renderModal();
            }
          }
          return;
        }
        if (act === "open-wechat-modal") {
          ev.stopPropagation();
          const presetCat = (state.modal && state.modal.categorySlug) || "";
          openWechatModal("", presetCat);
          return;
        }
        if (act === "jump-wechat-settings") {
          state.modal = null;
          renderModal();
          openSettingsPage("wechat");
          return;
        }
        if (act === "clear-wx-mp") {
          try {
            const data = await apiFetch("/api/wechat/config", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ clearMpAuth: true }),
            });
            if (data.wechat) state.wechat = data.wechat;
            renderSettingsPage();
            showToast(t().toastWxSaved);
          } catch (err) {
            showToast(err.message);
          }
          return;
        }
        if (act === "wx-load-bridge-feeds" && state.modal && state.modal.type === "wechat") {
          state.modal.searching = true;
          state.modal.error = "";
          state.modal.notice = "";
          renderModal();
          try {
            const data = await apiFetch("/api/wechat/bridge/feeds");
            if (state.modal && state.modal.type === "wechat") {
              state.modal.searching = false;
              state.modal.searched = true;
              state.modal.items = data.items || [];
              renderModal();
            }
          } catch (err) {
            if (state.modal && state.modal.type === "wechat") {
              state.modal.searching = false;
              state.modal.error = err.message;
              renderModal();
            }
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
            if (res.isWechatArticle) {
              openWechatModal(state.modal.url, state.modal.categorySlug);
              return;
            }
            if (state.modal && state.modal.type === "feed") {
              if (res.url) state.modal.url = res.url;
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
          const nextArtFont =
            state.uiSettings.articleFont === "editorial-serif" ? "follow-ui" : "editorial-serif";
          persistUiSettings({ articleFont: nextArtFont });
          refreshTypoPopoverDom();
          const artCont = elDetailScroll && elDetailScroll.querySelector(".nnw-article-container");
          if (artCont) artCont.classList.toggle("is-serif", Boolean(state.isSerif));
          if (state.activeView === "settings") renderSettingsPage();
          return;
        }
        if (act === "ui-font-dec" || act === "ui-font-inc") {
          const curUi = Number(state.uiFontSize || (state.uiSettings && state.uiSettings.uiFontSize)) || 15;
          const nextPx = Math.min(19, Math.max(12, curUi + (act === "ui-font-inc" ? 1 : -1)));
          persistUiSettings({ uiFontSize: nextPx });
          if (state.activeView === "settings") renderSettingsPage();
          return;
        }
        if (act === "font-dec" || act === "font-inc") {
          const nextPx = Math.min(24, Math.max(13, state.fontSize + (act === "font-inc" ? 1 : -1)));
          persistUiSettings({ fontSize: nextPx });
          refreshTypoPopoverDom();
          if (state.activeView === "settings") renderSettingsPage();
          return;
        }
        if (act === "retry-detail") {
          if (state.selectedEntryId) {
            selectEntry(state.selectedEntryId);
          }
          return;
        }
        if (act === "retry-bootstrap") {
          state.errorMsg = "";
          state.detailErrorMsg = "";
          state.loadingEntries = !state.entries.length;
          state.engineReady = !isDesktopHost;
          state.engineConnecting = isDesktopHost;
          renderToolbarsAndSearch();
          renderEntryList();
          if (hasTauriInvoke) {
            try {
              const restarted = await tauriCore.invoke("restart_engine");
              if (restarted && restarted.apiBase) {
                apiBase = String(restarted.apiBase).replace(/\/+$/, "");
                root.setAttribute("data-api-base", apiBase);
              }
            } catch (_) {}
          }
          loadBootstrap(true, 0, true);
          if (state.selectedEntryId && !state.activeEntry) {
            selectEntry(state.selectedEntryId);
          }
          return;
        }
        if (act === "mobile-nav") {
          state.mobilePane = actionBtn.dataset.pane || "feeds";
          root.dataset.mobilePane = state.mobilePane;
          return;
        }
        if (act === "toast-undo") {
          const fn = state.lastUndoAction;
          state.lastUndoAction = null;
          elToastHost.innerHTML = "";
          if (fn) await fn();
          return;
        }
        if (act === "toggle-typo-menu") {
          ev.stopPropagation();
          state.typoMenuOpen = !state.typoMenuOpen;
          renderDetail();
          return;
        }
        if (act === "toggle-notes-drawer") {
          state.notesDrawerOpen = !state.notesDrawerOpen;
          renderDetail();
          return;
        }
        if (act === "add-article-note") {
          openArticleLevelNotePopover();
          return;
        }
        if (act === "toggle-ai-summary") {
          await toggleAiSummaryForActive(false);
          return;
        }
        if (act === "regen-ai-summary") {
          await toggleAiSummaryForActive(true);
          return;
        }
        if (act === "save-ai-as-note") {
          await saveAiSummaryToNotes();
          return;
        }
        if (act === "toggle-bilingual") {
          await toggleBilingualForActive(false);
          return;
        }
        if (act === "bilingual-more") {
          await toggleBilingualForActive(true);
          return;
        }
        if (act === "toggle-title-trans") {
          await toggleBatchTitleTranslation();
          return;
        }
        if (act === "toggle-ai-filter") {
          await toggleTimelineAiFilter();
          return;
        }
        if (act === "toggle-folded-noise") {
          state.showFoldedNoise = !state.showFoldedNoise;
          renderEntryList();
          return;
        }
        if (act === "open-ai-settings") {
          openSettingsPage("ai");
          probeMagpieInSettings();
          return;
        }
        if (act === "detect-magpie") {
          await probeMagpieInSettings(true);
          return;
        }
        if (act === "test-ai-conn") {
          await runTestAiConnection();
          return;
        }
        if (act === "hl-expand-note") {
          ev.stopPropagation();
          if (state.hlPopover) {
            state.hlPopover.expanded = true;
            renderHlPopoverDom(true);
          }
          return;
        }
        if (act === "hl-save-note") {
          ev.stopPropagation();
          await commitHlPopoverSave();
          return;
        }
        if (act === "hl-delete") {
          ev.stopPropagation();
          if (state.hlPopover && state.hlPopover.id) {
            await deleteHighlightWithUndo(state.hlPopover.id);
          }
          closeHlPopover();
          return;
        }
        if (act === "hl-copy-text") {
          ev.stopPropagation();
          if (state.hlPopover && state.hlPopover.exactText) {
            navigator.clipboard.writeText(state.hlPopover.exactText).catch(() => {});
            showToast(t().hlCopiedMsg);
          }
          closeHlPopover();
          return;
        }
        if (act === "hl-ai-explain") {
          ev.stopPropagation();
          await runHlPopoverAiExplain();
          return;
        }
        if (act === "hl-close") {
          ev.stopPropagation();
          closeHlPopover();
          return;
        }
        if (act === "copy-entry-notes-md") {
          copyHighlightsAsMarkdown((state.activeEntry && state.activeEntry.highlights) || []);
          return;
        }
        if (act === "copy-global-notes-md") {
          copyHighlightsAsMarkdown(state.globalNotes || []);
          return;
        }
        if (act === "export-notes-md") {
          downloadHighlightsExport("md");
          return;
        }
        if (act === "export-notes-json") {
          downloadHighlightsExport("json");
          return;
        }
      }

      const aiPresetBtn = ev.target.closest("[data-select-ai-preset]");
      if (aiPresetBtn) {
        const pid = aiPresetBtn.dataset.selectAiPreset;
        const presets = (state.ai && state.ai.presets) || [];
        const p = presets.find((x) => x.id === pid);
        state.ai = Object.assign({}, state.ai, {
          provider: pid,
          protocol: (p && p.protocol) || "openai",
          baseUrl: p ? p.baseUrl : (state.ai && state.ai.baseUrl) || "",
          model: (p && p.defaultModel) || (state.ai && state.ai.model) || "",
          fastModel: p ? p.defaultFastModel : "",
        });
        state.aiTestStatus = "";
        renderSettingsPage();
        if (pid === "magpie") {
          probeMagpieInSettings(true);
        }
        return;
      }

      const hlColorDot = ev.target.closest("[data-hl-set-color]");
      if (hlColorDot && state.hlPopover) {
        ev.stopPropagation();
        state.hlPopover.color = hlColorDot.dataset.hlSetColor || "amber";
        const noteBox = elHlPopover.querySelector("#nnw-hl-note-textarea");
        if (noteBox) state.hlPopover.noteText = noteBox.value;
        await commitHlPopoverSave();
        return;
      }

      const noteColorFilterBtn = ev.target.closest("[data-note-color-filter]");
      if (noteColorFilterBtn) {
        state.noteFilterColor = noteColorFilterBtn.dataset.noteColorFilter || "";
        renderDetail();
        return;
      }

      const openNoteEntryBtn = ev.target.closest("[data-open-note-entry]");
      if (openNoteEntryBtn) {
        const eid = openNoteEntryBtn.dataset.openNoteEntry;
        const hid = openNoteEntryBtn.dataset.jumpHl || "";
        if (eid) selectEntry(eid, hid);
        return;
      }

      const jumpHlBtn = ev.target.closest("[data-jump-hl]");
      if (jumpHlBtn && !jumpHlBtn.dataset.openNoteEntry) {
        scrollToHighlightInDom(jumpHlBtn.dataset.jumpHl);
        return;
      }

      const editHlBtn = ev.target.closest("[data-edit-hl]");
      if (editHlBtn) {
        ev.stopPropagation();
        openEditHighlightById(editHlBtn.dataset.editHl, editHlBtn.getBoundingClientRect());
        return;
      }

      const delHlBtn = ev.target.closest("[data-del-hl]");
      if (delHlBtn) {
        ev.stopPropagation();
        await deleteHighlightWithUndo(delHlBtn.dataset.delHl);
        return;
      }

      const clickedMark = ev.target.closest("mark.nnw-hl, .nnw-hl-chip");
      if (clickedMark && clickedMark.dataset.hlId) {
        ev.stopPropagation();
        openEditHighlightById(clickedMark.dataset.hlId, clickedMark.getBoundingClientRect());
        return;
      }

      if (state.typoMenuOpen && !ev.target.closest(".nnw-typo-wrap")) {
        state.typoMenuOpen = false;
        renderDetail();
      }
      if (state.hlPopover && !ev.target.closest("#nnw-hl-popover")) {
        closeHlPopover();
      }

      const scopeRow = ev.target.closest("[data-scope]");
      if (scopeRow) {
        const nextScope = scopeRow.dataset.scope;
        const scopeChanged = state.selectedScope !== nextScope;
        state.initialAutoSelected = true;
        state.selectedScope = nextScope;
        state.mobilePane = "list";
        root.dataset.mobilePane = "list";
        elListScroll.scrollTop = 0;
        if (scopeChanged && isDesktopHost && !state.engineReady) {
          state.loadingEntries = true;
          renderEntryList();
        }
        if (nextScope === "notes") {
          state.globalNotebookView = true;
          loadGlobalHighlights();
          renderDetail();
        } else if (state.globalNotebookView) {
          state.globalNotebookView = false;
          renderDetail();
        }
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

    window.addEventListener("bb:open-settings", () => {
      if (state.activeView === "settings") closeSettingsPage();
      else openSettingsPage();
    });

    window.addEventListener("bb:select-preset-theme", (ev) => {
      if (ev.detail && ev.detail.theme) {
        persistUiSettings({ theme: ev.detail.theme, customBgColor: "" });
        if (state.activeView === "settings") renderSettingsPage();
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (!document.body.contains(root)) return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key === ",") {
        ev.preventDefault();
        if (state.activeView === "settings") closeSettingsPage();
        else openSettingsPage();
        return;
      }
      if (ev.key === "Escape") {
        if (state.modal && !state.modal.saving) {
          state.modal = null;
          renderModal();
          return;
        }
        if (!state.modal && state.activeView === "settings") {
          closeSettingsPage();
          return;
        }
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

      if (ev.key === ",") {
        ev.preventDefault();
        if (state.activeView === "settings") closeSettingsPage();
        else openSettingsPage();
        return;
      }
      if (state.activeView === "settings") return;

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
      } else if (ev.key === "a") {
        toggleAiSummaryForActive(false);
      } else if (ev.key === "t") {
        toggleBilingualForActive(false);
      } else if (ev.key === "b") {
        if (state.activeEntry) {
          state.notesDrawerOpen = !state.notesDrawerOpen;
          renderDetail();
        }
      } else if (ev.key === "n") {
        if (state.hlPopover) {
          state.hlPopover.expanded = true;
          renderHlPopoverDom(true);
        } else if (state.activeEntry) {
          openArticleLevelNotePopover();
        }
      } else if (ev.key === "v") {
        if (state.activeEntry && state.activeEntry.url) {
          openExternalUrl(state.activeEntry.url);
        }
      } else if (ev.key === "r") {
        triggerSync();
      }
    });

    // ---------------- v4: Highlights, Notes & Token-Frugal AI Controllers ----------------
    function closeHlPopover() {
      state.hlPopover = null;
      if (elHlPopover) {
        elHlPopover.classList.add("is-hidden");
        elHlPopover.innerHTML = "";
      }
    }

    function positionHlPopover(rect) {
      if (!elHlPopover || !rect) return;
      const popW = 310;
      const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2));
      const preferTop = rect.top - 10;
      if (preferTop > 160) {
        elHlPopover.style.left = `${Math.round(left)}px`;
        elHlPopover.style.top = `${Math.round(rect.top - 8)}px`;
        elHlPopover.style.transform = "translateY(-100%)";
      } else {
        elHlPopover.style.left = `${Math.round(left)}px`;
        elHlPopover.style.top = `${Math.round(rect.bottom + 8)}px`;
        elHlPopover.style.transform = "none";
      }
    }

    function renderHlPopoverDom(focusInput) {
      const pop = state.hlPopover;
      if (!pop || !elHlPopover) return;
      const dict = t();
      const colors = ["amber", "emerald", "sky", "violet", "rose"];
      const dotsHtml = colors
        .map(
          (c) =>
            `<button type="button" class="nnw-hl-dot${pop.color === c ? " is-active" : ""}" data-color="${c}" data-hl-set-color="${c}"></button>`
        )
        .join("");

      const editorHtml = pop.expanded
        ? `
          <div class="nnw-hl-editor">
            ${pop.exactText ? `<div class="nnw-hl-quote-mini">${escapeHtml(pop.exactText)}</div>` : ""}
            <textarea id="nnw-hl-note-textarea" class="nnw-hl-note-input" placeholder="${escapeHtml(dict.hlPlaceholder)}">${escapeHtml(pop.noteText || "")}</textarea>
            <div class="nnw-input-row" style="justify-content:flex-end;">
              <button type="button" class="nnw-hl-act" data-action="hl-close">${escapeHtml(dict.cancelBtn)}</button>
              <button type="button" class="nnw-btn-solid" style="min-height:calc(26px + var(--nnw-ui-delta));padding:0 11px;font-size:var(--nnw-fs-sm);" data-action="hl-save-note">${escapeHtml(dict.hlSaveBtn)}</button>
            </div>
          </div>
        `
        : "";

      const aiBoxHtml = pop.aiLoading
        ? `<div class="nnw-hl-ai-box">${escapeHtml(dict.aiTransLoading)}</div>`
        : pop.aiText
        ? `<div class="nnw-hl-ai-box">${escapeHtml(pop.aiText)}</div>`
        : "";

      elHlPopover.classList.remove("is-hidden");
      elHlPopover.innerHTML = `
        <div class="nnw-hl-bar">
          <div class="nnw-hl-colors">${dotsHtml}</div>
          <div class="nnw-hl-actions">
            <button type="button" class="nnw-hl-act" data-action="hl-expand-note">${lucide("pen-line", 12)}<span>${escapeHtml(dict.hlNoteBtn)}</span></button>
            ${
              pop.exactText
                ? `<button type="button" class="nnw-hl-act" data-action="hl-ai-explain">${lucide("languages", 12)}<span>${escapeHtml(dict.hlExplainBtn)}</span></button>
                   <button type="button" class="nnw-hl-act" data-action="hl-copy-text" title="${escapeHtml(dict.hlCopyBtn)}">${lucide("copy", 12)}</button>`
                : ""
            }
            ${
              pop.id
                ? `<button type="button" class="nnw-hl-act is-danger" data-action="hl-delete" title="${escapeHtml(dict.hlDeleteBtn)}">${lucide("trash-2", 12)}</button>`
                : ""
            }
          </div>
        </div>
        ${aiBoxHtml}
        ${editorHtml}
      `;
      positionHlPopover(pop.rect);

      if (focusInput && pop.expanded) {
        const ta = elHlPopover.querySelector("#nnw-hl-note-textarea");
        if (ta) {
          ta.focus();
          ta.selectionStart = ta.value.length;
        }
      }
    }

    elHlPopover.addEventListener("keydown", async (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
        ev.preventDefault();
        await commitHlPopoverSave();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        closeHlPopover();
      }
    });

    elDetailScroll.addEventListener("mouseup", () => {
      if (state.globalNotebookView || !state.activeEntry) return;
      setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
        const proseEl = elDetailScroll.querySelector("#nnw-active-prose");
        if (!proseEl) return;
        const range = sel.getRangeAt(0);
        if (!proseEl.contains(range.commonAncestorContainer)) return;
        const rawSelText = sel.toString().trim();
        if (rawSelText.length < 2) return;

        const { fullText, segments } = collectProseTextSegments(proseEl);
        let startOffset = -1;
        let endOffset = -1;
        for (const seg of segments) {
          if (seg.node === range.startContainer) {
            startOffset = seg.start + range.startOffset;
          }
          if (seg.node === range.endContainer) {
            endOffset = seg.start + range.endOffset;
          }
        }
        let exactText = rawSelText;
        let prefixText = "";
        let suffixText = "";
        if (startOffset >= 0 && endOffset > startOffset) {
          exactText = fullText.slice(startOffset, endOffset);
          prefixText = fullText.slice(Math.max(0, startOffset - 32), startOffset);
          suffixText = fullText.slice(endOffset, Math.min(fullText.length, endOffset + 32));
        } else {
          const idx = fullText.indexOf(rawSelText);
          if (idx !== -1) {
            startOffset = idx;
            endOffset = idx + rawSelText.length;
            prefixText = fullText.slice(Math.max(0, idx - 32), idx);
            suffixText = fullText.slice(endOffset, Math.min(fullText.length, endOffset + 32));
          }
        }

        const rect = range.getBoundingClientRect();
        state.hlPopover = {
          id: "",
          entryId: state.activeEntry.id,
          exactText,
          prefixText,
          suffixText,
          startOffset,
          endOffset,
          color: "amber",
          noteText: "",
          expanded: false,
          aiLoading: false,
          aiText: "",
          rect: { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
        };
        renderHlPopoverDom(false);
      }, 15);
    });

    function openEditHighlightById(hlId, anchorRect) {
      const list = state.globalNotebookView
        ? state.globalNotes || []
        : (state.activeEntry && state.activeEntry.highlights) || [];
      const found = list.find((x) => x.id === hlId);
      if (!found) return;
      const rect = anchorRect || { top: 180, bottom: 204, left: window.innerWidth / 2 - 40, width: 80 };
      state.hlPopover = {
        id: found.id,
        entryId: found.entryId,
        exactText: found.exactText || "",
        prefixText: found.prefixText || "",
        suffixText: found.suffixText || "",
        startOffset: found.startOffset,
        endOffset: found.endOffset,
        color: found.color || "amber",
        noteText: found.noteText || "",
        expanded: true,
        aiLoading: false,
        aiText: "",
        rect: { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
      };
      renderHlPopoverDom(true);
    }

    function openArticleLevelNotePopover() {
      if (!state.activeEntry) return;
      state.hlPopover = {
        id: "",
        entryId: state.activeEntry.id,
        exactText: "",
        prefixText: "",
        suffixText: "",
        startOffset: -1,
        endOffset: -1,
        color: "amber",
        noteText: "",
        expanded: true,
        aiLoading: false,
        aiText: "",
        rect: { top: 200, bottom: 224, left: window.innerWidth / 2 - 40, width: 80 },
      };
      renderHlPopoverDom(true);
    }

    function syncHighlightInLocalState(saved, notesCount, entryNoteCount) {
      if (typeof notesCount === "number") state.counts.notes = notesCount;
      if (state.activeEntry && state.activeEntry.id === saved.entryId) {
        const cur = Array.isArray(state.activeEntry.highlights) ? state.activeEntry.highlights.slice() : [];
        const idx = cur.findIndex((x) => x.id === saved.id);
        if (idx >= 0) cur[idx] = saved;
        else cur.push(saved);
        cur.sort((a, b) => (a.startOffset >= 0 ? a.startOffset : 9e8) - (b.startOffset >= 0 ? b.startOffset : 9e8));
        state.activeEntry.highlights = cur;
      }
      const row = state.entries.find((e) => e.id === saved.entryId);
      if (row && typeof entryNoteCount === "number") {
        row.noteCount = entryNoteCount;
      }
      if (state.globalNotebookView) {
        const gIdx = state.globalNotes.findIndex((x) => x.id === saved.id);
        if (gIdx >= 0) state.globalNotes[gIdx] = saved;
        else state.globalNotes.unshift(saved);
      }
    }

    async function commitHlPopoverSave() {
      const pop = state.hlPopover;
      if (!pop) return;
      const ta = elHlPopover.querySelector("#nnw-hl-note-textarea");
      if (ta) pop.noteText = ta.value.trim();
      if (!pop.exactText && !pop.noteText) {
        closeHlPopover();
        return;
      }
      try {
        const res = await apiFetch("/api/highlights/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: pop.id || "",
            entryId: pop.entryId,
            exactText: pop.exactText,
            prefixText: pop.prefixText,
            suffixText: pop.suffixText,
            startOffset: pop.startOffset,
            endOffset: pop.endOffset,
            color: pop.color,
            noteText: pop.noteText,
          }),
        });
        if (res.highlight) {
          syncHighlightInLocalState(res.highlight, res.notesCount, res.entryNoteCount);
        }
        const sel = window.getSelection();
        if (sel) sel.removeAllRanges();
        closeHlPopover();
        renderSidebar();
        renderEntryList();
        renderDetail();
      } catch (err) {
        showToast(err.message);
      }
    }

    async function deleteHighlightWithUndo(hlId) {
      if (!hlId) return;
      try {
        const res = await apiFetch("/api/highlights/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: hlId }),
        });
        if (typeof res.notesCount === "number") state.counts.notes = res.notesCount;
        const deletedObj = res.restorable && res.restorable[0];
        if (state.activeEntry && Array.isArray(state.activeEntry.highlights)) {
          state.activeEntry.highlights = state.activeEntry.highlights.filter((x) => x.id !== hlId);
          const row = state.entries.find((e) => e.id === state.activeEntry.id);
          if (row) row.noteCount = state.activeEntry.highlights.length;
        }
        if (Array.isArray(state.globalNotes)) {
          state.globalNotes = state.globalNotes.filter((x) => x.id !== hlId);
        }
        renderSidebar();
        renderEntryList();
        renderDetail();

        if (deletedObj) {
          const dict = t();
          showToast(dict.hlDeletedUndoMsg, dict.undoBtn, async () => {
            const restored = await apiFetch("/api/highlights/save", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(deletedObj),
            });
            if (restored.highlight) {
              syncHighlightInLocalState(restored.highlight, restored.notesCount, restored.entryNoteCount);
              renderSidebar();
              renderEntryList();
              renderDetail();
              showToast(dict.hlRestoredMsg);
            }
          });
        }
      } catch (err) {
        showToast(err.message);
      }
    }

    async function runHlPopoverAiExplain() {
      const pop = state.hlPopover;
      if (!pop || !pop.exactText || pop.aiLoading) return;
      pop.aiLoading = true;
      renderHlPopoverDom(false);
      try {
        const res = await apiFetch("/api/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "selection",
            action: "explain",
            entryId: pop.entryId,
            text: pop.exactText,
          }),
        });
        if (res.usage && state.ai) state.ai.usage = res.usage;
        if (state.hlPopover) {
          state.hlPopover.aiLoading = false;
          state.hlPopover.aiText = res.text || "";
          renderHlPopoverDom(false);
        }
      } catch (err) {
        if (state.hlPopover) {
          state.hlPopover.aiLoading = false;
          renderHlPopoverDom(false);
        }
        showToast(err.message);
      }
    }

    function scrollToHighlightInDom(hlId) {
      if (!hlId) return;
      const mark = elDetailScroll.querySelector(`mark.nnw-hl[data-hl-id="${CSS.escape(hlId)}"]`);
      if (!mark) return;
      mark.scrollIntoView({ behavior: "smooth", block: "center" });
      mark.classList.remove("is-flashing");
      void mark.offsetWidth;
      mark.classList.add("is-flashing");
    }

    async function loadGlobalHighlights() {
      state.globalNotesLoading = true;
      renderDetail();
      if (isDesktopHost && !state.engineReady) {
        const readyOk = await ensureEngineReady();
        if (!readyOk) {
          state.globalNotesLoading = false;
          renderDetail();
          return;
        }
      }
      try {
        const res = await apiFetch("/api/highlights?limit=400");
        state.globalNotes = res.highlights || [];
      } catch (err) {
        showToast(err.message);
      } finally {
        state.globalNotesLoading = false;
        renderDetail();
      }
    }

    elDetailScroll.addEventListener("input", (ev) => {
      if (ev.target && ev.target.id === "nnw-notebook-q") {
        state.noteFilterQuery = ev.target.value;
        renderDetail();
        const inp = elDetailScroll.querySelector("#nnw-notebook-q");
        if (inp) {
          inp.focus();
          inp.selectionStart = inp.value.length;
        }
      }
    });

    elSettingsPage.addEventListener("input", (ev) => {
      if (ev.target && ev.target.id === "nnw-ai-maxchars") {
        const lbl = elSettingsPage.querySelector("#nnw-ai-maxchars-label");
        if (lbl) lbl.textContent = t().labelAiMaxChars(ev.target.value);
      }
    });

    function copyHighlightsAsMarkdown(items) {
      if (!items || !items.length) return;
      const lines = [];
      for (const h of items) {
        if (h.articleTitle) lines.push(`### ${h.articleTitle}`);
        if (h.articleUrl) lines.push(`- ${h.articleUrl}`);
        if (h.exactText) lines.push(`> ${h.exactText.replace(/\n/g, "\n> ")}`);
        if (h.noteText) lines.push(`\n${h.noteText}`);
        lines.push("");
      }
      navigator.clipboard.writeText(lines.join("\n").trim()).then(() => {
        showToast(t().notesCopiedMdMsg);
      }).catch(() => {});
    }

    async function downloadHighlightsExport(fmt) {
      try {
        const headers = { "X-Reader-Lang": state.lang };
        const tok = readAdminToken();
        if (tok) headers["X-Admin-Token"] = tok;
        const res = await rawApiRequest(`/api/highlights/export?format=${encodeURIComponent(fmt)}`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fmt === "json" ? "briefbox-notes.json" : "briefbox-notes.md";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      } catch (err) {
        showToast(err.message);
      }
    }

    async function toggleAiSummaryForActive(forceRegen) {
      const entry = state.activeEntry;
      if (!entry || state.aiSummaryLoading) return;
      if (!forceRegen && state.aiSummaryOpen && entry.aiSummary) {
        state.aiSummaryOpen = false;
        renderDetail();
        return;
      }
      if (!forceRegen && entry.aiSummary) {
        state.aiSummaryOpen = true;
        renderDetail();
        return;
      }
      state.aiSummaryLoading = true;
      state.aiSummaryOpen = true;
      renderDetail();
      try {
        const res = await apiFetch("/api/ai/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entryId: entry.id, force: Boolean(forceRegen) }),
        });
        if (res.usage && state.ai) state.ai.usage = res.usage;
        if (state.activeEntry && state.activeEntry.id === entry.id) {
          state.activeEntry.aiSummary = res;
        }
      } catch (err) {
        state.aiSummaryOpen = Boolean(entry.aiSummary);
        showToast(err.message);
      } finally {
        state.aiSummaryLoading = false;
        renderDetail();
      }
    }

    async function saveAiSummaryToNotes() {
      const entry = state.activeEntry;
      if (!entry || !entry.aiSummary || !entry.aiSummary.summary) return;
      const s = entry.aiSummary.summary;
      const bullets = (s.bullets || []).map((b) => `- ${b}`).join("\n");
      const tags = (s.tags || []).map((tg) => `#${tg}`).join(" ");
      const noteText = [s.tldr, bullets, tags].filter(Boolean).join("\n");
      try {
        const res = await apiFetch("/api/highlights/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entryId: entry.id,
            exactText: "",
            color: "sky",
            noteText,
          }),
        });
        if (res.highlight) {
          syncHighlightInLocalState(res.highlight, res.notesCount, res.entryNoteCount);
          state.notesDrawerOpen = true;
          renderSidebar();
          renderEntryList();
          renderDetail();
        }
      } catch (err) {
        showToast(err.message);
      }
    }

    async function toggleBilingualForActive(loadNextBatch) {
      const entry = state.activeEntry;
      if (!entry || state.bilingualLoading) return;
      if (!loadNextBatch && state.bilingualOpen) {
        state.bilingualOpen = false;
        renderDetail();
        return;
      }
      const proseEl = elDetailScroll.querySelector("#nnw-active-prose");
      if (!proseEl) return;
      const blocks = Array.from(proseEl.querySelectorAll("p, li, blockquote")).filter((el) => {
        if (el.closest("pre, code, .nnw-bilingual-p")) return false;
        return (el.textContent || "").trim().length >= 18;
      });
      if (!blocks.length) return;

      state.bilingualOpen = true;
      const batchItems = [];
      for (let i = 0; i < blocks.length && batchItems.length < 8; i++) {
        if (!state.bilingualMap[String(i)]) {
          batchItems.push({ key: String(i), text: (blocks[i].textContent || "").trim() });
        }
      }
      if (!batchItems.length) {
        renderDetail();
        return;
      }
      state.bilingualLoading = true;
      renderDetail();
      try {
        const res = await apiFetch("/api/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "paragraphs", entryId: entry.id, items: batchItems }),
        });
        if (res.usage && state.ai) state.ai.usage = res.usage;
        Object.assign(state.bilingualMap, res.translations || {});
      } catch (err) {
        if (!Object.keys(state.bilingualMap).length) state.bilingualOpen = false;
        showToast(err.message);
      } finally {
        state.bilingualLoading = false;
        renderDetail();
      }
    }

    async function toggleBatchTitleTranslation() {
      if (state.titleTransLoading) return;
      if (state.titleTransOpen) {
        state.titleTransOpen = false;
        renderEntryList();
        return;
      }
      const batch = [];
      for (const it of state.entries.slice(0, 25)) {
        if (!state.titleTransMap[it.id]) {
          batch.push({ key: it.id, text: it.title });
        }
      }
      state.titleTransOpen = true;
      if (!batch.length) {
        renderEntryList();
        return;
      }
      state.titleTransLoading = true;
      renderToolbarsAndSearch();
      try {
        const res = await apiFetch("/api/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "titles", items: batch }),
        });
        if (res.usage && state.ai) state.ai.usage = res.usage;
        Object.assign(state.titleTransMap, res.translations || {});
      } catch (err) {
        state.titleTransOpen = false;
        showToast(err.message);
      } finally {
        state.titleTransLoading = false;
        renderEntryList();
      }
    }

    async function toggleTimelineAiFilter() {
      if (state.aiFilterLoading) return;
      if (state.aiFilterActive) {
        state.aiFilterActive = false;
        renderEntryList();
        return;
      }
      const unjudged = state.entries
        .slice(0, 35)
        .filter((it) => !state.aiVerdicts[it.id])
        .map((it) => ({ id: it.id, feedTitle: it.feedTitle, title: it.title, summary: it.summary || "" }));

      state.aiFilterActive = true;
      if (!unjudged.length) {
        renderEntryList();
        return;
      }
      state.aiFilterLoading = true;
      renderToolbarsAndSearch();
      try {
        const res = await apiFetch("/api/ai/filter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entries: unjudged }),
        });
        if (res.usage && state.ai) state.ai.usage = res.usage;
        Object.assign(state.aiVerdicts, res.verdicts || {});
      } catch (err) {
        state.aiFilterActive = false;
        showToast(err.message);
      } finally {
        state.aiFilterLoading = false;
        renderEntryList();
      }
    }

    async function probeMagpieInSettings(applyIfFound) {
      try {
        const baseVal = ((root.querySelector("#nnw-ai-baseurl") || {}).value || "").trim();
        const qs = baseVal ? `?url=${encodeURIComponent(baseVal)}` : "";
        const res = await apiFetch(`/api/ai/magpie-detect${qs}`);
        state.magpieProbe = res.magpie || { detected: false };
        if (applyIfFound && state.magpieProbe.detected) {
          state.ai = Object.assign({}, state.ai, {
            provider: "magpie",
            protocol: "openai",
            baseUrl: state.magpieProbe.baseUrl,
            model: state.ai.model || (state.magpieProbe.models && state.magpieProbe.models[0]) || "deepseek-chat",
          });
        }
        if (state.activeView === "settings") renderSettingsPage();
      } catch (_) {}
    }

    async function runTestAiConnection() {
      if (state.aiTesting) return;
      state.aiTesting = true;
      state.aiTestStatus = "";
      renderSettingsPage();
      try {
        const payload = {
          provider: (state.ai && state.ai.provider) || "magpie",
          protocol: (state.ai && state.ai.protocol) || "openai",
          baseUrl: ((root.querySelector("#nnw-ai-baseurl") || {}).value || "").trim(),
          apiKey: ((root.querySelector("#nnw-ai-apikey") || {}).value || "").trim(),
          model: ((root.querySelector("#nnw-ai-model") || {}).value || "").trim(),
          fastModel: ((root.querySelector("#nnw-ai-fastmodel") || {}).value || "").trim(),
          magpieAutoTakeover: Boolean((root.querySelector("#nnw-ai-magpie-auto") || {}).checked),
        };
        const res = await apiFetch("/api/ai/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        state.aiTestStatus = `OK · ${res.model} (${res.latencyMs} ms)`;
      } catch (err) {
        state.aiTestStatus = err.message;
      } finally {
        state.aiTesting = false;
        if (state.activeView === "settings") renderSettingsPage();
      }
    }

    renderAll();
    loadBootstrap(true).then(() => {
      if (state.syncStatus.syncing) {
        pollSyncUntilDone();
      }
    });

    setTimeout(() => {
      if (state.updatePrefs && state.updatePrefs.autoCheck !== false) {
        const lastMs = Number((state.updateCache && state.updateCache.lastCheckedAt) || 0) * 1000;
        if (Date.now() - lastMs >= UPDATE_CHECK_INTERVAL_MS) {
          checkAppUpdates(false);
        }
      }
    }, 4000);

    setInterval(() => {
      if (document.visibilityState === "visible" && !state.syncStatus.syncing && !state.modal) {
        loadBootstrap(false);
      }
    }, 120000);
  }

  function scanAndMount() {
    const root = document.getElementById("briefbox-root") || document.getElementById("nnw-reader-root");
    if (root && root.getAttribute("data-defer-mount") !== "1") {
      mountReader(root);
    }
  }

  window.__briefboxScanAndMount = scanAndMount;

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
