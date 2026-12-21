import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
Bookmark,
Check,
Clock,
Ear,
Heart,
Mic,
Moon,
Play,
RotateCcw,
Send,
Settings as SettingsIcon,
Shuffle,
Sparkles,
Square,
Trash2,
Type,
Volume2,
X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Settings = State["settings"];
type Fact = State["todayFacts"][number];

function localDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- 语音合成 ----------
type SpeakOpts = { rate: number; pitch: number; volume: number };

function pickZhVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith("zh") && /female|ting|mei|ya|xia/i.test(v.name)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("zh")) ??
    null
  );
}

function speak(text: string, opts: SpeakOpts): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      resolve();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    utter.rate = Math.min(2, Math.max(0.4, opts.rate));
    utter.pitch = Math.min(2, Math.max(0.3, opts.pitch));
    utter.volume = Math.min(1, Math.max(0, opts.volume));
    const voice = pickZhVoice();
    if (voice) utter.voice = voice;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

function stopSpeak() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

const whisperOpts = (s: Settings): SpeakOpts => ({
  rate: s.rate * 0.88,
  pitch: s.pitch * 0.85,
  volume: s.volume * 0.72,
});
const normalOpts = (s: Settings): SpeakOpts => ({ rate: s.rate, pitch: s.pitch, volume: s.volume });

// ---------- 语音识别（浏览器能力，缺失时降级打字） ----------
type RecogResultEvent = {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};
type Recog = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: RecogResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
function getRecognitionCtor(): (new () => Recog) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => Recog;
    webkitSpeechRecognition?: new () => Recog;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const INTERJECTIONS = ["嗯……", "让我想想。", "嗯，这个问题有意思。", "稍等，我捋一捋。", "嗯哼，马上就好。"];

type Tab = "whisper" | "ask" | "voice" | "library" | "settings";

export function App() {
  const queryClient = useQueryClient();
  const today = localDate();
  const state = useQuery({
    queryKey: ["state", today],
    queryFn: () => api.getState({ date: today }),
  });
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    [queryClient],
  );

  const [tab, setTab] = useState<Tab>("whisper");
  const [dark, setDark] = useState(false);
  const [darkFact, setDarkFact] = useState("");
  const [reminder, setReminder] = useState(false);
  const [nextDarkAt, setNextDarkAt] = useState<number | null>(null);
  const [, setTick] = useState(0);

  const settings = state.data?.settings;

  // 定时随机暗屏：页面打开期间，在设定区间内随机一个时刻自动暗屏
  useEffect(() => {
    if (!settings?.onboarded || !settings.autoDark || dark) {
      setNextDarkAt(null);
      return;
    }
    const spanMs = (settings.darkMax - settings.darkMin) * 60_000;
    const delay = settings.darkMin * 60_000 + Math.random() * Math.max(0, spanMs);
    setNextDarkAt(Date.now() + delay);
    const timer = window.setTimeout(() => setDark(true), delay);
    return () => window.clearTimeout(timer);
  }, [settings?.onboarded, settings?.autoDark, settings?.darkMin, settings?.darkMax, dark]);

  // 每日提醒：到设定时间且页面开着时提示一次
  useEffect(() => {
    if (!settings?.onboarded) return;
    const check = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      if (hhmm !== settings.dailyTime) return;
      try {
        if (localStorage.getItem("whisper-reminded") === today) return;
        localStorage.setItem("whisper-reminded", today);
      } catch {
        /* 存储不可用时只提示本次 */
      }
      setReminder(true);
    };
    check();
    const id = window.setInterval(check, 20_000);
    return () => window.clearInterval(id);
  }, [settings?.onboarded, settings?.dailyTime, today]);

  // 暗屏倒计时刷新
  useEffect(() => {
    if (!nextDarkAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [nextDarkAt]);

  if (state.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--dim)]">
        <div className="text-center">
          <div className="breathe-dot mx-auto mb-4 h-3 w-3 rounded-full bg-[var(--accent)]" />
          <p className="font-serif-cn text-lg">正在调暗灯光……</p>
        </div>
      </div>
    );
  }
  if (state.error || !state.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center text-[var(--text)]">
        <p>没能打开耳语小屋，网络可能有点慢。</p>
        <button
          type="button"
          onClick={() => state.refetch()}
          className="rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]"
        >
          再试一次
        </button>
      </div>
    );
  }

  const data = state.data;
  const s = data.settings;
  const greeting = s.nickname ? `${s.nickname}，晚上好` : "晚上好";
  const darkInMin = nextDarkAt ? Math.max(1, Math.round((nextDarkAt - Date.now()) / 60_000)) : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <main className="mx-auto w-full max-w-2xl px-4 pb-32">
        <header className="flex items-end justify-between pt-5 pb-2">
          <div>
            <p className="font-serif-cn text-2xl">{greeting}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {today.replace(/-/g, " / ")} · 每日 {s.dailyTime} 耳语
            </p>
          </div>
          <button
            type="button"
            aria-label="立即暗屏"
            onClick={() => setDark(true)}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--dim)]"
          >
            <Moon size={16} /> 暗屏
          </button>
        </header>

        {reminder && (
          <div className="fade-in mt-3 flex items-center gap-3 rounded-2xl bg-[var(--night)] px-4 py-3 text-[#e8e6df]">
            <Sparkles size={18} className="shrink-0 text-[var(--accent)]" />
            <p className="flex-1 text-sm">到耳语时间了，今天的三条冷知识在等你。</p>
            <button
              type="button"
              className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-[var(--on-accent)]"
              onClick={() => {
                setReminder(false);
                setTab("whisper");
              }}
            >
              去听
            </button>
            <button type="button" aria-label="关闭提醒" onClick={() => setReminder(false)} className="p-1">
              <X size={16} />
            </button>
          </div>
        )}

        {tab === "whisper" && (
          <WhisperTab
            data={data}
            darkInMin={darkInMin}
            onDarkFact={setDarkFact}
            onEnterDark={() => setDark(true)}
            invalidate={invalidate}
          />
        )}
        {tab === "ask" && <AskTab data={data} invalidate={invalidate} />}
        {tab === "voice" && (
          <VoiceTab data={data} invalidate={invalidate} goAsk={() => setTab("ask")} />
        )}
        {tab === "library" && <LibraryTab data={data} invalidate={invalidate} />}
        {tab === "settings" && (
          <SettingsTab key={JSON.stringify(s)} data={data} invalidate={invalidate} />
        )}
      </main>

      {/* 底部导航 */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {(
            [
              { key: "whisper", label: "今日耳语", Icon: Ear },
              { key: "ask", label: "打字提问", Icon: Type },
              { key: "voice", label: "语音对话", Icon: Mic },
              { key: "library", label: "收藏历史", Icon: Bookmark },
              { key: "settings", label: "设置", Icon: SettingsIcon },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-current={tab === key ? "page" : undefined}
              onClick={() => setTab(key)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${
                tab === key ? "font-semibold text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              <Icon size={21} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* 暗屏层 */}
      {dark && (
        <button
          type="button"
          aria-label="轻点唤醒屏幕"
          onClick={() => setDark(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-black px-10 text-center"
        >
          <span className="breathe-dot block h-2.5 w-2.5 rounded-full bg-[#e0a458]/80" />
          {darkFact ? (
            <span className="font-serif-cn text-lg leading-relaxed text-white/35">{darkFact}</span>
          ) : (
            <span className="text-sm text-white/30">耳语继续，轻点任意处唤醒</span>
          )}
        </button>
      )}

      {/* 首次自填引导 */}
      {!s.onboarded && (
        <Onboarding data={data} invalidate={invalidate} />
      )}
    </div>
  );
}

// ---------- 今日耳语 ----------
function WhisperTab({
  data,
  darkInMin,
  onDarkFact,
  onEnterDark,
  invalidate,
}: {
  data: State;
  darkInMin: number | null;
  onDarkFact: (t: string) => void;
  onEnterDark: () => void;
  invalidate: () => void;
}) {
  const s = data.settings;
  const [facts, setFacts] = useState<Fact[]>(data.todayFacts);
  const [seenIds, setSeenIds] = useState<string[]>(data.todayFacts.map((f) => f.id));
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const playToken = useRef(0);

  const more = useMutation({
    mutationFn: () =>
      api.moreFacts({ seed: `${Date.now()}-${Math.random()}`, excludeIds: seenIds.slice(-40) }),
    onSuccess: (res) => {
      stopAll();
      setFacts(res.facts);
      setSeenIds((prev) => [...prev, ...res.facts.map((f) => f.id)]);
    },
    onError: () => setNotice("换一批没成功，再试一次。"),
  });

  const favAdd = useMutation({
    mutationFn: (f: Fact) => api.addFavorite({ text: f.text, category: f.category }),
    onSuccess: invalidate,
    onError: () => setNotice("收藏没成功，再试一次。"),
  });
  const favRemove = useMutation({
    mutationFn: (id: number) => api.removeFavorite({ id }),
    onSuccess: invalidate,
    onError: () => setNotice("取消收藏没成功，再试一次。"),
  });

  const stopAll = useCallback(() => {
    playToken.current += 1;
    stopSpeak();
    setPlayingIdx(null);
    onDarkFact("");
  }, [onDarkFact]);

  useEffect(() => stopAll, [stopAll]);

  async function playOne(idx: number) {
    const fact = facts[idx];
    if (!fact) return;
    stopSpeak();
    const token = ++playToken.current;
    setPlayingIdx(idx);
    onDarkFact(fact.text);
    await speak(`第${["一", "二", "三"][idx] ?? idx + 1}条，${fact.title}。${fact.text}`, whisperOpts(s));
    if (playToken.current === token) {
      setPlayingIdx(null);
      onDarkFact("");
    }
  }

  async function playAll() {
    stopSpeak();
    const token = ++playToken.current;
    const intro = s.nickname
      ? `${s.nickname}，这是今天的三条冷知识，慢慢听。`
      : "这是今天的三条冷知识，慢慢听。";
    setPlayingIdx(-1);
    await speak(intro, whisperOpts(s));
    for (let i = 0; i < facts.length; i++) {
      if (playToken.current !== token) return;
      const fact = facts[i];
      if (!fact) continue;
      setPlayingIdx(i);
      onDarkFact(fact.text);
      await speak(`第${["一", "二", "三"][i] ?? i + 1}条，${fact.title}。${fact.text}`, whisperOpts(s));
    }
    if (playToken.current === token) {
      setPlayingIdx(null);
      onDarkFact("");
      await speak("听完了，晚安。", whisperOpts(s));
    }
  }

  const isPlaying = playingIdx !== null;

  return (
    <section className="fade-in">
      <div className="mt-4 rounded-3xl bg-[var(--night)] px-5 py-6 text-[#e8e6df] shadow-lg">
        <p className="text-sm text-[#9aa3c0]">今日三条 · 耳语朗读</p>
        <p className="font-serif-cn mt-2 text-xl leading-relaxed">
          把音量调低一点，
          <br />
          像有人在耳边讲给你听。
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {isPlaying ? (
            <button
              type="button"
              onClick={stopAll}
              className="flex items-center gap-2 rounded-full bg-[#e0a458] px-6 py-3 font-semibold text-[#241503]"
            >
              <Square size={17} /> 停下来
            </button>
          ) : (
            <button
              type="button"
              onClick={playAll}
              className="flex items-center gap-2 rounded-full bg-[#e0a458] px-6 py-3 font-semibold text-[#241503]"
            >
              <Play size={17} /> 连播三条
            </button>
          )}
          <button
            type="button"
            onClick={() => more.mutate()}
            disabled={more.isPending}
            className="flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm text-[#e8e6df] disabled:opacity-50"
          >
            <Shuffle size={16} /> {more.isPending ? "换着呢……" : "换一批"}
          </button>
          <button
            type="button"
            onClick={onEnterDark}
            className="flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm text-[#e8e6df]"
          >
            <Moon size={16} /> 边听边暗屏
          </button>
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-[#9aa3c0]">
          <Clock size={13} />
          {s.autoDark
            ? darkInMin
              ? `随机暗屏已开启，约 ${darkInMin} 分钟后自动暗下（${s.darkMin}–${s.darkMax} 分钟内随机）`
              : `随机暗屏已开启（${s.darkMin}–${s.darkMax} 分钟内随机）`
            : "随机暗屏未开启，可在设置里打开"}
        </p>
      </div>

      {notice && (
        <p role="status" className="mt-3 text-sm text-[var(--accent)]">
          {notice}
        </p>
      )}

      <ol className="mt-5 space-y-4">
        {facts.map((fact, idx) => {
          const fav = data.favorites.find((f) => f.text === fact.text);
          const active = playingIdx === idx;
          return (
            <li
              key={fact.id}
              className={`rounded-3xl border p-5 transition-colors ${
                active
                  ? "border-[var(--accent)] bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--dim)]">
                  {fact.category} · 第{["一", "二", "三"][idx] ?? idx + 1}条
                </span>
                {active && (
                  <span className="flex items-end gap-1" aria-label="正在朗读">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className="wave-bar block w-1 rounded bg-[var(--accent)]"
                        style={{ height: 14, animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </span>
                )}
              </div>
              <h2 className="font-serif-cn mt-3 text-2xl">{fact.title}</h2>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">{fact.text}</p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  aria-label={`耳语朗读：${fact.title}`}
                  onClick={() => (active ? stopAll() : playOne(idx))}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]"
                >
                  {active ? <Square size={15} /> : <Volume2 size={15} />}
                  {active ? "停止" : "耳语朗读"}
                </button>
                <button
                  type="button"
                  aria-label={fav ? `取消收藏：${fact.title}` : `收藏：${fact.title}`}
                  onClick={() => (fav ? favRemove.mutate(fav.id) : favAdd.mutate(fact))}
                  className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm ${
                    fav
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--dim)]"
                  }`}
                >
                  <Heart size={15} fill={fav ? "currentColor" : "none"} />
                  {fav ? "已收藏" : "收藏"}
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- 打字提问 ----------
function AskTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const s = data.settings;
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [askedQ, setAskedQ] = useState("");
  const [error, setError] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const ask = useMutation({
    mutationFn: (q: string) => api.askQuestion({ question: q, source: "text" as const }),
    onSuccess: async (res, q) => {
      invalidate();
      if (res.answer) {
        setAskedQ(q);
        setAnswer(res.answer);
        setError("");
        if (autoSpeak) {
          setSpeaking(true);
          await speak(res.answer, normalOpts(s));
          setSpeaking(false);
        }
      } else {
        setError(res.error ?? "刚才没想出来，再问一次试试。");
      }
    },
    onError: () => setError("提问没送出去，检查一下网络再试。"),
  });

  const favAdd = useMutation({
    mutationFn: () => api.addFavorite({ text: answer, category: "问答" }),
    onSuccess: invalidate,
    onError: () => setError("收藏没成功，再试一次。"),
  });

  function submit() {
    const q = question.trim();
    if (!q) {
      setError("先写下你的问题，再点提问。");
      return;
    }
    setError("");
    stopSpeak();
    ask.mutate(q);
  }

  return (
    <section className="fade-in mt-4">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-serif-cn text-xl">有什么好奇的，写下来问</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">回答会用语音合成读给你听。</p>
        <label htmlFor="ask-input" className="sr-only">
          你的问题
        </label>
        <textarea
          id="ask-input"
          {...FIELDS.askQuestion.question}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          placeholder="比如：为什么月亮有时候白天也能看见？"
          className="mt-4 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--accent)]">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={submit}
            disabled={ask.isPending}
            className="flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            <Send size={16} /> {ask.isPending ? "想一想……" : "提问"}
          </button>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--dim)]">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="h-5 w-5 accent-[#e0a458]"
            />
            回答后自动朗读
          </label>
        </div>
        {ask.isPending && (
          <p className="mt-4 flex items-center gap-2 text-sm text-[var(--dim)]">
            <span className="breathe-dot block h-2 w-2 rounded-full bg-[var(--accent)]" />
            嗯……让我想想。
          </p>
        )}
      </div>

      {answer && (
        <div className="fade-in mt-4 rounded-3xl bg-[var(--night)] p-5 text-[#e8e6df]">
          <p className="text-sm text-[#9aa3c0]">你问：{askedQ}</p>
          <p className="font-serif-cn mt-3 text-lg leading-relaxed">{answer}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              aria-label="朗读回答"
              onClick={async () => {
                if (speaking) {
                  stopSpeak();
                  setSpeaking(false);
                  return;
                }
                setSpeaking(true);
                await speak(answer, normalOpts(s));
                setSpeaking(false);
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#e0a458] px-4 py-2 text-sm font-medium text-[#241503]"
            >
              {speaking ? <Square size={15} /> : <Volume2 size={15} />}
              {speaking ? "停止" : "再读一遍"}
            </button>
            <button
              type="button"
              aria-label="收藏这段回答"
              onClick={() => favAdd.mutate()}
              className="flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-2 text-sm"
            >
              <Heart size={15} /> 收藏回答
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- 实时语音对话 ----------
type VoicePhase = "idle" | "listening" | "thinking" | "speaking";

function VoiceTab({
  data,
  invalidate,
  goAsk,
}: {
  data: State;
  invalidate: () => void;
  goAsk: () => void;
}) {
  const s = data.settings;
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [continuous, setContinuous] = useState(true);
  const recogRef = useRef<Recog | null>(null);
  const phaseRef = useRef<VoicePhase>("idle");
  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;
  const supported = typeof window !== "undefined" && getRecognitionCtor() !== null;

  const setPhaseBoth = (p: VoicePhase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const stopAll = useCallback(() => {
    recogRef.current?.stop();
    recogRef.current = null;
    stopSpeak();
    setPhaseBoth("idle");
  }, []);

  useEffect(() => stopAll, [stopAll]);

  async function handleQuestion(q: string) {
    setPhaseBoth("thinking");
    setReply("");
    // 等待附和声：思考期间每隔几秒低声附和一句，回答到达即停
    let interjecting = true;
    let idx = Math.floor(Math.random() * INTERJECTIONS.length);
    const interject = async () => {
      while (interjecting) {
        const phrase = INTERJECTIONS[idx % INTERJECTIONS.length] ?? "嗯……";
        idx += 1;
        await speak(phrase, { rate: 0.95, pitch: s.pitch * 0.9, volume: s.volume * 0.45 });
        await new Promise((r) => setTimeout(r, 1600));
      }
    };
    const interjectPromise = interject();
    try {
      const res = await api.askQuestion({ question: q, source: "voice" });
      interjecting = false;
      stopSpeak();
      await interjectPromise.catch(() => undefined);
      invalidate();
      if (res.answer) {
        setReply(res.answer);
        setPhaseBoth("speaking");
        await speak(res.answer, normalOpts(s));
      } else {
        setError(res.error ?? "刚才没想出来，再说一次试试。");
      }
    } catch {
      interjecting = false;
      stopSpeak();
      setError("对话没接上，检查一下网络再试。");
    }
    if (phaseRef.current !== "idle" && continuousRef.current) {
      startListening();
    } else {
      setPhaseBoth("idle");
    }
  }

  function startListening() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    stopSpeak();
    setError("");
    setTranscript("");
    const recog = new Ctor();
    recog.lang = "zh-CN";
    recog.interimResults = true;
    recog.continuous = false;
    let finalText = "";
    recog.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (!r) continue;
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setTranscript(finalText + interim);
    };
    recog.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setError("麦克风权限被拒绝了，在浏览器设置里允许麦克风后再试，或改用打字提问。");
      } else if (e.error === "no-speech") {
        setError("没听清你说话，靠近一点再试一次。");
      } else if (e.error !== "aborted") {
        setError("语音识别出了点问题，再试一次。");
      }
      setPhaseBoth("idle");
    };
    recog.onend = () => {
      recogRef.current = null;
      const q = finalText.trim();
      if (q && phaseRef.current === "listening") {
        void handleQuestion(q);
      } else if (phaseRef.current === "listening") {
        setPhaseBoth("idle");
      }
    };
    recogRef.current = recog;
    setPhaseBoth("listening");
    try {
      recog.start();
    } catch {
      setError("麦克风没能打开，再试一次。");
      setPhaseBoth("idle");
    }
  }

  const phaseText: Record<VoicePhase, string> = {
    idle: "点下面的按钮，开始说话",
    listening: "在听，你说……",
    thinking: "嗯……让我想想",
    speaking: "正在回答你",
  };

  if (!supported) {
    return (
      <section className="fade-in mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <Mic size={36} className="mx-auto text-[var(--dim)]" />
        <h2 className="font-serif-cn mt-3 text-xl">这个浏览器还不支持语音识别</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          实时语音对话需要浏览器的语音识别能力（Chrome / Edge 支持较好）。
          你可以先用打字提问，回答同样会读给你听。
        </p>
        <button
          type="button"
          onClick={goAsk}
          className="mt-5 rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]"
        >
          去打字提问
        </button>
      </section>
    );
  }

  return (
    <section className="fade-in mt-4">
      <div className="rounded-3xl bg-[var(--night)] px-5 py-8 text-center text-[#e8e6df]">
        <div className="flex h-16 items-end justify-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span
              key={i}
              className={`block w-1.5 rounded-full bg-[#e0a458] ${phase !== "idle" ? "wave-bar" : ""}`}
              style={{
                height: 44,
                transform: phase === "idle" ? "scaleY(0.25)" : undefined,
                animationDelay: `${i * 0.12}s`,
                opacity: phase === "idle" ? 0.4 : 1,
              }}
            />
          ))}
        </div>
        <p className="font-serif-cn mt-4 text-xl" role="status">
          {phaseText[phase]}
        </p>
        {transcript && <p className="mt-3 text-[#c9cee2]">「{transcript}」</p>}
        {reply && phase !== "listening" && (
          <p className="mx-auto mt-4 max-w-md leading-relaxed text-[#e8e6df]">{reply}</p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-[#e0a458]">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {phase === "idle" ? (
            <button
              type="button"
              onClick={startListening}
              className="flex items-center gap-2 rounded-full bg-[#e0a458] px-7 py-3.5 font-semibold text-[#241503]"
            >
              <Mic size={18} /> 开始说话
            </button>
          ) : (
            <button
              type="button"
              onClick={stopAll}
              className="flex items-center gap-2 rounded-full border border-white/30 px-7 py-3.5 font-medium"
            >
              <Square size={16} /> 结束对话
            </button>
          )}
        </div>
        <label className="mt-5 flex cursor-pointer items-center justify-center gap-2 text-sm text-[#9aa3c0]">
          <input
            type="checkbox"
            checked={continuous}
            onChange={(e) => setContinuous(e.target.checked)}
            className="h-5 w-5 accent-[#e0a458]"
          />
          连续对话（回答完自动继续听）
        </label>
        <p className="mt-3 text-xs text-[#9aa3c0]">
          等待回答时，会有低低的附和声陪着你，不会冷场。
        </p>
      </div>
    </section>
  );
}

// ---------- 收藏与历史 ----------
function LibraryTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const s = data.settings;
  const [notice, setNotice] = useState("");
  const hasExamples =
    data.favorites.some((f) => f.isExample) || data.history.some((h) => h.isExample);

  const removeFav = useMutation({
    mutationFn: (id: number) => api.removeFavorite({ id }),
    onSuccess: invalidate,
    onError: () => setNotice("删除没成功，再试一次。"),
  });
  const removeHist = useMutation({
    mutationFn: (id: number) => api.removeHistory({ id }),
    onSuccess: invalidate,
    onError: () => setNotice("删除没成功，再试一次。"),
  });
  const clearExamples = useMutation({
    mutationFn: () => api.clearExamples({}),
    onSuccess: () => {
      invalidate();
      setNotice("示例已清空，不会再出现。");
    },
    onError: () => setNotice("清空示例没成功，再试一次。"),
  });
  const clearHistory = useMutation({
    mutationFn: () => api.clearHistory({}),
    onSuccess: invalidate,
    onError: () => setNotice("清空历史没成功，再试一次。"),
  });
  const favAdd = useMutation({
    mutationFn: (text: string) => api.addFavorite({ text, category: "问答" }),
    onSuccess: invalidate,
    onError: () => setNotice("收藏没成功，再试一次。"),
  });

  return (
    <section className="fade-in mt-4 space-y-6">
      {notice && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {notice}
        </p>
      )}
      {hasExamples && (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] px-4 py-3">
          <p className="flex-1 text-sm text-[var(--dim)]">
            列表里带「示例」标记的是演示内容，看完可以一键清掉。
          </p>
          <button
            type="button"
            onClick={() => clearExamples.mutate()}
            disabled={clearExamples.isPending}
            className="shrink-0 rounded-full border border-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent)] disabled:opacity-50"
          >
            清空示例
          </button>
        </div>
      )}

      <div>
        <h2 className="font-serif-cn text-xl">我的收藏</h2>
        {data.favorites.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--dim)]">
            还没有收藏。听到喜欢的冷知识，点一下爱心就会留在这里。
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.favorites.map((fav) => (
              <li key={fav.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center gap-2 text-xs text-[var(--dim)]">
                  {fav.category && <span>{fav.category}</span>}
                  {fav.isExample && (
                    <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5">示例</span>
                  )}
                </div>
                <p className="mt-1.5 leading-relaxed">{fav.text}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    aria-label="朗读这条收藏"
                    onClick={() => void speak(fav.text, whisperOpts(s))}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-sm"
                  >
                    <Volume2 size={14} /> 耳语朗读
                  </button>
                  <button
                    type="button"
                    aria-label="删除这条收藏"
                    onClick={() => removeFav.mutate(fav.id)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-[var(--dim)]"
                  >
                    <Trash2 size={14} /> 删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-serif-cn text-xl">问答历史</h2>
          {data.history.length > 0 && (
            <button
              type="button"
              onClick={() => clearHistory.mutate()}
              disabled={clearHistory.isPending}
              className="text-sm text-[var(--dim)] disabled:opacity-50"
            >
              清空全部
            </button>
          )}
        </div>
        {data.history.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--dim)]">
            还没有问过问题。去打字提问或语音对话里问一句吧。
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.history.map((h) => (
              <li key={h.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center gap-2 text-xs text-[var(--dim)]">
                  <span>{h.source === "voice" ? "语音提问" : "打字提问"}</span>
                  <span>{new Date(h.createdAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                  {h.isExample && (
                    <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5">示例</span>
                  )}
                </div>
                <p className="mt-1.5 font-medium">问：{h.question}</p>
                <p className="mt-1 leading-relaxed text-[var(--dim)]">{h.answer}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-label="朗读这段回答"
                    onClick={() => void speak(h.answer, normalOpts(s))}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-sm"
                  >
                    <Volume2 size={14} /> 朗读回答
                  </button>
                  <button
                    type="button"
                    aria-label="收藏这段回答"
                    onClick={() => favAdd.mutate(h.answer)}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-sm"
                  >
                    <Heart size={14} /> 收藏
                  </button>
                  <button
                    type="button"
                    aria-label="删除这条历史"
                    onClick={() => removeHist.mutate(h.id)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-[var(--dim)]"
                  >
                    <Trash2 size={14} /> 删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---------- 设置表单（引导与设置页共用） ----------
function SettingsForm({
  data,
  invalidate,
  mode,
}: {
  data: State;
  invalidate: () => void;
  mode: "onboarding" | "settings";
}) {
  const s = data.settings;
  const [nickname, setNickname] = useState(s.nickname);
  const [topics, setTopics] = useState<string[]>(s.topics);
  const [rate, setRate] = useState(s.rate);
  const [pitch, setPitch] = useState(s.pitch);
  const [volume, setVolume] = useState(s.volume);
  const [dailyTime, setDailyTime] = useState(s.dailyTime);
  const [darkMin, setDarkMin] = useState(s.darkMin);
  const [darkMax, setDarkMax] = useState(s.darkMax);
  const [autoDark, setAutoDark] = useState(s.autoDark);
  const [notice, setNotice] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api.saveSettings({
        nickname: nickname.trim(),
        topics,
        rate,
        pitch,
        volume,
        dailyTime,
        darkMin,
        darkMax: Math.max(darkMax, darkMin),
        autoDark,
        onboarded: true,
      }),
    onSuccess: () => {
      invalidate();
      setNotice(mode === "onboarding" ? "" : "已保存，下次打开还是这样。");
    },
    onError: () => setNotice("保存没成功，再试一次。"),
  });

  const toggleTopic = (t: string) =>
    setTopics((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  return (
    <div>
      <label htmlFor={`nickname-${mode}`} className="text-sm font-medium">
        怎么称呼你（可不填）
      </label>
      <input
        id={`nickname-${mode}`}
        {...FIELDS.saveSettings.nickname}
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        placeholder="比如：夜猫子"
        className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 outline-none focus:border-[var(--accent)]"
      />

      <p className="mt-5 text-sm font-medium">更想听哪类冷知识（可多选）</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {data.categories.map((c) => {
          const on = topics.includes(c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              aria-label={`主题：${c}`}
              onClick={() => toggleTopic(c)}
              className={`rounded-full px-4 py-2 text-sm ${
                on
                  ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                  : "border border-[var(--border)] text-[var(--dim)]"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      <div className="mt-5 space-y-4">
        {(
          [
            { label: "朗读语速", value: rate, set: setRate, min: 0.5, max: 1.5, step: 0.05 },
            { label: "声音音调", value: pitch, set: setPitch, min: 0.5, max: 1.5, step: 0.05 },
            { label: "朗读音量", value: volume, set: setVolume, min: 0.1, max: 1, step: 0.05 },
          ] as const
        ).map(({ label, value, set, min, max, step }) => (
          <div key={label}>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor={`slider-${mode}-${label}`}>{label}</label>
              <span className="text-[var(--dim)]">{value.toFixed(2)}</span>
            </div>
            <input
              id={`slider-${mode}-${label}`}
              aria-label={label}
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => set(Number(e.target.value))}
              className="mt-1 w-full accent-[#e0a458]"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          void speak("你好，这是耳语朗读的声音，慢慢听。", {
            rate: rate * 0.88,
            pitch: pitch * 0.85,
            volume: volume * 0.72,
          })
        }
        className="mt-2 flex items-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-sm"
      >
        <Volume2 size={15} /> 试听耳语声音
      </button>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`daily-${mode}`} className="text-sm font-medium">
            每日耳语时间
          </label>
          <input
            id={`daily-${mode}`}
            type="time"
            value={dailyTime}
            onChange={(e) => setDailyTime(e.target.value || "21:30")}
            className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div>
          <span className="text-sm font-medium">随机暗屏区间（分钟）</span>
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor={`darkmin-${mode}`} className="sr-only">
              暗屏最短间隔分钟
            </label>
            <input
              id={`darkmin-${mode}`}
              {...FIELDS.saveSettings.darkMin}
              value={darkMin}
              onChange={(e) => setDarkMin(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-center outline-none focus:border-[var(--accent)]"
            />
            <span className="text-[var(--dim)]">–</span>
            <label htmlFor={`darkmax-${mode}`} className="sr-only">
              暗屏最长间隔分钟
            </label>
            <input
              id={`darkmax-${mode}`}
              {...FIELDS.saveSettings.darkMax}
              value={darkMax}
              onChange={(e) => setDarkMax(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-3 text-center outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={autoDark}
          onChange={(e) => setAutoDark(e.target.checked)}
          className="h-5 w-5 accent-[#e0a458]"
        />
        开启定时随机暗屏（页面打开期间生效）
      </label>

      {notice && (
        <p role="status" className="mt-3 flex items-center gap-1.5 text-sm text-[var(--teal)]">
          <Check size={15} /> {notice}
        </p>
      )}

      <button
        type="button"
        onClick={() => save.mutate()}
        disabled={save.isPending}
        className="mt-5 w-full rounded-full bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)] disabled:opacity-50"
      >
        {save.isPending ? "保存中……" : mode === "onboarding" ? "开始耳语" : "保存设置"}
      </button>
      {mode === "onboarding" && (
        <button
          type="button"
          onClick={() => save.mutate()}
          className="mt-2 w-full py-2 text-sm text-[var(--dim)]"
        >
          先跳过，用默认的
        </button>
      )}
    </div>
  );
}

function Onboarding({ data, invalidate }: { data: State; invalidate: () => void }) {
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[var(--bg)] pb-safe">
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        <div className="rounded-3xl bg-[var(--night)] px-5 py-6 text-[#e8e6df]">
          <p className="font-serif-cn text-2xl leading-relaxed">
            每晚三条冷知识，
            <br />
            耳语给你听。
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[#9aa3c0]">
            先花十秒填一下喜好，之后随时能在设置里改。收藏和历史里有示例内容，看完可一键清空。
          </p>
        </div>
        <div className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <SettingsForm data={data} invalidate={invalidate} mode="onboarding" />
        </div>
      </div>
    </div>
  );
}

function SettingsTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const [notice, setNotice] = useState("");
  const hasExamples =
    data.favorites.some((f) => f.isExample) || data.history.some((h) => h.isExample);
  const clearExamples = useMutation({
    mutationFn: () => api.clearExamples({}),
    onSuccess: () => {
      invalidate();
      setNotice("示例已清空。");
    },
    onError: () => setNotice("清空示例没成功，再试一次。"),
  });
  const clearHistory = useMutation({
    mutationFn: () => api.clearHistory({}),
    onSuccess: () => {
      invalidate();
      setNotice("问答历史已清空。");
    },
    onError: () => setNotice("清空历史没成功，再试一次。"),
  });

  return (
    <section className="fade-in mt-4 space-y-4">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-serif-cn mb-4 text-xl">耳语设置</h2>
        <SettingsForm data={data} invalidate={invalidate} mode="settings" />
      </div>
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-serif-cn text-xl">清理</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => clearExamples.mutate()}
            disabled={!hasExamples || clearExamples.isPending}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-40"
          >
            <RotateCcw size={14} /> 清空示例{hasExamples ? "" : "（已无示例）"}
          </button>
          <button
            type="button"
            onClick={() => clearHistory.mutate()}
            disabled={data.history.length === 0 || clearHistory.isPending}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-40"
          >
            <Trash2 size={14} /> 清空问答历史
          </button>
        </div>
        {notice && (
          <p role="status" className="mt-3 text-sm text-[var(--teal)]">
            {notice}
          </p>
        )}
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          定时提醒与随机暗屏在页面打开期间运行；朗读和语音识别使用浏览器自带能力。
        </p>
      </div>
    </section>
  );
}
