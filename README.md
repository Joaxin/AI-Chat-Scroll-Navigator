# AI Chat Scroll Navigator

**中文** | [English](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/README_EN.md) | [GitHub 仓库](https://github.com/Joaxin/AI-Chat-Scroll-Navigator) | [Releases](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/releases) | [反馈问题](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/issues)

为常见 AI 网页聊天界面提供统一的滚动导航、章节目录、Markdown 导出、公式复制与界面自定义脚本。  
当前版本：`0.43` · 协议：`MIT`

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/main-ui.png" alt="主界面与章节导航" width="860">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/settings-panel.png" alt="设置面板" width="230">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/advanced-settings.png" alt="高级设置" width="540">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/detector-panel.png" alt="容器探测与高级设置" width="620">
</p>

## 核心功能

- **悬浮导航与进度环**：主按钮默认常驻右下角，点击上半区回顶、下半区到底；按住外圈进度环拖动可跳转到任意位置。支持「经典胶囊」与「极简圆环」两种形态。
- **误操作保护与新回复提醒**：大幅跳转后底部会短暂弹出「撤销」条；不在底部且 AI 仍在输出时，主按钮会呼吸提示，滚回底部自动取消。
- **智能章节目录**：自动提取标题（标题很少时补充识别加粗伪标题）、代码块、表格与用户提问；支持星标置顶、分组折叠、关键词筛选、一键复制代码块/表格/当前提问，点击条目即可跳转到对应位置。
- **跳到我的上一问**：一键回到上一条提问；在虚拟列表站点中，即使目标节点已被网页卸载，也会自动向上寻回。
- **导出 Markdown**：完整导出当前对话，保留标题、列表、表格、代码块、公式与折叠块，自动区分用户 / AI 角色，并把思考过程折叠为 `<details>`；下载失败时自动改为复制到剪贴板。
- **公式源码复制**：悬停 KaTeX 行内或块级公式，一键复制 LaTeX 源码。
- **自动跟读滚动**：支持 1–10 档速度调节，追到底部后自动待机等待新内容输出。
- **高度自定义与元素拾取（`Alt+M`）**：11 套主题（含跟随网页明暗）、8 套图标、5 种字体，支持自由拖放与边缘磁吸；可在网页上直接点选滚动容器和消息选择器，并可选按域名独立保存配置或记忆阅读位置。

## 支持平台

| 平台 | 域名 | 特殊说明 |
| :--- | :--- | :--- |
| **ChatGPT** | `chatgpt.com` | 支持虚拟列表回溯与完整导出 |
| **DeepSeek** | `chat.deepseek.com` | 支持虚拟列表回溯与完整导出 |
| **Gemini** | `gemini.google.com` | 支持历史滚动加载与导出 |
| **Google AI Studio** | `aistudio.google.com` | 支持思考块合并导出与吸顶提问避让 |
| **Claude** | `*.claude.ai` | 支持虚拟列表回溯与完整导出 |
| **Kimi** | `*.kimi.com` / `*.kimi.ai` | 支持历史滚动加载与导出 |
| **腾讯元宝** | `yuanbao.tencent.com` | 支持历史滚动加载与导出 |
| **豆包** | `*.doubao.com` | 历史懒加载站点：首次点击回顶只回到已加载顶部，再点一次或长按回顶可继续加载更早历史 |
| **Grok** | `grok.com` | 支持离屏寻回与完整导出 |
| **通义千问 / Qwen** | `qianwen.com` / `chat.qwen.ai` | 支持离屏寻回与完整导出 |
| **智谱清言 (ChatGLM)** | `chatglm.cn` | 支持离屏寻回与完整导出 |
| **Z.ai** | `*.z.ai` | 支持离屏寻回与完整导出 |
| **Perplexity** | `*.perplexity.ai` | 支持离屏寻回与完整导出 |

> **其他网站（通用兜底）**：为避免影响无关网页性能，脚本仅匹配上述站点。如需在其他网页使用，请在 Tampermonkey 脚本设置中手动添加对应域名的「用户匹配」规则，再用 `Alt+M` 点选容器即可。

<details>
<summary>关于虚拟滚动与长对话的提示（点击展开）</summary>

- **目录缓存**：部分平台使用虚拟列表，离屏内容会被网页卸载。脚本会在你滚动时自动缓存浏览过的标题与提问，首次打开超长对话建议先大致滚动一遍以完善目录。
- **只读本地**：脚本只读取页面 DOM，不调用站点私有接口，也不会注入破坏页面结构的常驻样式。

</details>

## 安装与使用

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或其他兼容的用户脚本管理器。
2. 打开 [脚本源码](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/tampermonkey-AICHATScrollup-trusted.js) 复制全文，在 Tampermonkey 中新建用户脚本并粘贴保存（仓库文件名不是 `.user.js`，可能不会自动弹出安装页）；也可以前往 [Releases](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/releases) 查看版本。
3. 打开上述任意 AI 聊天页面，右下角会显示悬浮按钮；如希望平时隐藏、悬停角落再显示，可在「设置 → 按钮」中关闭「常驻显示按钮」。
4. 如遇特定网站更新导致容器或消息识别不准，按 `Alt+M` 打开探测器，使用「点选」选中对应元素并保存即可。

## 快捷键

可在设置面板（`Alt+M`）中自定义修饰键（`Alt` / `Ctrl` / `Shift` / `Meta`）或整体关闭：

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt + ↑` / `Alt + ↓` | 向上 / 向下滚动约一屏 |
| `Alt + J` / `Alt + K` | 跳到下一 / 上一章节 |
| `Alt + M` | 打开 / 关闭容器探测与高级设置面板 |
| `Esc` | 关闭当前面板、拾取器或位置编辑模式 |

## 隐私与安全

- 脚本正文不包含任何网络请求（无 `fetch` / `XHR`），所有设置、阅读位置、书签与目录缓存均仅保存在浏览器本地脚本存储中（仅元数据 `@icon` 指向 Google favicon 服务）。
- 兼容严格 CSP 页面。

## 反馈与贡献

如遇问题或希望内置新站点，欢迎前往 [GitHub Issues](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/issues) 提交：

- **反馈 Bug**：附上网站地址、复现步骤、截图及浏览器控制台（F12 → Console）报错。
- **申请新站点**：提供网站地址，并附上通过 `Alt+M` 点选得到的主滚动容器 CSS 选择器。

## 致谢与协议

- Claude、Kimi、腾讯元宝、ChatGLM、Z.ai、Perplexity 的部分适配与虚拟列表导出思路参考自开源项目 [Ophel Atlas](https://github.com/urzeye/ophel)。
- 本项目基于 [MIT License](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/LICENSE) 开源。