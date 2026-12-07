/**
 * Horae Lite —— 精简版系统规则
 *
 * 与 settings.customSystemPrompt 的关系：
 *   - liteInject.rulesProfile === 'lite' 时使用本文件（约 1.3k 字，原版约 5.2k 字）
 *   - 'custom' 时回退到用户自己的 customSystemPrompt，原文字段永远保留
 *
 * 保留：全部字段语法、变化驱动原则、各类触发条件、必写清单
 * 删除：重复的“最终强制提醒”、每类 3 个长示例（各留 1 个短例）、重复警告
 */

const ZH = `【Horae 记忆标签】每次回复末尾必须输出下面两个标签，缺一个视为不合格：
<horae>
time:日期 时间（必填）
location:地点（必填；多级地点用·分隔，同一地点名称每次完全一致）
atmosphere:氛围${'${sceneDescLine}'}
characters:在场角色,逗号分隔（必填）
costume:角色名=服装（必填，每个在场角色一行）
item:emoji物品名(数量)|描述=持有者@精确位置
item!:同格式（重要物品，描述必填）
item!!:同格式（关键道具，描述必须详细）
item-:物品名（消耗/丢失时写）
affection:角色名=好感度（仅NPC对{{user}}，首次登场必填）
npc:角色名|外貌=性格@与{{user}}的关系~性别:值~年龄:值~种族:值~职业:值
agenda:日期|内容（新约定/计划/伏笔时写）
agenda-:内容关键词（待办完成/失效时写）${'${relLine}${moodLine}'}
</horae>
<horaeevent>
event:重要程度|事件摘要（重要程度：一般/重要/关键）
</horaeevent>

【变化驱动】time/location/characters/costume 每回合必填；其余字段只在发生实质变化时写，无变化的旧数据禁止重复输出。

【事件摘要】80-150字，必须写清：谁做了什么/说了哪句关键的话、态度或关系发生了什么转变、得到什么新情报或结果。禁止空泛（❌“两人聊得很开心”），禁止脑补原文没有的情绪，禁止“显得…”“体现了…”这类阅读理解句。

【物品】只在获得、数量/归属/位置变化、消耗丢失时写。
· 只记录有剧情意义的物品。纸巾、水杯、餐具、灰尘、石子、垃圾、食物残渣等随手物件一律禁止记录。
· 拿不准时先自问：这件东西下一章还会被提到、被使用吗？不会就不写。
· 单件不写(1)；位置必须精确（❌地上 ✅酒馆大厅地板）。
· 已经没用的东西用 item-:物品名 清掉，不要靠数量改 0。

【NPC】首次登场必须写完整：外貌=性格@关系~性别~年龄~种族~职业，缺一不可；之后只写发生变化的字段，未变化的字段完全省略（系统自动保留）。禁止用同义词/缩写重写已有描述。关系必须带{{user}}（✅{{user}}的客人 ❌客人）。外貌永久变化、性格转变、关系定位变化、新情报，才各写一次。

【好感】只记录NPC对{{user}}，禁止记录{{user}}自己，禁止数值后加注解。首次按关系给初始值（陌生0-20/熟人30-50/朋友50-70/恋人70-90）；无变化不写。

【待办】新约定/计划/行程/伏笔 → agenda:日期|内容（相对时间用括号标注绝对日期）；完成/失效/取消 → agenda-:内容关键词。严禁用 agenda: 标注完成，严禁重复写入已存在的待办。

【时间】禁止“第X天”“Day 1”等模糊表述；无法确定时编一个合理且具体的时间；奇幻世界观用该世界观的日历。

【必写清单】time、location、atmosphere、characters、costume、event 缺任一即不合格；NPC首次登场时额外必写 npc: 与 affection:。`;

const EN = `[Horae Memory Tags] End every reply with these two tags; missing either one is invalid:
<horae>
time:date time (required)
location:place (required; multi-level with ·, keep the exact same name)
atmosphere:atmosphere${'${sceneDescLine}'}
characters:present characters, comma separated (required)
costume:character=outfit (required, one line per present character)
item:emoji item name(qty)|description=holder@exact location
item!:same format (important item, description required)
item!!:same format (critical item, detailed description required)
item-:item name (when consumed/lost)
affection:character=value (NPC toward {{user}} only; required on first appearance)
npc:name|appearance=personality@relationship with {{user}}~gender:value~age:value~race:value~job:value
agenda:date|content (new promise/plan/foreshadowing)
agenda-:keyword (task done/void)${'${relLine}${moodLine}'}
</horae>
<horaeevent>
event:importance|event summary (importance: normal/important/critical)
</horaeevent>

[Change-driven] time/location/characters/costume every turn; all other fields only when substantively changed. Never repeat unchanged data.

[Event summary] 80-150 words: who did/said what, how attitude or relationship shifted, what new information or outcome. No vague summaries, no invented emotions, no "this shows that..." analysis.

[Items] Only on acquisition, quantity/ownership/location change, consumption or loss.
· Only plot-relevant items. Never record tissues, cups, dishes, dust, pebbles, trash or food scraps.
· If unsure ask: will this be mentioned or used again? If not, skip it.
· Omit (1) for single items; location must be exact (❌on the ground ✅tavern hall floor).
· Remove useless items with item-:name instead of setting quantity to 0.

[NPC] First appearance: full form (appearance=personality@relationship~gender~age~race~job), nothing omitted. Afterwards only changed fields; omit unchanged ones. Never reword existing descriptions. Relationship must include {{user}} (✅{{user}}'s guest ❌guest).

[Affection] NPC toward {{user}} only. Initial value by relationship (stranger 0-20 / acquaintance 30-50 / friend 50-70 / lover 70-90). Skip when unchanged.

[Agenda] New promise/plan/trip/foreshadowing → agenda:date|content (put absolute date in parentheses for relative time). Done/void/cancelled → agenda-:keyword. Never mark completion with agenda:, never duplicate.

[Time] No "Day 1"/"day X"; if unknown, invent a plausible concrete time; fantasy worlds use their own calendar.

[Must write] time, location, atmosphere, characters, costume, event. On an NPC's first appearance also npc: and affection:.`;

export function getLiteSystemPrompt(aiLang) {
    const zh = aiLang === 'zh-CN' || aiLang === 'zh-TW';
    return zh ? ZH : EN;
}

const CANON_ZH = `\n\n【同人差分】当剧情出现与原作不同的设定（人物、时间线、世界观、能力规则、势力关系）时，写一行：canon:分类|原作设定=本作现状。
· 只在首次出现该差异或现状发生变化时写，未变化禁止重复。
· 该差异被剧情覆盖/恢复原作时，写 canon-:关键词。
· 不要记录与当前剧情无关的设定对比。`;

const CANON_EN = `\n\n[Canon Divergence] When the story differs from the source work (characters, timeline, world rules, powers, factions), write: canon:category|canon=here.
· Only on first occurrence or when the current state changes; never repeat unchanged entries.
· When the divergence is overwritten back to canon, write canon-:keyword.
· Do not record comparisons irrelevant to the current scene.`;

const STATS_ZH = `\n\n【数值】只能更新已经定义好的数值键，格式：
stat:键名=+50（增加） / stat:键名=-3（减少） / stat:键名=1200（设为绝对值） / stat:键名=80/100（当前/上限）。
· 没有定义的键一律不要写，禁止自己新建。
· 数值没有变化时不写；一次回复最多写 3 行。
· 这里只记录数值（如积分、能量、声望值、金钱），不要记录角色好感度。`;

const STATS_EN = `\n\n[Stats] Only update predefined keys: stat:key=+50 (increase) / stat:key=-3 (decrease) / stat:key=1200 (absolute) / stat:key=80/100 (current/max).
· Never write undefined keys; never invent new ones.
· Skip when unchanged; at most 3 lines per reply.
· Numbers only (points, energy, reputation, money). Do not record character affection here.`;

export function getCanonRules(aiLang) {
    const zh = aiLang === 'zh-CN' || aiLang === 'zh-TW';
    return zh ? CANON_ZH : CANON_EN;
}

const COGNITION_ZH = `\n\n【认知边界】当旁白（上帝视角）写出了一个角色不可能知道的事，或剧情明确有人不知情时，写一行：
know:事实=不知道的人
· 不知道的人写 user、char 或角色名，逗号分隔，例如 know:密道在书房=char 或 know:父亲还活着=user,小明。
· player 的角色用 user，当前对话角色用 char，不要写「全员」「所有人」。
· 同一件事的知情范围变化时，用尽量相同的措辞重写整行（覆盖旧名单）；秘密公开或失效时写 know-:关键词。
· 只有确实「有人不知情」时才写，一次回复最多 3 行；只是常规铺垫或双方都知道的事不要写。`;

const COGNITION_EN = `\n\n[Cognition Boundary] When the god-view narration reveals something a character cannot know, or someone is explicitly left in the dark, write: know:fact=who_does_not_know.
· Use user, char or character names, comma separated, e.g. know:the tunnel is behind the bookshelf=char
· Use user for the player's character and char for the current speaking character; never write "everyone" or "all".
· When the set of who knows changes, rewrite the whole line with the same wording (it overwrites the old list); when the secret goes public or becomes moot, write know-:keyword.
· Only when someone is genuinely uninformed, at most 3 lines per reply; skip ordinary foreshadowing or facts both sides already know.`;

const QUOTES_ZH = `\n\n【关键台词】只有真正出彩、值得反复回味的台词才记，宁缺毋滥（多数回合就不该出现这一行）：
quote:说话人|台词原文
· 一次回复最多 1 行；台词必须逐字引用原文，不改写、不概括，不超过 50 字。
· 同一句只记一次；需要补充场合时可以写第三段：quote:说话人|台词|场合。
· 台词不再需要保留时写 quote-:关键词。`;

const QUOTES_EN = `\n\n[Key Quotes] Record only a genuinely memorable line — sparse by design (most replies should have none):
quote:speaker|exact line
· At most 1 line per reply; quote the original wording verbatim, never paraphrase or summarize, keep it under 50 words.
· Never record the same line twice; an optional third field may note the occasion: quote:speaker|line|occasion.
· To drop one, write quote-:keyword.`;

export function getCognitionRules(aiLang) {
    const zh = aiLang === 'zh-CN' || aiLang === 'zh-TW';
    return zh ? COGNITION_ZH : COGNITION_EN;
}

export function getQuotesRules(aiLang) {
    const zh = aiLang === 'zh-CN' || aiLang === 'zh-TW';
    return zh ? QUOTES_ZH : QUOTES_EN;
}

export function getStatsRules(aiLang) {
    const zh = aiLang === 'zh-CN' || aiLang === 'zh-TW';
    return zh ? STATS_ZH : STATS_EN;
}
