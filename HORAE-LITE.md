# Horae Lite 改造方案（进行中）

> 目标：**注入更轻、模块更少、记忆不变**，并补上「同人差分」与「数值面板」。
> 硬约束：**旧聊天记录 100% 兼容**——只新增可选字段，不改写、不迁移、不删除既有数据。

## 0. 已确认的决策

| 决策点 | 选择 |
| --- | --- |
| 改造位置 | 原地修改 `data/default-user/extensions/SillyTavern-Horae`，git 管理，每阶段一个 commit |
| 物品清理 | 直接删除（通过 `_purgedItems` 黑名单实现，日志可追溯） |
| 数值面板 | 用户定义键，AI 只能更新，不允许自动建键 |
| RPG | 彻底删除代码（存档里的 `rpg` 字段保留，不丢数据） |

## 1. 兼容契约（每次提交都必须满足）

1. `message.horae_meta` 与 `chat[0].horae_meta` 的既有字段名、含义、结构不变。
2. 旧标签（`<horae>` / `<horaeevent>` / `<horaetable>` / `<horaerpg>`）仍然被解析或安全忽略，绝不因“代码删了”而把原文漏进正文。
3. 旧摘要、事件、向量索引、NPC、物品原样可读；新模块字段缺省 = 空。
4. `dev/regress.mjs` 跑全部 `data/default-user/chats/**/*.jsonl`：必须 0 失败。
5. 设置项只增不删；旧 `extension_settings.horae` 继续生效。
6. RPG：界面/渲染/配置对话框代码已删除（约 2,772 行）；**保留** `<horaerpg>` 的剥离与解析、`chat[0].horae_meta.rpg` 数据与其合并函数，旧存档的 rpg 字段照常可读，只是不再有 UI。

## 2. 阶段与状态

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| P0 | git 基线、`dev/measure.mjs` 实测、`dev/regress.mjs` 回归 | ✅ |
| P1 | 注入预算（物品/NPC/待办/轨迹裁剪）+ 召回段上限 + 跳过反转述重复段 | ✅ |
| P1.5 | 精简规则档（5,059 字 → 1,296 字，中文界面），`rulesProfile:'custom'` 可一键切回 | ✅ |
| P2 | 物品垃圾过滤 + 陈旧物品清理（`_purgedItems` 黑名单，剧情再提及会自动恢复） | ✅ |
| P3 | 解析容错 ✅ / RPG 界面与入口移除 ✅ / RPG 死代码清理 ✅（`index.js` −2,772 行，数据层保留） | ✅ |
| P3.5 | Lite 设置界面（阈值/规则档/清理开关可视化） | ✅ |
| P4 | 同人差分模块（`<horae>` 内 `canon:` 字段 + 「同人」页） | ✅ |
| P5 | 数值面板（`<horae>` 内 `stat:` 字段 + 「数值」页，不含好感度） | ✅ |
| P7 | 认知边界（`<horae>` 内 `know:`/`know-` + 「认知」页，防上帝视角） | ✅ |
| P8 | 关键台词（`<horae>` 内 `quote:`/`quote-` + 「台词」页，宁缺毋滥、可瘦身） | ✅ |
| P6 | 全量回归 + 实测对比 | ✅ |

## 3. 实测结果（P6，217 个旧存档，0 失败）

复现方式：把 v1.15.1 基线拉成一个工作树，再用同一批存档跑同名脚本。

```powershell
git worktree add D:\temp\horae-baseline c26dd5a
node dev/p6-compare.mjs D:\temp\horae-baseline   # 改前 / 仅预算 / 改后 三列对照
node dev/regress.mjs                             # 全量回归，必须 0 fail
```

三列含义：**改前** = v1.15.1 基线（无预算、无清理）；**仅预算** = 当前版本只开注入预算；
**改后** = 物品清理 + 注入预算（推荐配置，用户实际拿到的效果）。

| 范围 | 改前 v1.15.1 | 仅预算 | 改后（清理+预算） | 降幅 |
| --- | ---: | ---: | ---: | ---: |
| 217 份存档 data prompt 合计 | 571,128 | 355,329 | 353,019 | **−38.2%** |
| 折合 token（≈chars/1.5） | 380,752 | 236,886 | 235,346 | **−38.2%** |
| 单局平均 | 2,632 | 1,637 | 1,627 | **−38.2%** |

体量最大的 10 局：

| 聊天 | 改前 | 仅预算 | 改后 | 降幅 |
| --- | ---: | ---: | ---: | ---: |
| 木叶创立四人桶 - 大名杀传说 | 33,460 | 8,787 | 8,755 | −73.8% |
| 火影忍者 - 2026-05-09@23h33m37s | 25,472 | 10,186 | 10,185 | −60.0% |
| 权力的游戏 - 2026-05-13@00h08m14s | 25,074 | 9,238 | 8,961 | −64.3% |
| 超英模拟器 - 2026-05-09@22h53m37s - Branch #1 | 18,938 | 9,525 | 9,464 | −50.0% |
| 木叶创立四人桶 - 2026-08-24@14h01m20s372ms | 18,494 | 4,700 | 4,699 | −74.6% |
| 只剩蛇院的霍格沃茨 - 2026-06-02@01h31m52s | 17,096 | 6,833 | 6,826 | −60.1% |
| HP婚姻与坟墓 - 2026-06-08@19h37m48s | 16,395 | 6,674 | 6,673 | −59.3% |
| 木叶创立四人桶 - 2026-09-12@01h12m16s414ms | 14,763 | 7,144 | 7,144 | −51.6% |
| 木叶创立四人桶 - 2026-06-07@01h51m26s648ms | 14,589 | 7,314 | 7,331 | −49.7% |
| 两面宿傩 - 2026-07-10@20h28m23s | 12,529 | 8,872 | 8,872 | −29.2% |

- 变小 52 份，持平 165 份（本来就低于预算，预算不裁），**变大 0 份**。
- 物品清理：全库累计清理 1,877 件长期未变更物品（木叶一局 197/255）。
- 系统提示词（不含 data prompt）：原版自定义提示词 5,240 字符 → 精简档 1,369 字符；
  四个模块规则全开 2,154 字符（**−58.9%**）；只开认知 1,650、认知+台词 1,819。

> 说明：上表的 data prompt 不含模块规则与系统提示词，两者分开统计；认知/台词段只在本局确有数据时才出现，
> 旧存档没有这两类数据，所以对「改前 vs 改后」的对比没有影响。

## 4. 新增设置

### `settings.liteInject`

```js
{
  enabled: true,
  rulesProfile: 'lite',        // 'lite' = 精简规则；'custom' = 用回自己的 customSystemPrompt
  maxChars: 4200,              // 注入预算：只约束可裁剪内容，📋 摘要不计入也不裁剪
  itemLimit: 40,
  npcLimit: 15,
  agendaLimit: 12,
  timelineImportantLimit: 30,
  timelineNormalLimit: 5,
  recallMaxChars: 1200,
  skipAntiParaphrase: true,
}
```

### `settings.liteCleanup`

```js
{
  enabled: true,
  staleTurns: 30,        // 超过 N 楼未变更
  keepImportant: true,   // ! / !! / 重要 / 关键 / _locked 永不清理
  junkFilter: true,      // 纸巾/灰尘/餐具等随手物件在聚合阶段直接忽略
  junkWords: '',         // 追加自定义垃圾关键词，逗号分隔
}
```

### 认知边界（P7）

```js
settings.cognitionEnabled = true;
chat[0].horae_meta.cognition = {
  entries: [{ id, fact: '密道在书房', unknown: ['char', 'user'], turn, createdAt, enabled }],
};
```

AI 语法（`<horae>` 内）：

```
know:事实=不知道的人      // 逗号分隔，可为 user / char / 角色名
know-:关键词              // 秘密公开或失效
```

- 同一事实用相同措辞重写即覆盖名单；名单清空 = 已公开（条目移除）。
- 注入只保留与「在场角色 / user / char」相关的条目，最多 10 条，整段受保护不被预算裁掉。
- 目的：让 AI 记住谁不知道什么，不借旁白或对白替角色揭开信息。

### 关键台词（P8）

```js
settings.quotesEnabled = true;
settings.liteInject.quoteLimit = 6;   // 单次注入最多几句
chat[0].horae_meta.quotes = {
  entries: [{ id, speaker, text, note, turn, createdAt, enabled, pinned }],
};
```

AI 语法（`<horae>` 内）：

```
quote:说话人|台词原文
quote:说话人|台词原文|场合     // 第三段可选
quote-:关键词                  // 不再保留
```

- 宁缺毋滥：规则里要求「每回合最多 1 行，多数回合不写」，逐字引用不改写。
- 注入按时间正序，置顶的带 `★`；`quoteLimit` 与字符预算会裁掉老的非置顶台词，`floors.quotes = 2` 保证不会全灭。
- 一键瘦身：置顶全留，其余按时间保留最新 120 句，并去重去空。

清理只写 `chat[0]._purgedItems`（黑名单）和 `_purgeLog`（最多 200 条），不改任何 `message.horae_meta`；
若 AI 之后重新记录被清理的物品，会自动移出黑名单（`_restorePurgedItemsByMeta`）。

## 5. 开发命令

```powershell
node dev/measure.mjs          # 指定聊天，看注入构成
node dev/regress.mjs          # 全部旧存档回归，必须 0 fail
git log --oneline             # 每阶段一个 commit，可单独 revert
```
