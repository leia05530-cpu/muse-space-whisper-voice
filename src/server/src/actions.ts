import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

// ---- 冷知识库：广为人知、可核验的常识性条目，避免冷门统计数字 ----
type Fact = { id: string; category: string; title: string; text: string };

export const FACT_CATEGORIES = ["动物", "人体", "宇宙", "食物", "历史", "自然", "科技", "生活"] as const;

const FACTS: Fact[] = [
  { id: "octopus-hearts", category: "动物", title: "三颗心脏", text: "章鱼有三颗心脏：两颗把血液送到鳃，一颗把血液送往全身。所以它游泳时，全身供血的那颗心脏甚至会暂时停跳。" },
  { id: "sea-otter-hands", category: "动物", title: "牵手睡觉", text: "海獭睡觉时常常手牵着手，或者把身体缠在海藻上，这样就不会在睡梦中被水流冲散。" },
  { id: "bat-flight", category: "动物", title: "唯一会飞的哺乳动物", text: "蝙蝠是唯一真正能飞行的哺乳动物。飞鼠之类的动物只能滑翔，而蝙蝠能像鸟一样扇动翅膀主动飞行。" },
  { id: "penguin-stone", category: "动物", title: "送石子求偶", text: "有些企鹅求偶时会精心挑选一块光滑的小石子送给对方，就像人类送戒指一样郑重。" },
  { id: "cow-stomach", category: "动物", title: "四个胃室", text: "牛有四个胃室，草料要在里面反复发酵、反刍，才能把粗纤维慢慢变成营养。" },
  { id: "snail-sleep", category: "动物", title: "长睡的蜗牛", text: "遇到干旱时，蜗牛能把自己封在壳里进入休眠，一睡就是很长很长的时间，等雨水来了再醒。" },
  { id: "sneeze-eyes", category: "人体", title: "打喷嚏睁不开眼", text: "人打喷嚏时几乎没办法睁着眼睛，这是神经反射的连带动作，强行忍住喷嚏对身体并不好。" },
  { id: "twin-fingerprint", category: "人体", title: "双胞胎指纹也不同", text: "即使是同卵双胞胎，指纹也不完全相同。指纹的形成受子宫里细微环境影响，每个人都是独一无二的。" },
  { id: "baby-bones", category: "人体", title: "婴儿骨头更多", text: "婴儿出生时的骨头比成年人多，随着长大，许多骨头会逐渐融合在一起，数量反而变少。" },
  { id: "taller-morning", category: "人体", title: "早上更高一点", text: "人早上起床时通常比晚上略高一点，因为躺了一夜，脊柱之间的椎间盘舒展开了。" },
  { id: "taste-buds", category: "人体", title: "味蕾不断更新", text: "舌头上的味蕾一直在新陈代谢，所以烫伤舌头之后，味觉过些天就能慢慢恢复。" },
  { id: "moon-away", category: "宇宙", title: "月亮在远离", text: "月亮正以每年几厘米的速度慢慢远离地球。在非常遥远的未来，地球上将再也看不到日全食。" },
  { id: "saturn-float", category: "宇宙", title: "能浮起来的行星", text: "土星的平均密度比水还小。如果有一个足够大的水池，理论上土星能像皮球一样浮在水面上。" },
  { id: "starlight-past", category: "宇宙", title: "看到的是过去", text: "我们看到的星光，是它在很久以前发出的。仰望星空，其实是在看宇宙的历史。" },
  { id: "venus-day", category: "宇宙", title: "一天比一年长", text: "金星自转一圈的时间比它绕太阳公转一圈还长。也就是说，在金星上，一天比一年还要久。" },
  { id: "neutron-star", category: "宇宙", title: "一小勺的重量", text: "中子星的密度高得惊人，它的一小勺物质，重量能抵得上一座大山。" },
  { id: "honey-forever", category: "食物", title: "蜂蜜几乎不会坏", text: "蜂蜜保存得当几乎不会变质。考古学家曾在古埃及墓葬里发现几千年前的蜂蜜，据说依然可以食用。" },
  { id: "banana-berry", category: "食物", title: "香蕉是浆果", text: "在植物学上，香蕉属于浆果，而草莓却不是。日常叫法和科学分类，经常对不上号。" },
  { id: "carrot-purple", category: "食物", title: "胡萝卜原本是紫的", text: "最早的胡萝卜多是紫色或黄色的，今天常见的橙色胡萝卜，是后来人工培育出来的。" },
  { id: "peanut-underground", category: "食物", title: "花生埋在土里", text: "花生开花在地上，结果却在地下。花谢之后，花柄会钻进土里，在土中长成花生。" },
  { id: "spicy-pain", category: "食物", title: "辣是痛觉", text: "辣椒的辣其实不是味觉，而是一种痛觉。辣椒素刺激的是感知灼热的神经，所以辣会让人出汗。" },
  { id: "oxford-aztec", category: "历史", title: "牛津比阿兹特克更老", text: "牛津大学开始教学的时候，美洲的阿兹特克帝国还没有建立。一所学校，比一个帝国更古老。" },
  { id: "nintendo-qing", category: "历史", title: "任天堂生于清朝", text: "任天堂创立于清朝还没有灭亡的年代，最初卖的不是游戏机，而是手工制作的花札纸牌。" },
  { id: "pyramid-mammoth", category: "历史", title: "金字塔与猛犸象", text: "埃及金字塔建成的时候，猛犸象还没有完全灭绝。它们在遥远的北方岛屿上，又活了很久。" },
  { id: "gold-medal-silver", category: "历史", title: "金牌大多是银的", text: "奥运会的金牌其实大部分是银做的，只在表面镀了一层金。纯金做的金牌，已经是百年前的事了。" },
  { id: "rainbow-circle", category: "自然", title: "彩虹是个圆", text: "彩虹其实是一个完整的圆，只是地面挡住了下半部分。站在高空往下看，就能看到整圈的彩虹。" },
  { id: "lightning-hot", category: "自然", title: "闪电比太阳表面热", text: "闪电通道的温度比太阳表面还要高，只是持续时间极短，所以不会把周围的一切都点燃。" },
  { id: "sahara-snow", category: "自然", title: "沙漠也会下雪", text: "撒哈拉沙漠也下过雪。雪落在橙红色的沙丘上，短暂地把沙漠变成一片白色。" },
  { id: "bamboo-grass", category: "自然", title: "竹子是草", text: "竹子看起来像树，其实是草本植物，是世界上长得最高的草之一。" },
  { id: "ocean-deep", category: "自然", title: "海比山更深", text: "海洋最深的海沟，比珠穆朗玛峰的高度还要深。把珠峰放进海沟，峰顶还会淹没在水下。" },
  { id: "ada-programmer", category: "科技", title: "第一位程序员", text: "世界上第一位程序员是十九世纪的阿达·洛芙莱斯，她为一台还没造出来的机器写下了算法。" },
  { id: "qr-corners", category: "科技", title: "二维码的三个角", text: "二维码三个角上的方块是用来定位方向的，所以无论从哪个角度扫，手机都能认出它。" },
  { id: "email-before-web", category: "科技", title: "邮件比网页更早", text: "电子邮件的出现比万维网还要早。人们先学会了在网络上写信，后来才有了浏览网页这件事。" },
  { id: "phone-vs-apollo", category: "科技", title: "手机胜过登月电脑", text: "今天一部普通手机的计算能力，远远超过当年把人类送上月球的计算机。" },
  { id: "pencil-no-lead", category: "生活", title: "铅笔里没有铅", text: "铅笔芯里其实没有铅，主要成分是石墨。只是因为颜色像铅，这个名字就一直沿用了下来。" },
  { id: "bread-eraser", category: "生活", title: "面包屑当橡皮", text: "橡皮擦发明之前，人们用面包屑来擦铅笔字。揉成团的面包芯，效果出乎意料地好。" },
  { id: "mpemba", category: "生活", title: "热水可能先结冰", text: "在某些条件下，热水反而比冷水更快结冰，这种现象叫姆潘巴效应，至今科学家们还在争论它的原因。" },
  { id: "at-sign-snail", category: "生活", title: "@ 是小蜗牛", text: "符号 @ 在不同语言里有不同的昵称：在意大利它叫小蜗牛，在荷兰它叫小猴子尾巴。" },
];

// 确定性伪随机：同一天同一组，换一批用不同种子
function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFacts(seedKey: string, topics: string[], excludeIds: string[], count = 3): Fact[] {
  let seed = hashSeed(seedKey);
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    seed ^= seed >>> 13;
    return (seed >>> 0) / 4294967296;
  };
  const pool = FACTS.filter((f) => !excludeIds.includes(f.id));
  const scored = pool.map((f) => ({
    f,
    score: rand() + (topics.includes(f.category) ? 0.65 : 0),
  }));
  scored.sort((a, b) => b.score - a.score);
  const picked: Fact[] = [];
  const usedCats = new Set<string>();
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (usedCats.has(f.category)) continue;
    picked.push(f);
    usedCats.add(f.category);
  }
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (!picked.includes(f)) picked.push(f);
  }
  return picked;
}

const settingsSchema = z.object({
  nickname: z.string(),
  topics: z.array(z.string()),
  rate: z.number(),
  pitch: z.number(),
  volume: z.number(),
  dailyTime: z.string(),
  darkMin: z.number(),
  darkMax: z.number(),
  autoDark: z.boolean(),
  onboarded: z.boolean(),
});

const factSchema = z.object({
  id: z.string(),
  category: z.string(),
  title: z.string(),
  text: z.string(),
});

type SettingsRow = typeof schema.settings.$inferSelect;

function toSettings(row: SettingsRow): z.infer<typeof settingsSchema> {
  let topics: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.topics);
    if (Array.isArray(parsed)) topics = parsed.filter((t): t is string => typeof t === "string");
  } catch {
    topics = [];
  }
  return {
    nickname: row.nickname,
    topics,
    rate: row.rate,
    pitch: row.pitch,
    volume: row.volume,
    dailyTime: row.dailyTime,
    darkMin: row.darkMin,
    darkMax: row.darkMax,
    autoDark: row.autoDark === 1,
    onboarded: row.onboarded === 1,
  };
}

// 首次打开：建默认设置并写入可清空的示例（之后不再重复写入）
async function ensureInit(ctx: Ctx): Promise<SettingsRow> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.settings).where(eq(schema.settings.id, 1));
  const row = existing[0];
  if (row) return row;
  const [created] = await db.insert(schema.settings).values({ id: 1 }).returning();
  await db.insert(schema.favorites).values({
    text: "章鱼有三颗心脏：两颗把血液送到鳃，一颗把血液送往全身。",
    category: "动物",
    isExample: 1,
  });
  await db.insert(schema.history).values({
    question: "为什么天空是蓝色的？",
    answer: "因为大气分子对阳光中波长较短的蓝光散射更强，蓝光从各个方向进入眼睛，所以天空看起来是蓝色的。",
    source: "text",
    isExample: 1,
  });
  if (!created) throw new Error("初始化失败");
  return created;
}

export const Actions = {
  getState: defineAction({
    description: "读取设置、今日三条冷知识、收藏与问答历史；首次打开时初始化并写入可清空的示例。",
    request: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    response: z.object({
      settings: settingsSchema,
      categories: z.array(z.string()),
      todayFacts: z.array(factSchema),
      favorites: z.array(
        z.object({
          id: z.number(),
          text: z.string(),
          category: z.string(),
          isExample: z.boolean(),
          createdAt: z.string(),
        }),
      ),
      history: z.array(
        z.object({
          id: z.number(),
          question: z.string(),
          answer: z.string(),
          source: z.enum(["text", "voice"]),
          isExample: z.boolean(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const row = await ensureInit(ctx);
      const settings = toSettings(row);
      const db = ctx.db<typeof schema>();
      const favs = await db.select().from(schema.favorites).orderBy(desc(schema.favorites.id)).limit(100);
      const hist = await db.select().from(schema.history).orderBy(desc(schema.history.id)).limit(100);
      return {
        settings,
        categories: [...FACT_CATEGORIES],
        todayFacts: pickFacts(`daily-${args.date}`, settings.topics, []),
        favorites: favs.map((f) => ({
          id: f.id,
          text: f.text,
          category: f.category,
          isExample: f.isExample === 1,
          createdAt: f.createdAt.toISOString(),
        })),
        history: hist.map((h) => ({
          id: h.id,
          question: h.question,
          answer: h.answer,
          source: h.source,
          isExample: h.isExample === 1,
          createdAt: h.createdAt.toISOString(),
        })),
      };
    },
  }),

  moreFacts: defineAction({
    description: "换一批冷知识：避开已展示的条目再抽三条。",
    request: z.object({
      seed: z.string().min(1).max(64),
      excludeIds: z.array(z.string()).max(60),
    }),
    response: z.object({ facts: z.array(factSchema) }),
    async handler(ctx, args) {
      const row = await ensureInit(ctx);
      const settings = toSettings(row);
      return { facts: pickFacts(`more-${args.seed}`, settings.topics, args.excludeIds) };
    },
  }),

  saveSettings: defineAction({
    description: "保存称呼、感兴趣主题、朗读参数、每日提醒时间与随机暗屏设置。",
    request: z.object({
      nickname: z.string().trim().max(20),
      topics: z.array(z.string().max(10)).max(8),
      rate: z.number().min(0.5).max(1.5),
      pitch: z.number().min(0.5).max(1.5),
      volume: z.number().min(0.1).max(1),
      dailyTime: z.string().regex(/^\d{2}:\d{2}$/),
      darkMin: z.number().int().min(1).max(30),
      darkMax: z.number().int().min(1).max(60),
      autoDark: z.boolean(),
      onboarded: z.boolean(),
    }),
    response: z.object({ settings: settingsSchema }),
    async handler(ctx, args) {
      await ensureInit(ctx);
      const db = ctx.db<typeof schema>();
      const darkMax = Math.max(args.darkMax, args.darkMin);
      const [updated] = await db
        .update(schema.settings)
        .set({
          nickname: args.nickname,
          topics: JSON.stringify(args.topics),
          rate: args.rate,
          pitch: args.pitch,
          volume: args.volume,
          dailyTime: args.dailyTime,
          darkMin: args.darkMin,
          darkMax,
          autoDark: args.autoDark ? 1 : 0,
          onboarded: args.onboarded ? 1 : 0,
        })
        .where(eq(schema.settings.id, 1))
        .returning();
      if (!updated) throw new Error("保存失败");
      ctx.invalidateQueries();
      return { settings: toSettings(updated) };
    },
  }),

  askQuestion: defineAction({
    description: "回答用户打字或语音提出的问题，答案简短口语化适合朗读，并存入历史。",
    request: z.object({
      question: z.string().trim().min(1, "先写下你的问题").max(300),
      source: z.enum(["text", "voice"]),
    }),
    response: z.object({
      answer: z.string().nullable(),
      error: z.string().nullable(),
    }),
    async handler(ctx, args) {
      await ensureInit(ctx);
      try {
        const result = await ctx.inference.complete(
          `用户的问题是：「${args.question}」\n请用简体中文回答，口语化、像朋友在耳边轻声讲解，控制在三句话以内，先给结论再补一句原因。不要使用列表、标题或表情符号。不确定的事情就坦白说不确定，不要编造。`,
          {
            schema: z.object({ answer: z.string().min(1).max(600) }),
            system: "你是一位温和博学的耳语讲解员，回答简短、准确、适合语音朗读。",
            timeout_secs: 60,
          },
        );
        const db = ctx.db<typeof schema>();
        await db.insert(schema.history).values({
          question: args.question,
          answer: result.answer,
          source: args.source,
        });
        ctx.invalidateQueries();
        return { answer: result.answer, error: null };
      } catch {
        return { answer: null, error: "刚才没想出来，网络可能有点慢，再问一次试试。" };
      }
    },
  }),

  addFavorite: defineAction({
    description: "收藏一条冷知识或一段回答。",
    request: z.object({
      text: z.string().trim().min(1).max(600),
      category: z.string().max(20).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      await ensureInit(ctx);
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.favorites)
        .values({ text: args.text, category: args.category })
        .returning();
      if (!inserted) throw new Error("收藏失败");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  removeFavorite: defineAction({
    description: "删除一条收藏。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.favorites).where(eq(schema.favorites.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  removeHistory: defineAction({
    description: "删除一条问答历史。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.history).where(eq(schema.history.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearExamples: defineAction({
    description: "清空全部示例收藏与示例历史，清空后不再重新出现。",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.favorites).where(eq(schema.favorites.isExample, 1));
      await db.delete(schema.history).where(eq(schema.history.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearHistory: defineAction({
    description: "清空全部问答历史。",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.history);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
