import { useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";

type ThemePresetId = "obsidian" | "paper" | "ember" | "moss";

interface ThemePreset {
  id: ThemePresetId;
  name: string;
  label: string;
  swatch: string;
  canvas: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  inputBg: string;
  inputBorder: string;
  buttonBg: string;
  buttonText: string;
  accent: string;
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: "obsidian",
    name: "Obsidian",
    label: "Default dark developer surface",
    swatch: "#18181b",
    canvas: "#0a0a0c",
    surface: "#141417",
    border: "rgba(255,255,255,0.12)",
    text: "#f4f4f5",
    muted: "#a1a1aa",
    inputBg: "#0b0b0d",
    inputBorder: "rgba(255,255,255,0.1)",
    buttonBg: "#f4f4f5",
    buttonText: "#09090b",
    accent: "#10b981",
  },
  {
    id: "paper",
    name: "Paper",
    label: "Crisp editorial light surface",
    swatch: "#f4f4f5",
    canvas: "#e4e4e7",
    surface: "#ffffff",
    border: "rgba(24,24,27,0.12)",
    text: "#18181b",
    muted: "#52525b",
    inputBg: "#fafafa",
    inputBorder: "rgba(24,24,27,0.16)",
    buttonBg: "#18181b",
    buttonText: "#fafafa",
    accent: "#18181b",
  },
  {
    id: "ember",
    name: "Ember",
    label: "Warm charcoal with copper accent",
    swatch: "#d97706",
    canvas: "#120f0c",
    surface: "#1b1612",
    border: "rgba(245,158,11,0.22)",
    text: "#fafaf9",
    muted: "#a8a29e",
    inputBg: "#110e0b",
    inputBorder: "rgba(255,255,255,0.12)",
    buttonBg: "#d97706",
    buttonText: "#0c0a09",
    accent: "#f59e0b",
  },
  {
    id: "moss",
    name: "Moss",
    label: "Muted slate-pine with emerald CTA",
    swatch: "#10b981",
    canvas: "#09100e",
    surface: "#0f1916",
    border: "rgba(16,185,129,0.24)",
    text: "#ecfdf5",
    muted: "#94a3b8",
    inputBg: "#080f0d",
    inputBorder: "rgba(16,185,129,0.18)",
    buttonBg: "#10b981",
    buttonText: "#052e16",
    accent: "#34d399",
  },
];

export function ThemeSwitcherSection() {
  const [selectedId, setSelectedId] = useState<ThemePresetId>("obsidian");
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState(false);

  const active = THEME_PRESETS.find((t) => t.id === selectedId) ?? THEME_PRESETS[0]!;

  function handleSelect(id: ThemePresetId) {
    setSelectedId(id);
    setSaved(false);
  }

  return (
    <section id="themes" className="border-b border-white/10 bg-[#09090b] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          {/* Controls */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-5"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
              / 02 · Live Theme Switcher
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.025em] text-zinc-100 sm:text-4xl">
              Match any host site in one tap.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Switch presets below to preview real-time surface, border, and contrast updates. Your widget renders identically inside an isolated root.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const isActive = preset.id === active.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelect(preset.id)}
                    aria-pressed={isActive}
                    className={`flex flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                      isActive
                        ? "border-white/30 bg-white/[0.06]"
                        : "border-white/10 bg-[#0d0d0f] hover:border-white/20 hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="h-3.5 w-3.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: preset.swatch }}
                      />
                      {isActive && (
                        <span className="font-mono text-[10px] text-emerald-400">active</span>
                      )}
                    </div>
                    <span className="mt-2.5 text-sm font-medium text-zinc-100">{preset.name}</span>
                    <span className="mt-0.5 text-[11px] text-zinc-500">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Live config snippet */}
            <div className="mt-6 overflow-hidden rounded-md border border-white/10 bg-[#0d0d0f]">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2 font-mono text-[10px] text-zinc-500">
                <span>displayOptions</span>
                <span>{active.id}</span>
              </div>
              <pre className="overflow-x-auto px-3.5 py-3 font-mono text-[11px] leading-relaxed text-zinc-300">
{`{
  "theme": "${active.id === "paper" ? "light" : "dark"}",
  "primaryColor": "${active.buttonBg}",
  "borderRadius": 8,
  "surface": "${active.surface}"
}`}
              </pre>
            </div>
          </motion.div>

          {/* Live widget preview stage */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="lg:col-span-7"
          >
            <div
              className="flex min-h-[380px] items-center justify-center rounded-lg border border-white/10 p-6 transition-colors duration-300 sm:p-10"
              style={{ backgroundColor: active.canvas }}
            >
              <div
                className="w-full max-w-sm rounded-lg border p-6 transition-colors duration-300"
                style={{
                  backgroundColor: active.surface,
                  borderColor: active.border,
                  color: active.text,
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono text-[10px] uppercase tracking-[0.12em]"
                    style={{ color: active.accent }}
                  >
                    {active.name} preset
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: active.muted }}
                  >
                    inline
                  </span>
                </div>

                <h3 className="mt-3 text-lg font-medium tracking-tight" style={{ color: active.text }}>
                  Get the release notes
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: active.muted }}>
                  One concise engineering update per month. No marketing noise.
                </p>

                {saved ? (
                  <div
                    className="mt-5 flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs"
                    style={{
                      borderColor: active.border,
                      backgroundColor: active.inputBg,
                      color: active.text,
                    }}
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" style={{ color: active.accent }} />
                    <span>Subscribed {email || "you@company.com"} (preview)</span>
                  </div>
                ) : (
                  <form
                    className="mt-5 space-y-2.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setSaved(true);
                    }}
                  >
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="engineer@company.com"
                      className="w-full rounded-md border px-3 py-2 text-xs transition-colors duration-200 focus:outline-none"
                      style={{
                        backgroundColor: active.inputBg,
                        borderColor: active.inputBorder,
                        color: active.text,
                      }}
                    />
                    <button
                      type="submit"
                      className="w-full rounded-md px-3 py-2 text-xs font-medium transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: active.buttonBg,
                        color: active.buttonText,
                      }}
                    >
                      Subscribe
                    </button>
                  </form>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
