# Scroll 事件实测与修复详解（ChatGPT / Grok）

本文记录 0.36 期间「向上/向下滚动失效 + 回弹」bug 的**实测证据、根因、修复机制与复测方法**。
这是诊断参考文档，**不是脚本代码**——里面的测试函数是破坏性的（会真实滚动页面），只在浏览器控制台手动跑。

---

## 一、实测诊断函数（控制台粘贴即用）

### 1.1 Grok：验证 smooth 失效 / instant 有效

```js
(()=>{
  const sel=document.querySelectorAll('.scrollbar-gutter-stable,[data-testid="chat-transcript-scroller"]');
  const e=document.querySelector('[data-testid="chat-transcript-scroller"]');
  if(!e)return 'NO GROK SCROLLER';
  const before=e.scrollTop;
  e.scrollTo({top:0,behavior:'smooth'});          // 原脚本的写法
  setTimeout(()=>{
    const afterSmooth=e.scrollTop;                 // 观察 smooth 是否没动
    e.dispatchEvent(new WheelEvent('wheel',{deltaY:-2,bubbles:true})); // 合成手势解锁
    e.scrollTo({top:0,behavior:'instant'});        // 修复后的写法
    setTimeout(()=>console.log({
      matchedCount:sel.length,
      matched:[...sel].map(x=>({tag:x.tagName,cls:String(x.className||'').slice(0,40),h:x.clientHeight,sh:x.scrollHeight,st:x.scrollTop})),
      isNativeScrollTo:e.scrollTo.toString().includes('[native code]'),
      before, afterSmooth, afterInstant:e.scrollTop
    }),400);
  },400);
  return 'TESTING... 1秒后看下方日志';
})()
```

### 1.2 容器属性探测（判断 flex-direction / scrollTop / anchor）

```js
(()=>{
  const e=document.querySelector('[data-testid="chat-transcript-scroller"],div[class*="group/scroll-root"]');
  if(!e)return 'NO CONTAINER';
  const s=getComputedStyle(e);
  const host=location.hostname;
  return {
    host,
    flexDir:s.flexDirection,
    overflowY:s.overflowY,
    anchor:s.overflowAnchor,
    scrollTop:e.scrollTop,
    max:e.scrollHeight-e.clientHeight,
    rectH:Math.round(e.getBoundingClientRect().height),
    testid:e.getAttribute('data-testid'),
    cls:(e.className||'').toString().slice(0,60)
  };
})()
```

### 1.3 ChatGPT：全 scroller 枚举

```js
(()=>{
  const all=[...document.querySelectorAll('*')];
  const scrollers=all.filter(el=>{
    const s=getComputedStyle(el);
    return /^(auto|scroll|overlay)$/.test(s.overflowY) && el.scrollHeight>el.clientHeight+1;
  }).map(el=>({
    tag:el.tagName,
    dataAttrs:[...el.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+(a.value?'='+a.value:'')),
    cls:String(el.className||'').slice(0,70),
    w:Math.round(el.getBoundingClientRect().width),
    h:Math.round(el.clientHeight),
    flexDir:getComputedStyle(el).flexDirection,
    overflowY:getComputedStyle(el).overflowY,
    scrollTop:el.scrollTop,
    max:el.scrollHeight-el.clientHeight,
    anchor:getComputedStyle(el).overflowAnchor,
    inMain:!!el.closest('main')
  }));
  const roots=[...document.querySelectorAll('[data-scroll-root]')].map(e=>String(e.className||'').slice(0,50));
  return {roots,scrollers};
})()
```

---

## 二、实测数据（坐实根因）

### 2.1 Grok 边缘跳转实测

```json
{ "matchedCount": 1, "before": 2393,
  "afterSmooth": 2393,   // smooth 向上：1 像素都没动
  "afterInstant": 0 }    // 手势解锁 + instant：稳稳到顶
```

### 2.2 Grok 容器属性

```json
{ "host":"grok.com", "flexDir":"row", "overflowY":"scroll", "anchor":"none",
  "scrollTop":2428, "max":2428, "testid":"chat-transcript-scroller" }
```

### 2.3 ChatGPT 容器属性（三 scroller）

```json
{
  "roots": [],   // 没有 [data-scroll-root] 元素
  "scrollers": [
    { "dataAttrs":["data-app-action-sidebar-scroll"], "w":340, "inMain":false },  // 侧边栏
    { "dataAttrs":["data-thread-frame-scrollbar=true","data-mcp-app-scroll-host=true","data-app-action-timeline-scroll"],
      "cls":"scrollContainer-fG6qEo thread-scroll-container peer/transcript",
      "w":1792, "flexDir":"column", "anchor":"none", "scrollTop":4172, "max":4430,
      "inMain":true },                                                              // ← 对话容器
    { "cls":"InlineCodePane-EYx4bd", "w":766, "inMain":true }                     // 代码窗格
  ]
}
```

---

## 三、根因结论（推翻了两个流行误判）

| 流行说法 | 实测结果 | 结论 |
|---|---|---|
| ChatGPT/Grok 用 `column-reverse`，scrollTop 是负数 | Grok `flexDir:row`、ChatGPT `flexDir:column`，scrollTop 均为正 | ❌ **错** |
| 未禁用 overflow-anchor 导致 smooth 期被拽回 | 两站都是 `anchor:none`（站点自己已禁用） | ❌ **错** |
| 存在 `[data-scroll-root]` | ChatGPT `roots: []` | ❌ **错**（旧版特征） |
| smooth 在 plane/timeline 渲染器上被贴底锁定覆盖 | 实测 afterSmooth 纹丝不动、afterInstant 到位 | ✅ **真因** |

**真因**：Grok 的 `data-transcript-renderer="plane"` 虚拟列表、ChatGPT 的 timeline 容器，会**覆盖无真实手势的 `behavior:'smooth'` 编程式滚动**。必须：
1. 用 `behavior:'instant'`
2. 先派发合成 `wheel` 手势解除站点贴底锁定
3. 短时抗回弹护卫兜住 content-visibility / 重绘引起的高度突变
4. 用户任一真实输入立即销毁护卫，不抢控制权

---

## 四、脚本对应实现（0.36 已落地）

| 实测机制 | 脚本函数（第 5 节 SCROLL ACTIONS） |
|---|---|
| 两站用 instant | `needsInstantScroll()` |
| 合成 wheel 解锁 | `dispatchUnlockWheel()` |
| instant + 抗回弹护卫 | `scrollContainerToEdge()`（80/220/450ms 纠偏最多 4 次，650ms cleanup） |
| 章节/上一问/键盘/环跳转 | `safeScrollTo()` / `safeScrollBy()` |
| column-reverse 向后兼容 | `getScrollBounds().clampTop` |
| 用户交互防拽回 | `markUserScrollIntent()` + `userInteractedHref`（restore 短路） |
| 容器精确识别 | `findScrollContainer` 加可见性 + overflowY 校验，认准 `data-app-action-timeline-scroll` |

接入点（共 6+ 处）：主按钮、圆环、章节跳转、跳上一问、键盘箭头、滚轮代理、键盘 Home/End 转发。

---

## 五、复测步骤（改版后验证）

1. Tampermonkey 粘贴更新 → Ctrl+S → 页面 Ctrl+F5，Console 确认 `v0.36 initialized`
2. Alt+M 打开面板，若「当前容器」有旧自定义选择器，先点一次「重置」让自动探测接管
3. **Grok**：
   - 在最底部（100%）点主按钮上半区 → 应顺畅到顶
   - 点章节导航 / 「跳到我的上一问」/ 按 Alt+↑ → 都能上去
   - 从中间点下半区 → 顺畅到底
   - 到顶后立刻手动滚轮下拉 → 完全跟手，不被抢控制权
4. **ChatGPT**：
   - 刚打开 / AI 回答为空时点下半区到底 → 不弹回顶部
   - 最底部点上半区到顶 → 不弹回底部
   - 到顶后手动滚轮 → 跟手
5. 若仍有问题：跑第一节 1.1 / 1.3 诊断函数，把 `afterSmooth` / `afterInstant` / 容器属性贴出来

---

## 六、附录：为什么没用 column-reverse 兼容层做主方案

实测两版都是正向滚动，column-reverse 是 2025 年初旧版 ChatGPT 的特征。0.36 保留了 `getScrollBounds` 的轻量 clampTop 作为**向后兼容**（A/B 灰度站点若出现负 scrollTop 也能工作），但主方案是针对实测真因的 instant + 手势解锁 + 抗回弹护卫。

`SELECTOR_MAX_LENGTH` 已从 300 放宽到 1000（防止深层嵌套生成的长选择器被误杀）。
