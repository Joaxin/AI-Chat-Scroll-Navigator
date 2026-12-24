# AI Chat Scroll Navigator

[中文](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/README.md) | **English** | [GitHub](https://github.com/Joaxin/AI-Chat-Scroll-Navigator) | [Releases](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/releases) | [Issues](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/issues)

Unified scroll navigation, section outline, Markdown export, LaTeX formula copy, and UI customization for common AI chat web apps.  
Current version: `0.43` · License: `MIT`

> **Note**: Screenshots below show the Chinese UI. The script includes a full English UI (defaults to your browser language and can be switched anytime in Settings).

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/main-ui.png" alt="Main UI and section navigation" width="860">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/settings-panel.png" alt="Settings panel" width="230">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/advanced-settings.png" alt="Advanced settings" width="540">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Joaxin/AI-Chat-Scroll-Navigator/main/screenshots/detector-panel.png" alt="Detector and advanced settings panel" width="620">
</p>

## Features

- **Floating Navigation & Progress Ring**: The main button stays in the bottom-right corner by default. Click the upper half to jump to the top and the lower half to jump to the bottom; drag the outer progress ring to seek to any position. Supports both Capsule and Compact shapes.
- **Undo Protection & New Reply Alert**: A short-lived Undo bar appears after a large jump. When you are away from the bottom and the AI is still streaming, the button pulses and clears automatically once you return to the bottom.
- **Smart Outline**: Detects headings (plus bold pseudo-headings when there are few real headings), code blocks, tables, and user prompts. Supports star pinning, group collapse, keyword filtering, one-click copying of code blocks / tables / the current prompt, and click-to-jump navigation.
- **Jump to My Last Question**: Returns to your previous prompt in one click. On virtualized sites, it searches upward automatically even if the target node has been unmounted.
- **Markdown Export**: Exports the full conversation with headings, lists, tables, code blocks, formulas, and collapsible blocks. Labels User / AI roles and folds thinking into `<details>`; falls back to clipboard copy if downloading fails.
- **Formula Source Copy**: Hover over any inline or display KaTeX formula to copy its LaTeX source.
- **Auto-Scroll**: Adjustable speed levels 1–10; stands by at the bottom and resumes when new content arrives.
- **Customization & Element Picker (`Alt+M`)**: 11 themes (including Auto to follow the page), 8 icon sets, 5 fonts, free dragging with edge snapping; pick scroll containers and message selectors directly on the page, with optional per-site configuration and reading-position memory.

## Supported Platforms

| Platform | Host | Notes |
| :--- | :--- | :--- |
| **ChatGPT** | `chatgpt.com` | Virtual-list recovery and full export |
| **DeepSeek** | `chat.deepseek.com` | Virtual-list recovery and full export |
| **Gemini** | `gemini.google.com` | History loading and export |
| **Google AI Studio** | `aistudio.google.com` | Thought-block merge export and sticky-prompt avoidance |
| **Claude** | `*.claude.ai` | Virtual-list recovery and full export |
| **Kimi** | `*.kimi.com` / `*.kimi.ai` | History loading and export |
| **Yuanbao** | `yuanbao.tencent.com` | History loading and export |
| **Doubao** | `*.doubao.com` | Lazy-loaded history: the first top click returns to the loaded top; click again or long-press to load earlier history |
| **Grok** | `grok.com` | Off-screen recovery and full export |
| **Tongyi Qianwen / Qwen** | `qianwen.com` / `chat.qwen.ai` | Off-screen recovery and full export |
| **ChatGLM** | `chatglm.cn` | Off-screen recovery and full export |
| **Z.ai** | `*.z.ai` | Off-screen recovery and full export |
| **Perplexity** | `*.perplexity.ai` | Off-screen recovery and full export |

> **Other sites (`generic` fallback)**: To avoid affecting unrelated pages, the script only matches the sites above. To use it elsewhere, add that domain under User Matches in Tampermonkey, then pick the container with `Alt+M`.

<details>
<summary>Tips for virtual scrolling and long conversations (click to expand)</summary>

- **Outline cache**: Some platforms use virtual lists that unmount off-screen content. The script caches headings and prompts you scroll past; on a very long conversation, scroll through it once to populate the outline.
- **Local and read-only**: The script only reads the page DOM. It does not call private site APIs or inject persistent styles that alter page structure.

</details>

## Installation & Usage

1. Install [Tampermonkey](https://www.tampermonkey.net/) or another compatible userscript manager.
2. Open the [script source](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/tampermonkey-AICHATScrollup-trusted.js), copy its contents, create a new userscript in Tampermonkey, and paste/save it (the filename does not end in `.user.js`, so Tampermonkey may not prompt to install automatically). You can also check [Releases](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/releases).
3. Visit a supported AI chat site. The floating button appears in the bottom-right corner by default; turn off **Always Show Buttons** in Settings → Buttons if you prefer hover-to-reveal.
4. If a container or message bubble is not detected accurately after a site update, press `Alt+M`, open **Detector**, click **Pick**, select the element on the page, and save.

## Shortcuts

The modifier key (`Alt` / `Ctrl` / `Shift` / `Meta`) can be changed in the Settings panel (`Alt+M`), or shortcuts can be disabled entirely:

| Shortcut | Action |
| :--- | :--- |
| `Alt + ↑` / `Alt + ↓` | Scroll up / down about one screen |
| `Alt + J` / `Alt + K` | Jump to the next / previous section |
| `Alt + M` | Toggle the Detector & Advanced Settings panel |
| `Esc` | Close the active panel, element picker, or drag-edit mode |

## Privacy & Security

- The script body makes no network requests (no `fetch` / `XHR`). All settings, reading positions, bookmarks, and outline caches stay in local userscript storage (only the metadata `@icon` points to Google's favicon service).
- Works on strict CSP pages.

## Feedback & Contributions

Please open an issue on [GitHub Issues](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/issues):

- **Bug reports**: Include the site URL, steps to reproduce, screenshots, and any Console errors (F12 → Console).
- **Site requests**: Provide the site URL and the main scroll container CSS selector picked with `Alt+M`.

## Credits & License

- Parts of the adapters for Claude, Kimi, Yuanbao, ChatGLM, Z.ai, and Perplexity, along with virtual-list export ideas, are referenced from [Ophel Atlas](https://github.com/urzeye/ophel).
- Released under the [MIT License](https://github.com/Joaxin/AI-Chat-Scroll-Navigator/blob/main/LICENSE).