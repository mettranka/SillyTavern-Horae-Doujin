> ## 🎭 同人特化版 v1.16.0（Horae-Lite + 认知边界 + 关键台词）
>
> 这是 [SenriYuki/SillyTavern-Horae](https://github.com/SenriYuki/SillyTavern-Horae) 的个人改造版，面向长篇同人/RP：**注入更轻、模块更少、记忆不变**，并补上视角控制与台词收藏。
>
> **相对原版的主要变化**
>
> - 🪶 **注入瘦身** —— 注入预算 + 分段条数上限 + 陈旧物品自动清理。217 份实测存档 data prompt 总量 **−38.2%**（571,128 → 353,019 字符，≈380.8k → 235.3k token），最大单局 33,460 → 8,755（**−73.8%**），系统提示词 5,240 → 2,154（**−58.9%**），无一份存档变大
> - 🧠 **认知边界（新模块）** —— 记录「上帝视角已经写出、但某个角色并不知道」的事，注入时维持视角隔离，避免 AI 让角色表现出不该有的知情。AI 语法：`know:事实=不知道的人`（`user` / `char` / 角色名）
> - 💬 **关键台词（新模块）** —— 只收录真正出彩的台词，宁缺毋滥（每回合最多一句、逐字引用）；可手动置顶，置顶的不会被瘦身清掉。AI 语法：`quote:说话人` + 竖线 + 台词原文
> - 📖 **同人差分** —— 记录「原作设定 → 本作现状」，条目多时只注入与在场角色/地点相关的
> - 📊 **数值面板** —— 只记录纯数值（积分/能量/声望/金钱），AI 只能更新你定义过的键
> - 🗑 **RPG 移除** —— RPG 面板、渲染层与配置对话框整体删除（存档里的 `rpg` 字段原样保留，不丢数据），解析容错加强（全角冒号、加粗、未闭合标签、模板占位块等）
>
> **手机安装（SillyTavern / TauriTavern）**
>
> 1. 打开扩展面板 →「安装扩展」→ 粘贴仓库地址 `https://github.com/mettranka/SillyTavern-Horae-Doujin` → 安装
> 2. 或下载仓库 zip，解压到 `data/<user>/extensions/`，确保目录名是 `SillyTavern-Horae-Doujin`（里面直接就是 `index.js`、`manifest.json`）
> 3. 刷新页面 → 扩展设置里出现「Horae - 时光记忆（同人特化）」
>
> **兼容契约**：旧聊天记录 100% 可读 —— 只新增可选字段，不改写、不迁移、不删除既有数据；旧标签仍被解析或安全忽略。`node dev/regress.mjs` 对 217 份存档回归 0 失败。
>
> ---

# Horae v1.15.1 - Memory Engine for SillyTavern

**English** | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md)

![Image](https://github.com/SenriYuki/SillyTavern-Horae/blob/main/HoraeLogo.jpg)

> *Horae — Greek goddesses who governed the orderly progression of time*

Long-form RP players know the pain: AI memory is basically a goldfish. Yesterday's events become "this morning," costumes change between paragraphs, NPC relationships flip, gifted items vanish, and discarded ones reappear.

**Horae gives your AI a reliable memory ledger using structured time anchors.**

---

## Features

### Core Memory System

- **Timeline Tracking** — Events are timestamped with relative time calculations ("yesterday", "last Wednesday", "2 months ago"). AI finally knows the difference.
- **Costume Lock** — Each character's current outfit is recorded and only sent for present characters. No more phantom wardrobe changes.
- **NPC Tracking** — Appearance, personality, relationships tracked independently. Ages advance with story time. Relationship prompts are strictly enforced.
- **Item Inventory** — Unique ID system with Normal / Important / Critical tiers. Smart quantity parsing, auto-detection of consumed items.
- **Agenda** — AI automatically records plot promises and deadlines. Completed items are auto-removed.
- **Mood & Relationships** — Emotion tracking keeps characters consistent. Relationship network records bonds between characters. Both are change-driven: zero output when nothing changes.
- **Scene Memory** — Records fixed physical features of locations for consistent descriptions across visits.

### RPG System (Modular)

- **Status Bars** — HP/MP/SP with custom names, colors. Dozens of status effect icons.
- **Attribute Panel** — Multi-dimensional stats (STR/DEX/CON/INT/WIS/CHA) with radar chart.
- **Skills** — Track skill ownership, levels, and descriptions.
- **Equipment** — Per-character slot configs with 6 racial templates (Human, Orc, Centaur, Lamia, Winged, Demon). Custom templates supported.
- **Reputation** — Custom faction categories with sub-dimensions.
- **Level / XP** — Experience formula with visual progress bars.
- **Currency** — Custom denominations with emoji icons and exchange rates.
- **Strongholds** — Tree-structured base/territory management.
- All modules are **independently toggleable**. Disabled = zero token cost.

### Smart Token Management

- **Auto Summary & Hide** — Automatically compresses old messages into AI-generated summaries. Original messages are `/hide`d to save tokens. Summaries can be toggled back to original events anytime.
- **Vector Memory** — Semantic search engine that recalls hidden details when conversation touches historical events. Runs locally via Web Worker — zero API cost.
- **AI Batch Scan** — One-click retroactive analysis of entire chat history.
- **Auxiliary API** — Route AI analysis, auto-summary, smart enrich, and manual compression through a separate OpenAI-compatible endpoint. Requests are queued to avoid auxiliary endpoint rate spikes, and API credentials are never exported with Horae config profiles.
- **Change-Driven Output** — AI only outputs what changed this turn. No redundant state dumps.

### User Experience

- **Custom Tables** — Excel-style tables with AI auto-fill, row/column locking, undo/redo.
- **Theme Designer** — Visual theme editor with hue/saturation sliders, image decorations, day/night modes. Export & share themes as JSON.
- **Interactive Tutorial** — First-time users get a guided walkthrough of all features.
- **Custom Prompts** — Full control over system injection, batch scan, compression, and RPG prompts. Preset save/load system.
- **Config Profiles** — Export all settings as a JSON file. Card authors can share configs for one-click setup.

---

## Installation

1. Open SillyTavern → Extensions panel (puzzle icon) → **Install Extension**
2. Paste this repository's Git URL and click Install
3. Refresh the page — done!

> The companion regex is **auto-injected** on first load. No manual import needed.

---

## Compatibility

- **SillyTavern**: 1.13.0+ (AI analysis requires 1.13.5+)
- **Platforms**: Desktop + Mobile

---

## Public API (for other extensions / presets)

After Horae loads, a read-only API is available at `window.Horae`:

```js
// Check if Horae is installed and enabled
window.Horae?.isEnabled()        // → true / false

// Read current world state (time, location, characters, costumes, items, mood, npcs…)
window.Horae?.getLatestState()   // → state object

// Read timeline events
window.Horae?.getEvents(10)      // → last 10 events

// Read settings (shallow copy)
window.Horae?.getSettings()

// Version string
window.Horae?.version            // → "1.14.0"
```

Settings change events are broadcast via SillyTavern's `eventSource`:

```js
eventSource.on('horae:settingsChanged', (data) => {
    console.log('Horae enabled:', data.enabled);
});
```

> All methods are **read-only**. No write operations are exposed.

---

## Language Support


| Language                   | Status |
| -------------------------- | ------ |
| 简体中文 (Simplified Chinese)  | ✅ Full |
| 繁體中文 (Traditional Chinese) | ✅ Full |
| English                    | ✅ Full |
| 한국어 (Korean)               | ✅ Full |
| 日本語 (Japanese)             | ✅ Full |
| Русский (Russian)          | ✅ Full |


**Want Horae in your language?** Open an [Issue](https://github.com/SenriYuki/SillyTavern-Horae/issues) or submit a PR with a translation file! See `locales/en.json` for the translation template.

---

## What's New in v1.14.0

### Auxiliary API

- New standalone **Auxiliary API** settings section for OpenAI-compatible endpoints.
- Choose where to use it: AI analysis / magic wand / pre-send timeline fill, auto-summary + AI smart enrich, or manual multi-select compression.
- Auxiliary API requests run through a serial queue to reduce endpoint 429s.
- Fallback to the main API is available but off by default.
- API URL, key, and model are excluded from Horae config profile exports.

See [CHANGELOG](CHANGELOG.md) for full version history.

---

Bug reports and suggestions are welcome!

> ⚠️ This is a side project — replies may be delayed. Thank you for your patience.

**Author: SenriYuki**

### Translation Credits

- **Russian (Русский)** — [@KiskaSora](https://github.com/KiskaSora)

### Credits

- [@baibai-git](https://github.com/baibai-git) — PR #5 integration contribution

---

### Buy me a boba?

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/B8B620XPCL)

