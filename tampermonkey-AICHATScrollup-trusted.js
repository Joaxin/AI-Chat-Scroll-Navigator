// ==UserScript==
// @name         AI Chat Scroll Navigator — 常见 AI 平台智能滚动导航工具
// @namespace    http://tampermonkey.net/
// @version      0.43
// @description  支持 ChatGPT、Grok、DeepSeek、通义千问、Qwen、Gemini、Google AI Studio、豆包等 AI 平台的滚动导航、章节目录、公式复制与 Markdown 导出。
// @author       Lepturus
// @match        *://chatgpt.com/*
// @match        *://chat.deepseek.com/*
// @match        *://grok.com/*
// @match        *://www.qianwen.com/*
// @match        *://qianwen.com/*
// @match        *://chat.qwen.ai/*
// @match        *://gemini.google.com/*
// @match        *://aistudio.google.com/*
// @match        *://*.claude.ai/*
// @match        *://*.kimi.com/*
// @match        *://*.kimi.ai/*
// @match        *://yuanbao.tencent.com/*
// @match        *://chatglm.cn/*
// @match        *://*.z.ai/*
// @match        *://*.perplexity.ai/*
// @match        *://*.doubao.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=tampermonkey.net
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @license      MIT
// @noframes
// @run-at       document-idle
// ==/UserScript==

(function () {
'use strict';

/* ============================================================================
   1. CONFIGURATION
   ============================================================================ */
const PLATFORMS = {
    chatgpt:  { container: 'div[class*="group/scroll-root"]' },
    grok:     { container: '.scrollbar-gutter-stable,[data-testid="chat-transcript-scroller"]' },
    deepseek: { container: '.ds-virtual-list,[data-testid="chat-scroll-container"],[data-testid="ds-virtual-list"],[data-scroll-root]' },
    tongyi:   { container: 'div.message-list-scroll-container' },
    qwen:     { container: 'div.chat-messages' },
    gemini:   { container: 'infinite-scroller.chat-history' },
    aistudio: { container: 'ms-autoscroll-container,ms-chat-session ms-autoscroll-container,cdk-virtual-scroll-viewport,.chat-view-container,ms-chunk-editor,.chat-container,.virtual-scroll-container' },
    claude:   { container: '[data-autoscroll-container="true"],#main-content .overflow-y-scroll,#root .overflow-y-auto.overflow-x-hidden' },
    kimi:     { container: '.chat-detail-main,.chat-detail-content,.share-detail,.chat-content-container' },
    yuanbao:  { container: '#chat-content .agent-chat__list__content-wrapper,.agent-chat__list__content-wrapper,#chat-content' },
    chatglm:  { container: '.chat-list' },
    zai:      { container: '#chat-container #messages-container,#chat-container .flex.overflow-y-scroll.flex-col.w-full.h-full,#chat-container .scrollbar-none.flex.flex-col,#chat-container [data-panel-id] .overflow-y-scroll,#chat-container [data-panel-id] .scrollbar-none' },
    perplexity:{ container: '.scrollable-container' },
    doubao:   { container: 'div[class*="message-list-"] div.scroller[class*="v_list_scroller-"],[data-testid="message-list-scroller"],[data-testid="chat-scroll-container"],[data-scroll-root]', lazyTop: true },
    generic:  { container: 'html, body' }
};
/* 各平台"用户消息"选择器（跳到上一问/目录对话分割/导出角色标注三处共用，best-effort；识别失败按钮置灰） */
const USER_MSG_SELECTORS = {
    chatgpt:  '[data-message-author-role="user"],[data-user-message-bubble]',
    grok:     '[data-testid="user-message"],.message-bubble-user,[class*="user-bubble"]',
    /* DeepSeek：AI 回复也挂在 .ds-message 上——用 :not(:has(.ds-markdown)) 排掉已成型的 AI 容器，
       再用 :not(:has(思考块)) 排掉思考中/加载中尚无 .ds-markdown 的 AI 气泡（findUserMessages 还会再按 AI/思考选择器兜底过滤） */
    deepseek: '.ds-message--user,[class*="ds-message"]:not(:has(.ds-markdown)):not(:has(.ds-think-content,[class*="thinking"],[class*="reasoning"])),div[class*="message-user"],[class*="request-content"]',
    tongyi:   '.user-msg,div[class*="user-msg"],[class*="--user"]',
    qwen:     'div[class*="user-message"],[data-role="user"],.user-bubble',
    gemini:   'user-query,.query-content,[class*="user-query"]',
    aistudio: '.chat-turn-container.user,.user-prompt-container,[data-turn-role="User" i]',
    /* Claude：选择器参考自 Ophel Atlas，未实测 */
    claude:   '[data-testid="user-message"]',
    kimi:     '.segment.segment-user',
    yuanbao:  '.agent-chat__list__item--human',
    chatglm:  '.user-message-item',
    zai:      '[id^="message-"].user-message,#chat-container .chat-user,#chat-container .user-message,#chat-container [data-message-author-role="user"],#chat-container [data-role="user"],.user-message .chat-user',
    perplexity:'[data-message-bubble="right"]',
    doubao:   '[data-testid="send_message"],[class*="message-item-content--user"],div[class*="send-message"]',
    /* generic：多平台语义选择器并集，未知站点也能识别用户消息；再配 findUserMessages 几何兜底 */
    generic:  '[data-message-author-role="user"],[data-role="user"],[data-testid="user-message"],user-query,.user-bubble,[class*="user-bubble"],[class*="user-message"],[class*="message-user"],[class*="user-msg"],[class*="query-content"],[class*="request-content"]'
};

const SETTING_KEYS = ['showAutoScrollBtn','showSectionNavBtn','language','themeColor','themeStyle','scrollSpeed','showProgressIndicator','alwaysShowButtons','iconSet','buttonPosition','restoreScrollPos','uiFont','enableHotkeys','hotkeyModifier','mainBtnMode','showNewContentBadge','showPrevUserBtn','enableWheelProxy','forwardScrollKeys','perSiteConfig','showCopyMdBtn','emojiArrow','userTocMax','lazyTop'];
const MAIN_BTN_MODES = ['capsule','compact'];
const MAIN_BTN_MODE_SET = new Set(MAIN_BTN_MODES);
const FONT_PRESETS = {
    system: 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif',
    modern: '"MiSans", "HarmonyOS Sans SC", "Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif',
    wenkai: '"LXGW WenKai GB", "LXGW WenKai", "LXGW WenKai Lite", "Kaiti SC", "STKaiti", "Microsoft YaHei UI", sans-serif',
    serif:  '"Source Han Serif SC", "Noto Serif SC", "Songti SC", Georgia, "SimSun", serif',
    mono:   'ui-monospace, Consolas, Menlo, "JetBrains Mono", "Cascadia Code", monospace'
};
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol","Noto Color Emoji","Twemoji Mozilla","Android Emoji",sans-serif';

const SCRIPT_VERSION = '0.43'; /* 与头部 @version 同步；随导出 JSON 落盘，方便排查导入来源 */
const POS_KEY = 'readingPositions';
const STAR_KEY = 'sectionStars';
const STAR_MAX_HREFS = 50;
const SITE_KEY = 'siteProfiles';
const SITE_MAX = 30;
const POS_MAX = 50;
/* 对话删除后的存储清扫阈值：平台删对话发生在别处无法感知，用「最后活跃时间过期」代理。
   阅读位置 60 天（ts=最后滚动保存，活跃对话自动续期）；
   星标 365 天（ts=最后星标操作，刻意书签给长保留期） */
const POS_TTL_DAYS = 60;
const POS_SAVE_IDLE_MS = 600;   /* 滚动停止后的尾沿落盘延迟：连续滚动期间不再每 2s 抢写一次存储 */
const POS_SAVE_MAX_GAP_MS = 5000; /* 持续滚动不停时的兜底落盘间隔（页面隐藏/卸载另有强制 flush） */
const STAR_TTL_DAYS = 365;
const BUTTON_POSITIONS = ['bottom-right','top-right','middle-right','free'];
const BUTTON_POSITION_SET = new Set(BUTTON_POSITIONS);
const HOTKEY_MODIFIERS = ['alt','ctrl','shift','meta'];
const HOTKEY_MODIFIER_SET = new Set(HOTKEY_MODIFIERS);
const SELECTOR_MAX_LENGTH = 1000;
const COLOR_MAX_LENGTH = 64;
/* 脚本自身全部浮层/面板（统一跳过：自动容器/内容签名/拾取器/导出/用户输入判定共用） */
const OWN_UI_SEL = '#enh-nav-container,#enh-nav-hover-area,#enh-nav-toast,#enh-nav-truetop-status,#enh-nav-ring-hud,#enh-nav-undo-bar,#enh-nav-snap-guide,#enh-nav-tooltip,#enh-debug-panel,.enh-nav-panel,#enh-nav-import-modal,#enh-dd-popup';
const SIDEBAR_LIKE_SEL = 'aside,nav,[role="navigation"],[role="dialog"],[aria-modal="true"]';
/* 自动侦测的持久缓存（不导出、不参与导入白名单；resetSettings 一并清空） */
const AUTO_SEL_KEY = 'autoSelector_';
const AUTO_LAZY_KEY = 'autoLazyTop_';
const AUTO_SEL_TTL_DAYS = 30;
const THEME_ALIASES = { paper:'minimal', graphite:'minimal' };
/* 「自动」档在站点浅色背景时使用的 minimal 亮色变体（暗色沿用 themes.minimal） */
const THEME_MINIMAL_LIGHT = { name:{en:'Auto · site light',zh:'自动 · 站点浅色'}, bgColor:'rgba(255,255,255,0.92)', hoverColor:'rgba(238,238,242,0.95)', activeColor:'var(--enh-nav-theme)', textColor:'#1c1c1e', shadow:'0 4px 14px rgba(0,0,0,0.16)', panelBg:'rgba(250,250,252,0.88)', panelBorder:'1px solid rgba(0,0,0,0.13)', selectColor:'rgba(0,0,0,0.10)' };
const ICON_ALIASES  = { line:'minimal', bold:'minimal', compact:'minimal' };
/* minimal 图标集改用 24px 线性 SVG（不依赖 emoji 字体渲染），其余图标集保留 emoji 风格 */
const MINIMAL_ICON_SVG = {
    settings:   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    section:    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12.5h8M8 16.5h5"/></svg>',
    autoscroll: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l10 6.5-10 6.5V5.5z"/></svg>',
    pause:      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>'
};
const BLOCK_MATH_SEL = '.katex-display,.ds-markdown-math,.math-block';
const MATH_WRAP_SEL = BLOCK_MATH_SEL+',.math-inline,ms-katex';
function isBlockMathEl(el){
    return !!el&&!!el.classList&&(el.classList.contains('katex-display')||el.classList.contains('ds-markdown-math')||el.classList.contains('math-block'));
}

const CONFIG = {
    platforms: PLATFORMS,
    defaults: {
        showAutoScrollBtn: true, showSectionNavBtn: true,
        language: (navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en',
        themeColor: '#007AFF', themeStyle: 'minimal', scrollSpeed: 5,
        showProgressIndicator: true, alwaysShowButtons: true, iconSet: 'minimal',
        buttonPosition: 'bottom-right', restoreScrollPos: false, uiFont: 'system',
        enableHotkeys: true, hotkeyModifier: 'alt', mainBtnMode: 'capsule',
        showNewContentBadge: true, showPrevUserBtn: true, enableWheelProxy: true, forwardScrollKeys: true, perSiteConfig: false, showCopyMdBtn: true, emojiArrow: false, userTocMax: 100, lazyTop: null
    },
    /* 8 套图标集：minimal 的菜单图标固定用 MINIMAL_ICON_SVG（不读 emoji 字段），其余 emoji；scrollTop/scrollBottom 供「emoji 箭头风格」开关用 */
    iconSets: {
        minimal:  { scrollTop:'⬆️', scrollBottom:'⬇️' },
        colorful: { settings:'🎨', section:'📖', autoscroll:'🚀', scrollTop:'👆', scrollBottom:'👇' },
        tech:     { settings:'🔧', section:'📊', autoscroll:'⚡', scrollTop:'🔼', scrollBottom:'🔽' },
        forest:   { settings:'🌿', section:'🌳', autoscroll:'🌊', scrollTop:'⛰️', scrollBottom:'🌱' },
        anime:    { settings:'✨', section:'📑', autoscroll:'🎵', scrollTop:'↑',  scrollBottom:'↓' },
        space:    { settings:'🛸', section:'🌌', autoscroll:'🚀', scrollTop:'🛰️', scrollBottom:'🌠' },
        sunset:   { settings:'🌅', section:'🌇', autoscroll:'🌤️', scrollTop:'☀️', scrollBottom:'🌙' },
        ocean:    { settings:'🐚', section:'🐬', autoscroll:'🌊', scrollTop:'⛵', scrollBottom:'🐋' }
    },
    /* 11 套主题 */
    themes: {
        minimal: { name:{en:'Minimal',zh:'简约风格'}, bgColor:'#2c2c2e', hoverColor:'#444', activeColor:'var(--enh-nav-theme)', textColor:'#ffffff', shadow:'0 4px 12px rgba(0,0,0,0.3)', panelBg:'rgba(28,28,30,0.88)', panelBorder:'1px solid rgba(255,255,255,0.18)', selectColor:'rgba(255,255,255,0.15)' },
        colorful:{ name:{en:'Colorful',zh:'多彩风格'}, bgColor:'linear-gradient(135deg,#ff9a9e 0%,#fad0c4 100%)', hoverColor:'linear-gradient(135deg,#ff6a6e 0%,#f8c0b4 100%)', activeColor:'linear-gradient(135deg,#ff4b50 0%,#f6b0a0 100%)', textColor:'#4a2d7a', shadow:'0 8px 16px rgba(124,77,255,0.35)', panelBg:'linear-gradient(135deg,#f3e7ff 0%,#fde2e4 100%)', panelBorder:'1px solid rgba(124,77,255,0.3)', selectColor:'rgba(255,255,255,0.5)' },
        tech:    { name:{en:'Tech',zh:'科技风格'}, bgColor:'rgba(0,20,40,0.85)', hoverColor:'rgba(0,100,200,0.85)', activeColor:'var(--enh-nav-theme)', textColor:'#00e5ff', shadow:'0 0 15px rgba(0,229,255,0.5)', panelBg:'rgba(0,30,60,0.96)', panelBorder:'1px solid rgba(0,229,255,0.5)', selectColor:'rgba(255,255,255,0.15)' },
        forest:  { name:{en:'Forest',zh:'森林风格'}, bgColor:'linear-gradient(135deg,#43e97b 0%,#38f9d7 100%)', hoverColor:'linear-gradient(135deg,#3ad56f 0%,#2fe0c8 100%)', activeColor:'linear-gradient(135deg,#2ed573 0%,#1ed6c8 100%)', textColor:'#004d40', shadow:'0 6px 14px rgba(0,77,64,0.35)', panelBg:'linear-gradient(135deg,#e0f7ef 0%,#d7f0e9 100%)', panelBorder:'1px solid rgba(0,77,64,0.3)', selectColor:'rgba(255,255,255,0.5)' },
        anime:   { name:{en:'Cute',zh:'可爱风格'}, bgColor:'linear-gradient(135deg,#ffcbf2 0%,#e0c3fc 100%)', hoverColor:'linear-gradient(135deg,#ffafcc 0%,#cdb4db 100%)', activeColor:'linear-gradient(135deg,#ff85a1 0%,#b8a1d9 100%)', textColor:'#a1256b', shadow:'0 8px 20px rgba(255,0,110,0.3)', panelBg:'linear-gradient(135deg,#fdeff9 0%,#f3e8ff 100%)', panelBorder:'1px solid rgba(255,0,110,0.25)', selectColor:'rgba(255,255,255,0.5)' },
        space:   { name:{en:'Space',zh:'深空风格'}, bgColor:'linear-gradient(135deg,#0f0c29 0%,#302b63 50%,#24243e 100%)', hoverColor:'linear-gradient(135deg,#1a153e 0%,#3c3570 50%,#2d2950 100%)', activeColor:'linear-gradient(135deg,#241f4d 0%,#463d85 50%,#353153 100%)', textColor:'#ffffff', shadow:'0 8px 20px rgba(100,80,255,0.45)', panelBg:'linear-gradient(135deg,#1a153e 0%,#3c3570 100%)', panelBorder:'1px solid rgba(163,161,247,0.3)', selectColor:'rgba(255,255,255,0.15)' },
        sunset:  { name:{en:'Sunset',zh:'日落风格'}, bgColor:'linear-gradient(135deg,#ff7e5f 0%,#feb47b 100%)', hoverColor:'linear-gradient(135deg,#ff6b4a 0%,#fea566 100%)', activeColor:'linear-gradient(135deg,#ff5c38 0%,#fe9a52 100%)', textColor:'#3a1c00', shadow:'0 8px 20px rgba(255,126,95,0.4)', panelBg:'linear-gradient(135deg,#ffe8d6 0%,#ffd9c2 100%)', panelBorder:'1px solid rgba(139,69,19,0.3)', selectColor:'rgba(255,255,255,0.5)' },
        ocean:   { name:{en:'Ocean',zh:'海洋风格'}, bgColor:'linear-gradient(135deg,#1f6fd6 0%,#0a9aa8 100%)', hoverColor:'linear-gradient(135deg,#3a9cfc 0%,#00d9e6 100%)', activeColor:'linear-gradient(135deg,#2b8dfa 0%,#00c0cc 100%)', textColor:'#ffffff', shadow:'0 8px 20px rgba(0,105,148,0.4)', panelBg:'linear-gradient(135deg,#e0f4fb 0%,#d6ecf7 100%)', panelBorder:'1px solid rgba(0,105,148,0.3)', selectColor:'rgba(255,255,255,0.5)' },
        rose:    { name:{en:'Rose',zh:'玫瑰风格'}, bgColor:'linear-gradient(135deg,#f472b6 0%,#fb7185 100%)', hoverColor:'linear-gradient(135deg,#ec4899 0%,#f43f5e 100%)', activeColor:'linear-gradient(135deg,#db2777 0%,#e11d48 100%)', textColor:'#4c0519', shadow:'0 8px 18px rgba(219,39,119,0.32)', panelBg:'rgba(255,241,246,0.92)', panelBorder:'1px solid rgba(219,39,119,0.28)', selectColor:'rgba(255,255,255,0.55)' },
        midnight:{ name:{en:'Midnight',zh:'午夜风格'}, bgColor:'rgba(17,24,39,0.92)', hoverColor:'rgba(30,41,59,0.95)', activeColor:'var(--enh-nav-theme)', textColor:'#e2e8f0', shadow:'0 8px 22px rgba(2,6,23,0.55)', panelBg:'rgba(15,23,42,0.92)', panelBorder:'1px solid rgba(148,163,184,0.28)', selectColor:'rgba(255,255,255,0.12)' },
        sand:    { name:{en:'Sand',zh:'暖沙风格'}, bgColor:'linear-gradient(135deg,#e7d3b3 0%,#d6bf9a 100%)', hoverColor:'linear-gradient(135deg,#dec6a2 0%,#cbb188 100%)', activeColor:'linear-gradient(135deg,#c89b62 0%,#b08350 100%)', textColor:'#3f2d1b', shadow:'0 6px 16px rgba(96,64,32,0.28)', panelBg:'rgba(250,245,235,0.92)', panelBorder:'1px solid rgba(120,88,52,0.28)', selectColor:'rgba(255,255,255,0.55)' }
    },
    i18n: {
        zh: {
            autoScroll:'自动滚动', pauseAutoScroll:'暂停滚动', autoScrollStandby:'已到底部 · 等待新内容（点击停止）', sectionNav:'章节导航', settings:'设置',
            scrollToTop:'滚动到顶部', scrollToBottom:'滚动到底部',
            mainBtnHint:'点击上半区回顶部 · 点击下半区到底部',
            lazyTopHint:'点击回当前顶 · 长按加载更早历史到真顶',
            lazyTopAuto:'自动', lazyTopAutoTip:'恢复为按平台默认', lazyTopAutoDetectedTip:'已自动识别为懒加载历史；点击清除自动标记并恢复平台默认',
            ringHud:'跳至 {p}%', undoBarText:'已跳转', undoJump:'撤销',
            virtualSeekStatus:'正在定位…', virtualSeekNotFound:'未找到目标，已回到原位置',
            trueTopLoading:'加载更早历史 · 第 {n} 轮 · 滚动或点击取消',
            settingsTitle:'设置', showHideButtons:'显示/隐藏功能按钮',
            setTabGeneral:'常规', setTabButtons:'按钮', behaviorSettings:'滚动行为',
            showAutoScrollButton:'自动滚动', showSectionNavButton:'章节导航', showProgressIndicator:'显示进度指示器',
            alwaysShowButtons:'常驻显示按钮', restoreScrollPos:'记忆阅读位置', language:'语言', themeColor:'主题颜色',
            themeStyle:'主题风格', scrollSpeed:'自动滚动速度',
            speedValue:(v)=>{ v=Number(v)||5; const label=v<=2?'很慢':v<=4?'慢':v<=6?'中等':v<=8?'快':'很快'; return v.toFixed(1)+'× · '+label; },
            navTitle:'章节', noHeadings:'未找到章节标题。', iconSet:'图标风格',
            filterSections:'筛选章节…', noMatches:'没有匹配的章节。', moreItems:'显示更多',
            pinPanel:'固定面板（点击章节后保持展开）', unpinPanel:'取消固定（点击章节后自动收起）',
            collapseSections:'全部折叠', expandSections:'全部展开', close:'关闭',
            groupCollapseAll:'折叠全部分组', groupExpandAll:'展开全部分组', toggleGroup:'展开/折叠分组',
            iconSetMinimal:'简约', iconSetColorful:'多彩', iconSetTech:'科技', iconSetForest:'森林',
            iconSetAnime:'可爱', iconSetSpace:'深空', iconSetSunset:'日落', iconSetOcean:'海洋',
            buttonPosition:'按钮位置', positionBottomRight:'右下', positionTopRight:'右上', positionMiddleRight:'右中',
            hotkeyScroll:'{mod}+↑/↓ : 滚动页面', hotkeySection:'{mod}+J/K : 下一/上一章节', hotkeyDebug:'{mod}+M : 开发者探测面板',
            escClose:'Esc 关闭', hotkeysOff:'快捷键已关闭（可在高级设置开启）',
            hotkeySettings:'快捷键', enableHotkeys:'启用快捷键', hotkeyModifier:'修饰键',
            hotkeyMap:'{mod}+M 面板 · {mod}+↑/↓ 翻页 · {mod}+J/K 跳章节',
            enableHotkeysTip:'开启后上述组合键生效；关闭后全部快捷键（含 {mod}+M）停用',
            hotkeyModifierTip:'与 M、↑/↓、J/K 组合使用的修饰键',
            modifierAlt:'Alt', modifierCtrl:'Ctrl', modifierShift:'Shift', modifierMeta:'Meta',
            mainBtnMode:'主按钮形态', mainBtnModeCapsule:'垂直胶囊（防误触）', mainBtnModeCompact:'悬停展开式',
            newContentAlert:'新回复提醒', showPrevUserButton:'「跳到我的上一问」按钮',
            prevUser:'跳到我的上一问', prevUserNone:'未识别到你的提问（该站点暂不支持）',
            wheelProxy:'悬停滚轮代理', scrollKeyForward:'键盘滚动转发',
            star:'星标', starred:'星标章节', codeBlock:'代码块', tableBlock:'表格',
            perSiteConfig:'按站点记忆配置', perSiteHint:'已开启：本站点的位置/主题/语言等将单独记忆',
            copyMd:'下载 Markdown', showCopyMdButton:'「下载 Markdown」按钮', emojiArrowLabel:'emoji 上下箭头（替代双箭头）',
            mdLabelUser:'🙋 用户输入', mdLabelAI:'🤖 AI 输出', mdLabelThink:'💭 思考过程',
            userTocMax:'目录对话分割上限', lazyTopLabel:'懒加载历史迭代跳顶',
            toastMdSaved:'已开始下载 Markdown（{n} 字符）', toastMdSavedPlain:'未能解析为 Markdown，已按纯文本下载',
            toastMdLoading:'正在加载完整对话（{i}/{n}）…', toastMdLoadingRetry:'正在补抓未加载的轮次（{i}/{n}）…', toastMdNative:'正在尝试站点自带的「复制为 Markdown」…', toastMdLoadingHistory:'正在加载完整历史…', toastMdPartial:'已开始下载 Markdown，但有 {n} 轮内容未能加载', toastMdIncomplete:'已开始下载 Markdown，但历史可能未完全加载', toastMdCancelled:'已取消导出 Markdown', exportCancel:'点击取消', exportCancelTitle:'取消 Markdown 导出',
            toastMdCopied:'已复制 Markdown（{n} 字符）',
            positionFree:'自定义拖放', dragHint:'拖动主按钮到任意位置，松手即保存',
            themeAuto:'自动（跟随站点深浅）',
            toastSaved:'自定义选择器已保存！滚动导航将使用该容器。', toastApplied:'选择器已应用！可以关闭面板了。',
            toastCleared:'已清除自定义选择器，使用默认容器。', toastFound:'已找到元素并高亮！', toastNotFound:'没有元素匹配该选择器。', toastMultiple:'该选择器命中 {n} 个元素，无法唯一确定。',
            toastEmptySel:'请输入选择器。', toastNotScrollable:'注意：该元素当前不可垂直滚动，可能无效。', toastCopied:'已复制',
            toastExported:'设置已复制到剪贴板', toastJsonConsole:'无法写入剪贴板，已将配置 JSON 输出到控制台', toastImported:'设置已导入，即将刷新生效', toastImportFail:'导入失败：JSON 格式不正确',
            importPrompt:'粘贴要导入的设置 JSON：', importBtn:'导入配置', exportJson:'导出配置', resetBtn:'重置设置',
            importCancel:'取消', importConfirm:'确认导入', importEmpty:'请先粘贴要导入的设置 JSON',
            exportTip:'将全部设置（含各站点配置）以 JSON 复制到剪贴板', importTip:'粘贴 JSON 后覆盖全部设置（未包含的项恢复默认）并刷新生效', resetTip:'恢复所有默认值，并清除自定义容器/消息标记选择器', resetConfirmInline:'再点一次确认重置',
            devPanelTitle:'容器探测与高级设置', advancedEntry:'容器探测与高级设置',
            uiFont:'界面字体', uiFontSystem:'系统默认', uiFontModern:'现代无衬线', uiFontWenkai:'霞鹜文楷', uiFontSerif:'衬线宋体', uiFontMono:'等宽',
            devTabDetect:'容器探测', devTabAdvanced:'高级设置',
            devGroupAppearance:'外观样式', devGroupButtons:'悬浮按钮',
            devCurrent:'当前容器', devReset:'重置', devPlaceholder:'输入 CSS 选择器进行测试/保存', devTest:'测试', devSimplify:'精简', devPick:'点选',
            devPickHint:'点选模式：移动鼠标高亮页面元素，点击填充选择器；Esc 取消', devPicked:'已拾取选择器', devPickedMany:'已拾取同类选择器（匹配 {n} 处）',
            devUserMsgLabel:'用户消息标记', devAiMsgLabel:'AI 回复标记', devThinkMsgLabel:'思考过程标记（导出折叠）', devMsgPlaceholder:'输入消息气泡的 CSS 选择器', devThinkPlaceholder:'输入思考过程容器的 CSS 选择器（导出时折叠为 details）',
            devRecCodes:'预设', devChipBuiltIn:'内置', devChipGeneric:'通用', devChipAuto:'自动',
            devChipAutoTitle:'按同类消息的公共特征自动生成推荐选择器',
            userTurnItem:'用户提问',
            devSimplifyTip:'自动改写为更短且稳健的选择器',
            toastSimplified:'已精简为最短唯一选择器（字符数）:', toastNoShorter:'没有更短的唯一选择器，保持原样。',
            devSave:'保存', devCopy:'复制 CSS', devUse:'设为容器', devActiveBadge:'生效中', devNone:'未找到可垂直滚动的容器。', devCandidates:'探测到的候选滚动容器',
            devStatusPlatform:'平台', devStatusContainer:'滚动容器', devStatusHeadings:'章节标题', devStatusUserMsgs:'用户消息', devStatusAiMsgs:'AI 回复', devStatusThinkMsgs:'思考过程',
            devStatusPseudo:'伪标题', devStatusViaSelector:'选择器', devStatusViaGeometry:'几何兜底', devStatusCustom:'自定义', devStatusAuto:'自动侦测', devStatusNone:'—', devStatusRefOnly:'参考适配，未实测',
            devListMeta:'可视 {v}px · 总高 {h}px · 可滚 {s}px',
            katexCopy:'复制', katexCopied:'已复制', katexError:'失败'
        },
        en: {
            autoScroll:'Auto-Scroll', pauseAutoScroll:'Pause Auto-Scroll', autoScrollStandby:'At bottom · waiting for new content (click to stop)', sectionNav:'Section Nav', settings:'Settings',
            scrollToTop:'Scroll to Top', scrollToBottom:'Scroll to Bottom',
            mainBtnHint:'Click top half for top · bottom half for bottom',
            lazyTopHint:'Click: top of loaded content · Long-press: load earlier history to true top',
            lazyTopAuto:'Auto', lazyTopAutoTip:'Reset to platform default', lazyTopAutoDetectedTip:'Auto-detected lazy-loaded history; click to clear the auto flag and restore platform default',
            ringHud:'Jump to {p}%', undoBarText:'Jumped', undoJump:'Undo',
            virtualSeekStatus:'Locating…', virtualSeekNotFound:'Target not found — returned to the original position',
            trueTopLoading:'Loading earlier history · round {n} · scroll or click to cancel',
            settingsTitle:'Settings', showHideButtons:'Show/Hide Buttons',
            setTabGeneral:'General', setTabButtons:'Buttons', behaviorSettings:'Scroll Behavior',
            showAutoScrollButton:'Auto-Scroll', showSectionNavButton:'Section Nav', showProgressIndicator:'Show Progress Indicator',
            alwaysShowButtons:'Always Show Buttons', restoreScrollPos:'Remember Reading Position', language:'Language', themeColor:'Theme Color',
            themeStyle:'Theme Style', scrollSpeed:'Auto-Scroll Speed',
            speedValue:(v)=>{ v=Number(v)||5; const label=v<=2?'Very Slow':v<=4?'Slow':v<=6?'Medium':v<=8?'Fast':'Very Fast'; return v.toFixed(1)+'× · '+label; },
            navTitle:'Sections', noHeadings:'No section headings found.', iconSet:'Icon Style',
            filterSections:'Filter sections…', noMatches:'No matching sections.', moreItems:'Show more',
            pinPanel:'Pin panel (stay open after jumping)', unpinPanel:'Unpin panel (collapse after jumping)',
            collapseSections:'Collapse all', expandSections:'Expand all', close:'Close',
            groupCollapseAll:'Collapse all groups', groupExpandAll:'Expand all groups', toggleGroup:'Toggle group',
            iconSetMinimal:'Minimal', iconSetColorful:'Colorful', iconSetTech:'Tech', iconSetForest:'Forest',
            iconSetAnime:'Cute', iconSetSpace:'Space', iconSetSunset:'Sunset', iconSetOcean:'Ocean',
            buttonPosition:'Button Position', positionBottomRight:'Bottom Right', positionTopRight:'Top Right', positionMiddleRight:'Middle Right',
            hotkeyScroll:'{mod}+↑/↓ : Scroll page', hotkeySection:'{mod}+J/K : Next/Prev section', hotkeyDebug:'{mod}+M : Dev detector panel',
            escClose:'Esc Close', hotkeysOff:'Hotkeys are off — enable in Advanced',
            hotkeySettings:'Hotkeys', enableHotkeys:'Enable Hotkeys', hotkeyModifier:'Modifier',
            hotkeyMap:'{mod}+M panel · {mod}+↑/↓ page · {mod}+J/K sections',
            enableHotkeysTip:'Turn off to disable ALL shortcuts incl. {mod}+M',
            hotkeyModifierTip:'Modifier combined with M, ↑/↓ and J/K',
            modifierAlt:'Alt', modifierCtrl:'Ctrl', modifierShift:'Shift', modifierMeta:'Meta',
            mainBtnMode:'Main button mode', mainBtnModeCapsule:'Vertical capsule (anti-misclick)', mainBtnModeCompact:'Hover expand',
            newContentAlert:'New reply alert', showPrevUserButton:'Last-question jump button',
            prevUser:'Jump to my last question', prevUserNone:'No user messages detected (site unsupported)',
            wheelProxy:'Wheel proxy on hover', scrollKeyForward:'Forward scroll keys',
            star:'Star section', starred:'Starred', codeBlock:'Code block', tableBlock:'Table',
            perSiteConfig:'Per-site config', perSiteHint:'On: this site now remembers its own position/theme/language',
            copyMd:'Download Markdown', showCopyMdButton:'Download-Markdown button', emojiArrowLabel:'Emoji up/down arrow (replaces dual arrows)',
            mdLabelUser:'🙋 User', mdLabelAI:'🤖 AI', mdLabelThink:'💭 Thinking',
            userTocMax:'Max user-turn rows in section nav', lazyTopLabel:'Iterative true-top on lazy-load sites',
            toastMdSaved:'Markdown download started ({n} chars)', toastMdSavedPlain:'Could not parse as Markdown, downloaded as plain text',
            toastMdLoading:'Loading full conversation ({i}/{n})…', toastMdLoadingRetry:'Loading missing turns ({i}/{n})…', toastMdNative:'Trying the site\'s built-in "Copy as Markdown"…', toastMdLoadingHistory:'Loading full history…', toastMdPartial:'Markdown download started, but {n} turns could not be loaded', toastMdIncomplete:'Markdown download started, but history may be incomplete', toastMdCancelled:'Markdown export cancelled', exportCancel:'Click to cancel', exportCancelTitle:'Cancel Markdown export',
            toastMdCopied:'Markdown copied ({n} chars)',
            positionFree:'Custom (drag)', dragHint:'Drag the main button anywhere — position is saved on release',
            themeAuto:'Auto (follow site)',
            toastSaved:'Custom selector saved! The scroll navigation will now use this container.', toastApplied:'Selector applied! You can close the panel now.',
            toastCleared:'Custom selector cleared. Using default.', toastFound:'Element found and highlighted!', toastNotFound:'No element matches this selector.', toastMultiple:'This selector matches {n} elements — not unique.',
            toastEmptySel:'Please enter a selector.', toastNotScrollable:'Note: element is not vertically scrollable right now, may not work.', toastCopied:'Copied',
            toastExported:'Settings copied to clipboard', toastJsonConsole:'Clipboard unavailable — settings JSON printed to console', toastImported:'Settings imported, reloading...', toastImportFail:'Import failed: invalid JSON',
            importPrompt:'Paste settings JSON to import:', importBtn:'Import Config', exportJson:'Export Config', resetBtn:'Reset Settings',
            importCancel:'Cancel', importConfirm:'Import', importEmpty:'Paste the settings JSON first',
            exportTip:'Copies all settings (incl. all site profiles) as JSON to the clipboard', importTip:'Paste JSON to overwrite all settings (missing keys reset to defaults), then reloads', resetTip:'Restore all defaults and clear custom container/message-marker selectors', resetConfirmInline:'Click again to confirm reset',
            devPanelTitle:'Detector & Advanced Settings', advancedEntry:'Detector & Advanced Settings',
            uiFont:'UI Font', uiFontSystem:'System', uiFontModern:'Modern', uiFontWenkai:'WenKai', uiFontSerif:'Serif', uiFontMono:'Mono',
            devTabDetect:'Detector', devTabAdvanced:'Advanced',
            devGroupAppearance:'Appearance', devGroupButtons:'Floating buttons',
            devCurrent:'Current Container', devReset:'Reset', devPlaceholder:'Enter CSS selector to test/save', devTest:'Test', devSimplify:'Simplify', devPick:'Pick',
            devPickHint:'Pick mode: hover to highlight, click an element to fill the selector; Esc to cancel', devPicked:'Selector picked', devPickedMany:'Picked selector ({n} matches)',
            devUserMsgLabel:'User-msg marker', devAiMsgLabel:'AI-reply marker', devThinkMsgLabel:'Thinking block marker (folded on export)', devMsgPlaceholder:'Enter CSS selector for message bubbles', devThinkPlaceholder:'CSS selector for reasoning blocks (folded into details on export)',
            devRecCodes:'Presets', devChipBuiltIn:'Built-in', devChipGeneric:'Generic', devChipAuto:'Auto',
            devChipAutoTitle:'Derive a recommended selector from common traits of the detected messages',
            userTurnItem:'User message',
            devSimplifyTip:'Rewrite into a shorter, robust selector',
            toastSimplified:'Simplified to shortest unique selector (chars):', toastNoShorter:'No shorter unique selector found, kept as is.',
            devSave:'Save', devCopy:'Copy CSS', devUse:'Set as container', devActiveBadge:'Active', devNone:'No vertically scrollable container found.', devCandidates:'Detected scrollable containers',
            devStatusPlatform:'Platform', devStatusContainer:'Scroll container', devStatusHeadings:'Headings', devStatusUserMsgs:'User messages', devStatusAiMsgs:'AI replies', devStatusThinkMsgs:'Thinking blocks',
            devStatusPseudo:'pseudo', devStatusViaSelector:'selector', devStatusViaGeometry:'geometric', devStatusCustom:'custom', devStatusAuto:'auto-detected', devStatusNone:'—', devStatusRefOnly:'reference adaptation · not live-tested',
            devListMeta:'Visible {v}px · Total {h}px · Scrollable {s}px',
            katexCopy:'Copy', katexCopied:'Copied', katexError:'Error'
        }
    }
};

/* ============================================================================
   2. STATE
   ============================================================================ */
let STATE = {
    isAutoScrolling:false, autoScrollStandby:false, autoScrollStandbyArmed:false, autoScrollStandbyTimer:null, lastContentMutationTs:0, isKeyBound:false, autoScrollRaf:null,
    scrollContainer:null, scrollBoundElement:null, scrollTargetWasWindow:false,
    settings:{}, currentPlatform:'generic',
    retryCount:0, maxRetries:6,
    lastHref:location.href, lastKaTeXScanTs:0, suppressSaveUntil:0, routePending:false, routeSeq:0,
    sectionCache:null, sectionHeadings:[], sectionHeadingItems:[], sectionCollapsed:false, collapsedGroups:new Set(),
    /* TOC 持久累积：内存 Map / 当前桶键 / 上次落盘时间 / 脏标记 */
    tocStore:null, tocBucket:'', lastTocPersistTs:0, tocDirty:false,
    /* 未硬编码为虚拟列表的平台：滚动中观察到已挂载提问/标题被卸载时，本会话自动启用分段寻回 */
    virtualProbe:null, virtualEvidenceBucket:'',
    domDirty:true, headingDirty:true, sectionLastScrollHeight:-1, highlightTs:0, highlightTimer:null,
    sectionPinned:true, sectionQuery:'', lastActiveSectionIdx:-1,
    sectionHasMore:false, sectionSearchFullRender:false, /* 目录是否因渲染上限截断 / 搜索时是否临时全量渲染 */
    lastSectionRefreshTs:0, sectionRefreshTimer:null,
    scrollUpdateScheduled:false, observerScheduled:false, observerPendingNodes:null,
    lastPosSaveTs:0, posSaveTimer:null, posScrollActivityTs:0, lastRestoredHref:null, restoredContainer:null, restoreLocked:false, restoreTimers:[],
    /* 边缘跳转：instant + 手势解锁 + 短时抗回弹 */
    edgeGuardCleanup:null, userInteractedHref:null,
    outsideClickBound:false, pagehideBound:false,
    mainBtnZone:null,
    /* 新回复提示 / 上一问跳转 / 自由拖拽 / 主题自动跟随 */
    newContentPending:false, growthH:null, growthEl:null, growthTailEl:null, growthTailLen:0, wasNearBottom:true,
    /* 尾部长度增量追踪（MutationRecord 增量 + 周期性校准，替代每 tick 全量 textContent 序列化） */
    tailTrackEl:null, tailTrackLen:0, tailTrackDelta:0, tailCalibTs:0,
    /* 内容变更批次计数（1200ms 窗口内 ≥3 批视为正在流式输出；单次 DOM 注入仍按空闲期处理，立即重建） */
    mutBurstTs:0, mutBurstCount:0,
    /* 平台选择器失效时的自动容器兜底（带节流，避免每 tick 全页重扫） */
    autoDetectTs:0, autoDetectResult:null,
    /* 懒惰顶部自动识别：最近一次贴顶时间 + 容器首内容签名（识别顶部 prepend 增长） */
    lastNearTopTs:0, autoLazySigC:null, autoLazySigEl:null, autoLazySigLen:0, autoLazySigTs:0, autoLazyHits:0, autoLazyLastGrowTs:0, autoLazyHitEl:null,
    /* 滚动热路径 DOM 写入缓存（值不变不碰 DOM）；UI 重建时在 createUI 里复位 */
    lastUiPercent:-1, lastAtTop:null, lastAtBottom:null, lastHasNew:null, lastNoProg:null, uiRefs:null,
    /* 内存缓存：阅读位置 map / 自动懒顶侦测 / 目录桶 meta；避免热路径反复 GM_getValue+JSON.parse */
    posMapCache:null, autoLazyCache:null, tocMetaCache:null, ownNodeCache:new WeakMap(),
    /* 反向滚动容器判定缓存（getComputedStyle 每帧调用太贵） */
    revEl:null, revVal:false,
    escPanelBound:false,
    /* 性能缓存：伪标题判定（WeakMap→p）/ 文档序标题快照 / 几何兜底用户消息扫描结果 / 标题扫描缓存（签名+位置） */
    pseudoCache:null, docHeadings:null, docHeadingsEl:null, geoMsgCache:null,
    contentEpoch:0, headingScanCache:null, headingStyleCache:null, sectionRenderLimit:0, anchorTextCache:null,
    /* 长按分层（lazyTop 平台）：上半区单击=回当前已加载顶；贴顶再点/长按=迭代加载到真顶 */
    lpTimer:null, lpFired:false, lpPointerId:null, lpStart:null,
    /* 目录悬停高亮当前命中的页面标题元素（列表重建时兜底清掉，防旧高亮残留） */
    sectionHoverEl:null,
    prevUserDim:null, prevUserCheckTs:0,
    dragEdit:false, dragging:false, dragMoved:false, dragPointerId:null, dragStart:null, dragGrab:null,
    /* 圆环进度跳转（点击/拖动环带按角度跳位置） */
    ringPending:null, ringDrag:false, ringConsumed:false, ringStartTop:0, ringLastTargetTop:null,
    /* 跳转撤销条：记录最近一次主按钮/上一问/圆环拖拽跳转前的原始 scrollTop */
    undoJump:null, undoTimer:null,
    tooltipBtn:null, exportRunning:false,
    /* SPA 路由拦截 / 容器尺寸观察 */
    spaBound:false, containerRO:null, containerCheckTs:0,
    siteThemeLight:null, panelIsLight:false, themeCheckTs:0, freeResizeBound:false,
    starCache:null, debugSelCache:null,
    /* 虚拟滚动自建索引（观察式）：用户提问缓存 / 定时采样 / 寻回与落点校正 */
    promptStore:null, promptBucket:'', promptDirty:false, lastPromptPersistTs:0, anchorSampleTimer:null, anchorSampleLastTs:0, anchorSampleIdleCancel:null, lastScrollActivityTs:0, landingGuardCleanup:null, virtualSeek:null,
    /* 网页点选拾取器：捕获阶段高亮并拾取被点元素 → 回填对应选择器输入框 */
    pickerActive:false, pickerInput:null, pickerOverlay:null, pickerHandlers:null,
};

/* ============================================================================
   3. VALIDATORS & UTILS
   ============================================================================ */
function t(key){ const d=CONFIG.i18n[STATE.settings.language]||CONFIG.i18n.en; return d[key]!==undefined?d[key]:CONFIG.i18n.en[key]; }
function normalizeBoolean(v,f){ if(typeof v==='boolean')return v; if(v==='true'||v===1||v==='1')return true; if(v==='false'||v===0||v==='0')return false; return f; }
function normalizeNumber(v,min,max,f){ const n=Number(v); if(!Number.isFinite(n))return f; return Math.min(max,Math.max(min,n)); }
function sanitizeColor(v,f){
    const s=typeof v==='string'?v.trim():'';
    if(!s||s.length>COLOR_MAX_LENGTH)return f;
    if(/[;{}<>"'\\]/.test(s))return f;
    try{ if(window.CSS&&typeof CSS.supports==='function'&&CSS.supports('color',s))return s; }catch(e){}
    return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)?s:f;
}
function sanitizeButtonPosition(v){ return BUTTON_POSITION_SET.has(v)?v:CONFIG.defaults.buttonPosition; }
function normalizeSelector(v){
    if(typeof v!=='string')return null;
    const s=v.trim();
    if(!s||s.length>SELECTOR_MAX_LENGTH)return null;
    /* 语法校验用空 fragment，不做全文档查询。所有调用方拿到返回值后都会自己再查一次，
       没有任何调用方依赖「此刻能匹配到元素」——语义与 document.querySelector 校验完全等价 */
    try{ document.createDocumentFragment().querySelector(s); return s; }catch(e){ return null; }
}
function safeQuerySelector(s,root){ if(typeof s!=='string'||!s)return null; try{ return (root||document).querySelector(s); }catch(e){ return null; } }
function normalizeSettings(raw){
    const d=CONFIG.defaults, src=raw&&typeof raw==='object'?raw:{};
    return {
        showAutoScrollBtn:normalizeBoolean(src.showAutoScrollBtn,d.showAutoScrollBtn),
        showSectionNavBtn:normalizeBoolean(src.showSectionNavBtn,d.showSectionNavBtn),
        language:Object.prototype.hasOwnProperty.call(CONFIG.i18n,src.language)?src.language:d.language,
        themeColor:sanitizeColor(src.themeColor,d.themeColor),
        iconSet:(ICON_ALIASES[src.iconSet]&&!CONFIG.iconSets[src.iconSet])?ICON_ALIASES[src.iconSet]:(Object.prototype.hasOwnProperty.call(CONFIG.iconSets,src.iconSet)?src.iconSet:d.iconSet),
        themeStyle:(src.themeStyle==='auto'?'auto':(THEME_ALIASES[src.themeStyle]&&!CONFIG.themes[src.themeStyle])?THEME_ALIASES[src.themeStyle]:(Object.prototype.hasOwnProperty.call(CONFIG.themes,src.themeStyle)?src.themeStyle:d.themeStyle)),
        scrollSpeed:normalizeNumber(src.scrollSpeed,1,10,d.scrollSpeed),
        showProgressIndicator:normalizeBoolean(src.showProgressIndicator,d.showProgressIndicator),
        alwaysShowButtons:normalizeBoolean(src.alwaysShowButtons,d.alwaysShowButtons),
        buttonPosition:sanitizeButtonPosition(src.buttonPosition||d.buttonPosition),
        restoreScrollPos:normalizeBoolean(src.restoreScrollPos,d.restoreScrollPos),
        uiFont:Object.prototype.hasOwnProperty.call(FONT_PRESETS,src.uiFont)?src.uiFont:d.uiFont,
        enableHotkeys:normalizeBoolean(src.enableHotkeys,d.enableHotkeys),
        hotkeyModifier:HOTKEY_MODIFIER_SET.has(src.hotkeyModifier)?src.hotkeyModifier:d.hotkeyModifier,
        mainBtnMode:MAIN_BTN_MODE_SET.has(src.mainBtnMode)?src.mainBtnMode:d.mainBtnMode,
        showNewContentBadge:normalizeBoolean(src.showNewContentBadge,d.showNewContentBadge),
        showPrevUserBtn:normalizeBoolean(src.showPrevUserBtn,d.showPrevUserBtn),
        enableWheelProxy:normalizeBoolean(src.enableWheelProxy,d.enableWheelProxy),
        forwardScrollKeys:normalizeBoolean(src.forwardScrollKeys,d.forwardScrollKeys),
        perSiteConfig:normalizeBoolean(src.perSiteConfig,d.perSiteConfig),
        showCopyMdBtn:normalizeBoolean(src.showCopyMdBtn,d.showCopyMdBtn),
        emojiArrow:normalizeBoolean(src.emojiArrow,d.emojiArrow),
        userTocMax:normalizeNumber(src.userTocMax,20,500,d.userTocMax),
        lazyTop:(src.lazyTop===null||src.lazyTop===undefined||src.lazyTop==='')?null:normalizeBoolean(src.lazyTop,null)
    };
}
let navPolicy=null;
function setSafeHTML(el,html){
    const s=String(html==null?'':html);
    if(window.trustedTypes&&window.trustedTypes.createPolicy&&navPolicy!==false){
        if(!navPolicy){ try{ navPolicy=window.trustedTypes.createPolicy('aiChatNavPolicy',{createHTML:x=>x}); }catch(e){ navPolicy=false; } }
        if(navPolicy){ el.innerHTML=navPolicy.createHTML(s); return; }
    }
    try{ el.innerHTML=s; }
    catch(e){
        const parsed=new DOMParser().parseFromString('<!doctype html><body>'+s,'text/html');
        el.replaceChildren(...Array.from(parsed.body.childNodes,n=>document.importNode(n,true)));
    }
}
let toastTimer=null, toastQueue=[], toastShowing=false, toastCurrent=null;
/* 五枚悬浮药丸统一建节点（toast / 真顶进度 / 圆环 HUD / Tooltip / 撤销条） */
function ensurePill(id,role,ariaLive){
    let el=document.getElementById(id);
    if(!el){
        el=document.createElement('div');
        el.id=id;
        if(role)el.setAttribute('role',role);
        if(ariaLive)el.setAttribute('aria-live',ariaLive);
        (document.body||document.documentElement).appendChild(el);
    }
    return el;
}
function showToast(msg){
    if(!msg)return;
    if(toastQueue[toastQueue.length-1]===msg)return; /* 连续相同消息不重复排队 */
    if(toastShowing&&toastQueue.length===0&&toastCurrent===msg)return; /* 正在显示的同一条消息：不熬过 2.5s 再重播一遍 */
    if(toastQueue.length>=3)toastQueue.shift();       /* 防止短时间堆积 */
    toastQueue.push(msg);
    if(!toastShowing)drainToastQueue();
}
function drainToastQueue(){
    const msg=toastQueue.shift();
    if(msg===undefined){ toastShowing=false; toastCurrent=null; return; }
    toastShowing=true; toastCurrent=msg;
    const el=ensurePill('enh-nav-toast','status','polite');
    el.textContent=msg; el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{ el.classList.remove('visible'); setTimeout(drainToastQueue,180); },2500);
}
/* 真顶迭代进度条（独立于队列式 toast，可在迭代期间持续更新、cleanup 立即收起）；
   导出扫描期间额外作为可点击/可键盘触发的取消入口 */
function bindTrueTopStatusCancel(el){
    if(!el||el.dataset.cancelBound)return;
    el.dataset.cancelBound='1';
    const cancel=()=>{ if(STATE.exportRunning)STATE.exportCancelled=true; };
    el.addEventListener('click',cancel);
    el.addEventListener('keydown',e=>{
        if(!STATE.exportRunning||(e.key!=='Enter'&&e.key!==' '))return;
        e.preventDefault(); cancel();
    });
}
function showTrueTopStatus(msg){
    if(!msg)return;
    const el=ensurePill('enh-nav-truetop-status','status','polite');
    bindTrueTopStatusCancel(el);
    const cancelable=!!STATE.exportRunning;
    el.classList.toggle('enh-export-cancellable',cancelable);
    el.textContent='';
    el.appendChild(document.createTextNode(msg));
    if(cancelable){
        const hint=document.createElement('span');
        hint.className='enh-export-cancel-hint';
        hint.textContent=t('exportCancel');
        el.appendChild(hint);
        el.setAttribute('title',t('exportCancelTitle'));
        el.setAttribute('tabindex','0');
    }else{
        el.removeAttribute('title');
        el.removeAttribute('tabindex');
    }
    el.classList.add('visible');
}
function hideTrueTopStatus(){
    const el=document.getElementById('enh-nav-truetop-status');
    if(el){
        el.classList.remove('visible','enh-export-cancellable');
        el.removeAttribute('title');
        el.removeAttribute('tabindex');
        el.textContent='';
    }
}
/* clipboard API 可能不存在；统一在此处理，避免同步抛错中断调用方 */
function fallbackCopyText(text,onOk,onFail){
    try{
        const ta=document.createElement('textarea');
        ta.value=text; ta.setAttribute('readonly','');
        ta.style.cssText='position:fixed;left:-9999px;top:0;opacity:0;';
        (document.body||document.documentElement).appendChild(ta);
        ta.select(); try{ ta.setSelectionRange(0,ta.value.length); }catch(e){}
        const ok=typeof document.execCommand==='function'&&document.execCommand('copy');
        ta.remove();
        if(ok){ if(onOk)onOk(); } else if(onFail)onFail();
    }catch(e){ if(onFail)onFail(); }
}
function copyText(text,onOk,onFail){
    const fail=()=>fallbackCopyText(text,onOk,onFail);
    try{
        if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){
            navigator.clipboard.writeText(text).then(()=>{if(onOk)onOk();},fail);
        }else fail();
    }catch(e){ fail(); }
}
function isScrollable(el){ return !!el&&el.scrollHeight>el.clientHeight+1; }
function isEditable(el){ return el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.tagName==='SELECT'||el.isContentEditable); }
function cssColorToHex(value){
    const v=String(value||'').trim();
    /* 快路径后统一走 cssColorToRgb（hex 3/4/6/8、rgb()/rgba()、white|black，已含百分比归一）；
       名字色/渐变等仍交给浏览器 computed 解析，最后回默认色 */
    const rgb=cssColorToRgb(v);
    if(rgb)return '#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
    try{
        const p=document.createElement('span'); p.style.setProperty('position','absolute'); p.style.setProperty('left','-9999px'); p.style.setProperty('color',v);
        document.body.appendChild(p); const c=getComputedStyle(p).color; p.remove();
        const parsed=cssColorToRgb(c);
        if(parsed)return '#'+parsed.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
    }catch(e){}
    return CONFIG.defaults.themeColor;
}

/* ============================================================================
   4. CONTAINER DETECTION
   ============================================================================ */
function platformContainerSelector(platform){
    let selector=(CONFIG.platforms[platform]||{}).container||'';
    /* 补充 ChatGPT 对话滚动容器选择器 */
    if(platform==='chatgpt'&&selector.indexOf('data-app-action-timeline-scroll')<0)
        selector+=',[data-app-action-timeline-scroll],[class*="thread-scroll-container"]';
    return selector;
}
/* 持久化自动容器：按平台记 {sel,ts,host}，仅当内置/自定义选择器都未命中时使用。
   读取时做合法性/可见/溢出/归属校验，失效立即清除，避免站点改版后绑错容器 */
function clearAutoSelector(platform){
    try{ GM_setValue(AUTO_SEL_KEY+platform,''); }catch(e){}
}
function writeAutoSelector(platform,el){
    if(!platform||!el)return;
    try{
        const sel=getUniqueSelector(el);
        const safe=normalizeSelector(sel);
        if(!safe)return;
        if(document.querySelectorAll(safe).length!==1)return; /* 只缓存全文档唯一命中的选择器 */
        GM_setValue(AUTO_SEL_KEY+platform,JSON.stringify({sel:safe,ts:Date.now(),host:location.hostname||''}));
    }catch(e){}
}
function readAutoSelectorRec(platform){
    try{
        const raw=GM_getValue(AUTO_SEL_KEY+platform,'');
        if(!raw)return undefined;
        if(typeof raw==='string'){
            try{ return JSON.parse(raw); }catch(e){ return {sel:raw,ts:0,host:''}; }
        }
        return raw;
    }catch(e){ return undefined; }
}
function storedAutoSelectorSel(platform){
    const rec=readAutoSelectorRec(platform);
    return rec&&typeof rec==='object'&&typeof rec.sel==='string'?rec.sel:'';
}
function readAutoSelector(platform){
    try{
        const rec=readAutoSelectorRec(platform);
        if(rec===undefined)return null;
        if(!rec||typeof rec!=='object'||typeof rec.sel!=='string'){
            clearAutoSelector(platform); return null;
        }
        if(rec.ts&&Date.now()-rec.ts>AUTO_SEL_TTL_DAYS*86400000){ clearAutoSelector(platform); return null; }
        if(rec.host&&location.hostname&&rec.host!==location.hostname){ clearAutoSelector(platform); return null; }
        const sel=normalizeSelector(rec.sel);
        if(!sel){ clearAutoSelector(platform); return null; }
        const el=safeQuerySelector(sel);
        if(!el||!el.isConnected||(el.closest&&el.closest(OWN_UI_SEL+','+SIDEBAR_LIKE_SEL))){ clearAutoSelector(platform); return null; }
        const r=el.getBoundingClientRect();
        if((r.width||0)<20||(r.height||0)<20)return null; /* 可能尚在挂载/隐藏期：暂不可用但先保留缓存 */
        if((r.width||0)<200||(r.height||0)<120){ clearAutoSelector(platform); return null; } /* 与自动侦测阈值同口径，防缓存命中侧栏/空框 */
        const st=getComputedStyle(el);
        if(st.display==='none'||st.visibility==='hidden'||!/^(auto|scroll|overlay)$/.test(st.overflowY)){ clearAutoSelector(platform); return null; }
        return el;
    }catch(e){ return null; }
}
/* 平台选择器失效（站点改版/首屏未挂载/官方选择器无命中）时的通用兜底：按可见面积、溢出量、语义与内容特征给可滚动容器打分。
   仅在主选择器 0 命中时调用，带 900ms 节流防止 DOM 流式变化期间反复全页 scan；
   命中结果以唯一选择器持久缓存（autoSelector_<platform>），跨刷新复用，失效/过期自动清除 */
function autoDetectScrollContainer(){
    const now=performance.now();
    if(STATE.autoDetectTs&&now-STATE.autoDetectTs<900){
        const cached=STATE.autoDetectResult;
        return cached&&cached.isConnected?cached:null;
    }
    STATE.autoDetectTs=now;
    const platform=STATE.currentPlatform||'generic';
    const persisted=readAutoSelector(platform);
    if(persisted){ STATE.autoDetectResult=persisted; return persisted; }
    STATE.autoDetectResult=null;
    if(!document||!document.querySelectorAll)return null;
    const vw=window.innerWidth||1280, vh=window.innerHeight||720;
    let nodes=[];
    try{ nodes=document.querySelectorAll('main,[role="main"],div,section,article'); }catch(e){ return null; }
    const cap=Math.min(nodes.length,1800);
    let best=null, bestScore=15; /* 低于阈值宁可不猜：等待重试/observerTick 恢复 */
    for(let i=0;i<cap;i++){
        const el=nodes[i];
        if(!el||!el.isConnected)continue;
        let r;
        try{ r=el.getBoundingClientRect(); }catch(e){ continue; }
        if(r.width<200||r.height<120)continue;
        if(el.scrollHeight-el.clientHeight<24)continue;
        try{
            if(el.closest(OWN_UI_SEL))continue;
            const st=getComputedStyle(el);
            if(st.display==='none'||st.visibility==='hidden')continue; /* 与 readAutoSelector/getScrollableElements 同口径：不可见容器不参与自动侦测 */
            if(!/^(auto|scroll|overlay)$/.test(st.overflowY))continue;
        }catch(e){ continue; }
        const vOver=el.scrollHeight-el.clientHeight;
        let score=0;
        const interW=Math.max(0,Math.min(r.right,vw)-Math.max(r.left,0));
        const interH=Math.max(0,Math.min(r.bottom,vh)-Math.max(r.top,0));
        score+=(interW*interH)/Math.max(1,vw*vh)*30;
        if(r.left<=vw/2&&r.right>=vw/2)score+=25;
        score+=Math.min(18,Math.log2(vOver+1)*2);
        let cls=''; try{ cls=typeof el.className==='string'?el.className:''; }catch(e){}
        const hint=((el.getAttribute('data-testid')||'')+' '+cls).toLowerCase();
        if(el.matches('main,[role="main"]')||el.closest('main,[role="main"]'))score+=16;
        if(/chat|message|thread|transcript|conversation|scroller|scroll-root/.test(hint))score+=14;
        if(/sidebar|aside|nav|menu|drawer|artifact|canvas|preview|catalog|toc/.test(hint))score-=40;
        if(el.closest('aside,nav,[role="navigation"],[role="dialog"],[aria-modal="true"]'))score-=35;
        if(r.width/vw<0.32&&r.left<vw*0.25)score-=35;
        const hits=(sel,c)=>{ try{ return Math.min(c,el.querySelectorAll(sel).length); }catch(e){ return 0; } };
        score+=hits('pre,code',6)*3;
        score+=hits('.katex,.ds-markdown-math,.math-block',6)*3;
        score+=hits('[class*="markdown"],.prose,article,p',12)*1.5;
        score+=hits('h1,h2,h3,table',6)*2;
        const links=Math.min(21,hits('a',21)), ps=Math.min(21,hits('p',21));
        if(links>10&&links>ps*2)score-=30;
        if(el===document.body||el===document.documentElement)score-=15;
        if(el===STATE.scrollContainer&&el.isConnected)score+=10;
        if(score>bestScore){ bestScore=score; best=el; }
    }
    STATE.autoDetectResult=best;
    if(best)writeAutoSelector(platform,best);
    return best;
}
function findScrollContainer(){
    const host=location.hostname, isHost=d=>host===d||host.endsWith('.'+d);
    let platform='generic';
    if(isHost('chatgpt.com'))platform='chatgpt';
    else if(isHost('grok.com'))platform='grok';
    else if(isHost('deepseek.com'))platform='deepseek';
    else if(isHost('qianwen.com'))platform='tongyi';
    else if(isHost('qwen.ai'))platform='qwen';
    else if(isHost('gemini.google.com'))platform='gemini';
    else if(isHost('aistudio.google.com'))platform='aistudio';
    else if(isHost('claude.ai'))platform='claude';
    else if(isHost('kimi.com')||isHost('kimi.ai'))platform='kimi';
    else if(isHost('yuanbao.tencent.com'))platform='yuanbao';
    else if(isHost('chatglm.cn'))platform='chatglm';
    else if(isHost('z.ai'))platform='zai';
    else if(isHost('perplexity.ai'))platform='perplexity';
    else if(isHost('doubao.com'))platform='doubao';
    STATE.currentPlatform=platform;

    const storedCustom=GM_getValue('customSelector_'+platform,'');
    if(storedCustom){
        const sel=normalizeSelector(storedCustom);
        if(sel){
            const el=safeQuerySelector(sel);
            if(el&&!el.closest(OWN_UI_SEL))return el;
        }else{ try{GM_setValue('customSelector_'+platform,'');}catch(e){} }
    }
    let selector=platformContainerSelector(platform);
    if(platform==='generic')return document.scrollingElement||document.documentElement;
    let matches=[]; try{ matches=Array.from(document.querySelectorAll(selector)); }catch(e){}
    if(!matches.length)return autoDetectScrollContainer();
    /* 可见 + 非自身 UI 的候选（代码块窗格/侧边栏可能也带 overflow，需按主容器优先排序排除） */
    const visible=matches.filter(el=>{
        if(!el.isConnected||el.closest(OWN_UI_SEL))return false;
        const r=el.getBoundingClientRect(); if(r.width<20||r.height<20)return false;
        try{ const st=getComputedStyle(el); if(st.display==='none'||st.visibility==='hidden')return false; }catch(e){}
        return true;
    });
    if(!visible.length){ const auto=autoDetectScrollContainer(); if(auto)return auto; }
    const canOverflow=el=>{ try{ return /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY); }catch(e){ return false; } };
    /* 通义外层/内层双候选：两者都可见且可滚动时选第 2 个 */
    if(platform==='tongyi'&&matches.length>=2){
        const pair=matches.slice(0,2);
        if(pair.every(el=>visible.includes(el)&&canOverflow(el)))return pair[1];
    }
    const isPrimary=el=>!!el.matches&&el.matches('[data-app-action-timeline-scroll],.thread-scroll-container,[data-testid="chat-transcript-scroller"],[data-testid="chat-scroll-container"],[data-testid="message-list-scroller"],[data-testid="ds-virtual-list"],[data-scroll-root],.ds-virtual-list,ms-autoscroll-container,[data-autoscroll-container="true"],.scrollable-container,.chat-list,#messages-container,.chat-detail-main,.agent-chat__list__content-wrapper');
    const pickBest=list=>{
        list.sort((a,b)=>{ const pa=isPrimary(a)?1:0, pb=isPrimary(b)?1:0;
            if(pb!==pa)return pb-pa;
            return (b.clientHeight*b.clientWidth)-(a.clientHeight*a.clientWidth); });
        return list[0];
    };
    const pool=visible.length?visible:matches;
    /* 优先：可见 + 可 overflow + 已溢出；其次可见 + 可 overflow（加载早期未溢出）；最后退回候选 */
    const real=pool.filter(el=>canOverflow(el)&&el.scrollHeight>el.clientHeight+1);
    if(real.length)return pickBest(real);
    const ready=pool.filter(canOverflow);
    if(ready.length)return pickBest(ready);
    return pool[0];
}
/* 容器切换统一处理：复位运行态 → 重绑滚动 → 恢复位置 → 同步上一问与目录面板。
   必须先 restore 再 updateScrollState：updateScrollState 会触发 saveScrollPosition，
   新容器初始位置（通常 0）若先落盘会把已有阅读记录覆盖、随后 restore 读到 0 直接放弃 */
function switchScrollContainer(el,force){
    if(!force&&(!el||el===STATE.scrollContainer))return;
    STATE.scrollContainer=el;
    resetRuntimeCaches(false);
    bindScrollEvents();
    restoreScrollPosition();
    updateScrollState();
    syncPrevUserDim();
    if(!STATE.routePending)refreshPanelsInteractive();
}
/* 调试面板改容器选择器后重新取容器：即使选中的还是同一节点也复位缓存并同步面板/上一问状态 */
function reapplyScrollContainer(){
    const next=findScrollContainer();
    switchScrollContainer(next,true);
    return next;
}
function verifyContainer(){
    const c=STATE.scrollContainer;
    if(c&&c.isConnected)return;
    if(STATE.currentPlatform==='generic'){
        const doc=document.scrollingElement||document.documentElement;
        if(doc&&doc!==c)switchScrollContainer(doc);
        return;
    }
    const el=findScrollContainer();
    if(el&&el!==c)switchScrollContainer(el);
}

/* ============================================================================
   5. SCROLL ACTIONS
   ============================================================================ */
/* 边缘跳转：instant 平台 + 合成 wheel 解锁 + 短时抗回弹；用户输入立即终止。 */
/* 布局视口尺寸：fixed 元素的 right/bottom 以「不含经典垂直滚动条」的布局视口为基准，
   而 window.innerWidth 会多算滚动条宽度（常见 15px）；混用会让自由拖拽保存坐标每次偏移一截 */
function viewportSize(){
    const de=document.documentElement;
    return { w:(de&&de.clientWidth)||window.innerWidth||1, h:(de&&de.clientHeight)||window.innerHeight||1 };
}
function needsInstantScroll(){ return STATE.currentPlatform==='chatgpt'||STATE.currentPlatform==='grok'||STATE.currentPlatform==='aistudio'; }
function markUserScrollIntent(){
    hideUndoBar();
    STATE.userInteractedHref=location.href;
    cancelPendingRestore(true);
    /* 用户接管后允许真实位置落盘 */
    if(STATE.suppressSaveUntil)STATE.suppressSaveUntil=0;
}
/* ---- 跳转撤销条：主按钮跳顶/底、上一问、圆环拖拽后提供一次性撤销 ---- */
function hideUndoBar(){
    if(STATE.undoTimer){ try{ clearTimeout(STATE.undoTimer); }catch(e){} STATE.undoTimer=null; }
    const bar=document.getElementById('enh-nav-undo-bar');
    if(bar)bar.classList.remove('visible');
    STATE.undoJump=null;
}
function showUndoBar(c,fromTop,toTop){
    if(!c||!c.isConnected)return;
    const from=Number(fromTop), to=Number(toTop);
    if(!Number.isFinite(from)||!Number.isFinite(to)||Math.abs(to-from)<80)return;
    let bar=document.getElementById('enh-nav-undo-bar');
    if(!bar){
        bar=ensurePill('enh-nav-undo-bar','status');
        const txt=document.createElement('span'); txt.id='enh-nav-undo-text';
        const btn=document.createElement('button'); btn.type='button'; btn.id='enh-nav-undo-btn';
        btn.addEventListener('click',ev=>{
            if(ev){ ev.preventDefault(); ev.stopPropagation(); }
            const j=STATE.undoJump;
            if(!j)return;
            const cc=j.c, fromTop0=j.fromTop, href=j.href;
            hideUndoBar();
            if(cc&&cc.isConnected&&href===location.href){
                markUserScrollIntent();
                safeScrollTo(cc,fromTop0);
                /* 撤销后消除跳转提示，避免旧跳转撤销条再次出现 */
            }
        });
        bar.appendChild(txt); bar.appendChild(btn);
    }
    const txt=document.getElementById('enh-nav-undo-text');
    const btn=document.getElementById('enh-nav-undo-btn');
    if(txt)txt.textContent=t('undoBarText');
    if(btn){ btn.textContent=t('undoJump'); btn.title=t('undoJump'); }
    STATE.undoJump={c:c,fromTop:from,href:location.href};
    bar.classList.add('visible');
    if(STATE.undoTimer){ try{ clearTimeout(STATE.undoTimer); }catch(e){} }
    STATE.undoTimer=setTimeout(()=>{ hideUndoBar(); },6500);
}
/* ---- 圆环拖拽 HUD：拖动时跟随主按钮左侧显示目标百分比 ---- */
function showRingHud(f){
    const pct=Math.round(Math.min(1,Math.max(0,Number(f)||0))*100);
    const el=ensurePill('enh-nav-ring-hud','status','off');
    el.textContent=t('ringHud').replace('{p}',String(pct));
    el.classList.add('visible');
    const btn=document.getElementById('enh-nav-main-btn');
    if(btn){
        const r=btn.getBoundingClientRect();
        const vp=viewportSize();
        const w=el.offsetWidth||84;
        let left=r.left-w-12;
        if(left<8)left=Math.min(vp.w-w-8,r.right+12);
        el.style.left=Math.max(8,Math.round(left))+'px';
        el.style.top=Math.round(r.top+r.height/2)+'px';
    }
}
function hideRingHud(){
    const el=document.getElementById('enh-nav-ring-hud');
    if(el)el.classList.remove('visible');
}
/* ---- 左侧自定义 Tooltip：菜单按钮/主按钮悬停或聚焦时立即显示，替代延迟的原生 title 气泡 ---- */
function hideNavTooltip(){
    const tip=document.getElementById('enh-nav-tooltip');
    if(tip)tip.classList.remove('visible');
    const btn=STATE.tooltipBtn;
    if(btn&&btn.dataset&&btn.dataset.navTitle){
        if(!btn.hasAttribute('title'))btn.setAttribute('title',btn.dataset.navTitle);
        delete btn.dataset.navTitle;
    }
    STATE.tooltipBtn=null;
}
function setTooltipTitle(btn,text){
    if(!btn||typeof text!=='string')return;
    if(STATE.tooltipBtn===btn){
        /* Tooltip 激活期间不能写回原生 title（否则会和自绘气泡双弹）：只更新 dataset 与气泡文案 */
        if(btn.dataset.navTitle!==text)btn.dataset.navTitle=text;
        const tip=document.getElementById('enh-nav-tooltip');
        if(tip&&tip.textContent!==text)tip.textContent=text;
        if(btn.hasAttribute('title'))btn.removeAttribute('title');
    }else if(btn.getAttribute('title')!==text){
        btn.setAttribute('title',text);
    }
    if(btn.getAttribute('aria-label')!==text)btn.setAttribute('aria-label',text);
}
function showNavTooltip(btn){
    if(!btn||!btn.isConnected)return;
    if(STATE.tooltipBtn&&STATE.tooltipBtn!==btn)hideNavTooltip();
    const text=(btn.dataset&&btn.dataset.navTitle)||btn.getAttribute('title')||'';
    if(!text)return;
    const tip=ensurePill('enh-nav-tooltip','tooltip');
    tip.textContent=text;
    if(btn.hasAttribute('title')){
        btn.dataset.navTitle=btn.getAttribute('title');
        btn.removeAttribute('title');
    }
    STATE.tooltipBtn=btn;
    /* 先写文案并量尺寸、定坐标，最后才加 .visible：否则会先按旧 left/top 显示一帧再跳位 */
    const r=btn.getBoundingClientRect();
    const tw=tip.offsetWidth||0, th=tip.offsetHeight||0, vp=viewportSize();
    let left=r.left-tw-10;
    if(left<8)left=Math.min(vp.w-tw-8,r.right+10);
    const top=Math.min(vp.h-th/2-8,Math.max(th/2+8,r.top+r.height/2));
    tip.style.left=Math.round(Math.max(8,left))+'px';
    tip.style.top=Math.round(top)+'px';
    tip.classList.add('visible');
}
function isReversedScroller(el){
    if(!el||el===document.documentElement||el===document.body||el===document.scrollingElement)return false;
    if(el.scrollTop<0)return true;
    /* 性能：getScrollBounds 在滚动/自动滚动热路径每帧调用，getComputedStyle 结果按容器缓存 */
    if(STATE.revEl===el)return STATE.revVal;
    let rev=false;
    try{ rev=getComputedStyle(el).flexDirection==='column-reverse'; }catch(e){}
    STATE.revEl=el; STATE.revVal=rev;
    return rev;
}
function getScrollBounds(el){
    const max=Math.max(0,el.scrollHeight-el.clientHeight);
    const rev=isReversedScroller(el);
    const minTop=rev?-max:0, maxTop=rev?0:max;
    return { rev,max,minTop,maxTop,
        clampTop:y=>Math.min(maxTop,Math.max(minTop,y)) };
}
/* 归一化滚动偏移（0=视觉顶，max=视觉底）：普通容器等于 scrollTop，column-reverse 容器从负值平移回 0..max。
   章节/锚点/用户分割的 frac = 元素视口偏移 + 本值，再除以 total；直接用 raw scrollTop 会让反向容器上 frac 偏移 -max */
function normalizedScrollTop(el){ return el?el.scrollTop-getScrollBounds(el).minTop:0; }
/* 根滚动容器（html/body/scrollingElement）的 getBoundingClientRect().top 会随滚动变成 -scrollY，
   与「元素视口偏移 + scrollTop」叠加时 scrollY 被算两遍：根滚动容器相对视口基准恒为 0 */
function isRootScrollerEl(el){ return !el||el===document.documentElement||el===document.body||el===document.scrollingElement; }
function getContViewportTop(el){ return isRootScrollerEl(el)?0:el.getBoundingClientRect().top; }
function cancelEdgeGuard(){
    if(typeof STATE.edgeGuardCleanup==='function'){
        try{ STATE.edgeGuardCleanup(); }catch(e){}
        STATE.edgeGuardCleanup=null;
    }
}
/* 合成一个向上的 wheel 手势，解除站点贴底锁定（isTrusted=false 但多数站点不校验） */
let synthWheelGuard=false; /* 合成 wheel 派发期间为 true：真顶迭代的 window capture 监听据此放行自身合成事件 */
function dispatchUnlockWheel(c){
    if(synthWheelGuard)return;
    synthWheelGuard=true;
    try{ c.dispatchEvent(new WheelEvent('wheel',{deltaY:-2,deltaX:0,bubbles:true,cancelable:true})); }catch(e){}
    finally{ synthWheelGuard=false; }
}
/* overflow-anchor 锁：可重入，只由最后一次请求恢复原值；锁期间后来的请求沿用最初记录的原值 */
function beginAnchorLock(c){
    if(!c)return 0;
    const seq=(c._enhAnchorSeq||0)+1; c._enhAnchorSeq=seq;
    if(c._enhAnchorLocked!==true){
        c._enhAnchorOrig=c.style.overflowAnchor||'';
        c._enhAnchorLocked=true;
        try{ c.style.overflowAnchor='none'; }catch(e){}
    }
    return seq;
}
function endAnchorLock(c,seq){
    if(!c||c._enhAnchorSeq!==seq||c._enhAnchorLocked!==true)return;
    c._enhAnchorLocked=false;
    if(c.isConnected){ try{ c.style.overflowAnchor=c._enhAnchorOrig||''; }catch(e){} }
}
/* 统一跳转（章节/上一问/键盘翻页用） */
function safeScrollTo(c,targetTop,opts){
    cancelEdgeGuard();
    const b=getScrollBounds(c), top=b.clampTop(targetTop);
    const seq=beginAnchorLock(c);
    const nativeInstant=needsInstantScroll();
    const instant=!!(opts&&opts.instant)||nativeInstant;
    /* 合成解锁 wheel 仅用于原平台瞬跳；圆环拖拽的 instant 只为绕开 smooth 动画排队，不向普通站点发合成事件 */
    if(nativeInstant&&top<c.scrollTop)dispatchUnlockWheel(c);
    try{ c.scrollTo({top,behavior:instant?'instant':'smooth'}); }catch(e){ c.scrollTo(top); }
    setTimeout(()=>{ endAnchorLock(c,seq); },instant?350:700);
}
function safeScrollBy(c,deltaY){
    const b=getScrollBounds(c);
    safeScrollTo(c,b.clampTop(c.scrollTop+deltaY));
}
/* 是否懒加载历史平台（豆包）：跳顶需迭代翻页，一次 scrollTo 到不了真顶。
   autoLazyTop_<platform> 为被动侦测缓存（顶部 prepend 增长时由 observerTick 写入），仅当用户未显式开关时生效 */
function autoLazyTopKey(){ return AUTO_LAZY_KEY+(STATE.currentPlatform||'generic'); }
function isAutoLazyTop(){
    /* 会话内缓存：热路径（主按钮悬停/滚动帧）调用 isLazyTopPlatform→isAutoLazyTop 时不再每帧同步读 GM */
    const pf=STATE.currentPlatform||'generic';
    if(STATE.autoLazyCache&&Object.prototype.hasOwnProperty.call(STATE.autoLazyCache,pf))return STATE.autoLazyCache[pf]===true;
    let v=false; try{ v=GM_getValue(autoLazyTopKey(),false)===true; }catch(e){}
    if(!STATE.autoLazyCache)STATE.autoLazyCache=Object.create(null);
    STATE.autoLazyCache[pf]=v;
    return v;
}
/* 已知虚拟列表平台不做顶部 prepend 自动标记；豆包另有平台级历史懒加载机制，不在此排除 */
function skipsAutoLazyTopPlatform(){
    return VIRTUAL_SEEK_PLATFORMS.has(STATE.currentPlatform)&&STATE.currentPlatform!=='doubao';
}
function markAutoLazyTop(){
    const ov=STATE.settings&&STATE.settings.lazyTop;
    if(typeof ov==='boolean')return; /* 用户显式开关优先，不写自动缓存 */
    if(skipsAutoLazyTopPlatform())return;
    const pf=CONFIG.platforms&&CONFIG.platforms[STATE.currentPlatform];
    if(pf&&pf.lazyTop)return; /* 平台已内置，无需重复记录 */
    const key=autoLazyTopKey(), cachePf=STATE.currentPlatform||'generic';
    try{
        if(GM_getValue(key,false)===true){
            if(!STATE.autoLazyCache)STATE.autoLazyCache=Object.create(null);
            STATE.autoLazyCache[cachePf]=true;
            return;
        }
        GM_setValue(key,true);
        if(!STATE.autoLazyCache)STATE.autoLazyCache=Object.create(null);
        STATE.autoLazyCache[cachePf]=true;
        try{ syncLazyTopAutoBtn(); }catch(e){}
        updateMainBtnTitle();
    }catch(e){}
}
function isLazyTopPlatform(){
    /* 设置项 lazyTop：null=按平台默认（豆包开、其余关，含被动自动侦测），true/false=用户显式覆盖（可挂 perSiteConfig 按站点记） */
    const ov=STATE.settings&&STATE.settings.lazyTop;
    if(typeof ov==='boolean')return ov;
    const pf=CONFIG.platforms&&CONFIG.platforms[STATE.currentPlatform];
    return !!(pf&&pf.lazyTop)||isAutoLazyTop();
}
/* 统一判定脚本自身 UI / 非内容节点：内容签名与 observerTick 尾部追踪共用 */
function isOwnNode(el){
    if(!el||el.nodeType!==1)return false;
    const tag=el.tagName;
    if(tag==='STYLE'||tag==='SCRIPT'||tag==='LINK'||tag==='META')return true;
    /* WeakMap 缓存：首内容签名/尾元素追踪会反复对同一批子节点调 matches+closest，结果按节点固定 */
    const cache=STATE.ownNodeCache;
    if(cache){ const hit=cache.get(el); if(hit!==undefined)return hit; }
    const res=!!(el.matches&&el.matches(OWN_UI_SEL))||!!(el.closest&&el.closest(OWN_UI_SEL));
    if(cache)cache.set(el,res);
    return res;
}
/* 容器首内容签名（跳过脚本自身 UI/样式脚本节点）：用于区分顶部 prepend 与底部 append */
function firstContentSig(root){
    let el=null,cur=root;
    for(let d=0;d<12;d++){
        let ch=cur&&cur.firstElementChild;
        while(ch&&isOwnNode(ch))ch=ch.nextElementSibling;
        if(!ch)break;
        el=ch; cur=ch;
    }
    return {el:el,len:((el&&el.textContent)||'').trim().length};
}
/* 容器尾部内容元素：跳过自身 UI/脚本节点；若当前层只有 1 个有效业务子容器（如 .message-list 包住全部消息），
   继续下钻最多 24 层，落到真实消息级节点，避免整表 wrapper 被每 180ms 全量 textContent 序列化 + 顶部 prepend 误报 */
function lastContentEl(root){
    let cur=root, fallback=null;
    /* 深度上限放宽到 24 层，并在兜底处再落到末尾业务子节点，避免超深包装时返回整棵消息列表做全量 textContent 序列化 */
    for(let d=0;d<24&&cur;d++){
        const kids=cur.children; if(!kids||!kids.length)break;
        const alive=[];
        for(let i=0;i<kids.length;i++){ const ch=kids[i]; if(!isOwnNode(ch))alive.push(ch); }
        if(!alive.length)break;
        if(alive.length===1){ cur=alive[0]; fallback=cur; continue; }
        for(let i=alive.length-1;i>=0;i--){
            if(((alive[i].textContent||'').trim()).length>0)return alive[i];
        }
        return fallback||alive[alive.length-1];
    }
    if(fallback){
        const kids=fallback.children;
        if(kids&&kids.length){
            let lastAny=null;
            for(let i=kids.length-1;i>=0;i--){
                if(isOwnNode(kids[i]))continue;
                lastAny=kids[i];
                if(((kids[i].textContent||'').trim()).length>0)return kids[i];
            }
            if(lastAny)return lastAny;
        }
        return fallback;
    }
    return null;
}
/* 统一绑定/解绑“真实用户输入打断”四类全局监听（滚轮/触摸/指针/键盘，捕获+被动） */
function bindUserInputInterrupt(cb){
    const opts={capture:true,passive:true};
    window.addEventListener('wheel',cb,opts);
    window.addEventListener('touchstart',cb,opts);
    window.addEventListener('pointerdown',cb,opts);
    window.addEventListener('keydown',cb,opts);
    return ()=>{
        window.removeEventListener('wheel',cb,true);
        window.removeEventListener('touchstart',cb,true);
        window.removeEventListener('pointerdown',cb,true);
        window.removeEventListener('keydown',cb,true);
    };
}
/* 边缘跳转（主按钮跳顶/跳底用），带 650ms 抗回弹。
   opts.skipLazy=true：即使 lazyTop 平台也只做一次瞬时跳顶（“单击回当前已加载顶”分层用） */
function scrollContainerToEdge(c,toTop,opts){
    if(toTop&&isLazyTopPlatform()&&!(opts&&opts.skipLazy))return scrollToTrueTop(c);
    if(STATE.virtualSeek&&STATE.virtualSeek.active)cancelVirtualSeek();
    cancelLandingGuard(); cancelEdgeGuard();
    const b=getScrollBounds(c), targetTop=toTop?b.minTop:b.maxTop;
    if(!(opts&&opts.noUndo))showUndoBar(c,c.scrollTop,targetTop);
    const anchorSeq=beginAnchorLock(c);
    const instant=needsInstantScroll();
    if(instant&&toTop)dispatchUnlockWheel(c);
    try{ c.scrollTo({top:targetTop,behavior:instant?'instant':'smooth'}); }catch(e){ c.scrollTo(targetTop); }
    if(!instant){
        const tid=setTimeout(()=>{ endAnchorLock(c,anchorSeq); STATE.edgeGuardCleanup=null; },700);
        STATE.edgeGuardCleanup=()=>{ clearTimeout(tid); endAnchorLock(c,anchorSeq); };
        return;
    }
    /* instant 模式：650ms 内最多 4 次纠偏，覆盖 content-visibility/setTimeout 重绘与贴底反弹；
       用户滚轮/触摸/指针/键盘任一到来即 cleanup，绝不与用户抢手 */
    let active=true, corrects=0, unbindUser=null;
    const timers=[];
    const cleanup=()=>{
        if(!active)return; active=false;
        timers.forEach(t=>{try{clearTimeout(t);}catch(e){}});
        try{c.removeEventListener('scroll',onHostScroll);}catch(e){}
        if(unbindUser)unbindUser();
        endAnchorLock(c,anchorSeq);
        if(STATE.edgeGuardCleanup===cleanup)STATE.edgeGuardCleanup=null;
    };
    const enforce=()=>{
        if(!active||!c.isConnected||corrects>=4)return;
        const nb=getScrollBounds(c), want=toTop?nb.minTop:nb.maxTop;
        if(Math.abs(c.scrollTop-want)>40){ corrects++; try{c.scrollTo({top:want,behavior:'instant'});}catch(e){ c.scrollTop=want; } }
    };
    const onHostScroll=()=>{ if(active)requestAnimationFrame(enforce); };
    unbindUser=bindUserInputInterrupt(cleanup);
    c.addEventListener('scroll',onHostScroll,{passive:true});
    timers.push(setTimeout(enforce,80),setTimeout(enforce,220),setTimeout(enforce,450),setTimeout(cleanup,650));
    STATE.edgeGuardCleanup=cleanup;
}
/* 真顶迭代跳转（lazyTop 平台，如豆包）：反复跳到当前顶沿，直到 scrollHeight 连续稳定达到 stableMs；用户输入立即终止。 */
function scrollToTrueTop(c,opts){
    /* 连续稳定 ≥stableMs 才认定到顶；慢网络下可适当调大 */
    const o=Object.assign({maxRounds:60,settleMs:280,stableMs:900,timeoutMs:15000},opts||{});
    cancelEdgeGuard();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    STATE.suppressSaveUntil=Date.now()+o.timeoutMs+3000; /* 迭代期中间位置都是假顶，禁止写入阅读记忆 */
    let active=true,lastH=-1,stableSince=0,rounds=0,t0=Date.now(),timer=null;
    showTrueTopStatus(t('trueTopLoading').replace('{n}','1'));
    /* 忽略自身合成的 wheel，避免首轮自我终止 */
    const onUserInput=()=>{ if(synthWheelGuard)return; cleanup(true); };
    let unbindUser=null;
    const cleanup=(byUser)=>{
        if(!active)return; active=false;
        if(timer){try{clearTimeout(timer);}catch(e){}}
        hideTrueTopStatus();
        /* 迭代结束：自然到顶/超时收窄禁写窗到 2s；用户接管则清零 */
        STATE.suppressSaveUntil=byUser?0:Math.min(STATE.suppressSaveUntil||0,Date.now()+2000);
        if(unbindUser)unbindUser();
        if(STATE.edgeGuardCleanup===cleanup)STATE.edgeGuardCleanup=null;
    };
    STATE.edgeGuardCleanup=cleanup;
    /* 真实用户输入立即终止迭代 */
    unbindUser=bindUserInputInterrupt(onUserInput);
    const step=()=>{
        if(!active||!c.isConnected)return cleanup();
        if(rounds++>o.maxRounds||Date.now()-t0>o.timeoutMs)return cleanup();
        showTrueTopStatus(t('trueTopLoading').replace('{n}',String(rounds)));
        if(rounds===1){ try{dispatchUnlockWheel(c);}catch(e){} } /* 首轮解除贴底锁定 */
        const b=getScrollBounds(c); /* 每轮重取：加载后边界在变 */
        try{ c.scrollTo({top:b.minTop,behavior:'instant'}); }catch(e){ c.scrollTop=b.minTop; }
        const atEdge=Math.abs(c.scrollTop-b.minTop)<4;
        const h=c.scrollHeight;
        if(atEdge&&lastH===h){
            dispatchUnlockWheel(c); try{c.dispatchEvent(new Event('scroll',{bubbles:true}));}catch(e){}
            if(!stableSince)stableSince=Date.now();
            if(Date.now()-stableSince>=o.stableMs)return cleanup();
        }else{
            stableSince=0; /* 高度又长了 / 被锚定推离顶沿 → 重新计稳定窗 */
        }
        lastH=h;
        timer=setTimeout(step,o.settleMs);
    };
    step();
}
function getScrollMetrics(){
    const c=STATE.scrollContainer;
    if(!c)return {scrollTop:0,max:0,percent:0,nearTop:true,nearBottom:true,scrollable:false};
    const b=getScrollBounds(c); /* 以 getScrollBounds 为唯一坐标源，兼容 column-reverse 等反向容器 */
    const scrollTop=c.scrollTop, max=b.max;
    const pos=scrollTop-b.minTop; /* 归一化距视觉顶部偏移 */
    return {
        scrollTop, max,
        percent: max>0?Math.min(100,Math.max(0,Math.round(pos/max*100))):0,
        nearTop: Math.abs(scrollTop-b.minTop)<100,
        nearBottom: Math.abs(scrollTop-b.maxTop)<100,
        scrollable: max>0
    };
}
/* 根据指针在按钮中的位置返回 'up'（上半区）/ 'down'（下半区）。
   键盘（Enter/Space）与脚本 .click() 没有有效坐标，返回 null 交给调用方推断。 */
function mainBtnZoneFromEvent(e){
    if(!e||typeof e.clientY!=='number')return null;
    /* 仅 click 类事件用 detail===0 判键盘激活（Firefox 键盘给元素中心坐标，不能靠坐标判）。
       pointermove/mousemove 的 detail 恒为 0，必须继续用坐标做悬停高亮，不能一律拦截 */
    if((e.type==='click'||e.type==='dblclick')&&e.detail===0)return null;
    const btn=document.getElementById('enh-nav-main-btn');
    if(!btn)return null;
    const r=btn.getBoundingClientRect();
    if(!r.height)return null;
    return e.clientY<r.top+r.height/2?'up':'down';
}
function handleScrollClick(e){
    const c=STATE.scrollContainer;
    if(!c)return;
    /* 拖拽定位/圆环跳转松手后的 click 不应触发滚动 */
    if(STATE.dragMoved){STATE.dragMoved=false;return;}
    if(STATE.ringConsumed){STATE.ringConsumed=false;return;}
    /* 位置编辑模式：未拖动的单击也不滚动（避免调位置时误触发） */
    if(STATE.dragEdit)return;
    /* 长按分层已触发迭代真顶：松手后紧跟着的这次 click 只是尾巴，消费掉不再二次跳转 */
    if(STATE.lpFired){ STATE.lpFired=false; return; }
    cancelPendingRestore(); /* 用户手动跳顶/跳底：取消加载早期残留的延迟恢复，杜绝回弹 */
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    /* 双向点击：上半区始终回顶部，下半区始终到底部，与当前滚动位置无关。
       键盘/脚本触发时按当前位置推断：已贴顶则去底部，其余回顶部。 */
    let zone=mainBtnZoneFromEvent(e);
    if(!zone)zone=getScrollMetrics().nearTop?'down':'up';
    /* emoji 单箭头模式：按箭头指示方向（近顶显⬇️→到底，近底显⬆️→到顶），忽略点击上下半区 */
    if(STATE.settings.emojiArrow)zone=getScrollMetrics().nearTop?'down':'up';
    markUserScrollIntent();
    if(zone==='up'&&isLazyTopPlatform()){
        /* lazyTop 平台长按分层：
           不在已加载顶：单次瞬时回顶；
           已在已加载顶再点：迭代加载到真顶；
           长按上半区 ≥450ms：直接迭代真顶 */
        const b=getScrollBounds(c);
        if(Math.abs(c.scrollTop-b.minTop)<100){ scrollContainerToEdge(c,true); return; }
        scrollContainerToEdge(c,true,{skipLazy:true});
        return;
    }
    scrollContainerToEdge(c,zone==='up');
}
/* 长按分层（lazyTop 平台）：按住主按钮上半区 ≥450ms 直接进入迭代真顶。
   只认主键、非拖拽定位、非圆环带（圆环带内按压归角度跳转/拖动逻辑）。 */
function cancelMainLongPress(){
    if(STATE.lpTimer){ clearTimeout(STATE.lpTimer); STATE.lpTimer=null; }
    STATE.lpPointerId=null; STATE.lpStart=null;
}
function onMainLongPressDown(e){
    cancelMainLongPress();
    STATE.lpFired=false; /* 清掉上次未消费的残留标记（例如长按后浏览器未派发 click） */
    if(e.button!==0||STATE.dragEdit||!isLazyTopPlatform())return;
    if(ringFractionFromEvent(e)!==null)return;
    if(mainBtnZoneFromEvent(e)!=='up')return;
    STATE.lpPointerId=e.pointerId==null?0:e.pointerId;
    STATE.lpStart={x:e.clientX,y:e.clientY};
    STATE.lpTimer=setTimeout(()=>{
        STATE.lpTimer=null; STATE.lpStart=null;
        const c=STATE.scrollContainer;
        if(!c||!c.isConnected)return;
        STATE.lpFired=true;
        cancelPendingRestore();
        markUserScrollIntent();
        if(STATE.isAutoScrolling)toggleAutoScroll(true);
        scrollToTrueTop(c);
    },450);
}
function onMainLongPressMove(e){
    if(!STATE.lpTimer||STATE.lpPointerId===null)return;
    if((e.pointerId==null?0:e.pointerId)!==STATE.lpPointerId)return;
    if(STATE.lpStart&&Math.hypot(e.clientX-STATE.lpStart.x,e.clientY-STATE.lpStart.y)>8)cancelMainLongPress();
}
function onMainLongPressEnd(e){
    if(STATE.lpPointerId===null)return;
    if(e.pointerId!=null&&STATE.lpPointerId!==e.pointerId)return;
    cancelMainLongPress();
    /* 长按已触发：click 在 pointerup 后紧跟到达并由 handleScrollClick 消费；
       若浏览器没补发 click（指针移出按钮等），400ms 后兜底清标记，避免吞掉下一次正常点击 */
    if(STATE.lpFired)setTimeout(()=>{ STATE.lpFired=false; },400);
}
/* 圆环进度跳转：拖动进度环按角度跳至对应位置。
   环带 13–22px；单击环带仍走双向点击区，只有拖拽才 seek。 */
function ringFractionFromEvent(e,loose){
    const btn=document.getElementById('enh-nav-main-btn'); if(!btn)return null;
    const r=btn.getBoundingClientRect();
    const dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
    const dist=Math.hypot(dx,dy);
    if(!loose&&(dist<13||dist>22))return null;   /* 环带外交给双向点击区/长按（44px 胶囊半宽 22，环外缘 19.2） */
    if(loose&&dist<2)return null;                /* 拖拽掠过圆心时角度无意义 */
    const ang=Math.atan2(dx,-dy);                /* 顶=0，顺时针为正 */
    return ((ang%(2*Math.PI))+2*Math.PI)%(2*Math.PI)/(2*Math.PI);
}
/* 按 0=视觉顶、1=视觉底的比例跳转（经 getScrollBounds，兼容 column-reverse） */
function scrollToFraction(c,f,opts){
    if(!c)return;
    const b=getScrollBounds(c); if(b.max<=0)return;
    const k=Math.min(1,Math.max(0,Number(f)||0));
    const top=b.minTop+k*b.max;
    STATE.ringLastTargetTop=top;
    safeScrollTo(c,top,opts);
}
function ringJumpToFraction(f){
    const c=STATE.scrollContainer; if(!c)return;
    if(getScrollBounds(c).max<=0)return;
    if(STATE.virtualSeek&&STATE.virtualSeek.active)cancelVirtualSeek();
    cancelLandingGuard();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    scrollToFraction(c,f,{instant:true});
}
function onRingPointerDown(e){
    STATE.ringConsumed=false;
    if(!STATE.settings.showProgressIndicator||STATE.dragEdit||e.button!==0)return;
    if(!getScrollMetrics().scrollable)return;
    if(ringFractionFromEvent(e)===null)return;
    STATE.ringPending={id:e.pointerId,x:e.clientX,y:e.clientY};
    STATE.ringStartTop=STATE.scrollContainer?STATE.scrollContainer.scrollTop:0;
    STATE.ringLastTargetTop=null;
}
function onRingPointerMove(e){
    if(!STATE.ringPending||STATE.ringPending.id!==e.pointerId)return;
    if(!STATE.ringDrag){
        if(Math.hypot(e.clientX-STATE.ringPending.x,e.clientY-STATE.ringPending.y)<4)return;
        STATE.ringDrag=true; STATE.ringConsumed=true;
        try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(err){}
    }
    const f=ringFractionFromEvent(e,true);
    if(f!==null){ ringJumpToFraction(f); showRingHud(f); }
}
function onRingPointerUp(e){
    if(!STATE.ringPending||STATE.ringPending.id!==e.pointerId)return;
    const wasDrag=STATE.ringDrag;
    const c=STATE.scrollContainer;
    const fromTop=STATE.ringStartTop, toTop=STATE.ringLastTargetTop;
    STATE.ringPending=null; STATE.ringDrag=false;
    hideRingHud();
    if(wasDrag){
        if(c&&c.isConnected)showUndoBar(c,fromTop,toTop!==null?toTop:c.scrollTop);
        /* click 事件随后到达，由 ringConsumed 拦截；若本次手势没触发 click（如松手在按钮外/被取消），
           兜底定时清除，避免残留的 ringConsumed 吞掉下一次真实点击 */
        setTimeout(()=>{ STATE.ringConsumed=false; },400);
        return;
    }
    /* 未拖动：环带内单击仍走双向点击区（回顶/到底），保持主按钮点击契约 */
    STATE.ringConsumed=false;
}
function onRingPointerCancel(e){
    if(!STATE.ringPending||STATE.ringPending.id!==e.pointerId)return;
    STATE.ringPending=null; STATE.ringDrag=false; STATE.ringConsumed=false;
    hideRingHud();
}
/* ---- 「跳到我的上一问」：按平台选择器找用户消息，跳到视口上方最近的一条 ---- */
/* 消息标记按站点自定义：customUserMsg_/customAiMsg_<platform> GM 键。
   解析顺序：自定义（校验通过）→ 平台内置 → generic 并集；结果缓存，写入设置时失效。 */
const MSG_SEL_CACHE={platform:null,user:null,ai:null,think:null};
const MSG_SEL_KEYS={user:'customUserMsg_',ai:'customAiMsg_',think:'customThinkMsg_'};
function resolveMsgSel(kind){
    if(MSG_SEL_CACHE.platform!==STATE.currentPlatform){MSG_SEL_CACHE.platform=STATE.currentPlatform;MSG_SEL_CACHE.user=MSG_SEL_CACHE.ai=MSG_SEL_CACHE.think=null;}
    if(MSG_SEL_CACHE[kind])return MSG_SEL_CACHE[kind];
    const raw=GM_getValue((MSG_SEL_KEYS[kind]||MSG_SEL_KEYS.ai)+STATE.currentPlatform,'');
    const tbl=kind==='user'?USER_MSG_SELECTORS:(kind==='think'?THINK_MSG_SELECTORS:ASSISTANT_MSG_SELECTORS);
    return MSG_SEL_CACHE[kind]=(raw?normalizeSelector(raw):'')||tbl[STATE.currentPlatform]||tbl.generic;
}
function invalidateMsgSelCache(){ MSG_SEL_CACHE.user=MSG_SEL_CACHE.ai=MSG_SEL_CACHE.think=null; }
function userMsgSelector(){ return resolveMsgSel('user'); }
function aiMsgSelector(){ return resolveMsgSel('ai'); }
function thinkMsgSelector(){ return resolveMsgSel('think'); }
/* 回合结构推断（未知站点兜底）：全局气泡几何看整个滚动容器宽，居中窄栏聊天（如 max-width:720px 居中）
   容易被判成「不够靠右」；这里改看消息容器自身的子项骨架，支持两种常见结构：
   A. 每个回合是一个子项（内部含右对齐窄提问 + 其余回复内容）——同骨架回合 ≥2 即聚成一类；
   B. 提问/回复是交替排列的兄弟子项——同骨架 (提问,回复) 相邻对 ≥2 即聚成一类。
   只返回提问侧元素，保守阈值与几何兜底一致，仍受后续 AI 反向排除与去重约束 */
function clusterTurnSkeletons(cont){
    if(!cont||!cont.querySelectorAll)return [];
    let rectBudget=1200;
    const rectOf=el=>{ if(!el||rectBudget<=0)return null; rectBudget--; try{ return el.getBoundingClientRect(); }catch(e){ return null; } };
    const cr=rectOf(cont);
    if(!cr||cr.width<=200)return [];
    const OWN=OWN_UI_SEL;
    let parents=[];
    try{ parents=Array.from(cont.querySelectorAll('div,section,article,ul,ol')); }catch(e){ return []; }
    const cap=Math.min(parents.length,700);
    const out=[], outSeen=new Set();
    const sigOf=el=>{
        let cls=''; try{ cls=typeof el.className==='string'?el.className:''; }catch(e){}
        const tok=cls.trim().split(/\s+/).filter(c=>c&&!c.startsWith('enh-'))[0]||'';
        return el.tagName.toLowerCase()+'|'+tok+'|'+Math.min(5,el.children.length);
    };
    for(let i=0;i<cap;i++){
        if(rectBudget<=0)break;
        const parent=parents[i];
        if(!parent||!parent.isConnected)continue;
        if(parent.closest&&parent.closest(OWN))continue;
        const kids=parent.children; if(!kids||kids.length<2||kids.length>160)continue;
        const pr=rectOf(parent); if(!pr||pr.width<160||pr.height<40)continue;
        const seq=[];
        for(let k=0;k<kids.length;k++){
            if(rectBudget<=0)break;
            const ch=kids[k];
            if(ch.closest&&ch.closest(OWN))continue;
            if(!((ch.textContent||'').trim()))continue;
            const chr=rectOf(ch); if(!chr||chr.height<12||chr.width<20)continue;
            let bubble=null;
            const consider=el=>{
                if(!el)return;
                const r=rectOf(el); if(!r)return;
                if(r.height<12||r.width<20||r.height>pr.height*1.6)return;
                const wr=r.width/pr.width;
                if(wr>=0.72||wr<0.08)return;
                if(pr.right-r.right>pr.width*0.15)return;
                if(!(el.textContent||'').trim())return;
                const area=r.width*r.height;
                if(!bubble||area>bubble.area)bubble={el,area};
            };
            consider(ch);
            let ds=[]; try{ ds=ch.querySelectorAll('div,section,article,p'); }catch(e){}
            const dcap=Math.min(ds.length,50);
            for(let j=0;j<dcap;j++){
                if(rectBudget<=0)break;
                consider(ds[j]);
            }
            seq.push({ch,user:bubble?bubble.el:null,sig:sigOf(ch)});
        }
        if(rectBudget<=0)break; /* 预算耗尽：丢弃半截扫描，避免拿不完整 seq 误聚类 */
        if(seq.length<2)continue;
        /* A：完整回合子项聚类（子项内除提问气泡外还有其它文本内容） */
        const turnClusters=new Map();
        for(const item of seq){
            if(!item.user)continue;
            const full=(item.ch.textContent||'').trim(), ut=(item.user.textContent||'').trim();
            const rest=ut&&full.indexOf(ut)>=0?full.replace(ut,'').trim():full;
            if(rest.length<2)continue; /* 纯提问行（结构 B 的提问子项），不当作完整回合 */
            let cl=turnClusters.get(item.sig);
            if(!cl){ cl={count:0,users:[]}; turnClusters.set(item.sig,cl); }
            cl.count++; if(cl.users.indexOf(item.user)<0)cl.users.push(item.user);
        }
        let bestTurn=null;
        turnClusters.forEach(cl=>{ if(cl.count>=2&&(!bestTurn||cl.count>bestTurn.count))bestTurn=cl; });
        /* B：兄弟消息交替排列（user 行后紧跟非 user 行），按相邻对分组 */
        const pairClusters=new Map();
        for(let j=0;j<seq.length-1;j++){
            const a=seq[j], b=seq[j+1];
            if(!a.user||b.user)continue;
            const ps=a.sig+'>'+b.sig;
            let cl=pairClusters.get(ps);
            if(!cl){ cl={count:0,users:[]}; pairClusters.set(ps,cl); }
            cl.count++; if(cl.users.indexOf(a.user)<0)cl.users.push(a.user);
        }
        let bestPair=null;
        pairClusters.forEach(cl=>{ if(cl.count>=2&&(!bestPair||cl.count>bestPair.count))bestPair=cl; });
        const picked=(bestTurn&&(!bestPair||bestTurn.count>=bestPair.count))?bestTurn:bestPair;
        if(!picked)continue;
        for(const u of picked.users){
            if(outSeen.has(u))continue;
            if(u.closest&&u.closest(OWN))continue;
            outSeen.add(u); out.push(u);
        }
        if(out.length>=80)break;
    }
    return out;
}
function findUserMessages(allowGeometry){
    const c=STATE.scrollContainer; if(!c)return [];
    const sel=userMsgSelector();
    let els=[]; if(sel){ try{ els=Array.from(c.querySelectorAll(sel)); }catch(e){} }
    /* 几何兜底：选择器一无所获（未知站点）时，找「窄气泡且右对齐」的元素当用户消息。
       保守阈值：宽 <72% 且 >8% 容器宽、右缘距容器右缘 <15% 容器宽、含文本、非自身 UI。
       误检代价分层：跳转按钮/侦测计数=落点偏差（可接受）；目录分割行=可见假行（不可接受）——
       目录路径传 allowGeometry=false 只认选择器命中 */
    if(!els.length&&allowGeometry!==false){
        const nowTs=performance.now(), gc=STATE.geoMsgCache;
        /* 几何兜底缓存：全量 div/section/article + 逐元素 rect 很贵；布局稳定（容器高未变）时复用：
           有命中 2.5s，空结果放宽到 8s（未知站点不再每 2.5s 重跑一轮结构推断），流式增高仍会立即失效重扫 */
        const gcTtl=gc&&Array.isArray(gc.els)&&gc.els.length===0?8000:2500;
        if(gc&&gc.c===c&&gc.sh===c.scrollHeight&&gc.ch===c.clientHeight&&nowTs-gc.ts<gcTtl){
            els=gc.els.slice();
        }else{
            const cr=c.getBoundingClientRect();
            if(cr.width>200){
                const cand=c.querySelectorAll('div,section,article');
                for(const el of cand){
                    if(el.closest(OWN_UI_SEL))continue;
                    const r=el.getBoundingClientRect();
                    if(r.height<12||r.height>cr.height)continue;
                    const wr=r.width/cr.width;
                    if(wr>=0.72||wr<0.08)continue;
                    if(cr.right-r.right>cr.width*0.15)continue;
                    if(!(el.textContent||'').trim())continue;
                    els.push(el);
                }
            }
            if(!els.length)els=clusterTurnSkeletons(c); /* 几何无命中：改按回合结构推断（居中窄栏聊天） */
            STATE.geoMsgCache={c,sh:c.scrollHeight,ch:c.clientHeight,ts:nowTs,els:els.slice()};
        }
    }
    const out=[]; const seen=new Set();
    /* 反向排除：候选若命中 AI 选择器或包着 AI 回复元素（如 DeepSeek 的 .ds-message 同时罩住问答两侧），不当用户消息。
       选择器层面已尽量收窄，这里按当前平台 AI 选择器再筛一道，免得「自动」芯片从脏样本反推脏选择器 */
    let aiSel=''; try{ aiSel=aiMsgSelector(); }catch(e){}
    let thinkSel=''; try{ thinkSel=thinkMsgSelector(); }catch(e){}
    const genericUI=STATE.currentPlatform==='generic';
    for(const el of els){
        if(!el.isConnected)continue;
        /* generic 的 AI 选择器包含 .prose/[class*="markdown"] 这类正文通用类，若用户提问内部恰好有这些类，
           不能再按“包着 AI 元素”整条排除；仅按元素自身是否命中处理 */
        if(aiSel){ try{ if(el.matches(aiSel)||(!genericUI&&el.querySelector(aiSel)))continue; }catch(e){} }
        /* 思考中/加载中的 AI 气泡尚无正文标记（如 DeepSeek 未出 .ds-markdown）：按思考块选择器再排一道 */
        if(thinkSel){ try{ if(el.matches(thinkSel)||el.querySelector(thinkSel))continue; }catch(e){} }
        const r=el.getBoundingClientRect();
        if(r.height<4||r.width<4)continue;
        /* 去重：沿父链检查是否已有祖先入选 */
        let covered=seen.has(el);
        if(!covered)for(let p=el.parentElement;p&&p!==c;p=p.parentElement){ if(seen.has(p)){covered=true;break;} }
        if(covered)continue;
        seen.add(el); out.push(el);
    }
    return out;
}
/* ============================================================================
   VIRTUAL INDEX & SEEK（自建观察索引 + 分段寻回）
   不监听站点请求、不调用私有接口、不点击站点自带时间线：只观察当前挂载的
   标题与用户提问，按滚动比例累积成会话索引；目标被虚拟列表卸载后，用
   “估算位置 + 邻域分段探测”把它重新找出来，再按实测坐标落点。
   ============================================================================ */
/* 所有内置 AI 平台都做滚动观察索引（纯内存/目录缓存，不改变滚动行为）；generic 兜底页不采样，避免误缓存普通网页标题 */
const VIRTUAL_INDEX_PLATFORMS=new Set(['aistudio','deepseek','claude','chatgpt','gemini','doubao','kimi','yuanbao','grok','tongyi','qwen','chatglm','zai','perplexity']);
/* 已知会卸载离屏轮次的平台：直接启用分段寻回/离屏目录点击；豆包有 lazyTop 历史懒加载，仍走原「迭代真顶」路径，不纳入 */
const VIRTUAL_SEEK_PLATFORMS=new Set(['aistudio','deepseek','chatgpt','gemini','claude','kimi','yuanbao']);
/* 仅 AI Studio 在章节跳转时强制瞬跳 + 落点守卫；其余平台保持原有平滑滚动体验，虚拟寻回内部自行瞬跳+校正 */
const VIRTUAL_INSTANT_PLATFORMS=new Set(['aistudio']);
function canAdaptiveVirtualSeek(){
    return STATE.currentPlatform!=='doubao'&&VIRTUAL_INDEX_PLATFORMS.has(STATE.currentPlatform);
}
function isVirtualSeekPlatform(){
    if(VIRTUAL_SEEK_PLATFORMS.has(STATE.currentPlatform))return true;
    if(!canAdaptiveVirtualSeek())return false;
    return !!(STATE.virtualEvidenceBucket&&STATE.virtualEvidenceBucket===STATE.tocBucket);
}
function isVirtualInstantPlatform(){ return VIRTUAL_INSTANT_PLATFORMS.has(STATE.currentPlatform); }
function waitMs(ms){ return new Promise(res=>setTimeout(res,ms)); }
function afterPaint(){
    return new Promise(res=>{
        if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(()=>res()));
        else setTimeout(res,16);
    });
}
function normLooseText(v){ return String(v==null?'':v).replace(/\s+/g,' ').trim().toLowerCase(); }
function anchorTextSame(a,b){
    const x=normLooseText(a), y=normLooseText(b);
    if(!x||!y)return false;
    if(x===y)return true;
    return (x.length>=8||y.length>=8)&&(x.startsWith(y)||y.startsWith(x));
}
function rawHeadingLevelOf(h){
    if(!h)return 3;
    return HEADING_LEVELS.get(h)||parseInt(h.tagName&&h.tagName.charAt(1),10)||parseInt(h.getAttribute&&h.getAttribute('aria-level'),10)||3;
}
function setScrollInstant(c,top){
    if(!c)return 0;
    const b=getScrollBounds(c), y=b.clampTop(Number(top)||0);
    try{ c.scrollTo({top:y,behavior:'instant'}); }catch(e){ c.scrollTop=y; }
    return c.scrollTop;
}
/* 顶部吸顶的用户提问会遮住标题：只读实际占据视口顶部的 pinned 节点高度 */
function topOverlayHeight(c,targetEl){
    if(!c||STATE.currentPlatform!=='aistudio')return 0;
    let pinned=[]; try{ pinned=Array.from(c.querySelectorAll('ms-chat-turn.is-pinned,.user-turn.is-pinned,.chat-turn-container.is-pinned,.user-prompt-container.is-pinned')); }catch(e){}
    if(!pinned.length)return 0;
    const cr=c.getBoundingClientRect(); let h=0;
    for(const n of pinned){
        if(!n.isConnected||n===targetEl||(n.contains&&n.contains(targetEl)))continue;
        const r=n.getBoundingClientRect();
        if(r.bottom<=cr.top+2||r.top>=cr.bottom)continue;
        if(r.top<=cr.top+12){ const over=r.bottom-cr.top; if(over>h)h=over; }
    }
    return Math.min(Math.max(0,h),c.clientHeight*0.45);
}
/* AI Studio 会把当前提问吸顶：它是浮层而不是正文流里的目标，寻回/上一问必须跳过，否则会被误当成已找到 */
function isPinnedPromptEl(el){
    if(!el)return false;
    try{
        if(el.classList&&el.classList.contains('is-pinned'))return true;
        if(el.closest&&el.closest('ms-chat-turn.is-pinned,.user-turn.is-pinned,.chat-turn-container.is-pinned,.user-prompt-container.is-pinned'))return true;
    }catch(e){}
    return false;
}
/* 目标元素应落到容器顶沿下方 pad+吸顶遮挡 处的原始 scrollTop（兼容 column-reverse/根滚动） */
function computeLandingScrollTop(c,el,pad){
    if(!c||!el||!el.isConnected)return c?c.scrollTop:0;
    const p=(pad==null?16:pad), overlay=topOverlayHeight(c,el);
    if(isRootScrollerEl(c))return Math.max(0,el.getBoundingClientRect().top+(window.scrollY||window.pageYOffset||0)-p-overlay);
    const b=getScrollBounds(c);
    const raw=el.getBoundingClientRect().top-c.getBoundingClientRect().top+normalizedScrollTop(c)+b.minTop-p-overlay;
    return b.clampTop(raw);
}
function cancelLandingGuard(){
    if(typeof STATE.landingGuardCleanup==='function'){ try{ STATE.landingGuardCleanup(); }catch(e){} }
    STATE.landingGuardCleanup=null;
}
/* 落点守卫：虚拟列表重排/测量完成后，目标可能偏移；短时复核并纠偏，用户一动手立即让位 */
function armLandingGuard(c,el,opts){
    if(!c||!el||!el.isConnected||!isVirtualSeekPlatform())return;
    opts=opts||{};
    cancelLandingGuard();
    let active=true, unbind=null; const timers=[];
    const cleanup=()=>{
        if(!active)return; active=false;
        timers.forEach(id=>{ try{clearTimeout(id);}catch(e){} });
        if(unbind){ try{unbind();}catch(e){} unbind=null; }
        if(STATE.landingGuardCleanup===cleanup)STATE.landingGuardCleanup=null;
    };
    const adjust=()=>{
        if(!active||!c.isConnected)return cleanup();
        if(!el.isConnected)return cleanup();
        const want=computeLandingScrollTop(c,el,opts.pad==null?16:opts.pad);
        if(Math.abs(c.scrollTop-want)>6)setScrollInstant(c,want);
    };
    unbind=bindUserInputInterrupt(cleanup);
    STATE.landingGuardCleanup=cleanup;
    [70,180,360,620].forEach(ms=>timers.push(setTimeout(adjust,ms)));
    timers.push(setTimeout(cleanup,760));
}
function cancelVirtualSeek(){
    const ctx=STATE.virtualSeek;
    if(ctx&&ctx.active){ try{ctx.stop();}catch(e){} }
    STATE.virtualSeek=null;
}
function startVirtualSeek(run){
    const c=STATE.scrollContainer; if(!c)return null;
    cancelVirtualSeek(); cancelLandingGuard(); cancelEdgeGuard();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    STATE.suppressSaveUntil=Math.max(STATE.suppressSaveUntil||0,Date.now()+15000);
    const ctx={c,origin:c.scrollTop,active:true,abortedByUser:false,completed:false,anchorSeq:beginAnchorLock(c),statusShown:false,unbind:null,stop:null};
    const stop=()=>{
        if(!ctx.active)return;
        ctx.active=false;
        if(ctx.unbind){ try{ctx.unbind();}catch(e){} ctx.unbind=null; }
        if(ctx.statusShown)hideTrueTopStatus();
        try{ endAnchorLock(c,ctx.anchorSeq); }catch(e){}
        if(STATE.virtualSeek===ctx)STATE.virtualSeek=null;
        if(ctx.completed&&!ctx.abortedByUser){ STATE.suppressSaveUntil=0; try{ saveScrollPosition(true); }catch(e){} }
        else if(ctx.abortedByUser)STATE.suppressSaveUntil=0; /* 用户接管立即解禁，避免停在当前位置后刷新丢失 */
        else STATE.suppressSaveUntil=Math.min(STATE.suppressSaveUntil||0,Date.now()+1000);
    };
    ctx.stop=stop;
    ctx.unbind=bindUserInputInterrupt(()=>{ if(!ctx.active)return; ctx.abortedByUser=true; stop(); });
    STATE.virtualSeek=ctx;
    Promise.resolve().then(()=>run(ctx)).catch(err=>{ try{ console.warn('[AI Chat Scroll Navigator] virtual seek failed',err); }catch(e){} }).finally(()=>{ if(ctx.active)stop(); });
    return ctx;
}
function showSeekStatus(ctx){
    if(!ctx||ctx.statusShown)return;
    ctx.statusShown=true;
    try{ showTrueTopStatus(t('virtualSeekStatus')); }catch(e){}
}
async function settleVirtualScroll(ctx,ms){
    if(!ctx||!ctx.active)return;
    await afterPaint();
    if(!ctx.active)return;
    await waitMs(ms==null?80:ms);
    if(!ctx.active)return;
    await afterPaint();
}
function findLivePromptMatch(target){
    if(!target)return null;
    const want=normLooseText(target.text); if(!want)return null;
    const c=STATE.scrollContainer;
    let msgs=[]; try{ msgs=findUserMessages(false); }catch(e){}
    const total=c?Math.max(1,c.scrollHeight-c.clientHeight):0;
    const contTop=c?getContViewportTop(c):0, norm=c?normalizedScrollTop(c):0;
    const hasY=target.y!=null&&Number.isFinite(Number(target.y));
    const hasF=target.frac!=null&&Number.isFinite(Number(target.frac))&&total>0;
    const near=m=>{
        if(!c||(!hasY&&!hasF))return true;
        const y=m.getBoundingClientRect().top-contTop+norm;
        if(hasY&&Math.abs(y-Number(target.y))<=240)return true;
        if(hasF&&Math.abs(y/total-Number(target.frac))<=Math.min(0.05,240/Math.max(1,total)))return true;
        return false;
    };
    const distY=m=>{
        if(!c)return 0;
        const y=m.getBoundingClientRect().top-contTop+norm;
        if(hasY)return Math.abs(y-Number(target.y));
        if(hasF)return Math.abs(y/total-Number(target.frac))*total;
        return 0;
    };
    let pref=null; const exact=[];
    for(const m of msgs){
        if(isPinnedPromptEl(m))continue; /* 吸顶浮层不是正文流里的提问 */
        const cand=normLooseText(tocElementText(m));
        if(!cand)continue;
        if(cand===want){ if(near(m))exact.push(m); }
        else if(!pref&&want.length>=8&&(cand.startsWith(want)||want.startsWith(cand))&&near(m))pref=m;
    }
    if(exact.length){
        if(exact.length>1||hasY||hasF)exact.sort((a,b)=>distY(a)-distY(b));
        return exact[0];
    }
    return pref;
}
function findLiveHeadingMatch(target,anchorEl,opts){
    const c=STATE.scrollContainer; if(!c||!target)return null;
    const want=normLooseText(target.text); if(!want)return null;
    let hs=[]; try{ hs=collectHeadings(c); }catch(e){ return null; }
    const cleaned=hs.map(h=>normLooseText(tocElementText(h)));
    let matches=hs.filter((h,i)=>cleaned[i]===want);
    if(!matches.length&&want.length>=8)matches=hs.filter((h,i)=>cleaned[i].startsWith(want));
    if(!matches.length)return null;
    if(target.rawLevel){
        const sameLv=matches.filter(h=>rawHeadingLevelOf(h)===target.rawLevel);
        if(sameLv.length)matches=sameLv;
    }
    const total=Math.max(1,c.scrollHeight-c.clientHeight);
    const contTop=getContViewportTop(c), norm=normalizedScrollTop(c);
    const posOf=h=>h.getBoundingClientRect().top-contTop+norm;
    const hasY=target.y!=null&&Number.isFinite(Number(target.y));
    const hasF=target.frac!=null&&Number.isFinite(Number(target.frac));
    const near=h=>{
        if(!hasY&&!hasF)return true;
        const y=posOf(h);
        if(hasY&&Math.abs(y-Number(target.y))<=240)return true;
        if(hasF&&Math.abs(y/total-Number(target.frac))<=Math.min(0.05,240/total))return true;
        return false;
    };
    const dist=h=>{
        const y=posOf(h);
        if(hasY)return Math.abs(y-Number(target.y));
        if(hasF)return Math.abs(y/total-Number(target.frac))*total;
        return 0;
    };
    if(anchorEl&&anchorEl.isConnected){
        /* 有提问锚点时，只接受锚点之后（且在下一问之前）的标题；同名标题在上一轮回答里也可能出现，绝不往回命中 */
        const ay=posOf(anchorEl);
        let ordered=matches.map(h=>({h,y:posOf(h)})).filter(x=>x.y>=ay-4).sort((a,b)=>a.y-b.y);
        const maxY=opts&&opts.maxY;
        if(typeof maxY==='number'&&Number.isFinite(maxY))ordered=ordered.filter(x=>x.y<maxY-4);
        if(!ordered.length)return null;
        if(hasY||hasF){
            const nearOrdered=ordered.filter(x=>near(x.h));
            /* 当前轮内唯一文本命中时允许坐标漂移超过 240px（前文流式增高/缩放），仍以 maxY 锁定在本轮回答内 */
            if(nearOrdered.length)ordered=nearOrdered;
            else if(!(opts&&opts.relaxNear&&ordered.length===1))return null;
        }
        if((hasY||hasF)&&ordered.length>1)ordered.sort((a,b)=>dist(a.h)-dist(b.h));
        return ordered[0].h;
    }
    const nearMatches=matches.filter(near);
    if(!nearMatches.length)return null;
    if(nearMatches.length>1&&(hasY||hasF))nearMatches.sort((a,b)=>dist(a)-dist(b));
    return nearMatches[0];
}
function findLiveForDescriptor(desc,anchorEl){
    if(!desc)return null;
    return desc.kind==='prompt'?findLivePromptMatch(desc):findLiveHeadingMatch(desc,anchorEl);
}
async function landOnVirtualElement(ctx,el,desc,opts){
    opts=opts||{};
    const c=ctx.c; let cur=el; const pad=opts.pad==null?16:opts.pad;
    let want=computeLandingScrollTop(c,cur,pad);
    if(opts.showUndo)showUndoBar(c,ctx.origin,want);
    setScrollInstant(c,want);
    if(!ctx.active)return true;
    await afterPaint();
    for(const ms of [70,160]){
        if(!ctx.active)return true;
        await waitMs(ms);
        if(!ctx.active)return true;
        if(!cur||!cur.isConnected){ const again=findLiveForDescriptor(desc,opts.anchorEl||null); if(again)cur=again; else break; }
        const next=computeLandingScrollTop(c,cur,pad);
        if(Math.abs(next-c.scrollTop)>6)setScrollInstant(c,next);
    }
    if(desc.kind==='heading'&&cur&&cur.isConnected&&opts.flash!==false){ try{ flashHeading(cur); }catch(e){} }
    return true;
}
/* 锚点定位到提问后，沿当前回答向下逐屏找标题；碰到下一问立即收手（说明不在这一轮回答里） */
async function scanDownFromAnchor(ctx,desc,anchorEl){
    const c=ctx.c, step=Math.max(150,Math.round(c.clientHeight*0.68)), t0=Date.now();
    const hasTargetHint=(desc&&((desc.y!=null&&Number.isFinite(Number(desc.y)))||(desc.frac!=null&&Number.isFinite(Number(desc.frac)))));
    for(let i=0;i<28&&ctx.active&&Date.now()-t0<4200;i++){
        const anchorAlive=!!(anchorEl&&anchorEl.isConnected);
        let nextY=Infinity, norm=0;
        if(anchorAlive){
            const contTop=getContViewportTop(c); norm=normalizedScrollTop(c);
            const aY=anchorEl.getBoundingClientRect().top-contTop+norm;
            let prompts=[]; try{ prompts=findUserMessages(false); }catch(e){}
            for(const p of prompts){
                if(p===anchorEl||isPinnedPromptEl(p))continue; /* 吸顶浮层不是正文流里的下一条提问 */
                const y=p.getBoundingClientRect().top-contTop+norm;
                if(y>aY+12&&y<nextY)nextY=y;
            }
        }
        const hit=findLiveHeadingMatch(desc,anchorAlive?anchorEl:null,anchorAlive?{relaxNear:true,maxY:nextY}:null);
        if(hit)return hit;
        if(!ctx.active)return null;
        if(anchorAlive){
            if(nextY<norm+c.clientHeight-12)return null;
        }else if(!hasTargetHint)return null;
        const b=getScrollBounds(c);
        if(c.scrollTop>=b.maxTop-2)return null;
        setScrollInstant(c,Math.min(b.maxTop,c.scrollTop+step));
        await settleVirtualScroll(ctx,75);
    }
    const anchorAlive=!!(anchorEl&&anchorEl.isConnected);
    let maxY=Infinity;
    if(anchorAlive){
        const contTop=getContViewportTop(c), norm=normalizedScrollTop(c);
        const aY=anchorEl.getBoundingClientRect().top-contTop+norm;
        let prompts=[]; try{ prompts=findUserMessages(false); }catch(e){}
        for(const p of prompts){
            if(p===anchorEl||isPinnedPromptEl(p))continue;
            const y=p.getBoundingClientRect().top-contTop+norm;
            if(y>aY+12&&y<maxY)maxY=y;
        }
    }
    return ctx.active?findLiveHeadingMatch(desc,anchorAlive?anchorEl:null,anchorAlive?{relaxNear:true,maxY}:null):null;
}
/* 寻回核心：优先直接命中 -> 标题用“前一提问”锚点定位并向下找 -> 估算比例跳转 -> 近区/远区分段探测 */
async function seekDescriptor(ctx,desc,opts){
    opts=opts||{};
    if(!ctx||!ctx.active||!desc)return null;
    const c=ctx.c;
    if(opts.showStatus!==false)showSeekStatus(ctx);
    if(desc.kind==='heading'&&desc.anchorText){
        /* 锚点若比目标早过多屏（估算距离超出向下扫描上限），说明缓存里只剩很旧的提问，
           直接走比例定位更快；仍保留真正长回答内的锚点向下查找 */
        const total=Math.max(1,c.scrollHeight-c.clientHeight);
        const aF=Number(desc.anchorFrac), dF=Number(desc.frac);
        const step0=Math.max(150,Math.round(c.clientHeight*0.68));
        const anchorDist=(Number.isFinite(aF)&&Number.isFinite(dF))?(dF-aF)*total:NaN;
        const anchorReachable=!Number.isFinite(anchorDist)||anchorDist<=step0*26;
        if(anchorReachable){
            const anchorDesc={kind:'prompt',text:desc.anchorText,frac:desc.anchorFrac,y:(desc.anchorY!=null?desc.anchorY:null),rawLevel:0};
            const anchorEl=await seekDescriptor(ctx,anchorDesc,{pad:16,showUndo:false,showStatus:false,final:false,restoreOnFail:false,silent:true});
            if(ctx.active&&anchorEl){
                const hit=await scanDownFromAnchor(ctx,desc,anchorEl);
                if(hit){
                    await landOnVirtualElement(ctx,hit,desc,{pad:opts.pad,showUndo:opts.showUndo,anchorEl});
                    if(opts.final!==false)ctx.completed=true;
                    return hit;
                }
            }
            if(!ctx.active)return null;
        }
    }
    let el=findLiveForDescriptor(desc,opts.anchorEl||null);
    if(el){
        await landOnVirtualElement(ctx,el,desc,{pad:opts.pad,showUndo:opts.showUndo,anchorEl:opts.anchorEl});
        if(opts.final!==false)ctx.completed=true;
        return el;
    }
    const b=getScrollBounds(c);
    const baseTop=setScrollInstant(c,b.minTop+Math.min(1,Math.max(0,Number(desc.frac)||0))*b.max);
    await settleVirtualScroll(ctx,95);
    if(!ctx.active)return null;
    el=findLiveForDescriptor(desc,opts.anchorEl||null);
    if(el){
        await landOnVirtualElement(ctx,el,desc,{pad:opts.pad,showUndo:opts.showUndo,anchorEl:opts.anchorEl});
        if(opts.final!==false)ctx.completed=true;
        return el;
    }
    const step=Math.max(150,Math.round(c.clientHeight*0.62));
    const tryAt=async(top)=>{
        if(!ctx.active)return null;
        setScrollInstant(c,top);
        await settleVirtualScroll(ctx,78);
        if(!ctx.active)return null;
        const hit=findLiveForDescriptor(desc,opts.anchorEl||null);
        if(hit){
            await landOnVirtualElement(ctx,hit,desc,{pad:opts.pad,showUndo:opts.showUndo,anchorEl:opts.anchorEl});
            if(opts.final!==false)ctx.completed=true;
        }
        return hit;
    };
    /* 近区：估算位向下 5 屏，再回到估算位向上 5 屏 */
    let y=baseTop;
    for(let i=0;i<5&&ctx.active;i++){
        const nb=getScrollBounds(c); if(y>=nb.maxTop-2)break;
        y=Math.min(nb.maxTop,y+step);
        const hit=await tryAt(y); if(hit)return hit;
    }
    setScrollInstant(c,baseTop); await settleVirtualScroll(ctx,55);
    y=baseTop;
    for(let i=0;i<5&&ctx.active;i++){
        const nb=getScrollBounds(c); if(y<=nb.minTop+2)break;
        y=Math.max(nb.minTop,y-step);
        const hit=await tryAt(y); if(hit)return hit;
    }
    /* 远区：估算位向下/向上大步扫（最多 18 步或 4.5s），兜底虚拟高度估算漂移 */
    const t0=Date.now();
    for(const dir of [1,-1]){
        if(!ctx.active||Date.now()-t0>4500)break;
        setScrollInstant(c,baseTop); await settleVirtualScroll(ctx,50);
        y=baseTop;
        for(let i=0;i<9&&ctx.active&&Date.now()-t0<4500;i++){
            const nb=getScrollBounds(c);
            const ny=y+dir*Math.round(step*1.25);
            if(ny<=nb.minTop+2||ny>=nb.maxTop-2)break;
            y=ny;
            const hit=await tryAt(y); if(hit)return hit;
        }
    }
    if(!ctx.active)return null;
    if(opts.restoreOnFail!==false){
        setScrollInstant(c,ctx.origin); await settleVirtualScroll(ctx,60);
        if(opts.silent!==true&&opts.final!==false)showToast(t('virtualSeekNotFound'));
    }
    return null;
}
/* ---- 提问索引缓存（持久化到 promptStore_<bucket>，供目录跨虚拟滚动补全与锚点寻回） ---- */
function promptIndexStore(){
    if(!STATE.promptStore){ STATE.promptStore=new Map(); if(!STATE.promptBucket)STATE.promptBucket=tocBucket(); }
    return STATE.promptStore;
}
function rememberPromptEntries(msgs,total,contTop,normTop,now){
    const store=promptIndexStore(), ts=now||Date.now(), out=[];
    /* 文本→条目索引：避免每条提问都对整个 store 做线性扫描（O(N×M)） */
    const byText=new Map();
    for(const [k,v] of store){
        const a=byText.get(v.t); if(a)a.push([k,v]); else byText.set(v.t,[[k,v]]);
    }
    for(const el of (msgs||[])){
        if(!el||!el.isConnected)continue;
        const r=el.getBoundingClientRect(); if(r.height<4||r.width<4)continue;
        const text=tocElementText(el);
        if(!text)continue;
        const frac=Math.min(1,Math.max(0,(r.top-contTop+normTop)/total));
        const fq=Math.round(frac*100)/100, y=Math.round(frac*total);
        let key=null, hit=null;
        const fracTol=Math.min(0.025,120/Math.max(1,total)); /* 长对话按像素封顶，避免把相隔很远的同名提问合并 */
        const cand=byText.get(text);
        if(cand){ for(const [k,v] of cand){ if(Math.abs((v.f||0)-frac)<fracTol){key=k;hit=v;break;} } }
        if(hit){
            if(hit.f!==fq||hit.y!==y){ hit.f=fq; hit.y=y; STATE.promptDirty=true; }
            hit.ts=ts;
        }
        else{
            let base=text+'|'+Math.round(fq*100), n=1; key=base;
            while(store.has(key))key=base+'|'+(n++);
            hit={t:text,l:1,f:fq,ts,y}; store.set(key,hit); STATE.promptDirty=true;
            const a=byText.get(text); if(a)a.push([key,hit]); else byText.set(text,[[key,hit]]);
        }
        out.push({el,text,frac,fq,key});
    }
    if(store.size>PROMPT_STORE_MAX){
        const stale=Array.from(store.entries()).sort((a,b)=>(a[1].ts||0)-(b[1].ts||0));
        for(let i=0;i<stale.length-PROMPT_STORE_MAX;i++)store.delete(stale[i][0]);
    }
    return out;
}
function rememberHeadingEntries(headings,total,contTop,normTop,now){
    const store=STATE.tocStore; if(!store)return;
    const ts=now||Date.now();
    const fracTol=Math.min(0.025,90/Math.max(1,total)); /* 同名标题按像素封顶判重，避免跨轮误合并 */
    const stalePx=Math.min(40,Math.max(8,total*0.006)); /* 流式改写标题后，同位置旧文本幽灵条目清掉 */
    /* 文本|级别 → 条目索引：查找命中项不再线性遍历整个 store */
    const storeBySig=new Map();
    for(const [k,v] of store){
        const sig=v.t+'\u0000'+v.l, a=storeBySig.get(sig);
        if(a)a.push([k,v]); else storeBySig.set(sig,[[k,v]]);
    }
    const prepared=[];
    for(const h of (headings||[])){
        if(!h||!h.isConnected)continue;
        const text=tocElementText(h); if(!text)continue;
        const lv=rawHeadingLevelOf(h), tv=text;
        const r=h.getBoundingClientRect();
        const frac=Math.min(1,Math.max(0,(r.top-contTop+normTop)/total));
        const fq=Math.round(frac*100)/100, y=Math.round(frac*total), tol=Math.max(1,total*0.02);
        const ps=PSEUDO_HEADINGS.has(h)?1:0;
        let hit=null, hitKey=null;
        const cand=storeBySig.get(tv+'\u0000'+lv);
        if(cand){
            for(const [k,v] of cand){
                if(Math.abs((v.f||0)-frac)<fracTol){hit=v;hitKey=k;break;}
            }
        }
        prepared.push({lv,tv,frac,fq,y,tol,ps,hit,hitKey});
    }
    if(!prepared.length)return;
    /* 先保护本批仍在 DOM 的条目（含命中旧键但 fq 未变的 hit），同批近邻异名同级标题不会互相删除 */
    const liveProtected=new Set();
    for(const a of prepared){
        if(a.hit)liveProtected.add(a.hit);
        const nk=tocKey(a.tv,a.lv,a.fq);
        const nv=store.get(nk); if(nv)liveProtected.add(nv);
    }
    /* 清理判定索引：prepared 按「级别|文本」分组 + 按级别 y 排序（窗口二分），替代 store×prepared 的 some 全扫 */
    const prepBySig=new Map(), prepByLv=new Map();
    for(const a of prepared){
        const sig=a.lv+'\u0000'+a.tv, sa=prepBySig.get(sig);
        if(sa)sa.push(a); else prepBySig.set(sig,[a]);
        const la=prepByLv.get(a.lv);
        if(la)la.push(a); else prepByLv.set(a.lv,[a]);
    }
    for(const la of prepByLv.values())la.sort((a,b)=>a.y-b.y);
    const hasNearbyOther=(lv,tv,oy)=>{
        const la=prepByLv.get(lv); if(!la)return false;
        let lo=0,hi=la.length;
        while(lo<hi){ const mid=(lo+hi)>>1; if(la[mid].y<oy-stalePx)lo=mid+1; else hi=mid; }
        for(let i=lo;i<la.length&&la[i].y<=oy+stalePx;i++){
            if(la[i].tv!==tv&&Math.abs(la[i].y-oy)<=stalePx)return true;
        }
        return false;
    };
    for(const [k,v] of Array.from(store.entries())){
        if(liveProtected.has(v))continue;
        const sameSig=prepBySig.get(v.l+'\u0000'+v.t);
        let matched=false;
        if(sameSig){ for(const a of sameSig){ if(Math.abs((v.f||0)-a.frac)<fracTol){matched=true;break;} } }
        if(matched)continue;
        const oy=(typeof v.y==='number'&&Number.isFinite(v.y))?v.y:(v.f*total);
        /* 只在时间窗内清理异名旧条目：虚拟高度漂移时两个不同轮次的旧标题可能落到近邻坐标，不能跨轮误删 */
        const recentRewrite=!!v.ts&&ts>=v.ts&&ts-v.ts<=TOC_STALE_WINDOW_MS;
        if(recentRewrite&&hasNearbyOther(v.l,v.t,oy)){
            store.delete(k); STATE.tocDirty=true;
        }
    }
    for(const a of prepared){
        const {lv,tv,fq,y,tol,ps}=a;
        let hit=a.hit;
        if(hit){
            if(typeof hit.y!=='number'||Math.abs(hit.y-y)>tol){hit.y=y;STATE.tocDirty=true;}
            if(hit.f!==fq){hit.f=fq;STATE.tocDirty=true;}
            if(!!hit.p!==!!ps){hit.p=ps?1:0;STATE.tocDirty=true;}
            hit.ts=ts;
        }else{
            const key=tocKey(tv,lv,fq), prev=store.get(key);
            if(prev){
                prev.ts=ts; liveProtected.add(prev);
                if(typeof prev.y!=='number'||Math.abs(prev.y-y)>tol){prev.y=y;STATE.tocDirty=true;}
                if(!!prev.p!==!!ps){prev.p=ps?1:0;STATE.tocDirty=true;}
            }else{
                const entry={t:tv,l:lv,f:fq,ts,y}; if(ps)entry.p=1;
                store.set(key,entry); liveProtected.add(entry); STATE.tocDirty=true;
            }
        }
    }
}
/* 未列入 VIRTUAL_SEEK_PLATFORMS 的内置平台：若滚动前后有已挂载锚点脱离 DOM，
   且滚动位移足够大（排除原地流式重绘），说明该站点也会卸载离屏轮次 → 本会话自动启用分段寻回 */
function detectVirtualUnmount(c,prompts,headings){
    if(isVirtualSeekPlatform()||!canAdaptiveVirtualSeek()||STATE.routePending||!STATE.tocBucket)return;
    const prev=STATE.virtualProbe;
    if(prev&&prev.c===c&&prev.bucket===STATE.tocBucket&&c.isConnected){
        const moved=Math.abs(c.scrollTop-prev.scrollTop)>Math.max(160,c.clientHeight*0.35);
        if(moved&&prev.els.some(el=>el&&!el.isConnected)){
            STATE.virtualEvidenceBucket=STATE.tocBucket;
            try{ syncPrevUserDim(); }catch(e){}
        }
    }
    STATE.virtualProbe={c,bucket:STATE.tocBucket,scrollTop:c.scrollTop,els:(prompts||[]).concat(headings||[]).slice(0,60)};
}
/* 是否正在流式输出：1200ms 内有内容变更，且不是单次 DOM 批次（窗口内 ≥3 批）——避免单次内容注入被误判为流式而推迟目录重建 */
function isContentStreaming(now){
    const t=now==null?performance.now():now;
    return t-(STATE.lastContentMutationTs||0)<1200&&(STATE.mutBurstCount||0)>=3;
}
/* 锚点采样调度常量：滚动停止后 debounce、空闲执行，普通最小间隔 2s；流式期间放宽到 4s */
const ANCHOR_SAMPLE_DEBOUNCE=320;
const ANCHOR_SAMPLE_MIN_GAP=2000;
const ANCHOR_SAMPLE_STREAM_GAP=4000;
/* 滚动/变更时调度采样当前挂载的锚点，面板没开也能“边滚边攒”；重活推迟到 idle，避免和滚动/流式渲染抢主线程 */
function sampleVisibleAnchors(force){
    const c=STATE.scrollContainer; if(!c||!c.isConnected)return;
    if(!VIRTUAL_INDEX_PLATFORMS.has(STATE.currentPlatform))return;
    if(location.href!==STATE.lastHref&&!STATE.routePending){ try{ onSpaNavigate(); }catch(e){} return; }
    if(STATE.routePending||!STATE.tocStore)return;
    const nowPerf=performance.now();
    const gap=isContentStreaming(nowPerf)?ANCHOR_SAMPLE_STREAM_GAP:ANCHOR_SAMPLE_MIN_GAP;
    if(!force&&STATE.anchorSampleLastTs&&nowPerf-STATE.anchorSampleLastTs<gap)return;
    const total=Math.max(1,c.scrollHeight-c.clientHeight); if(total<=0)return;
    STATE.anchorSampleLastTs=nowPerf;
    const contTop=getContViewportTop(c), normTop=normalizedScrollTop(c), now=Date.now();
    let prompts=[], headings=[];
    try{ prompts=findUserMessages(false); rememberPromptEntries(prompts,total,contTop,normTop,now); }catch(e){}
    try{ headings=collectHeadings(c); rememberHeadingEntries(headings,total,contTop,normTop,now); }catch(e){}
    try{ detectVirtualUnmount(c,prompts,headings); }catch(e){}
    try{ persistTocStore(false); }catch(e){}
    try{ persistPromptStore(false); }catch(e){}
}
/* 滚动调用（kind='scroll'）持续 debounce 到停止后 320ms；变更/定时调用只保留一个待执行定时器，不叠加 */
function scheduleAnchorSample(delay,kind){
    if(!VIRTUAL_INDEX_PLATFORMS.has(STATE.currentPlatform))return;
    const ms=delay==null?ANCHOR_SAMPLE_DEBOUNCE:delay;
    if(kind==='scroll'){
        if(STATE.anchorSampleTimer){ try{clearTimeout(STATE.anchorSampleTimer);}catch(e){} }
        STATE.anchorSampleTimer=setTimeout(runAnchorSample,ms);
        return;
    }
    if(STATE.anchorSampleTimer)return;
    STATE.anchorSampleTimer=setTimeout(runAnchorSample,ms);
}
function runAnchorSample(){
    STATE.anchorSampleTimer=null;
    const now=performance.now();
    /* 还在连续滚动：继续 debounce，等停下后一次性采样 */
    if(now-(STATE.lastScrollActivityTs||0)<200){
        STATE.anchorSampleTimer=setTimeout(runAnchorSample,ANCHOR_SAMPLE_DEBOUNCE);
        return;
    }
    const mutating=isContentStreaming(now);
    const gap=mutating?ANCHOR_SAMPLE_STREAM_GAP:ANCHOR_SAMPLE_MIN_GAP;
    const sinceLast=STATE.anchorSampleLastTs?now-STATE.anchorSampleLastTs:Infinity;
    if(sinceLast<gap){
        STATE.anchorSampleTimer=setTimeout(runAnchorSample,gap-sinceLast);
        return;
    }
    /* 空闲时段执行采样，避开滚动/流式渲染的繁忙帧 */
    const fire=()=>{ STATE.anchorSampleIdleCancel=null; sampleVisibleAnchors(false); };
    try{
        if(typeof requestIdleCallback==='function'){
            const id=requestIdleCallback(fire,{timeout:1500});
            STATE.anchorSampleIdleCancel=()=>{ try{ if(typeof cancelIdleCallback==='function')cancelIdleCallback(id); }catch(e){} };
        }else{
            const id=setTimeout(fire,0);
            STATE.anchorSampleIdleCancel=()=>{ try{clearTimeout(id);}catch(e){} };
        }
    }catch(e){ fire(); }
}
function findAnchorPromptForFrac(frac){
    const store=STATE.promptStore; if(!store||!store.size)return null;
    const f=Math.min(1,Math.max(0,Number(frac)||0));
    const c=STATE.scrollContainer, total=c?Math.max(1,c.scrollHeight-c.clientHeight):0;
    const curFracOf=v=>(total>0&&typeof v.y==='number'&&Number.isFinite(v.y))?Math.min(1,Math.max(0,v.y/total)):(v.f||0);
    let best=null, bestF=-1;
    for(const v of store.values()){
        const vf=curFracOf(v);
        if(vf<=f+0.012&&vf>bestF){best=v;bestF=vf;}
    }
    return best?{text:best.t,frac:bestF,y:(typeof best.y==='number'?best.y:null)}:null;
}
function buildPromptSectionItems(cont,msgs,total,contTop,max){
    const normTop=cont?normalizedScrollTop(cont):0;
    const live=rememberPromptEntries(msgs||[],total,contTop,normTop,Date.now());
    const items=[];
    for(const l of live){
        items.push({kind:'user',text:l.text,label:l.text.slice(0,44)||t('userTurnItem'),el:l.el,frac:l.frac,order:2e6+items.length,ghost:false});
    }
    const store=STATE.promptStore;
    if(store){
        let gi=0; const fracTol=Math.min(0.025,120/Math.max(1,total));
        /* 归一化文本预计算一次：避免每条 store 记录都对全部已挂载/幽灵条重跑 normLooseText（正则） */
        const normItems=items.map(x=>normLooseText(x.text));
        for(const v of store.values()){
            const vf=(typeof v.y==='number'&&Number.isFinite(v.y))?Math.min(1,Math.max(0,v.y/total)):v.f;
            const nv=normLooseText(v.t);
            let dup=false;
            for(let i=0;i<items.length;i++){
                if(Math.abs(items[i].frac-vf)>=fracTol)continue;
                const x=normItems[i];
                if(!x||!nv)continue;
                if(x===nv||((x.length>=8||nv.length>=8)&&(x.startsWith(nv)||nv.startsWith(x)))){dup=true;break;}
            }
            if(dup)continue;
            items.push({kind:'user',text:v.t,label:String(v.t).slice(0,44)||t('userTurnItem'),el:{isConnected:false},frac:vf,y:(typeof v.y==='number'?v.y:null),order:2e6+2000+gi++,ghost:true});
            normItems.push(nv);
        }
    }
    items.sort((a,b)=>a.frac-b.frac||a.order-b.order);
    return items.slice(0,Math.max(1,max||100));
}
function virtualSeekToPromptItem(it){
    const c=STATE.scrollContainer; if(!c||!it)return;
    startVirtualSeek(async ctx=>{
        const desc={kind:'prompt',text:it.text||it.label||'',frac:it.frac,y:(it.y!=null?it.y:null),rawLevel:0};
        await seekDescriptor(ctx,desc,{pad:24,showUndo:true});
    });
}
function virtualSeekToHeadingItem(it){
    const c=STATE.scrollContainer; if(!c||!it)return;
    startVirtualSeek(async ctx=>{
        const anchor=findAnchorPromptForFrac(it.frac);
        const desc={kind:'heading',text:it.text,rawLevel:it.rawLevel||it.level||3,frac:it.frac,y:(it.y!=null?it.y:null),anchorText:anchor?anchor.text:null,anchorFrac:anchor?anchor.frac:0,anchorY:anchor?anchor.y:null};
        await seekDescriptor(ctx,desc,{pad:16,showUndo:true});
    });
}
/* 虚拟滚动上的“上一问”：当前 DOM 没有上一问时，用分段反向探测把它找出来，而不是直接跳到最顶 */
function scrollToPrevUserMsg(){
    const c=STATE.scrollContainer; if(!c)return;
    if(STATE.virtualSeek&&STATE.virtualSeek.active)return;
    const msgs=findUserMessages();
    const contTop=getContViewportTop(c), b=getScrollBounds(c), normTop=normalizedScrollTop(c);
    const viewTop=normTop+8;
    let target=null, targetEl=null;
    for(const m of msgs){
        if(isPinnedPromptEl(m))continue;
        const top=m.getBoundingClientRect().top-contTop+normTop;
        if(top<viewTop-4&&(target===null||top>target)){target=top;targetEl=m;}
    }
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    if(target!==null){
        const targetRaw=target-24+b.minTop;
        showUndoBar(c,c.scrollTop,targetRaw);
        safeScrollTo(c,targetRaw);
        if(isVirtualSeekPlatform()&&targetEl&&needsInstantScroll())armLandingGuard(c,targetEl,{pad:24});
        return;
    }
    /* 未硬编码的平台即使还没等到滚动采样，只要当前滚动位置>0、DOM 里存在提问却都在视口下方，
       也说明之前的提问已被虚拟列表卸载；当场启用分段寻回，而不是退回跳顶 */
    if(target===null&&!isVirtualSeekPlatform()&&canAdaptiveVirtualSeek()&&b.max>0&&normTop>8&&(msgs.length||(STATE.promptStore&&STATE.promptStore.size))){
        STATE.virtualEvidenceBucket=STATE.tocBucket;
        try{ syncPrevUserDim(); }catch(e){}
    }
    if(isVirtualSeekPlatform()&&b.max>0){ seekPreviousPromptUpward(c); return; }
    /* 非虚拟寻回平台保持原行为：没有上一问就跳当前已加载的顶沿 */
    showUndoBar(c,c.scrollTop,b.minTop);
    safeScrollTo(c,b.minTop);
}
function seekPreviousPromptUpward(c){
    const startTop=c.scrollTop;
    const startNorm=normalizedScrollTop(c);
    const promptStamp=el=>tocElementText(el);
    /* 起跳时已位于视口顶沿及下方的提问是「当前/下方」，向上探测时按元素+文本排除，
       避免虚拟列表高度重排令 startNorm 漂移后把它们误当上一问 */
    const skipEls=new Map();
    let boundaryTop=startNorm;
    try{
        const ct0=getContViewportTop(c);
        let minTop=Infinity;
        for(const m of findUserMessages(false)){
            if(!m||isPinnedPromptEl(m))continue; /* 吸顶浮层不在正文流中，不能作为跳过锚点/边界基准 */
            const top=m.getBoundingClientRect().top-ct0+startNorm;
            if(top>=startNorm-4){
                skipEls.set(m,promptStamp(m));
                if(top<minTop)minTop=top;
            }
        }
        if(minTop<Infinity)boundaryTop=minTop;
    }catch(e){}
    const hasSkipAnchor=skipEls.size>0;
    startVirtualSeek(async ctx=>{
        showSeekStatus(ctx);
        const step=Math.max(120,Math.round(c.clientHeight*0.58));
        const candFracOf=(el,total)=>{ const contTop=getContViewportTop(c), norm=normalizedScrollTop(c); return (el.getBoundingClientRect().top-contTop+norm)/Math.max(1,total); };
        const scanCandidate=()=>{
            const contTop=getContViewportTop(c), norm=normalizedScrollTop(c), bottom=contTop+c.clientHeight;
            /* 跟随仍挂载的当前/下方锚点更新边界（适应顶部 prepend 后文档坐标整体下移） */
            let liveBoundary=Infinity;
            for(const [el,stamp] of skipEls){
                if(!el||!el.isConnected||isPinnedPromptEl(el)||promptStamp(el)!==stamp)continue;
                const r=el.getBoundingClientRect();
                if(r.height<4||r.width<4)continue;
                const y=r.top-contTop+norm;
                if(y<liveBoundary)liveBoundary=y;
            }
            if(liveBoundary<Infinity)boundaryTop=liveBoundary;
            /* 起跳锚点仍挂载时用其实测坐标适应高度重排；若锚点已全部卸载但有身份排除集，则不再用会漂移的数值边界 */
            const useBoundary=liveBoundary<Infinity||!hasSkipAnchor;
            let msgs=[]; try{ msgs=findUserMessages(); }catch(e){}
            let cand=null, candTop=-Infinity;
            for(const m of msgs){
                if(isPinnedPromptEl(m))continue; /* 吸顶的是当前提问浮层，不是上一问 */
                const rec=skipEls.get(m);
                if(rec!==undefined&&rec===promptStamp(m))continue;
                const r=m.getBoundingClientRect(); if(r.height<4||r.width<4)continue;
                if(r.bottom<=contTop+2||r.top>=bottom-2)continue;
                const top=r.top-contTop+norm;
                if(useBoundary&&top>=boundaryTop-4)continue; /* 只认严格位于起跳边界上方的提问 */
                if(top>candTop){cand=m;candTop=top;}
            }
            return cand;
        };
        let found=null, guard=0;
        while(ctx.active&&c.isConnected&&guard++<60){
            if(!c.isConnected)return;
            const cur=c.scrollTop, b=getScrollBounds(c);
            if(cur<=b.minTop+2){
                setScrollInstant(c,b.minTop);
                await settleVirtualScroll(ctx,70);
                if(!ctx.active||!c.isConnected||!ctx.c.isConnected)return;
                found=scanCandidate(); /* 到达顶沿后再补扫一次，顶沿刚挂载出的上一问也能命中 */
                break;
            }
            setScrollInstant(c,Math.max(b.minTop,cur-step));
            await settleVirtualScroll(ctx,70);
            if(!ctx.active||!c.isConnected)return; /* SPA 中途换容器时旧 c 已断连，不能空跑 60 轮 */
            const cand=scanCandidate();
            if(cand){found=cand;break;}
        }
        if(!ctx.active||!c.isConnected)return;
        if(!found){
            setScrollInstant(c,startTop); await settleVirtualScroll(ctx,60);
            if(ctx.active)showToast(t('prevUserNone'));
            return;
        }
        const bTotal=Math.max(1,c.scrollHeight-c.clientHeight);
        const foundFrac=Math.min(1,Math.max(0,candFracOf(found,bTotal)));
        const foundY=Math.round(foundFrac*bTotal);
        await landOnVirtualElement(ctx,found,{kind:'prompt',text:promptStamp(found),rawLevel:0,frac:foundFrac,y:foundY}, {pad:24,showUndo:true});
        ctx.completed=true;
    });
}
function syncPrevUserDim(){
    const btn=document.getElementById('enh-nav-prev-user-btn'); if(!btn)return;
    let has=findUserMessages().length>0;
    if(!has&&(isVirtualSeekPlatform()||canAdaptiveVirtualSeek())&&STATE.promptStore&&STATE.promptStore.size&&STATE.scrollContainer&&normalizedScrollTop(STATE.scrollContainer)>8)has=true;
    if(STATE.prevUserDim===has)return;
    STATE.prevUserDim=has;
    btn.classList.toggle('enh-nav-disabled',!has);
    btn.setAttribute('data-supported',has?'true':'false');
}
/* ---- 新回复提示：流式生成使容器增高且用户未贴底 → 胶囊呼吸提示 ---- */
function notifyNewChatContent(){
    STATE.newContentPending=true;
    updateScrollState();
}
/* 更新固定图标（与滚动状态无关） */
function applyMenuButtonIcon(btn,svgKey,emoji){
    if(!btn)return;
    const useSvg=STATE.settings.iconSet==='minimal'&&MINIMAL_ICON_SVG[svgKey];
    const kind=useSvg?('svg:'+svgKey):('emoji:'+emoji);
    if(btn.dataset.iconKind===kind)return;
    if(useSvg)setSafeHTML(btn,MINIMAL_ICON_SVG[svgKey]);
    else btn.textContent=emoji;
    btn.dataset.iconKind=kind;
}
function updateIcons(){
    const set=CONFIG.iconSets[STATE.settings.iconSet]||CONFIG.iconSets.minimal;
    applyMenuButtonIcon(document.getElementById('enh-nav-settings-btn'),'settings',set.settings);
    applyMenuButtonIcon(document.getElementById('enh-nav-section-btn'),'section',set.section);
    updateAutoScrollUI();
}
function autoScrollSpeedPx(){ const s=Math.min(10,Math.max(1,Number(STATE.settings.scrollSpeed)||5)); return 30*Math.pow(2,(s-1)/2); }
function updateAutoScrollUI(){
    const btn=document.getElementById('enh-nav-autoscroll-btn');
    if(!btn)return;
    btn.classList.toggle('active',STATE.isAutoScrolling);
    btn.classList.toggle('enh-nav-standby',STATE.isAutoScrolling&&STATE.autoScrollStandby);
    const iconSet=CONFIG.iconSets[STATE.settings.iconSet]||CONFIG.iconSets.minimal;
    applyMenuButtonIcon(btn,STATE.isAutoScrolling?'pause':'autoscroll',iconSet.autoscroll);
    const tr=CONFIG.i18n[STATE.settings.language]||CONFIG.i18n.en;
    setTooltipTitle(btn,STATE.isAutoScrolling?(STATE.autoScrollStandby?tr.autoScrollStandby:tr.pauseAutoScroll):tr.autoScroll);
}
function clearStandbyTimer(){
    if(STATE.autoScrollStandbyTimer){ try{clearTimeout(STATE.autoScrollStandbyTimer);}catch(e){} STATE.autoScrollStandbyTimer=null; }
}
function enterAutoScrollStandby(){
    STATE.autoScrollStandby=true; STATE.autoScrollStandbyArmed=true; STATE.autoScrollRaf=null;
    clearStandbyTimer();
    /* 流式暂停/结束后自动退出待机，避免按钮长期亮着等待；有新增长会重新唤醒并重新计时 */
    STATE.autoScrollStandbyTimer=setTimeout(()=>{
        STATE.autoScrollStandbyTimer=null;
        if(STATE.isAutoScrolling&&STATE.autoScrollStandby)toggleAutoScroll(true);
    },15000);
    updateAutoScrollUI();
}
function startAutoScrollLoop(){
    if(STATE.autoScrollRaf)return;
    clearStandbyTimer();
    let lastTs=performance.now(),remainder=0;
    const step=ts=>{
        if(!STATE.isAutoScrolling||STATE.autoScrollStandby){ STATE.autoScrollRaf=null; return; }
        const sc=STATE.scrollContainer;
        /* 容器消失/被卸载时停止自动滚动 */
        if(!sc||!sc.isConnected){ STATE.autoScrollRaf=null; toggleAutoScroll(true); return; }
        const b=getScrollBounds(sc);
        const dist=b.maxTop-sc.scrollTop;
        if(b.max<=0){ STATE.autoScrollRaf=null; toggleAutoScroll(true); return; } /* 无可滚动内容：自停 */
        if(dist<2){
            /* 贴底：近 1.8s 内有内容变更，或本次自动滚动期间已经侦测到过流式增长（armed）→ 进入待机跟随；
           静态页保持原行为——直接自停 */
            const streaming=STATE.autoScrollStandbyArmed||(STATE.lastContentMutationTs&&(performance.now()-STATE.lastContentMutationTs<1800));
            if(streaming){ enterAutoScrollStandby(); }
            else{ STATE.autoScrollRaf=null; toggleAutoScroll(true); }
            return;
        }
        STATE.autoScrollRaf=requestAnimationFrame(step);
        const dt=Math.min(100,ts-lastTs); lastTs=ts;
        /* 智能追赶：落后越多滚得越快（最高约 2.2×），越接近底部越回落到用户设定的速度 */
        const boost=1+Math.min(1.2,Math.max(0,dist)/Math.max(1,(sc.clientHeight||600)*1.5));
        remainder+=(autoScrollSpeedPx()*boost*dt)/1000;
        const px=Math.floor(remainder); if(px<1)return; remainder-=px;
        sc.scrollBy(0,Math.min(px,dist)); /* 最后一帧不越过底部，避免到顶后再自停的抖动 */
    };
    STATE.autoScrollRaf=requestAnimationFrame(step);
}
function resumeAutoScrollIfStandby(){
    if(!STATE.isAutoScrolling||!STATE.autoScrollStandby)return;
    STATE.autoScrollStandby=false;
    clearStandbyTimer();
    updateAutoScrollUI();
    startAutoScrollLoop();
}
function toggleAutoScroll(forceStop){
    if(forceStop===true&&!STATE.isAutoScrolling)return;
    STATE.isAutoScrolling=!STATE.isAutoScrolling;
    STATE.autoScrollStandby=false;
    STATE.autoScrollStandbyArmed=false;
    clearStandbyTimer();
    if(STATE.isAutoScrolling){
        startAutoScrollLoop();
    }else if(STATE.autoScrollRaf){
        try{cancelAnimationFrame(STATE.autoScrollRaf);}catch(e){}
        STATE.autoScrollRaf=null;
    }
    updateAutoScrollUI();
}
function stopAutoScrollOnUserInput(e){
    /* 脚本自身 UI 的 pointerdown 会冒泡到根滚动容器（generic html/body）：不能当普通用户输入停掉自动滚动，
       否则点自动滚动按钮会先关后开自我重启，点设置/章节面板也会误停 */
    const tgt=e&&e.target;
    const fromOwnUI=!!(tgt&&tgt.closest&&tgt.closest(OWN_UI_SEL));
    if(fromOwnUI)return;
    /* dispatchUnlockWheel 合成的 wheel 不算用户输入：否则滚动解锁会被当成用户接管而隐藏撤销条/登记交互；
       synthWheelGuard 必须在 hideUndoBar 之前判断 */
    if(synthWheelGuard)return;
    hideUndoBar(); hideRingHud();
    /* 真实用户输入登记「本页已交互」，避免页面切回时被旧位置拉走 */
    STATE.userInteractedHref=location.href;
    cancelPendingRestore();
    /* 用户接管时解除禁写窗，确保当前位置可立即保存 */
    if(STATE.suppressSaveUntil)STATE.suppressSaveUntil=0;
    toggleAutoScroll(true);
}
/* 普通方向键/翻页键/Home/End/Space 也会接管阅读：此前只监听 wheel/touch/pointer，
   焦点在页面空白处按方向键时自动滚动会继续抢滚动条。带修饰键的快捷键交给各自处理器。 */
function stopAutoScrollOnUserKey(e){
    if(!STATE.isAutoScrolling||!e||e.isComposing||e.defaultPrevented)return;
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const key=e.key;
    if(key!=='ArrowUp'&&key!=='ArrowDown'&&key!=='PageUp'&&key!=='PageDown'&&key!=='Home'&&key!=='End'&&key!==' '&&key!=='Spacebar')return;
    if(isEditable(e.target))return;
    stopAutoScrollOnUserInput(e);
}

function applyButtonPosition(position){
    const container=document.getElementById('enh-nav-container'), hoverArea=document.getElementById('enh-nav-hover-area');
    if(!container||!hoverArea)return;
    const safe=sanitizeButtonPosition(position);
    ['enh-nav-pos-bottom-right','enh-nav-pos-top-right','enh-nav-pos-middle-right','enh-nav-pos-free'].forEach(c=>{container.classList.remove(c);hoverArea.classList.remove(c);});
    if(safe==='free'){
        /* 自由拖放：按钮矩形语义（r=右缘距右边距，t=顶缘距顶边距）；按目标纵向半区选朝向类，
           上半区锚 top（菜单向下开），下半区锚 bottom（菜单向上开），悬停展开不推动按钮 */
        const mainBtn=document.getElementById('enh-nav-main-btn');
        const br=mainBtn?mainBtn.getBoundingClientRect():{width:44,height:92};
        const vp=viewportSize();
        const pos=readFreePos();
        const bh=br.height||92;
        let upper;
        if(typeof pos.b==='number'){
            /* 已明确锚底：不随当前是 92px 展开态还是 44px 折叠态重新判上半/下半区，避免中线附近翻面 */
            upper=false;
        }else{
            const tClamped=Math.min(Math.max(8,pos.t),Math.max(8,vp.h-bh-8));
            upper=(tClamped+bh/2)<=vp.h/2;
        }
        /* 锁定容器宽=按钮宽：菜单(50px)略宽会让按钮在容器内居中内缩，造成保存/应用 1-2px 漂移 */
        container.classList.add('enh-nav-free');
        container.classList.add(upper?'enh-nav-pos-top-right':'enh-nav-pos-bottom-right');
        hoverArea.classList.add(upper?'enh-nav-pos-top-right':'enh-nav-pos-bottom-right');
        applyFreeGeometry({width:br.width,height:bh},upper);
        updatePanelPositions(safe);
        applyFreePanelPositions();
        return;
    }
    /* 预设档：清除 free 模式的内联样式后走类名定位 */
    container.classList.remove('enh-nav-free');
    container.style.right=''; container.style.top=''; container.style.bottom=''; container.style.transform='';
    hoverArea.style.right=''; hoverArea.style.top=''; hoverArea.style.bottom=''; hoverArea.style.transform='';
    document.querySelectorAll('.enh-nav-panel').forEach(p=>{p.style.right='';p.style.left='';p.style.top='';p.style.bottom='';p.style.transform='';});
    container.classList.add('enh-nav-pos-'+safe); hoverArea.classList.add('enh-nav-pos-'+safe);
    updatePanelPositions(safe);
}
function applyButtonPositionChoice(position){
    const safe=sanitizeButtonPosition(position);
    if(safe!=='free')exitDragEditMode();
    STATE.settings.buttonPosition=safe;
    saveSetting('buttonPosition',safe);
    applyButtonPosition(safe);
    syncPositionPicker();
}
function syncPositionPicker(){
    const picker=document.getElementById('enh-nav-position-picker'); if(!picker)return;
    const current=sanitizeButtonPosition(STATE.settings.buttonPosition);
    picker.querySelectorAll('.enh-nav-pos-option').forEach(btn=>{
        const active=btn.dataset.pos===current;
        btn.classList.toggle('active',active);
        btn.setAttribute('aria-pressed',active?'true':'false');
    });
}
function applyAlwaysShowButtons(enabled){
    const container=document.getElementById('enh-nav-container'), hoverArea=document.getElementById('enh-nav-hover-area');
    if(!container)return;
    const panelOpen=!!container.querySelector('.enh-nav-panel.visible');
    container.classList.toggle('always-visible',enabled);
    if(!enabled&&panelOpen){
        /* 键盘关闭常驻显示时，打开的设置/章节面板不能被父容器 opacity:0 连带隐身成点击挡板：
           等面板关闭后再由 afterNavPanelVisibilityChange 收起容器 */
        container.classList.remove('hidden');
        container.classList.add('enh-nav-open');
    }else{
        container.classList.toggle('hidden',!enabled);
        if(enabled)container.classList.remove('enh-nav-open');
    }
    if(hoverArea){ hoverArea.style.display=enabled?'none':'block'; hoverArea.classList.toggle('enh-nav-hover-active',!enabled); if(enabled)hoverArea.style.pointerEvents=''; }
}
/* 面板显隐变化后的统一收尾：开面板保证容器可见；全部关闭且非常驻时按悬停状态延时收起。
   覆盖「鼠标已离开后按 Esc / Alt+M 顶掉小面板 / 关闭按钮」路径，避免 container 没有 pointerleave 可触发而卡在展开态。 */
function afterNavPanelVisibilityChange(){
    const open=!!document.querySelector('.enh-nav-panel.visible');
    const container=document.getElementById('enh-nav-container');
    if(container){
        if(open){
            container.classList.remove('hidden');
            container.classList.add('enh-nav-open');
        }else if(!STATE.settings.alwaysShowButtons){
            if(STATE.hoverScheduleNavHide)STATE.hoverScheduleNavHide();
            else{ container.classList.remove('enh-nav-open'); container.classList.add('hidden'); }
        }
    }
    const hoverArea=document.getElementById('enh-nav-hover-area');
    if(hoverArea)hoverArea.style.pointerEvents=open?'auto':'';
}
function updatePanelPositions(position){
    const safe=sanitizeButtonPosition(position);
    document.querySelectorAll('.enh-nav-panel').forEach(p=>{
        p.classList.remove('enh-nav-pos-bottom-right','enh-nav-pos-top-right','enh-nav-pos-middle-right','enh-nav-pos-free');
        p.classList.add('enh-nav-pos-'+safe);
    });
}
/* ---- 每站点独立配置：perSiteConfig 开启后按域名记忆设置与 free 位置 ---- */
function loadSiteProfiles(){ return readJsonMap(SITE_KEY); }
function saveSiteProfiles(map){ saveLruMap(SITE_KEY,map,SITE_MAX,o=>o&&o.ts||0); }
function currentSiteProfile(){
    const rec=loadSiteProfiles()[location.hostname];
    return rec&&rec.keys&&typeof rec.keys==='object'&&!Array.isArray(rec.keys)?rec.keys:null;
}
function saveSiteKey(key,value){
    const map=loadSiteProfiles();
    const rec=map[location.hostname]||(map[location.hostname]={ts:Date.now(),keys:{}});
    if(!rec.keys||typeof rec.keys!=='object'||Array.isArray(rec.keys))rec.keys={};
    rec.ts=Date.now(); rec.keys[key]=value;
    saveSiteProfiles(map);
}
/* 设置写入统一处理：perSiteConfig 开启时 SETTING_KEYS 进当前域名 profile，
   「perSiteConfig」开关本身恒为全局（否则“配置存哪”会自引用） */
function saveSetting(key,value){
    STATE.settings[key]=value;
    if(STATE.settings.perSiteConfig&&key!=='perSiteConfig'&&SETTING_KEYS.includes(key)){
        saveSiteKey(key,value);
        return;
    }
    try{ GM_setValue(key,value); }catch(e){}
}
/* ---- 自由拖拽定位：位置编辑模式下拖主按钮，量化保存按钮右缘与锚定边 ----
   保存语义：r = 按钮右缘距视口右缘的像素；上半区存 t = 按钮顶缘距顶像素（锚顶），
   下半区存 b = 按钮底缘距底像素（锚底）。分别用 92px 展开态和 44px 折叠态量同一个锚边，
   避免 compact 刷新/缩放时按钮跳 48px 或在纵向中线附近翻面；旧版只有 {r,t} 仍兼容读取。 */
function parseFreePosJson(raw){
    try{
        const o=JSON.parse(raw||'');
        const rOk=o&&typeof o.r==='number'&&Number.isFinite(o.r);
        const tOk=rOk&&typeof o.t==='number'&&Number.isFinite(o.t);
        const bOk=rOk&&typeof o.b==='number'&&Number.isFinite(o.b);
        if(rOk&&(tOk||bOk)){
            const out={r:o.r};
            if(tOk)out.t=o.t;
            if(bOk)out.b=o.b;
            return out;
        }
    }catch(e){}
    return null;
}
function isValidFreePosJson(raw){ return typeof raw==='string'&&!!parseFreePosJson(raw); }
function readFreePos(){
    if(STATE.settings.perSiteConfig){
        const prof=currentSiteProfile();
        if(prof&&typeof prof.freeBtnPos==='string'){ const p=parseFreePosJson(prof.freeBtnPos); if(p)return p; }
    }
    const p=parseFreePosJson(GM_getValue('freeBtnPos',''));
    if(p)return p;
    /* 未保存过：等价于默认 bottom-right（按钮右/下缘 15px 边距） */
    return { r:15, b:15 };
}
function saveFreeBtnPos(pos){
    const str=JSON.stringify(pos);
    if(STATE.settings.perSiteConfig){
        saveSiteKey('freeBtnPos',str);
        return;
    }
    try{ GM_setValue('freeBtnPos',str); }catch(e){}
}
function applyFreePanelPositions(){
    const btn=document.getElementById('enh-nav-main-btn'); if(!btn)return;
    const rect=btn.getBoundingClientRect();
    /* 纵向看主按钮而非容器（容器含收起菜单的高度，会把按钮在下半屏误判成上半屏）；
       横向按可用空间在按钮左/右择边，并夹回视口，避免按钮在左半屏时面板被推出左边界 */
    const vp=viewportSize();
    const upper=(rect.top+rect.height/2)<=vp.h/2;
    document.querySelectorAll('.enh-nav-panel').forEach(p=>{
        const pw=p.offsetWidth||320;
        const gap=19, pad=8; /* 与预设档 right:78px 的 19px 按钮边距一致 */
        const spaceLeft=rect.left-gap-pad, spaceRight=vp.w-rect.right-gap-pad;
        let left;
        if(spaceLeft>=pw||spaceLeft>=spaceRight)left=rect.left-gap-pw;
        else left=rect.right+gap;
        left=Math.max(pad,Math.min(vp.w-pw-pad,left));
        p.style.right='auto';
        p.style.left=left+'px';
        if(upper){ p.style.top=Math.max(8,rect.top)+'px'; p.style.bottom='auto'; p.style.transform='none'; }
        else{ p.style.bottom=Math.max(8,vp.h-rect.bottom)+'px'; p.style.top='auto'; p.style.transform='none'; }
    });
}
function applyFreeGeometry(btnRect,upper){
    const container=document.getElementById('enh-nav-container'), hoverArea=document.getElementById('enh-nav-hover-area');
    if(!container)return;
    const pos=readFreePos();
    const vp=viewportSize();
    const bw=btnRect?btnRect.width:44, bh=btnRect?btnRect.height:92;
    const r=Math.min(Math.max(8,pos.r),Math.max(8,vp.w-bw-8));
    let t, bottom=null;
    if(upper){
        const rawT=typeof pos.t==='number'?pos.t:(vp.h-(typeof pos.b==='number'?pos.b:15)-bh);
        t=Math.min(Math.max(8,rawT),Math.max(8,vp.h-bh-8));
    }else if(typeof pos.b==='number'){
        bottom=Math.min(Math.max(8,pos.b),Math.max(8,vp.h-bh-8));
        t=vp.h-bottom-bh;
    }else{
        t=Math.min(Math.max(8,pos.t),Math.max(8,vp.h-bh-8));
        bottom=vp.h-(t+bh);
    }
    container.style.right=r+'px';
    if(upper){ container.style.top=t+'px'; container.style.bottom='auto'; }
    else{ container.style.bottom=bottom+'px'; container.style.top='auto'; }
    container.style.transform='none';
    if(hoverArea){
        /* 80×80 悬停热区以按钮为中心 */
        hoverArea.style.right=Math.max(0,Math.min(r+bw/2-40,vp.w-80))+'px';
        hoverArea.style.top=Math.max(0,Math.min(t+bh/2-40,vp.h-80))+'px';
        hoverArea.style.bottom='auto'; hoverArea.style.transform='none';
    }
}
/* 自由拖拽磁吸：靠近左右边缘 / 顶部 / 底部 / 纵向中线 24px 内时吸附预览，并显示对齐参考线；
   边缘吸附位与预设位置的 15px 边距一致，中心线吸附便于居中停靠 */
const DRAG_SNAP_DIST=24, DRAG_EDGE_MARGIN=15;
function hideSnapGuide(){
    const g=document.getElementById('enh-nav-snap-guide');
    if(g)g.classList.remove('visible','snap-x','snap-y');
}
function updateSnapGuide(xLine,yLine){
    let g=document.getElementById('enh-nav-snap-guide');
    if(xLine===null&&yLine===null){ hideSnapGuide(); return; }
    if(!g){
        g=document.createElement('div');
        g.id='enh-nav-snap-guide';
        g.setAttribute('aria-hidden','true');
        document.body.appendChild(g);
    }
    g.classList.toggle('snap-x',xLine!==null);
    g.classList.toggle('snap-y',yLine!==null);
    if(xLine!==null)g.style.setProperty('--snap-x',Math.round(xLine)+'px');
    if(yLine!==null)g.style.setProperty('--snap-y',Math.round(yLine)+'px');
    g.classList.add('visible');
}
function enterDragEditMode(){
    if(STATE.dragEdit)return; /* 重入守卫：连点「自定义拖放」不重复挂 keydown */
    STATE.dragEdit=true;
    const container=document.getElementById('enh-nav-container');
    if(container)container.classList.add('enh-nav-drag-edit');
    /* Esc 退出位置编辑模式 */
    STATE.dragEscHandler=e=>{ if(e.key==='Escape'&&!e.isComposing){ e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation)e.stopImmediatePropagation(); exitDragEditMode(); } };
    document.addEventListener('keydown',STATE.dragEscHandler,true);
    showToast(t('dragHint'));
}
function exitDragEditMode(){
    STATE.dragEdit=false; STATE.dragging=false;
    STATE.dragPointerId=null; STATE.dragStart=null; STATE.dragGrab=null;
    hideSnapGuide();
    if(STATE.dragEscHandler){ document.removeEventListener('keydown',STATE.dragEscHandler,true); STATE.dragEscHandler=null; }
    const container=document.getElementById('enh-nav-container');
    if(container)container.classList.remove('enh-nav-drag-edit','enh-nav-dragging');
}
function onMainDragDown(e){
    if(!STATE.dragEdit||e.button!==0)return;
    STATE.dragPointerId=e.pointerId;
    STATE.dragStart={x:e.clientX,y:e.clientY};
    /* 按下即记录抓取偏移：越过阈值后按钮原地跟随，无跳变 */
    const btn=e.currentTarget.getBoundingClientRect();
    STATE.dragGrab={dx:e.clientX-btn.left,dy:e.clientY-btn.top,w:btn.width,h:btn.height,
        upper:(btn.top+btn.height/2)<=viewportSize().h/2};
    STATE.dragMoved=false; STATE.dragging=false;
}
function onMainDragMove(e){
    if(!STATE.dragEdit||STATE.dragPointerId!==e.pointerId||!STATE.dragStart)return;
    if(!STATE.dragging&&Math.hypot(e.clientX-STATE.dragStart.x,e.clientY-STATE.dragStart.y)<6)return;
    e.preventDefault();
    const container=document.getElementById('enh-nav-container'); if(!container)return;
    if(!STATE.dragging){
        STATE.dragging=true; STATE.dragMoved=true;
        container.classList.add('enh-nav-dragging');
        try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(err){}
    }
    const g=STATE.dragGrab;
    const pad=8, vp=viewportSize();
    const minLeft=pad, maxLeft=Math.max(pad,vp.w-g.w-pad);
    const minTop=pad, maxTop=Math.max(pad,vp.h-g.h-pad);
    let btnLeft=Math.min(Math.max(minLeft,e.clientX-g.dx),maxLeft);
    let btnTop=Math.min(Math.max(minTop,e.clientY-g.dy),maxTop);
    let snapXLine=null, snapYLine=null;
    /* 横向磁吸：左/右边距 15px（与预设位置边距一致） */
    const rightSnapLeft=Math.max(pad,vp.w-g.w-DRAG_EDGE_MARGIN);
    if(Math.abs(btnLeft-DRAG_EDGE_MARGIN)<=DRAG_SNAP_DIST&&DRAG_EDGE_MARGIN>=minLeft&&DRAG_EDGE_MARGIN<=maxLeft){
        btnLeft=DRAG_EDGE_MARGIN; snapXLine=btnLeft;
    }else if(Math.abs(btnLeft-rightSnapLeft)<=DRAG_SNAP_DIST&&rightSnapLeft>=minLeft&&rightSnapLeft<=maxLeft){
        btnLeft=rightSnapLeft; snapXLine=btnLeft+g.w;
    }
    /* 纵向磁吸：顶部 15px / 纵向居中 / 底部 15px */
    const yCandidates=[
        {v:DRAG_EDGE_MARGIN,line:DRAG_EDGE_MARGIN},
        {v:(vp.h-g.h)/2,line:vp.h/2},
        {v:vp.h-g.h-DRAG_EDGE_MARGIN,line:vp.h-DRAG_EDGE_MARGIN}
    ];
    let bestDy=DRAG_SNAP_DIST+1;
    for(const yc of yCandidates){
        if(yc.v<minTop||yc.v>maxTop)continue;
        const dy=Math.abs(btnTop-yc.v);
        if(dy<=DRAG_SNAP_DIST&&dy<bestDy){ bestDy=dy; btnTop=yc.v; snapYLine=yc.line; }
    }
    updateSnapGuide(snapXLine,snapYLine);
    container.style.right=(vp.w-btnLeft-g.w)+'px';
    if(g.upper){ container.style.top=btnTop+'px'; container.style.bottom='auto'; }
    else{ container.style.bottom=(vp.h-btnTop-g.h)+'px'; container.style.top='auto'; }
    container.style.transform='none';
}
function onMainDragUp(e){
    if(STATE.dragPointerId!==null&&STATE.dragPointerId!==e.pointerId)return;
    const wasDragging=STATE.dragging;
    STATE.dragPointerId=null; STATE.dragStart=null;
    hideSnapGuide();
    if(wasDragging){
        STATE.dragging=false;
        const container=document.getElementById('enh-nav-container');
        if(container){
            container.classList.remove('enh-nav-dragging');
            const btn=document.getElementById('enh-nav-main-btn');
            if(btn){
                /* rect 已是磁吸预览后的落点，直接量化保存即可把吸附位置固化；用布局视口宽避免滚动条误差。
                   下半区保存距底边 b，与折叠/展开高度无关；上半区保存顶边 t */
                const br=btn.getBoundingClientRect(), vp=viewportSize();
                const upper=(br.top+br.height/2)<=vp.h/2;
                const pos={ r:Math.round(vp.w-br.right) };
                if(upper)pos.t=Math.round(br.top); else pos.b=Math.round(vp.h-br.bottom);
                saveFreeBtnPos(pos);
                applyButtonPosition('free');
            }
        }
        exitDragEditMode();
        /* 松手位置在按钮外时浏览器可能不派发 click：兜底清掉 dragMoved，避免吞掉下一次点击 */
        setTimeout(()=>{ STATE.dragMoved=false; },350);
    }
}

/* ============================================================================
   6. TEXT & TITLES
   ============================================================================ */
function updateUIText(){
    hideNavTooltip();
    const lang=STATE.settings.language, tr=CONFIG.i18n[lang]; if(!tr)return;
    document.querySelectorAll('[data-i18n-key]').forEach(el=>{
        const key=el.dataset.i18nKey, prop=el.dataset.i18nProp||'textContent';
        if(tr[key]!==undefined&&typeof tr[key]!=='function'){
            String(prop).split(',').forEach(p=>{ p=p.trim(); if(!p)return; if(p.includes('-'))el.setAttribute(p,tr[key]); else el[p]=tr[key]; });
        }
    });
    const themeSel=document.getElementById('enh-nav-theme-style');
    if(themeSel)Array.from(themeSel.options).forEach(o=>{
        if(o.value==='auto'){o.textContent=tr.themeAuto||'Auto';return;}
        const th=CONFIG.themes[o.value]; if(th&&th.name)o.textContent=(th.name[lang]||th.name.en);
    });
    const iconSel=document.getElementById('enh-nav-icon-set');
    if(iconSel)Array.from(iconSel.options).forEach(o=>{ const k='iconSet'+o.value.charAt(0).toUpperCase()+o.value.slice(1); if(tr[k])o.textContent=tr[k]; });
    const autoBtn=document.getElementById('enh-nav-autoscroll-btn');
    if(autoBtn)updateAutoScrollUI();
    syncLazyTopAutoBtn();
    updateMainBtnTitle();
    const speedEl=document.getElementById('enh-nav-speed-value');
    if(speedEl)speedEl.textContent=tr.speedValue(STATE.settings.scrollSpeed);
    syncPositionPicker();
    syncSectionPinButton();
    updateHotkeyHints();
    /* 自绘下拉：增强面板内 select，同步触发器标签 */
    enhanceSelects();
    /* 调试面板若已存在，语言热切换时同步刷新动态状态表/候选行（静态节点已由上方 data-i18n 处理） */
    const dp=document.getElementById('enh-debug-panel');
    if(dp){
        try{ renderDetectStatus(); }catch(e){}
        try{ if(dp.classList.contains('visible')&&Array.isArray(STATE.debugCandidates))renderDebugList(); }catch(e){}
    }
}
/* lazyTop 复位按钮可见性与文案：显式覆盖(true/false)或自动侦测启用时出现；null=自动跟随平台默认 */
function syncLazyTopAutoBtn(){
    const btn=document.getElementById('enh-nav-lazy-top-auto');
    if(!btn)return;
    const overridden=typeof STATE.settings.lazyTop==='boolean';
    const auto=!overridden&&isAutoLazyTop();
    btn.style.display=(overridden||auto)?'inline-flex':'none';
    btn.textContent=t('lazyTopAuto');
    const tip=(auto?t('lazyTopAutoDetectedTip'):t('lazyTopAutoTip'))||'';
    btn.title=tip; btn.setAttribute('aria-label',tip);
    /* 自动识别 markAutoLazyTop 与复位按钮都走这里，确保设置面板复选框与「自动」徽标同口径 */
    const cb=document.getElementById('enh-nav-toggle-lazy-top');
    if(cb&&cb.type==='checkbox')cb.checked=isLazyTopPlatform();
}
function updateMainBtnTitle(metrics){
    const btn=document.getElementById('enh-nav-main-btn'); if(!btn)return;
    let title;
    /* emoji 单箭头模式点击按 nearTop 定方向（与上下半区无关），悬停提示必须同口径 */
    if(STATE.settings.emojiArrow){
        const m=metrics||getScrollMetrics(); /* 滚动热路径由 updateScrollState 传入现成度量，避免重复读布局 */
        title=m.nearTop?t('scrollToBottom'):(isLazyTopPlatform()?t('lazyTopHint'):t('scrollToTop'));
    }else if(STATE.mainBtnZone==='up')title=isLazyTopPlatform()?t('lazyTopHint'):t('scrollToTop');
    else if(STATE.mainBtnZone==='down')title=t('scrollToBottom');
    else title=t('mainBtnHint');
    /* 滚动热路径每帧都会调用：值没变就不碰 DOM 属性；Tooltip 激活时走统一更新，避免写回原生 title */
    setTooltipTitle(btn,title);
}

/* ============================================================================
   7. HEADINGS & SECTIONS
   ============================================================================ */
/* 新增节点是否可能带来标题变化（供目录重建守卫用：任意流式文本节点不再触发整表重建） */
function containsHeadingLike(n){
    if(!n||n.nodeType!==1)return false;
    try{
        if(n.matches&&n.matches('h1,h2,h3,h4,h5,h6,[role="heading"]'))return true;
        if(PSEUDO_HEADINGS.has(n))return true;
        if(n.querySelector&&n.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]'))return true;
    }catch(e){}
    return false;
}
/* 目录/章节文本净化：去掉不可见格式控制符、折叠空白，并跳过插在标题里的辅助 UI/图标/公式渲染副本，
   避免 KaTeX/MathML、复制链接、屏幕阅读器标签等被 textContent 拼成垃圾标题或额外章节 */
const TOC_TEXT_MAX=200;
const TOC_INVISIBLE_RE=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\uFFFC]/g;
const TOC_MATH_SEL=MATH_WRAP_SEL+',.katex,math,mjx-container,.MathJax,.MJX-TEX,[data-math]';
const TOC_SKIP_CLASS_RE=/(?:^|\s)(?:[a-z0-9_-]+:)*(?:sr-only|visually-?hidden|screen-reader(?:-text|-only)?|a11y-hidden|katex-copy-btn|katex-html)(?:\s|$)/;
function tocCleanString(v,maxLen){
    let s=String(v==null?'':v).replace(TOC_INVISIBLE_RE,'').replace(/\s+/g,' ').trim();
    const lim=maxLen||TOC_TEXT_MAX;
    if(s.length>lim)s=s.slice(0,lim);
    return s;
}
function tocIsMathEl(el){
    try{ return !!(el&&el.matches&&el.matches(TOC_MATH_SEL)); }catch(e){ return false; }
}
function tocMathText(el){
    if(!el)return '';
    let sem=false;
    try{ sem=!!((el.getAttribute&&el.getAttribute('data-math'))||mdKatexFind(el,'annotation[encoding="application/x-tex"]')||mdKatexFind(el,'[data-math]')); }catch(e){}
    let vis='',hasVis=false;
    try{
        let kh=null;
        const visSel='.katex-html,mjx-math';
        if(el.querySelector)kh=el.querySelector(visSel);
        if(!kh&&el.shadowRoot&&el.shadowRoot.querySelector)kh=el.shadowRoot.querySelector(visSel);
        if(kh){ vis=tocCleanString(kh.textContent||''); hasVis=!!vis; }
    }catch(e){}
    let src='';
    try{ src=tocCleanString(extractKatexSource(el)); }catch(e){}
    if(src&&!sem)return src; /* 无 annotation 的影子兜底文本（如 m+n）优先于视觉层占位 */
    if(hasVis)return vis;
    if(src)return src;
    try{
        const al=el.getAttribute&&el.getAttribute('aria-label');
        if(al)return tocCleanString(al);
    }catch(e){}
    try{ return tocCleanString(el.textContent||''); }catch(e){ return ''; }
}
function tocRegionSelectors(){
    let us='',ts='';
    try{ us=userMsgSelector()||''; }catch(e){}
    try{ ts=thinkMsgSelector()||''; }catch(e){}
    return {us,ts};
}
function tocInExcludedRegion(el,region){
    if(!el||!region)return false;
    try{ if(region.ts&&el.closest&&el.closest(region.ts))return true; }catch(e){}
    try{ if(region.us&&el.closest&&el.closest(region.us))return true; }catch(e){}
    return false;
}
function tocInClosedDetails(el){
    try{
        if(!el||!el.closest)return false;
        const det=el.closest('details');
        if(!det||det.open)return false;
        /* <summary> 内是折叠时仍可见的标题/内容，不算隐藏 */
        const sum=el.closest('summary');
        return !(sum&&det.contains(sum));
    }catch(e){ return false; }
}
function tocSkipChild(el){
    if(!el||el.nodeType!==1)return false;
    const tag=el.tagName;
    if(tag==='STYLE'||tag==='SCRIPT'||tag==='LINK'||tag==='NOSCRIPT'||tag==='TEMPLATE'||tag==='BUTTON'||tag==='SVG'||tag==='PATH'||tag==='IMG'||tag==='PICTURE'||tag==='VIDEO'||tag==='AUDIO'||tag==='CANVAS'||tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||tag==='DETAILS')return true;
    try{
        if(el.hasAttribute('hidden')||el.hasAttribute('inert')||el.getAttribute('aria-hidden')==='true')return true;
    }catch(e){}
    const cls=typeof el.className==='string'?el.className.toLowerCase():'';
    if(cls&&TOC_SKIP_CLASS_RE.test(cls))return true;
    if(tag==='A'){
        const tx=tocCleanString(el.textContent||'',80);
        let hint=cls;
        try{ hint+=' '+String(el.id||'')+' '+String(el.getAttribute('aria-label')||''); }catch(e){}
        if(!tx||/^[#¶§🔗⚓*]+$/.test(tx)||(/anchor|permalink|header-link|heading-link|hash-link/.test(hint)&&tx.length<=4))return true;
    }
    return false;
}
function tocElementText(root,maxLen){
    if(!root)return '';
    const parts=[];
    const limit=maxLen||TOC_TEXT_MAX, soft=limit*4;
    let len=0;
    const walk=node=>{
        if(!node||len>soft)return;
        if(node.nodeType===3){ const v=node.nodeValue||''; parts.push(v); len+=v.length; return; }
        if(node.nodeType!==1)return;
        if(node!==root){
            if(tocIsMathEl(node)){
                const mt=tocMathText(node);
                if(mt){ parts.push(' '+mt+' '); len+=mt.length; }
                return;
            }
            if(tocSkipChild(node))return;
        }
        const kids=node.childNodes;
        if(kids)for(let i=0;i<kids.length&&len<=soft;i++)walk(kids[i]);
    };
    walk(root);
    return tocCleanString(parts.join(''),limit);
}
/* 标题级别存 WeakMap，不往宿主框架管理的 DOM 上写 data-* 属性（React 水合/宿主 MutationObserver 不感知） */
const HEADING_LEVELS=new WeakMap();
const PSEUDO_HEADINGS=new WeakSet(); /* 标记被「短加粗 <p>」启发式接纳的伪标题元素 */
function collectHeadings(root){
    const r=(root||document);
    /* 标题扫描签名缓存：DOM（contentEpoch）、容器高度、视口尺寸、主题/字体/语言均未变时，
       直接复用上次查询结果与排序，跳过重复的 querySelectorAll + hidden() 布局读 + getBoundingClientRect 排序。
       折叠/展开等会改变容器高度或经 MutationObserver 记入 contentEpoch，均会自然失效重扫 */
    const sc=STATE.scrollContainer;
    const canonRoot=isRootScrollerEl(r)?document:r;
    const scH=(sc&&sc.scrollHeight)||0, cfg=STATE.settings||{};
    const sig=((STATE.contentEpoch||0)+'|'+scH+'|'+(window.innerWidth||0)+'x'+(window.innerHeight||0)+'|'+
        (STATE.currentPlatform||'')+'|'+STATE.siteThemeLight+'|'+(cfg.themeStyle||'')+'|'+(cfg.themeColor||'')+'|'+
        (cfg.uiFont||'')+'|'+(cfg.language||'')+'|'+(document.visibilityState||''));
    const scanCache=STATE.headingScanCache;
    if(scanCache&&scanCache.root===canonRoot&&scanCache.sc===sc&&scanCache.sig===sig)return scanCache.list.slice();
    const out=[]; const seen=new Set();
    const region=tocRegionSelectors();
    /* rect 统一缓存一次（hidden 与最终视觉排序共用），computedStyle 按元素 WeakMap 缓存（getComputedStyle 返回实时对象） */
    const rects=new Map();
    const rectOf=el=>{ let rc=rects.get(el); if(!rc){ rc=el.getBoundingClientRect(); rects.set(el,rc); } return rc; };
    const styleCache=STATE.headingStyleCache||(STATE.headingStyleCache=new WeakMap());
    const hidden=(el,cst)=>{
        const rc=rectOf(el);
        if(rc.width<=0||rc.height<=0||(!rc.width&&!rc.height&&!el.getClientRects().length))return true;
        if(!cst){
            cst=styleCache.get(el);
            if(!cst){ cst=getComputedStyle(el); styleCache.set(el,cst); }
        }
        if(cst.visibility==='hidden'||cst.display==='none'||parseFloat(cst.opacity||'1')===0||cst.contentVisibility==='hidden')return true;
        /* 无 sr-only 类名但用 1px 绝对定位 + overflow/clip 隐藏的屏幕阅读器标题：不应当成可见章节 */
        if(rc.width<=1&&rc.height<=1&&(cst.position==='absolute'||cst.position==='fixed')&&(cst.overflow==='hidden'||cst.clip!=='auto'||cst.clipPath!=='none'))return true;
        return false;
    };
    const accept=(h,lv,st,isPseudo)=>{
        if(!h||seen.has(h))return;
        if(h.closest(OWN_UI_SEL))return;
        /* 用户提问里的标题、思考过程块里的标题都不算回答章节（提问另有分割行，思考过程不参与目录） */
        if(tocInExcludedRegion(h,region))return;
        /* 嵌套标题（如 h2 内再包 [role=heading]）只保留外层，避免同一章节出现两条 */
        try{
            const anc=h.parentElement&&h.parentElement.closest('h1,h2,h3,h4,h5,h6,[role="heading"]');
            if(anc&&r.contains&&r.contains(anc))return;
        }catch(e){}
        if(tocInClosedDetails(h))return;
        try{
            if(h.closest('pre,code,kbd,samp,textarea,select,script,style,template,noscript,svg,canvas,nav,aside,[role="navigation"],[role="complementary"],[hidden],[inert],[aria-hidden="true"]'))return;
        }catch(e){}
        try{
            const ce=h.closest&&h.closest('[contenteditable]');
            if(ce&&ce.getAttribute('contenteditable')!=='false')return;
        }catch(e){}
        const hRole=(h.getAttribute&&h.getAttribute('role')||'').toLowerCase();
        if(hRole==='presentation'||hRole==='none')return;
        let text=tocElementText(h);
        if(!text){ try{ const al=h.getAttribute&&h.getAttribute('aria-label'); if(al)text=tocCleanString(al); }catch(e){} }
        if(!text)return;
        if(typeof h.className==='string'){
            const cls=h.className.toLowerCase();
            if(cls.includes('sr-only')||cls.includes('visually-hidden')||cls.includes('visuallyhidden')||cls.includes('screen-reader')||cls.includes('a11y-hidden')||cls.includes('invisible')||cls.includes('w-px')||cls.includes('h-px'))return;
        }
        if(hidden(h,st))return;
        if(lv)HEADING_LEVELS.set(h,lv);
        if(isPseudo)PSEUDO_HEADINGS.add(h); else PSEUDO_HEADINGS.delete(h);
        seen.add(h); out.push(h);
    };
    r.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h=>accept(h));
    /* 语义标题：[role="heading"]（aria-level→级别，缺失按 2 级，越界级别夹到 1–6） */
    r.querySelectorAll('[role="heading"]').forEach(h=>{
        const al=parseInt(h.getAttribute('aria-level'),10);
        accept(h,Math.min(6,Math.max(1,Number.isFinite(al)?al:2)));
    });
    /* ---- 伪标题启发式：真实标题 ≤2 个时，把「短、加粗/大字」的段落视为 3 级标题 ----
       AI 回复常用 **加粗** 独占一行当小节题（并非真 h 标签），不识别它章节面板几乎是空的 */
    if(out.length<=2){
        const pc=STATE.pseudoCache||(STATE.pseudoCache=new WeakMap());
        const ps=r.querySelectorAll('p');
        /* 从尾部取最近 400 个 <p>：长对话动辄上千个段落，取头部会让最新回复永远进不了目录 */
        const start=Math.max(0,ps.length-400);
        for(let i=start;i<ps.length;i++){
            const p=ps[i];
            if(tocInClosedDetails(p)||tocInExcludedRegion(p,region))continue;
            if(p.closest('pre,code,blockquote,table,li,button,a,label,summary,nav,aside,[role="navigation"],[role="complementary"],[hidden],[inert],[aria-hidden="true"],'+OWN_UI_SEL))continue;
            const text=tocElementText(p);
            if(text.length<2||text.length>40)continue;
            /* 判定缓存（WeakMap→p）：流式期间同一批 <p> 每次目录重建都会重新进入这里（最多 400 次 getComputedStyle）；
               只有文本/类名变了（如正在流式输出的那一段）才重读样式，其余段落直接复用上次判定。
               缓存里保留 st（CSSStyleDeclaration 实时对象）供 accept→hidden 复用，避免二次 getComputedStyle */
            const sig=text+'\u0000'+(p.className||'');
            let ent=pc.get(p), ok=false;
            if(ent&&ent.sig===sig){ ok=ent.ok; }
            else{
                const st=getComputedStyle(p);
                if(st.visibility==='hidden'||st.display==='none'){ pc.set(p,{sig,ok:false}); continue; }
                /* 模式A：p 的全部文本被一个 strong/b 独占（**加粗标题** 独占一行） */
                const sb=Array.prototype.filter.call(p.children,k=>k.tagName==='STRONG'||k.tagName==='B');
                if(sb.length===1&&tocElementText(sb[0])===text)ok=true;
                /* 模式B：整段加粗（font-weight≥600） */
                const w=parseInt(st.fontWeight,10)||0;
                if(!ok&&(w>=600||st.fontWeight==='bold'))ok=true;
                ent={sig,ok,st};
                pc.set(p,ent);
            }
            if(!ok)continue;
            accept(p,3,ent.st,true); /* 经 accept 统一写入级别并打伪标题标记，被拒(隐藏/超长)时不残留 */
        }
    }
    /* 视觉顺序：css columns/grid 下 DOM 序≠视觉序，按 top→left 排（同行容差 4px）。
       rect 已由 hidden 检查阶段读取并缓存，这里只对未读过的元素补读一次 */
    for(const h of out)rectOf(h);
    out.sort((a,b)=>{
        const ra=rects.get(a),rb=rects.get(b),dy=ra.top-rb.top;
        return Math.abs(dy)>4?dy:ra.left-rb.left;
    });
    STATE.headingScanCache={root:canonRoot,sc,sig,list:out.slice()};
    return out;
}
function scrollToHeading(h){
    const c=STATE.scrollContainer; if(!c||!h||!h.isConnected)return;
    if(STATE.virtualSeek&&STATE.virtualSeek.active)cancelVirtualSeek();
    cancelLandingGuard();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true); /* 跳章节时停掉自动滚动，避免两股滚动互相拉扯 */
    const instant=isVirtualInstantPlatform();
    const doc=document.scrollingElement||document.documentElement;
    if(c===doc||c===document.documentElement||c===document.body){
        const y=computeLandingScrollTop(c,h,16);
        window.scrollTo({top:Math.max(0,y),behavior:instant?'instant':'smooth'});
    }else{
        const y=computeLandingScrollTop(c,h,16);
        safeScrollTo(c,y,instant?{instant:true}:undefined);
    }
    if(instant)armLandingGuard(c,h,{pad:16});
    flashHeading(h);
}
function collectAdjacentHeadingItems(c){
    const total=Math.max(1,c.scrollHeight-c.clientHeight);
    const contTop=getContViewportTop(c), norm=normalizedScrollTop(c);
    /* 无 DOM 增删且容器未换时可复用文档序标题；任一标题脱离 DOM 时回退全量收集 */
    let headings=null;
    if(!STATE.domDirty&&STATE.docHeadingsEl===c&&STATE.docHeadings&&STATE.docHeadings.length&&!STATE.docHeadings.some(h=>!h.isConnected))headings=STATE.docHeadings;
    if(!headings)headings=collectHeadings(c);
    const out=headings.map(h=>{
        const y=h.getBoundingClientRect().top-contTop+norm;
        return {live:true,el:h,text:tocElementText(h),rawLevel:rawHeadingLevelOf(h),frac:Math.min(1,Math.max(0,y/total)),y};
    });
    /* 虚拟滚动把离屏标题卸载后，仍可从本会话观察缓存里取相邻章节并交给分段寻回 */
    if(STATE.tocStore&&STATE.tocStore.size){
        const tol=Math.min(0.02,90/Math.max(1,total));
        const liveTrueCount=headings.reduce((n,h)=>n+(PSEUDO_HEADINGS.has(h)?0:1),0);
        for(const v of STATE.tocStore.values()){
            if(v.p&&liveTrueCount>2)continue; /* 真标题已充足，旧伪标题不再进入相邻跳转 */
            const vf=(typeof v.y==='number'&&Number.isFinite(v.y))?Math.min(1,Math.max(0,v.y/total)):v.f;
            const dup=out.some(x=>x.rawLevel===v.l&&anchorTextSame(x.text,v.t)&&Math.abs(x.frac-vf)<tol);
            if(!dup)out.push({live:false,text:v.t,rawLevel:v.l,frac:vf,y:vf*total});
        }
    }
    out.sort((a,b)=>a.y-b.y||a.frac-b.frac);
    return out;
}
function jumpToAdjacentHeading(delta){
    const c=STATE.scrollContainer; if(!c)return;
    const items=collectAdjacentHeadingItems(c);
    if(!items.length)return;
    const cur=normalizedScrollTop(c); let target=null;
    for(const it of items){
        if(delta===1){ if(it.y>cur+40){target=it;break;} }
        else{ if(it.y>cur-40)break; target=it; }
    }
    if(!target)return;
    if(target.live&&target.el&&target.el.isConnected)scrollToHeading(target.el);
    else virtualSeekToHeadingItem({text:target.text,rawLevel:target.rawLevel,level:target.rawLevel,frac:target.frac,y:target.y});
}
function flashHeading(el){
    const orig=el.style.backgroundColor;
    el.style.transition='background-color 0.3s';
    el.style.backgroundColor='color-mix(in srgb, var(--enh-nav-theme) 25%, transparent)';
    /* 写入后立刻读回序列化值，用 applied 清理残留样式 */
    const applied=el.style.backgroundColor;
    /* 竞态防护：悬停高亮(mouseenter/mouseleave)与 flash 共用同一内联字段，
       若 1.2s 后内联背景已被改写（如 mouseleave 已清空），不得回写过期快照，否则高亮卡死 */
    setTimeout(()=>{ if(el.style.backgroundColor===applied)el.style.backgroundColor=orig; setTimeout(()=>{el.style.transition='';},350); },1200);
}

/* ============================================================================
   8. STRICT VERTICAL CONTAINER DETECTOR
   ============================================================================ */
function getScrollableElements(){
    const out=[]; if(!document.body)return out;
    const doc=document.scrollingElement||document.documentElement;
    const OVERFLOW=new Set(['auto','scroll','overlay']);
    const EXCLUDE_TAGS=new Set(['TEXTAREA','SELECT','INPUT','BUTTON','SCRIPT','STYLE','NOSCRIPT','TEMPLATE','IFRAME','OBJECT','EMBED','VIDEO','AUDIO','CANVAS','IMG','SVG','PATH','PRE','CODE','TABLE']);
    const isOwn=el=>!!el.closest(OWN_UI_SEL+',.katex-copy-btn');
    function metrics(el){
        if(!el||el.nodeType!==1)return null;
        if(EXCLUDE_TAGS.has(el.tagName.toUpperCase()))return null;
        if(el.isContentEditable)return null;
        if(isOwn(el))return null;
        const vOver=el.scrollHeight-el.clientHeight, hOver=el.scrollWidth-el.clientWidth;
        if(vOver<=1&&hOver<=1)return null;
        const style=getComputedStyle(el);
        if(style.display==='none'||style.visibility==='hidden')return null;
        const rect=el.getBoundingClientRect();
        if(rect.width<=0||rect.height<=0)return null;
        const isRoot=(el===doc||el===document.documentElement);
        const vertical=isRoot?vOver>1:(OVERFLOW.has(style.overflowY)&&vOver>1);
        const horizontal=OVERFLOW.has(style.overflowX)&&hOver>1;
        if(!vertical&&!horizontal)return null;
        const share=(Math.min(rect.width,innerWidth)*Math.min(rect.height,innerHeight))/Math.max(1,innerWidth*innerHeight);
        return {vertical,horizontal,vOver,hOver,rect,share,area:rect.width*rect.height};
    }
    function consider(el){
        const m=metrics(el); if(!m)return;
        if(!m.vertical)return;
        if(m.vOver<24)return;
        if(m.rect.height<96||m.rect.width<120)return;
        if(m.share<0.05)return;
        if(el.closest(MATH_WRAP_SEL+',.katex,pre,code,table'))return;
        out.push(el);
    }
    consider(doc);
    for(const el of document.body.querySelectorAll('*')){
        if(el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1)continue;
        consider(el);
    }
    out.sort((a,b)=>{
        if(a===STATE.scrollContainer)return -1;
        if(b===STATE.scrollContainer)return 1;
        const ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();
        return (br.width*br.height)-(ar.width*ar.height);
    });
    return out.slice(0,60);
}
function escapeCssIdentifier(v){ const s=String(v); if(window.CSS&&typeof CSS.escape==='function')return CSS.escape(s); return s.replace(/[^a-zA-Z0-9_-]/g,ch=>'\\'+ch.codePointAt(0).toString(16)+' '); }
/* 语义属性选择器候选：id / data-testid / data-* / role / aria-label，按稳定性排序。
   ChatGPT/Grok 的稳定锚点几乎都是 data-* 属性，比 Tailwind 哈希类可靠得多 */
function semanticSel(node){
    const out=[], esc=escapeCssIdentifier, tag=node.nodeName.toLowerCase();
    if(node.id)out.push('#'+esc(node.id));
    /* 枚举型稳定 data 属性优先（值是固定 token，不含随机 id 的更稳） */
    const stableData=['data-testid','data-scroll-root','data-app-action-timeline-scroll',
        'data-thread-frame-scrollbar','data-mcp-app-scroll-host','data-message-author-role',
        'role','aria-label'];
    for(const attr of stableData){
        const v=node.getAttribute&&node.getAttribute(attr);
        if(v){
            const token=/^[\w-]{1,64}$/.test(v);
            out.push(tag+'['+attr+'="'+v.replace(/["\\]/g,'\\$&')+'"]');
            /* 带随机值的不加裸属性形式；纯 token 值可加 [attr] 形式（更短） */
            if(token)out.push(tag+'['+attr+']');
        }
    }
    /* 其它 data-* ：若值像随机 id（含长 hex/uuid）则只用属性名存在匹配，避免值失效 */
    if(node.attributes){ for(const a of node.attributes){
        if(a.name.startsWith('data-')&&stableData.indexOf(a.name)<0){
            out.push(tag+'['+a.name+']');
        }
    }}
    return out;
}
/* 过滤 Tailwind/构建易变类名：含 : / [ / ] 的状态/响应式/任意值类，以及脚本自身 UI 类 */
function stableClasses(node){
    return (typeof node.className==='string'?node.className.trim().split(/\s+/):[])
        .filter(c=>c&&!c.startsWith('enh-')&&!c.startsWith('katex-copy')&&!/[:\[\]]/.test(c));
}
/* 通用选择器生成：opts.strict=true 时保证全局唯一（供自动容器缓存/点选回退用），否则尽量短且最多上溯 10 层（调试列表展示用）。
   两者共享 findShortSelector、语义属性优先与 class/:nth-of-type 逐层上溯逻辑；strict 额外要求首个同类兄弟也带 :nth-of-type。 */
function getCssSelector(el,opts){
    if(!el||el.nodeType!==1)return '';
    const strict=!!(opts&&opts.strict);
    const short=findShortSelector(el); if(short)return short;
    const isUnique=c=>{ try{ const n=document.querySelectorAll(c); return n.length===1&&n[0]===el; }catch(e){ return false; } };
    const esc=escapeCssIdentifier, parts=[];
    let node=el, depth=0;
    while(node&&node.nodeType===1){
        const tag=node.nodeName.toLowerCase();
        let seg=tag, placed=false;
        if(node.id){
            seg=(strict?'':tag)+'#'+esc(node.id); /* strict 生成 #id，非 strict 保留旧的 tag#id 兜底形态 */
            parts.unshift(seg);
            if(isUnique(parts.join(' > ')))return parts.join(' > ');
            if(!strict)break;
            placed=true;
        }
        if(!placed){
            /* 语义属性优先 */
            const sem=semanticSel(node).filter(s=>s.startsWith(tag+'['));
            for(const candSeg of sem){
                const test=[candSeg,...parts].join(' > ');
                if(isUnique(test)){ parts.unshift(candSeg); placed=true; break; }
            }
        }
        if(!placed){
            const cls=stableClasses(node).slice(0,4);
            if(cls.length)seg+='.'+cls.map(esc).join('.');
            const par=node.parentElement;
            if(par){
                let nth=1,total=0;
                for(const sib of par.children){ if(sib.nodeName.toLowerCase()===tag){ total++; if(sib===node)nth=total; } }
                if(strict?total>1:nth!==1)seg+=':nth-of-type('+nth+')';
            }
            parts.unshift(seg);
        }
        const cand=parts.join(' > ');
        if(isUnique(cand))return cand;
        if(node===document.body||node===document.documentElement||node.parentElement===null)break;
        if(!strict&&++depth>=10)break;
        node=node.parentElement;
    }
    const cand=parts.join(' > ');
    if(strict)return cand;
    try{ document.querySelector(cand); return cand; }catch(e){ return el.nodeName.toLowerCase(); }
}
function findShortSelector(el){
    const isUnique=(c,target)=>{ try{ const n=document.querySelectorAll(c); return n.length===1&&n[0]===target; }catch(e){ return false; } };
    const esc=escapeCssIdentifier;
    const simpleFor=node=>{
        const list=[],tag=node.nodeName.toLowerCase();
        /* 语义属性优先：这类选择器通常最短且最稳 */
        semanticSel(node).forEach(s=>list.push(s));
        const classes=stableClasses(node).slice(0,12);
        classes.forEach(c=>list.push(tag+'.'+esc(c)));
        for(let i=0;i<classes.length;i++)for(let j=i+1;j<classes.length;j++)list.push(tag+'.'+esc(classes[i])+'.'+esc(classes[j]));
        return list;
    };
    let best=null;
    const tryCand=c=>{ if(c&&isUnique(c,el)&&(!best||c.length<best.length))best=c; };
    simpleFor(el).forEach(tryCand);
    if(best)return best;
    const elTag=el.nodeName.toLowerCase();
    const childForms=[elTag,...simpleFor(el).filter(s=>!s.includes('.')||(s.match(/\./g)||[]).length===1)];
    let anc=el.parentElement;
    /* 上溯到 body，每层校验唯一性 */
    for(let depth=0;anc&&anc!==document.body&&depth<12;depth++){
        const ancForms=simpleFor(anc).filter(s=>(s.match(/\./g)||[]).length<=1);
        for(const a of ancForms)for(const c of childForms)tryCand(a+' > '+c);
        if(best)return best;
        anc=anc.parentElement;
    }
    return best;
}

/* 保证全局唯一命中的选择器：复用 getCssSelector 的 strict 模式（逐层上溯并补 :nth-of-type，首个同类也补） */
function getUniqueSelector(el){ return getCssSelector(el,{strict:true}); }
/* 消息类标记的「同类多匹配」选择器（点选拾取用）：生成不含 #id / :nth-of-type 的语义属性或 tag.class，
   要求作用域内至少命中 2 个节点，并尽量少碰到另一角色（如用户标记避开 AI 回复/思考块）；无合适候选返回 null */
function getStableMultiSelector(el,kind){
    if(!el||el.nodeType!==1)return null;
    const scope=(STATE.scrollContainer&&STATE.scrollContainer.isConnected&&STATE.scrollContainer.contains(el))?STATE.scrollContainer:(document.body||document);
    const esc=escapeCssIdentifier, tag=el.nodeName.toLowerCase();
    const cands=new Set();
    try{ semanticSel(el).filter(s=>s&&!s.startsWith('#')&&s.indexOf(':nth')<0).forEach(s=>cands.add(s)); }catch(e){}
    const classes=stableClasses(el).slice(0,10);
    classes.forEach(c=>cands.add(tag+'.'+esc(c)));
    for(let i=0;i<classes.length;i++)for(let j=i+1;j<classes.length;j++)cands.add(tag+'.'+esc(classes[i])+'.'+esc(classes[j]));
    let opp='', positive='';
    try{
        if(kind==='user')opp=aiMsgSelector();
        else if(kind==='ai')opp=userMsgSelector();
        else if(kind==='think'){
            /* 思考标记必须命中思考块；仅当内置选择器也能识别用户点选的节点时才用它过滤，
               否则说明内置选择器已失效，改为排除用户消息，允许生成同类多匹配选择器 */
            positive=thinkMsgSelector();
            let pickedMatches=false;
            if(positive){ try{ pickedMatches=!!(el.matches(positive)||el.querySelector(positive)); }catch(e2){} }
            if(!pickedMatches){ positive=''; try{ opp=userMsgSelector(); }catch(e3){} }
        }
    }catch(e){ opp=''; positive=''; }
    let best=null;
    cands.forEach(c=>{
        if(!c||c.charAt(0)==='#')return;
        let hits=[];
        try{ if(!el.matches(c))return; hits=Array.from(scope.querySelectorAll(c)); }catch(e){ return; }
        if(!hits.length||hits.indexOf(el)<0)return;
        hits=hits.filter(h=>h&&h.isConnected&&!(h.closest&&h.closest(OWN_UI_SEL)));
        if(hits.length<2||hits.length>800)return;
        let leaks=0;
        if(positive){
            for(const h of hits){
                try{ if(!(h.matches(positive)||h.querySelector(positive)))leaks++; }catch(e){ leaks++; }
            }
        }else if(opp){
            for(const h of hits){
                try{ if(h.matches(opp)||h.querySelector(opp))leaks++; }catch(e){}
            }
        }
        if(positive&&leaks>0)return; /* 思考标记要求命中节点全部带思考语义；混入普通 AI 正文则回退唯一选择器 */
        const semantic=c.indexOf('[')>=0?0:1;
        if(!best||leaks<best.leaks||(leaks===best.leaks&&(semantic<best.semantic||(semantic===best.semantic&&c.length<best.sel.length)))){
            best={sel:c,leaks,semantic,count:hits.length};
        }
    });
    return best?{sel:best.sel,count:best.count}:null;
}
/* 推荐码「自动」：命中与误伤评分（覆盖全部已识别消息 + 尽量不误伤非消息节点）。
   候选从首/中/尾抽样消息的公共 class（含两两组合）与稳定属性生成；先全量校验覆盖，再在作用域内统计额外命中；
   评分顺序：额外命中数 → 命中 AI 回复数 → 选择器长度。单条样本回退 findShortSelector。 */
function deriveMsgMarkerSelector(msgs){
    if(!Array.isArray(msgs)||!msgs.length)return null;
    if(msgs.length===1)return findShortSelector(msgs[0]);
    const esc=escapeCssIdentifier;
    const msgSet=new Set(msgs);
    let root=(STATE.scrollContainer&&STATE.scrollContainer.isConnected)?STATE.scrollContainer:(document.body||document);
    try{
        if(msgs.some(m=>m&&root.contains&&!root.contains(m)))root=document.body||document;
    }catch(e){ root=document; }
    /* 抽样：消息很多时只取首尾与中段样本生成候选，避免流式长对话重复开销 */
    const sampleIdx=[];
    if(msgs.length<=14){ for(let i=0;i<msgs.length;i++)sampleIdx.push(i); }
    else{
        const raw=[0,1,2,3,4,Math.floor(msgs.length*0.25),Math.floor(msgs.length*0.5),Math.floor(msgs.length*0.75),msgs.length-5,msgs.length-4,msgs.length-3,msgs.length-2,msgs.length-1];
        raw.forEach(i=>{ if(i>=0&&i<msgs.length&&sampleIdx.indexOf(i)<0)sampleIdx.push(i); });
    }
    const candSet=new Set();
    const addFrom=el=>{
        if(!el||el.nodeType!==1)return;
        const tag=el.nodeName.toLowerCase();
        const classes=stableClasses(el).slice(0,10);
        classes.forEach(c=>candSet.add(tag+'.'+esc(c)));
        for(let i=0;i<classes.length;i++)for(let j=i+1;j<classes.length;j++)candSet.add(tag+'.'+esc(classes[i])+'.'+esc(classes[j]));
        const attrs=el.attributes;
        if(attrs){
            let n=0;
            for(const a of attrs){
                if(n>=10)break;
                const nm=a.name;
                if(nm==='style'||nm==='id'||nm==='class'||nm.slice(0,2)==='on')continue;
                const v=String(a.value); if(v.length>64)continue;
                candSet.add(tag+'['+nm+'="'+v.replace(/["\\]/g,'\\$&')+'"]');
                if(v==='true'||v==='')candSet.add(tag+'['+nm+']');
                n++;
            }
        }
    };
    sampleIdx.forEach(i=>addFrom(msgs[i]));
    /* AI 回复节点：用于纯度打分（与 AI 选择器重合的候选降权） */
    let aiNodes=[];
    try{
        const asel=resolveMsgSel('ai');
        if(asel)aiNodes=Array.from(root.querySelectorAll(asel)).filter(el=>!msgSet.has(el));
    }catch(e){ aiNodes=[]; }
    let best=null;
    candSet.forEach(c=>{
        /* 双向覆盖：必须命中全部已识别消息 */
        for(const m of msgs){ try{ if(!m.matches(c))return; }catch(e){ return; } }
        let hits=[]; try{ hits=Array.from(root.querySelectorAll(c)); }catch(e){ return; }
        let extra=0;
        for(const h of hits){
            if(msgSet.has(h))continue;
            if(h.closest&&h.closest(OWN_UI_SEL))continue;
            extra++;
        }
        let leaks=0;
        if(aiNodes.length){
            for(const a of aiNodes){ try{ if(a.matches(c))leaks++; }catch(e){} }
        }
        if(best){
            const better=extra<best.extra||(extra===best.extra&&(leaks<best.leaks||(leaks===best.leaks&&c.length<best.sel.length)));
            if(!better)return;
        }
        best={sel:c,extra,leaks};
    });
    return best?best.sel:null;
}

/* ============================================================================
   9. DEBUG / ADVANCED PANEL
   ============================================================================ */
/* ---- 网页点选拾取器：捕获阶段高亮鼠标下元素，点击把最短唯一选择器回填到对应输入框 ----
   Esc 取消（window capture 先于 debugEscHandler，只退拾取不关面板）；脚本自身 UI 点击一律放行给原按钮处理 */
function stopElementPicker(){
    const h=STATE.pickerHandlers;
    if(h){
        try{ document.removeEventListener('pointermove',h.move,true); }catch(e){}
        try{ document.removeEventListener('pointerdown',h.down,true); }catch(e){}
        try{ document.removeEventListener('click',h.click,true); }catch(e){}
        try{ window.removeEventListener('keydown',h.key,true); }catch(e){}
        STATE.pickerHandlers=null;
    }
    if(STATE.pickerOverlay){ try{ STATE.pickerOverlay.remove(); }catch(e){} STATE.pickerOverlay=null; }
    try{ document.documentElement.classList.remove('enh-nav-picking'); }catch(e){}
    if(STATE.pickerInput&&STATE.pickerInput.isConnected){
        const btn=document.getElementById(STATE.pickerInput.id.replace(/-input$/,'-pick'));
        if(btn){ btn.classList.remove('picking'); btn.setAttribute('aria-pressed','false'); }
    }
    STATE.pickerActive=false; STATE.pickerInput=null;
}
function startElementPicker(inputId){
    const input=document.getElementById(inputId);
    if(!input)return;
    if(STATE.pickerActive&&STATE.pickerInput===input){ stopElementPicker(); return; }
    stopElementPicker();
    const own=OWN_UI_SEL;
    STATE.pickerActive=true; STATE.pickerInput=input;
    const btn=document.getElementById(inputId.replace(/-input$/,'-pick'));
    if(btn){ btn.classList.add('picking'); btn.setAttribute('aria-pressed','true'); }
    try{ document.documentElement.classList.add('enh-nav-picking'); }catch(e){}
    const overlay=document.createElement('div');
    overlay.className='enh-debug-highlight-overlay';
    overlay.style.display='none';
    overlay.style.zIndex='2147483647';
    overlay.style.transition='none'; /* 复用同一节点跟踪鼠标时不能带过渡，否则跨元素飞闪、快速移动滞后 */
    document.body.appendChild(overlay);
    STATE.pickerOverlay=overlay;
    const move=e=>{
        const tg=e.target;
        const el=tg&&tg.nodeType===1?tg:null;
        if(!el||!el.isConnected||(el.closest&&el.closest(own))){
            overlay.style.display='none'; return;
        }
        const r=el.getBoundingClientRect();
        overlay.style.display='block';
        overlay.style.left=r.left+'px'; overlay.style.top=r.top+'px';
        overlay.style.width=r.width+'px'; overlay.style.height=r.height+'px';
    };
    /* 部分 SPA/React 站点在 pointerdown 就触发宿主逻辑：捕获阶段拦住非自身 UI 的按下 */
    const down=e=>{
        if(e.button&&e.button!==0)return;
        const tg=e.target;
        const el=tg&&tg.nodeType===1?tg:null;
        if(!el||(el.closest&&el.closest(own)))return;
        /* 只截断传播（拦住宿主 pointerdown/React 监听），不 preventDefault 以免影响后续 click 派发 */
        if(e.stopImmediatePropagation)e.stopImmediatePropagation();
        e.stopPropagation();
    };
    const click=e=>{
        if(e.button&&e.button!==0)return;
        const tg=e.target;
        const el=tg&&tg.nodeType===1?tg:null;
        /* 自身 UI（面板/拾取按钮/输入框）放行给原监听，不拦截 */
        if(!el||(el.closest&&el.closest(own)))return;
        e.preventDefault();
        if(e.stopImmediatePropagation)e.stopImmediatePropagation();
        e.stopPropagation();
        const curInput=STATE.pickerInput;
        const pickInputId=curInput?curInput.id:'';
        const multiMatch=/^enh-debug-(usermsg|aimsg|thinkmsg)-input$/.exec(pickInputId);
        let sel='', matched=1;
        if(multiMatch){
            const kind=multiMatch[1]==='usermsg'?'user':(multiMatch[1]==='aimsg'?'ai':'think');
            const picked=getStableMultiSelector(el,kind);
            if(picked){ sel=picked.sel; matched=picked.count; }
        }
        if(!sel)sel=getUniqueSelector(el);
        const safe=normalizeSelector(sel);
        if(!safe){ showToast(t('toastNotFound')); stopElementPicker(); return; }
        if(curInput&&curInput.isConnected){
            curInput.value=safe;
            try{ curInput.dispatchEvent(new Event('input',{bubbles:true})); }catch(err){}
            try{ curInput.focus({preventScroll:true}); }catch(err){ try{curInput.focus();}catch(e2){} }
        }
        stopElementPicker();
        showToast(matched>1?String(t('devPickedMany')).replace('{n}',String(matched)):t('devPicked'));
    };
    const key=e=>{
        if(e.key!=='Escape'||e.isComposing)return;
        e.preventDefault();
        if(e.stopImmediatePropagation)e.stopImmediatePropagation();
        e.stopPropagation();
        stopElementPicker();
    };
    STATE.pickerHandlers={move,down,click,key};
    document.addEventListener('pointermove',move,{capture:true,passive:true});
    document.addEventListener('pointerdown',down,true);
    document.addEventListener('click',click,true);
    window.addEventListener('keydown',key,true);
    showToast(t('devPickHint'));
}
function hideDebugPanel(){
    stopElementPicker();
    if(STATE.debugScanRaf){ try{ cancelAnimationFrame(STATE.debugScanRaf); }catch(e){} STATE.debugScanRaf=0; }
    const p=document.getElementById('enh-debug-panel'); if(p)p.classList.remove('visible');
    closeImportDialog(); /* 面板收起时同步收掉导入弹窗，避免留下孤儿遮罩 */
    closeDropdownPopup(); /* 面板收起时同步收掉自绘下拉弹出层，避免孤儿浮层 */
    removeHighlights(); document.removeEventListener('keydown',debugEscHandler,true);
}
function debugEscHandler(e){
    if(e.key!=='Escape')return;
    /* 不因输入框焦点而跳过：Alt+M 允许在输入框内打开面板，此时焦点不会转移，
       若这里 return，Esc 将永远关不掉面板。 */
    if(e.isComposing)return;
    /* 拖放编辑优先由自己的 Esc 处理器退出，避免一次 Esc 同时关面板与退出拖放 */
    if(STATE.dragEdit)return;
    /* 导入弹窗打开时：第一次 Esc 只关弹窗 */
    if(closeImportDialog()){ e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation)e.stopImmediatePropagation(); return; }
    /* 自绘下拉弹出层打开时：第一次 Esc 只关弹出层，并和 DD.onDocKey 路径一样把焦点交还触发器 */
    if(DD&&DD.open){
        const back=DD.sel&&DD.sel._ddTrigger;
        if(closeDropdownPopup()){
            if(back&&back.isConnected)try{ back.focus(); }catch(err){}
            e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation)e.stopImmediatePropagation();
            return;
        }
    }
    e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation)e.stopImmediatePropagation(); hideDebugPanel();
}
function setDebugTab(name){
    const adv=name==='advanced';
    const ids={'enh-debug-custom-section':adv?'none':'','enh-debug-list-title':adv?'none':'','enh-debug-list':adv?'none':'','enh-debug-hotkeys':adv?'none':'','enh-debug-advanced':adv?'block':'none'};
    Object.entries(ids).forEach(([id,d])=>{ const el=document.getElementById(id); if(el)el.style.display=d; });
    const t1=document.getElementById('enh-debug-tab-detect'),t2=document.getElementById('enh-debug-tab-advanced');
    if(t1)t1.classList.toggle('active',!adv);
    if(t2)t2.classList.toggle('active',adv);
}
function openDebugPanel(tab){
    const panel=document.getElementById('enh-debug-panel');
    if(!panel||!panel.classList.contains('visible'))toggleDebugMode();
    if(tab)setDebugTab(tab);
}
function msgFoldHtml(prefix,labelKey,phKey,opts){
    const o=opts||{};
    const chips=o.withChips?(
        '<div class="enh-debug-chips"><span class="enh-debug-chips-label" data-i18n-key="devRecCodes"></span>'+
        '<button type="button" class="enh-debug-chip" id="'+prefix+'-chip-builtin" data-i18n-key="devChipBuiltIn"></button>'+
        '<button type="button" class="enh-debug-chip" id="'+prefix+'-chip-generic" data-i18n-key="devChipGeneric"></button>'+
        '<button type="button" class="enh-debug-chip" id="'+prefix+'-chip-auto" data-i18n-key="devChipAuto"></button></div>'
    ):'';
    return '<details class="enh-debug-fold" id="'+prefix+'-fold"'+(o.open?' open':'')+'><summary data-i18n-key="'+labelKey+'"></summary>'+
        '<div class="enh-debug-current-row">'+
        '<code id="'+prefix+'-current"></code>'+
        '<button id="'+prefix+'-reset" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devReset"></button></div>'+
        '<div class="enh-debug-selector-row">'+
        '<input type="text" id="'+prefix+'-input" data-i18n-prop="placeholder" data-i18n-key="'+phKey+'" spellcheck="false">'+
        '<button type="button" id="'+prefix+'-pick" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devPick"></button>'+
        '<button id="'+prefix+'-test" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devTest"></button>'+
        '<button id="'+prefix+'-save" class="enh-nav-reset-btn enh-inline-btn enh-accent-btn" data-i18n-key="devSave"></button></div>'+
        chips+'</details>';
}
/* 调试面板「当前容器」展示：自定义 → 命中当前容器的内置选择器 → 命中当前容器的自动侦测缓存 → 内置兜底
   与 renderDetectStatus 的口径一致，避免上方状态表显示「自动侦测」而相邻 code 仍显示失效的内置选择器 */
function currentContainerDisplaySelector(){
    const custom=normalizeSelector(GM_getValue('customSelector_'+STATE.currentPlatform,''));
    if(custom)return custom;
    const pf=CONFIG.platforms[STATE.currentPlatform];
    const builtin=(pf&&pf.container)||'';
    if(builtin&&STATE.scrollContainer){
        const cands=builtin.split(',').map(s=>s.trim()).filter(Boolean);
        try{
            const hit=cands.find(sel=>STATE.scrollContainer.matches&&STATE.scrollContainer.matches(sel));
            if(hit)return hit;
        }catch(e){}
    }
    const autoSel=storedAutoSelectorSel(STATE.currentPlatform);
    if(autoSel&&STATE.scrollContainer){
        try{ if(safeQuerySelector(autoSel)===STATE.scrollContainer)return autoSel; }catch(e){}
    }
    return builtin||'html, body';
}
/* 调试面板「测试」统一动作：高亮 + 滚入视口 + toast */
function testDebugSelectorInput(inputId){
    const input=document.getElementById(inputId);
    const sel=input?input.value.trim():'';
    if(!sel){showToast(t('toastEmptySel'));return;}
    const el=safeQuerySelector(sel);
    if(el){ highlightAndScrollToElement(el); showToast(t('toastFound')); }
    else showToast(t('toastNotFound'));
}
function toggleDebugMode(){
    let panel=document.getElementById('enh-debug-panel');
    if(!panel){
        panel=document.createElement('div'); panel.id='enh-debug-panel';
        const themeOpts='<option value="auto">'+t('themeAuto')+'</option>'+Object.keys(CONFIG.themes).map(id=>'<option value="'+id+'">'+id+'</option>').join('');
        const iconOpts=Object.keys(CONFIG.iconSets).map(id=>'<option value="'+id+'" data-i18n-key="iconSet'+id.charAt(0).toUpperCase()+id.slice(1)+'">'+id+'</option>').join('');
        const html=
            '<div class="enh-debug-header"><strong data-i18n-key="devPanelTitle"></strong>'+
            '<button class="enh-nav-btn" id="enh-debug-close" title="Close" data-i18n-key="close" data-i18n-prop="title,aria-label" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+
            '<div class="enh-debug-tabs">'+
            '<button id="enh-debug-tab-detect" class="enh-debug-tab active" data-i18n-key="devTabDetect"></button>'+
            '<button id="enh-debug-tab-advanced" class="enh-debug-tab" data-i18n-key="devTabAdvanced"></button></div>'+
            '<div id="enh-debug-custom-section" class="enh-debug-custom">'+
            '<div id="enh-debug-status" class="enh-dev-status"></div>'+
            '<div class="enh-debug-current-row"><span class="enh-debug-label" data-i18n-key="devCurrent"></span>'+
            '<code id="enh-debug-current-selector"></code>'+
            '<button id="enh-debug-reset-selector" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devReset"></button></div>'+
            '<div class="enh-debug-selector-row">'+
            '<input type="text" id="enh-debug-selector-input" data-i18n-prop="placeholder" data-i18n-key="devPlaceholder" spellcheck="false">'+
            '<button type="button" id="enh-debug-selector-pick" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devPick"></button>'+
            '<button id="enh-debug-test-selector" class="enh-nav-reset-btn enh-inline-btn" data-i18n-key="devTest"></button>'+
            '<button id="enh-debug-simplify-selector" class="enh-nav-reset-btn enh-inline-btn" data-i18n-prop="title" data-i18n-key="devSimplifyTip" title="自动改写为更短且稳健的选择器"><span data-i18n-key="devSimplify"></span></button>'+
            '<button id="enh-debug-save-selector" class="enh-nav-reset-btn enh-inline-btn enh-accent-btn" data-i18n-key="devSave"></button></div>'+
            msgFoldHtml('enh-debug-usermsg','devUserMsgLabel','devMsgPlaceholder',{withChips:true,open:true})+
            msgFoldHtml('enh-debug-aimsg','devAiMsgLabel','devMsgPlaceholder',{withChips:true})+
            msgFoldHtml('enh-debug-thinkmsg','devThinkMsgLabel','devThinkPlaceholder')+
            '</div>'+
            '<div class="enh-debug-subtitle" id="enh-debug-list-title"><span data-i18n-key="devCandidates"></span> <code id="enh-debug-list-count"></code></div>'+
            '<div class="enh-debug-content enh-nav-scroll" id="enh-debug-list"></div>'+
            '<div id="enh-debug-hotkeys" class="enh-debug-hotkeys">'+
            '<span id="enh-hotkey-scroll" class="enh-hk-item"></span><span id="enh-hotkey-section" class="enh-hk-item"></span>'+
            '<span id="enh-hotkey-debug" class="enh-hk-item"></span><span class="enh-hk-item" data-i18n-key="escClose"></span>'+
            '<span id="enh-hotkey-off" hidden data-i18n-key="hotkeysOff"></span></div>'+
            '<div id="enh-debug-advanced" class="enh-debug-advanced enh-nav-scroll">'+
            '<div class="enh-nav-group-title" data-i18n-key="devGroupAppearance"></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="themeStyle"></span><select id="enh-nav-theme-style">'+themeOpts+'</select></label></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="iconSet"></span><select id="enh-nav-icon-set">'+iconOpts+'</select></label></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="themeColor"></span><span class="enh-nav-color-wrap"><input type="color" id="enh-nav-theme-color"><code id="enh-nav-theme-color-val"></code></span></label></div>'+
            '<div class="enh-nav-group-title" data-i18n-key="devGroupButtons"></div>'+
            '<div class="enh-nav-setting-row enh-nav-setting-row-stack"><span class="enh-nav-row-label" data-i18n-key="buttonPosition"></span>'+
            '<div class="enh-nav-pos-picker" id="enh-nav-position-picker" role="group" aria-label="Button position" data-i18n-key="buttonPosition" data-i18n-prop="aria-label">'+
            '<button type="button" class="enh-nav-pos-option" data-pos="top-right" title="Top Right" data-i18n-key="positionTopRight" data-i18n-prop="title"><span class="enh-nav-pos-screen"><i></i></span><span data-i18n-key="positionTopRight"></span></button>'+
            '<button type="button" class="enh-nav-pos-option" data-pos="middle-right" title="Middle Right" data-i18n-key="positionMiddleRight" data-i18n-prop="title"><span class="enh-nav-pos-screen"><i></i></span><span data-i18n-key="positionMiddleRight"></span></button>'+
            '<button type="button" class="enh-nav-pos-option" data-pos="bottom-right" title="Bottom Right" data-i18n-key="positionBottomRight" data-i18n-prop="title"><span class="enh-nav-pos-screen"><i></i></span><span data-i18n-key="positionBottomRight"></span></button>'+
            '<button type="button" class="enh-nav-pos-option" data-pos="free" title="Custom (drag)" data-i18n-key="positionFree" data-i18n-prop="title"><span class="enh-nav-pos-screen"><i></i><i></i><i></i><i></i></span><span data-i18n-key="positionFree"></span></button>'+
            '</div></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="mainBtnMode"></span><select id="enh-nav-main-btn-mode">'+
            '<option value="capsule" data-i18n-key="mainBtnModeCapsule"></option><option value="compact" data-i18n-key="mainBtnModeCompact"></option>'+
            '</select></label></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="uiFont"></span><select id="enh-nav-ui-font">'+
            '<option value="system" data-i18n-key="uiFontSystem"></option><option value="modern" data-i18n-key="uiFontModern"></option>'+
            '<option value="wenkai" data-i18n-key="uiFontWenkai"></option><option value="serif" data-i18n-key="uiFontSerif"></option>'+
            '<option value="mono" data-i18n-key="uiFontMono"></option></select></label></div>'+
            '<div class="enh-nav-setting-group enh-nav-setting-group-flat" id="enh-nav-hotkey-group">'+
            '<div class="enh-nav-group-title" data-i18n-key="hotkeySettings"></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="enableHotkeys"></span><input type="checkbox" role="switch" id="enh-nav-toggle-hotkeys"></label></div>'+
            '<div class="enh-nav-setting-row"><label><span data-i18n-key="hotkeyModifier"></span><select id="enh-nav-hotkey-modifier">'+
            '<option value="alt" data-i18n-key="modifierAlt"></option><option value="ctrl" data-i18n-key="modifierCtrl"></option>'+
            '<option value="shift" data-i18n-key="modifierShift"></option><option value="meta" data-i18n-key="modifierMeta"></option></select></label></div>'+
            '<div class="enh-nav-setting-hint" id="enh-nav-hotkey-map" role="note"></div>'+
            '</div>'+
            '<div class="enh-debug-actions-row">'+
            '<button id="enh-nav-export-btn" class="enh-nav-reset-btn" data-i18n-prop="title" data-i18n-key="exportTip" title="将全部设置（含各站点配置）以 JSON 复制到剪贴板"><span data-i18n-key="exportJson"></span></button>'+
            '<button id="enh-nav-import-btn" class="enh-nav-reset-btn" data-i18n-prop="title" data-i18n-key="importTip" title="粘贴 JSON 后覆盖全部设置（未包含的项恢复默认）并刷新生效"><span data-i18n-key="importBtn"></span></button>'+
            '<button id="enh-nav-reset-settings" class="enh-nav-reset-btn enh-nav-danger-btn" data-i18n-prop="title" data-i18n-key="resetTip" title="恢复所有默认值，并清除自定义容器/消息标记选择器"><span data-i18n-key="resetBtn"></span></button></div>'+
            '</div>';
        setSafeHTML(panel,html);
        document.body.appendChild(panel);
                ['enh-debug-current-selector','enh-debug-usermsg-current','enh-debug-aimsg-current','enh-debug-thinkmsg-current'].forEach(id=>{
            const el=document.getElementById(id); if(!el)return;
            const syncTitle=()=>{ el.title=el.textContent; };
            syncTitle();
            /* textContent 在打开/保存/重置时会被改写，用 MutationObserver 保持 title 同步 */
            try{ new MutationObserver(syncTitle).observe(el,{childList:true,characterData:true,subtree:true}); }catch(e){}
            el.addEventListener('click',()=>{ if(el.textContent)copyText(el.textContent.trim(),()=>showToast(t('toastCopied'))); });
        });
        /* 面板刚建好时同步一次颜色色值文本（applyAccent 在初始化时元素还不存在） */
        applyAccent(STATE.settings.themeColor);
        document.getElementById('enh-debug-close').onclick=hideDebugPanel;
        document.getElementById('enh-debug-tab-detect').onclick=()=>setDebugTab('detect');
        document.getElementById('enh-debug-tab-advanced').onclick=()=>setDebugTab('advanced');
        document.getElementById('enh-nav-export-btn').onclick=exportSettings;
        document.getElementById('enh-nav-import-btn').onclick=importSettings;
        document.getElementById('enh-nav-reset-settings').onclick=resetSettings;
        bindSettingsControls();
        updateUIText();
        setDebugTab('detect');
    }
    if(panel.classList.contains('visible')){ hideDebugPanel(); return; }
    hideNavTooltip(); /* 模态面板打开时收掉主按钮悬停气泡，避免残留在弹窗边缘 */
    /* 打开高级设置模态框时自动收起右侧小面板，避免两层浮层叠在一起 */
    togglePanel('enh-nav-settings-panel',false);
    togglePanel('enh-nav-section-panel',false);
    panel.classList.add('visible');
    document.addEventListener('keydown',debugEscHandler,true);
    const current=currentContainerDisplaySelector();
    document.getElementById('enh-debug-current-selector').textContent=current;
    const selInput=document.getElementById('enh-debug-selector-input');
    selInput.value='';
    /* 输入框为空时禁用 测试/精简/保存（视觉灰态 + 不可点），输入后恢复 */
    selInput.oninput=syncDebugActionsState;
    syncDebugActionsState();
    /* 每次打开都全量重扫一次（候选可能已因流式/导航变化），列表重建走缓存渲染。
       先让面板上屏，再在下一帧跑全页扫描，避免大对话首帧卡顿。 */
    STATE.debugCandidates=null;
    if(STATE.debugScanRaf){ try{ cancelAnimationFrame(STATE.debugScanRaf); }catch(e){} STATE.debugScanRaf=0; }
    STATE.debugScanRaf=requestAnimationFrame(()=>{
        STATE.debugScanRaf=0;
        if(panel.classList.contains('visible'))scanAndPopulateDebug();
    });
    document.getElementById('enh-debug-reset-selector').onclick=()=>{
        GM_setValue('customSelector_'+STATE.currentPlatform,'');
        GM_setValue(AUTO_SEL_KEY+STATE.currentPlatform,'');
        document.getElementById('enh-debug-selector-input').value='';
        syncDebugActionsState();
        reapplyScrollContainer();
        document.getElementById('enh-debug-current-selector').textContent=currentContainerDisplaySelector();
        showToast(t('toastCleared'));
        renderDebugList();
    };
    document.getElementById('enh-debug-selector-pick').onclick=()=>startElementPicker('enh-debug-selector-input');
    document.getElementById('enh-debug-test-selector').onclick=()=>testDebugSelectorInput('enh-debug-selector-input');
    document.getElementById('enh-debug-save-selector').onclick=()=>{
        const sel=normalizeSelector(document.getElementById('enh-debug-selector-input').value);
        if(!sel){showToast(t('toastNotFound'));return;}
        const el=safeQuerySelector(sel);
        if(!el||el.closest(OWN_UI_SEL)){showToast(t('toastNotFound'));return;}
        GM_setValue('customSelector_'+STATE.currentPlatform,sel);
        document.getElementById('enh-debug-current-selector').textContent=sel;
        reapplyScrollContainer(); showToast(t('toastSaved')+(isScrollable(el)?'':' '+t('toastNotScrollable')));
        renderDebugList();
    };
    document.getElementById('enh-debug-simplify-selector').onclick=()=>{
        const input=document.getElementById('enh-debug-selector-input');
        const sel=input.value.trim()||document.getElementById('enh-debug-current-selector').textContent.trim();
        if(!sel){showToast(t('toastEmptySel'));return;}
        const el=safeQuerySelector(sel); if(!el){showToast(t('toastNotFound'));return;}
        const short=findShortSelector(el);
        if(short&&short.length<sel.length){ input.value=short; syncDebugActionsState(); showToast(t('toastSimplified')+' '+sel.length+' → '+short.length); removeHighlights(); highlightElement(el); }
        else showToast(t('toastNoShorter'));
    };
    /* 消息标记（用户 / AI / 思考过程）：测试 / 保存 / 重置 + 推荐码芯片。
       推荐码：内置=平台默认；通用=多平台语义并集；自动=覆盖率评分生成。
       本接线在每次打开面板时执行，auto 芯片每次打开都按当前 DOM 重算。芯片只回填输入框 */
    [['user','enh-debug-usermsg','customUserMsg_',()=>userMsgSelector(),()=>USER_MSG_SELECTORS[STATE.currentPlatform]||USER_MSG_SELECTORS.generic,()=>deriveMsgMarkerSelector(findUserMessages())],
     ['ai','enh-debug-aimsg','customAiMsg_',()=>aiMsgSelector(),()=>ASSISTANT_MSG_SELECTORS[STATE.currentPlatform]||ASSISTANT_MSG_SELECTORS.generic,()=>{ try{ const c=STATE.scrollContainer||document; return deriveMsgMarkerSelector(Array.from(c.querySelectorAll(aiMsgSelector()))); }catch(e){ return null; } }],
     ['think','enh-debug-thinkmsg','customThinkMsg_',()=>thinkMsgSelector(),()=>THINK_MSG_SELECTORS[STATE.currentPlatform]||THINK_MSG_SELECTORS.generic,null]
    ].forEach(([role,prefix,key,curFn,builtFn,autoFn])=>{
        const input=document.getElementById(prefix+'-input');
        document.getElementById(prefix+'-pick').onclick=()=>startElementPicker(prefix+'-input');
        document.getElementById(prefix+'-current').textContent=curFn()||'—';
        input.value='';
        input.oninput=syncDebugActionsState;
        const refresh=()=>{ renderDetectStatus(); syncPrevUserDim(); refreshPanelsInteractive(); };
        document.getElementById(prefix+'-test').onclick=()=>testDebugSelectorInput(prefix+'-input');
        document.getElementById(prefix+'-save').onclick=()=>{
            const sel=normalizeSelector(input.value);
            if(!sel){showToast(t('toastNotFound'));return;}
            const el=safeQuerySelector(sel);
            if(!el||el.closest(OWN_UI_SEL)){showToast(t('toastNotFound'));return;}
            GM_setValue(key+STATE.currentPlatform,sel);
            invalidateMsgSelCache();
            document.getElementById(prefix+'-current').textContent=sel;
            refresh(); showToast(t('toastSaved'));
        };
        document.getElementById(prefix+'-reset').onclick=()=>{
            GM_setValue(key+STATE.currentPlatform,'');
            invalidateMsgSelCache();
            document.getElementById(prefix+'-current').textContent=curFn()||'—';
            input.value='';
            syncDebugActionsState();
            refresh(); showToast(t('toastCleared'));
        };
        const fillChip=(id,val)=>{ const b=document.getElementById(id); if(!b)return;
            b.onclick=()=>{ input.value=val; syncDebugActionsState(); removeHighlights(); const el=safeQuerySelector(val); if(el)highlightElement(el); }; };
        fillChip(prefix+'-chip-builtin',builtFn()||'');
        fillChip(prefix+'-chip-generic',role==='user'?USER_MSG_SELECTORS.generic:(role==='think'?THINK_MSG_SELECTORS.generic:ASSISTANT_MSG_SELECTORS.generic));
        const autoBtn=document.getElementById(prefix+'-chip-auto');
        if(autoBtn){
            const autoSel=autoFn();
            if(autoSel){ autoBtn.disabled=false; autoBtn.title=autoSel; autoBtn.onclick=()=>{ input.value=autoSel; syncDebugActionsState(); }; }
            else{ autoBtn.disabled=true; autoBtn.title=t('devChipAutoTitle'); }
        }
    });
}
/* 探测输入框为空 → 对应测试/保存按钮置灰禁用 */
function syncDebugActionsState(){
    [['enh-debug-selector-input',['enh-debug-test-selector','enh-debug-save-selector']],
     ['enh-debug-usermsg-input',['enh-debug-usermsg-test','enh-debug-usermsg-save']],
     ['enh-debug-aimsg-input',['enh-debug-aimsg-test','enh-debug-aimsg-save']],
     ['enh-debug-thinkmsg-input',['enh-debug-thinkmsg-test','enh-debug-thinkmsg-save']]
    ].forEach(([inputId,btnIds])=>{
        const input=document.getElementById(inputId);
        const empty=!(input&&input.value.trim());
        btnIds.forEach(id=>{ const b=document.getElementById(id); if(b)b.disabled=empty; });
    });
}
/* 全量扫描（贵：全 DOM 遍历）只在面板打开时执行一次并缓存；
   列表重建（使用/保存/清除后）走 renderDebugList，只对缓存候选重新量尺寸，避免大页面每次点击都全扫描 */
function scanAndPopulateDebug(){
    STATE.debugCandidates=getScrollableElements();
    STATE.debugSelCache=new WeakMap(); /* 重新扫描时重置选择器缓存 */
    renderDebugList();
}
function renderDebugList(){
    const list=document.getElementById('enh-debug-list');
    if(!list)return;
    if(STATE.debugCandidates===null){ scanAndPopulateDebug(); return; }
    const scrollables=STATE.debugCandidates.filter(el=>el.isConnected);
    if(scrollables.length!==STATE.debugCandidates.length)STATE.debugCandidates=scrollables;
    list.textContent=''; removeHighlights();
    const cnt=document.getElementById('enh-debug-list-count');
    if(cnt)cnt.textContent='('+scrollables.length+')';
    renderDetectStatus();
    if(!scrollables.length){
        const d=document.createElement('div'); d.className='enh-debug-empty'; d.textContent=t('devNone');
        list.appendChild(d); return;
    }
    scrollables.forEach((el,index)=>{
        const selector=(STATE.debugSelCache&&STATE.debugSelCache.get(el))||((s2)=>{ if(STATE.debugSelCache)STATE.debugSelCache.set(el,s2); return s2; })(getCssSelector(el));
        const rect=el.getBoundingClientRect();
        const item=document.createElement('div'); item.className='enh-debug-item';
        let classText=typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).slice(0,2).join('.'):'';
        /* 无类名元素不显示孤立句点 */
        if(classText==='.')classText='';
        /* 保留完整类名，交给 CSS break-all 换行 */
        const info=document.createElement('div'); info.className='enh-debug-info';
        const line1=document.createElement('div');
        const tag=document.createElement('span'); tag.className='enh-debug-tag'; tag.textContent=el.tagName.toLowerCase();
        const id=document.createElement('span'); id.className='enh-debug-id'; id.textContent=el.id?'#'+el.id:'';
        const cls=document.createElement('span'); cls.className='enh-debug-class'; cls.textContent=classText;
        line1.append(tag,id,cls);
        const meta=document.createElement('div'); meta.className='enh-debug-meta';
        /* 指标用规范空格；当前态由右侧「生效中」徽章表达 */
        meta.textContent=t('devListMeta').replace('{v}',String(Math.round(rect.height))).replace('{h}',String(el.scrollHeight)).replace('{s}',String(el.scrollHeight-el.clientHeight));
        info.append(line1,meta);
        const isCurrent=el===STATE.scrollContainer;
        const actions=document.createElement('div'); actions.className='enh-debug-actions';
        const copy=document.createElement('button'); copy.className='copy-btn'; copy.textContent=t('devCopy');
        actions.append(copy);
        if(isCurrent){
            /* 已是当前生效容器：[使用] 换成不可点的「生效中」徽章，整行加亮色竖线 */
            const badge=document.createElement('span'); badge.className='enh-debug-active-badge'; badge.textContent=t('devActiveBadge');
            actions.append(badge);
            item.classList.add('current-item');
        }else{
            const use=document.createElement('button'); use.className='use-btn'; use.textContent=t('devUse');
            actions.append(use);
        }
        const idxEl=document.createElement('span'); idxEl.className='enh-debug-idx'; idxEl.textContent='#'+(index+1);
        item.append(idxEl,info,actions);
        item.addEventListener('mouseenter',()=>highlightElement(el));
        item.addEventListener('mouseleave',removeHighlights);
        item.addEventListener('click',e=>{
            /* 点复制/设为容器按钮时不触发整行 scrollIntoView（按钮在 list.onclick 里单独处理） */
            if(e.target.closest&&e.target.closest('button'))return;
            highlightAndScrollToElement(el);
        });
        list.appendChild(item);
        item._selector=selector; item._el=el;
    });
    list.onclick=e=>{
        const btn=e.target.closest('button'), item=e.target.closest('.enh-debug-item');
        if(!btn||!item)return;
        const sel=item._selector, el=item._el;
        if(btn.classList.contains('copy-btn')){
            copyText(sel,()=>showToast(t('toastCopied')));
        }else if(btn.classList.contains('use-btn')){
            const safe=normalizeSelector(sel);
            const matchN=safe?document.querySelectorAll(safe).length:0;
            if(matchN!==1){
                showToast(matchN>1?String(t('toastMultiple')).replace('{n}',String(matchN)):t('toastNotFound'));
                return;
            }
            document.getElementById('enh-debug-selector-input').value=safe;
            GM_setValue('customSelector_'+STATE.currentPlatform,safe);
            document.getElementById('enh-debug-current-selector').textContent=safe;
            reapplyScrollContainer(); showToast(t('toastApplied')+(isScrollable(el)?'':' '+t('toastNotScrollable')));
            renderDebugList(); /* 轻量重建：更新「生效中」徽章 */
        }
    };
}
/* 侦测状态一览：平台/容器/标题(伪标题)/用户消息(选择器|几何兜底)。打开面板与容器变更时刷新（renderDebugList 尾部钩子） */
function renderDetectStatus(){
    const box=document.getElementById('enh-debug-status'); if(!box)return;
    const c=STATE.scrollContainer||document;
    let headN=0,pseudoN=0;
    try{ const hs=collectHeadings(c); headN=hs.length; pseudoN=hs.filter(h=>!/^H[1-6]$/.test(h.tagName)).length; }catch(e){}
    let userN=0,userSrc='';
    try{
        const sel=userMsgSelector();
        const selN=sel?Array.from(c.querySelectorAll(sel)).length:0;
        if(selN>0){ userN=selN; userSrc=t('devStatusViaSelector'); }
        else{ userN=findUserMessages().length; userSrc=t('devStatusViaGeometry'); }
    }catch(e){}
    let aiN=0;
    try{ const asel=aiMsgSelector(); aiN=asel?Array.from(c.querySelectorAll(asel)).length:0; }catch(e){}
    let thinkN=0;
    try{ const tsel=thinkMsgSelector(); thinkN=tsel?Array.from(c.querySelectorAll(tsel)).length:0; }catch(e){}
    const custom=normalizeSelector(GM_getValue('customSelector_'+STATE.currentPlatform,''));
    const customUser=normalizeSelector(GM_getValue('customUserMsg_'+STATE.currentPlatform,''));
    const customAi=normalizeSelector(GM_getValue('customAiMsg_'+STATE.currentPlatform,''));
    const customThink=normalizeSelector(GM_getValue('customThinkMsg_'+STATE.currentPlatform,''));
    let containerShown='';
    if(!custom&&STATE.scrollContainer){
        const cands=platformContainerSelector(STATE.currentPlatform).split(',').map(x=>x.trim()).filter(Boolean);
        containerShown=cands.find(sel=>{ try{ return STATE.scrollContainer.matches&&STATE.scrollContainer.matches(sel); }catch(e){ return false; } })||'';
    }
    let autoShown='';
    if(!custom&&!containerShown){
        const asel=storedAutoSelectorSel(STATE.currentPlatform);
        if(asel){ try{ if(safeQuerySelector(asel)===STATE.scrollContainer)autoShown=asel; }catch(e){} }
    }
    const paren=s=>STATE.settings.language==='zh'?'（'+s+'）':' ('+s+')';
    const rows=[
        [t('devStatusPlatform'),STATE.currentPlatform==='claude'?STATE.currentPlatform+' · '+t('devStatusRefOnly'):STATE.currentPlatform],
        [t('devStatusContainer'),(custom?custom+paren(t('devStatusCustom')):(containerShown||(autoShown?autoShown+paren(t('devStatusAuto')):(CONFIG.platforms[STATE.currentPlatform]||{}).container)))||t('devStatusNone')],
        [t('devStatusHeadings'),headN+(pseudoN>0?paren(t('devStatusPseudo')+' '+pseudoN):'')],
        [t('devStatusUserMsgs'),userN>0?userN+' · '+userSrc+(customUser?paren(t('devStatusCustom')):''):t('devStatusNone')],
        [t('devStatusAiMsgs'),aiN>0?aiN+(customAi?paren(t('devStatusCustom')):''):t('devStatusNone')],
        [t('devStatusThinkMsgs'),thinkN>0?thinkN+(customThink?paren(t('devStatusCustom')):''):t('devStatusNone')]
    ];
    setSafeHTML(box,rows.map(()=>'<div class="enh-dev-status-row"><span></span><code></code></div>').join(''));
    Array.from(box.querySelectorAll('.enh-dev-status-row')).forEach((row,i)=>{
        row.firstChild.textContent=rows[i][0];
        row.lastChild.textContent=String(rows[i][1]);
    });
}
let currentHighlight=null;
function highlightElement(el){
    removeHighlights();
    const r=el.getBoundingClientRect();
    const div=document.createElement('div'); div.className='enh-debug-highlight-overlay';
    div.style.left=r.left+'px'; div.style.top=r.top+'px'; div.style.width=r.width+'px'; div.style.height=r.height+'px';
    document.body.appendChild(div); currentHighlight=div;
}
/* 平滑滚动 + 跟随高亮：滚动期间每帧按新 rect 更新边框，避免测到滚动前位置留下悬空边框；
   一旦用户悬停其它候选（removeHighlights 移除节点）立即停表 */
function highlightAndScrollToElement(el){
    if(!el||!el.isConnected)return;
    try{ el.scrollIntoView({behavior:'smooth',block:'center'}); }
    catch(e){ try{ el.scrollIntoView({block:'center'}); }catch(e2){} }
    highlightElement(el);
    const div=currentHighlight; if(!div)return;
    /* 滚动中每帧按实测 rect 改写边框，不能保留静态高亮的 150ms 过渡，否则高亮会追在目标后面 */
    div.style.transition='none';
    const t0=performance.now();
    const tick=()=>{
        if(currentHighlight!==div||!div.isConnected||!el.isConnected)return;
        const r=el.getBoundingClientRect();
        div.style.left=r.left+'px'; div.style.top=r.top+'px';
        div.style.width=r.width+'px'; div.style.height=r.height+'px';
        if(performance.now()-t0<1600)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
function removeHighlights(){
    if(currentHighlight){currentHighlight.remove();currentHighlight=null;}
    document.querySelectorAll('.enh-debug-highlight-overlay').forEach(e=>e.remove());
}

/* ============================================================================
   10. THEME TOKENS & STYLES
   ============================================================================ */
function cssColorToRgb(str){
    if(/^white$/i.test(str))return [255,255,255];
    if(/^black$/i.test(str))return [0,0,0];
    let m=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(str);
    if(m){ const s=m[1]; if(s.length<=4)return [parseInt(s[0]+s[0],16),parseInt(s[1]+s[1],16),parseInt(s[2]+s[2],16)]; return [parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16)]; }
    m=/rgba?\(([^)]*)\)/i.exec(str);
    /* 百分比分量归一为 0-255（如 rgb(50%,0%,0%)→128），越界分量钳位（rgb(300,0,0)→255，
       与浏览器渲染时的钳位一致）：cssColorToHex 与亮度计算（luminanceOfColorString）都受益 */
    if(m){ const p=m[1].split(/[,\/\s]+/).filter(Boolean).map(t=>{ const n=parseFloat(t); return !isNaN(n)&&/%$/.test(t)?n*2.55:n; }); if(p.length>=3&&p.slice(0,3).every(n=>!isNaN(n)))return p.slice(0,3).map(n=>Math.max(0,Math.min(255,n))); }
    return null;
}
function luminanceOfColorString(cssValue){
    let tokens=String(cssValue).match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)||[];
    if(!tokens.length){ const single=cssColorToRgb(String(cssValue).trim()); if(single)tokens=[single]; }
    const lumas=[];
    for(const tok of tokens){
        const rgb=Array.isArray(tok)?tok:cssColorToRgb(tok); if(!rgb)continue;
        const lin=rgb.map(c=>{ c/=255; return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4); });
        lumas.push(0.2126*lin[0]+0.7152*lin[1]+0.0722*lin[2]);
    }
    return lumas.length?lumas.reduce((a,b)=>a+b,0)/lumas.length:null;
}
function derivePanelTokens(theme){
    const panelLum=luminanceOfColorString(theme.panelBg), textLum=luminanceOfColorString(theme.textColor);
    const light=(panelLum!==null&&panelLum>0.4)||(textLum!==null&&textLum<0.25);
    STATE.panelIsLight=light; /* 面板亮度基准：供自绘下拉等非面板元素判定明暗（与站点亮度解耦） */
    return {
        /* 面板前景色按面板亮度派生：ocean 等浅色面板使用深色前景。
           按钮前景色单独由 --enh-nav-btn-fg 保留主题原色，避免深底按钮同色。 */
        '--enh-nav-fg':light?'#1c1c1e':theme.textColor,
        '--enh-nav-divider':light?'rgba(0,0,0,0.14)':'rgba(255,255,255,0.18)',
        '--enh-nav-divider-strong':light?'rgba(0,0,0,0.24)':'rgba(255,255,255,0.3)',
        '--enh-nav-chip':light?'rgba(0,0,0,0.07)':'rgba(255,255,255,0.06)',
        '--enh-nav-chip-strong':light?'rgba(0,0,0,0.13)':'rgba(255,255,255,0.15)',
        /* color-mix 内嵌 var(--enh-nav-theme)：用户改主题色时高亮底色即时跟随，不再写死苹果蓝 */
        '--enh-nav-active-soft':light?'color-mix(in srgb, var(--enh-nav-theme) 12%, transparent)':'color-mix(in srgb, var(--enh-nav-theme) 16%, transparent)',
        /* 顶部内高光（玻璃边缘受光）：浅色面板用较亮的白线，深色用极淡白线；各主题阴影/描边继续由 --enh-nav-shadow-float / --enh-nav-panel-border 提供 */
        '--enh-nav-rim':light?'inset 0 1px 0 rgba(255,255,255,.45)':'inset 0 1px 0 rgba(255,255,255,.10)',
        '--enh-nav-subtle':light?'rgba(0,0,0,0.6)':'rgba(255,255,255,0.6)',
        '--enh-nav-code-green':light?'#0d7a3f':'#50fa7b',
        '--enh-nav-code-cyan':light?'#0a6c8e':'#8be9fd',
        '--enh-nav-code-pink':light?'#c2185b':'#ff79c6',
        /* 纯色背景：半透明+blur 会把底层浅色网页透进来造成深浅花屏，Alt+M 面板用不透明纯色 */
        '--enh-debug-bg':light?'#f7f7fa':'#14161a',
        '--enh-debug-text':light?'#1c1c1e':'#ffffff',
        /* 错误提示、按钮描边、进度轨与中性面板阴影按明暗派生 */
        '--enh-nav-danger':light?'#d93025':'#ff6b6b',
        '--enh-nav-btn-border':light?'rgba(0,0,0,0.10)':'rgba(255,255,255,0.14)',
        '--enh-nav-track':light?'rgba(0,0,0,0.10)':'rgba(255,255,255,0.14)',
        '--enh-nav-shadow-panel':light?'0 16px 40px rgba(0,0,0,0.16),0 2px 8px rgba(0,0,0,0.06)':'0 20px 48px rgba(0,0,0,0.48),0 4px 12px rgba(0,0,0,0.28)',
        /* 表单控件与滚动条（color-scheme）跟随面板深浅 */
        '--enh-nav-scheme':light?'light':'dark'
    };
}
function injectStyles(){
    document.documentElement.dataset.enhNavTheme=STATE.settings.themeStyle;
    GM_addStyle(`
:root{
  --enh-nav-theme:${sanitizeColor(STATE.settings.themeColor,CONFIG.defaults.themeColor)};
  --enh-nav-font:${FONT_PRESETS[STATE.settings.uiFont]||FONT_PRESETS.system};
  --enh-nav-emoji:${EMOJI_FONT};
}
#enh-nav-container{position:fixed;right:15px;bottom:15px;z-index:2147483646;display:flex!important;flex-direction:column;align-items:center;font-family:var(--enh-nav-font);transition:opacity .25s ease,visibility 0s linear 0s;}
/* 隐藏态补 visibility:hidden：opacity:0 仍会被键盘 Tab 聚焦进不可见按钮；visibility 延迟到淡出结束再切，避免动画被截断 */
#enh-nav-container.hidden{opacity:0;pointer-events:none;visibility:hidden;transition:opacity .25s ease,visibility 0s linear .25s;}
#enh-nav-container:hover,#enh-nav-container.always-visible,#enh-nav-container.enh-nav-open{opacity:1;pointer-events:auto;visibility:visible;transition:opacity .25s ease,visibility 0s linear 0s;}
#enh-nav-hover-area{position:fixed;right:0;bottom:0;width:80px;height:80px;z-index:2147483645;pointer-events:none;}
#enh-nav-hover-area.enh-nav-hover-active{pointer-events:auto;}
.enh-nav-btn{background:var(--enh-nav-surface,#2c2c2e);color:var(--enh-nav-btn-fg,var(--enh-nav-fg,#fff));border:1px solid var(--enh-nav-btn-border,rgba(255,255,255,.14));border-radius:12px;width:40px;height:40px;display:flex;align-items:center;justify-content:center;font-size:19px;cursor:pointer;box-shadow:var(--enh-nav-shadow-btn,0 1px 3px rgba(0,0,0,.2));transition:background .15s ease,border-color .15s ease,color .15s ease,transform .15s ease;user-select:none;font-family:var(--enh-nav-emoji),var(--enh-nav-font);font-variant-emoji:emoji;line-height:1;}
.enh-nav-btn:hover{background:var(--enh-nav-surface-hover,#444);border-color:var(--enh-nav-theme);}
.enh-nav-btn:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:2px;}
.enh-nav-btn.active{background:var(--enh-nav-surface-active,var(--enh-nav-theme));color:var(--enh-nav-btn-fg,var(--enh-nav-fg,#fff));}
#enh-nav-autoscroll-btn.enh-nav-standby{box-shadow:0 0 0 3px var(--enh-nav-active-soft,rgba(0,122,255,.16));}
#enh-nav-main-btn{position:relative;width:44px;height:92px;border-radius:22px;font-weight:600;flex-direction:column;transition:height .22s ease,border-radius .22s ease,background .15s ease,border-color .15s ease,color .15s ease,transform .15s ease;}
/* 主按钮形态：capsule 默认三段式胶囊；compact 常态仅圆环+百分比，悬停展开箭头 */
#enh-nav-main-btn[data-mode="compact"]{height:44px;width:44px;border-radius:12px;}
#enh-nav-container:hover #enh-nav-main-btn[data-mode="compact"],
#enh-nav-container.enh-nav-open #enh-nav-main-btn[data-mode="compact"],
#enh-nav-main-btn[data-mode="compact"]:focus-within{height:92px;width:44px;border-radius:22px;}
/* 胶囊三段：箭头绝对定位于上、下两端，中段留给进度圆环（compact 用 opacity 过渡避免 display 瞬切） */
#enh-nav-scroll-arrow{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:10px 0;pointer-events:none;z-index:2;opacity:1;transition:opacity .16s ease;}
#enh-nav-main-btn[data-mode="compact"] #enh-nav-scroll-arrow{opacity:0;}
#enh-nav-container:hover #enh-nav-main-btn[data-mode="compact"] #enh-nav-scroll-arrow,
#enh-nav-container.enh-nav-open #enh-nav-main-btn[data-mode="compact"] #enh-nav-scroll-arrow,
#enh-nav-main-btn[data-mode="compact"]:focus-within #enh-nav-scroll-arrow,
#enh-nav-main-btn[data-mode="compact"].no-progress #enh-nav-scroll-arrow{opacity:1;}
#enh-nav-scroll-arrow svg{display:block;width:16px;height:8px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;opacity:.72;transition:opacity .15s ease,transform .15s ease;}
/* emoji 箭头风格（默认关）：隐藏双箭头 SVG、显示单个 emoji，居中于按钮 */
#enh-nav-emoji-arrow{display:none;line-height:1;font-size:18px;}
#enh-nav-main-btn[data-emoji="1"] #enh-nav-scroll-arrow svg{display:none;}
#enh-nav-main-btn[data-emoji="1"] #enh-nav-emoji-arrow{display:block;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);}
#enh-nav-main-btn[data-emoji="1"].no-progress #enh-nav-emoji-arrow{font-size:24px;}
/* 进度圆环居中，百分比置于圆环中心 */
#enh-nav-progress-circle{position:absolute;top:50%;left:50%;width:40px;height:40px;transform:translate(-50%,-50%) rotate(-90deg);pointer-events:none;}
#enh-nav-progress-circle-bar{stroke:var(--enh-nav-theme);stroke-width:2.4;stroke-linecap:round;fill:transparent;transition:stroke-dashoffset .1s linear;}
.enh-nav-progress-track{fill:none;stroke:var(--enh-nav-track,rgba(255,255,255,.14));stroke-width:2.4;}
/* 新回复提示：未贴底时胶囊呼吸光圈 + ▼ 强调；贴底自动消除
   动画改用 ::after 圆环的 transform/opacity（仅合成层，不触发重绘）：此前 keyframes 直接动画 box-shadow
   在软件渲染/低端 GPU 上会持续整屏重绘，徽标常驻期间 GPU 进程空转占用可观 */
@keyframes enhNewPulse{0%{transform:scale(.92);opacity:.75;}70%{transform:scale(1.3);opacity:0;}100%{transform:scale(1.3);opacity:0;}}
#enh-nav-main-btn.enh-has-new{border-color:var(--enh-nav-theme);}
#enh-nav-main-btn.enh-has-new::after{content:'';position:absolute;inset:-3px;border-radius:inherit;border:2px solid var(--enh-nav-theme);pointer-events:none;animation:enhNewPulse 1.5s ease-out infinite;will-change:transform,opacity;}
#enh-nav-main-btn.enh-has-new #enh-nav-scroll-arrow svg.zone-down{opacity:1;transform:scale(1.15);}
@media (prefers-reduced-motion:reduce){#enh-nav-main-btn.enh-has-new::after{animation:none;display:none;}}
/* 不可用/置灰（「跳到我的上一问」无匹配时） */
.enh-nav-btn.enh-nav-disabled{opacity:.35;}
#enh-nav-prev-user-btn svg,#enh-nav-copy-md-btn svg,#enh-nav-settings-btn svg,#enh-nav-section-btn svg,#enh-nav-autoscroll-btn svg{display:block;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}
/* 自由拖拽：位置编辑模式光标 + 拖拽中冻结过渡防抖动 */
#enh-nav-container.enh-nav-free{width:44px;}
#enh-nav-container.enh-nav-drag-edit #enh-nav-main-btn{cursor:move;}
#enh-nav-container.enh-nav-dragging{pointer-events:auto;}
#enh-nav-container.enh-nav-dragging,#enh-nav-container.enh-nav-dragging *{transition:none!important;user-select:none!important;}
#enh-nav-snap-guide{position:fixed;inset:0;pointer-events:none;z-index:2147483645;opacity:0;transition:opacity .1s ease;}
#enh-nav-snap-guide.visible{opacity:1;}
#enh-nav-snap-guide.snap-x::before{content:"";position:absolute;top:0;bottom:0;left:var(--snap-x,0);width:1px;background:var(--enh-nav-theme);box-shadow:0 0 8px color-mix(in srgb,var(--enh-nav-theme) 70%,transparent);}
#enh-nav-snap-guide.snap-y::after{content:"";position:absolute;left:0;right:0;top:var(--snap-y,0);height:1px;background:var(--enh-nav-theme);box-shadow:0 0 8px color-mix(in srgb,var(--enh-nav-theme) 70%,transparent);}
@media (prefers-reduced-motion:reduce){#enh-nav-snap-guide{transition:none;}}
/* 位置选择器第 4 格：自定义拖放（四角小点） */
.enh-nav-pos-option[data-pos="free"] .enh-nav-pos-screen i:nth-child(1){top:3px;right:2px;}
.enh-nav-pos-option[data-pos="free"] .enh-nav-pos-screen i:nth-child(2){top:3px;left:2px;right:auto;}
.enh-nav-pos-option[data-pos="free"] .enh-nav-pos-screen i:nth-child(3){bottom:3px;right:2px;}
.enh-nav-pos-option[data-pos="free"] .enh-nav-pos-screen i:nth-child(4){bottom:3px;left:2px;right:auto;}
/* 章节树：逐组折叠 chevron + 子项引导线 */
#enh-nav-section-list li{position:relative;padding-right:28px;}
/* 对话分割行：上边线分隔 + 小号字 + 👤 图标 */
#enh-nav-section-list li[data-kind="user"]{border-top:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));margin-top:3px;font-size:12px;opacity:.92;}
#enh-nav-section-list li[data-kind="code"],#enh-nav-section-list li[data-kind="table"]{font-size:13px;}
#enh-nav-section-list li:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:-2px;border-radius:6px;}
#enh-nav-section-list li[data-child="1"]::before{content:'';position:absolute;left:calc((var(--level) - 2)*14px + 10px);top:0;bottom:0;width:1px;background:var(--enh-nav-divider,rgba(127,127,127,.35));border-radius:0;opacity:.32;pointer-events:none;}
#enh-nav-section-list li[data-has-children]{padding-left:calc(24px + (var(--level) - 1)*14px);}
.enh-nav-branch{position:absolute;left:calc((var(--level) - 1)*14px + 2px);top:50%;transform:translateY(-50%);width:16px;height:16px;padding:0;border:none;background:transparent;color:var(--enh-nav-subtle,rgba(255,255,255,.6));cursor:pointer;display:flex;align-items:center;justify-content:center;border-radius:4px;}
.enh-nav-branch svg{width:10px;height:10px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s;}
.enh-nav-branch.collapsed svg{transform:rotate(-90deg);}
.enh-nav-branch:hover{background:var(--enh-nav-chip,rgba(127,127,127,.15));color:var(--enh-nav-fg,#fff);}
/* 星标：悬停出现，已标星常亮并置顶分组 */
.enh-nav-star{position:absolute;right:5px;top:50%;transform:translateY(-50%);width:20px;height:20px;padding:0;border:none;background:transparent;color:var(--enh-nav-subtle,rgba(255,255,255,.5));cursor:pointer;border-radius:5px;display:none;align-items:center;justify-content:center;}
#enh-nav-section-list li:hover>.enh-nav-star,#enh-nav-section-list li:focus-within>.enh-nav-star{display:flex;}
.enh-nav-star.starred{display:flex;color:#f5a623;}
.enh-nav-star svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.enh-nav-star.starred svg{fill:#f5a623;stroke:#f5a623;}
.enh-nav-star:hover{background:var(--enh-nav-chip,rgba(127,127,127,.15));color:var(--enh-nav-fg,#fff);}
.enh-nav-star.starred:hover{color:#f5a623;background:var(--enh-nav-chip,rgba(127,127,127,.15));}
#enh-nav-section-list li.enh-nav-star-divider{display:flex;align-items:center;gap:6px;padding:4px 6px;margin:4px 0 2px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));font-size:11px;font-weight:400;border-radius:0;cursor:default;pointer-events:none;white-space:nowrap;overflow:visible;}
#enh-nav-section-list li.enh-nav-star-divider::before,#enh-nav-section-list li.enh-nav-star-divider::after{content:'';flex:1;height:1px;background:var(--enh-nav-divider,rgba(127,127,127,.35));}
/* 代码块/表格锚点：图标 + 悬停复制（表格复制为 TSV） */
.enh-nav-item-ico{display:inline-block;vertical-align:-3px;width:15px;height:15px;margin-right:5px;flex:none;fill:none;stroke:var(--enh-nav-subtle,rgba(255,255,255,.6));stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.enh-nav-copycode{position:absolute;right:27px;top:50%;transform:translateY(-50%);width:20px;height:20px;padding:0;border:none;background:transparent;color:var(--enh-nav-subtle,rgba(255,255,255,.5));cursor:pointer;border-radius:5px;display:none;align-items:center;justify-content:center;}
#enh-nav-section-list li:hover>.enh-nav-copycode,#enh-nav-section-list li:focus-within>.enh-nav-copycode{display:flex;}
/* 有占比徽章的代码/表格行悬停出现复制按钮时隐藏徽章，避免 ::after 与按钮重叠；用户行无星标，复制按钮贴齐右缘 */
#enh-nav-section-list li[data-share][data-kind="code"]:hover::after,
#enh-nav-section-list li[data-share][data-kind="code"]:focus-within::after,
#enh-nav-section-list li[data-share][data-kind="table"]:hover::after,
#enh-nav-section-list li[data-share][data-kind="table"]:focus-within::after{opacity:0;}
#enh-nav-section-list li[data-kind="user"]>.enh-nav-copycode{right:6px;}
.enh-nav-copycode svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.enh-nav-copycode:hover{background:var(--enh-nav-chip,rgba(127,127,127,.15));color:var(--enh-nav-fg,#fff);}
#enh-nav-main-btn.no-progress #enh-nav-progress-circle{display:none;}
#enh-nav-progress-text{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:10px;font-weight:700;line-height:1;letter-spacing:-.2px;color:var(--enh-nav-btn-fg,var(--enh-nav-fg,#fff));font-family:var(--enh-nav-font)!important;font-variant-emoji:text;font-variant-numeric:tabular-nums;pointer-events:none;z-index:2;}
#enh-nav-main-btn.no-progress #enh-nav-progress-text{display:none;}
/* 悬停上半区/下半区强调对应箭头，另一半淡出；边框染主题色 */
#enh-nav-main-btn.zone-up,#enh-nav-main-btn.zone-down{border-color:var(--enh-nav-theme);}
#enh-nav-main-btn.zone-up #enh-nav-scroll-arrow svg.zone-up,#enh-nav-main-btn.zone-down #enh-nav-scroll-arrow svg.zone-down{opacity:1;transform:scale(1.12);}
#enh-nav-main-btn.zone-up #enh-nav-scroll-arrow svg.zone-down,#enh-nav-main-btn.zone-down #enh-nav-scroll-arrow svg.zone-up{opacity:.18;}
/* 边界禁用态：已贴顶 ▲ 淡出、已贴底 ▼ 淡出；悬停对应分区呈禁止光标 */
#enh-nav-main-btn[data-at-top="true"] #enh-nav-scroll-arrow svg.zone-up{opacity:.26;}
#enh-nav-main-btn[data-at-bottom="true"] #enh-nav-scroll-arrow svg.zone-down{opacity:.26;}
#enh-nav-main-btn[data-at-top="true"].zone-up,#enh-nav-main-btn[data-at-bottom="true"].zone-down{cursor:not-allowed;}
/* 关闭进度指示时：双箭头放大，不显示百分比/圆环 */
#enh-nav-main-btn.no-progress #enh-nav-scroll-arrow svg{width:22px;height:11px;opacity:.75;}
/* compact 静止态仅 44px 高（border-box 站内再扣 2px 边框），默认 10px 上下 padding 会让双箭头间距归零，收紧到 6px */
#enh-nav-main-btn[data-mode="compact"].no-progress:not([data-emoji="1"]) #enh-nav-scroll-arrow{padding:6px 0;}
#enh-nav-main-btn.no-progress.zone-up #enh-nav-scroll-arrow svg.zone-up,
#enh-nav-main-btn.no-progress.zone-down #enh-nav-scroll-arrow svg.zone-down{opacity:1;transform:scale(1.1);}
/* 去掉 scale()：缩放会让展开动画期间的命中区域收缩，指针跨过去时 hover 链断开 */
#enh-nav-menu{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px;margin-bottom:8px;background:var(--enh-nav-surface,#2c2c2e);border:1px solid var(--enh-nav-border,rgba(255,255,255,.15));border-radius:14px;box-shadow:var(--enh-nav-shadow-btn,0 1px 3px rgba(0,0,0,.2));transition:opacity .25s cubic-bezier(.4,0,.2,1),transform .25s cubic-bezier(.4,0,.2,1);transform-origin:bottom center;transform:translateY(8px);opacity:0;pointer-events:none;}
/* 透明桥接区：填补菜单与主按钮之间的 8px 间隙（含右中/右上位置的绝对定位布局） */
#enh-nav-menu::before,#enh-nav-menu::after{content:'';position:absolute;left:0;right:0;height:8px;}
#enh-nav-menu::before{top:-8px;}
#enh-nav-menu::after{bottom:-8px;}
#enh-nav-container:hover #enh-nav-menu,#enh-nav-container.enh-nav-open #enh-nav-menu,#enh-nav-menu:hover{transform:translateY(0);opacity:1;pointer-events:auto;}
.enh-nav-menu-btn{width:38px;height:38px;font-size:18px;margin-top:0;background:transparent;border-color:transparent;box-shadow:none;}
.enh-nav-menu-btn:hover{background:var(--enh-nav-surface-hover,rgba(255,255,255,.1));}
.enh-nav-menu-btn.active{background:var(--enh-nav-chip-strong,rgba(255,255,255,.16));color:var(--enh-nav-btn-fg,var(--enh-nav-fg,#fff));box-shadow:inset 0 0 0 1px var(--enh-nav-theme);}
.enh-nav-panel{position:fixed;right:78px;bottom:15px;width:278px;box-sizing:border-box;background:var(--enh-nav-panel,#1e1e1e);color:var(--enh-nav-fg,#fff);border:var(--enh-nav-panel-border,1px solid var(--enh-nav-border,rgba(255,255,255,.15)));border-radius:14px;padding:14px;box-shadow:var(--enh-nav-rim,inset 0 1px 0 rgba(255,255,255,.10)),var(--enh-nav-shadow-float,0 20px 48px rgba(0,0,0,.48));opacity:0;transform:translateX(16px) scale(.97);transform-origin:right center;transition:opacity .25s ease,transform .25s ease,visibility 0s linear .25s;pointer-events:none;visibility:hidden;z-index:2147483645;backdrop-filter:blur(8px);font-size:13.5px;color-scheme:var(--enh-nav-scheme,dark);}
/* 展开态显式 visibility:visible：容器 .hidden（visibility:hidden）时已打开的面板仍可见；过渡沿用 base 与 visible 各自的 visibility 延时（淡出结束才隐藏） */
.enh-nav-panel.visible{opacity:1;transform:translateX(0) scale(1);pointer-events:auto;visibility:visible;transition:opacity .25s ease,transform .25s ease,visibility 0s linear 0s;}
.enh-nav-panel h3{margin:0 0 10px;padding-bottom:9px;font-size:15px;font-weight:600;border-bottom:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));}
.enh-nav-panel .close-btn{position:absolute;top:12px;right:12px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;background:transparent;border:none;color:var(--enh-nav-subtle,rgba(255,255,255,.6));border-radius:7px;transition:background .15s,color .15s;font-family:var(--enh-nav-font);}
.enh-nav-panel .close-btn:hover{background:var(--enh-nav-surface-hover,rgba(255,255,255,.1));color:var(--enh-nav-fg,#fff);}
.enh-nav-panel .close-btn svg,#enh-debug-close svg,#enh-nav-collapse-toggle svg,#enh-nav-group-toggle svg,#enh-nav-section-pin svg{width:14px;height:14px;display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s ease;}
#enh-nav-section-pin svg{width:15px;height:15px;stroke-width:1.8;}
.enh-nav-setting-row{padding:7px 0;border-bottom:none;}
.enh-nav-setting-row label{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;width:100%;}
.enh-nav-setting-row strong{font-size:13px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
/* lazyTop 覆盖态「自动」复位小按钮：用户显式开/关或自动侦测启用时显示，点一下清自动标记并回到平台默认 */
.enh-nav-lazy-wrap{display:inline-flex;align-items:center;gap:8px;flex:none;}
.enh-nav-mini-btn{display:inline-flex;align-items:center;justify-content:center;height:22px;padding:0 8px;border-radius:999px;font-family:var(--enh-nav-font);font-size:11px;line-height:1;cursor:pointer;color:var(--enh-nav-fg,#fff);background:var(--enh-nav-chip,rgba(255,255,255,.08));border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));transition:background .15s ease,border-color .15s ease;}
.enh-nav-mini-btn:hover{background:var(--enh-nav-active-soft,rgba(0,122,255,.16));border-color:var(--enh-nav-theme);}
.enh-nav-mini-btn:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:2px;}
/* 快捷键组键位速查：弱化小字，随修饰键切换联动 */
.enh-nav-setting-hint{font-size:11px;line-height:1.7;color:var(--enh-nav-subtle,rgba(255,255,255,.6));padding:4px 0 2px;}
.enh-nav-setting-group{margin-top:10px;padding:2px 10px;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:10px;}
.enh-nav-setting-group .enh-nav-setting-row{padding:6px 0;}
/* 扁平变体（调试面板快捷键组）：去卡片框套框，仅留极淡顶部分割线 */
.enh-nav-setting-group-flat{margin-top:8px;padding:8px 0 0;background:transparent;border:none;border-top:1px solid var(--enh-nav-divider,rgba(255,255,255,.08));border-radius:0;}
/* 禁用联动置灰（快捷键关闭 → 修饰键行/速查行） */
.enh-row-dimmed{opacity:.4;pointer-events:none;}
.enh-nav-group-title{padding:8px 0 2px;font-size:12px;font-weight:600;letter-spacing:.02em;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
/* 高对比度开关：不依赖宿主页 / 浏览器原生 checkbox 渲染 */
/* 设置/侦测两面板共用的表单控件样式：:is() 合并双前缀（debug 分支特异性抬高一档，本表内无同特异性竞争规则） */
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]{-webkit-appearance:none;appearance:none;width:32px;height:18px;border-radius:9px;margin:0;padding:0;flex:none;position:relative;cursor:pointer;background:rgba(142,142,147,.45);border:1px solid rgba(142,142,147,.35);transition:background .18s ease,border-color .18s ease;accent-color:var(--enh-nav-theme)!important;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]::after{content:'';position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.4);transition:transform .18s cubic-bezier(.34,1.4,.64,1),width .12s ease;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]:checked{background:var(--enh-nav-theme);border-color:var(--enh-nav-theme);}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]:checked::after{transform:translateX(14px);}
/* 按压时圆点横向轻拉伸（触感反馈）；已选中态同步回缩位移，保持右缘仍在轨道内 */
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]:active::after{width:16px;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]:checked:active::after{transform:translateX(10px);}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=checkbox]:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:2px;}
/* 数字框（目录对话分割上限）与其他表单控件同款：隐藏原生步进箭头，聚焦主题色描边 */
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=number]{-webkit-appearance:textfield;appearance:textfield;width:80px;height:28px;box-sizing:border-box;padding:0 8px;border-radius:8px;font-family:var(--enh-nav-font);font-size:13px;color:var(--enh-nav-fg,#fff);background:var(--enh-nav-select,var(--enh-nav-chip,rgba(255,255,255,.1)));border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));outline:none;text-align:right;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=number]:focus-visible{border-color:var(--enh-nav-theme);outline:2px solid var(--enh-nav-theme);outline-offset:1px;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=number]::-webkit-inner-spin-button,:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=color]{-webkit-appearance:none;appearance:none;width:38px;height:26px;box-sizing:border-box;padding:2px!important;background:var(--enh-nav-chip,rgba(255,255,255,.06))!important;border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25))!important;border-radius:8px!important;cursor:pointer;}
/* 自定义滑轨：左右两侧分别显示已激活/未激活 */
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:18px;margin-top:6px;padding:0;background:transparent!important;cursor:pointer;accent-color:var(--enh-nav-theme)!important;}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to right,var(--enh-nav-theme) 0,var(--enh-nav-theme) var(--enh-nav-range-progress,50%),var(--enh-nav-chip-strong,rgba(255,255,255,.18)) var(--enh-nav-range-progress,50%),var(--enh-nav-chip-strong,rgba(255,255,255,.18)) 100%);}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-5px;border-radius:50%;background:#fff;border:2px solid var(--enh-nav-theme);box-shadow:0 1px 3px rgba(0,0,0,.35);}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:var(--enh-nav-chip-strong,rgba(255,255,255,.18));}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]::-moz-range-progress{height:6px;border-radius:3px;background:var(--enh-nav-theme);}
:is(#enh-nav-container .enh-nav-panel,#enh-debug-panel) input[type=range]::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff;border:2px solid var(--enh-nav-theme);}
/* 自绘下拉样式见 .enh-dd-btn，原生 select 仅作隐藏数据源 */
/* 调试面板（640px 宽）：下拉统一固定宽度，左缘一条直线；设置面板窄栏仍用 max-width 自适应 */
/* ==== 自绘下拉：原生 select 作隐藏数据源，弹出列表为纯 DOM ==== */
.enh-dd-hidden{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;appearance:none!important;-webkit-appearance:none!important;}
.enh-dd-btn{display:inline-flex;align-items:center;justify-content:space-between;gap:6px;box-sizing:border-box;height:28px;padding:0 9px;border-radius:8px;font-size:13px;cursor:pointer;user-select:none;text-decoration:none!important;font-family:var(--enh-nav-font);color:var(--enh-nav-fg,#fff)!important;background-color:var(--enh-nav-select,var(--enh-nav-chip,rgba(255,255,255,.1)))!important;border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25))!important;}
.enh-dd-btn .enh-dd-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.enh-dd-btn:hover{border-color:var(--enh-nav-theme)!important;}
.enh-dd-btn .enh-dd-arrow{width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;flex:none;opacity:.85;}
#enh-debug-panel .enh-nav-setting-row .enh-dd-btn{width:170px;flex:none;}
#enh-nav-container .enh-nav-panel .enh-dd-btn{max-width:170px;}
#enh-dd-popup{position:fixed;display:none;flex-direction:column;padding:4px;border-radius:10px;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;color-scheme:dark;background:var(--enh-nav-panel,#1e1e1e);border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));box-shadow:0 12px 32px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.08);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font-family:var(--enh-nav-font);}
.enh-dd-opt{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;padding:7px 10px;border:none;border-radius:7px;background:transparent;color:var(--enh-nav-fg,#fff);font-size:13px;line-height:1.35;cursor:pointer;text-align:left;text-decoration:none!important;font-family:var(--enh-nav-font);white-space:nowrap;}
.enh-dd-opt:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.12))!important;}
.enh-dd-opt.sel{background:var(--enh-nav-active-soft,rgba(10,132,255,.22))!important;color:var(--enh-nav-fg,#fff);}
.enh-dd-opt.sel::after{content:'✓';font-size:11px;flex:none;}
.enh-dd-opt:disabled{opacity:.4;cursor:not-allowed;}
/* 主题颜色：原生色块包进圆角描边胶囊（基础样式在上方与设置面板共用规则里，含 !important） */
#enh-debug-panel input[type=color]::-webkit-color-swatch-wrapper{padding:0;}
#enh-debug-panel input[type=color]::-webkit-color-swatch{border:none;border-radius:5px;}
/* 设置面板底部的“高级设置”入口按钮 */
.enh-nav-advanced-entry{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;margin-top:12px;padding:9px 10px;box-sizing:border-box;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:10px;color:var(--enh-nav-fg,#fff);font-family:var(--enh-nav-font);font-size:13px;text-align:left;cursor:pointer;transition:background .15s ease,border-color .15s ease;}
.enh-nav-advanced-entry:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.14));border-color:var(--enh-nav-theme);}
.enh-nav-advanced-meta{display:flex;align-items:center;gap:6px;flex:none;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
.enh-nav-kbd{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:11px;line-height:1.4;padding:1px 5px;border-radius:5px;background:var(--enh-nav-chip-strong,rgba(255,255,255,.14));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.16));color:var(--enh-nav-fg,#fff);}
.enh-nav-advanced-chevron{font-size:16px;line-height:1;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
/* 按钮位置选择器 */
.enh-nav-setting-row-stack{display:block;}
.enh-nav-row-label{display:block;font-size:13px;margin-bottom:8px;}
.enh-nav-pos-picker{display:flex;gap:8px;}
/* 颜色选择器：色块 + Hex 色值并排，避免纯色空框被误认成开关 */
.enh-nav-color-wrap{display:inline-flex;align-items:center;gap:7px;}
.enh-nav-color-wrap input[type=color]{width:34px;height:22px;padding:0;border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));border-radius:6px;background:transparent;cursor:pointer;}
.enh-nav-color-wrap code{font-size:12px;color:var(--enh-nav-fg,#fff);font-family:ui-monospace,Consolas,monospace;}
.enh-nav-pos-option{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:7px;padding:7px 4px;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:9px;color:var(--enh-nav-fg,#fff);font-family:var(--enh-nav-font);font-size:12.5px;cursor:pointer;transition:background .15s,border-color .15s,color .15s;}
.enh-nav-pos-option:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));}
.enh-nav-pos-option.active{border-color:var(--enh-nav-theme);color:var(--enh-nav-fg,#fff);background:var(--enh-nav-active-soft,rgba(10,132,255,.22));box-shadow:inset 0 0 0 1px var(--enh-nav-theme);}
.enh-nav-pos-screen{position:relative;width:18px;height:26px;flex:none;border:1.5px solid currentColor;border-radius:4px;opacity:.85;}
.enh-nav-pos-screen i{position:absolute;right:2px;width:5px;height:5px;border-radius:1.5px;background:currentColor;}
.enh-nav-pos-option[data-pos="top-right"] .enh-nav-pos-screen i{top:3px;}
.enh-nav-pos-option[data-pos="middle-right"] .enh-nav-pos-screen i{top:50%;transform:translateY(-50%);}
.enh-nav-pos-option[data-pos="bottom-right"] .enh-nav-pos-screen i{bottom:3px;}
/* 设置面板：固定头（标题+tab+高级入口）+ 内部滚动页（对齐 debug 面板结构）；
   max-height 另由 JS applySettingsPanelSizing 写 inline !important 兜底（站点 zoom/扩展覆盖防不住） */
#enh-nav-settings-panel{display:flex;flex-direction:column;max-height:calc(100vh - 120px);overflow:hidden;}
/* 设置面板标题的底边线由 tab 行接管，避免双线 */
#enh-nav-settings-panel h3{border-bottom:none;padding-bottom:0;margin-bottom:6px;}
/* Segmented Control：浅槽底 + 浮起滑块（取代旧底边线 Tab） */
.enh-nav-panel-tabs{display:flex;gap:2px;margin:0 0 10px;padding:3px;background:var(--enh-nav-chip,rgba(127,127,127,.12));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.08));border-radius:10px;}
.enh-nav-panel-tab{flex:1;background:transparent;border:none;border-radius:7px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));padding:5px 0;font-size:12.5px;font-weight:500;cursor:pointer;font-family:var(--enh-nav-font);transition:background .18s ease,color .18s ease,box-shadow .18s ease;}
.enh-nav-panel-tab:hover{color:var(--enh-nav-fg,#fff);}
.enh-nav-panel-tab.active{color:var(--enh-nav-fg,#fff);background:var(--enh-nav-chip-strong,rgba(255,255,255,.16));box-shadow:0 1px 2px rgba(0,0,0,.18);}
.enh-nav-setpage{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;}
.enh-nav-setpage[hidden]{display:none;}
#enh-nav-section-panel{width:320px;height:min(500px,70vh);display:flex;flex-direction:column;}
#enh-nav-section-panel h3{padding-right:78px;}
/* 列表级折叠 + 分组一键折叠：共用按钮基底（仅定位/伸缩差异），svg 规则并入上方共享列表 */
#enh-nav-collapse-toggle,#enh-nav-group-toggle{width:26px;height:26px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;background:transparent;border:none;color:var(--enh-nav-subtle,rgba(255,255,255,.6));border-radius:7px;user-select:none;transition:background .15s,color .15s;}
#enh-nav-collapse-toggle{position:absolute;top:12px;right:44px;}
#enh-nav-group-toggle{flex:none;}
#enh-nav-collapse-toggle:hover,#enh-nav-group-toggle:hover{background:var(--enh-nav-surface-hover,rgba(255,255,255,.1));color:var(--enh-nav-fg,#fff);}
#enh-nav-collapse-toggle.collapsed svg,#enh-nav-group-toggle.expanded svg{transform:rotate(180deg);}
/* 章节占比徽章：右缘小胶囊（::after + data-share，不污染 textContent）；普通行靠右 8px，悬停淡出让位给星标/复制按钮 */
#enh-nav-section-list li[data-share]::after{content:attr(data-share);position:absolute;right:8px;top:50%;transform:translateY(-50%);font-size:10px;line-height:1.5;color:var(--enh-nav-subtle,rgba(255,255,255,.6));background:var(--enh-nav-chip,rgba(127,127,127,.15));padding:1px 5px;border-radius:6px;pointer-events:none;transition:opacity .15s ease;}
#enh-nav-section-list li[data-share]{padding-right:46px;}
/* 已标星行：金星常驻占右缘 5–25px，占比徽章右移到 28px 避让（不随悬停淡出） */
#enh-nav-section-list li[data-share][data-starred="1"]::after{right:28px;}
#enh-nav-section-list li[data-share][data-starred="1"]{padding-right:54px;}
/* 普通行悬停/聚焦时占比淡出；触屏无 hover，保持旧位置保证可点 */
@media (hover:hover){
  #enh-nav-section-list li[data-share]:not([data-starred="1"]):hover::after,
  #enh-nav-section-list li[data-share]:not([data-starred="1"]):focus-within::after{opacity:0;}
}
@media (hover:none){
  #enh-nav-section-list li[data-share]:not([data-starred="1"])::after{right:26px;}
  #enh-nav-section-list li[data-share]:not([data-starred="1"]){padding-right:48px;}
}
.enh-nav-section-tools{display:flex;align-items:center;gap:6px;margin:0 0 8px;flex:none;}
#enh-nav-section-search{flex:1;min-width:0;height:30px;box-sizing:border-box;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:7px;padding:0 9px;font-size:12.5px;color:var(--enh-nav-fg,#fff);outline:none;font-family:var(--enh-nav-font);}
#enh-nav-section-search:focus{border-color:var(--enh-nav-theme);}
#enh-nav-section-search::placeholder{color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
#enh-nav-section-pin{width:30px;height:30px;box-sizing:border-box;flex:none;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:7px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));transition:background .15s,color .15s,border-color .15s;}
#enh-nav-section-pin:hover{color:var(--enh-nav-fg,#fff);background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));}
#enh-nav-section-pin.active{color:var(--enh-nav-theme);border-color:var(--enh-nav-theme);background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));}
#enh-nav-group-toggle{flex:none;width:30px;height:30px;box-sizing:border-box;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:7px;}
#enh-nav-group-toggle:hover{color:var(--enh-nav-fg,#fff);background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));}
#enh-nav-section-panel ul{list-style:none;margin:0;padding:0;flex:1;overflow-y:auto;overflow-x:hidden;}
#enh-nav-section-panel li{--level:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:7px 10px;padding-left:calc(10px + (var(--level) - 1)*14px);cursor:pointer;border-radius:8px;font-size:14px;margin-bottom:1px;color:var(--enh-nav-fg,#fff);transition:background .15s,box-shadow .15s;}
#enh-nav-section-panel li[data-level="1"]{font-weight:600;}
#enh-nav-section-panel li[data-level="2"]{font-weight:500;}
#enh-nav-section-panel li:hover{background:var(--enh-nav-surface-hover,rgba(255,255,255,.08));}
#enh-nav-section-panel li.active-section{background:var(--enh-nav-active-soft,rgba(10,132,255,.22));box-shadow:inset 3px 0 0 var(--enh-nav-theme);font-weight:600;}
#enh-nav-section-panel li[data-i18n-key="noHeadings"],#enh-nav-section-panel li.enh-nav-section-empty{text-align:center;padding:26px 10px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));white-space:normal;cursor:default;}
#enh-nav-section-panel li[data-kind="heading"]>span{font-size:11px;opacity:.6;margin-left:6px;}
#enh-nav-section-panel li.enh-nav-load-more{text-align:center;color:var(--enh-nav-theme,#3a9cfc);font-size:12px;font-weight:500;padding:8px 10px;}
/* 五枚悬浮药丸公共底座：固定定位 + 面板底色 + 隐藏/显示过渡只在此处维护，各自规则仅写差异项（不用 backdrop-filter：常驻 fixed 叠层在低端 GPU 上滚动合成太贵） */
#enh-nav-toast,#enh-nav-truetop-status,#enh-nav-ring-hud,#enh-nav-tooltip,#enh-nav-undo-bar{position:fixed;background:var(--enh-nav-panel,#1e1e1e);color:var(--enh-nav-fg,#fff);border:1px solid var(--enh-nav-border,rgba(255,255,255,.15));z-index:2147483647;pointer-events:none;opacity:0;font-family:var(--enh-nav-font);box-shadow:var(--enh-nav-shadow-float,0 8px 28px rgba(0,0,0,.35));}
#enh-nav-toast{left:50%;bottom:70px;transform:translate(-50%,8px) scale(.96);padding:9px 16px;border-radius:999px;font-size:12.5px;max-width:72vw;transition:opacity .22s ease,transform .26s ease;}
#enh-nav-truetop-status{left:50%;bottom:112px;transform:translate(-50%,6px) scale(.97);padding:7px 14px;border-radius:999px;font-size:12px;max-width:72vw;transition:opacity .2s ease,transform .2s ease;}
#enh-nav-ring-hud{left:0;top:0;transform:translateY(-50%) scale(.96);padding:5px 11px;border-radius:999px;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap;transition:opacity .16s ease,transform .16s ease;}
#enh-nav-tooltip{left:0;top:0;transform:translateY(-50%) translateX(4px);max-width:240px;padding:6px 10px;border-radius:9px;font-size:12px;line-height:1.45;white-space:pre-line;text-align:left;transition:opacity .14s ease,transform .14s ease;}
#enh-nav-undo-bar{left:50%;bottom:24px;transform:translate(-50%,8px);display:flex;align-items:center;gap:8px;padding:6px 8px 6px 14px;border-radius:999px;font-size:12px;max-width:80vw;transition:opacity .22s ease,transform .22s ease;}
#enh-nav-toast.visible{opacity:1;transform:translate(-50%,0) scale(1);}
#enh-nav-truetop-status.visible{opacity:1;transform:translate(-50%,0) scale(1);}
#enh-nav-truetop-status.enh-export-cancellable{pointer-events:auto;cursor:pointer;}
#enh-nav-truetop-status.enh-export-cancellable:hover{border-color:var(--enh-nav-theme);}
#enh-nav-truetop-status.enh-export-cancellable:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:2px;}
#enh-nav-truetop-status .enh-export-cancel-hint{margin-left:8px;padding-left:8px;border-left:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));opacity:.72;font-size:11px;}
#enh-nav-ring-hud.visible{opacity:1;transform:translateY(-50%) scale(1);}
#enh-nav-tooltip.visible{opacity:1;transform:translateY(-50%) translateX(0);}
#enh-nav-undo-bar.visible{opacity:1;transform:translate(-50%,0);pointer-events:auto;}
#enh-nav-undo-btn{appearance:none;-webkit-appearance:none;border:1px solid var(--enh-nav-theme);background:var(--enh-nav-active-soft,rgba(10,132,255,.22));color:var(--enh-nav-fg,#fff);border-radius:999px;padding:3px 11px;font-size:12px;line-height:1.5;cursor:pointer;font-family:var(--enh-nav-font);}
#enh-nav-undo-btn:hover,#enh-nav-undo-btn:focus-visible{background:var(--enh-nav-theme);color:var(--enh-nav-accent-fg,#fff);outline:none;}
@media (prefers-reduced-motion:reduce){#enh-nav-ring-hud,#enh-nav-undo-bar,#enh-nav-snap-guide,#enh-nav-tooltip{transition:none;}}
.enh-nav-reset-btn{background:transparent;color:var(--enh-nav-fg,#fff);border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));border-radius:8px;padding:6px 11px;font-size:13px;cursor:pointer;font-family:var(--enh-nav-font);}
/* 防止宿主样式给按钮加下划线 */
#enh-nav-container button,.enh-nav-panel button,#enh-debug-panel button,.katex-copy-btn{text-decoration:none!important;}
.enh-nav-reset-btn:disabled{opacity:.4;cursor:not-allowed;}
.enh-nav-reset-btn:disabled:hover{border-color:var(--enh-nav-divider-strong,rgba(255,255,255,.25));color:var(--enh-nav-fg,#fff);}
.enh-accent-btn:disabled{background:var(--enh-nav-chip-strong,rgba(255,255,255,.12))!important;color:var(--enh-nav-subtle,rgba(255,255,255,.6))!important;}
/* 重置按钮的武装（二次确认）态 */
.enh-nav-arming{background:rgba(229,72,77,.18)!important;border-color:#e5484d!important;}
.enh-nav-reset-btn:hover{border-color:var(--enh-nav-theme);color:var(--enh-nav-theme);}
.enh-nav-danger-btn{color:#e5484d!important;border-color:rgba(229,72,77,.5)!important;}
.enh-nav-danger-btn:hover{background:rgba(229,72,77,.12);border-color:#ff5f57!important;color:#ff5f57!important;}
.enh-inline-btn{padding:4px 9px;font-size:12px;white-space:nowrap;}
.enh-accent-btn{background:var(--enh-nav-theme)!important;color:var(--enh-nav-accent-fg,#fff)!important;border-color:transparent!important;}
.speed-container{display:flex;flex-direction:column;margin-top:5px;}
#enh-nav-speed-value{color:var(--enh-nav-subtle,rgba(255,255,255,.6));font-size:13px;}
/* 按钮位置 */
#enh-nav-container.enh-nav-pos-bottom-right{right:15px;bottom:15px;top:auto;transform:none;}
#enh-nav-container.enh-nav-pos-top-right{right:15px;top:15px;bottom:auto;transform:none;}
#enh-nav-container.enh-nav-pos-middle-right{right:15px;top:50%;bottom:auto;transform:translateY(-50%);}
#enh-nav-container.enh-nav-pos-top-right #enh-nav-menu,#enh-nav-container.enh-nav-pos-middle-right #enh-nav-menu{margin-bottom:0;margin-top:8px;}
#enh-nav-container.enh-nav-pos-top-right #enh-nav-main-btn,#enh-nav-container.enh-nav-pos-middle-right #enh-nav-main-btn{order:-1;}
#enh-nav-container.enh-nav-pos-middle-right #enh-nav-menu{position:absolute;top:calc(100% + 8px);left:50%;margin:0;transform:translateX(-50%) translateY(-8px);transform-origin:top center;}
#enh-nav-container.enh-nav-pos-middle-right:hover #enh-nav-menu,#enh-nav-container.enh-nav-pos-middle-right.enh-nav-open #enh-nav-menu,#enh-nav-container.enh-nav-pos-middle-right #enh-nav-menu:hover{transform:translateX(-50%) translateY(0);}
#enh-nav-container.enh-nav-pos-bottom-right .enh-nav-panel{right:78px;bottom:15px;top:auto;}
#enh-nav-container.enh-nav-pos-top-right .enh-nav-panel{right:78px;top:15px;bottom:auto;}
/* middle-right 容器带 translateY(-50%)，会成为 fixed 子元素的包含块：面板 right 是相对容器右缘（距视口 15px）计算，补偿为 63px 才等价于其它档位的距视口 78px，窄屏也不再左溢出 */
#enh-nav-container.enh-nav-pos-middle-right .enh-nav-panel{right:63px;top:50%;bottom:auto;transform:translateX(16px) translateY(-50%) scale(.97);}
#enh-nav-container.enh-nav-pos-middle-right .enh-nav-panel.visible{transform:translateX(0) translateY(-50%) scale(1);}
#enh-nav-hover-area.enh-nav-pos-bottom-right{right:0;bottom:0;top:auto;}
#enh-nav-hover-area.enh-nav-pos-top-right{right:0;top:0;bottom:auto;}
#enh-nav-hover-area.enh-nav-pos-middle-right{right:0;top:50%;bottom:auto;transform:translateY(-50%);}
/* KaTeX 复制按钮 */
.enh-katex-pos{position:relative!important;}
.katex-copy-btn{position:absolute;top:2px;right:2px;display:flex;align-items:center;justify-content:center;min-width:22px;height:22px;box-sizing:border-box;padding:0 5px;background:rgba(58,58,62,.88);color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:999px;font-size:11px;line-height:1;cursor:pointer;opacity:0;transition:opacity .2s,background .2s,color .2s;z-index:10;font-family:var(--enh-nav-font);}
.katex-copy-btn svg{display:block;width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}
.katex-display:hover>.katex-copy-btn,.ds-markdown-math:hover>.katex-copy-btn,.katex:hover>.katex-copy-btn,.math-inline:hover>.katex-copy-btn,.math-block:hover>.katex-copy-btn,ms-katex:hover>.katex-copy-btn{opacity:1;}
/* 短行内公式上浮复制按钮，避免右上角按钮盖住公式本体 */
.katex>.katex-copy-btn,.math-inline>.katex-copy-btn,ms-katex.enh-katex-inline>.katex-copy-btn{top:auto;bottom:100%;right:0;transform:translateY(2px);}
.katex-copy-btn.copied{background:var(--enh-nav-theme);border-color:transparent;}
@media (hover:none){.katex-copy-btn{opacity:.85;}}
/* 调试面板 */
#enh-debug-panel{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) scale(.97);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s ease,transform .2s ease,visibility 0s linear .2s;width:640px;max-width:calc(100vw - 32px);max-height:82vh;overflow:hidden;background:var(--enh-debug-bg,#111);border:var(--enh-nav-panel-border,1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25)));border-radius:14px;z-index:2147483647;color:var(--enh-debug-text,#fff);font-family:var(--enh-nav-font);display:flex;flex-direction:column;box-shadow:var(--enh-nav-shadow-float,0 20px 48px rgba(0,0,0,.48)),inset 0 0 0 1px rgba(255,255,255,.08);backdrop-filter:blur(8px);color-scheme:var(--enh-nav-scheme,dark);}
#enh-debug-panel.visible{opacity:1;visibility:visible;pointer-events:auto;transform:translate(-50%,-50%) scale(1);transition:opacity .18s ease,transform .2s ease,visibility 0s linear 0s;}
#enh-debug-panel code,#enh-debug-panel input[type=text],.enh-debug-tag,.enh-debug-id,.enh-debug-class{font-family:ui-monospace,Consolas,Menlo,monospace;}
.enh-debug-header{padding:13px 16px;border-bottom:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));display:flex;justify-content:space-between;align-items:center;}
.enh-debug-header strong{font-size:15px;font-weight:600;}
#enh-debug-close{width:30px;height:30px;background:transparent;border-color:transparent;box-shadow:none;border-radius:7px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
#enh-debug-close:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));border-color:transparent;color:var(--enh-debug-text,#fff);}
.enh-debug-tabs{display:flex;border-bottom:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));}
.enh-debug-tab{flex:1;background:transparent;border:none;border-bottom:2px solid transparent;color:var(--enh-nav-subtle,rgba(255,255,255,.6));padding:10px 0;font-size:14px;cursor:pointer;font-family:inherit;}
.enh-debug-tab.active{color:var(--enh-nav-fg,#fff);border-bottom-color:var(--enh-nav-theme);}
.enh-debug-custom{padding:12px 16px;border-bottom:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));}
/* 高度防御：矮视口下避免侦测块挤出 82vh 面板 */
#enh-debug-custom-section{max-height:46vh;min-height:0;overflow-y:auto;flex:0 1 auto;}
.enh-debug-current-row{display:flex;align-items:center;gap:8px;margin-bottom:9px;font-size:13px;}
.enh-debug-label{color:var(--enh-nav-code-cyan,#8be9fd);flex:none;}
.enh-debug-current-row code{flex:1;min-width:0;color:var(--enh-nav-code-green,#50fa7b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;cursor:pointer;}
/* AI 回复标记折叠块：默认收起，summary 作小标题（▸/▾ 指示展开态） */
.enh-debug-fold{margin:2px 0 9px;}
.enh-debug-fold>summary{cursor:pointer;font-size:12px;color:var(--enh-nav-code-cyan,#8be9fd);list-style:none;padding:4px 0;user-select:none;}
.enh-debug-fold>summary:hover{color:var(--enh-debug-text,#fff);}
.enh-debug-fold>summary:focus-visible{outline:2px solid var(--enh-nav-theme);outline-offset:2px;border-radius:4px;}
.enh-debug-fold>summary::-webkit-details-marker{display:none;}
.enh-debug-fold>summary::before{content:'▸';display:inline-block;margin-right:6px;font-size:10px;transition:transform .15s;}
.enh-debug-fold[open]>summary::before{transform:rotate(90deg);}
.enh-debug-fold[open]>summary{margin-bottom:9px;}
/* 侦测状态块：平台/容器/标题/用户消息 一眼核对加强侦测是否命中 */
.enh-dev-status{display:flex;flex-direction:column;gap:1px;margin:0 0 8px;padding:5px 10px;background:var(--enh-nav-chip,rgba(255,255,255,.06));border:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));border-radius:8px;}
.enh-dev-status-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:11.5px;line-height:1.4;}
.enh-dev-status-row span{flex:none;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
.enh-dev-status-row code{font-family:ui-monospace,Consolas,Menlo,monospace;color:var(--enh-debug-text,#fff);word-break:break-all;text-align:right;}
.enh-debug-selector-row{display:flex;gap:6px;}
/* 容器组 4 按钮、消息组 3 按钮统一最小宽度 */
.enh-debug-selector-row button{flex:none;min-width:52px;text-align:center;}
.enh-debug-selector-row input{flex:1;min-width:0;background:var(--enh-nav-chip,rgba(255,255,255,.1));color:var(--enh-debug-text,#fff);border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));border-radius:8px;padding:6px 9px;font-size:13px;outline:none;}
.enh-debug-selector-row input:focus{border-color:var(--enh-nav-theme);}
.enh-debug-selector-row button.picking{background:var(--enh-nav-theme)!important;color:var(--enh-nav-accent-fg,#fff)!important;border-color:var(--enh-nav-theme)!important;}
html.enh-nav-picking,html.enh-nav-picking *{cursor:crosshair!important;}
html.enh-nav-picking #enh-nav-container,html.enh-nav-picking #enh-nav-container *,
html.enh-nav-picking #enh-debug-panel,html.enh-nav-picking #enh-debug-panel *{cursor:default!important;}
/* 推荐码芯片：只回填输入框不直接生效 */
.enh-debug-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:7px 0 10px;}
.enh-debug-chips-label{font-size:11px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));flex:none;}
.enh-debug-chip{font-size:11px;line-height:1.4;padding:2px 9px;border-radius:10px;border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));background:transparent;color:var(--enh-debug-text,#fff);cursor:pointer;}
.enh-debug-chip:hover:not(:disabled){background:var(--enh-nav-chip,rgba(255,255,255,.1));}
.enh-debug-chip:disabled{opacity:.4;cursor:not-allowed;}
/* Tab1 detect 与 Tab2 advanced 内容区统一高度，切 Tab 时外框/底栏不跳变；矮视口让位于 82vh */
#enh-debug-list{flex:1;min-height:0;overflow-y:auto;padding:6px 10px;}
/* Tab1 候选列表区块小标题 */
.enh-debug-subtitle{padding:7px 10px 2px;font-size:12px;font-weight:600;color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
.enh-debug-subtitle code{font-weight:400;color:var(--enh-nav-theme);}
.enh-debug-item{display:flex;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px solid var(--enh-nav-divider,rgba(255,255,255,.12));cursor:pointer;font-size:13px;transition:background .15s;}
.enh-debug-idx{flex:none;min-width:26px;font-size:11.5px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));font-variant-numeric:tabular-nums;text-align:right;font-family:ui-monospace,Consolas,Menlo,monospace;}
.enh-debug-item:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.12));}
.enh-debug-info{flex:1;min-width:0;overflow:hidden;line-height:1.45;}
.enh-debug-tag{color:var(--enh-nav-code-pink,#ff79c6);font-weight:600;margin-right:6px;}
.enh-debug-id{color:var(--enh-nav-code-green,#50fa7b);margin-right:6px;}
.enh-debug-class{color:var(--enh-nav-code-cyan,#8be9fd);word-break:break-all;}
.enh-debug-meta{font-size:12px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));margin-top:2px;}
/* 当前生效容器：整行亮色竖线 + 「生效中」徽章（替代可点的 [使用]，消除状态歧义） */
.enh-debug-item.current-item{box-shadow:inset 3px 0 0 var(--enh-nav-theme);}
.enh-debug-active-badge{flex:none;font-size:11px;line-height:1.4;color:var(--enh-nav-theme);background:var(--enh-nav-active-soft,rgba(10,132,255,.22));border:1px solid var(--enh-nav-theme);border-radius:6px;padding:3px 8px;white-space:nowrap;user-select:none;}
.enh-debug-actions{display:flex;gap:5px;flex:none;}
.enh-debug-actions button{background:var(--enh-nav-chip-strong,rgba(255,255,255,.12));border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));color:var(--enh-debug-text,#fff);padding:4px 9px;cursor:pointer;border-radius:6px;font-size:12px;}
.enh-debug-actions button:hover{background:var(--enh-nav-theme);color:var(--enh-nav-accent-fg,#fff);}
.enh-debug-empty{padding:24px;text-align:center;color:var(--enh-nav-subtle,rgba(255,255,255,.6));font-size:14px;}
.enh-debug-hotkeys{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:8px 16px;font-size:12px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));line-height:1.5;border-top:1px solid var(--enh-nav-divider,rgba(255,255,255,.15));}
.enh-hk-item{display:inline-flex;align-items:center;gap:4px;}
.enh-debug-hotkeys.enh-hotkeys-disabled .enh-hk-item{display:none;}
#enh-hotkey-off{color:var(--enh-nav-subtle,rgba(255,255,255,.6));}
.enh-debug-advanced{flex:1;min-height:0;overflow-y:auto;padding:6px 16px 14px;display:none;}
.enh-debug-actions-row{display:flex;gap:8px;margin-top:14px;}
.enh-debug-actions-row .enh-nav-reset-btn{flex:1;}
/* 重置按钮缩小右移 + 淡红描边，与导出/导入分离，防误触（二次确认仍在） */
.enh-debug-actions-row #enh-nav-reset-settings{flex:0 0 auto;}
/* 导入配置弹窗：内置 textarea 取代 window.prompt，长 JSON 不被单行输入截断 */
#enh-nav-import-modal{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);}
#enh-nav-import-modal.visible{display:flex;}
/* 系统要求降低透明度时：面板/弹层直接关闭毛玻璃，用底色保证可读性 */
@media (prefers-reduced-transparency: reduce){.enh-nav-panel,#enh-dd-popup,#enh-debug-panel,.enh-nav-import-box,#enh-nav-import-modal{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}}
.enh-nav-import-box{width:min(560px,calc(100vw - 32px));max-height:80vh;display:flex;flex-direction:column;gap:10px;padding:14px 16px;box-sizing:border-box;background:var(--enh-debug-bg,#111);border:var(--enh-nav-panel-border,1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25)));border-radius:14px;color:var(--enh-debug-text,#fff);font-family:var(--enh-nav-font);box-shadow:var(--enh-nav-shadow-float,0 8px 28px rgba(0,0,0,.5)),inset 0 0 0 1px rgba(255,255,255,.08);backdrop-filter:blur(8px);color-scheme:var(--enh-nav-scheme,dark);}
.enh-nav-import-head{display:flex;justify-content:space-between;align-items:center;}
.enh-nav-import-head strong{font-size:15px;font-weight:600;}
.enh-nav-import-x{width:30px;height:30px;display:flex;align-items:center;justify-content:center;background:transparent;border:none;border-radius:7px;color:var(--enh-nav-subtle,rgba(255,255,255,.6));cursor:pointer;}
.enh-nav-import-x:hover{background:var(--enh-nav-chip-strong,rgba(255,255,255,.15));color:var(--enh-debug-text,#fff);}
.enh-nav-import-x svg{width:18px;height:18px;display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;}
.enh-nav-import-text{width:100%;box-sizing:border-box;min-height:190px;max-height:50vh;resize:vertical;padding:10px 12px;border-radius:10px;border:1px solid var(--enh-nav-divider-strong,rgba(255,255,255,.25));background:var(--enh-nav-chip,rgba(255,255,255,.06));color:var(--enh-debug-text,#fff);font-family:ui-monospace,Consolas,Menlo,monospace;font-size:12.5px;line-height:1.5;outline:none;}
.enh-nav-import-text:focus{border-color:var(--enh-nav-theme);}
.enh-nav-import-err{min-height:16px;font-size:12px;color:var(--enh-nav-danger,#ff6b6b);}
.enh-nav-import-actions{display:flex;justify-content:flex-end;gap:8px;}
.enh-debug-highlight-overlay{position:fixed;box-sizing:border-box;border:2px solid var(--enh-nav-theme);background:rgba(127,127,127,.08);z-index:2147483646;pointer-events:none;border-radius:4px;transition:all .15s;}
/* 滚动条美化 */
.enh-nav-scroll{scrollbar-width:thin;scrollbar-color:var(--enh-nav-scrollbar,rgba(255,255,255,.3)) transparent;}
.enh-nav-scroll::-webkit-scrollbar{width:6px;}
.enh-nav-scroll::-webkit-scrollbar-track{background:transparent;}
.enh-nav-scroll::-webkit-scrollbar-thumb{background:var(--enh-nav-scrollbar,rgba(255,255,255,.3));border-radius:999px;min-height:32px;}
.enh-nav-scroll::-webkit-scrollbar-thumb:hover{background:var(--enh-nav-theme);}
/* 响应式 */
@media (max-width:520px){
  #enh-nav-section-panel{width:min(320px,calc(100vw - 105px));height:auto;max-height:65vh;}
  #enh-nav-settings-panel{width:min(278px,calc(100vw - 92px));}
  .enh-nav-panel{max-width:calc(100vw - 92px);}
  #enh-nav-hover-area{width:72px;height:72px;}
  .enh-nav-pos-picker{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
  .enh-debug-selector-row{flex-wrap:wrap;}
  .enh-debug-selector-row input{flex:1 1 100%;}
}
@media (hover:none),(pointer:coarse){
  #enh-nav-menu{opacity:1;pointer-events:auto;transform:none;}
  #enh-nav-container.enh-nav-pos-middle-right #enh-nav-menu{transform:translateX(-50%);}
  /* 触屏无 hover：未标星行的星标/复制按钮必须常驻可点，并让占比徽章让位 */
  .enh-nav-star,.enh-nav-copycode{display:flex;}
  #enh-nav-section-list li[data-share]::after{display:none;}
  #enh-nav-section-list li[data-share]{padding-right:54px;}
}
@media (prefers-reduced-motion:reduce){#enh-nav-container,#enh-nav-container *,.enh-nav-panel,.enh-nav-panel *,#enh-debug-panel,#enh-debug-panel *{transition:none!important;}}
`);
}

/* ============================================================================
   11. UI CREATION
   ============================================================================ */
function createUI(){
    const position=sanitizeButtonPosition(STATE.settings.buttonPosition);
    STATE.settings.buttonPosition=position;
    const positionClass='enh-nav-pos-'+position;
    const container=document.createElement('div');
    container.id='enh-nav-container';
    container.classList.add(STATE.settings.alwaysShowButtons?'always-visible':'hidden');
    let hoverArea=document.getElementById('enh-nav-hover-area');
    if(!hoverArea){ hoverArea=document.createElement('div'); hoverArea.id='enh-nav-hover-area'; document.body.appendChild(hoverArea); }
    /* hoverArea 定位类归 applyButtonPosition（createUI 后必调）；显隐归 applyAlwaysShowButtons（下方 append 后调用，
       它按 id 取容器 —— 调早了容器还不在 DOM 会空跑） */
    /* r=18, stroke=2.4，贴合 40×40 viewBox */
    const progressRadius=18, progressCircumference=2*Math.PI*progressRadius;
    const uiHTML=
        '<div id="enh-nav-menu">'+
        '<button id="enh-nav-settings-btn" class="enh-nav-btn enh-nav-menu-btn" title="Settings" data-i18n-prop="title" data-i18n-key="settings"></button>'+
        '<button id="enh-nav-section-btn" class="enh-nav-btn enh-nav-menu-btn" title="Section Nav" data-i18n-prop="title" data-i18n-key="sectionNav"></button>'+
        '<button id="enh-nav-autoscroll-btn" class="enh-nav-btn enh-nav-menu-btn" title="Auto-Scroll" data-i18n-prop="title" data-i18n-key="autoScroll"></button>'+
        '<button id="enh-nav-prev-user-btn" class="enh-nav-btn enh-nav-menu-btn" title="Jump to my last question" data-i18n-prop="title" data-i18n-key="prevUser">'+
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5V8.5M12 8.5l-3 3M12 8.5l3 3"/><path d="M5 4.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6.5L8 19.5v-4H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"/></svg></button>'+
        '<button id="enh-nav-copy-md-btn" class="enh-nav-btn enh-nav-menu-btn" title="Download Markdown" data-i18n-prop="title" data-i18n-key="copyMd">'+
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M12 14l-3.5-3.5M12 14l3.5-3.5M5 18h14"/></svg></button>'+
        '</div>'+
        '<button id="enh-nav-main-btn" class="enh-nav-btn" title="Scroll to Bottom" data-mode="capsule" data-at-top="false" data-at-bottom="false">'+
        '<span id="enh-nav-scroll-arrow" aria-hidden="true">'+
        '<svg class="zone-up" viewBox="0 0 24 12" focusable="false"><path d="M4 9L12 3L20 9"/></svg>'+
        '<svg class="zone-down" viewBox="0 0 24 12" focusable="false"><path d="M4 3L12 9L20 3"/></svg>'+
        '<span id="enh-nav-emoji-arrow" aria-hidden="true"></span>'+
        '</span><svg id="enh-nav-progress-circle" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">'+
        '<circle class="enh-nav-progress-track" r="'+progressRadius+'" cx="20" cy="20"></circle>'+
        '<circle id="enh-nav-progress-circle-bar" r="'+progressRadius+'" cx="20" cy="20" stroke-dasharray="'+progressCircumference+'" stroke-dashoffset="'+progressCircumference+'"></circle>'+
        '</svg><span id="enh-nav-progress-text">0%</span></button>'+
        '<div id="enh-nav-settings-panel" class="enh-nav-panel enh-nav-scroll '+positionClass+'">'+
        '<button type="button" class="close-btn" title="Close" data-i18n-key="close" data-i18n-prop="title,aria-label" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3 data-i18n-key="settingsTitle"></h3>'+
        /* tab 分门别类：常规 / 按钮（对齐 debug 面板的 enh-debug-tabs 模式），切页由 bindSettingsTabs 驱动 */
        '<div class="enh-nav-panel-tabs" role="tablist">'+
        '<button type="button" id="enh-nav-settab-general" class="enh-nav-panel-tab active" data-i18n-key="setTabGeneral" role="tab" aria-selected="true"></button>'+
        '<button type="button" id="enh-nav-settab-buttons" class="enh-nav-panel-tab" data-i18n-key="setTabButtons" role="tab" aria-selected="false"></button>'+
        '</div>'+
        '<div class="enh-nav-setpage enh-nav-scroll" id="enh-nav-setpage-general">'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="language"></span><select id="enh-nav-lang-select"><option value="en">English</option><option value="zh">中文</option></select></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="scrollSpeed"></span><span id="enh-nav-speed-value"></span></label>'+
        '<div class="speed-container"><input type="range" id="enh-nav-scroll-speed" min="1" max="10" step="1"></div></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="userTocMax"></span><input type="number" id="enh-nav-user-toc-max" min="20" max="500" step="10" style="width:80px"></label></div>'+
        '<div class="enh-nav-setting-group">'+
        '<div class="enh-nav-group-title" data-i18n-key="behaviorSettings"></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="restoreScrollPos"></span><input type="checkbox" role="switch" id="enh-nav-toggle-restore-pos"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="lazyTopLabel"></span><span class="enh-nav-lazy-wrap"><button type="button" id="enh-nav-lazy-top-auto" class="enh-nav-mini-btn"></button><input type="checkbox" role="switch" id="enh-nav-toggle-lazy-top"></span></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="newContentAlert"></span><input type="checkbox" role="switch" id="enh-nav-toggle-new-badge"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="wheelProxy"></span><input type="checkbox" role="switch" id="enh-nav-toggle-wheel-proxy"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="scrollKeyForward"></span><input type="checkbox" role="switch" id="enh-nav-toggle-scroll-keys"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="perSiteConfig"></span><input type="checkbox" role="switch" id="enh-nav-toggle-per-site"></label></div>'+
        '</div>'+
        '</div>'+
        '<div class="enh-nav-setpage enh-nav-scroll" id="enh-nav-setpage-buttons" hidden>'+
        '<div class="enh-nav-setting-group">'+
        '<div class="enh-nav-group-title" data-i18n-key="showHideButtons"></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="showAutoScrollButton"></span><input type="checkbox" role="switch" id="enh-nav-toggle-autoscroll"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="showSectionNavButton"></span><input type="checkbox" role="switch" id="enh-nav-toggle-section"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="showProgressIndicator"></span><input type="checkbox" role="switch" id="enh-nav-toggle-progress"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="alwaysShowButtons"></span><input type="checkbox" role="switch" id="enh-nav-toggle-always-show"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="showPrevUserButton"></span><input type="checkbox" role="switch" id="enh-nav-toggle-prev-user"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="showCopyMdButton"></span><input type="checkbox" role="switch" id="enh-nav-toggle-copy-md"></label></div>'+
        '<div class="enh-nav-setting-row"><label><span data-i18n-key="emojiArrowLabel"></span><input type="checkbox" role="switch" id="enh-nav-toggle-emoji-arrow"></label></div>'+
        '</div>'+
        '</div>'+
        '<button type="button" id="enh-nav-open-advanced" class="enh-nav-advanced-entry">'+
        '<span class="enh-nav-advanced-label" data-i18n-key="advancedEntry"></span>'+
        '<span class="enh-nav-advanced-meta"><kbd class="enh-nav-kbd" id="enh-nav-advanced-kbd">Alt+M</kbd><span class="enh-nav-advanced-chevron" aria-hidden="true">›</span></span>'+
        '</button>'+
        '</div>'+
        '<div id="enh-nav-section-panel" class="enh-nav-panel '+positionClass+'">'+
        '<button type="button" class="close-btn" title="Close" data-i18n-key="close" data-i18n-prop="title,aria-label" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'+
        '<button type="button" id="enh-nav-collapse-toggle" title="Collapse all" aria-label="Collapse all"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'+
        '<h3 data-i18n-key="navTitle"></h3>'+
        '<div class="enh-nav-section-tools">'+
        '<input type="text" id="enh-nav-section-search" placeholder="Filter sections…" data-i18n-prop="placeholder" data-i18n-key="filterSections" spellcheck="false">'+
        '<button type="button" id="enh-nav-section-pin" class="active" title="Pin panel" aria-label="Pin panel" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 5 4 3v1.5H6V12l4-3-1-5z"/><path d="M12 13.5V21"/></svg></button>'+
        '<button type="button" id="enh-nav-group-toggle" title="Collapse all groups" aria-label="Collapse all groups"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7l6 6 6-6M6 12l6 6 6-6"/></svg></button>'+
        '</div>'+
        '<ul id="enh-nav-section-list" class="enh-nav-scroll"></ul></div>';
    setSafeHTML(container,uiHTML);
    document.body.appendChild(container);
    applyAlwaysShowButtons(STATE.settings.alwaysShowButtons);
    /* 进度参数用 inline !important，防止站点全局规则覆盖；常量只在建 UI 时写一次 */
    const bar=document.getElementById('enh-nav-progress-circle-bar');
    if(bar){
        bar.style.setProperty('stroke-dasharray',String(progressCircumference),'important');
        bar.style.setProperty('stroke-width','2.4','important');
        bar.style.setProperty('stroke-linecap','round','important');
        bar.style.setProperty('fill','transparent','important');
        const track=bar.previousElementSibling;
        if(track&&track.classList&&track.classList.contains('enh-nav-progress-track')){
            track.style.setProperty('fill','none','important');
            track.style.setProperty('stroke-width','2.4','important');
        }
    }
    document.getElementById('enh-nav-autoscroll-btn').style.display=STATE.settings.showAutoScrollBtn?'flex':'none';
    document.getElementById('enh-nav-section-btn').style.display=STATE.settings.showSectionNavBtn?'flex':'none';
    const prevUserBtn=document.getElementById('enh-nav-prev-user-btn');
    if(prevUserBtn)prevUserBtn.style.display=STATE.settings.showPrevUserBtn?'flex':'none';
    const copyMdBtn=document.getElementById('enh-nav-copy-md-btn');
    if(copyMdBtn)copyMdBtn.style.display=STATE.settings.showCopyMdBtn?'flex':'none';
    /* 面板刚建好：inline color-scheme 立即对齐当前主题（init 时 applyTheme 先于 createUI 执行） */
    syncPanelsColorScheme();
    applySettingsPanelSizing();
    updateIcons();
    /* 新 DOM 的初始文本/属性回到了默认值：复位滚动热路径的写入缓存，下一次 updateScrollState 必然整轮刷新 */
    STATE.lastUiPercent=-1; STATE.lastAtTop=null; STATE.lastAtBottom=null; STATE.lastHasNew=null; STATE.lastNoProg=null;
    STATE.uiRefs=null;
}

/* ============================================================================
   12. SCROLL EVENTS & POSITION MEMORY
   ============================================================================ */
function bindScrollEvents(){
    const c=STATE.scrollContainer;
    if(!c||STATE.scrollBoundElement===c)return;
    if(STATE.scrollBoundElement){
        STATE.scrollBoundElement.removeEventListener('scroll',scheduleScrollUpdate);
        STATE.scrollBoundElement.removeEventListener('wheel',stopAutoScrollOnUserInput);
        STATE.scrollBoundElement.removeEventListener('touchstart',stopAutoScrollOnUserInput);
        STATE.scrollBoundElement.removeEventListener('pointerdown',stopAutoScrollOnUserInput);
        if(STATE.scrollTargetWasWindow)window.removeEventListener('scroll',scheduleScrollUpdate);
    }
    const docEl=document.scrollingElement||document.documentElement;
    const useWindow=(c===docEl||c===document.documentElement||c===document.body);
    (useWindow?window:c).addEventListener('scroll',scheduleScrollUpdate,{passive:true});
    c.addEventListener('wheel',stopAutoScrollOnUserInput,{passive:true});
    c.addEventListener('touchstart',stopAutoScrollOnUserInput,{passive:true});
    c.addEventListener('pointerdown',stopAutoScrollOnUserInput,{passive:true});
    STATE.scrollBoundElement=c; STATE.scrollTargetWasWindow=useWindow;
    /* 容器尺寸变化也驱动 rAF 刷新 */
    if(STATE.containerRO){ STATE.containerRO.disconnect(); STATE.containerRO=null; }
    if(typeof ResizeObserver!=='undefined'){
        STATE.containerRO=new ResizeObserver(()=>scheduleScrollUpdate());
        STATE.containerRO.observe(c);
    }
}
function scheduleScrollUpdate(){
    if(STATE.scrollUpdateScheduled)return;
    STATE.scrollUpdateScheduled=true;
    requestAnimationFrame(()=>{ STATE.scrollUpdateScheduled=false; STATE.lastScrollActivityTs=performance.now(); updateScrollState(); scheduleAnchorSample(240,'scroll'); });
}
function readJsonMap(key){ try{ const v=JSON.parse(GM_getValue(key,'{}')); return v&&typeof v==='object'&&!Array.isArray(v)?v:{}; }catch(e){ return {}; } }
function saveLruMap(key,map,max,tsOf){
    try{
        const keys=Object.keys(map);
        if(keys.length>max){
            keys.sort((a,b)=>(tsOf(map[a])||0)-(tsOf(map[b])||0));
            keys.slice(0,keys.length-max).forEach(k=>delete map[k]);
        }
        GM_setValue(key,JSON.stringify(map));
    }catch(e){}
}
/* 阅读位置 map 会话内缓存：saveScrollPosition 每 2s 一次，避免反复 GM_getValue+JSON.parse；
   写入直接改缓存对象并整表落盘（saveLruMap 的容量淘汰也作用于同一对象），缓存始终与存储一致 */
function readPosMap(){
    if(!STATE.posMapCache)STATE.posMapCache=readJsonMap(POS_KEY);
    return STATE.posMapCache;
}
function writePosRecord(href,top,ts){
    try{
        const map=readPosMap(); map[href]={top,ts};
        saveLruMap(POS_KEY,map,POS_MAX,o=>o&&o.ts||0);
    }catch(e){}
}
/* 尾沿落盘定时器：滚动帧只更新 posScrollActivityTs 且仅在无定时器时挂一次，避免每帧 clearTimeout/setTimeout；
   定时器到点若仍在滚动则按剩余空闲时间续挂，停滚满 600ms 才真正写盘 */
function posSaveTick(){
    STATE.posSaveTimer=null;
    const idle=Date.now()-(STATE.posScrollActivityTs||0);
    if(idle<POS_SAVE_IDLE_MS){
        STATE.posSaveTimer=setTimeout(posSaveTick,POS_SAVE_IDLE_MS-idle);
        return;
    }
    saveScrollPosition(true);
}
function saveScrollPosition(force){
    if(!STATE.settings.restoreScrollPos||!STATE.scrollContainer||!STATE.scrollContainer.isConnected)return;
    /* 本次 href 尚未完成 restore 评估前禁止落盘，避免初始加载值覆盖已有记录 */
    if(STATE.lastRestoredHref!==location.href)return;
    /* 容器刚切换、还没对新容器做过恢复评估：新容器初始位置（0）不能当成用户当前位置写回 */
    if(STATE.restoredContainer!==STATE.scrollContainer)return;
    const now=Date.now();
    if(now<STATE.suppressSaveUntil)return;
    if(!force){
        /* 写盘节流：首次滚动立即写一条建立记录；之后连续滚动改为停滚 600ms 后尾沿写一次，
           持续滚动超过 5s 仍未停时兜底写一次；页面隐藏/卸载仍由 pagehide/visibilitychange 强制 flush */
        STATE.posScrollActivityTs=now;
        if(STATE.lastPosSaveTs&&now-STATE.lastPosSaveTs<POS_SAVE_MAX_GAP_MS){
            if(!STATE.posSaveTimer)STATE.posSaveTimer=setTimeout(posSaveTick,POS_SAVE_IDLE_MS);
            return;
        }
    }
    if(STATE.posSaveTimer){ clearTimeout(STATE.posSaveTimer); STATE.posSaveTimer=null; }
    const c=STATE.scrollContainer, b=getScrollBounds(c);
    /* 归一化为「距视觉顶部的偏移」保存，兼容 column-reverse 容器 */
    const top=Math.round(c.scrollTop-b.minTop);
    if(!Number.isFinite(top)||top<0)return;
    STATE.lastPosSaveTs=now;
    writePosRecord(location.href,top,now);
}
/* 路由切换前补存旧页阅读位置；旧位置距顶 <50px 或容器已断连时不写 */
function savePositionBeforeRouteChange(oldHref){
    if(!oldHref||oldHref===location.href)return;
    if(!STATE.settings.restoreScrollPos||!STATE.scrollContainer||!STATE.scrollContainer.isConnected)return;
    if(Date.now()<STATE.suppressSaveUntil)return;
    const c=STATE.scrollContainer, b=getScrollBounds(c);
    const top=Math.round(c.scrollTop-b.minTop);
    if(!Number.isFinite(top)||top<50)return;
    writePosRecord(oldHref,top,Date.now());
}
function restoreScrollPosition(){
    const contNow=STATE.scrollContainer;
    if(!contNow)return;
    const href=location.href;
    /* 同一 href + 同一容器只评估一次；容器更换且用户未交互时允许对新容器重新恢复 */
    if(STATE.lastRestoredHref===href&&STATE.restoredContainer===contNow)return;
    /* 先标记已评估，允许后续保存；恢复开关关闭时也标记 */
    STATE.lastRestoredHref=href;
    STATE.restoredContainer=contNow;
    /* 清理尚未触发的延迟恢复定时器，避免跨会话滚动位置串台 */
    cancelPendingRestore(false);
    if(!STATE.settings.restoreScrollPos)return;
    /* 用户已在本页手动滚动过则不再恢复 */
    if(STATE.userInteractedHref===href)return;
    const rec=readPosMap()[href];
    if(!rec||!(rec.top>50))return;
    const cont=contNow;
    /* 按距视觉顶部偏移还原：target = minTop + rec.top */
    const targetOf=()=>{ const b=getScrollBounds(cont); return b.clampTop(b.minTop+rec.top); };
    const apply=()=>{
        if(!cont.isConnected)return;
        const top=targetOf();
        try{ cont.scrollTo({top,behavior:'instant'}); } /* 宿主全局 scroll-behavior:smooth 时 auto 仍会平滑动画，恢复必须瞬时 */
        catch(e){ try{ cont.scrollTo(0,top); }catch(e2){ cont.scrollTop=top; } }
    };
    STATE.restoreLocked=false; STATE.suppressSaveUntil=Date.now()+3000;
    apply();
    /* 定时器 handle 存 STATE.restoreTimers，用户交互时 cancelPendingRestore 清掉 */
    [900,2400].forEach(delay=>{
        const id=setTimeout(()=>{
            if(STATE.restoreLocked||!cont.isConnected)return;
            const b=getScrollBounds(cont), target=b.clampTop(b.minTop+rec.top);
            if(b.max>0&&Math.abs(cont.scrollTop-target)>120)apply();
        },delay);
        STATE.restoreTimers.push(id);
    });
}
/* 取消尚未触发的延迟位置恢复：用户一旦手动滚动（按钮/wheel/键盘/拖拽），
   永久放弃本次恢复，避免加载早期容器剧变时的「回弹」。lock=true 同时挡住任何漏网的定时器检查 */
function cancelPendingRestore(lock){
    STATE.restoreTimers.forEach(id=>{ try{ clearTimeout(id); }catch(e){} });
    STATE.restoreTimers=[];
    if(lock!==false)STATE.restoreLocked=true;
}
/* 滚动热路径 DOM 引用缓存（createUI 重建 DOM 时清空）：避免每帧多次 getElementById */
function uiEl(id){
    let m=STATE.uiRefs; if(!m)m=STATE.uiRefs=Object.create(null);
    const hit=m[id];
    if(hit&&hit.isConnected)return hit;
    const el=document.getElementById(id);
    m[id]=el||null;
    return el;
}
function updateScrollState(){
    const c=STATE.scrollContainer; if(!c)return;
    const textEl=uiEl('enh-nav-progress-text');
    const circleBar=uiEl('enh-nav-progress-circle-bar');
    const m=getScrollMetrics();
    if(m.nearTop)STATE.lastNearTopTs=performance.now();
    const showProgress=STATE.settings.showProgressIndicator;
    /* 主按钮恒显示上/下双箭头：上半区回顶部、下半区到底部。
       开启进度时箭头下方叠加百分比，关闭进度时箭头放大并隐藏百分比。
       箭头/文本/圆环的显隐全部由 CSS 接管（data-mode 与 .no-progress 规则），JS 只更新内容与状态。 */
    const mainBtn=uiEl('enh-nav-main-btn');
    if(mainBtn){
        /* 边界禁用态：贴顶禁▲，贴底禁▼（capsule 三段式下可见）；值没变就不写属性 */
        const atTop=m.nearTop?'true':'false', atBottom=m.nearBottom?'true':'false';
        if(STATE.lastAtTop!==atTop){ STATE.lastAtTop=atTop; mainBtn.setAttribute('data-at-top',atTop); }
        if(STATE.lastAtBottom!==atBottom){ STATE.lastAtBottom=atBottom; mainBtn.setAttribute('data-at-bottom',atBottom); }
        /* 新回复提示：贴底即消除；未贴底且有新内容时呼吸高亮 */
        if(m.nearBottom)STATE.newContentPending=false;
        const hasNew=!!STATE.settings.showNewContentBadge&&STATE.newContentPending&&!m.nearBottom;
        if(STATE.lastHasNew!==hasNew){ STATE.lastHasNew=hasNew; mainBtn.classList.toggle('enh-has-new',hasNew); }
        /* emoji 箭头：近顶显示向下图标，近底显示向上图标 */
        if(STATE.settings.emojiArrow){
            const emojiEl=uiEl('enh-nav-emoji-arrow');
            const set=(CONFIG.iconSets[STATE.settings.iconSet]||CONFIG.iconSets.minimal);
            if(emojiEl){
                const txt=m.nearTop?(set.scrollBottom||'⬇️'):(set.scrollTop||'⬆️');
                if(emojiEl.textContent!==txt)emojiEl.textContent=txt;
            }
        }
    }
    STATE.wasNearBottom=m.nearBottom;
    /* 百分比文本与进度环只在百分比变化时写 DOM（滚动帧里绝大多数调用值不变） */
    if(STATE.lastUiPercent!==m.percent){
        STATE.lastUiPercent=m.percent;
        if(textEl)textEl.textContent=m.percent+'%';
        if(circleBar){
            /* dasharray/stroke-width/fill 常量已在 createUI 建环时写好，这里只更新 dashoffset */
            const circ=2*Math.PI*circleBar.r.baseVal.value;
            circleBar.style.setProperty('stroke-dashoffset',String(circ-(m.percent/100)*circ),'important');
        }
    }
    if(mainBtn){
        const noProg=!showProgress;
        if(STATE.lastNoProg!==noProg){ STATE.lastNoProg=noProg; mainBtn.classList.toggle('no-progress',noProg); }
    }
    updateMainBtnTitle(m); /* 复用本帧已算好的滚动度量，emojiArrow 开启时不再二次读 scrollHeight/clientHeight */
    updateActiveSectionHighlight();
    saveScrollPosition();
}

/* ============================================================================
   13. SECTION NAV
   ============================================================================ */
/* ---- 章节星标：按 href 分组持久化（GM 专用键，不进导出） ---- */
function readStarMap(){ return readJsonMap(STAR_KEY); }
function saveStarMap(map){ saveLruMap(STAR_KEY,map,STAR_MAX_HREFS,o=>o&&typeof o==='object'&&o.ts||0); }
function hrefStars(){
    /* 缓存：目录每次重建都会调用，避免流式期间反复 GM 读取 + JSON.parse */
    const href=location.href;
    if(STATE.starCache&&STATE.starCache.href===href)return STATE.starCache.set;
    const rec=readStarMap()[href];
    const set=new Set(Array.isArray(rec&&rec.keys)?rec.keys:[]);
    STATE.starCache={href,set};
    return set;
}
function toggleStar(key){
    if(typeof key!=='string'||!key)return;
    const map=readStarMap();
    let rec=map[location.href];
    if(!rec||typeof rec!=='object'||Array.isArray(rec))rec=map[location.href]={ts:Date.now(),keys:[]};
    if(!Array.isArray(rec.keys))rec.keys=[];
    rec.ts=Date.now();
    const i=rec.keys.indexOf(key);
    if(i>=0)rec.keys.splice(i,1); else rec.keys.push(key);
    saveStarMap(map);
    STATE.starCache=null; /* 星标变更后失效缓存 */
}

/* 删除 GM 存储键（无删除权限时退化为写空值） */
function deleteStoreKey(k,emptyVal){
    try{
        if(typeof GM_deleteValue==='function')GM_deleteValue(k);
        else GM_setValue(k,emptyVal==null?'[]':emptyVal);
    }catch(e){}
}
/* 统一清扫策略：空桶/超过 TTL 的桶删除；仍存活的桶超过上限时按最近活动时间淘汰最旧 */
function pruneBucketInfos(infos, now){
    const expired=infos.filter(it=>it.n===0||now-it.last>TOC_TTL_DAYS*86400000);
    const live=infos.filter(it=>!expired.includes(it)).sort((a,b)=>b.last-a.last);
    return expired.concat(live.slice(TOC_MAX_BUCKETS));
}
/* 清扫过期的星标、阅读位置和目录桶记录 */
function sweepStaleStoreRecords(){
    const now=Date.now();
    /* 损坏记录按 ts=0 处理，按过期清除 */
    try{
        const map=readPosMap(); const keys=Object.keys(map); const n=keys.length;
        keys.forEach(k=>{ if(now-((map[k]&&map[k].ts)||0)>POS_TTL_DAYS*86400000)delete map[k]; });
        if(Object.keys(map).length!==n)GM_setValue(POS_KEY,JSON.stringify(map));
    }catch(e){}
    try{
        const map=readStarMap(); const keys=Object.keys(map); const n=keys.length;
        keys.forEach(k=>{ if(now-((map[k]&&map[k].ts)||0)>STAR_TTL_DAYS*86400000)delete map[k]; });
        if(Object.keys(map).length!==n)GM_setValue(STAR_KEY,JSON.stringify(map));
    }catch(e){}
    /* 提问缓存桶清扫：与目录桶同 TTL/上限；桶数量不多，启动时直接解析一次即可 */
    try{
        const pkeys=GM_listValues().filter(k=>k.startsWith('promptStore_'));
        if(pkeys.length){
            const infos=pkeys.map(k=>{
                let arr=[]; try{ arr=JSON.parse(GM_getValue(k,'[]'))||[]; }catch(e){ arr=[]; }
                if(!Array.isArray(arr))arr=[];
                const last=arr.reduce((mx,it)=>Math.max(mx,(it&&typeof it.ts==='number')?it.ts:0),0);
                return {k,n:arr.length,last};
            });
            pruneBucketInfos(infos,now).forEach(it=>deleteStoreKey(it.k,'[]'));
        }
    }catch(e){}
    /* 目录累积桶清扫：空桶/90 天无活动桶删除，超 40 个桶按最近活动时间淘汰最旧。
       优先读 tocMeta 索引；旧版本遗留的桶缺索引时才回退 parse 一次并补写索引 */
    try{
        const keys=GM_listValues().filter(k=>k.startsWith('tocStore_'));
        if(!keys.length)return;
        const meta=readTocMeta();
        let metaDirty=false;
        const bucketOf=k=>k.slice('tocStore_'.length);
        const infos=keys.map(k=>{
            const b=bucketOf(k);
            let rec=meta[b];
            if(!rec||typeof rec!=='object'||typeof rec.n!=='number'||typeof rec.last!=='number'){
                let arr=[]; try{ arr=JSON.parse(GM_getValue(k,'[]'))||[]; }catch(e){ arr=[]; }
                if(!Array.isArray(arr))arr=[];
                const last=arr.reduce((mx,it)=>Math.max(mx,(it&&typeof it.ts==='number')?it.ts:0),0);
                rec={n:arr.length,last};
                meta[b]=rec; metaDirty=true;
            }
            return {k,b,n:rec.n,last:rec.last};
        });
        const drop=pruneBucketInfos(infos,now);
        drop.forEach(it=>{
            delete meta[it.b]; metaDirty=true;
            deleteStoreKey(it.k,'');
        });
        const liveKeys=new Set(keys.map(bucketOf));
        Object.keys(meta).forEach(b=>{ if(!liveKeys.has(b)){ delete meta[b]; metaDirty=true; } });
        if(metaDirty)writeTocMeta(meta);
    }catch(e){}
}
/* ---- 代码块/表格锚点：位置与标题同源（frac），跳转+一键复制 ---- */
function tableToTsv(tbl){
    return Array.from(tbl.rows||[]).map(tr=>Array.from(tr.cells||[]).map(td=>(td.textContent||'').replace(/\s+/g,' ').trim()).join('\t')).join('\n');
}
function collectAnchors(root,cont,total,contTop){
    const out=[];
    if(!cont||!root||!root.querySelectorAll)return out;
    const normTop=normalizedScrollTop(cont);
    const nodes=root.querySelectorAll('pre,table');
    const region=tocRegionSelectors();
    const kindCount={code:0,table:0}; /* 种类计数 */
    /* 代码块/表格全文归一化摘要缓存：元素子树无变更时复用，避免每次目录重建重扫长代码块 textContent；
       失效由 MutationObserver 在命中 pre/table 子树时删除对应条目 */
    const txtCache=STATE.anchorTextCache||(STATE.anchorTextCache=new WeakMap());
    for(const el of nodes){
        if(out.length>=200)break;
        if(el.closest(OWN_UI_SEL))continue;
        /* 公式组件里的 <pre> 是渲染结构（AI Studio ms-katex），不是代码块；隐藏/侧栏中的也不进目录 */
        try{
            if(el.closest(TOC_MATH_SEL+',.katex-mathml,.katex-html,ms-katex'))continue;
            if(el.closest('nav,aside,[role="navigation"],[role="complementary"],[aria-hidden="true"],[hidden],[inert]'))continue;
            if(tocInClosedDetails(el))continue;
        }catch(e){}
        if(tocInExcludedRegion(el,region))continue;
        /* 嵌套去重：pre/table 自身不参与 closest（会匹配到自己），用父链判断 */
        if(el.tagName==='PRE'&&el.parentElement&&el.parentElement.closest&&el.parentElement.closest('pre'))continue;
        if(el.tagName==='TABLE'&&el.parentElement&&el.parentElement.closest&&el.parentElement.closest('table'))continue;
        const r=el.getBoundingClientRect(); if(r.height<8||r.width<8)continue;
        const frac=Math.min(1,Math.max(0,(r.top-contTop+normTop)/total));
        const kind=el.tagName==='PRE'?'code':'table';
        let raw=txtCache.get(el);
        if(raw===undefined){
            let src=el;
            /* 代码块优先取 <code> 正文，跳过 ChatGPT 等平台塞在 <pre> 里的语言栏/复制栏文字 */
            if(kind==='code'){
                try{
                    const codeEl=el.querySelector&&el.querySelector('code');
                    if(codeEl&&(codeEl.textContent||'').trim())src=codeEl;
                }catch(e){}
            }
            raw=tocElementText(src);
            txtCache.set(el,raw);
        }
        const n=++kindCount[kind];
        const label=raw?raw.slice(0,60):(kind==='code'?t('codeBlock'):t('tableBlock'))+' '+n;
        out.push({kind,el,label,frac,order:1e6+out.length,starKey:(kind==='code'?'c:':'t:')+(raw?raw.slice(0,120):String(n))});
    }
    return out;
}
/* 轻量 SVG 图标工厂：直接 createElementNS 建节点，替代目录每行 setSafeHTML→innerHTML 解析（重建大头） */
const SVG_NS='http://www.w3.org/2000/svg';
const SVG_ICON_SHAPES={
    copy:[['rect',{x:'9',y:'9',width:'11',height:'11',rx:'2'}],['path',{d:'M5 15V5a2 2 0 0 1 2-2h10'}]],
    star:[['path',{d:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8-5.3-2.9-5.3 2.9 1.1-5.8L3.5 9.7l5.9-.8z'}]],
    branch:[['path',{d:'M6 9l6 6 6-6'}]]
};
function makeSvgIcon(name){
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    const shapes=SVG_ICON_SHAPES[name];
    if(shapes){
        for(const sh of shapes){
            const node=document.createElementNS(SVG_NS,sh[0]), attrs=sh[1];
            for(const k in attrs)node.setAttribute(k,attrs[k]);
            svg.appendChild(node);
        }
    }
    return svg;
}
/* 只建按钮：点击由 #enh-nav-section-list 的委托监听统一处理（见 bindSectionListDelegation），
   避免每次重建目录都新挂 N 个闭包监听 */
function makeCopyBtn(it){
    const b=document.createElement('button'); b.type='button'; b.className='enh-nav-copycode'; b.title=t('katexCopy');
    b.setAttribute('aria-label',t('katexCopy'));
    b.appendChild(makeSvgIcon('copy'));
    return b;
}
/* 清除目录悬停高亮，避免列表重建或快速划过时残留 */
function clearSectionHoverEl(){
    const el=STATE.sectionHoverEl;
    STATE.sectionHoverEl=null;
    if(el){ try{ el.style.backgroundColor=''; }catch(e){} }
}
function copyAnchorItem(it){
    const text=it.kind==='table'?tableToTsv(it.el):(it.el.textContent||'');
    copyText(text,()=>showToast(t('katexCopied')),()=>showToast(t('katexError')));
}
/* 目录列表事件委托（每份 UI 只绑一次），避免重建时反复绑定监听与按键冲突 */
function bindSectionListDelegation(list){
    if(!list||list.dataset.delegated)return;
    list.dataset.delegated='1';
    const itemOf=e=>{ const li=e.target&&e.target.closest?e.target.closest('li'):null; return (li&&list.contains(li)&&li._it)?li:null; };
    list.addEventListener('click',e=>{
        const moreLi=e.target&&e.target.closest?e.target.closest('li.enh-nav-load-more'):null;
        if(moreLi&&list.contains(moreLi)){
            e.preventDefault(); e.stopPropagation();
            STATE.sectionRenderLimit=(STATE.sectionRenderLimit||SECTION_RENDER_LIMIT)+SECTION_RENDER_LIMIT;
            updateSectionNav(true);
            return;
        }
        const li=itemOf(e); if(!li)return;
        const it=li._it;
        const btn=e.target.closest?e.target.closest('button'):null;
        if(btn&&list.contains(btn)){
            if(btn.classList.contains('enh-nav-star')){ e.stopPropagation(); toggleStar(it.starKey); updateSectionNav(true); return; }
            if(btn.classList.contains('enh-nav-branch')){
                e.stopPropagation();
                if(STATE.collapsedGroups.has(it.starKey))STATE.collapsedGroups.delete(it.starKey);
                else STATE.collapsedGroups.add(it.starKey);
                applySectionCollapse(); applyGroupToggleState();
                return;
            }
            if(btn.classList.contains('enh-nav-copycode')){ e.stopPropagation(); copyAnchorItem(it); return; }
            return; /* 其它按钮不触发条目跳转 */
        }
        /* 先清掉目录悬停高亮并收起非固定面板，再滚动/闪烁：
           否则面板 visibility:hidden 后 mouseout 不触发，flashHeading 会把 18% 悬停色当原色恢复，页面标题永久粘底 */
        clearSectionHoverEl();
        if(!STATE.sectionPinned)togglePanel('enh-nav-section-panel',false);
        if(it.kind==='heading'){
            if(!it.ghost&&it.el&&it.el.isConnected)scrollToHeading(it.el);
            else virtualSeekToHeadingItem(it);
        }else if(it.kind==='user'){
            if(!it.ghost&&it.el&&it.el.isConnected)scrollToHeading(it.el);
            else virtualSeekToPromptItem(it);
        }else if(it.el&&it.el.isConnected)scrollToHeading(it.el);
        else scrollToFraction(STATE.scrollContainer,it.frac);
    });
    list.addEventListener('keydown',e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            const items=Array.from(list.children).filter(x=>x.tagName==='LI'&&(x._it||x.classList.contains('enh-nav-load-more'))&&x.style.display!=='none');
            if(!items.length)return;
            const curLi=e.target&&e.target.closest?e.target.closest('li'):null;
            let idx=items.indexOf(curLi);
            const next=idx<0?(e.key==='ArrowDown'?items[0]:items[items.length-1]):items[Math.max(0,Math.min(items.length-1,idx+(e.key==='ArrowDown'?1:-1)))];
            if(next){ e.preventDefault(); try{ next.focus({preventScroll:true}); }catch(_){ try{ next.focus(); }catch(__){} } }
            return;
        }
        if(e.key!=='Enter'&&e.key!==' ')return;
        const li=e.target;
        if(li&&li.classList&&li.classList.contains('enh-nav-load-more')){ e.preventDefault(); li.click(); return; }
        if(!li||li.tagName!=='LI'||!li._it)return; /* 只管条目本身；内部按钮用原生键盘行为 */
        e.preventDefault(); li.click();
    });
    list.addEventListener('mouseover',e=>{
        const li=itemOf(e); if(!li||!li._it.el||!li._it.el.isConnected)return;
        if(e.relatedTarget&&li.contains(e.relatedTarget))return;
        clearSectionHoverEl();
        li._it.el.style.backgroundColor='color-mix(in srgb, var(--enh-nav-theme) 18%, transparent)';
        STATE.sectionHoverEl=li._it.el;
    });
    list.addEventListener('mouseout',e=>{
        const li=itemOf(e); if(!li||!li._it.el||!li._it.el.isConnected)return;
        if(e.relatedTarget&&li.contains(e.relatedTarget))return;
        if(STATE.sectionHoverEl===li._it.el)clearSectionHoverEl();
    });
}
function appendStarDivider(list){
    const d=document.createElement('li'); d.className='enh-nav-star-divider';
    d.textContent=t('starred');
    list.appendChild(d);
}
/* ============================================================================
   TOC 持久累积（虚拟列表补全）：AI 聊天页普遍虚拟滚动，滚出视口的消息会被销毁，
   collectHeadings 单次只能扫到当前 DOM 的少量标题 → 目录始终不完整（手机窗口更小更明显）。
   把「曾在当前窗口出现过的标题」按 标题+级别+相对位置 增量累积进 GM 存储（按 平台+路径 分桶），
   渲染时补进目录（元素已不在的用 frac 比例跳转），从而边滚边攒全、刷新后仍在。
   ============================================================================ */
const TOC_STORE_MAX=400;      /* 单桶条目上限，防存储膨胀 */
const PROMPT_STORE_MAX=200;   /* 单桶提问缓存上限（跨刷新保留上一问/标题锚点） */
const TOC_TTL_DAYS=90;        /* 单对话目录桶保留天数 */
const TOC_MAX_BUCKETS=40;     /* 最多保留的对话目录桶数（LRU 淘汰） */
const TOC_PERSIST_GAP=20000;  /* 落盘最小间隔(ms)；仅在数据有变化(脏)时按此间隔写盘 */
const TOC_STALE_WINDOW_MS=12000; /* 同位置异名旧标题只在刚写入后的时间窗内视为流式改写残留，避免跨轮误删 */
/* 目录单次渲染条目上限：超长对话不再一次性建数百行 DOM，超过后分批显示（点「显示更多」每次追加一批） */
const SECTION_RENDER_LIMIT=300;
/* 桶轻量索引 { bucket: { n, last } }：启动清扫只读它，避免每次 init 同步 JSON.parse 全部桶（最多 40 份） */
const TOC_META_KEY='tocMeta_v1';
const TOC_SCHEMA_KEY='tocSchema_v3';
function readTocMeta(){
    if(!STATE.tocMetaCache)STATE.tocMetaCache=readJsonMap(TOC_META_KEY);
    return STATE.tocMetaCache;
}
function writeTocMeta(meta){
    STATE.tocMetaCache=meta;
    try{ GM_setValue(TOC_META_KEY,JSON.stringify(meta)); }catch(e){}
}
/* 存储键：标题+级别+相对位置(1% 粒度)——同名同级别但位置不同的章节分开存，避免互相覆盖 */
function tocKey(t,l,f){ return t+'|'+l+'|'+Math.round((f||0)*100); }
function tocBucket(){
    /* 只把路由型 hash（#/…、#!/…、#?…）当作独立会话；普通页内锚点 #section 不拆桶，
       否则点击锚点触发 popstate 会把当前对话的目录/提问缓存换到空桶 */
    const h=location.hash||'';
    const routeHash=(/^#!?\//.test(h)||/^#\?/.test(h))?h:'';
    return STATE.currentPlatform+'|'+(location.pathname||'/')+(location.search||'')+routeHash;
}
function ensureTocStoreSchema(){
    /* 旧版目录缓存里可能存着按旧算法抓到的脏标题/公式文本；一次性清空可重建的目录缓存，
       避免它们以“历史幽灵章节”继续混入新目录（星标、提问历史、设置不受影响） */
    try{
        if(String(GM_getValue(TOC_SCHEMA_KEY,''))==='3')return;
        if(typeof GM_listValues==='function'){
            GM_listValues().filter(k=>k.startsWith('tocStore_')).forEach(k=>{ try{ GM_setValue(k,'[]'); }catch(e){} });
        }
        try{ GM_setValue(TOC_META_KEY,'{}'); }catch(e){}
        try{ GM_setValue(TOC_SCHEMA_KEY,'3'); }catch(e){}
        STATE.tocMetaCache=null;
    }catch(e){}
}
function loadTocStore(){
    ensureTocStoreSchema();
    const bucket=tocBucket();
    STATE.tocBucket=bucket;
    let arr=[];
    try{ arr=JSON.parse(GM_getValue('tocStore_'+bucket,'[]'))||[]; }catch(e){ arr=[]; }
    if(!Array.isArray(arr))arr=[];
    const m=new Map();
    for(const it of arr){
        if(!it||typeof it.t!=='string'||!it.t)continue;
        const t=tocCleanString(it.t,200); if(!t)continue;
        const l=Math.min(6,Math.max(1,parseInt(it.l,10)||3));
        const f=Math.min(1,Math.max(0,parseFloat(it.f)||0));
        const y=(typeof it.y==='number'&&Number.isFinite(it.y)&&it.y>=0)?it.y:null;
        m.set(tocKey(t,l,f),{t,l,f,ts:it.ts||0,y,p:it.p?1:0});
    }
    STATE.tocStore=m;
    STATE.lastTocPersistTs=0;
    STATE.tocDirty=false;
}
function persistTocStore(force){
    const m=STATE.tocStore; if(!m)return;
    /* 无脏数据不写盘，空桶不创建新键 */
    if(!STATE.tocDirty)return;
    if(!m.size)return;
    const now=Date.now();
    if(!force&&now-(STATE.lastTocPersistTs||0)<TOC_PERSIST_GAP)return;
    STATE.lastTocPersistTs=now;
    let items=Array.from(m.values());
    if(items.length>TOC_STORE_MAX){
        /* 超上限：淘汰最久未见（ts 最小）的条目 */
        items.sort((a,b)=>(a.ts||0)-(b.ts||0));
        items=items.slice(items.length-TOC_STORE_MAX);
        const keep=new Set(items.map(it=>tocKey(it.t,it.l,it.f)));
        for(const k of Array.from(m.keys()))if(!keep.has(k))m.delete(k);
    }
    const out=items.map(it=>{
        const rec={t:it.t,l:it.l,f:Math.round(it.f*1000)/1000,ts:it.ts||0};
        if(typeof it.y==='number'&&Number.isFinite(it.y))rec.y=Math.round(it.y);
        if(it.p)rec.p=1; /* 伪标题（加粗 p 启发式）标记：真标题充足后不再作为幽灵条目补全 */
        return rec;
    });
    try{
        GM_setValue('tocStore_'+STATE.tocBucket,JSON.stringify(out)); STATE.tocDirty=false;
        /* 同步维护轻量索引，供下次启动 sweep 直接判空/过期，无需 parse */
        const meta=readTocMeta();
        let last=0; for(const it of out){ if((it.ts||0)>last)last=it.ts||0; }
        meta[STATE.tocBucket]={n:out.length,last};
        writeTocMeta(meta);
    }catch(e){}
}

function loadPromptStore(bucketArg){
    const bucket=bucketArg||tocBucket();
    STATE.promptBucket=bucket;
    let arr=[]; try{ arr=JSON.parse(GM_getValue('promptStore_'+bucket,'[]'))||[]; }catch(e){ arr=[]; }
    if(!Array.isArray(arr))arr=[];
    const m=new Map();
    for(const it of arr){
        if(!it||typeof it.t!=='string'||!it.t)continue;
        const t=tocCleanString(it.t,200); if(!t)continue;
        const f=Math.min(1,Math.max(0,parseFloat(it.f)||0));
        const fq=Math.round(f*100)/100;
        const y=(typeof it.y==='number'&&Number.isFinite(it.y)&&it.y>=0)?it.y:null;
        let base=t+'|'+Math.round(fq*100), key=base, n=1;
        while(m.has(key))key=base+'|'+(n++);
        m.set(key,{t,l:1,f:fq,ts:it.ts||0,y});
    }
    STATE.promptStore=m;
    STATE.lastPromptPersistTs=0;
    STATE.promptDirty=false;
}
function persistPromptStore(force){
    const m=STATE.promptStore; if(!m||!STATE.promptDirty||!m.size)return;
    const now=Date.now();
    if(!force&&now-(STATE.lastPromptPersistTs||0)<TOC_PERSIST_GAP)return;
    STATE.lastPromptPersistTs=now;
    let items=Array.from(m.values());
    if(items.length>PROMPT_STORE_MAX){
        items.sort((a,b)=>(a.ts||0)-(b.ts||0));
        items=items.slice(items.length-PROMPT_STORE_MAX);
        const keep=new Set(items);
        for(const [k,v] of Array.from(m.entries()))if(!keep.has(v))m.delete(k);
    }
    const out=items.map(it=>{
        const rec={t:it.t,f:Math.round(it.f*1000)/1000,ts:it.ts||0};
        if(typeof it.y==='number'&&Number.isFinite(it.y))rec.y=Math.round(it.y);
        return rec;
    });
    try{ GM_setValue('promptStore_'+(STATE.promptBucket||tocBucket()),JSON.stringify(out)); STATE.promptDirty=false; }catch(e){}
}
/* 桶切换：路径变化（切换对话）时先落盘旧桶，再换桶并重建缓存；返回是否发生了切换 */
function syncTocBucket(){
    const nb=tocBucket();
    if(nb!==STATE.tocBucket||nb!==STATE.promptBucket){
        persistTocStore(true); persistPromptStore(true);
        loadTocStore(); loadPromptStore();
        STATE.sectionCache=null;
        return true;
    }
    return false;
}
/* 更新标题缓存（sectionCache/elKey 三趟清理）并 upsert 到 TOC 累积存储；返回按 frac 排序的 entries */
function applySectionCache(headings, cont, total, contTop){
    if(!STATE.sectionCache)STATE.sectionCache=new Map();
    if(!STATE.sectionElKey)STATE.sectionElKey=new WeakMap();
    const cache=STATE.sectionCache, elKey=STATE.sectionElKey;
    const currentEls=new Set(headings);
    for(const [k,v] of cache){ if(v.el.isConnected&&!currentEls.has(v.el))cache.delete(k); }
    /* 文本签名索引 text|level → 候选键数组 */
    const sigOf=(tx,lv)=>tx+'\u0000'+lv;
    const sigIdx=new Map();
    const idxAdd=(k,v)=>{ const s=sigOf(v.text,v.level), a=sigIdx.get(s); if(a)a.push(k); else sigIdx.set(s,[k]); };
    const idxDel=(k,v)=>{ const a=sigIdx.get(sigOf(v.text,v.level)); if(!a)return; const i=a.indexOf(k); if(i>=0)a.splice(i,1); };
    for(const [k,v] of cache)idxAdd(k,v);
    const clusterKeys=new Set(); /* 仍在 DOM 的标题位置分桶，供尾部死条目判重 */
    /* TocStore 按标题|级别建索引：位置接近的新观察记录替换已有记录，避免流式增长造成重复条目 */
    const storeBySig=new Map();
    if(STATE.tocStore){
        for(const [k,v] of STATE.tocStore){
            const sig=v.t+'\u0000'+v.l, a=storeBySig.get(sig);
            if(a)a.push([k,v]); else storeBySig.set(sig,[[k,v]]);
        }
    }
    const claimed=new Set();
    const nowMs=Date.now();
    const normTop=cont?normalizedScrollTop(cont):0;
    /* 先算当前 DOM 标题的键：清理旧记录时保护所有现役键，避免同名近邻互相删除导致反复脏写 */
    const prepared=headings.map((h,order)=>{
        const frac=cont?Math.min(1,Math.max(0,(h.getBoundingClientRect().top-contTop+normTop)/total)):0;
        const text=tocElementText(h);
        const level=HEADING_LEVELS.get(h)||parseInt(h.tagName&&h.tagName.substring(1),10)||3;
        let meta=null;
        if(STATE.tocStore&&!STATE.routePending&&cont){
            const fq=Math.round(frac*100)/100; /* 与 tocKey 的 1% 分桶一致，避免流式漂移裂键 */
            const tv=text.length>200?text.slice(0,200):text;
            meta={fq,tv,tk:tocKey(tv,level,fq),y:Math.round(frac*total),tol:Math.max(1,total*0.02),sig:tv+'\u0000'+level,ps:PSEUDO_HEADINGS.has(h)?1:0};
        }
        return {h,order,frac,text,level,meta};
    });
    const liveTk=new Set();
    for(const it of prepared)if(it.meta)liveTk.add(it.meta.tk);
    /* 流式生成时标题文本可能被改写：同一级别、同一位置附近若已有新标题在 DOM 中，
       删除旧的异名缓存，避免目录里同时残留旧标题幽灵与新标题 */
    if(STATE.tocStore&&STATE.tocStore.size){
        /* 同级别现役标题按 y 排序：判定「近邻是否有异名新标题」用二分窗口，替代 store×livePos 的 some 全扫 */
        const livePosByLv=new Map();
        for(const it of prepared){
            if(!it.meta)continue;
            const rec={y:it.meta.y,tv:it.meta.tv}, a=livePosByLv.get(it.level);
            if(a)a.push(rec); else livePosByLv.set(it.level,[rec]);
        }
        if(livePosByLv.size){
            for(const a of livePosByLv.values())a.sort((p,q)=>p.y-q.y);
            const stalePx=Math.min(40,Math.max(8,total*0.006));
            for(const [k,v] of Array.from(STATE.tocStore.entries())){
                if(liveTk.has(k))continue;
                const oy=(typeof v.y==='number'&&Number.isFinite(v.y))?v.y:(v.f*total);
                /* 同 rememberHeadingEntries：只清理时间窗内刚写过的流式改写残留，避免虚拟高度漂移误删旧轮标题 */
                const recentRewrite=!!v.ts&&nowMs>=v.ts&&nowMs-v.ts<=TOC_STALE_WINDOW_MS;
                if(!recentRewrite)continue;
                const la=livePosByLv.get(v.l); if(!la)continue;
                let lo=0,hi=la.length;
                while(lo<hi){ const mid=(lo+hi)>>1; if(la[mid].y<oy-stalePx)lo=mid+1; else hi=mid; }
                let hit=false;
                for(let i=lo;i<la.length&&la[i].y<=oy+stalePx;i++){
                    if(la[i].tv!==v.t&&Math.abs(la[i].y-oy)<=stalePx){hit=true;break;}
                }
                if(hit){ STATE.tocStore.delete(k); STATE.tocDirty=true; }
            }
        }
    }
    for(const {h,order,frac,text,level,meta} of prepared){
        clusterKeys.add(level+'|'+Math.round(frac*100));
        /* 累积当前窗口标题：仅存 t/l/f/ts/y，不持有 DOM 引用（避免内存泄漏）；过渡期或无容器不写 */
        if(meta){
            const {fq,tv,tk,y,tol,sig,ps}=meta;
            const arr=storeBySig.get(sig);
            if(arr){
                /* 无 y 的记录只存 frac：当前 DOM 再次看到同标题时迁移替换 */
                const legacyN=arr.filter(([,ov])=>!(typeof ov.y==='number'&&Number.isFinite(ov.y))).length;
                for(let i=arr.length-1;i>=0;i--){
                    const [ok,ov]=arr[i]; if(ok===tk||claimed.has(ok)||liveTk.has(ok))continue;
                    const hasY=typeof ov.y==='number'&&Number.isFinite(ov.y);
                    const oy=hasY?ov.y:(ov.f*total);
                    const legacyDrift=!hasY&&(legacyN<=1||Math.abs((ov.f||0)-frac)<=0.05);
                    if(legacyDrift||Math.abs(oy-y)<=tol){
                        STATE.tocStore.delete(ok); STATE.tocDirty=true; arr.splice(i,1);
                    }
                }
            }
            const prev=STATE.tocStore.get(tk);
            const prevY=(prev&&typeof prev.y==='number'&&Number.isFinite(prev.y))?prev.y:null;
            if(!prev||prevY===null||Math.abs(prevY-y)>tol||(!!(prev&&prev.p)!==!!ps))STATE.tocDirty=true;
            const entry={t:tv,l:level,f:fq,ts:nowMs,y};
            if(ps)entry.p=1;
            STATE.tocStore.set(tk,entry);
            claimed.add(tk);
            if(arr){
                const idx=arr.findIndex(([k])=>k===tk);
                if(idx>=0)arr[idx]=[tk,entry]; else arr.push([tk,entry]);
            }else storeBySig.set(sig,[[tk,entry]]);
        }
        /* 元素→缓存键索引（WeakMap）；命中已清理的死键按未绑定处理 */
        let key=elKey.get(h);
        if(key!==undefined&&!cache.has(key))key=undefined;
        if(key!==undefined){
            const old=cache.get(key);
            if(old.text===text&&old.level===level&&Math.abs(old.frac-frac)<0.01){old.frac=frac;old.order=order;continue;}
            idxDel(key,old); cache.delete(key);
            key=undefined;
        }
        if(key===undefined){
            const cand=sigIdx.get(sigOf(text,level));
            if(cand){ for(const k of cand){ const v=cache.get(k); if(v&&Math.abs(v.frac-frac)<0.01){key=k;break;} } }
        }
        if(key===undefined){ const base=text+'|'+level+'|'+Math.round(frac*1000); key=base; let n=1; while(cache.has(key))key=base+'|'+(n++); }
        const prevEl=cache.get(key);
        if(prevEl){ idxDel(key,prevEl); if(prevEl.el&&prevEl.el!==h)elKey.delete(prevEl.el); } /* 解除被覆盖元素的绑定 */
        const entry={text,level,el:h,frac,order,seen:Date.now()};
        cache.set(key,entry); idxAdd(key,entry);
        elKey.set(h,key);
    }
    /* 清理已脱离 DOM 且当前位置已有同标题同级标题接管的条目 */
    for(const [k,v] of cache){
        if(v.el.isConnected)continue;
        const c0=Math.round(v.frac*100), lv=v.level;
        if(clusterKeys.has(lv+'|'+c0)||clusterKeys.has(lv+'|'+(c0-1))||clusterKeys.has(lv+'|'+(c0+1)))cache.delete(k);
    }
    if(cache.size>300){
        const stale=Array.from(cache.entries()).filter(([,v])=>!v.el.isConnected).sort((a,b)=>(a[1].seen||0)-(b[1].seen||0));
        for(let i=0;i<stale.length&&cache.size>300;i++)cache.delete(stale[i][0]);
    }
    /* frac 相同的标题按 DOM 顺序稳定排列，避免流式更新时因缓存键重建而跳到列表末尾 */
    return Array.from(cache.values()).sort((a,b)=>a.frac-b.frac||(a.order??1e9)-(b.order??1e9));
}
/* 组装渲染列表：标题 + 代码/表格锚点 + TOC 历史补全 + 用户提问分割行（未做级别规范化/树/排序） */
function buildSectionAll(entries, root, cont, total, contTop){
    const codeEntries=collectAnchors(root,cont,total,contTop);
    /* starKey 加「同名同级出现序号」：多轮对话里同样文字的标题（如多个「总结」）不再共用一把星标/折叠键；
       首次出现保持旧键 'h:text|level'，既有星标不丢 */
    const occ=new Map();
    const starKeyOf=(tx,lv)=>{ const base='h:'+tx+'|'+lv; const n=occ.get(base)||0; occ.set(base,n+1); return n?base+'#'+n:base; };
    const all=entries.map(e=>({kind:'heading',text:e.text,level:e.level,rawLevel:e.level,el:e.el,frac:e.frac,y:Math.round(e.frac*total),order:e.order,starKey:starKeyOf(e.text,e.level)}))
        .concat(codeEntries);
    /* 补全：存储里已有、当前窗口/缓存没有的历史标题（滚出可视区被销毁后仍显示，点击按 frac 跳转）。
       判重用 frac 容差(2%)：容忍流式期间的位置漂移，避免同一标题「既留 DOM 条目又补一条幽灵」 */
    if(STATE.tocStore){
        /* 判重索引：key=标题|级别 → 已出现位置的 frac 列表 */
        const idx=new Map();
        const addIdx=(t,l,f)=>{ const k=t+'\u0000'+l, a=idx.get(k); if(a)a.push(f); else idx.set(k,[f]); };
        const ghostTol=Math.min(0.02,90/Math.max(1,total));
        const known=(t,l,f)=>{ const a=idx.get(t+'\u0000'+l); if(!a)return false; for(const x of a){ if(Math.abs(x-f)<ghostTol)return true; } return false; };
        for(const e of entries)addIdx(e.text,e.level,e.frac);
        /* 真标题（非启发式加粗 <p>）超过 2 个后，collectHeadings 不再把伪标题当标题返回；
           对应缓存也不能再补成离屏幽灵条目，否则点上去虚拟寻回必定找不到 */
        const liveTrueCount=entries.reduce((n,e)=>n+((e.el&&e.el.isConnected&&!PSEUDO_HEADINGS.has(e.el))?1:0),0);
        let extraIdx=0;
        for(const v of STATE.tocStore.values()){
            if(v.p&&liveTrueCount>2)continue;
            /* 优先按绝对像素 y 还原当前 frac，避免流式变长后位置漂移 */
            const vf=(typeof v.y==='number'&&Number.isFinite(v.y))?Math.min(1,Math.max(0,v.y/total)):v.f;
            if(known(v.t,v.l,vf))continue;
            addIdx(v.t,v.l,vf);
            all.push({kind:'heading',text:v.t,level:v.l,rawLevel:v.l,el:{isConnected:false},ghost:true,frac:vf,y:(typeof v.y==='number'?v.y:null),order:1e7+(extraIdx++),starKey:starKeyOf(v.t,v.l)});
        }
    }
    /* 对话分割标记：当前挂载的用户提问 + 本会话已观察过的提问（虚拟滚动卸载后仍保留，可分段寻回） */
    const liveMsgs=findUserMessages(false);
    const promptItems=buildPromptSectionItems(cont,liveMsgs,total,contTop,(STATE.settings.userTocMax)||CONFIG.defaults.userTocMax);
    for(const it of promptItems)all.push(Object.assign({level:1},it));
    return all;
}
/* 级别规范化(以页面实际最小标题级为顶级) + 星标标记 + 祖先链/hasChildren 树 + star 置顶排序；返回章节占比 extents */
function finalizeSectionAll(all){
    let minLevel=0;
    for(const it of all){ if(it.kind==='heading'&&(minLevel===0||it.level<minLevel))minLevel=it.level; }
    if(minLevel>1){ for(const it of all){ if(it.kind==='heading')it.level=Math.max(1,it.level-minLevel+1); } }
    const starSet=hrefStars();
    all.forEach(it=>{ it.star=starSet.has(it.starKey); });
    /* 按 frac 文档序排序后再推导祖先链/hasChildren */
    all.sort((a,b)=>a.frac-b.frac||(a.order??1e9)-(b.order??1e9));
    /* 树形祖先链：仅标题参与；此处 all 已是 frac 文档序 */
    const stack=[];
    all.forEach(it=>{
        if(it.kind!=='heading')return;
        while(stack.length&&stack[stack.length-1].level>=it.level)stack.pop();
        it.ancestors=stack.map(s=>s.starKey);
        stack.push(it);
    });
    /* hasChildren：逆向单趟记录右侧最近标题级别 */
    let nextLevel=0;
    for(let i=all.length-1;i>=0;i--){
        const it=all[i]; if(it.kind!=='heading')continue;
        it.hasChildren=nextLevel>it.level;
        nextLevel=it.level;
    }
    /* 章节占比必须在文档序下计算，再做星标置顶排序 */
    const extentOf=new Map();
    for(let i=0;i<all.length;i++)extentOf.set(all[i],Math.max(0,(i+1<all.length?all[i+1].frac:1)-all[i].frac));
    /* 文档序标题快照（供 jumpToAdjacentHeading 复用；必须在 star 置顶排序之前取） */
    STATE.docHeadings=all.filter(it=>it.kind==='heading'&&it.el&&it.el.isConnected).map(it=>it.el);
    STATE.docHeadingsEl=STATE.scrollContainer;
    /* 树关系算完后才做 star 置顶排序（只改展示顺序，不改 ancestors/hasChildren） */
    all.sort((a,b)=>(b.star?1:0)-(a.star?1:0)||a.frac-b.frac||(a.order??1e9)-(b.order??1e9));
    return all.map(it=>extentOf.get(it)||0);
}
/* 采集并计算目录快照：{ all(已排序), extents, total } */
function computeSectionSnapshot(cont, root){
    const total=cont?Math.max(1,cont.scrollHeight-cont.clientHeight):1;
    const contTop=cont?getContViewportTop(cont):0;
    const headings=collectHeadings(root);
    const entries=applySectionCache(headings, cont, total, contTop);
    const all=buildSectionAll(entries, root, cont, total, contTop);
    const extents=finalizeSectionAll(all);
    return {all, extents, total};
}
function updateSectionNav(forceRebuild){
    const list=document.getElementById('enh-nav-section-list'); if(!list)return;
    bindSectionListDelegation(list);
    const bucketChanged=syncTocBucket();
    const prevScroll=list.scrollTop;
    const cont=STATE.scrollContainer, root=cont||document;
    /* 轻量检查：目录已渲染且没有「标题级」变化时跳过整段重建，滚动仅更新高亮。
       流式增长只改 scrollHeight/正文流 → 不再每 2s 全量重建（推迟到流停止后的空闲重建），
       标题/伪标题增删改（headingDirty）或空闲期的任意内容变化才立即重建。 */
    const guardNow=performance.now();
    const streamingActive=isContentStreaming(guardNow);
    const scrollHeightChanged=cont?STATE.sectionLastScrollHeight!==cont.scrollHeight:true;
    const needRebuild=!!forceRebuild||bucketChanged||!list.querySelector('li')||!cont||!cont.isConnected||STATE.headingDirty
        ||(!streamingActive&&(STATE.domDirty||scrollHeightChanged));
    if(!needRebuild){
        updateActiveSectionHighlight();
        /* 流式期被延后的重建：挂尾沿刷新，流停 1.2s 后补建一次，避免一直停留在旧目录 */
        if(streamingActive&&(STATE.domDirty||scrollHeightChanged)&&!STATE.sectionRefreshTimer){
            STATE.sectionRefreshTimer=setTimeout(()=>{
                STATE.sectionRefreshTimer=null;
                const p=document.getElementById('enh-nav-section-panel');
                if(!p||!p.classList.contains('visible'))return;
                STATE.lastSectionRefreshTs=performance.now();
                updateSectionNav();
            },1400);
        }
        return;
    }
    STATE.domDirty=false; STATE.headingDirty=false;
    /* 重建后恢复键盘焦点；若焦点在条目内部按钮上，同时记住按钮类名 */
    const itemKey=it=>it.starKey!=null?String(it.starKey):('t:'+it.kind+':'+(it.text||''));
    let focusSel=null;
    const ae=document.activeElement;
    if(ae&&ae!==list&&list.contains(ae)){
        const fli=ae.closest?ae.closest('li'):null;
        if(fli&&fli._it){
            focusSel={ key:itemKey(fli._it) };
            if(ae!==fli&&ae.classList){
                for(const cls of ['enh-nav-star','enh-nav-branch','enh-nav-copycode']){ if(ae.classList.contains(cls)){ focusSel.btn=cls; break; } }
            }
        }
    }
    /* 流式输出每 2s 重建时，若指针一直停在目录行上，旧行 mouseout 不会可靠触发；
       记下当前悬停条目的稳定键，重建后把页面高亮补回同一标题 */
    let hoveredKey=null;
    if(STATE.sectionHoverEl){
        for(const li of list.children){
            if(li._it&&li._it.el===STATE.sectionHoverEl){ hoveredKey=itemKey(li._it); break; }
        }
    }
    clearSectionHoverEl();
    const {all, extents, total}=computeSectionSnapshot(cont, root);
    STATE.sectionHeadings=[]; STATE.sectionHeadingItems=[];
    list.textContent=''; /* 计算全部完成后才清空重建，便于上方「内容未变则跳过」守卫复用已有 DOM */
    if(!all.length){
        STATE.sectionHasMore=false; STATE.sectionSearchFullRender=false;
        const li=document.createElement('li'); li.setAttribute('data-i18n-key','noHeadings'); li.textContent=t('noHeadings');
        list.appendChild(li); applySectionCollapse(); STATE.sectionLastScrollHeight=cont?cont.scrollHeight:0; return;
    }
    let hidx=0, seenStar=false, dividerDone=false;
    /* 搜索期间临时取消渲染上限：否则排在首批之后的标题搜不到；清空搜索后恢复上限并重新收起 */
    const baseRenderLimit=STATE.sectionRenderLimit||SECTION_RENDER_LIMIT;
    const searching=!!(STATE.sectionQuery||'').trim();
    const renderLimit=searching?Infinity:baseRenderLimit;
    const renderCount=Math.min(all.length,renderLimit);
    STATE.sectionHasMore=all.length>baseRenderLimit;
    STATE.sectionSearchFullRender=searching&&all.length>baseRenderLimit;
    /* 整表先建进 DocumentFragment 再一次性挂载，避免逐条 appendChild 触发多次列表失效/重排 */
    const frag=document.createDocumentFragment();
    all.forEach((it,idx)=>{
        if(idx>=renderCount)return; /* 超出单批渲染上限：剩余条目由尾部「显示更多」分批展开 */
        if(it.star)seenStar=true;
        else if(seenStar&&!dividerDone){ appendStarDivider(frag); dividerDone=true; }
        const item=document.createElement('li');
        item._it=it; /* 事件委托取条目数据的唯一入口 */
        item.dataset.kind=it.kind;
        item.dataset.level=it.level;
        if(it.star)item.dataset.starred='1'; /* 已标星行金星常驻，占比徽章据此右移避让（CSS [data-starred="1"]） */
        item.style.setProperty('--level',it.level);
        const fracPct=Math.round(it.frac*100)+'%';
        if(it.kind==='heading'){
            item.textContent=it.text;
            item.title=it.el.isConnected?it.text:it.text+' ('+fracPct+')';
            if(!it.el.isConnected){
                const tag=document.createElement('span'); tag.textContent='·'; item.appendChild(tag);
            }
            item.dataset.hidx=String(hidx); STATE.sectionHeadings.push(it.el); STATE.sectionHeadingItems.push(it); hidx++;
            if(it.ancestors.length)item.dataset.child='1';
            item.dataset.ancestors=it.ancestors.join('\u0001');
        }else{
            item.title=it.label+' ('+fracPct+')';
            const ico=document.createElementNS('http://www.w3.org/2000/svg','svg');
            ico.setAttribute('viewBox','0 0 24 24'); ico.classList.add('enh-nav-item-ico'); ico.setAttribute('aria-hidden','true');
            const p1=document.createElementNS('http://www.w3.org/2000/svg','path');
            p1.setAttribute('d',it.kind==='code'?'M8 6L3 12l5 6M16 6l5 6-5 6':it.kind==='user'?'M12 10.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM5 20a7 7 0 0114 0':'M4 4h16v16H4zM4 10h16M10 4v16');
            ico.appendChild(p1);
            item.appendChild(ico);
            const span=document.createElement('span'); span.textContent=it.label; item.appendChild(span);
            if(!it.ghost)item.appendChild(makeCopyBtn(it));
        }
        if(it.hasChildren){
            item.dataset.hasChildren='1';
            item.dataset.groupKey=it.starKey; /* 分组键：供「折叠全部分组」一键收集 */
            const br=document.createElement('button'); br.type='button'; br.className='enh-nav-branch';
            if(STATE.collapsedGroups.has(it.starKey))br.classList.add('collapsed');
            br.setAttribute('aria-label',t('toggleGroup'));
            br.appendChild(makeSvgIcon('branch'));
            item.appendChild(br);
        }
        /* 分隔行不可星标（无 starKey，避免 toggleStar(undefined) 污染星标数据） */
        if(it.kind!=='user'){
            const starBtn=document.createElement('button'); starBtn.type='button';
            starBtn.className='enh-nav-star'+(it.star?' starred':'');
            starBtn.title=t('star'); starBtn.setAttribute('aria-label',t('star'));
            starBtn.appendChild(makeSvgIcon('star'));
            item.appendChild(starBtn);
        }
        /* 章节占比徽章：≥1% 用 data-share+CSS::after 展示（不写入 textContent，避免影响搜索） */
        const share=Math.round(extents[idx]*100);
        if(share>=1)item.dataset.share=share+'%';
        /* 悬停高亮/点击/键盘/星标/分支/复制全部由列表级委托处理（bindSectionListDelegation），条目节点不挂监听 */
        /* 列表项可聚焦，Enter/Space 触发跳转 */
        item.tabIndex=0;
        frag.appendChild(item);
    });
    if(all.length>renderCount){
        const more=document.createElement('li');
        more.className='enh-nav-load-more'; more.tabIndex=0;
        more.textContent=t('moreItems')+' (+'+(all.length-renderCount)+')';
        frag.appendChild(more);
    }
    list.appendChild(frag);
    applySectionCollapse();
    applyGroupToggleState();
    list.scrollTop=prevScroll;
    if(hoveredKey){
        for(const li of list.children){
            if(li._it&&itemKey(li._it)===hoveredKey&&li._it.el&&li._it.el.isConnected){
                li._it.el.style.backgroundColor='color-mix(in srgb, var(--enh-nav-theme) 18%, transparent)';
                STATE.sectionHoverEl=li._it.el;
                break;
            }
        }
    }
    if(focusSel){
        for(const li of list.children){
            if(!li._it||itemKey(li._it)!==focusSel.key)continue;
            let tgt=null;
            if(focusSel.btn){ const b=li.querySelector('.'+focusSel.btn); if(b)tgt=b; }
            if(tgt){
                try{ tgt.focus({preventScroll:true}); }catch(e){ try{ tgt.focus(); }catch(_){} }
                /* display:none 的按钮（星标/复制默认悬停才显形）浏览器拒绝聚焦 → 回落到条目 li 本身 */
                if(document.activeElement!==tgt)tgt=null;
            }
            if(!tgt){
                try{ li.focus({preventScroll:true}); }catch(e){ try{ li.focus(); }catch(_){} }
            }
            break;
        }
    }
    STATE.sectionLastScrollHeight=cont?cont.scrollHeight:0;
    updateActiveSectionHighlight(true);
    persistTocStore(false);
    persistPromptStore(false);
}
/* 分组一键折叠/展开：有任一折叠组 → 按钮变「展开全部」；再点清空折叠集 */
function applyGroupToggleState(){
    const btn=document.getElementById('enh-nav-group-toggle'); if(!btn)return;
    const anyCollapsed=STATE.collapsedGroups.size>0;
    const label=anyCollapsed?t('groupExpandAll'):t('groupCollapseAll');
    btn.title=label; btn.setAttribute('aria-label',label);
    btn.classList.toggle('expanded',anyCollapsed);
}
function updateSectionEmptyState(list){
    const existing=list.querySelector('.enh-nav-section-empty');
    const visible=Array.from(list.children).some(li=>!li.classList.contains('enh-nav-section-empty')&&li.style.display!=='none');
    if(visible){ if(existing)existing.remove(); return; }
    if(!existing){
        const li=document.createElement('li');
        li.className='enh-nav-section-empty';
        li.textContent=t('noMatches');
        list.appendChild(li);
    }
}
function applySectionCollapse(){
    const btn=document.getElementById('enh-nav-collapse-toggle');
    const list=document.getElementById('enh-nav-section-list');
    if(!btn||!list)return;
    /* 有分组行时按折叠集合校正全局折叠态：所有分组都被折叠才算「全部折叠」，
       这样单点某行分组箭头/分组一键按钮后，标题栏按钮的图标与文案不会和列表脱节 */
    let anyGroup=false, allGroup=true;
    for(const li of list.children){
        const k=li.dataset&&li.dataset.groupKey; if(!k)continue;
        anyGroup=true;
        if(!STATE.collapsedGroups.has(k)){ allGroup=false; break; }
    }
    if(anyGroup)STATE.sectionCollapsed=allGroup;
    const collapsed=!!STATE.sectionCollapsed;
    const query=(STATE.sectionQuery||'').trim().toLowerCase();
    const collapseTitle=collapsed?t('expandSections'):t('collapseSections');
    btn.classList.toggle('collapsed',collapsed);
    btn.title=collapseTitle;
    btn.setAttribute('aria-label',collapseTitle);
    /* 树形折叠：统一按 collapsedGroups 的祖先链隐藏（全局折叠 = 所有分组键都在集合里）；
       分组箭头的 .collapsed 同处同步；代码/表格锚点恒可见 */
    Array.from(list.children).forEach(li=>{
        if(li.classList.contains('enh-nav-section-empty')||li.classList.contains('enh-nav-star-divider'))return;
        if(li.dataset.i18nKey==='noHeadings'){li.style.display='';return;}
        const gk=li.dataset.groupKey;
        if(gk){
            const br=li.querySelector('.enh-nav-branch');
            if(br)br.classList.toggle('collapsed',STATE.collapsedGroups.has(gk));
        }
        if(query){
            li.style.display=li.textContent.toLowerCase().includes(query)?'block':'none';
            return;
        }
        if(li.dataset.kind&&li.dataset.kind!=='heading'){li.style.display='block';return;}
        const anc=li.dataset.ancestors?li.dataset.ancestors.split('\u0001'):[];
        if(anc.some(k=>STATE.collapsedGroups.has(k))){li.style.display='none';return;}
        li.style.display='block';
    });
    updateSectionEmptyState(list);
}
function syncSectionPinButton(){
    const btn=document.getElementById('enh-nav-section-pin'); if(!btn)return;
    const pinned=!!STATE.sectionPinned;
    btn.classList.toggle('active',pinned);
    const label=pinned?t('unpinPanel'):t('pinPanel');
    btn.title=label;
    btn.setAttribute('aria-label',label);
    btn.setAttribute('aria-pressed',pinned?'true':'false');
}
function updateActiveSectionHighlight(force){
    const panel=document.getElementById('enh-nav-section-panel');
    const list=document.getElementById('enh-nav-section-list');
    if(!panel||!panel.classList.contains('visible')||!list||!STATE.scrollContainer)return;
    /* 节流 ~120ms；窗口内最后一次调用由尾沿定时器补刷 */
    const now=performance.now();
    if(!force&&now-(STATE.highlightTs||0)<120){
        if(!STATE.highlightTimer){
            STATE.highlightTimer=setTimeout(()=>{
                STATE.highlightTimer=null;
                const p=document.getElementById('enh-nav-section-panel');
                if(p&&p.classList.contains('visible'))updateActiveSectionHighlight(); /* 尾沿补刷：滚动高亮未变时走早退，不再强制重写 class 触发回排 */
            },120-(now-(STATE.highlightTs||0)));
        }
        return;
    }
    if(STATE.highlightTimer){ clearTimeout(STATE.highlightTimer); STATE.highlightTimer=null; }
    STATE.highlightTs=now;
    const c=STATE.scrollContainer;
    /* STATE.sectionHeadingItems 按「展示顺序」存放（星标置顶后文档序被打乱），不能再取「数组里最后一个 top<=48」
       当作当前章节——会在星标章节后错误命中更靠后的非星标标题。
       位置统一用目录构建时缓存的绝对 y（it.y，流式/布局变化由重建刷新）减去当前滚动偏移：
       不再每 120ms 对全部标题逐个 getBoundingClientRect 强制同步回排（此前 500 标题时是最大单一 CPU 热点）；
       虚拟列表把刚滚过的标题卸载后，同样用缓存 y/frac 继续高亮当前章节，避免滚动到长回答内部时高亮消失 */
    const total=Math.max(1,c.scrollHeight-c.clientHeight), norm=normalizedScrollTop(c);
    let activeIdx=-1,bestTop=-Infinity;
    const H=STATE.sectionHeadingItems||[];
    for(let i=0;i<H.length;i++){
        const it=H[i]; if(!it)continue;
        const y=(typeof it.y==='number'&&Number.isFinite(it.y))?it.y:(Number(it.frac)||0)*total;
        const top=y-norm;
        if(top<=48&&top>bestTop){ bestTop=top; activeIdx=i; }
    }
    if(!force&&activeIdx===STATE.lastActiveSectionIdx)return; /* 无变化：省去 DOM 写 */
    const activeLi=activeIdx>=0?list.querySelector('li[data-hidx="'+activeIdx+'"]'):null;
    /* 布局读全部放在 classList/scrollTop 写入之前：避免先改 active-section 类触发样式失效、再读 rect 强制同步回排 */
    let scrollTopFix=0;
    if(activeLi&&activeLi.style.display!=='none'&&activeLi.getClientRects().length){
        const lr=list.getBoundingClientRect(), ir=activeLi.getBoundingClientRect();
        if(ir.top<lr.top)scrollTopFix=-((lr.top-ir.top)+4);
        else if(ir.bottom>lr.bottom)scrollTopFix=(ir.bottom-lr.bottom)+4;
    }
    const prevLi=list.querySelector('li.active-section');
    if(prevLi)prevLi.classList.remove('active-section');
    if(activeLi){
        activeLi.classList.add('active-section');
        if(scrollTopFix)list.scrollTop+=scrollTopFix;
    }
    STATE.lastActiveSectionIdx=activeIdx;
}
function refreshPanelsInteractive(force){
    const p=document.getElementById('enh-nav-section-panel');
    if(p&&p.classList.contains('visible'))updateSectionNav(!!force);
}
function syncPanelButtonStates(){
    const isOpen=id=>{ const p=document.getElementById(id); return !!(p&&p.classList.contains('visible')); };
    const s=document.getElementById('enh-nav-settings-btn'), n=document.getElementById('enh-nav-section-btn');
    if(s)s.classList.toggle('active',isOpen('enh-nav-settings-panel'));
    if(n)n.classList.toggle('active',isOpen('enh-nav-section-panel'));
}
function togglePanel(panelId,forceState){
    const panel=document.getElementById(panelId); if(!panel)return;
    const willOpen=forceState!==undefined?forceState:!panel.classList.contains('visible');
    document.querySelectorAll('.enh-nav-panel').forEach(p=>{ if(p.id!==panelId)p.classList.remove('visible'); });
    panel.classList.toggle('visible',willOpen);
    if(!willOpen||panelId!=='enh-nav-section-panel')clearSectionHoverEl();
    /* 打开设置面板时重算高度上限：视口可能已变（如 devtools 开合、窗口缩放） */
    if(willOpen&&panelId==='enh-nav-settings-panel')applySettingsPanelSizing();
    syncPanelButtonStates();
    afterNavPanelVisibilityChange();
    if(willOpen&&panelId==='enh-nav-section-panel'){
        STATE.sectionRenderLimit=0; /* 每次打开面板从首批开始渲染，避免上次点过「显示更多」后一直全量重建 */
        const search=document.getElementById('enh-nav-section-search');
        if(search)search.value='';
        STATE.sectionQuery='';
        STATE.lastActiveSectionIdx=-1;
        /* 打开即强制重建：面板关闭期间切换语言/主题等不会置 domDirty，轻量检查会误跳重建，
           导致「星标章节」分隔行、无标题兜底等运行时 t() 文案未切换语言 */
        updateSectionNav(true);
    }
}

/* ============================================================================
   14. KATEX COPY
   ============================================================================ */
const KATEX_COPY_SHADOW_CSS=""+
    ".enh-katex-pos{position:relative!important;}"+
    ".katex-copy-btn{position:absolute;top:2px;right:2px;display:flex;align-items:center;justify-content:center;min-width:22px;height:22px;box-sizing:border-box;padding:0 5px;background:rgba(58,58,62,.88);color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:999px;font-size:11px;line-height:1;cursor:pointer;opacity:0;transition:opacity .2s,background .2s,color .2s;z-index:10;font-family:var(--enh-nav-font,system-ui,sans-serif);}"+
    ".katex-copy-btn svg{display:block;width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}"+
    ".katex-display:hover>.katex-copy-btn,.ds-markdown-math:hover>.katex-copy-btn,.katex:hover>.katex-copy-btn,.math-inline:hover>.katex-copy-btn,.math-block:hover>.katex-copy-btn,ms-katex:hover>.katex-copy-btn,:host(:hover)>.katex-copy-btn{opacity:1;}"+
    ".katex>.katex-copy-btn,.math-inline>.katex-copy-btn,ms-katex.enh-katex-inline>.katex-copy-btn,:host(.enh-katex-inline)>.katex-copy-btn{top:auto;bottom:100%;right:0;transform:translateY(2px);}"+
    ".katex-copy-btn.copied{background:var(--enh-nav-theme,#007aff);border-color:transparent;}"+
    "@media (hover:none){.katex-copy-btn{opacity:.85;}}";
function ensureKatexCopyShadowStyle(rootOrEl){
    try{
        let root=rootOrEl;
        if(root&&root.nodeType!==11)root=root.getRootNode&&root.getRootNode();
        if(!root||root.nodeType!==11||!root.host)return;
        if(root.querySelector&&root.querySelector('style[data-enh-katex-copy]'))return;
        const st=document.createElement('style');
        st.setAttribute('data-enh-katex-copy','1');
        st.textContent=KATEX_COPY_SHADOW_CSS;
        root.appendChild(st);
    }catch(e){}
}
function extractKatexSource(el){
    let tex='';
    try{ tex=(el.getAttribute&&el.getAttribute('data-math'))||''; }catch(e){}
    if(!tex){ const carrier=mdKatexFind(el,'[data-math]'); if(carrier)tex=carrier.getAttribute('data-math')||''; }
    if(!tex){ const ann=mdKatexFind(el,'annotation[encoding="application/x-tex"]'); if(ann)tex=ann.textContent||''; }
    if(!tex&&el&&el.shadowRoot){
        try{ tex=mdKatexShadowText(el.shadowRoot); }catch(e){}
    }
    return String(tex||'').trim();
}
function shouldAddKatexCopyBtn(el){
    if(el.tagName==='MS-KATEX')return true;
    if(isBlockMathEl(el)||el.classList.contains('math-inline'))return true;
    return el.classList.contains('katex')&&!el.closest(MATH_WRAP_SEL);
}
/* 递归收集（含 Shadow DOM）；ms-katex 自身由其宿主挂按钮，不再进入其影子树重复挂内层按钮 */
function collectKatexElementsDeep(root, sel, out, depth){
    if(!root||(depth||0)>8)return;
    try{
        if(root.querySelectorAll){
            const hits=root.querySelectorAll(sel);
            for(const el of hits)out.push(el);
        }
    }catch(e){}
    const scanHost=el=>{
        if(!el||!el.shadowRoot||el.tagName==='MS-KATEX')return;
        collectKatexElementsDeep(el.shadowRoot,sel,out,(depth||0)+1);
    };
    try{
        if(root.nodeType===1)scanHost(root);
        const all=root.querySelectorAll?root.querySelectorAll('*'):null;
        if(all)for(const el of all)scanHost(el);
    }catch(e){}
}
function addCopyToKatexElements(root){
    const els=[];
    collectKatexElementsDeep(root||document,MATH_WRAP_SEL+',.katex',els,0);
    const wrapSel=MATH_WRAP_SEL;
    els.forEach(el=>{
        let hasBtn=false;
        try{ hasBtn=!!(el.querySelector&&el.querySelector('.katex-copy-btn')); }catch(e){}
        if(!hasBtn&&el.shadowRoot){
            try{ hasBtn=!!(el.shadowRoot.querySelector&&el.shadowRoot.querySelector('.katex-copy-btn')); }catch(e){}
        }
        if(hasBtn)return;
        /* 嵌套公式外壳（如 .ds-markdown-math > .math-block > .katex-display > .katex）只给最外层挂按钮：
           子树里只要有公式源码，外层 querySelector 就能取到，不重复挂出重叠的复制按钮 */
        if(el.parentElement&&el.parentElement.closest(wrapSel))return;
        if(!shouldAddKatexCopyBtn(el))return;
        if(!extractKatexSource(el))return;
        el.classList.add('enh-katex-pos');
        if(el.tagName==='MS-KATEX')el.classList.toggle('enh-katex-inline',!mdMsKatexBlock(el));
        /* ms-katex 自己有 Shadow DOM 时，挂到宿主 light DOM 的按钮未分配 slot 不会渲染（宽高 0）；挂进影子树并注入样式 */
        const btnHost=(el.tagName==='MS-KATEX'&&el.shadowRoot)?el.shadowRoot:el;
        const btn=document.createElement('button');
        const copyIco='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
        const okIco='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
        btn.type='button'; btn.className='katex-copy-btn';
        btn.title=t('katexCopy'); btn.setAttribute('aria-label',t('katexCopy'));
        setSafeHTML(btn,copyIco);
        btn.addEventListener('click',e=>{
            e.preventDefault(); e.stopPropagation();
            const latex=extractKatexSource(el);
            if(!latex){ showToast(t('katexError')); return; }
            copyText(latex,()=>{
                setSafeHTML(btn,okIco); btn.classList.add('copied');
                btn.title=t('katexCopied'); btn.setAttribute('aria-label',t('katexCopied'));
                setTimeout(()=>{setSafeHTML(btn,copyIco);btn.classList.remove('copied');btn.title=t('katexCopy');btn.setAttribute('aria-label',t('katexCopy'));},2000);
            },()=>{showToast(t('katexError'));});
        });
        ensureKatexCopyShadowStyle(el);
        if(btnHost!==el)ensureKatexCopyShadowStyle(btnHost);
        btnHost.appendChild(btn);
    });
}

/* ============================================================================
   15. THEME / FONT APPLICATION
   ============================================================================ */
function siteIsLight(){
    /* 深浅判定顺序：① html/body 的显式主题标记（data-theme/class/color-scheme）→ ② 根背景色 → ③ 内层应用容器/main/滚动容器背景
       → ④ 系统 prefers-color-scheme。SPA 常把背景画在 #app/main 或用 class 切换，只看 body/html 会误判 */
    const lbl=el=>{ try{ return el&&el.getAttribute?((el.getAttribute('data-theme')||'')+' '+(el.getAttribute('data-color-scheme')||'')+' '+(el.getAttribute('data-mode')||'')).toLowerCase():''; }catch(e){ return ''; } };
    const clsTokens=el=>{ try{ return String(el&&typeof el.className==='string'?el.className:'').toLowerCase().split(/\s+/); }catch(e){ return []; } };
    try{
        const de=document.documentElement, bd=document.body;
        const sig=lbl(de)+' '+lbl(bd);
        if(/\b(dark|night)\b/.test(sig))return false;
        if(/\b(light|day)\b/.test(sig))return true;
        const cls=clsTokens(de).concat(clsTokens(bd));
        if(cls.some(c=>/^(dark|dark-mode|dark-theme|theme-dark|darkmode|night|night-mode|theme-night)$/.test(c)))return false;
        if(cls.some(c=>/^(light|light-mode|light-theme|theme-light|lightmode|day|day-mode)$/.test(c)))return true;
        try{
            const cs=(getComputedStyle(de).colorScheme||'').toLowerCase().trim();
            if(cs==='dark')return false;
            if(cs==='light')return true;
        }catch(e){}
    }catch(e){}
    const lumOf=el=>{
        if(!el)return null;
        try{
            const bg=getComputedStyle(el).backgroundColor;
            /* 支持传统逗号与 CSS Color 4 空格/斜杠语法（rgb(255 255 255 / .9)），alpha<=0.05 视为透明跳过 */
            const m=/rgba?\(([^)]*)\)/i.exec(bg);
            if(!m)return null;
            const parts=m[1].split(/[,\/\s]+/).filter(Boolean);
            if(parts.length<3)return null;
            let alpha=parts.length>=4?parseFloat(parts[3]):1;
            if(parts.length>=4&&/%$/.test(parts[3]))alpha=parseFloat(parts[3])/100;
            if(isNaN(alpha))alpha=1;
            if(alpha<=0.05)return null;
            const rgb=cssColorToRgb(bg);
            if(!rgb)return null;
            return (rgb[0]*299+rgb[1]*587+rgb[2]*114)/1000>140;
        }catch(e){ return null; }
    };
    try{
        const sc=STATE.scrollContainer;
        let inner=null;
        try{ inner=document.querySelector('#app,#root,#__next,#__nuxt,main,[role="main"]'); }catch(e){}
        const cands=[document.body,document.documentElement,(sc&&sc!==document.body&&sc!==document.documentElement)?sc:null,inner];
        for(const el of cands){
            if(!el)continue;
            const light=lumOf(el);
            if(light!==null)return light;
        }
    }catch(e){}
    try{ return !window.matchMedia('(prefers-color-scheme: dark)').matches; }catch(e){ return false; }
}
/* themeStyle 持久化统一归 bindSettingsControls（先存后调）/resetSettings/importSettings；
   此处只改运行态 —— auto 明暗翻转时值恒为 'auto'，无需重复写盘 */
function applyThemeStyle(themeId){
    if(themeId==='auto'){
        STATE.siteThemeLight=siteIsLight();
        STATE.settings.themeStyle='auto';
        document.documentElement.dataset.enhNavTheme='auto';
        applyThemeTokens(STATE.siteThemeLight?THEME_MINIMAL_LIGHT:CONFIG.themes.minimal);
        return;
    }
    const theme=CONFIG.themes[themeId]; if(!theme)return;
    STATE.settings.themeStyle=themeId;
    document.documentElement.dataset.enhNavTheme=themeId;
    applyThemeTokens(theme);
}
function applyThemeTokens(theme){
    const r=document.documentElement.style;
    r.setProperty('--enh-nav-surface',theme.bgColor);
    r.setProperty('--enh-nav-surface-hover',theme.hoverColor);
    r.setProperty('--enh-nav-surface-active',theme.activeColor);
    /* 按钮前景色独立于面板：浅色面板会派生深色 --enh-nav-fg，深底按钮不能跟着变 */
    r.setProperty('--enh-nav-btn-fg',theme.textColor);
    r.setProperty('--enh-nav-fg',theme.textColor);
    r.setProperty('--enh-nav-panel',theme.panelBg);
    r.setProperty('--enh-nav-panel-border',theme.panelBorder);
    r.setProperty('--enh-nav-select',theme.selectColor);
    r.setProperty('--enh-nav-shadow-btn',theme.shadow);
    const derived=derivePanelTokens(theme);
    for(const [k,v] of Object.entries(derived))r.setProperty(k,v);
    r.setProperty('--enh-nav-shadow-float',derived['--enh-nav-shadow-panel']);
    r.setProperty('--enh-nav-border',derived['--enh-nav-divider-strong']);
    r.setProperty('--enh-nav-scrollbar',derived['--enh-nav-subtle']);
    syncPanelsColorScheme();
    refreshDDStyles(); /* 触发器/选项的 inline 颜色是创建时固化的，主题切换必须同步刷新 */
}
function refreshDDStyles(){
    document.querySelectorAll('.enh-dd-btn').forEach(el=>applyDDCritical(el,'trigger'));
    document.querySelectorAll('.enh-dd-opt').forEach(el=>applyDDCritical(el,'opt'));
    if(DD.open&&DD.popup)applyDDCritical(DD.popup,'popup');
}
/* color-scheme inline 直写到面板：站点/扩展对该属性的规则压不过 inline，
   输入框/滚动条等原生控件按面板 scheme 渲染。createUI 之后与主题切换时各同步一次 */
function syncPanelsColorScheme(){
    const cur=(document.documentElement.style.getPropertyValue('--enh-nav-scheme')||'').trim();
    const scheme=cur==='light'?'light':'dark';
    document.querySelectorAll('.enh-nav-panel,#enh-debug-panel').forEach(el=>{
        try{ if(el.style.colorScheme!==scheme)el.style.colorScheme=scheme; }catch(e){}
    });
    /* select 继承面板级 color-scheme */
}
/* 设置面板高度防御：站点对 body 加 CSS zoom 会让 vh 单位失真、扩展样式可能覆盖 max-height，
   两者都会把面板底边推出视口。
   inline !important + 实测视口像素 + zoom 补偿，任何作者样式都压不过 */
function applySettingsPanelSizing(){
    const panel=document.getElementById('enh-nav-settings-panel'); if(!panel)return;
    let vh=window.innerHeight||0;
    try{ const de=document.documentElement; if(de&&de.clientHeight)vh=vh?Math.min(vh,de.clientHeight):de.clientHeight; }catch(e){}
    if(!vh)vh=720;
    let zoom=1;
    try{ const z=parseFloat(getComputedStyle(document.body).zoom); if(z>0)zoom=z; }catch(e){}
    /* cap 里的 120px 与 CSS calc(100vh - 120px) 一致：给上下定位留余量 */
    panel.style.setProperty('max-height',Math.max(260,Math.round((vh-120)/zoom))+'px','important');
}
/* 设置面板 tab（常规/按钮）：会话内记住所在 tab，下次打开保持 */
function applySettingsTab(name){
    const cur=name||(STATE.settingsTab==='buttons'?'buttons':'general');
    [['enh-nav-settab-general','enh-nav-setpage-general','general'],
     ['enh-nav-settab-buttons','enh-nav-setpage-buttons','buttons']].forEach(([tabId,pageId,key])=>{
        const tab=document.getElementById(tabId), page=document.getElementById(pageId);
        if(tab){ tab.classList.toggle('active',key===cur); tab.setAttribute('aria-selected',key===cur?'true':'false'); }
        if(page)page.hidden=(key!==cur);
    });
}
function bindSettingsTabs(){
    const panel=document.getElementById('enh-nav-settings-panel');
    if(!panel||panel.dataset.tabsBound)return;
    panel.dataset.tabsBound='1';
    [['enh-nav-settab-general','general'],['enh-nav-settab-buttons','buttons']].forEach(([id,key])=>{
        const tab=document.getElementById(id);
        if(tab)tab.addEventListener('click',()=>{ STATE.settingsTab=key; applySettingsTab(key); });
    });
    applySettingsTab();
}
function applyUiFont(value){
    const stack=FONT_PRESETS[value]||FONT_PRESETS.system;
    STATE.settings.uiFont=FONT_PRESETS[value]?value:'system';
    document.documentElement.style.setProperty('--enh-nav-font',stack);
}
function applyAccent(value){
    const color=sanitizeColor(value,CONFIG.defaults.themeColor);
    STATE.settings.themeColor=color;
    document.documentElement.style.setProperty('--enh-nav-theme',color);
    const lum=luminanceOfColorString(color);
    document.documentElement.style.setProperty('--enh-nav-accent-fg',(lum!==null&&lum>0.45)?'#1c1c1e':'#ffffff');
    const valEl=document.getElementById('enh-nav-theme-color-val');
    if(valEl)valEl.textContent=color;
    const ci=document.getElementById('enh-nav-theme-color');
    if(ci&&ci.value.toLowerCase()!==color.toLowerCase())ci.value=color;
}
function updateRangeFill(el){
    if(!el)return;
    const min=Number(el.min)||0, max=Number(el.max)||100, val=Number(el.value)||0;
    const pct=max>min?Math.min(100,Math.max(0,(val-min)/(max-min)*100)):0;
    el.style.setProperty('--enh-nav-range-progress',pct+'%');
}
function hotkeyModifierLabel(){
    return {alt:'Alt',ctrl:'Ctrl',shift:'Shift',meta:'Meta'}[STATE.settings.hotkeyModifier]||'Alt';
}
function updateHotkeyHints(){
    const mod=hotkeyModifierLabel();
    const renderHk=(el,raw)=>{
        if(!el)return;
        const str=String(raw).replace(/\{mod\}/g,mod);
        const idx=str.indexOf(' : ');
        if(idx<0){ el.textContent=str; return; }
        const kbd=document.createElement('kbd'); kbd.className='enh-nav-kbd'; kbd.textContent=str.slice(0,idx).trim();
        el.replaceChildren(kbd,document.createTextNode(' '+str.slice(idx+3).trim()));
    };
    [['enh-hotkey-scroll','hotkeyScroll'],['enh-hotkey-section','hotkeySection'],['enh-hotkey-debug','hotkeyDebug']].forEach(([id,key])=>{
        renderHk(document.getElementById(id),t(key));
    });
    const escEl=document.querySelector('#enh-debug-hotkeys [data-i18n-key="escClose"]');
    if(escEl){
        const s=String(t('escClose')), sp=s.indexOf(' ');
        if(sp>0){
            const kbd=document.createElement('kbd'); kbd.className='enh-nav-kbd'; kbd.textContent=s.slice(0,sp);
            escEl.replaceChildren(kbd,document.createTextNode(' '+s.slice(sp+1)));
        }
    }
    /* 快捷键组：键位速查行（随修饰键联动）+ 两行设置项的悬停说明 */
    const map=document.getElementById('enh-nav-hotkey-map');
    if(map)map.textContent=String(t('hotkeyMap')).replace(/\{mod\}/g,mod);
    const group=document.getElementById('enh-nav-hotkey-group');
    if(group){
        const rows=group.querySelectorAll('.enh-nav-setting-row');
        const on=!!STATE.settings.enableHotkeys;
        if(rows[0])rows[0].title=String(t('enableHotkeysTip')).replace(/\{mod\}/g,mod);
        if(rows[1]){
            rows[1].title=String(t('hotkeyModifierTip')).replace(/\{mod\}/g,mod);
            /* 快捷键关闭：修饰键行与键位速查一并置灰（不误导用户以为仍可触发） */
            rows[1].classList.toggle('enh-row-dimmed',!on);
        }
        if(map)map.classList.toggle('enh-row-dimmed',!on);
    }
    /* 调试面板底栏：快捷键关闭时整行换为「已关闭」提示 */
    const bar=document.getElementById('enh-debug-hotkeys');
    if(bar)bar.classList.toggle('enh-hotkeys-disabled',!STATE.settings.enableHotkeys);
    const offNote=document.getElementById('enh-hotkey-off');
    if(offNote)offNote.hidden=!!STATE.settings.enableHotkeys;
    const kbd=document.getElementById('enh-nav-advanced-kbd');
    if(kbd)kbd.textContent=mod+'+M';
}
function updateMainBtnMode(){
    const btn=document.getElementById('enh-nav-main-btn'); if(!btn)return;
    const mode=STATE.settings.mainBtnMode||'capsule';
    btn.dataset.mode=mode;
    /* compact：常态只留圆环，悬停展开箭头；由 CSS :hover 控制显隐，JS 只标记模式 */
    updateScrollState();
    updateMainBtnTitle();
}
/* emoji 箭头风格开关：给主按钮标记 data-emoji，CSS 据此隐藏双箭头 SVG、显示单个 emoji。
   同时更新一次内容（否则要等下次滚动才显示） */
function applyEmojiArrow(){
    const btn=document.getElementById('enh-nav-main-btn'); if(!btn)return;
    btn.dataset.emoji=STATE.settings.emojiArrow?'1':'0';
    updateScrollState();
}

/* ============================================================================
   16. SETTINGS BINDING & EVENTS
   ============================================================================ */
/* ============================================================================
   自绘下拉：原生 select 保留为数据源（隐藏、tabindex=-1），弹出层为纯 DOM。
   关键点：popup 挂 document.body + fixed 定位（面板有 backdrop-filter/overflow 会裁剪子元素）；
   视觉关键属性全部 inline !important —— 宿主/暗色扩展的 *{...!important} 规则压不过 inline。
   ============================================================================ */
let DD={sel:null,trigger:null,popup:null,open:false};
/* 分类注入 inline !important（抗宿主/扩展 *{...!important} 攻击）：
   popup/trigger/opt 各取所需；hover 效果改由 JS 模拟，避免 inline 背景压掉样式表 hover 规则 */
function ddVar(name,fallback){ const v=(getComputedStyle(document.documentElement).getPropertyValue(name)||'').trim(); return v||fallback; }
function ddHoverBG(el,on){
    try{
        if(el.classList.contains('sel')){ el.style.setProperty('background','var(--enh-nav-active-soft,rgba(10,132,255,.22))','important'); return; }
        const bg=on?(STATE.panelIsLight?'rgba(0,0,0,.07)':'rgba(255,255,255,.12)'):'transparent';
        el.style.setProperty('background',bg,'important');
    }catch(e){}
}
function applyDDCritical(el,kind){
    const light=!!STATE.panelIsLight;
    const s=el.style;
    if(kind==='popup'){
        s.setProperty('background',ddVar('--enh-nav-panel','#1e1e1e'),'important');
        s.setProperty('color',ddVar('--enh-nav-fg','#fff'),'important');
        s.setProperty('border','1px solid '+(light?'rgba(0,0,0,.28)':'rgba(255,255,255,.25)'),'important');
        s.setProperty('border-radius','10px','important');
        s.setProperty('box-shadow',light?'0 12px 32px rgba(0,0,0,.18)':'0 12px 32px rgba(0,0,0,.55)','important');
        s.setProperty('font-family','var(--enh-nav-font)','important');
        s.setProperty('color-scheme',light?'light':'dark','important');
        s.setProperty('z-index','2147483647','important');
        s.setProperty('padding','4px','important');
        s.setProperty('overflow-y','auto','important');
        s.setProperty('overscroll-behavior','contain','important');
        s.setProperty('max-height','min(60vh, 400px)','important');
    }else if(kind==='trigger'){
        s.setProperty('background-color',ddVar('--enh-nav-select','rgba(255,255,255,.1)'),'important');
        s.setProperty('color',ddVar('--enh-nav-fg','#fff'),'important');
        s.setProperty('border-color',light?'rgba(0,0,0,.3)':'rgba(255,255,255,.25)','important');
        s.setProperty('border-radius','8px','important');
        s.setProperty('font-family','var(--enh-nav-font)','important');
    }else{ /* opt：透明底留给 JS hover；文字色必须 inline */
        s.setProperty('color',ddVar('--enh-nav-fg','#fff'),'important');
        s.setProperty('font-family','var(--enh-nav-font)','important');
    }
}
function ddOptionLabel(opt){ return opt?opt.textContent.trim():''; }
function refreshSelectTriggers(){
    document.querySelectorAll('select.enh-dd-hidden').forEach(sel=>{
        const trig=sel._ddTrigger; if(!trig)return;
        const label=trig.querySelector('.enh-dd-label'); if(!label)return;
        const opt=sel.options[sel.selectedIndex];
        const txt=ddOptionLabel(opt);
        if(label.textContent!==txt)label.textContent=txt;
        trig.setAttribute('aria-label',sel.getAttribute('aria-label')||txt);
    });
}
function ddFocusOption(which){
    const popup=DD.popup; if(!popup)return;
    const opts=Array.from(popup.querySelectorAll('.enh-dd-opt:not([disabled])')); if(!opts.length)return;
    let want;
    if(which==='last')want=opts[opts.length-1];
    else{ const i=opts.findIndex(b=>b.classList.contains('sel')); want=opts[i>=0?i:0]; }
    try{ want.focus(); }catch(e){}
}
function closeDropdownPopup(){
    if(!DD.open)return false;
    DD.open=false;
    if(DD.popup){ DD.popup.style.display='none'; DD.popup.textContent=''; }
    DD.focusOpt=null;
    document.removeEventListener('pointerdown',DD.onDocDown,true);
    document.removeEventListener('keydown',DD.onDocKey,true);
    window.removeEventListener('resize',closeDropdownPopup,true);
    document.removeEventListener('scroll',DD.onDocScroll,true);
    DD.sel=null;
    return true;
}
function openDropdownFor(sel){
    if(DD.open&&DD.sel===sel){ closeDropdownPopup(); return; }
    closeDropdownPopup();
    let popup=document.getElementById('enh-dd-popup');
    if(!popup){ popup=document.createElement('div'); popup.id='enh-dd-popup'; document.body.appendChild(popup); }
    /* 层级修复：popup 懒创建后位置固定，而 debug-panel 后创建会排到它后面；
       两者同为 z-index:2147483647 时 DOM 靠后者获胜 → 下拉被面板挡住。
       每次打开都重新 append 到 body 末尾，确保 popup 永远在所有浮层之上 */
    if(popup.parentNode===document.body)document.body.appendChild(popup);
    DD.popup=popup; DD.sel=sel; DD.open=true;
    popup.textContent='';
    const trig=sel._ddTrigger;
    Array.from(sel.options).forEach(opt=>{
        const b=document.createElement('button');
        b.type='button'; b.className='enh-dd-opt'+(opt.selected?' sel':''); b.disabled=opt.disabled;
        b.textContent=opt.textContent.trim()||opt.value;
        applyDDCritical(b,'opt');
        if(!b.disabled){
            b.addEventListener('mouseenter',()=>{ if(!b.classList.contains('sel'))ddHoverBG(b,true); });
            b.addEventListener('mouseleave',()=>ddHoverBG(b,false));            b.addEventListener('click',ev=>{
                ev.stopPropagation();
                if(sel.value!==opt.value){ sel.value=opt.value; sel.dispatchEvent(new Event('change',{bubbles:true})); }
                refreshSelectTriggers(); closeDropdownPopup();
                if(trig)trig.focus();
            });
        }
        popup.appendChild(b);
    });
    applyDDCritical(popup,'popup');
    /* 键盘导航：上下/Home/End 在选项间移动焦点，Enter 选中（选项是 button，聚焦后天然可点） */
    popup.onkeydown=ev=>{
        const opts=Array.from(popup.querySelectorAll('.enh-dd-opt:not([disabled])')); if(!opts.length)return;
        const cur=opts.indexOf(document.activeElement);
        if(ev.key==='ArrowDown'){ ev.preventDefault(); (opts[cur+1]||opts[0]).focus(); }
        else if(ev.key==='ArrowUp'){ ev.preventDefault(); (opts[cur-1]||opts[opts.length-1]).focus(); }
        else if(ev.key==='Home'){ ev.preventDefault(); opts[0].focus(); }
        else if(ev.key==='End'){ ev.preventDefault(); opts[opts.length-1].focus(); }
        else if(ev.key==='Enter'&&cur>=0){ ev.preventDefault(); opts[cur].click(); }
    };
    /* 定位：默认贴触发器下缘；下方放不下则上弹；宽度不小于触发器。
       必须先清掉上次写入的 width/min-width，再临时把选项宽度设为 auto 一次量自然宽度：
       .enh-dd-opt{width:100%} 会在旧宽度下读回 (旧宽-10)，原逻辑 +14 写回净增 4px/次，直至锁死 300px。 */
    const r=trig.getBoundingClientRect();
    popup.style.removeProperty('width'); popup.style.removeProperty('min-width');
    popup.style.setProperty('visibility','hidden','important');
    popup.style.display='flex';
    Array.from(popup.children).forEach(c=>{ c.style.width='auto'; });
    const naturalOptW=Math.max(...Array.from(popup.children).map(c=>c.getBoundingClientRect().width),0);
    Array.from(popup.children).forEach(c=>{ c.style.removeProperty('width'); });
    const pw=Math.max(r.width,Math.min(300,naturalOptW+14));
    popup.style.setProperty('min-width',Math.round(Math.min(r.width,pw))+'px','important');
    popup.style.setProperty('width',Math.round(pw)+'px','important');
    const ph=popup.getBoundingClientRect().height;
    const vh=window.innerHeight||800;
    let top=r.bottom+4;
    if(top+ph>vh-8)top=Math.max(8,r.top-ph-4);
    popup.style.setProperty('left',Math.round(Math.max(4,Math.min(r.left,(window.innerWidth||1280)-pw-4)))+'px','important');
    popup.style.setProperty('top',Math.round(top)+'px','important');
    popup.style.removeProperty('visibility');
    /* 关闭链路：外部按下 / Esc / 滚动 / 窗口尺寸变化 */
    DD.focusOpt=ddFocusOption; /* 键盘打开时由触发器调用，焦点直接落到当前选中项 */
    DD.onDocDown=e=>{ if(!popup.contains(e.target)&&(!trig||!trig.contains(e.target)))closeDropdownPopup(); };
    DD.onDocKey=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); const back=DD.sel&&DD.sel._ddTrigger; closeDropdownPopup(); if(back&&back.focus)back.focus(); } else if(e.key==='Tab'){ /* Tab 移出下拉：关闭并把焦点交还触发器等默认 Tab 导航继续，避免浮层留在屏幕上 */ const back=DD.sel&&DD.sel._ddTrigger; closeDropdownPopup(); if(back&&back.focus)back.focus(); } };
    DD.onDocScroll=e=>{
        if(DD.popup&&e.target&&DD.popup.contains(e.target))return;
        /* 捕获期 document scroll 也收流式聊天自动滚动：固定面板不随页面滚动移动，只有设置/高级面板或触发器自身滚动才需关闭 */
        const tg=e.target;
        if(!tg||tg.nodeType!==1)return; /* 视口/文档滚动不影响 fixed 面板里的触发器 */
        try{ if(!tg.closest('.enh-nav-panel,#enh-debug-panel,#enh-dd-popup'))return; }catch(err){ return; }
        closeDropdownPopup();
    };
    document.addEventListener('pointerdown',DD.onDocDown,true);
    document.addEventListener('keydown',DD.onDocKey,true);
    window.addEventListener('resize',closeDropdownPopup,true);
    document.addEventListener('scroll',DD.onDocScroll,true);
}
function enhanceSelects(){
    document.querySelectorAll('.enh-nav-panel select,#enh-debug-panel select').forEach(sel=>{
        if(sel.dataset.enhDd)return;
        sel.dataset.enhDd='1';
        sel.classList.add('enh-dd-hidden');
        sel.setAttribute('tabindex','-1');
        const trig=document.createElement('button');
        trig.type='button';
        trig.className='enh-dd-btn';
        trig.setAttribute('role','combobox');
        trig.setAttribute('aria-haspopup','listbox');
        setSafeHTML(trig,'<span class="enh-dd-label"></span><span class="enh-dd-arrow"></span>');
        /* 宿主 *{background-color:...!important} 攻击会给内部 span 注入色块：inline 透明底压制 */
        trig.querySelectorAll('span').forEach(sp=>{ try{ sp.style.setProperty('background','transparent','important'); }catch(e){} });
        sel._ddTrigger=trig;
        sel.after(trig);
        applyDDCritical(trig,'trigger');
        trig.addEventListener('mouseenter',()=>trig.style.setProperty('border-color',ddVar('--enh-nav-theme','#0a84ff'),'important'));
        trig.addEventListener('mouseleave',()=>trig.style.setProperty('border-color',STATE.panelIsLight?'rgba(0,0,0,.3)':'rgba(255,255,255,.25)','important'));
        trig.addEventListener('click',()=>openDropdownFor(sel));
        trig.addEventListener('keydown',e=>{
            if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Enter'||e.key===' '){
                e.preventDefault(); e.stopPropagation();
                /* 已打开时按方向键/回车将焦点移入选项列表 */
                if(DD.open&&DD.sel===sel){ if(DD.focusOpt)DD.focusOpt(e.key==='ArrowUp'?'last':undefined); return; }
                openDropdownFor(sel);
                if(DD.focusOpt)DD.focusOpt(e.key==='ArrowUp'?'last':undefined);
            }
        });
    });
    refreshSelectTriggers();
}
/* 按站点配置开关切换后，按当前作用域（站点 profile 或全局）重读设置并刷新整块设置面板，
   避免界面停留在旧作用域的值、下一次改别的开关时把值写进用户意料外的存储。 */
function syncSettingsUIFromState(){
    loadSettings();
    document.querySelectorAll('#enh-nav-settings-panel [data-setting-key]').forEach(el=>{
        const key=el.dataset.settingKey, cfg=el._navCfg||{};
        if(el.type==='checkbox')el.checked=key==='lazyTop'?(typeof STATE.settings.lazyTop==='boolean'?STATE.settings.lazyTop:isLazyTopPlatform()):!!STATE.settings[key];
        else if(el.type==='color')el.value=cssColorToHex(STATE.settings[key]);
        else el.value=STATE.settings[key];
        if(el.type==='range')updateRangeFill(el);
        if(cfg.type==='toggle'&&cfg.target){ const target=safeQuerySelector(cfg.target); if(target)target.style.display=el.checked?'flex':'none'; }
        if(cfg.callback&&key!=='perSiteConfig'){ try{ cfg.callback(STATE.settings[key]); }catch(e){} }
    });
    applyButtonPosition(STATE.settings.buttonPosition);
    syncPositionPicker();
    refreshSelectTriggers();
    syncLazyTopAutoBtn();
    updateHotkeyHints();
    updateMainBtnTitle();
}
function bindSettingsControls(){
    const map={
        'enh-nav-toggle-autoscroll':{key:'showAutoScrollBtn',target:'#enh-nav-autoscroll-btn',type:'toggle'},
        'enh-nav-toggle-section':{key:'showSectionNavBtn',target:'#enh-nav-section-btn',type:'toggle'},
        'enh-nav-toggle-progress':{key:'showProgressIndicator',callback:updateScrollState},
        'enh-nav-icon-set':{key:'iconSet',callback:updateIcons},
        'enh-nav-toggle-always-show':{key:'alwaysShowButtons',callback:applyAlwaysShowButtons},
        'enh-nav-lang-select':{key:'language',callback:()=>{updateUIText();refreshPanelsInteractive(true);}},
        'enh-nav-toggle-restore-pos':{key:'restoreScrollPos'},
        'enh-nav-theme-style':{key:'themeStyle',callback:applyThemeStyle},
        'enh-nav-ui-font':{key:'uiFont',callback:applyUiFont},
        'enh-nav-theme-color':{key:'themeColor',callback:applyAccent},
        'enh-nav-scroll-speed':{key:'scrollSpeed',callback:updateUIText},
        'enh-nav-toggle-hotkeys':{key:'enableHotkeys',callback:updateHotkeyHints},
        'enh-nav-hotkey-modifier':{key:'hotkeyModifier',callback:updateHotkeyHints},
        'enh-nav-main-btn-mode':{key:'mainBtnMode',callback:updateMainBtnMode},
        'enh-nav-toggle-new-badge':{key:'showNewContentBadge',callback:updateScrollState},
        'enh-nav-toggle-prev-user':{key:'showPrevUserBtn',target:'#enh-nav-prev-user-btn',type:'toggle'},
        'enh-nav-toggle-wheel-proxy':{key:'enableWheelProxy'},
        'enh-nav-toggle-scroll-keys':{key:'forwardScrollKeys'},
        'enh-nav-toggle-per-site':{key:'perSiteConfig',callback:v=>{ syncSettingsUIFromState(); if(v)showToast(t('perSiteHint')); }},
        'enh-nav-toggle-copy-md':{key:'showCopyMdBtn',target:'#enh-nav-copy-md-btn',type:'toggle'},
        'enh-nav-toggle-emoji-arrow':{key:'emojiArrow',callback:applyEmojiArrow},
        'enh-nav-user-toc-max':{key:'userTocMax'},
        'enh-nav-toggle-lazy-top':{key:'lazyTop',callback:()=>{ syncLazyTopAutoBtn(); updateMainBtnTitle(); }}
    };
    for(const [id,cfg] of Object.entries(map)){
        const el=document.getElementById(id);
        if(!el||el.dataset.navBound)continue;
        el.dataset.navBound='1';
        el.dataset.settingKey=cfg.key; el._navCfg=cfg;
        /* number 用 change：避免清空重输时把空串立刻 clamp 成下限并写入；空值在 change 时恢复原值 */
        const evt=(el.type==='checkbox'||el.tagName==='SELECT'||el.type==='number')?'change':'input';
        if(el.type==='checkbox')el.checked=cfg.key==='lazyTop'?(typeof STATE.settings.lazyTop==='boolean'?STATE.settings.lazyTop:isLazyTopPlatform()):!!STATE.settings[cfg.key];
        else if(el.type==='color')el.value=cssColorToHex(STATE.settings[cfg.key]);
        else el.value=STATE.settings[cfg.key];
        if(el.type==='range')updateRangeFill(el);
        el.addEventListener(evt,e=>{
            if(el.type==='number'&&String(e.target.value).trim()===''){
                const cur=STATE.settings[cfg.key];
                e.target.value=cur==null?'':cur;
                return;
            }
            let value=e.target.type==='checkbox'?e.target.checked:e.target.value;
            if(cfg.key==='themeColor')value=sanitizeColor(value,CONFIG.defaults.themeColor);
            else if(cfg.key==='buttonPosition')value=sanitizeButtonPosition(value);
            else if(cfg.key==='scrollSpeed')value=normalizeNumber(value,1,10,CONFIG.defaults.scrollSpeed);
            else if(cfg.key==='userTocMax')value=normalizeNumber(value,20,500,CONFIG.defaults.userTocMax);
            else if(cfg.key==='iconSet'&&!CONFIG.iconSets[value])value=CONFIG.defaults.iconSet;
            else if(cfg.key==='themeStyle'&&value!=='auto'&&!CONFIG.themes[value])value=CONFIG.defaults.themeStyle;
            else if(cfg.key==='hotkeyModifier'&&!HOTKEY_MODIFIER_SET.has(value))value=CONFIG.defaults.hotkeyModifier;
            else if(cfg.key==='mainBtnMode'&&!MAIN_BTN_MODE_SET.has(value))value=CONFIG.defaults.mainBtnMode;
            saveSetting(cfg.key,value);
            if(cfg.type==='toggle'&&cfg.target){ const target=safeQuerySelector(cfg.target); if(target)target.style.display=value?'flex':'none'; }
            if(e.target.type==='range')updateRangeFill(e.target);
            if(cfg.callback)cfg.callback(value);
        });
    }
    /* lazyTop 三态复位：显式开/关（boolean）时显示「自动」小按钮，点一下写回 null=按平台默认 */
    const lazyAutoBtn=document.getElementById('enh-nav-lazy-top-auto');
    if(lazyAutoBtn&&!lazyAutoBtn.dataset.navBound){
        lazyAutoBtn.dataset.navBound='1';
        lazyAutoBtn.addEventListener('click',()=>{
            /* 自动侦测标记不是用户显式设置：复位时一并清掉，否则 saveSetting(null) 后仍会立刻回落到 true */
            deleteStoreKey(autoLazyTopKey(),false);
            if(STATE.autoLazyCache)delete STATE.autoLazyCache[STATE.currentPlatform||'generic'];
            STATE.autoLazyHits=0; STATE.autoLazyLastGrowTs=0; STATE.autoLazyHitEl=null; /* 清掉本次会话残留在内存里的连续计数 */
            saveSetting('lazyTop',null);
            const cb=document.getElementById('enh-nav-toggle-lazy-top');
            if(cb)cb.checked=isLazyTopPlatform();
            syncLazyTopAutoBtn();
            updateMainBtnTitle();
        });
    }
    syncLazyTopAutoBtn();
    const posPicker=document.getElementById('enh-nav-position-picker');
    if(posPicker&&!posPicker.dataset.navBound){
        posPicker.dataset.navBound='1';
        posPicker.addEventListener('click',e=>{
            const btn=e.target&&e.target.closest?e.target.closest('.enh-nav-pos-option'):null;
            if(!btn||!posPicker.contains(btn))return;
            const pos=btn.dataset.pos;
            /* free 已是当前档：再点一次进入拖拽编辑模式 */
            if(pos==='free'&&STATE.settings.buttonPosition==='free'){ enterDragEditMode(); return; }
            applyButtonPositionChoice(pos);
            if(pos==='free')enterDragEditMode();
        });
        syncPositionPicker();
    }
    if(!STATE.freeResizeBound){
        STATE.freeResizeBound=true;
        /* 视口缩放时 free 档重新夹取位置，防止按钮跑出屏幕 */
        let freeResizeTimer=null;
        window.addEventListener('resize',()=>{
            applySettingsPanelSizing();
            if(STATE.settings.buttonPosition!=='free')return;
            clearTimeout(freeResizeTimer);
            freeResizeTimer=setTimeout(()=>{ if(STATE.settings.buttonPosition==='free')applyButtonPosition('free'); },180);
        });
    }
}
/* ---- 悬停滚轮代理：胶囊/悬停热区上的滚轮直接转发聊天容器 ---- */
function wheelDeltaPx(e,ref){
    const mode=e.deltaMode||0;
    if(mode===1)return {y:e.deltaY*40,x:e.deltaX*40};
    if(mode===2)return {y:e.deltaY*ref.clientHeight,x:e.deltaX*ref.clientWidth};
    return {y:e.deltaY,x:e.deltaX};
}
function onUiWheelForward(e){
    if(STATE.settings.enableWheelProxy===false)return;
    /* 面板内部（章节列表等）自己滚动，不代理 */
    if(e.target&&e.target.closest&&e.target.closest('.enh-nav-panel,#enh-debug-panel,#enh-dd-popup'))return;
    const c=STATE.scrollContainer; if(!c)return;
    const max=Math.max(0,c.scrollHeight-c.clientHeight); if(max<=0)return;
    e.preventDefault();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)stopAutoScrollOnUserInput();
    const d=wheelDeltaPx(e,c);
    if(d.y){ const b=getScrollBounds(c); c.scrollTop=b.clampTop(c.scrollTop+d.y); }
    if(d.x&&c.scrollWidth>c.clientWidth)c.scrollLeft+=d.x;
}
/* ---- 键盘滚动转发：焦点在页面空白处时 Home/End/PageUp/PageDown/Space 转发给聊天容器 ---- */
function handleScrollKeyForward(e){
    if(STATE.settings.forwardScrollKeys===false||e.isComposing)return;
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const c=STATE.scrollContainer; if(!c)return;
    const tgt=e.target;
    if(!(tgt===document.body||tgt===document.documentElement||tgt===c))return;
    if(tgt===c&&isEditable(tgt))return;
    const b=getScrollBounds(c); if(b.max<=0)return;
    const page=c.clientHeight*0.9;
    let top=null;
    /* Home/End 用边界坐标：column-reverse 容器 minTop 为负、maxTop 为 0，写死 0/max 会把 Home/End 方向弄反 */
    if(e.key==='Home')top=b.minTop;
    else if(e.key==='End')top=b.maxTop;
    else if(e.key==='PageDown')top=c.scrollTop+page;
    else if(e.key==='PageUp')top=c.scrollTop-page;
    else if(e.key===' '||e.code==='Space')top=c.scrollTop+(e.shiftKey?-page:page);
    if(top===null)return;
    e.preventDefault();
    markUserScrollIntent();
    if(STATE.isAutoScrolling)toggleAutoScroll(true);
    safeScrollTo(c,top);
}
function attachEventListeners(){
    const mainBtnEl=document.getElementById('enh-nav-main-btn');
    mainBtnEl.addEventListener('click',handleScrollClick);
    /* 指针落在上半区/下半区时高亮对应箭头并切换提示；离开按钮恢复组合提示 */
    const applyMainZone=zone=>{
        if(STATE.mainBtnZone===zone)return;
        STATE.mainBtnZone=zone;
        mainBtnEl.classList.toggle('zone-up',zone==='up');
        mainBtnEl.classList.toggle('zone-down',zone==='down');
        updateMainBtnTitle();
    };
    mainBtnEl.addEventListener('pointermove',e=>{
        if(!STATE.ringPending&&!STATE.ringDrag)applyMainZone(mainBtnZoneFromEvent(e));
        onRingPointerMove(e);
    });
    mainBtnEl.addEventListener('pointerleave',()=>{ if(!STATE.ringDrag)applyMainZone(null); });
    /* 自由拖拽定位：仅位置编辑模式下生效 */
    mainBtnEl.addEventListener('pointerdown',onMainDragDown);
    mainBtnEl.addEventListener('pointerdown',onRingPointerDown);
    mainBtnEl.addEventListener('pointermove',onMainDragMove);
    mainBtnEl.addEventListener('pointerup',onMainDragUp);
    mainBtnEl.addEventListener('pointerup',onRingPointerUp);
    mainBtnEl.addEventListener('pointercancel',onMainDragUp);
    mainBtnEl.addEventListener('pointercancel',onRingPointerCancel);
    /* 左侧 Tooltip：菜单按钮 + 主按钮统一走自定义浮层；按下立刻收起，避免拖拽/点击时残留 */
    const tipTargets=Array.from(document.querySelectorAll('.enh-nav-menu-btn'));
    if(mainBtnEl)tipTargets.push(mainBtnEl);
    tipTargets.forEach(btn=>{
        btn.addEventListener('pointerenter',e=>{ if(e&&e.pointerType==='touch')return; showNavTooltip(btn); });
        btn.addEventListener('pointerleave',()=>{ if(STATE.tooltipBtn===btn)hideNavTooltip(); });
        btn.addEventListener('focus',()=>{
            /* 触屏点击/鼠标点击后的焦点不弹气泡；仅保留键盘 Tab 的 :focus-visible 聚焦提示 */
            try{ if(!btn.matches||!btn.matches(':focus-visible'))return; }catch(e){ return; }
            showNavTooltip(btn);
        });
        btn.addEventListener('blur',()=>{ if(STATE.tooltipBtn===btn)hideNavTooltip(); });
        btn.addEventListener('pointerdown',()=>{ if(STATE.tooltipBtn===btn)hideNavTooltip(); });
    });
    /* 长按分层（lazyTop 平台）：按住上半区 → 迭代真顶；长按期间抑制触屏长按弹出的系统菜单 */
    mainBtnEl.addEventListener('pointerdown',onMainLongPressDown);
    mainBtnEl.addEventListener('pointermove',onMainLongPressMove);
    mainBtnEl.addEventListener('pointerup',onMainLongPressEnd);
    mainBtnEl.addEventListener('pointercancel',onMainLongPressEnd);
    mainBtnEl.addEventListener('pointerleave',cancelMainLongPress);
    mainBtnEl.addEventListener('contextmenu',e=>{ if(STATE.lpTimer||STATE.lpFired)e.preventDefault(); });
    const prevUserBtn=document.getElementById('enh-nav-prev-user-btn');
    if(prevUserBtn)prevUserBtn.addEventListener('click',scrollToPrevUserMsg);
    const copyMdBtn=document.getElementById('enh-nav-copy-md-btn');
    if(copyMdBtn)copyMdBtn.addEventListener('click',exportMarkdown);
    document.getElementById('enh-nav-autoscroll-btn').addEventListener('click',()=>toggleAutoScroll());
    document.getElementById('enh-nav-settings-btn').addEventListener('click',()=>togglePanel('enh-nav-settings-panel'));
    document.getElementById('enh-nav-section-btn').addEventListener('click',()=>togglePanel('enh-nav-section-panel'));
    const collapseToggle=document.getElementById('enh-nav-collapse-toggle');
    if(collapseToggle)collapseToggle.addEventListener('click',()=>{
        /* 全部折叠 = 把当前列表所有分组键一起放进 collapsedGroups；再点清空。隐藏/箭头/按钮态统一由 applySectionCollapse 落 */
        const list=document.getElementById('enh-nav-section-list');
        const collapseNow=!STATE.sectionCollapsed;
        STATE.collapsedGroups.clear();
        if(collapseNow&&list)Array.from(list.querySelectorAll('li[data-group-key]')).forEach(li=>STATE.collapsedGroups.add(li.dataset.groupKey));
        STATE.sectionCollapsed=collapseNow;
        applySectionCollapse(); applyGroupToggleState();
    });
    const groupToggle=document.getElementById('enh-nav-group-toggle');
    if(groupToggle)groupToggle.addEventListener('click',()=>{
        if(STATE.collapsedGroups.size>0){ STATE.collapsedGroups.clear(); }
        else{
            const list=document.getElementById('enh-nav-section-list');
            if(list)Array.from(list.querySelectorAll('li[data-group-key]')).forEach(li=>STATE.collapsedGroups.add(li.dataset.groupKey));
        }
        STATE.lastActiveSectionIdx=-1;
        /* 分组箭头与标题栏「全部折叠」按钮态都由 applySectionCollapse 按 collapsedGroups 统一同步 */
        applySectionCollapse(); updateActiveSectionHighlight(true); applyGroupToggleState();
    });
    const pinToggle=document.getElementById('enh-nav-section-pin');
    if(pinToggle)pinToggle.addEventListener('click',()=>{
        STATE.sectionPinned=!STATE.sectionPinned;
        GM_setValue('sectionPanelPinned',STATE.sectionPinned);
        syncSectionPinButton();
    });
    const sectionSearch=document.getElementById('enh-nav-section-search');
    if(sectionSearch){
        sectionSearch.addEventListener('input',()=>{
            const nextQ=sectionSearch.value;
            const prevSearching=!!(STATE.sectionQuery||'').trim();
            const nextSearching=!!nextQ.trim();
            STATE.sectionQuery=nextQ;
            STATE.lastActiveSectionIdx=-1;
            /* 进入搜索且目录被上限截断时重建为全量（保证能搜到后面的标题）；清空搜索且搜索期曾全量渲染时重建回上限 */
            if((nextSearching&&!prevSearching&&STATE.sectionHasMore)||(!nextSearching&&prevSearching&&STATE.sectionSearchFullRender)){
                updateSectionNav(true);
            }else{
                applySectionCollapse();
            }
        });
        sectionSearch.addEventListener('keydown',e=>{
            if(e.key!=='Enter'||e.isComposing)return;
            const list=document.getElementById('enh-nav-section-list'); if(!list)return;
            const first=Array.from(list.children).find(li=>li._it&&li.style.display!=='none');
            if(first){ e.preventDefault(); first.click(); }
        });
    }
    document.querySelectorAll('.enh-nav-panel .close-btn').forEach(btn=>btn.addEventListener('click',e=>{
        const pid=e.currentTarget.parentElement.id;
        togglePanel(pid,false);
    }));
    const advEntry=document.getElementById('enh-nav-open-advanced');
    if(advEntry)advEntry.addEventListener('click',()=>openDebugPanel('advanced'));
    bindSettingsControls();
    bindSettingsTabs();
    const hoverArea=document.getElementById('enh-nav-hover-area');
    const container=document.getElementById('enh-nav-container');
    /* 悬停滚轮代理：容器每次新建都绑；hoverArea 是复用的，必须 navBound 守卫，
       否则 UI 重建时 wheel/mouseenter/click 累积 → 滚轮代理成倍转发、泄漏多个 navHideTimer。
       回调里动态取 container（不捕获旧引用），函数存 STATE 供每次新建的容器复用同一对 */
    if(container)container.addEventListener('wheel',onUiWheelForward,{passive:false});
    if(hoverArea&&!hoverArea.dataset.navBound){
        hoverArea.dataset.navBound='1';
        hoverArea.addEventListener('wheel',onUiWheelForward,{passive:false});
        let navHideTimer=null;
        const getC=()=>document.getElementById('enh-nav-container');
        STATE.hoverOpenNav=()=>{
            clearTimeout(navHideTimer);
            const c=getC(); if(!c)return;
            c.classList.remove('hidden'); c.classList.add('enh-nav-open');
        };
        STATE.hoverScheduleNavHide=()=>{
            clearTimeout(navHideTimer);
            navHideTimer=setTimeout(()=>{
                const c=getC(); if(!c)return;
                if(c.matches(':hover')||document.querySelector('.enh-nav-panel.visible'))return;
                c.classList.remove('enh-nav-open');
                if(!STATE.settings.alwaysShowButtons){ c.classList.add('hidden'); hideNavTooltip(); }
            },220);
        };
        /* hover 断链修复：菜单与主按钮之间存在 8px 间隙（右中/右上位置菜单还是
           absolute 定位、完全不在容器盒内），指针跨过去时 :hover 会短暂失效。
           用显式 enh-nav-open + 220ms 延迟收起兜住这段空隙，指针到达菜单即取消。 */
        hoverArea.addEventListener('mouseenter',STATE.hoverOpenNav);
        hoverArea.addEventListener('mouseleave',STATE.hoverScheduleNavHide);
        hoverArea.addEventListener('click',()=>{ if(STATE.settings.alwaysShowButtons)return; STATE.hoverOpenNav(); });
    }
    if(container){
        if(STATE.hoverOpenNav)container.addEventListener('pointerenter',STATE.hoverOpenNav);
        if(STATE.hoverScheduleNavHide)container.addEventListener('pointerleave',STATE.hoverScheduleNavHide);
    }
    if(!STATE.outsideClickBound){
        STATE.outsideClickBound=true;
        document.addEventListener('pointerdown',e=>{
            if(STATE.settings.alwaysShowButtons)return;
            const c=document.getElementById('enh-nav-container');
            const h=document.getElementById('enh-nav-hover-area');
            const debug=document.getElementById('enh-debug-panel');
            if(!c)return;
            if(c.contains(e.target)||(h&&h.contains(e.target))||(debug&&debug.contains(e.target)))return;
            if(document.querySelector('.enh-nav-panel.visible'))return;
            c.classList.add('hidden'); c.classList.remove('enh-nav-open');
            hideNavTooltip();
        },true);
    }
    /* Esc 关闭设置/章节面板（调试面板与下拉有自己的 Esc 处理，且它们 capture 阶段会 stopPropagation 拦在这里之前） */
    if(!STATE.escPanelBound){
        STATE.escPanelBound=true;
        document.addEventListener('keydown',e=>{
            if(e.key!=='Escape'||e.isComposing||e.defaultPrevented)return;
            if(DD&&DD.open)return;
            const vis=document.querySelector('.enh-nav-panel.visible');
            if(!vis)return;
            e.preventDefault();
            togglePanel(vis.id,false);
        });
    }
}
function handleKeyboardShortcuts(e){
    if(e.isComposing)return;
    if(STATE.settings.enableHotkeys===false)return;
    /* 只接受用户选定的修饰键组合；例如选 Ctrl 后 Alt+↑ 不再触发 */
    const mod=STATE.settings.hotkeyModifier||'alt';
    const active={alt:e.altKey,ctrl:e.ctrlKey,shift:e.shiftKey,meta:e.metaKey};
    for(const k of HOTKEY_MODIFIERS){ if(active[k]!==(k===mod))return; }
    if(e.key==='m'||e.key==='M'||e.code==='KeyM'){ e.preventDefault(); toggleDebugMode(); return; }
    if(isEditable(e.target))return;
    if(!STATE.scrollContainer)return;
    const amount=STATE.scrollContainer.clientHeight*0.8;
    /* macOS Option+J/K 会产出 ∆/˚ 等非 ASCII 字符，j/k 必须同时认 e.code */
    if(e.code==='KeyJ'||e.key==='j'||e.key==='J'){ e.preventDefault(); jumpToAdjacentHeading(1); return; }
    if(e.code==='KeyK'||e.key==='k'||e.key==='K'){ e.preventDefault(); jumpToAdjacentHeading(-1); return; }
    switch(e.key){
        case 'ArrowUp': e.preventDefault(); markUserScrollIntent(); if(STATE.isAutoScrolling)toggleAutoScroll(true); safeScrollBy(STATE.scrollContainer,-amount); break;
        case 'ArrowDown': e.preventDefault(); markUserScrollIntent(); if(STATE.isAutoScrolling)toggleAutoScroll(true); safeScrollBy(STATE.scrollContainer,amount); break;
    }
}

/* ============================================================================
   16b. 复制为 Markdown（通用 DOM→MD 转换，best-effort 全平台）
   ============================================================================ */
const MD_BLOCK_TAGS = /^(HTML|BODY|P|DIV|SECTION|ARTICLE|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|DL|DT|DD|FIGURE|FIGCAPTION|HEADER|MAIN)$/;
function mdSkipEl(n){
    if(n.nodeType!==1)return true;
    const tag=n.tagName;
    if(tag==='SCRIPT'||tag==='STYLE'||tag==='HEAD'||tag==='TITLE'||tag==='META'||tag==='LINK'||tag==='BASE'||tag==='SVG'||tag==='BUTTON'||tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||tag==='NOSCRIPT'||tag==='TEMPLATE')return true;
    if(n.getAttribute('aria-hidden')==='true'){
        /* 装饰图标/隐藏副本照常跳过，但不要把包着表格、列表、代码块的整层正文一起丢掉——
           AI Studio 的块级 Markdown 可能包在被标记 aria-hidden 的渲染层里 */
        let semantic=false;
        const semSel='table,ul,ol,pre,blockquote,details,ms-table,ms-list,ms-katex,.katex,.katex-display,.math-inline,.ds-markdown-math,.math-block,math,[role="table"],[role="list"],[role="grid"]';
        try{
            semantic=!!(n.matches&&n.matches(semSel))||!!(n.querySelector&&n.querySelector(semSel));
            if(!semantic&&n.shadowRoot)semantic=!!(n.shadowRoot.querySelector&&n.shadowRoot.querySelector(semSel));
        }catch(e){}
        if(!semantic)return true;
    }
    /* 导出时永远排除脚本自身 UI（整页导出以 html/body 为根且页面没有 main 时，否则设置面板/调试面板/弹窗会被拼进 Markdown） */
    if((n.matches&&n.matches(OWN_UI_SEL))||(n.closest&&n.closest(OWN_UI_SEL)))return true;
    return false;
}
/* 取元素的可见子节点：自定义组件（如 AI Studio 的 ms-table / ms-list）可能把内容放在 Shadow DOM 里。
   有 Shadow DOM 时优先遍历 shadowRoot（<slot> 展开为 assignedNodes），否则走普通 childNodes。 */
function mdSourceNodes(el){
    if(!el)return [];
    try{
        if(el.shadowRoot&&el.shadowRoot.childNodes&&el.shadowRoot.childNodes.length){
            const out=[];
            for(const c of el.shadowRoot.childNodes){
                if(c.nodeType===1&&c.tagName==='SLOT'&&c.assignedNodes){
                    const an=c.assignedNodes({flatten:true});
                    if(an&&an.length){ for(const a of an)out.push(a); continue; }
                }
                out.push(c);
            }
            if(out.some(n=>n.nodeType===1||(n.nodeValue||'').trim()))return out;
        }
    }catch(e){}
    return Array.from(el.childNodes||[]);
}
function mdBlockishTag(tag){
    return MD_BLOCK_TAGS.test(tag)||tag==='PRE'||tag==='TABLE'||tag==='UL'||tag==='OL'||tag==='BLOCKQUOTE'||tag==='HR'||tag==='DETAILS';
}
/* 判断元素内部（含深层 inline 包装/Shadow DOM）是否含块级结构；用于阻止 <span><ul>/<table> 被 mdInlineNode 拍平或丢失结构 */
function mdHasBlockDescendant(el,depth){
    if(!el||(depth||0)>20)return false;
    for(const n of mdSourceNodes(el)){
        if(n.nodeType!==1)continue;
        if(mdSkipEl(n))continue;
        const tag=n.tagName;
        /* ms-katex 内层虽然是 <pre> 渲染结构，但它属于行内/独立公式，不是代码块 */
        if(tag==='MS-KATEX'){ if(mdMsKatexBlock(n))return true; continue; }
        /* ms-cmark-node 是 AI Studio 的透明包装层（会出现在 strong/em/span 里），只按其真实子结构判断块/行内 */
        if(mdBlockishTag(tag)||isBlockMathEl(n))return true;
        if(tag.indexOf('-')>0&&tag!=='MS-CMARK-NODE'&&!mdCustomTagIsInline(n))return true;
        if(mdHasBlockDescendant(n,(depth||0)+1))return true;
    }
    return false;
}
/* KaTeX 特判：视觉层是 aria-hidden 的 katex-html，语义源码在 annotation[x-tex] */
function mdKatexFindInShadow(root, sel, depth){
    if(!root||depth>8)return null;
    try{
        const nodes=root.querySelectorAll?root.querySelectorAll('*'):[];
        for(const el of nodes){
            if(!el.shadowRoot)continue;
            const hit=el.shadowRoot.querySelector&&el.shadowRoot.querySelector(sel);
            if(hit)return hit;
            const found=mdKatexFindInShadow(el.shadowRoot,sel,depth+1);
            if(found)return found;
        }
    }catch(e){}
    return null;
}
function mdKatexFind(n, sel){
    if(!n)return null;
    try{ if(n.querySelector){ const hit=n.querySelector(sel); if(hit)return hit; } }catch(e){}
    try{ if(n.shadowRoot){ const hit=n.shadowRoot.querySelector&&n.shadowRoot.querySelector(sel); if(hit)return hit; } }catch(e){}
    if(n.querySelector){ const hit=mdKatexFindInShadow(n,sel,0); if(hit)return hit; }
    if(n.shadowRoot){ const hit=mdKatexFindInShadow(n.shadowRoot,sel,0); if(hit)return hit; }
    return null;
}
function mdKatexShadowText(root){
    let out='';
    const walk=node=>{
        if(!node)return;
        if(node.nodeType===3){ out+=node.nodeValue||''; return; }
        if(node.nodeType===1){
            const tag=node.tagName;
            if(tag==='STYLE'||tag==='SCRIPT'||tag==='LINK'||tag==='NOSCRIPT'||tag==='TEMPLATE'||tag==='BUTTON')return;
            const cl=node.classList;
            if(cl&&(cl.contains('katex-html')||cl.contains('katex-copy-btn')))return;
        }
        if(node.childNodes)for(const ch of node.childNodes)walk(ch);
    };
    walk(root);
    return out.replace(/\s+/g,' ').trim();
}
function mdKatex(n, block){
    const isBlock=!!block||isBlockMathEl(n);
    let tex='';
    try{ tex=(n.getAttribute&&n.getAttribute('data-math'))||''; }catch(e){}
    if(!tex){ const carrier=mdKatexFind(n,'[data-math]'); if(carrier)tex=carrier.getAttribute('data-math')||''; }
    if(!tex){ const ann=mdKatexFind(n,'annotation[encoding="application/x-tex"]'); if(ann)tex=ann.textContent||''; }
    if(!tex){
        /* 渲染层兜底：KaTeX 的 .katex-html 是 .katex-mathml 的视觉副本，直接读整块 textContent 会把公式拼两遍；剔除视觉层再读 */
        let src=n;
        try{
            if(n.cloneNode){ const cl=n.cloneNode(true); if(cl.querySelectorAll)cl.querySelectorAll('.katex-html').forEach(x=>x.remove()); src=cl; }
        }catch(e){ src=n; }
        tex=(src.textContent||'').replace(/\s+/g,' ').trim();
        /* Shadow DOM 里的公式组件（如 AI Studio ms-katex）textContent 不含影子树，遍历影子树并剔除视觉层 */
        if(!tex&&n.shadowRoot){
            try{ tex=mdKatexShadowText(n.shadowRoot); }catch(e){}
        }
    }
    tex=String(tex).trim();
    if(!tex)return '';
    return isBlock?'$$\n'+tex+'\n$$':'$'+tex+'$';
}
/* AI Studio 新版公式组件：<ms-katex data-display-mode="false" class="inline"><pre>...</pre></ms-katex> */
function mdMsKatexBlock(n){
    if(!n||n.tagName!=='MS-KATEX')return false;
    const mode=n.getAttribute&&n.getAttribute('data-display-mode');
    if(mode==='true')return true;
    if(mode==='false')return false;
    try{
        if(n.classList&&n.classList.contains('inline'))return false;
        if(n.querySelector&&n.querySelector('.katex-display'))return true;
        if(n.shadowRoot&&n.shadowRoot.querySelector&&n.shadowRoot.querySelector('.katex-display'))return true;
    }catch(e){}
    return false;
}
function mdEscapeText(s){
    /* 文本节点按字面量导出：转义会被 Markdown 重新解释的强调/代码/链接标记与 HTML 片段，
       保留 a < b、$x < y$ 与代码块/公式（它们不走这里） */
    let t=String(s==null?'':s);
    t=t.replace(/\\/g,'\\\\').replace(/\*/g,'\\*').replace(/`/g,'\\`').replace(/\[/g,'\\[').replace(/\]/g,'\\]');
    t=t.replace(/_/g,(m,i,str)=>{
        const prev=str[i-1]||'', next=str[i+1]||'';
        return /[A-Za-z0-9]/.test(prev)&&/[A-Za-z0-9]/.test(next)?'_':'\\_';
    });
    t=t.replace(/&(?=(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]+);)/g,'&amp;');
    t=t.replace(/<(?=\/?[A-Za-z][A-Za-z0-9:-]*(?:\s|\/?>|:)|!--|![A-Z])/g,'&lt;');
    t=t.replace(/(^|\n)([ \t]{0,3})(#{1,6}|>|[-+])(?=[ \t]|$)/g,'$1$2\\$3');
    t=t.replace(/(^|\n)([ \t]{0,3})(\d+)\.(?=[ \t])/g,'$1$2$3\\.');
    return t;
}
function mdSingleLine(s){
    return String(s||'').replace(/\\\n[ \t]*/g,'<br>').replace(/\n+/g,' ');
}
function mdTextNode(n){
    let v=n.nodeValue||'';
    let pre=false;
    if(v.indexOf('\n')>=0){
        try{
            const p=n.parentElement;
            const ws=p?getComputedStyle(p).whiteSpace:'';
            pre=ws==='pre-wrap'||ws==='pre-line'||ws==='break-spaces'||ws==='pre';
        }catch(e){}
    }
    v=mdEscapeText(v);
    if(pre)v=v.replace(/\r?\n/g,'\\\n'); /* pre-wrap 文本里的换行是真实换行，导成 CommonMark 硬换行 */
    return v;
}
function mdWrapInline(inner, mark){
    const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
    if(!m||!m[2])return inner;
    return m[1]+mark+m[2]+mark+m[3];
}
function mdWrapHtmlInline(inner, tag){
    const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
    if(!m||!m[2])return inner;
    return m[1]+'<'+tag+'>'+m[2]+'</'+tag+'>'+m[3];
}
function mdInlineNode(n, skipBlocks){
    if(n.nodeType===3)return mdTextNode(n);
    if(mdSkipEl(n))return '';
    const cl=n.classList;
    const tag=n.tagName;
    if(skipBlocks&&(tag==='UL'||tag==='OL'||tag==='PRE'||tag==='TABLE'||tag==='BLOCKQUOTE'||tag==='MS-CODE-BLOCK'||/^H[1-6]$/.test(tag)))return '';
    if(tag==='MS-KATEX'){
        const block=mdMsKatexBlock(n), tex=mdKatex(n,block);
        return block?'\n\n'+tex+'\n\n':tex;
    }
    if(isBlockMathEl(n))return '\n\n'+mdKatex(n,true)+'\n\n';
    if(cl&&(cl.contains('katex')||cl.contains('math-inline')))return mdKatex(n,false);
    if(tag==='SPAN'&&cl&&cl.contains('inline-code'))return mdInlineCode(n.textContent||'');
    if(tag==='BR')return '\\\n';
    if(tag==='IMG'){
        const src=(n.getAttribute('src')||'').trim();
        if(!src)return '';
        const alt=(n.getAttribute('alt')||'').replace(/\s+/g,' ').replace(/\\/g,'\\\\').replace(/\[/g,'\\[').replace(/\]/g,'\\]');
        return '!['+alt+'](<'+src+'>)';
    }
    const inner=mdInline(n,skipBlocks);
    if(tag==='STRONG'||tag==='B')return mdWrapInline(inner,'**');
    if(tag==='EM'||tag==='I')return mdWrapInline(inner,'*');
    if(tag==='DEL'||tag==='S'||tag==='STRIKE')return mdWrapInline(inner,'~~');
    if(tag==='SUP'||tag==='SUB'||tag==='MARK'||tag==='KBD'||tag==='U'||tag==='INS')return mdWrapHtmlInline(inner,tag.toLowerCase());
    if(tag==='CODE')return mdInlineCode(n.textContent||'');
    if(tag==='A'){
        const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
        const at=m?m[2]:inner.trim();
        if(!at)return inner;
        const href=(n.getAttribute('href')||'').trim();
        if(!href)return inner; /* 无 href 不输出 [text](<>)；有 href 用 <url> 包裹，含空格/括号不破坏 markdown */
        /* AI Studio 的 grounding 引用/来源/搜索建议链接是 google 重定向（url?sa=E / search? / vertexaisearch），
           站点原生复制会整条略去；这里返回哨兵，由 aiStudioPolishMd 连同两侧空方括号/整行来源项一起清掉 */
        if(STATE.currentPlatform==='aistudio'&&mdIsAistudioGroundingHref(href))return '\uE001';
        return (m?m[1]:'')+'['+at+'](<'+href+'>)'+(m?m[3]:'');
    }
    /* 站点用样式而不是 <em>/<i> 表示斜体（如 AI Studio 的 ms-cmark-node）：按计算样式补 *…*；
       父级同为斜体时不重复包一层 */
    let out=inner;
    if(out&&!/^\s*\*[\s\S]*\*\s*$/.test(out)){
        try{
            const fs=getComputedStyle(n).fontStyle;
            if(fs==='italic'||fs==='oblique'){
                const p=n.parentElement;
                const ps=p?getComputedStyle(p).fontStyle:'normal';
                if(ps!=='italic'&&ps!=='oblique')out=mdWrapInline(out,'*');
            }
        }catch(e){}
    }
    return out;
}
function mdIsAistudioGroundingHref(href){
    if(!href)return false;
    if(/^https?:\/\/vertexaisearch\.cloud\.google\.com\//i.test(href))return true;
    if(/^https?:\/\/(?:www\.)?google\.[A-Za-z.]+\/url\?(?:[^#\s]*&)?sa=E(?:&|#|$)/i.test(href))return true;
    if(/^https?:\/\/(?:www\.)?google\.[A-Za-z.]+\/search\?[^\s]*client=app-vertex-grounding/i.test(href))return true;
    return false;
}
function mdInline(el, skipBlocks){
    let s='';
    for(const n of mdSourceNodes(el))s+=mdInlineNode(n,skipBlocks);
    return s;
}
function mdCodeLang(pre){
    const code=pre.querySelector('code')||pre;
    const attrOf=(el,names)=>{
        if(!el||!el.getAttribute)return '';
        for(const name of names){
            const v=el.getAttribute(name);
            if(v&&/^[\w+#.-]+$/.test(v.trim()))return v.trim();
        }
        return '';
    };
    const langAttrs=['data-language','data-lang','data-code-language','data-highlight-language'];
    let lang=attrOf(code,langAttrs)||attrOf(pre,langAttrs);
    if(!lang){
        try{
            const host=pre.closest&&pre.closest('ms-code-block');
            if(host)lang=attrOf(host,['language','data-language','data-lang','data-code-language']);
            if(!lang&&pre.getRootNode){
                const root=pre.getRootNode();
                const sh=root&&root.host;
                if(sh&&sh.tagName==='MS-CODE-BLOCK')lang=attrOf(sh,['language','data-language','data-lang','data-code-language']);
            }
        }catch(e){}
    }
    if(lang)return lang;
    const cls=(code.className||'')+' '+(pre.className||'');
    const m=/(?:language-|lang-|highlight-source-)([\w+#.-]+)/.exec(cls);
    return m?m[1]:'';
}
/* 行内代码：内容含反引号时按 CommonMark 用更长的反引号串包裹，首尾是反引号/空白时两侧补空格 */
function mdInlineCode(text){
    let max=0; const re=/`+/g; let m;
    while((m=re.exec(text)))if(m[0].length>max)max=m[0].length;
    if(max===0&&!/^\s|\s$/.test(text)&&!/\r|\n/.test(text))return '`'+text+'`';
    const fence='`'.repeat(Math.max(2,max+1));
    const pad=/^`|`$|^\s|\s$/.test(text)?' ':'';
    return fence+pad+text+pad+fence;
}
/* 围栏长度自适应：取内容中最长反引号串 + 1（至少 3） */
function mdFenceFor(text){
    let max=0; const re=/`+/g; let m;
    while((m=re.exec(text)))if(m[0].length>max)max=m[0].length;
    return '`'.repeat(Math.max(3,max+1));
}
function mdPre(pre, langOverride){
    const code=pre.querySelector('code');
    const text=((code?code.textContent:pre.textContent)||'').replace(/^\r?\n/,'').replace(/\s+$/,'');
    const fence=mdFenceFor(text);
    const lang=langOverride!==undefined?langOverride:mdCodeLang(pre);
    return fence+lang+'\n'+text+'\n'+fence+'\n\n';
}
function mdFindFirst(el, tag, depth){
    if(!el||(depth||0)>10)return null;
    for(const n of mdSourceNodes(el)){
        if(n.nodeType!==1)continue;
        if(n.tagName===tag)return n;
        const hit=mdFindFirst(n,tag,(depth||0)+1);
        if(hit)return hit;
    }
    return null;
}
/* AI Studio 会把 ms-cmark-node 插在 table/tr 甚至 ul/li 之间（如 <table><ms-cmark-node><tr>…），
   原生的 tbl.rows / tr.cells / list.children 只看直接子级会全部漏掉；沿透明包装层取结构的真实后代 */
function mdTableRows(tbl){
    const rows=[];
    const visit=el=>{
        for(const n of mdSourceNodes(el)){
            if(n.nodeType!==1)continue;
            const tag=n.tagName;
            if(tag==='TR'){rows.push(n);continue;}
            if(tag==='MS-CMARK-NODE'||tag==='THEAD'||tag==='TBODY'||tag==='TFOOT')visit(n);
        }
    };
    visit(tbl);
    return rows;
}
function mdTableCells(tr){
    const cells=[];
    const visit=el=>{
        for(const n of mdSourceNodes(el)){
            if(n.nodeType!==1)continue;
            const tag=n.tagName;
            if(tag==='TD'||tag==='TH'){cells.push(n);continue;}
            if(tag==='MS-CMARK-NODE')visit(n);
        }
    };
    visit(tr);
    return cells;
}
function mdMathPipeKeepVerts(body){
    let out='';
    for(let i=0;i<body.length;i++){
        if(body[i]==='|'){
            let bs=0,j=i-1; while(j>=0&&body[j]==='\\'){bs++;j--;}
            if(bs%2===0){ out+='\\vert{}'; continue; }
        }
        out+=body[i];
    }
    return out;
}
function mdEscapeTablePipes(text){
    const s=String(text||'');
    let out='', i=0;
    while(i<s.length){
        if(s[i]==='$'){
            const delim=s[i+1]==='$'?'$$':'$';
            let j=s.indexOf(delim,i+delim.length);
            while(j>=0){
                let bs=0,k=j-1; while(k>=0&&s[k]==='\\'){bs++;k--;}
                if(bs%2===1)j=s.indexOf(delim,j+delim.length); else break;
            }
            if(j>=0){
                out+=delim+mdMathPipeKeepVerts(s.slice(i+delim.length,j))+delim;
                i=j+delim.length;
                continue;
            }
        }
        let next=s.indexOf('$',i+1);
        if(next<0)next=s.length;
        const seg=s.slice(i,next);
        let plain='';
        for(let k=0;k<seg.length;k++){
            if(seg[k]==='|'){
                let bs=0,j=k-1; while(j>=0&&seg[j]==='\\'){bs++;j--;}
                if(bs%2===0){ plain+='\\|'; continue; }
            }
            plain+=seg[k];
        }
        out+=plain;
        i=next;
    }
    return out;
}
function mdTable(tbl){
    const rows=mdTableRows(tbl);
    if(!rows.length)return '';
    /* 表格单元格不能出现裸 |；公式里的裸 | 若转成 \| 会被 TeX 当成双竖线（范数），改用 \vert 保留绝对值语义 */
    const cellsOf=tr=>mdTableCells(tr).map(td=>mdSingleLine(mdEscapeTablePipes(mdInline(td))).trim()||' ');
    /* 已知限制：markdown 表格语法强制表头，无表头表格会把首行当列名（best-effort 接受） */
    const head=cellsOf(rows[0]);
    /* 列对齐还原：读首行数据单元格（无数据行时读表头）的计算 text-align，输出 :--- / :---: / ---: / --- */
    const alignRow=mdTableCells(rows.length>1?rows[1]:rows[0]);
    const aligns=head.map((_,ci)=>{
        const td=alignRow[ci];
        if(!td)return '---';
        let ta=''; try{ ta=(getComputedStyle(td).textAlign||'').toLowerCase(); }catch(e){}
        if(ta==='center')return ':---:';
        if(ta==='right'||ta==='end')return '---:';
        if(ta==='left')return ':---';
        return '---';
    });
    const lines=['| '+head.join(' | ')+' |','| '+aligns.join(' | ')+' |'];
    for(const tr of rows.slice(1))lines.push('| '+cellsOf(tr).join(' | ')+' |');
    return lines.join('\n')+'\n\n';
}
/* 列表项行内化：折叠空白但保留块级公式 $$...$$ 的内部换行（直接 \s+ 折叠会把公式压成单行） */
function mdListItemText(el){
    const raw=mdInline(el,true).replace(/\\\n/g,'\uE000');
    return raw.split(/(\$\$[\s\S]*?\$\$)/g).map((seg,i)=>{
        if(i%2===1)return '\n'+seg.trim()+'\n';
        return seg.replace(/\s+/g,' ').replace(/\uE000/g,'\\\n');
    }).join('').replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function mdListItems(list){
    const items=[];
    const visit=el=>{
        for(const n of mdSourceNodes(el)){
            if(n.nodeType!==1)continue;
            if(n.tagName==='LI'){items.push(n);continue;}
            if(n.tagName==='MS-CMARK-NODE')visit(n);
        }
    };
    visit(list);
    return items;
}
function mdBlockquote(el){
    const bq=mdBlocks(el,true).trim();
    return bq?bq.split('\n').map(l=>l?'> '+l:'>').join('\n')+'\n\n':'';
}
function mdList(list,baseIndent){
    const ordered=list.tagName==='OL';
    const startAttr=ordered?parseInt(list.getAttribute('start'),10):NaN;
    let idx=Number.isFinite(startAttr)?startAttr:1;
    const out=[];
    const indent=baseIndent||'';
    const indentBlock=(md,pad)=>md.replace(/\n+$/,'').split('\n').map(line=>line?pad+line:line).join('\n');
    for(const li of mdListItems(list)){
        let marker;
        if(ordered){
            const vAttr=parseInt(li.getAttribute('value'),10);
            if(Number.isFinite(vAttr))idx=vAttr;
            marker=idx+'. ';
            idx++;
        }else marker='- ';
        /* 续行缩进取当前列表标记宽度：1. 需要 3 格、12. 需要 4 格，固定 2 格会让代码块/子列表跑出有序列表 */
        const contentIndent=indent+' '.repeat(marker.length);
        /* GFM 任务列表：DOM 里的禁用 checkbox 会被跳过，这里还原成 [x] / [ ] 前缀 */
        let taskPrefix='';
        try{
            let cb=li.querySelector&&li.querySelector('input[type="checkbox"]');
            if(!cb){ const found=mdFindFirst(li,'INPUT',0); if(found&&(found.getAttribute('type')||'').toLowerCase()==='checkbox')cb=found; }
            if(cb)taskPrefix=(cb.checked||cb.hasAttribute('checked'))?'[x] ':'[ ] ';
        }catch(e){}
        const text=mdListItemText(li);
        /* 块级公式的后续行按当前项内容缩进续行，保持公式留在列表项内 */
        const cont=text.replace(/\n/g,'\n'+contentIndent);
        out.push(indent+marker+taskPrefix+cont);
        /* 递归提取嵌套列表/代码/表格（支持 div 包装层与自定义组件 Shadow DOM）：子列表自带缩进，
           pre/table 按当前项内容缩进续行，否则代码块/表格会跑出列表层级 */
        const itemHasText=!!text;
        const pushBlock=md=>{
            /* 表格/代码块/引用等块级子内容前留空行：表格在不少 Markdown 实现里不能直接打断段落 */
            if(itemHasText&&out.length&&out[out.length-1]!=='')out.push('');
            out.push(md);
        };
        const collectBlocks=(container)=>{
            for(const n of mdSourceNodes(container)){
                if(n.nodeType!==1)continue;
                if(mdSkipEl(n))continue;
                if(n.tagName==='MS-KATEX')continue;
                if(n.tagName==='UL'||n.tagName==='OL')out.push(mdList(n,contentIndent).replace(/\n+$/,''));
                else if(n.tagName==='PRE')pushBlock(indentBlock(mdPre(n),contentIndent));
                else if(n.tagName==='TABLE')pushBlock(indentBlock(mdTable(n),contentIndent));
                else if(n.tagName==='BLOCKQUOTE')pushBlock(indentBlock(mdBlockquote(n),contentIndent));
                else if(n.tagName==='MS-CODE-BLOCK'){
                    const pre=mdFindFirst(n,'PRE',0);
                    pushBlock(indentBlock(pre?mdPre(pre,mdCodeLang(pre)||mdCodeLang(n)||undefined):mdBlocks(n,true),contentIndent));
                }
                else if(n.tagName==='HR')pushBlock(contentIndent+'---');
                else if(/^H[1-6]$/.test(n.tagName)){
                    const t=mdSingleLine(mdInline(n)).trim();
                    if(t)pushBlock(contentIndent+'#'.repeat(+n.tagName[1])+' '+t);
                }else{
                    const kids=mdSourceNodes(n);
                    if(kids&&kids.some(k=>k.nodeType===1))collectBlocks(n);
                }
            }
        };
        collectBlocks(li);
    }
    return out.length?out.join('\n')+'\n\n':'';
}
function mdCustomTagIsInline(el){
    if(!el||!el.isConnected)return false;
    try{
        const d=getComputedStyle(el).display||'';
        return d==='inline'||d.indexOf('inline-')===0||d==='ruby'||d==='ruby-base'||d==='ruby-text';
    }catch(e){ return false; }
}
function mdBlocks(el,inMsg){
    let md='', buf='';
    const flush=()=>{
        const t=buf.replace(/[ \t\r]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
        buf=''; if(t)md+=t+'\n\n';
    };
    let thinkSel=null;
    try{ thinkSel=thinkMsgSelector(); }catch(e){}
    for(const n of mdSourceNodes(el)){
        if(n.nodeType===3){buf+=mdTextNode(n);continue;}
        if(mdSkipEl(n))continue;
        /* 思考过程容器导出为 <details>：先于角色判定，避免思考块被外层 AI 消息选择器吞掉后变成无归属的折叠块 */
        if(thinkSel&&typeof n.matches==='function'&&n.matches(thinkSel)){
            flush();
            const body=mdBlocks(n,true).replace(/\n{3,}/g,'\n\n').trim();
            if(body)md+='<details>\n<summary>'+t('mdLabelThink')+'</summary>\n\n'+body+'\n\n</details>\n\n';
            continue;
        }
        /* 角色标注：整页导出遇到用户/AI 消息元素时先写角色标签 */
        if(!inMsg){
            const role=msgRoleOf(n);
            if(role){
                flush();
                const body=mdBlocks(n,true).replace(/\n{3,}/g,'\n\n').trim();
                if(body)md+='**'+t(role==='user'?'mdLabelUser':'mdLabelAI')+'**\n\n'+body+'\n\n';
                continue;
            }
        }
        const isBlockMath=isBlockMathEl(n);
        if(isBlockMath){flush();md+=mdKatex(n,true)+'\n\n';continue;}
        if(n.classList.contains('katex')||n.classList.contains('math-inline')){buf+=mdKatex(n,false)+' ';continue;}
        const tag=n.tagName;
        if(tag==='MS-KATEX'){
            if(mdMsKatexBlock(n)){flush();md+=mdKatex(n,true)+'\n\n';}
            else buf+=mdKatex(n,false);
            continue;
        }
        if(tag==='PRE'){flush();md+=mdPre(n);continue;}
        if(tag==='MS-CODE-BLOCK'){
            /* AI Studio 代码块组件可能把 <pre> 与语言栏放在 Shadow DOM 里：只取代码本体与语言，跳过工具栏文字 */
            flush();
            const pre=mdFindFirst(n,'PRE',0);
            md+=pre?mdPre(pre,mdCodeLang(pre)||mdCodeLang(n)||undefined):mdBlocks(n,inMsg);
            continue;
        }
        if(tag==='TABLE'){flush();md+=mdTable(n);continue;}
        if(tag==='UL'||tag==='OL'){flush();md+=mdList(n,'');continue;}
        if(/^H[1-6]$/.test(tag)){flush();const t=mdSingleLine(mdInline(n)).trim();if(t)md+='#'.repeat(+tag[1])+' '+t+'\n\n';continue;}
        if(tag==='BLOCKQUOTE'){flush();md+=mdBlockquote(n);continue;}
        if(tag==='HR'){flush();md+='---\n\n';continue;}
        if(tag==='DETAILS'){
            /* 原生折叠块保留 <details>/<summary> 结构（摘要取首个子 summary，其余内容递归转换） */
            flush();
            let sumEl=null;
            for(const ch of n.children||[]){ if(ch.tagName==='SUMMARY'){ sumEl=ch; break; } }
            let body='';
            try{
                const cl=n.cloneNode(true);
                Array.from(cl.children||[]).forEach(ch=>{ if(ch.tagName==='SUMMARY')ch.remove(); });
                body=mdBlocks(cl,true).replace(/\n{3,}/g,'\n\n').trim();
            }catch(e){ body=mdBlocks(n,true).replace(/\n{3,}/g,'\n\n').trim(); }
            const sumTxt=sumEl?mdSingleLine(mdInline(sumEl)).trim():'';
            md+='<details>\n<summary>'+(sumTxt||t('mdLabelThink'))+'</summary>\n\n'+(body?body+'\n\n':'')+'</details>\n\n';
            continue;
        }
        /* Web Component（标签名带 '-'，如 Gemini 的 <model-thoughts>/<user-query>/<code-block>）默认按块容器递归，
           但站点明确设为 inline 的引用角标等保持行内，避免把整段话拆行；内部段落/列表/公式结构在块模式下保留 */
        if(tag.indexOf('-')>0){
            /* AI Studio 的 ms-cmark-node 是透明包装层：即使站点给它的 display 是 block，
               strong/em/span 里的内联 cmark-node 也不能被当成块级容器拆段；仅当内部确有块级结构时才按块递归 */
            if(tag==='MS-CMARK-NODE'){
                if(mdHasBlockDescendant(n)||!!(n.shadowRoot&&mdSourceNodes(n).length)){ flush(); md+=mdBlocks(n,inMsg); continue; }
                buf+=mdInlineNode(n); continue;
            }
            /* 自定义标签即使被站点设为 inline，只要内部（含 Shadow DOM / 深层 span 包装）含表格/代码/列表等块级结构，
               也按块容器递归，否则表格与列表会被 mdInlineNode 拍平或整块丢失（如 AI Studio 的 ms-cmark-node / ms-table） */
            if(!mdCustomTagIsInline(n)||mdHasBlockDescendant(n)||!!(n.shadowRoot&&mdSourceNodes(n).length)){ flush(); md+=mdBlocks(n,inMsg); continue; }
            buf+=mdInlineNode(n); continue;
        }
        if(MD_BLOCK_TAGS.test(tag)){
            /* 连续 <p>/<div> 必须各自成段：继续塞 buf 会被合并成同一段（段落边界丢失） */
            if(!mdHasBlockDescendant(n)){flush();const t=mdInline(n).trim();if(t)md+=t+'\n\n';continue;}
            flush();md+=mdBlocks(n,inMsg);continue;
        }
        /* 普通 inline 标签里若包着表格/列表等块级结构（Angular 的 span.ng-star-inserted 很常见），按块容器递归 */
        if(mdHasBlockDescendant(n)){ flush(); md+=mdBlocks(n,inMsg); continue; }
        /* 未知内联容器也走 mdInlineNode：既保留容器内的加粗/链接/行内公式，也不丢直接子级的 br/img/a/code/strong 语义 */
        buf+=mdInlineNode(n);
    }
    flush();
    return md;
}
/* AI Studio 长对话导出：外层 ms-chat-turn 常驻 DOM，内层虚拟化会卸载离屏 turn 的
   .turn-content / ms-prompt-chunk，只留高度占位；直接读当前 DOM 只能拿到视口内内容。
   这里逐轮 scrollIntoView 触发挂载并缓存转换结果，按 user / thought-only / reply
   状态机合并成完整对话，最后恢复原滚动位置；不调用站点私有接口。 */
function aiStudioSleep(ms){ return exportSleep(ms); }
function aiStudioTurns(c){
    const scope=c.querySelector('ms-chat-session')||document.querySelector('ms-chat-session')||c;
    return Array.from(scope.querySelectorAll('ms-chat-turn')).filter(el=>!(el.closest&&el.closest(OWN_UI_SEL)));
}
function aiStudioTurnMounted(turn){
    const pc=turn.querySelector('ms-prompt-chunk');
    if(!pc)return false;
    if(pc.querySelector('ms-text-chunk,ms-thought-chunk,ms-thought-activity-chunk,ms-agent-activity-steps,ms-image-chunk,ms-file-chunk,img'))return true;
    return !!(pc.textContent||'').trim();
}
function aiStudioScrollTurn(turn,block){
    try{ turn.scrollIntoView({block:block||'center',behavior:'instant'}); }
    catch(e){ try{ turn.scrollIntoView({block:block||'center'}); }catch(e2){} }
}
async function aiStudioWaitTurnMounted(turn,timeoutMs){
    const half=Date.now()+Math.floor(timeoutMs/2);
    while(Date.now()<half){
        if(aiStudioTurnMounted(turn))return true;
        await aiStudioSleep(60);
    }
    /* 长时间未挂载时再贴顶滚一次，触发内层组件重新计算可视区 */
    aiStudioScrollTurn(turn,'start');
    const end=Date.now()+Math.floor(timeoutMs/2);
    while(Date.now()<end){
        if(aiStudioTurnMounted(turn))return true;
        await aiStudioSleep(60);
    }
    return aiStudioTurnMounted(turn);
}
function aiStudioIsThoughtOnly(model){
    let thinkSel='';
    try{ thinkSel=thinkMsgSelector(); }catch(e){}
    const chunks=Array.from(model.querySelectorAll('ms-text-chunk'));
    if(chunks.length){
        return chunks.every(ch=>{ try{ return !!(thinkSel&&ch.closest(thinkSel)); }catch(e){ return false; } });
    }
    const cl=model.cloneNode(true);
    try{ if(thinkSel)cl.querySelectorAll(thinkSel).forEach(x=>x.remove()); }catch(e){}
    cl.querySelectorAll('.author-label,.actions-container,button,[role="button"],svg').forEach(x=>x.remove());
    if(cl.querySelector('table,pre,img,ms-code-block,ms-table,ms-image-chunk,ms-file-chunk'))return false;
    return !(cl.textContent||'').trim();
}
function aiStudioTopPromptChunks(container,turn){
    const out=[];
    for(const el of container.querySelectorAll('ms-prompt-chunk')){
        if(el.closest('ms-chat-turn')!==turn)continue;
        let nested=false, p=el.parentElement;
        while(p&&p!==container){
            if(p.tagName==='MS-PROMPT-CHUNK'){ nested=true; break; }
            p=p.parentElement;
        }
        if(!nested)out.push(el);
    }
    return out;
}
function aiStudioContainerMd(container,turn){
    let md='';
    const chunks=aiStudioTopPromptChunks(container,turn);
    for(const chunk of chunks){
        const part=mdBlocks(chunk,true).replace(/\n{3,}/g,'\n\n').trim();
        if(part)md+=part+'\n\n';
    }
    /* 表格/列表等块级 chunk 可能是 ms-prompt-chunk 的兄弟节点（不包在 prompt chunk 里），
       单独摘出 prompt chunk 之外剩余的块追加，避免整块表格/列表被漏掉 */
    if(chunks.length){
        try{
            const scope=container.querySelector('.turn-content')||container;
            const cl=scope.cloneNode(true);
            cl.querySelectorAll('ms-prompt-chunk').forEach(x=>x.remove());
            cl.querySelectorAll('.author-label,.actions-container,.token-count,button,[role="button"],svg').forEach(x=>x.remove());
            const extra=mdBlocks(cl,true).replace(/\n{3,}/g,'\n\n').trim();
            if(extra)md=(md?md+'\n\n':'')+extra+'\n\n';
        }catch(e){}
    }
    if(!md){
        /* 站点结构变化导致找不到 ms-prompt-chunk 时的兜底：去掉作者标签和操作区再转 */
        try{
            const cl=container.cloneNode(true);
            cl.querySelectorAll('.author-label,.actions-container,button,[role="button"],svg').forEach(x=>x.remove());
            md=mdBlocks(cl,true).replace(/\n{3,}/g,'\n\n').trim();
        }catch(e){}
    }
    return aiStudioPolishMd(md.trim());
}
/* AI Studio DOM 导出后处理（对照站点原生「Copy as Markdown」实测输出）：
   1) 清掉文件处理面板残留（Extracting / Generated File … / 纯 token 计数行）和 grounding 链接丢弃后留下的哨兵与空方括号；
   2) 站点代码块把语言名渲染成独立一行（Js / Xml / Text），并回 ```lang 围栏 */
const AISTUDIO_FENCE_LANGS={js:1,javascript:1,ts:1,typescript:1,python:1,py:1,json:1,xml:1,html:1,css:1,scss:1,less:1,sass:1,sql:1,bash:1,sh:1,shell:1,c:1,'c++':1,'c#':1,java:1,go:1,rust:1,ruby:1,php:1,swift:1,kotlin:1,yaml:1,yml:1,toml:1,markdown:1,md:1,text:1,plaintext:1,dockerfile:1,diff:1,graphql:1,svg:1,tsx:1,jsx:1,vue:1,perl:1,lua:1,scala:1,dart:1,powershell:1};
function aiStudioPolishMd(md){
    let s=String(md||'');
    /* 行内引用：两侧方括号可能已被转义成 \[ \] */
    s=s.replace(/\\?\[\uE001\\?\]/g,'');
    const lines=s.split('\n'), out=[];
    let fence=null; /* 当前所在代码围栏的标记串；null 表示在围栏外 */
    for(let i=0;i<lines.length;i++){
        const line=lines[i];
        const fm=/^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
        if(fence){
            out.push(line);
            if(fm&&fm[1][0]===fence[0]&&fm[1].length>=fence.length&&!fm[2].trim())fence=null;
            continue;
        }
        if(fm){ fence=fm[1]; out.push(line); continue; }
        /* 语言标签被站点渲染成独立段落：并回紧随其后的无语言围栏 */
        const lm=/^[ \t]*([A-Za-z][A-Za-z+#]{0,11})[ \t]*$/.exec(line);
        if(lm&&i+2<lines.length&&!lines[i+1].trim()){
            const nm=/^([ \t]*)(`{3,}|~{3,})[ \t]*$/.exec(lines[i+2]);
            const low=lm[1].toLowerCase();
            if(nm&&AISTUDIO_FENCE_LANGS[low]){
                fence=nm[2];
                out.push(nm[1]+nm[2]+low);
                i+=2;
                continue;
            }
        }
        /* 文件处理面板残留 / 只剩 grounding 链接的整项（代码围栏内不碰） */
        if(/^[ \t]*(?:[-*+]|\d+\.)?[ \t]*(?:\uE001[ \t]*)+$/.test(line))continue;
        const t=line.trim().replace(/\\$/,'').trim(); /* mdBlocks 的硬换行会给行尾留一个 \ */
        if(t&&(/^\d[\d,]*\s*tokens?$/i.test(t)||t==='Extracting'||/^Generated File\s+.+\.[A-Za-z0-9]+$/.test(t)))continue;
        out.push(line);
    }
    return out.join('\n').replace(/\uE001/g,'').replace(/\n{3,}/g,'\n\n').trim();
}
function aiStudioFindRoleEl(turn,sel){
    if(!turn||!sel)return null;
    try{ if(turn.matches&&turn.matches(sel))return turn; }catch(e){}
    try{
        return Array.from(turn.querySelectorAll(sel)).find(el=>{
            try{ return el.closest('ms-chat-turn')===turn; }catch(e){ return false; }
        })||null;
    }catch(e){ return null; }
}
const AISTUDIO_USER_SEL='.chat-turn-container.user,.user-prompt-container,[data-turn-role="User" i]';
const AISTUDIO_MODEL_SEL='.chat-turn-container.model,.model-prompt-container,[data-turn-role="Model" i]';
/* 真实 AI Studio 外层 ms-chat-turn 自身挂 user-turn / model-turn 与 has-turn-container；
   取不到角色时返回 null，由 aiStudioExtractTurnRecord 按内部容器兜底判定 */
function aiStudioShellRole(turn){
    if(!turn)return null;
    const cl=turn.classList;
    const dr=(turn.getAttribute&&turn.getAttribute('data-turn-role'))||'';
    if(cl&&(cl.contains('user')||cl.contains('user-turn')))return 'user';
    if(cl&&(cl.contains('model')||cl.contains('model-turn')))return 'model';
    if(/^user$/i.test(dr))return 'user';
    if(/^(model|assistant)$/i.test(dr))return 'model';
    return null;
}
function aiStudioExtractTurnRecord(turn){
    const us=userMsgSelector(), as=aiMsgSelector();
    let userEl=null, modelEl=null;
    try{
        userEl=aiStudioFindRoleEl(turn,us)||aiStudioFindRoleEl(turn,AISTUDIO_USER_SEL);
        modelEl=aiStudioFindRoleEl(turn,as)||aiStudioFindRoleEl(turn,AISTUDIO_MODEL_SEL);
    }catch(e){ return null; }
    /* 内层是 .chat-turn-container.render.user/.model（以及 .user-prompt-container/.model-prompt-container）；
       先认外层壳自带的类名/角色属性，再按命中的内部容器消歧 */
    let role=aiStudioShellRole(turn);
    if(!role){
        if(userEl&&!modelEl)role='user';
        else if(modelEl&&!userEl)role='model';
        else if(userEl&&modelEl){
            try{
                const hasU=!!turn.querySelector('.user-prompt-container');
                const hasM=!!turn.querySelector('.model-prompt-container');
                if(hasU&&!hasM)role='user';
                else if(hasM&&!hasU)role='model';
            }catch(e){}
        }
    }
    if(role==='user'){
        const md=aiStudioContainerMd(userEl||turn,turn);
        return md?{role:'user',md}:null;
    }
    if(role==='model'){
        const target=modelEl||turn;
        const thoughtOnly=aiStudioIsThoughtOnly(target);
        let md=aiStudioContainerMd(target,turn);
        if(!md&&target!==turn)md=aiStudioContainerMd(turn,turn);
        if(!md)return null;
        if(thoughtOnly&&md.indexOf('<details>')<0)md='<details>\n<summary>'+t('mdLabelThink')+'</summary>\n\n'+md+'\n\n</details>';
        return {role:'model',thoughtOnly,md};
    }
    return null;
}
async function aiStudioCaptureTurn(turn,timeoutMs){
    if(!aiStudioTurnMounted(turn)){
        aiStudioScrollTurn(turn,'center');
        await aiStudioWaitTurnMounted(turn,timeoutMs);
        if(!aiStudioTurnMounted(turn))return null;
    }
    return aiStudioExtractTurnRecord(turn);
}
/* AI Studio 顶栏菜单自带的「Copy as Markdown」一次点击即可拿到整段对话文本，
   但站点这份输出有时完整、有时缺模型回复（只剩用户与工具段）。这里只把它当快速通道：
   截获文本后按角色标题行切块并与外层 ms-chat-turn 壳逐位核对，完整才直接采用；
   结构对得上但有缺块时只滚动补抓缺的轮次；对不上/拿不到则照旧逐轮滚动抓取。 */
function aiStudioFindMoreActionsBtns(){
    const out=[];
    const add=el=>{ if(el&&out.indexOf(el)<0&&!el.closest(OWN_UI_SEL))out.push(el); };
    document.querySelectorAll('button[aria-label],[role="button"][aria-label]').forEach(el=>{
        const lab=(el.getAttribute('aria-label')||'').trim();
        if(/^(view more actions|more actions|more options|更多操作|更多选项|查看更多操作)$/i.test(lab))add(el);
    });
    if(!out.length){
        document.querySelectorAll('button[aria-label]').forEach(el=>{
            if(/more actions|更多操作|查看更多/i.test(el.getAttribute('aria-label')||''))add(el);
        });
    }
    return out.filter(el=>el.getClientRects&&el.getClientRects().length);
}
function aiStudioFindCopyMdItem(){
    for(const el of document.querySelectorAll('[role="menuitem"],button,[mat-menu-item],a')){
        if(el.closest(OWN_UI_SEL))continue;
        if(el.getClientRects&&!el.getClientRects().length)continue;
        const txt=((el.textContent||'')+' '+(el.getAttribute('aria-label')||'')).replace(/\s+/g,' ').trim();
        if(!txt||txt.length>80)continue;
        if(/copy\s+as\s+markdown|copy\s+as\s+md\b|复制为\s*markdown|复制成\s*markdown|以\s*markdown.*复制/i.test(txt))return el;
    }
    return null;
}
function aiStudioClickEl(el){
    try{ el.scrollIntoView({block:'nearest',behavior:'instant'}); }catch(e){}
    try{ el.click(); }catch(e){}
}
/* 不读系统剪贴板（需要焦点与权限）：临时包一层 clipboard.writeText，并监听 copy 事件兜底 execCommand 路径 */
async function aiStudioNativeCopyMarkdown(){
    const btns=aiStudioFindMoreActionsBtns();
    if(!btns.length)return null;
    const W=(typeof unsafeWindow!=='undefined'&&unsafeWindow)||window;
    let captured='';
    const grab=t=>{ t=String(t||''); if(t.trim().length>captured.trim().length)captured=t; };
    const clip=W&&W.navigator&&W.navigator.clipboard;
    const origWrite=clip&&clip.writeText;
    if(clip&&typeof origWrite==='function'){
        const wrapped=function(text){ grab(text); return origWrite.apply(this,arguments); };
        try{ clip.writeText=wrapped; }catch(e){}
        try{ if(clip.writeText!==wrapped)Object.defineProperty(clip,'writeText',{value:wrapped,configurable:true,writable:true}); }catch(e){}
    }
    const onCopy=e=>{
        try{
            const t=e.target, ae=document.activeElement;
            if(t&&typeof t.value==='string'&&t.value)grab(t.value);
            if(ae&&ae!==t&&typeof ae.value==='string'&&ae.value)grab(ae.value);
            if(e.clipboardData){ const d=e.clipboardData.getData('text/plain'); if(d)grab(d); }
        }catch(err){}
    };
    document.addEventListener('copy',onCopy,true);
    const closeMenu=()=>{
        try{
            const ev=()=>new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true});
            (document.activeElement||document.body||document).dispatchEvent(ev());
            document.dispatchEvent(ev());
        }catch(e){}
    };
    try{
        for(const btn of btns.slice(0,3)){
            if(captured.trim())break;
            aiStudioClickEl(btn);
            let item=null;
            const waitItem=Date.now()+700;
            while(Date.now()<waitItem){
                item=aiStudioFindCopyMdItem();
                if(item)break;
                await aiStudioSleep(60);
            }
            if(!item){ closeMenu(); continue; }
            aiStudioClickEl(item);
            const waitText=Date.now()+1200;
            while(Date.now()<waitText&&!captured.trim())await aiStudioSleep(50);
            if(!captured.trim())closeMenu();
        }
        return captured.trim()||null;
    }finally{
        document.removeEventListener('copy',onCopy,true);
        if(clip&&origWrite){ try{ clip.writeText=origWrite; }catch(e){} }
    }
}
/* 只认「角色标题行」：可带 Markdown 标题/加粗外壳，角色词后必须紧跟冒号或整行结束
   （冒号后同一行允许带正文），避免正文里以「用户/模型/AI」开头的句子被误切成新块 */
/* AI Studio 自带「Copy as Markdown」用 `## You` / `## AI Studio` 作角色标题（见真实导出样本）；
   这里同时兼容常见中英文标题，最长标签优先匹配。只有标题行/加粗行才允许同行带正文，
   普通正文行（如 `prompt: '...'`）只认「整行只有角色词」，避免内容被误切块 */
const AISTUDIO_ROLE_LABELS={'ai studio':'model',assistant:'model',model:'model',function:'tool',我的提问:'user',prompt:'user',human:'user',gemini:'model',system:'system',用户:'user',提问:'user',模型:'model',助手:'model',回答:'model',回复:'model',工具:'tool',you:'user',user:'user',tool:'tool',ai:'model'};
const AISTUDIO_ROLE_LABEL_KEYS=Object.keys(AISTUDIO_ROLE_LABELS).sort((a,b)=>b.length-a.length);
function aiStudioNativeRoleLine(line){
    const raw=String(line||'').trim();
    if(!raw||raw.length>240)return null;
    const isHeading=/^#{1,6}[ \t]+/.test(raw);
    const isBold=/^(?:\*\*|__)[^*_]{1,40}(?:\*\*|__)[ \t]*[:：]?[ \t]*$/.test(raw);
    let core=raw.replace(/^#{1,6}[ \t]+/,'').replace(/\*\*|__/g,'').trim();
    core=core.replace(/[ \t]*[（(][^（()）]{0,24}[）)]$/,'').trim();
    const low=core.toLowerCase();
    for(const lab of AISTUDIO_ROLE_LABEL_KEYS){
        if(low.indexOf(lab)!==0)continue;
        const tailRaw=core.slice(lab.length);
        if(tailRaw&&!/^[ \t]*[:：]/.test(tailRaw))continue;
        const rest=tailRaw.replace(/^[ \t]*[:：]?[ \t]*/,'').trim();
        if(!isHeading&&!isBold&&rest)continue;
        return {role:AISTUDIO_ROLE_LABELS[lab], rest};
    }
    return null;
}
function aiStudioParseNativeMarkdown(text){
    const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n');
    const blocks=[];
    let cur=null;
    for(const ln of lines){
        const rl=aiStudioNativeRoleLine(ln);
        if(rl){
            cur={role:rl.role, body:rl.rest?[rl.rest]:[]};
            blocks.push(cur);
        }else if(cur){
            cur.body.push(ln);
        }
    }
    /* 去掉块与块之间的 Markdown 分隔线（站点复制用 --- 隔开各轮） */
    return blocks.map(b=>({role:b.role, md:b.body.join('\n').replace(/\n{3,}/g,'\n\n').trim().replace(/\n+---[ \t]*$/,'').trim()}));
}
/* 角色块数量、顺序与外层 ms-chat-turn 壳逐位一致才映射；空块说明站点这份复制缺了该轮内容，
   records 留 null 交给逐轮补抓；结构对不上返回 null，整份弃用 */
function aiStudioNativeToRecords(blocks, shellRoles){
    if(!blocks||!shellRoles||blocks.length!==shellRoles.length)return null;
    const records=new Array(blocks.length).fill(null);
    let complete=true;
    for(let i=0;i<blocks.length;i++){
        const b=blocks[i], sr=shellRoles[i];
        if(b.role!=='user'&&b.role!=='model')return null;
        if(sr&&sr!==b.role)return null;
        if(!b.md){ complete=false; continue; }
        records[i]=b.role==='user'?{role:'user',md:b.md}:{role:'model',thoughtOnly:false,md:b.md};
    }
    return {records,complete};
}
function aiStudioRecordsToText(records){
    const blocks=[];
    let missing=0, pendingUsers=[], pendingThoughts=[];
    const flushUser=()=>{
        const md=pendingUsers.filter(Boolean).join('\n\n').trim();
        pendingUsers=[];
        if(md)blocks.push('**'+t('mdLabelUser')+'**\n\n'+md);
    };
    const flushAssistant=md=>{
        md=String(md||'').trim();
        if(md)blocks.push('**'+t('mdLabelAI')+'**\n\n'+md);
    };
    for(let i=0;i<records.length;i++){
        const r=records[i];
        if(!r){ missing++; continue; }
        if(r.role==='user'){
            if(pendingThoughts.length){ flushAssistant(pendingThoughts.join('\n\n')); pendingThoughts=[]; }
            pendingUsers.push(r.md);
        }else if(r.role==='model'){
            flushUser();
            if(r.thoughtOnly){ pendingThoughts.push(r.md); }
            else{
                const md=pendingThoughts.concat([r.md]).filter(Boolean).join('\n\n');
                pendingThoughts=[];
                flushAssistant(md);
            }
        }
    }
    flushUser();
    if(pendingThoughts.length)flushAssistant(pendingThoughts.join('\n\n'));
    return {text:blocks.join('\n\n').trim(), missing};
}
async function collectAistudioMarkdown(c){
    const turns=aiStudioTurns(c);
    if(!turns.length)return null;
    const total=turns.length;
    const originalScrollTop=c.scrollTop, originalBehavior=c.style.scrollBehavior;
    const records=new Array(total).fill(null);
    /* 快速通道：先试站点自带「Copy as Markdown」，完整时不再滚动 */
    let nativeFull=false;
    try{
        showTrueTopStatus(t('toastMdNative'));
        const nativeText=await aiStudioNativeCopyMarkdown();
        if(nativeText){
            const mapped=aiStudioNativeToRecords(aiStudioParseNativeMarkdown(nativeText),turns.map(aiStudioShellRole));
            if(mapped){
                for(let i=0;i<total;i++){ if(mapped.records[i])records[i]=mapped.records[i]; }
                nativeFull=mapped.complete;
            }
        }
    }catch(e){
        if(e&&e.exportCancelled){ hideTrueTopStatus(); throw e; }
    }
    if(!nativeFull){
        try{
            c.style.scrollBehavior='auto';
            for(let i=0;i<total;i++){
                if(records[i]&&records[i].md)continue;
                showTrueTopStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(total)));
                records[i]=await aiStudioCaptureTurn(turns[i],1800);
                await aiStudioSleep(0);
            }
            /* 慢挂载补抓：只处理仍没拿到内容的轮次。从最后一个缺失轮次往回补，
               用独立的「补抓 k/m」计数——沿用主进度 (i+1)/total 会从 1 重新计数，看起来像从头重新加载 */
            const retry=[];
            for(let i=0;i<total;i++){ if(!(records[i]&&records[i].md))retry.push(i); }
            for(let k=0;k<retry.length;k++){
                const i=retry[retry.length-1-k];
                let turn=turns[i];
                if(!turn||!turn.isConnected){
                    /* 滚动中站点可能换掉旧的 ms-chat-turn 壳：按同序 live 列表重取；仍取不到就跳过，不空等超时 */
                    const live=aiStudioTurns(c);
                    if(live.length===total)turn=live[i];
                }
                if(!turn||!turn.isConnected)continue;
                showTrueTopStatus(t('toastMdLoadingRetry').replace('{i}',String(k+1)).replace('{n}',String(retry.length)));
                if(!aiStudioTurnMounted(turn)){
                    aiStudioScrollTurn(turn,'center');
                    await aiStudioWaitTurnMounted(turn,5000);
                }
                if(!aiStudioTurnMounted(turn)){
                    /* 第二轮机会：壳可能又被站点换掉，按 live 列表重取后贴顶再滚一次 */
                    const live=aiStudioTurns(c);
                    if(live.length===total&&live[i]&&live[i].isConnected)turn=live[i];
                    if(turn&&turn.isConnected){
                        aiStudioScrollTurn(turn,'start');
                        await aiStudioWaitTurnMounted(turn,2500);
                    }
                }
                if(aiStudioTurnMounted(turn))records[i]=aiStudioExtractTurnRecord(turn);
            }
        }finally{
            try{ c.style.scrollBehavior=originalBehavior; }catch(e){}
            try{ c.scrollTop=originalScrollTop; c.dispatchEvent(new Event('scroll',{bubbles:true})); }catch(e){}
            hideTrueTopStatus();
        }
    }else{
        hideTrueTopStatus();
    }
    const out=aiStudioRecordsToText(records);
    if(!out.text)return null;
    return {text:out.text,md:true,missing:out.missing};
}
/* 其他虚拟列表/懒加载平台的导出收集（参考 Ophel Atlas 的纯 DOM 方案）。
   - ChatGPT：外层 turn 壳常驻，离屏消息不挂载 → 逐壳 scrollIntoView + 等待挂载 + 补抓；
   - Claude：虚拟行 `[data-rs-index][data-index]`，按行号去重并校验 aria-setsize；
   - DeepSeek / Grok：按视口步进扫描，按虚拟行 key / response id 去重（Grok 保持扫描顺序输出）；
   - 豆包：`.v_list_row` 行号索引采集，缺号按已见行位置插值补抓；
   - Gemini 等懒加载历史：先滚顶加载完整历史，再导出当前 DOM。 */
function exportCancelError(){
    if(!STATE.exportCancelled)return null;
    const err=new Error('export-cancelled'); err.exportCancelled=true; return err;
}
function exportSleep(ms){
    return new Promise((resolve,reject)=>setTimeout(()=>{
        const err=exportCancelError(); if(err)reject(err); else resolve();
    },ms));
}
function exportShowStatus(msg){ try{ if(msg)showTrueTopStatus(msg); }catch(e){} }
function exportHideStatus(){ try{ hideTrueTopStatus(); }catch(e){} }
function exportDispatchScroll(c){
    try{ c.dispatchEvent(new Event('scroll',{bubbles:true})); }catch(e){}
}
function exportScrollIntoView(el,block){
    if(!el||!el.scrollIntoView)return;
    try{ el.scrollIntoView({block:block||'center',behavior:'instant'}); }
    catch(e){ try{ el.scrollIntoView({block:block||'center'}); }catch(e2){} }
}
async function exportPoll(fn,timeoutMs,interval){
    const end=Date.now()+(timeoutMs||900);
    while(Date.now()<end){
        let ok=false; try{ ok=!!fn(); }catch(e){}
        if(ok)return true;
        await exportSleep(interval||60);
    }
    try{ return !!fn(); }catch(e){ return false; }
}
function exportSweepPositions(c,ratio){
    const b=getScrollBounds(c), cur=c.scrollTop;
    if(b.max<=0)return [cur];
    let step=Math.max(160,Math.floor((c.clientHeight||600)*(ratio||0.75)));
    if(b.max/step>260)step=Math.ceil(b.max/260); /* 超长会话限制采样次数，避免导出卡死 */
    /* 用 minTop/maxTop 取顶/底：column-reverse 容器顶沿是负值，硬编码 0 会从底部反向扫 */
    const set=new Set([b.minTop,cur,b.maxTop]);
    for(let off=0;off<b.max;off+=step)set.add(b.minTop+off);
    return Array.from(set).sort((a,b)=>a-b);
}
function exportMessageSelector(platform){
    if(platform==='deepseek')return '.ds-message';
    if(platform==='doubao')return '[data-message-id]';
    if(platform==='chatgpt')return '[data-message-author-role="user"],[data-message-author-role="assistant"],[data-user-message-bubble],[data-response-body],[data-markdown-text-style="assistant-message"]';
    try{ return userMsgSelector()+','+aiMsgSelector(); }
    catch(e){ return '[data-message-author-role="user"],[data-message-author-role="assistant"],.markdown,.prose'; }
}
function exportRoleOfElement(el,platform){
    if(platform==='doubao'){
        if(el.hasAttribute&&el.hasAttribute('data-message-id'))return (el.classList&&el.classList.contains('justify-end'))?'user':'ai';
        return null;
    }
    if(platform==='deepseek'){
        if(el.matches&&el.matches('.ds-message')){
            try{ if(el.querySelector('.ds-markdown,.ds-think-content,[class*="ds-thinking"],[class*="ds-reasoning"],[class*="thinking-content"]'))return 'ai'; }catch(e){}
            return 'user';
        }
    }
    if(platform==='chatgpt'){
        const raw=el.getAttribute&&el.getAttribute('data-message-author-role');
        if(raw==='user')return 'user';
        if(raw==='assistant')return 'ai';
        try{ return msgRoleOf(el); }catch(e){ return null; }
    }
    try{ return msgRoleOf(el); }catch(e){ return null; }
}
function exportCollectMessageElements(root,platform){
    if(!root||!root.querySelectorAll)return [];
    let sel=''; try{ sel=exportMessageSelector(platform); }catch(e){ return []; }
    let els=[];
    try{
        if(root.nodeType===1&&root.matches&&root.matches(sel))els.push(root);
        els=els.concat(Array.from(root.querySelectorAll(sel)));
    }catch(e){ return []; }
    const list=[], set=new Set();
    for(const el of els){
        if(!el||el.nodeType!==1||set.has(el))continue;
        try{ if(el.closest&&el.closest(OWN_UI_SEL))continue; }catch(e){}
        const role=exportRoleOfElement(el,platform);
        if(!role)continue;
        set.add(el); list.push({el,role});
    }
    const filtered=list.filter(({el})=>{
        let p=el.parentElement;
        while(p){ if(set.has(p))return false; p=p.parentElement; }
        return true;
    });
    filtered.sort((a,b)=>{
        if(a.el===b.el)return 0;
        try{ return (a.el.compareDocumentPosition(b.el)&Node.DOCUMENT_POSITION_FOLLOWING)?-1:1; }catch(e){ return 0; }
    });
    return filtered;
}
function exportElementMd(el){
    try{ const r=mdFromElement(el,false); if(r&&r.text)return r.text.trim(); }catch(e){}
    try{ return ((el.innerText||el.textContent||'')).replace(/\n{3,}/g,'\n\n').trim(); }catch(e){ return ''; }
}
function exportRecordMeta(el,role,md,platform){
    let key='', order=null;
    const norm=String(md||'').replace(/\s+/g,' ').trim();
    const attr=(n,name)=>n&&n.getAttribute?n.getAttribute(name):null;
    if(platform==='deepseek'){
        const row=el.closest&&el.closest('[data-virtual-list-item-key]');
        if(row){
            const raw=attr(row,'data-virtual-list-item-key')||'';
            const n=Number(raw);
            if(raw!==''&&Number.isFinite(n))order=n;
            key='ds:'+raw;
        }
    }else if(platform==='doubao'){
        const mid=attr(el,'data-message-id')||(el.closest&&el.closest('[data-message-id]')&&attr(el.closest('[data-message-id]'),'data-message-id'));
        if(mid)key='db:'+mid;
        const row=el.closest&&el.closest('.v_list_row');
        if(row){ const idx=exportDoubaoRowIndex(row); if(idx!==null)order=idx; }
    }else if(platform==='claude'){
        const row=el.closest&&el.closest('[data-rs-index][data-index]');
        if(row){
            const raw=attr(row,'data-rs-index')||attr(row,'data-index')||'';
            const n=parseInt(raw,10);
            if(Number.isFinite(n)){ order=n; key='cl:'+n; }
        }
    }else if(platform==='grok'){
        const resp=el.closest&&el.closest('[id^="response-"]');
        if(resp&&resp.id)key='gk:'+resp.id+'|'+norm.slice(0,80);
    }else{
        const holder=el.closest&&el.closest('[data-message-id],[data-turn-id],[data-turn-key],[data-virtual-list-item-key]');
        if(holder){
            const id=attr(holder,'data-message-id')||attr(holder,'data-turn-id')||attr(holder,'data-turn-key')||attr(holder,'data-virtual-list-item-key');
            if(id)key='id:'+id+'|'+norm.slice(0,80);
        }
    }
    if(!key){
        const own=attr(el,'data-message-id')||attr(el,'id')||attr(el,'data-testid');
        if(own)key='own:'+own;
    }
    if(!key)key='text:'+norm.slice(0,180)+':'+norm.length;
    return {key:role+':'+key, order};
}
function exportCollectSweepBatch(root,platform,map,state){
    const msgs=exportCollectMessageElements(root,platform);
    for(const {el,role} of msgs){
        const md=exportElementMd(el); if(!md)continue;
        const meta=exportRecordMeta(el,role,md,platform);
        const existing=map.get(meta.key);
        const rawLen=((el.textContent||'')).length;
        if(!existing){
            map.set(meta.key,{role,md,key:meta.key,order:meta.order,firstSeen:state.counter++,rawLen});
        }else{
            const nextMd=md.length>=existing.md.length?md:existing.md;
            const nextOrder=(existing.order!==null&&meta.order!==null)?Math.min(existing.order,meta.order):(existing.order!==null?existing.order:meta.order);
            map.set(meta.key,{...existing,md:nextMd,order:nextOrder,rawLen:Math.max(existing.rawLen||0,rawLen)});
        }
    }
}
function exportSortRecords(records){
    const hasOrder=records.some(r=>Number.isFinite(r.order));
    return records.slice().sort((a,b)=>{
        if(hasOrder){
            const ao=Number.isFinite(a.order)?a.order:1e15+a.firstSeen;
            const bo=Number.isFinite(b.order)?b.order:1e15+b.firstSeen;
            if(ao!==bo)return ao-bo;
        }
        return a.firstSeen-b.firstSeen;
    });
}
function exportRecordsToMarkdown(records){
    const blocks=[];
    let currentRole=null, parts=[];
    const flush=()=>{
        const md=parts.filter(Boolean).join('\n\n').trim();
        parts=[];
        if(md&&currentRole)blocks.push('**'+t(currentRole==='user'?'mdLabelUser':'mdLabelAI')+'**\n\n'+md);
    };
    for(const r of records){
        if(!r||!r.md)continue;
        const role=r.role==='user'?'user':'ai';
        if(role!==currentRole){ flush(); currentRole=role; }
        parts.push(String(r.md).trim());
    }
    flush();
    return blocks.join('\n\n').trim();
}
function exportVisibleSignature(c,platform){
    const top=Math.round(c.scrollTop);
    if(platform==='deepseek'){
        const rows=Array.from(c.querySelectorAll('[data-virtual-list-item-key]'));
        if(rows.length)return top+'@'+rows.map(r=>r.getAttribute('data-virtual-list-item-key')+':'+((r.textContent||'').length)).join('|');
    }
    if(platform==='claude'){
        const rows=exportClaudeRows();
        if(rows.length)return top+'@'+rows.map(r=>(r.getAttribute('data-rs-index')||r.getAttribute('data-index'))+':'+((r.textContent||'').length)).join('|');
    }
    if(platform==='doubao'){
        const rows=Array.from(c.querySelectorAll('.v_list_row'));
        if(rows.length)return top+'@'+rows.map(r=>exportDoubaoRowIndex(r)+':'+((r.querySelector('[data-message-id]')||r).textContent||'').length).join('|');
    }
    const msgs=exportCollectMessageElements(c,platform);
    if(!msgs.length)return '';
    return top+'@'+msgs.map(({el,role})=>role+':'+((el.textContent||'').length)).join('|');
}
async function exportWaitSettled(c,sigFn,timeoutMs){
    await Promise.race([
        new Promise(resolve=>{ try{ requestAnimationFrame(()=>resolve()); }catch(e){ setTimeout(resolve,100); } }),
        exportSleep(100)
    ]);
    const end=Date.now()+(timeoutMs||800);
    let last='';
    while(Date.now()<end){
        let sig=''; try{ sig=sigFn(); }catch(e){}
        if(sig&&sig===last)return;
        last=sig;
        await exportSleep(60);
    }
}
function exportHistorySignature(c,platform){
    let msgs=[]; try{ msgs=exportCollectMessageElements(c,platform); }catch(e){}
    if(!msgs.length){
        try{ msgs=Array.from(c.querySelectorAll('[data-message-author-role],[data-message-id],.ds-message,.segment,.agent-chat__list__item,[data-testid="user-message"],[data-testid="assistant-message"]')).filter(el=>!(el.closest&&el.closest(OWN_UI_SEL))).map(el=>({el})); }catch(e){}
    }
    const first=msgs.length?msgs[0].el:null, last=msgs.length?msgs[msgs.length-1].el:null;
    const mark=el=>el?(el.getAttribute('data-message-id')||el.getAttribute('data-turn-id')||el.getAttribute('data-turn-key')||el.id||''):'';
    const txt=el=>((el&&el.textContent)||'').replace(/\s+/g,' ').trim();
    return [Math.round(c.scrollHeight),Math.round(c.clientHeight),msgs.length,mark(first),txt(first).slice(0,60),txt(last).slice(-60)].join('|');
}
function exportChatGptTopGap(c){
    const root=c||document;
    let firstTurn=null;
    try{ firstTurn=root.querySelector('[data-virtualized-turn], [data-turn-key], section[data-turn], [data-testid^="conversation-turn-"]'); }catch(e){}
    let indicators=[];
    try{
        indicators=Array.from(document.querySelectorAll('[data-loading-indicator]')).filter(el=>{
            if(el.closest&&el.closest(OWN_UI_SEL))return false;
            if(el.closest&&el.closest('button,header,form'))return false;
            try{ const st=getComputedStyle(el); if(st.display==='none'||st.visibility==='hidden')return false; const r=el.getBoundingClientRect(); return r.width>0||r.height>0; }catch(e){ return false; }
        });
    }catch(e){}
    if(indicators.length){
        if(!firstTurn)return true;
        for(const ind of indicators){
            try{ if(firstTurn.compareDocumentPosition(ind)&Node.DOCUMENT_POSITION_PRECEDING)return true; }catch(e){}
        }
    }
    try{
        const turns=Array.from(root.querySelectorAll('[data-testid^="conversation-turn-"]'));
        if(turns.length){
            const nums=turns.map(t=>{ const m=(t.getAttribute('data-testid')||'').match(/(\d+)$/); return m?parseInt(m[1],10):NaN; }).filter(Number.isFinite);
            if(nums.length&&Math.min(...nums)>1)return true;
        }
    }catch(e){}
    return false;
}
async function exportPreloadHistory(c,platform){
    if(!c)return {hitGap:false};
    const bounds0=getScrollBounds(c);
    if(bounds0.max<=5)return {hitGap:false};
    const topEdge=bounds0.minTop;
    const cfg=platform==='gemini'?{wait:600,stable:4,max:40,wheel:-900}
        :platform==='chatgpt'?{wait:500,stable:3,max:30,wheel:-800}
        :{wait:350,stable:2,max:16,wheel:-800};
    let lastSig='', stable=0, gapRounds=0;
    for(let round=0;round<cfg.max;round++){
        exportShowStatus(t('toastMdLoadingHistory'));
        try{ c.scrollTop=topEdge; }catch(e){}
        exportDispatchScroll(c);
        try{ c.dispatchEvent(new WheelEvent('wheel',{deltaY:cfg.wheel,bubbles:true,cancelable:true,composed:true})); }catch(e){}
        try{ window.dispatchEvent(new Event('scroll')); }catch(e){}
        await exportSleep(cfg.wait);
        const sig=exportHistorySignature(c,platform);
        if(sig===lastSig)stable++; else { lastSig=sig; stable=0; }
        if(stable>=cfg.stable&&platform==='chatgpt'&&exportChatGptTopGap(c)){
            gapRounds++;
            if(gapRounds>=4)return {hitGap:true};
            stable=0; await exportSleep(250); continue;
        }
        if(stable>=cfg.stable)return {hitGap:false};
    }
    return {hitGap:true};
}
function exportLooksVirtualized(c,platform){
    if(!c)return false;
    try{
        if(c.querySelector('[data-virtual-list-item-key],[data-plane-row],.v_list_row,[data-rs-index][data-index],[data-turn-id-container],[data-virtualized-turn],ms-chat-turn'))return true;
        const msgs=exportCollectMessageElements(c,platform);
        if(!msgs.length||msgs.length>14)return false;
        const ch=c.clientHeight||window.innerHeight||600;
        if(c.scrollHeight<=ch*2.5)return false;
        const sumH=msgs.reduce((s,{el})=>{ try{ return s+(el.getBoundingClientRect().height||0); }catch(e){ return s; } },0);
        return sumH>0&&c.scrollHeight>sumH*1.8;
    }catch(e){ return false; }
}
async function exportGenericSweepCollector(c,platform,opts){
    opts=opts||{};
    const originalScrollTop=c.scrollTop, originalBehavior=c.style?c.style.scrollBehavior:'';
    const map=new Map(), state={counter:0};
    const positions=exportSweepPositions(c,opts.ratio||0.75);
    try{
        if(c.style)c.style.scrollBehavior='auto';
        for(let i=0;i<positions.length;i++){
            exportShowStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(positions.length)));
            c.scrollTop=positions[i];
            exportDispatchScroll(c);
            await exportWaitSettled(c,()=>exportVisibleSignature(c,platform),opts.settleTimeout||800);
            exportCollectSweepBatch(c,platform,map,state);
        }
    }finally{
        try{ if(c.style)c.style.scrollBehavior=originalBehavior; }catch(e){}
        try{ c.scrollTop=originalScrollTop; exportDispatchScroll(c); }catch(e){}
        exportHideStatus();
    }
    const records=exportSortRecords(Array.from(map.values()));
    const text=exportRecordsToMarkdown(records);
    return text?{text,md:true,missing:0}:null;
}
function exportChatGptTurnShells(c){
    const scope=(c&&c.querySelector&&c.querySelector('#thread'))||document.querySelector('#thread')||c||document;
    const sel='section[data-turn], [data-testid^="conversation-turn"], [data-turn-id-container], [data-turn-key], .messaging-root article.message-row[data-message-id]';
    let cands=[];
    try{
        cands=Array.from(scope.querySelectorAll(sel)).filter(el=>{
            try{ if(el.closest&&el.closest(OWN_UI_SEL))return false; }catch(e){}
            if(el.getAttribute&&el.getAttribute('data-turn-id-container')==='client-created-root')return false;
            return true;
        });
    }catch(e){ return []; }
    cands=cands.filter(a=>!cands.some(b=>b!==a&&a.contains(b)));
    const numOf=el=>{
        const m=(el.getAttribute('data-testid')||'').match(/conversation-turn-(\d+)/);
        if(m)return parseInt(m[1],10);
        const dn=el.getAttribute('data-turn-num');
        return dn&&/^\d+$/.test(dn)?parseInt(dn,10):null;
    };
    return cands.map((el,i)=>({el,i,n:numOf(el)})).sort((a,b)=>{
        if(a.n!==null&&b.n!==null&&a.n!==b.n)return a.n-b.n;
        if((a.n!==null)!==(b.n!==null))return a.n!==null?-1:1;
        return a.i-b.i;
    }).map(x=>x.el);
}
function exportChatGptTurnMounted(turn){
    try{
        if(turn.matches&&turn.matches('[data-message-author-role],[data-response-body],[data-content-search-unit-key]'))return true;
        return !!turn.querySelector('[data-message-author-role],[data-content-search-unit-key],[data-response-body]');
    }catch(e){ return false; }
}
async function exportWaitTextSettled(el,timeoutMs){
    const end=Date.now()+(timeoutMs||600);
    let last=-1, same=0;
    while(Date.now()<end){
        let len=0; try{ len=(el.textContent||'').length; }catch(e){}
        if(len===last&&len>0){ same++; if(same>=2)return true; }
        else{ same=0; last=len; }
        await exportSleep(60);
    }
    return false;
}
function exportChatGptTurnRecords(turn){
    const msgs=exportCollectMessageElements(turn,'chatgpt');
    const out=[]; let cur=null, parts=[];
    const flush=()=>{ const md=parts.join('\n\n').trim(); parts=[]; if(md&&cur)out.push({role:cur,md}); };
    for(const {el,role} of msgs){
        const md=exportElementMd(el); if(!md)continue;
        if(role!==cur){ flush(); cur=role; }
        parts.push(md);
    }
    flush();
    if(!out.length){
        const attr=turn.getAttribute&&turn.getAttribute('data-turn');
        const role=attr==='user'?'user':(attr==='assistant'?'ai':null);
        if(role){ const md=exportElementMd(turn); if(md)out.push({role,md}); }
    }
    return out;
}
async function collectChatGptExport(c){
    const turns=exportChatGptTurnShells(c);
    if(!turns.length)return null;
    const total=turns.length;
    const originalScrollTop=c.scrollTop, originalBehavior=c.style?c.style.scrollBehavior:'';
    const records=new Array(total).fill(null);
    let missing=0;
    try{
        if(c.style)c.style.scrollBehavior='auto';
        for(let i=0;i<total;i++){
            const turn=turns[i];
            exportShowStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(total)));
            const wasMounted=exportChatGptTurnMounted(turn);
            if(!wasMounted){
                exportScrollIntoView(turn,'center');
                exportDispatchScroll(c);
                await exportPoll(()=>exportChatGptTurnMounted(turn),900);
            }
            if(exportChatGptTurnMounted(turn)){
                if(!wasMounted)await exportWaitTextSettled(turn,600);
                records[i]=exportChatGptTurnRecords(turn);
            }
            await exportSleep(0);
        }
        for(let i=0;i<total;i++){
            if(records[i]&&records[i].length)continue;
            const turn=turns[i];
            exportShowStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(total)));
            exportScrollIntoView(turn,'center');
            exportDispatchScroll(c);
            await exportSleep(200);
            await exportPoll(()=>exportChatGptTurnMounted(turn),1800);
            if(exportChatGptTurnMounted(turn)){
                await exportWaitTextSettled(turn,800);
                records[i]=exportChatGptTurnRecords(turn);
            }
        }
    }finally{
        try{ if(c.style)c.style.scrollBehavior=originalBehavior; }catch(e){}
        try{ c.scrollTop=originalScrollTop; exportDispatchScroll(c); }catch(e){}
        exportHideStatus();
    }
    const flat=[];
    for(const r of records){
        if(!r||!r.length){ missing++; continue; }
        flat.push(...r);
    }
    const text=exportRecordsToMarkdown(flat);
    return text?{text,md:true,missing}:null;
}
function exportClaudeRows(){
    try{
        return Array.from(document.querySelectorAll('[data-rocksteady-sizer] [data-rs-index][data-index]')).filter(r=>{
            try{ return !(r.closest&&r.closest(OWN_UI_SEL)); }catch(e){ return true; }
        });
    }catch(e){ return []; }
}
function exportClaudeExpectedCount(rows){
    const read=(art)=>{
        const raw=art&&art.getAttribute('aria-setsize');
        if(raw&&/^\d+$/.test(raw)){
            const n=parseInt(raw,10);
            if(Number.isFinite(n)&&n>0)return n;
        }
        return null;
    };
    for(const r of rows){
        let art=null; try{ art=r.querySelector('[role="article"][aria-setsize]'); }catch(e){}
        const n=read(art);
        if(n!==null)return n;
    }
    try{
        const n=read(document.querySelector('[role="article"][aria-setsize]'));
        if(n!==null)return n;
    }catch(e){}
    return null;
}
async function collectClaudeVirtualExport(c){
    const rows0=exportClaudeRows();
    if(!rows0.length)return null;
    const expected=exportClaudeExpectedCount(rows0);
    const originalScrollTop=c.scrollTop, originalBehavior=c.style?c.style.scrollBehavior:'';
    const positions=exportSweepPositions(c,0.65);
    const map=new Map(), rowsCollected=new Set();
    let firstSeen=0;
    try{
        if(c.style)c.style.scrollBehavior='auto';
        const passes=expected!==null?2:1;
        for(let pass=0;pass<passes;pass++){
            for(let i=0;i<positions.length;i++){
                exportShowStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(positions.length)));
                c.scrollTop=positions[i];
                exportDispatchScroll(c);
                await exportWaitSettled(c,()=>exportVisibleSignature(c,'claude'),500);
                for(const row of exportClaudeRows()){
                    const raw=row.getAttribute('data-rs-index')||row.getAttribute('data-index')||'';
                    const idx=parseInt(raw,10);
                    if(!Number.isFinite(idx))continue;
                    const msgs=exportCollectMessageElements(row,'claude');
                    let sub=0, got=false;
                    for(const {el,role} of msgs){
                        const md=exportElementMd(el); if(!md)continue;
                        got=true;
                        const key=role+':cl:'+idx+':'+sub;
                        sub++;
                        const existing=map.get(key);
                        if(!existing||md.length>existing.md.length){
                            map.set(key,{role,md,key,order:idx,firstSeen:existing?existing.firstSeen:firstSeen++});
                        }
                    }
                    if(got)rowsCollected.add(idx);
                }
            }
            if(expected===null||rowsCollected.size>=expected)break;
        }
    }finally{
        try{ if(c.style)c.style.scrollBehavior=originalBehavior; }catch(e){}
        try{ c.scrollTop=originalScrollTop; exportDispatchScroll(c); }catch(e){}
        exportHideStatus();
    }
    const missing=expected!==null?Math.max(0,expected-rowsCollected.size):0;
    const records=exportSortRecords(Array.from(map.values()));
    const text=exportRecordsToMarkdown(records);
    return text?{text,md:true,missing}:null;
}
function exportDoubaoRowIndex(row){
    if(!row)return null;
    const raw=(row.style&&row.style.getPropertyValue('--cls'))||row.getAttribute('style')||'';
    const m=raw.match(/r-(\d+)-/);
    return m?parseInt(m[1],10):null;
}
function exportDoubaoRowTop(row){
    if(!row)return null;
    const raw=(row.style&&row.style.getPropertyValue('--vlist-row-transform-y'))||row.getAttribute('style')||'';
    let m=raw.match(/--vlist-row-transform-y:\s*(-?\d+(?:\.\d+)?)px/);
    if(!m)m=raw.match(/^\s*(-?\d+(?:\.\d+)?)px\s*$/);
    if(m){ const v=parseFloat(m[1]); return Number.isFinite(v)?Math.max(0,v):null; }
    return null;
}
function exportDoubaoMissingRows(seen){
    if(!seen.size)return [];
    let min=Infinity, max=-Infinity;
    for(const n of seen){ if(n<min)min=n; if(n>max)max=n; }
    const out=[];
    for(let n=min;n<=max;n++){ if(!seen.has(n))out.push(n); }
    return out;
}
function exportDoubaoEstimateTop(rowTopByIdx,target,c){
    if(!rowTopByIdx.size)return null;
    let below=null, above=null;
    for(const [idx,top] of rowTopByIdx){
        if(idx<target&&(!below||idx>below[0]))below=[idx,top];
        if(idx>target&&(!above||idx<above[0]))above=[idx,top];
    }
    let avg=400;
    if(rowTopByIdx.size>1){
        const entries=Array.from(rowTopByIdx.entries()).sort((a,b)=>a[0]-b[0]);
        let total=0, count=0;
        for(let i=1;i<entries.length;i++){
            const di=entries[i][0]-entries[i-1][0], dt=entries[i][1]-entries[i-1][1];
            if(di>0&&dt>0){ total+=dt/di; count++; }
        }
        if(count)avg=total/count;
    }
    let est=null;
    if(below&&above)est=below[1]+(above[1]-below[1])*((target-below[0])/(above[0]-below[0]));
    else if(below)est=below[1]+(target-below[0])*avg;
    else if(above)est=above[1]-(above[0]-target)*avg;
    if(est===null||!Number.isFinite(est))return null;
    return Math.max(0,est-(c.clientHeight||600)/2);
}
async function collectDoubaoVirtualExport(c){
    if(!c.querySelector('.v_list_row'))return null;
    const originalScrollTop=c.scrollTop, originalBehavior=c.style?c.style.scrollBehavior:'';
    const positions=exportSweepPositions(c,0.75);
    const map=new Map(), state={counter:0};
    const seenRows=new Set(), rowTopByIdx=new Map();
    const scanRows=()=>{
        for(const row of c.querySelectorAll('.v_list_row')){
            const idx=exportDoubaoRowIndex(row);
            if(idx===null)continue;
            seenRows.add(idx);
            const top=exportDoubaoRowTop(row);
            if(top!==null)rowTopByIdx.set(idx,top);
        }
        exportCollectSweepBatch(c,'doubao',map,state);
    };
    try{
        if(c.style)c.style.scrollBehavior='auto';
        for(let i=0;i<positions.length;i++){
            exportShowStatus(t('toastMdLoading').replace('{i}',String(i+1)).replace('{n}',String(positions.length)));
            c.scrollTop=positions[i];
            exportDispatchScroll(c);
            await exportWaitSettled(c,()=>exportVisibleSignature(c,'doubao'),800);
            scanRows();
        }
        let guard=0;
        while(guard++<2){
            const missing=exportDoubaoMissingRows(seenRows);
            if(!missing.length)break;
            let tried=0;
            for(const idx of missing.slice(0,40)){
                const top=exportDoubaoEstimateTop(rowTopByIdx,idx,c);
                if(top===null)continue;
                tried++;
                c.scrollTop=top;
                exportDispatchScroll(c);
                await exportWaitSettled(c,()=>exportVisibleSignature(c,'doubao'),800);
                scanRows();
            }
            if(!tried)break;
        }
    }finally{
        try{ if(c.style)c.style.scrollBehavior=originalBehavior; }catch(e){}
        try{ c.scrollTop=originalScrollTop; exportDispatchScroll(c); }catch(e){}
        exportHideStatus();
    }
    const remaining=exportDoubaoMissingRows(seenRows).length;
    const records=exportSortRecords(Array.from(map.values()));
    const text=exportRecordsToMarkdown(records);
    return text?{text,md:true,missing:remaining}:null;
}
async function exportMarkdown(){
    const c=STATE.scrollContainer; if(!c||STATE.exportRunning)return;
    /* 站点用 html/body 作容器时，优先收窄到正文区，避免整站导航被导出 */
    let root=c;
    if(c===document.body||c===document.documentElement||c===(document.scrollingElement||document.documentElement)){
        root=document.querySelector('main,article,[role="main"]')||c;
    }
    const platform=STATE.currentPlatform;
    const originalScrollTop=c.scrollTop, originalBehavior=c.style?c.style.scrollBehavior:'';
    let originalWindowY=0; try{ originalWindowY=window.scrollY||0; }catch(e){}
    const wasAuto=!!STATE.isAutoScrolling, prevWasNearBottom=STATE.wasNearBottom, prevNewPending=STATE.newContentPending;
    STATE.exportRunning=true;
    STATE.exportCancelled=false;
    /* 导出扫页期间：取消加载期延迟恢复、暂停自动滚动、禁止阅读位置落盘、允许 Esc 取消 */
    cancelPendingRestore();
    if(wasAuto)toggleAutoScroll(true);
    STATE.suppressSaveUntil=Date.now()+30*60*1000;
    const onExportEsc=e=>{
        if(e.key!=='Escape'||e.isComposing)return;
        e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation)e.stopImmediatePropagation();
        STATE.exportCancelled=true;
    };
    window.addEventListener('keydown',onExportEsc,true);
    let res=null, historyGap=false, aborted=false;
    try{
        try{ if(c.style)c.style.scrollBehavior='auto'; }catch(e){}
        const skipPreload=(platform==='aistudio'||platform==='claude'||platform==='deepseek'||platform==='grok');
        if(!skipPreload){
            try{ const pre=await exportPreloadHistory(c,platform); historyGap=!!(pre&&pre.hitGap); }
            catch(e){ if(e&&e.exportCancelled)throw e; }
        }
        try{
            if(platform==='aistudio')res=await collectAistudioMarkdown(c);
            else if(platform==='chatgpt')res=await collectChatGptExport(c);
            else if(platform==='claude'&&exportClaudeRows().length)res=await collectClaudeVirtualExport(c);
            else if(platform==='deepseek'&&c.querySelector('[data-virtual-list-item-key]'))res=await exportGenericSweepCollector(c,'deepseek',{ratio:0.75});
            else if(platform==='doubao'&&c.querySelector('.v_list_row'))res=await collectDoubaoVirtualExport(c);
            else if(platform==='grok'&&c.querySelector('[data-plane-row]'))res=await exportGenericSweepCollector(c,'grok',{ratio:0.75});
            else if(['gemini','kimi','yuanbao','tongyi','qwen','chatglm','zai','perplexity'].includes(platform)&&exportLooksVirtualized(c,platform))res=await exportGenericSweepCollector(c,platform,{ratio:0.75});
            if(!res&&platform==='chatgpt'&&c.scrollHeight>c.clientHeight*1.5)res=await exportGenericSweepCollector(c,'chatgpt',{ratio:0.75});
        }catch(e){ if(e&&e.exportCancelled)throw e; res=null; }
        /* 整页导出启用角色标注 */
        if(!res&&!STATE.exportCancelled)res=mdFromElement(root,true);
    }catch(e){
        if(e&&e.exportCancelled)aborted=true;
    }finally{
        window.removeEventListener('keydown',onExportEsc,true);
        aborted=aborted||!!STATE.exportCancelled;
        STATE.exportCancelled=false;
        try{ if(c.style)c.style.scrollBehavior=originalBehavior; }catch(e){}
        try{ c.scrollTop=originalScrollTop; exportDispatchScroll(c); }catch(e){}
        try{ if(window.scrollY!==originalWindowY)window.scrollTo({top:originalWindowY,behavior:'instant'}); }
        catch(e){ try{ window.scrollTo(0,originalWindowY); }catch(e2){} }
        STATE.suppressSaveUntil=0;
        STATE.wasNearBottom=prevWasNearBottom;
        STATE.newContentPending=prevNewPending;
        STATE.exportRunning=false; exportHideStatus();
        if(wasAuto)toggleAutoScroll();
    }
    if(aborted){ showToast(t('toastMdCancelled')); return; }
    if(!res)return;
    const missing=res.missing||0;
    /* 导出为 .md 文件 */
    const pad=n=>String(n).padStart(2,'0'), d=new Date();
    const stamp=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes());
    let base=(document.title||'').replace(/[\\/:*?"<>|\r\n\t]+/g,' ').trim().slice(0,60);
    if(!base)base='conversation';
    const name=base+' '+stamp+'.md';
    try{
        const blob=new Blob([res.text],{type:'text/markdown;charset=utf-8'});
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url; a.download=name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(()=>{ try{ URL.revokeObjectURL(url); }catch(e){} },4000);
        if(res.md){
            if(missing>0)showToast(t('toastMdPartial').replace('{n}',String(missing)));
            else if(historyGap)showToast(t('toastMdIncomplete'));
            else showToast(t('toastMdSaved').replace('{n}',String(res.text.length)));
        }else showToast(t('toastMdSavedPlain'));
    }catch(e){
        /* 下载被拦截/失败时兜底：退回复制到剪贴板 */
        copyText(res.text,()=>showToast(t('toastMdCopied').replace('{n}',String(res.text.length))),()=>showToast(t('katexError')));
    }
}

/* 各平台"AI 回复"选择器（best-effort；供角色标注与调试面板 AI 计数使用）。
   generic 兜底按内容特征匹配 markdown 容器。 */
/* 思维链/推理过程容器（导出折叠为 <details>）：内置候选 + customThinkMsg_<platform> 自定义覆盖 */
const THINK_MSG_SELECTORS = {
    chatgpt:  '[data-testid="reasoning"],[class*="reasoning-content"],[class*="thinking-content"]',
    deepseek: '.ds-think-content,[class*="ds-thinking"],[class*="ds-reasoning"],[class*="thinking-content"]',
    grok:     '[class*="thinking-content"],[class*="reasoning-content"],[data-testid="reasoning"]',
    tongyi:   '[class*="thinking-content"],[class*="reasoning-content"]',
    qwen:     '[class*="thinking-content"],[class*="reasoning-content"],[data-testid="reasoning"]',
    gemini:   'model-thoughts,.thoughts,[class*="thinking-content"]',
    aistudio: 'ms-thought-chunk,ms-thought-activity-chunk,ms-agent-activity-steps,.thought-content,details.thought',
    claude:   '[data-testid="thinking-block"],[class*="thinking-content"],[class*="reasoning-content"]',
    kimi:     '.toolcall-container.thinking-container,.thinking-container',
    yuanbao:  '.hyc-component-reasoner__think,.hyc-component-deepsearch-cot__think,.hyc-common-markdown-style-cot',
    chatglm:  '.advance-thinking,.advance-thinking-area,.advanced-thinking,.advanced-thinking-data,.text-advance-thinking-content,.thinking-chain-container,.thinking-block,.thinking-content,.thinking-item,[class*="thinking"]',
    zai:      '.thinking-chain-container,.thinking-block',
    perplexity:'[class*="thinking-content"],[class*="reasoning-content"]',
    doubao:   '[data-testid="think_message"],[class*="thinking-content"],[class*="reasoning-content"]',
    generic:  '[data-testid="reasoning"],[class*="thinking-content"],[class*="reasoning-content"],.ds-think-content'
};
const ASSISTANT_MSG_SELECTORS = {
    chatgpt:  'div[data-message-author-role="assistant"],[data-response-body],[data-markdown-text-style="assistant-message"]',
    deepseek: '.ds-markdown',
    grok:     '[data-testid="bot-message"],[data-testid="assistant-message"],.message-bubble-bot,[class*="bot-bubble"]',
    tongyi:   '.bot-msg,div[class*="bot-msg"],[class*="--bot"]',
    qwen:     'div[class*="assistant-message"],[data-role="assistant"],.ai-bubble',
    gemini:   'model-response,.model-response-text,.markdown',
    aistudio: '.chat-turn-container.model,.model-prompt-container,[data-turn-role="Model" i]',
    claude:   '[data-testid="assistant-message"]',
    kimi:     '.segment.segment-assistant',
    yuanbao:  '.agent-chat__list__item--ai',
    chatglm:  '.assistant-message-item',
    zai:      '#chat-container .markdown-prose:not(.chat-user),#chat-container [data-message-author-role="assistant"],#chat-container .message-assistant,#chat-container .assistant-message,#chat-container .markdown-body,#chat-container .prose,#chat-container [data-markdown],[id^="message-"]:not(.user-message) .markdown-prose:not(.chat-user),[id^="message-"]:not(.user-message) .markdown-body',
    perplexity:'.prose[data-renderer="lm"]',
    doubao:   '[data-testid="receive_message"],[class*="message-item-content--bot"],div[class*="receive-message"]',
    generic:  'div[class*="markdown"],.markdown-body,.prose,[class*="assistant"],[data-message-author-role="assistant"],[data-role="assistant"],[class*="bot-message"],[class*="ai-message"],[class*="msg-assistant"],[class*="receive-message"],[class*="reply-content"]'
};
/* 消息角色判定：只匹配元素自身——mdBlocks 自上而下遍历，最先命中的就是最外层消息元素。
   双重命中（过宽选择器）不可判定；命中元素内部还嵌着另一角色的消息 → 它是外层包装，继续下钻 */
function msgRoleOf(n){
    if(n.nodeType!==1||!n.matches)return null;
    if(n.closest&&n.closest(OWN_UI_SEL))return null;
    try{
        const us=userMsgSelector(), as=aiMsgSelector();
        const isU=us?n.matches(us):false, isA=as?n.matches(as):false;
        if(isU&&isA)return null;
        /* generic 的 AI 选择器含 .prose/[class*="markdown"]，不能把显式用户容器内这些正文类当成嵌套 AI 消息 */
        if(STATE.currentPlatform==='generic')return isU?'user':(isA?'ai':null);
        if(isU&&as&&n.querySelector(as))return null;
        if(isA&&us&&n.querySelector(us))return null;
        return isU?'user':(isA?'ai':null);
    }catch(e){ return null; }
}
/* 共用导出核心：单元素 → 最佳导出文本。结构能转 Markdown 用 md，否则降级 innerText 纯文本。
   返回 {text,md} 或 null（两者皆空）。整页导出调用；
   allowRole=true 时启用角色标注，默认关闭 */
function mdFromElement(el,allowRole){
    if(!el||el.nodeType!==1)return null;
    const md=mdBlocks(el,allowRole?false:true).replace(/\n{3,}/g,'\n\n').trim();
    if(md)return {text:md,md:true};
    const text=(el.innerText||'').replace(/\n{3,}/g,'\n\n').trim();
    return text?{text:text,md:false}:null;
}

/* ============================================================================
   17. IMPORT / EXPORT / RESET
   ============================================================================ */
function resetSettings(){
    /* 行内二次确认：第一次点击仅武装按钮（3 秒后自动解除），再点一次才真正重置。
       文案改在内层 span 上，保留 data-i18n-key 节点以便 updateUIText 自动恢复 */
    const btn=document.getElementById('enh-nav-reset-settings');
    if(btn&&btn.dataset.armed!=='1'){
        const label=btn.querySelector('span');
        btn.dataset.armed='1';
        if(label){ btn.dataset.origText=label.textContent; label.textContent=t('resetConfirmInline'); }
        else{ btn.dataset.origText=btn.textContent; btn.textContent=t('resetConfirmInline'); }
        btn.classList.add('enh-nav-arming');
        setTimeout(()=>{
            if(btn.dataset.armed==='1'){
                btn.dataset.armed='';
                const l=btn.querySelector('span');
                if(l&&btn.dataset.origText)l.textContent=btn.dataset.origText;
                else if(btn.dataset.origText)btn.textContent=btn.dataset.origText;
                btn.classList.remove('enh-nav-arming');
            }
        },3000);
        return;
    }
    if(btn){
        btn.dataset.armed='';
        btn.classList.remove('enh-nav-arming');
    }
    SETTING_KEYS.forEach(k=>GM_setValue(k,CONFIG.defaults[k]));
    GM_setValue(POS_KEY,'');
    GM_setValue(SITE_KEY,'{}');
    GM_setValue('freeBtnPos','');
    GM_setValue('sectionPanelPinned',true);
    Object.keys(CONFIG.platforms).forEach(p=>{
        GM_setValue('customSelector_'+p,'');
        GM_setValue('customUserMsg_'+p,'');
        GM_setValue('customAiMsg_'+p,'');
        GM_setValue('customThinkMsg_'+p,'');
        GM_setValue(AUTO_SEL_KEY+p,'');
        GM_setValue(AUTO_LAZY_KEY+p,'');
    });
    /* 清除所有站点的 TOC 持久累积桶（重置后目录从零重新累积）；有删除权限时直接删键 */
    try{ GM_listValues().filter(k=>k.startsWith('tocStore_')).forEach(k=>deleteStoreKey(k,'[]')); }catch(e){}
    try{ GM_listValues().filter(k=>k.startsWith('promptStore_')).forEach(k=>deleteStoreKey(k,'[]')); }catch(e){}
    try{ GM_setValue(TOC_META_KEY,'{}'); }catch(e){}
    location.reload();
}
function exportSettings(){
    const data={};
    data.version=SCRIPT_VERSION;
    data.exportedAt=new Date().toISOString();
    SETTING_KEYS.forEach(k=>{data[k]=GM_getValue(k,CONFIG.defaults[k]);});
    try{ GM_listValues().filter(k=>k.startsWith('customSelector_')||k.startsWith('customUserMsg_')||k.startsWith('customAiMsg_')||k.startsWith('customThinkMsg_')).forEach(k=>{data[k]=GM_getValue(k,'');}); }catch(e){}
    try{
        /* 全部域名 profile 一并导出（含各站点 freeBtnPos，支持任意多个 siteProfile_* 键） */
        const all=loadSiteProfiles();
        Object.keys(all).forEach(host=>{
            const rec=all[host];
            if(rec&&rec.keys&&typeof rec.keys==='object'&&Object.keys(rec.keys).length)data['siteProfile_'+host]=rec.keys;
        });
        const fb=GM_getValue('freeBtnPos',''); if(fb)data.freeBtnPos=fb;
        data.sectionPanelPinned=GM_getValue('sectionPanelPinned',true);
    }catch(e){}
    const json=JSON.stringify(data,null,2);
    copyText(json,()=>showToast(t('toastExported')),()=>{console.log(json);showToast(t('toastJsonConsole'));});
}
/* 导入弹窗：取代 window.prompt——Chromium 里 prompt 是单行输入且有长度上限，带站点配置/自定义选择器的 JSON 会被截断 */
function closeImportDialog(){
    const m=document.getElementById('enh-nav-import-modal');
    if(!m||!m.classList.contains('visible'))return false;
    m.classList.remove('visible');
    return true;
}
function ensureImportDialog(){
    let m=document.getElementById('enh-nav-import-modal');
    if(m)return m;
    m=document.createElement('div');
    m.id='enh-nav-import-modal';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true');
    const box=document.createElement('div'); box.className='enh-nav-import-box';
    setSafeHTML(box,
        '<div class="enh-nav-import-head"><strong data-i18n-key="importBtn"></strong>'+
        '<button type="button" id="enh-nav-import-x" class="enh-nav-import-x" data-i18n-prop="title,aria-label" data-i18n-key="close" title="Close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+
        '<textarea id="enh-nav-import-text" class="enh-nav-import-text enh-nav-scroll" spellcheck="false" data-i18n-prop="placeholder" data-i18n-key="importPrompt" placeholder="Paste settings JSON"></textarea>'+
        '<div class="enh-nav-import-err" id="enh-nav-import-err" role="alert"></div>'+
        '<div class="enh-nav-import-actions">'+
        '<button type="button" id="enh-nav-import-cancel" class="enh-nav-reset-btn" data-i18n-key="importCancel"></button>'+
        '<button type="button" id="enh-nav-import-confirm" class="enh-nav-reset-btn enh-accent-btn" data-i18n-key="importConfirm"></button>'+
        '</div>');
    m.appendChild(box);
    document.body.appendChild(m);
    m.addEventListener('mousedown',e=>{ if(e.target===m)closeImportDialog(); });
    document.getElementById('enh-nav-import-x').onclick=closeImportDialog;
    document.getElementById('enh-nav-import-cancel').onclick=closeImportDialog;
    document.getElementById('enh-nav-import-confirm').onclick=submitImportDialog;
    const ta=document.getElementById('enh-nav-import-text');
    ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); submitImportDialog(); } });
    try{ updateUIText(); }catch(e){}
    return m;
}
function submitImportDialog(){
    const ta=document.getElementById('enh-nav-import-text'); if(!ta)return;
    const err=document.getElementById('enh-nav-import-err');
    const raw=ta.value.trim();
    if(!raw){ if(err)err.textContent=t('importEmpty'); return; }
    if(applyImportedSettings(raw)){
        if(err)err.textContent='';
        closeImportDialog();
        showToast(t('toastImported'));
        setTimeout(()=>location.reload(),800);
    }else{
        if(err)err.textContent=t('toastImportFail');
        showToast(t('toastImportFail'));
    }
}
function importSettings(){
    const m=ensureImportDialog();
    const err=document.getElementById('enh-nav-import-err'); if(err)err.textContent='';
    const ta=document.getElementById('enh-nav-import-text');
    if(ta){ ta.value=''; setTimeout(()=>{ try{ ta.focus(); }catch(e){} },0); }
    m.classList.add('visible');
}
const UNSAFE_IMPORT_KEYS=new Set(['__proto__','constructor','prototype']);
function applyImportedSettings(raw){
    try{
        const data=JSON.parse(raw);
        if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('not an object');
        const normalized=normalizeSettings(data);
        SETTING_KEYS.forEach(k=>GM_setValue(k,normalized[k]));
        /* 导入按导出快照覆盖非缓存类配置：未包含的站点配置/自定义选择器不能残留成旧值；
           阅读位置、星标与目录/提问缓存不在导出范围内，保持不动 */
        try{ GM_setValue(SITE_KEY,'{}'); GM_setValue('freeBtnPos',''); }catch(e){}
        STATE.sectionPinned=true;
        try{ GM_setValue('sectionPanelPinned',true); }catch(e){}
        try{
            GM_listValues().filter(k=>/^(customSelector|customUserMsg|customAiMsg|customThinkMsg)_/.test(k)).forEach(k=>GM_setValue(k,''));
        }catch(e){}
        Object.entries(data).forEach(([k,v])=>{
            const m=/^(customSelector|customUserMsg|customAiMsg|customThinkMsg)_([a-z0-9-]+)$/.exec(k);
            if(m){
                const sel=normalizeSelector(v);
                GM_setValue(m[0],sel||'');
                invalidateMsgSelCache(); /* 消息标记键被覆盖时置空解析缓存（容器键写入为无害空操作） */
                return;
            }
            if(k==='sectionPanelPinned'){
                STATE.sectionPinned=normalizeBoolean(v,true);
                try{ GM_setValue('sectionPanelPinned',STATE.sectionPinned); }catch(e){}
                return;
            }
            const sp=/^siteProfile_(.+)$/.exec(k);
            if(sp&&v&&typeof v==='object'&&!Array.isArray(v)){
                const host=sp[1];
                /* 域名白名单：挡掉 __proto__/constructor/prototype 这类键，避免改写 map 原型 */
                if(UNSAFE_IMPORT_KEYS.has(host)||!/^[a-z0-9.-]+$/i.test(host))return;
                /* 还原域名 profile：只收 SETTING_KEYS / freeBtnPos，并经 normalizeSettings 校验；先剔掉危险键再归一化 */
                const clean={};
                Object.keys(v).forEach(pk=>{ if(!UNSAFE_IMPORT_KEYS.has(pk))clean[pk]=v[pk]; });
                const keys={};
                const norm=normalizeSettings(Object.assign({},CONFIG.defaults,clean));
                Object.keys(clean).forEach(pk=>{
                    /* perSiteConfig 恒为全局开关：不允许 siteProfile 里夹带覆盖 */
                    if(SETTING_KEYS.includes(pk)&&pk!=='perSiteConfig')keys[pk]=norm[pk];
                    else if(pk==='freeBtnPos'&&isValidFreePosJson(clean[pk]))keys[pk]=clean[pk];
                });
                if(Object.keys(keys).length){
                    const map=loadSiteProfiles();
                    map[host]={ts:Date.now(),keys};
                    saveSiteProfiles(map);
                }
                return;
            }
            if(k==='freeBtnPos'&&isValidFreePosJson(v)){ try{ GM_setValue('freeBtnPos',v); }catch(e){} }
        });
        return true;
    }catch(e){ return false; }
}

/* ============================================================================
   18. INIT & OBSERVER
   ============================================================================ */
function loadSettings(){
    const raw={};
    SETTING_KEYS.forEach(k=>{raw[k]=GM_getValue(k,CONFIG.defaults[k]);});
    STATE.settings=normalizeSettings(raw);
    /* 每站点叠加：perSiteConfig 为全局开关 */
    if(STATE.settings.perSiteConfig){
        const prof=currentSiteProfile();
        if(prof){
            /* 排除 perSiteConfig，避免站点 profile 覆盖全局开关 */
            const profKeys=Object.assign({},prof); delete profKeys.perSiteConfig;
            const merged=Object.assign({},raw,profKeys);
            STATE.settings=normalizeSettings(merged);
        }
    }
    STATE.sectionPinned=normalizeBoolean(GM_getValue('sectionPanelPinned',true),true);
}
/* ============================================================================
   19. SPA 路由拦截（wrap history.pushState/replaceState + popstate）
   ============================================================================ */
function resetRuntimeCaches(routeChanged){
    cancelVirtualSeek();
    cancelLandingGuard();
    if(STATE.anchorSampleTimer){ try{clearTimeout(STATE.anchorSampleTimer);}catch(e){} STATE.anchorSampleTimer=null; }
    if(typeof STATE.anchorSampleIdleCancel==='function'){ try{ STATE.anchorSampleIdleCancel(); }catch(e){} STATE.anchorSampleIdleCancel=null; }
    STATE.lastScrollActivityTs=0;
    try{ persistPromptStore(true); }catch(e){}
    STATE.promptStore=null; STATE.promptDirty=false;
    hideUndoBar();
    hideRingHud();
    hideNavTooltip();
    /* 路由/容器切换统一复位：通知态、高度基线、高亮索引、上一问状态、几何缓存、目录脏标记与缓存全部归零 */
    STATE.newContentPending=false;
    STATE.growthH=null; STATE.growthEl=null; STATE.growthTailEl=null; STATE.growthTailLen=0;
    STATE.tailTrackEl=null; STATE.tailTrackLen=0; STATE.tailTrackDelta=0; STATE.tailCalibTs=0;
    STATE.mutBurstTs=0; STATE.mutBurstCount=0;
    STATE.autoLazySigC=null; STATE.autoLazySigEl=null; STATE.autoLazySigLen=0; STATE.autoLazySigTs=0;
    STATE.autoLazyHits=0; STATE.autoLazyLastGrowTs=0; STATE.autoLazyHitEl=null;
    STATE.lastNearTopTs=0;
    STATE.lastActiveSectionIdx=-1;
    STATE.sectionHeadings=[]; STATE.sectionHeadingItems=[];
    STATE.prevUserDim=null;
    STATE.virtualProbe=null; STATE.virtualEvidenceBucket='';
    STATE.geoMsgCache=null;
    STATE.domDirty=true; STATE.headingDirty=true;
    STATE.sectionCache=null;
    STATE.headingScanCache=null; STATE.sectionRenderLimit=0;
    STATE.sectionHasMore=false; STATE.sectionSearchFullRender=false;
    STATE.anchorTextCache=null;
    if(STATE.posSaveTimer){ try{clearTimeout(STATE.posSaveTimer);}catch(e){} STATE.posSaveTimer=null; }
    STATE.posScrollActivityTs=0;
    STATE.docHeadings=null; STATE.docHeadingsEl=null;
    STATE.revEl=null; STATE.revVal=false;
    if(routeChanged){
        STATE.userInteractedHref=null; /* 新路由：允许对新页做位置恢复 */
        STATE.routePending=true; /* 新路由 DOM 可能晚于 pushState 才替换：过渡期禁止前页 DOM 写入新目录桶 */
        syncTocBucket();
    }else{
        /* 切容器瞬间若 URL 已先行变化，立即改走路由切换，避免新页采样写进旧 tocStore */
        if(location.href!==STATE.lastHref){ try{ onSpaNavigate(); }catch(e){} return; }
        try{ loadPromptStore(STATE.tocBucket); }catch(e){} /* 同路由切换容器：保留已缓存的提问锚点并锁定同一桶 */
    }
}
/* 记录一次路由切换：保存离开前的位置、切到新目录桶、按可用容器刷新滚动状态 */
function applyRouteSnapshot(){
    savePositionBeforeRouteChange(STATE.lastHref); /* 离开当前路由前补存位置 */
    STATE.lastHref=location.href;
    STATE.routeSeq=(STATE.routeSeq||0)+1;
    resetRuntimeCaches(true);
    STATE.scrollContainer=findScrollContainer();
    if(STATE.scrollContainer&&STATE.scrollContainer!==STATE.scrollBoundElement)bindScrollEvents();
    updateScrollState();
    restoreScrollPosition();
    syncPrevUserDim();
}
function onSpaNavigate(){
    if(location.href===STATE.lastHref)return;
    applyRouteSnapshot();
    const seq=STATE.routeSeq;
    /* SPA 首帧 DOM 可能尚未替换，500ms 后再刷新目录并检查容器 */
    setTimeout(()=>{
        if(seq!==STATE.routeSeq)return;
        if(location.href!==STATE.lastHref){ onSpaNavigate(); return; }
        const nextCont=findScrollContainer();
        if(nextCont&&nextCont!==STATE.scrollContainer)switchScrollContainer(nextCont);
        STATE.routePending=false;
        refreshPanelsInteractive();
        updateScrollState();
        restoreScrollPosition();
        syncPrevUserDim();
    },500);
}
function bindSpaHistory(){
    if(STATE.spaBound)return;
    STATE.spaBound=true;
    const wrap=name=>{
        const orig=history[name];
        if(typeof orig!=='function')return;
        history[name]=function(){
            const ret=orig.apply(this,arguments);
            setTimeout(onSpaNavigate,0);
            return ret;
        };
    };
    wrap('pushState'); wrap('replaceState');
    window.addEventListener('popstate',()=>setTimeout(onSpaNavigate,0));
}
function init(){
    if(!document.body){ document.addEventListener('DOMContentLoaded',init,{once:true}); return; }
    if(document.getElementById('enh-nav-container'))return;
    if(!STATE.isKeyBound){ document.addEventListener('keydown',stopAutoScrollOnUserKey); document.addEventListener('keydown',handleKeyboardShortcuts); document.addEventListener('keydown',handleScrollKeyForward); STATE.isKeyBound=true; }
    STATE.scrollContainer=findScrollContainer();
    loadSettings();
    sweepStaleStoreRecords();
    loadTocStore(); /* 先清扫过期/超量桶，当前桶若被清掉再加载即为空，内存与存储一致 */
    loadPromptStore();
    bindSpaHistory();
    injectStyles();
    applyThemeStyle(STATE.settings.themeStyle);
    applyAccent(STATE.settings.themeColor);
    applyUiFont(STATE.settings.uiFont);
    createUI();
    updateMainBtnMode();
    applyEmojiArrow();
    attachEventListeners();
    applyButtonPosition(STATE.settings.buttonPosition);
    STATE.retryCount=0;
    bindScrollEvents();
    restoreScrollPosition();
    updateUIText();
    updateScrollState();
    syncPrevUserDim();
    addCopyToKatexElements();
    if(!STATE.pagehideBound){
        STATE.pagehideBound=true;
        window.addEventListener('pagehide',()=>{ saveScrollPosition(true); persistTocStore(true); persistPromptStore(true); });
        document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden'){ saveScrollPosition(true); persistTocStore(true); persistPromptStore(true); } });
    }
    if(!STATE.scrollContainer&&STATE.retryCount<STATE.maxRetries)init_retry();
    const observer=new MutationObserver(mutations=>{
        if(!STATE.observerPendingNodes)STATE.observerPendingNodes=[];
        const scNow=STATE.scrollContainer;
        const scoped=scNow&&scNow.isConnected&&scNow!==document.body&&scNow!==document.documentElement&&scNow!==(document.scrollingElement||document.documentElement);
        /* 尾部长度增量追踪：只对当前末尾内容元素累加增删字符数（替代每 tick 全量 textContent 序列化） */
        const tailObs=STATE.tailTrackEl;
        const tailObsActive=!!(tailObs&&tailObs.isConnected);
        let batchContent=false;
        for(const m of mutations){
            if(m.type==='characterData'){
                /* 流式改已有标题文本（不新增节点）也要重建目录：只认标题/role=heading 内的文本变化，忽略自身 UI 与容器外时钟/角标 */
                const pe=m.target&&m.target.parentElement;
                if(pe&&pe.closest&&!pe.closest(OWN_UI_SEL)&&!pe.closest('.katex-copy-btn')){
                    if(scoped&&!scNow.contains(pe)&&!(pe.contains&&pe.contains(scNow)))continue;
                    STATE.lastContentMutationTs=performance.now(); batchContent=true; /* 流式文本更新：供自动滚动待机跟随判定 */
                    if(tailObsActive&&m.target&&tailObs.contains(m.target)){
                        const oldLen=m.oldValue?m.oldValue.length:0;
                        const newLen=(m.target.data!=null?m.target.data.length:(m.target.textContent||'').length);
                        STATE.tailTrackDelta+=(newLen-oldLen);
                    }
                    const pseudoP=pe.closest&&pe.closest('p');
                    if(pe.closest('h1,h2,h3,h4,h5,h6,[role="heading"]')||(pseudoP&&PSEUDO_HEADINGS.has(pseudoP))){ STATE.domDirty=true; STATE.headingDirty=true; }
                    if(STATE.anchorTextCache){ const a=pe.closest('pre,table'); if(a)STATE.anchorTextCache.delete(a); }
                }
                continue;
            }
            /* 子节点增删对尾部长度的影响（仅当变更发生在末尾元素内部） */
            if(tailObsActive&&m.target&&(m.target===tailObs||tailObs.contains(m.target))){
                let d=0;
                const lenOf=n=>n.nodeType===3?((n.data||'').length):((n.textContent||'').length);
                for(const n of m.addedNodes)d+=lenOf(n);
                for(const n of m.removedNodes)d-=lenOf(n);
                if(d)STATE.tailTrackDelta+=d;
            }
            /* 代码块/表格子树变更：让 collectAnchors 的文本摘要缓存失效（自身 UI 不在观察范围外的均安全 no-op） */
            if(STATE.anchorTextCache){
                if(m.target&&m.target.closest){ const a=m.target.closest('pre,table'); if(a)STATE.anchorTextCache.delete(a); }
                for(const rn of m.removedNodes){
                    if(rn&&rn.nodeType===1&&rn.closest){ const a=rn.closest('pre,table'); if(a)STATE.anchorTextCache.delete(a); }
                }
            }
            for(const n of m.addedNodes){
                if(n.nodeType===3){
                    /* 流式纯文本节点追加（appendChild(textNode)）：同样算内容变更，否则 lastContentMutationTs 停留在上一条元素变更上 */
                    if(!m.target||(m.target.closest&&m.target.closest(OWN_UI_SEL)))continue;
                    if(scoped&&!scNow.contains(m.target)&&!(m.target.contains&&m.target.contains(scNow)))continue;
                    if((n.data||'').length){ STATE.lastContentMutationTs=performance.now(); STATE.domDirty=true; batchContent=true; }
                    continue;
                }
                if(n.nodeType!==1)continue;
                /* 忽略脚本自身 UI 与公式复制按钮的增删：避免目录重建反过来触发观察→自激 tick */
                if(n.closest&&(n.closest(OWN_UI_SEL)||n.closest('.katex-copy-btn')))continue;
                /* 容器不是 body/html 时，只认容器内变更；站点 tooltip/浮层/角标等外部节点不置 domDirty（容器替换/包裹祖先例外） */
                if(scoped&&!scNow.contains(n)&&!(n.contains&&n.contains(scNow)))continue;
                STATE.lastContentMutationTs=performance.now(); batchContent=true; /* 流式新增节点：供自动滚动待机跟随判定 */
                STATE.observerPendingNodes.push(n);
                STATE.domDirty=true; /* 页面真实内容变化：标记目录需重建（流式期由守卫推迟到流停，见 updateSectionNav） */
                if(containsHeadingLike(n))STATE.headingDirty=true; /* 标题类节点：立即重建，不等流结束 */
            }
        }
        if(batchContent){
            const bt=performance.now();
            STATE.mutBurstCount=bt-(STATE.mutBurstTs||0)<1200?(STATE.mutBurstCount||0)+1:1;
            STATE.mutBurstTs=bt;
            STATE.contentEpoch=(STATE.contentEpoch||0)+1; /* 标题扫描签名失效（collectHeadings 缓存） */
        }
        /* 批量扫描：单批节点量过大时丢最旧的（祖先子树通常仍在队内，KaTeX 扫描覆盖不受影响） */
        if(STATE.observerPendingNodes.length>120)STATE.observerPendingNodes.splice(0,STATE.observerPendingNodes.length-120);
        scheduleAnchorSample(320);
        if(STATE.observerScheduled)return;
        STATE.observerScheduled=true;
        setTimeout(()=>{ STATE.observerScheduled=false; observerTick(); },260);
    });
    if(document.body)observer.observe(document.body,{childList:true,subtree:true,characterData:true,characterDataOldValue:true});
    console.log('[AI Chat Scroll Navigator] v0.43 initialized ('+STATE.currentPlatform+')');
    if(STATE.currentPlatform==='claude')console.warn('[AI Chat Scroll Navigator] Claude selectors are untested; use Alt+M to customize if needed.');
}
function init_retry(){
    STATE.retryCount++;
    setTimeout(()=>{
        const next=findScrollContainer();
        if(next)switchScrollContainer(next); /* 与常规容器切换同口径：复位缓存、重绑、恢复位置、同步上一问与目录面板 */
        else if(STATE.retryCount<STATE.maxRetries)init_retry();
    },1000*Math.pow(1.8,STATE.retryCount));
}
function observerTick(){
    /* 路由轮询兜底（history 未被拦截时）：与 pushState 钩子走同一套切换流程，避免漏绑新容器/面板不刷新 */
    if(location.href!==STATE.lastHref){
        onSpaNavigate();
    }
    /* 容器重探节流：已连接时 2s 一查（流式期每 tick 强制 layout 太贵），断连立即重探 */
    const tickTs=performance.now();
    const scNow=STATE.scrollContainer;
    if(!scNow||!scNow.isConnected){
        verifyContainer();
        STATE.containerCheckTs=tickTs;
    }else if(tickTs-STATE.containerCheckTs>2000){
        STATE.containerCheckTs=tickTs;
        const current=findScrollContainer();
        if(current&&scNow!==current)switchScrollContainer(current);
    }
    /* 新回复提示：容器增高且「底部内容确有新增」时显示；基线独立于滚动更新。
       只看 scrollHeight 会把顶部懒加载历史、图片延迟撑高、展开思考块、窗口换行一并误报：
       这里额外跟踪末尾内容元素（跳过空哨兵节点）及其文本长度，仅末尾消息被追加/流式增长才提示 */
    const sc=STATE.scrollContainer;
    if(sc&&sc.isConnected){
        const h=sc.scrollHeight;
        /* 根滚动容器（html/body）的 lastElementChild 恒为 body，末尾内容要看 body 的最后一个有效业务节点；
       统一跳过自身 UI/脚本节点，并在单包裹容器（如 .message-list）里下钻到真实消息级节点 */
        const tailRoot=isRootScrollerEl(sc)?(document.body||document.documentElement):sc;
        const tailEl=lastContentEl(tailRoot);
        const obsNow=performance.now();
        /* 尾部长度：默认用 MutationRecord 增量维护（见 observer 回调），仅换尾元素或每 2s 校准一次时才读 textContent */
        let tailLen;
        if(tailEl&&STATE.tailTrackEl===tailEl&&STATE.tailCalibTs&&obsNow-STATE.tailCalibTs<=2000){
            tailLen=Math.max(0,STATE.tailTrackLen+STATE.tailTrackDelta);
            STATE.tailTrackLen=tailLen; STATE.tailTrackDelta=0;
        }else{
            tailLen=((tailEl&&tailEl.textContent)||'').length;
            STATE.tailTrackEl=tailEl; STATE.tailTrackLen=tailLen; STATE.tailTrackDelta=0; STATE.tailCalibTs=obsNow;
        }
        /* 首内容签名降频：仅在贴顶附近或每 3s 采样，避免每 tick 对整条首消息做 textContent 序列化 */
        const nearTopSoon=!!(STATE.lastNearTopTs&&obsNow-STATE.lastNearTopTs<5000);
        let headSig;
        const needHead=STATE.growthEl!==sc||STATE.growthH==null||STATE.autoLazySigC!==sc||!STATE.autoLazySigEl||nearTopSoon||obsNow-(STATE.autoLazySigTs||0)>=3000;
        if(needHead){
            headSig=firstContentSig(tailRoot);
            STATE.autoLazySigTs=obsNow;
        }else{
            headSig={el:STATE.autoLazySigEl,len:STATE.autoLazySigLen};
        }
        if(STATE.growthEl!==sc||STATE.growthH==null){
            STATE.growthEl=sc; STATE.growthH=h;
            STATE.growthTailEl=tailEl; STATE.growthTailLen=tailLen;
            STATE.autoLazySigC=sc; STATE.autoLazySigEl=headSig.el; STATE.autoLazySigLen=headSig.len;
        }else{
            const prevH=STATE.growthH;
            const prevTail=STATE.growthTailEl, prevLen=STATE.growthTailLen;
            STATE.growthH=h; STATE.growthTailEl=tailEl; STATE.growthTailLen=tailLen;
            const tailChanged=(tailEl!==prevTail)||(tailLen>prevLen+4);
            const headChanged=STATE.autoLazySigC!==sc||headSig.el!==STATE.autoLazySigEl||headSig.len>STATE.autoLazySigLen+4;
            STATE.autoLazySigC=sc; STATE.autoLazySigEl=headSig.el; STATE.autoLazySigLen=headSig.len;
            /* 懒惰顶部自动识别：用户本页已真实交互（滚轮/触摸/指针）+ 最近 3.5s 贴顶 + 高度增长 >100 + 首内容变化且末尾未变（顶部 prepend），
               与底部流式 append、整页增高及首屏 hydration 撑高区分；本会话连续 2 次纯 prepend 才持久化，中途尾部增长会打断计数，已知虚拟列表平台直接跳过 */
            const prependCandidate=!skipsAutoLazyTopPlatform()&&h>prevH+100&&headChanged&&STATE.userInteractedHref===location.href&&STATE.lastNearTopTs&&(obsNow-STATE.lastNearTopTs<3500);
            if(prependCandidate&&!tailChanged){
                if(STATE.autoLazyHitEl!==sc||obsNow-(STATE.autoLazyLastGrowTs||0)>12000)STATE.autoLazyHits=1;
                else STATE.autoLazyHits=(STATE.autoLazyHits||0)+1;
                STATE.autoLazyHitEl=sc; STATE.autoLazyLastGrowTs=obsNow;
                if(STATE.autoLazyHits>=2)markAutoLazyTop();
            }else if((h>prevH+100&&headChanged)||(tailChanged&&h>prevH+6)){
                /* 首尾同时变化或中途出现尾部增长：打断“连续 prepend”计数，避免把混合增长累计成误判 */
                STATE.autoLazyHits=0; STATE.autoLazyLastGrowTs=0; STATE.autoLazyHitEl=null;
            }
            if(h>prevH+6){
                /* 自动滚动待机跟随：流式新内容撑高容器后置 armed / 唤醒循环继续贴底 */
                if(STATE.isAutoScrolling){
                    if(STATE.autoScrollStandby)resumeAutoScrollIfStandby();
                    else STATE.autoScrollStandbyArmed=true;
                }
                if(tailChanged&&!STATE.wasNearBottom&&STATE.settings.showNewContentBadge&&!STATE.exportRunning)notifyNewChatContent();
            }
        }
    }
    /* 「跳到我的上一问」可用性：2.5s 节流，配合几何兜底缓存 */
    const tickNow=performance.now();
    if(tickNow-STATE.prevUserCheckTs>2500){ STATE.prevUserCheckTs=tickNow; syncPrevUserDim(); }
    /* 主题自动跟随站点深浅：2s 节流重估，亮度翻转才重新套用 token */
    if(STATE.settings.themeStyle==='auto'&&tickNow-STATE.themeCheckTs>2000){
        STATE.themeCheckTs=tickNow;
        const light=siteIsLight();
        if(light!==STATE.siteThemeLight)applyThemeStyle('auto');
    }
    const sectionPanel=document.getElementById('enh-nav-section-panel');
    if(!STATE.routePending&&sectionPanel&&sectionPanel.classList.contains('visible')){
        const now=performance.now(), elapsed=now-STATE.lastSectionRefreshTs;
        if(elapsed>2000){ STATE.lastSectionRefreshTs=now; updateSectionNav(); }
        else if(!STATE.sectionRefreshTimer){
            STATE.sectionRefreshTimer=setTimeout(()=>{
                STATE.sectionRefreshTimer=null;
                const p=document.getElementById('enh-nav-section-panel');
                if(!p||!p.classList.contains('visible'))return;
                STATE.lastSectionRefreshTs=performance.now(); updateSectionNav();
            },2000-elapsed);
        }
    }
    if(!document.getElementById('enh-nav-container')){
        /* 重建限速：宿主/扩展若高频移除我们的 UI，createUI 最高 6 次/10s，超出静默跳过（防重建风暴卡死页面） */
        const nowTs=performance.now();
        STATE.uiRecreateTs=(STATE.uiRecreateTs||[]).filter(ts=>nowTs-ts<10000);
        if(STATE.uiRecreateTs.length<6){
            STATE.uiRecreateTs.push(nowTs);
            /* 重建后恢复主按钮模式、emoji 属性与初始滚动状态 */
            createUI(); attachEventListeners(); updateIcons(); updateUIText();
            updateMainBtnMode(); applyEmojiArrow();
            applyButtonPosition(STATE.settings.buttonPosition); updateScrollState();
            STATE.prevUserDim=null; syncPrevUserDim(); /* 新按钮没有旧 class，必须无条件重算「上一问」置灰态 */
        }else if(!STATE.uiRecreateWarned){
            STATE.uiRecreateWarned=true;
            console.warn('[AI Chat Scroll Navigator] UI removal loop detected — auto-rebuild paused (max 6 per 10s) / UI 被页面或扩展反复移除，已暂停自动重建（每 10s 最多 6 次）');
        }
    }
    const pending=STATE.observerPendingNodes; STATE.observerPendingNodes=null;
    const now=performance.now();
    const mathSel=MATH_WRAP_SEL+',.katex';
    if(pending&&pending.length){
        /* 同一批新增节点里多个公式往往共享同一个父容器：先按根去重再扫描，避免同一子树被反复 querySelectorAll */
        const roots=new Set();
        for(const n of pending){
            if(n.nodeType!==1)continue;
            /* 叶子元素不可能再包含公式节点：仅在自身匹配或带子元素时才做 querySelector，流式 token 叶子节点直接跳过 */
            if(typeof n.matches==='function'&&n.matches(mathSel)){ roots.add(n.parentElement||n); continue; }
            const math=(n.firstElementChild&&typeof n.querySelector==='function'&&n.querySelector(mathSel))||(typeof n.closest==='function'&&n.closest(mathSel));
            if(math){ roots.add(math.parentElement||math); continue; }
            if(n.shadowRoot&&typeof n.shadowRoot.querySelector==='function'){
                try{ if(n.shadowRoot.querySelector(mathSel))roots.add(n); }catch(e){}
            }
        }
        roots.forEach(r=>{ if(r&&r.isConnected)addCopyToKatexElements(r); });
    }else if(now-STATE.lastKaTeXScanTs>60000){ STATE.lastKaTeXScanTs=now; addCopyToKatexElements(); }
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();
