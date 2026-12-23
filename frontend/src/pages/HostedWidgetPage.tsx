import { type FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/api";
import type { DisplayOptions, WidgetField, WidgetType } from "@/lib/types";

interface PublicWidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  description: string | null;
  fields: WidgetField[];
  buttonText: string;
  displayOptions: DisplayOptions;
}

const FONT_STACKS: Record<string, string> = {
  system: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
  serif: 'Georgia,Cambria,"Times New Roman",Times,serif',
  rounded: '"SF Pro Rounded",ui-rounded,"Segoe UI",sans-serif',
  mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace',
};

export function HostedWidgetPage() {
  const { widgetId } = useParams<{ widgetId: string }>();
  const [config, setConfig] = useState<PublicWidgetConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [values, setValues] = useState<Record<string, string>>({});
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [retrySeconds, setRetrySeconds] = useState<number>(0);

  useEffect(() => {
    if (!widgetId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);

    fetch(`${API_BASE}/api/widgets/${widgetId}/config`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (!res.ok) {
          throw new Error(`Unable to load widget (${res.status})`);
        }
        const data = (await res.json()) as PublicWidgetConfig;
        setConfig(data);
        const initial: Record<string, string> = {};
        for (const field of data.fields) {
          initial[field.name] = "";
        }
        setValues(initial);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load widget");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [widgetId]);

  useEffect(() => {
    if (retrySeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRetrySeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retrySeconds]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!config || retrySeconds > 0) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch(`${API_BASE}/api/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widgetId: config.id,
          data: values,
          website: honeypot,
        }),
      });

      if (res.status === 429) {
        const retryHeader = Number(res.headers.get("retry-after"));
        const payload = await res.json().catch(() => null);
        const waitSec =
          Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.ceil(retryHeader)
            : Number(payload?.error?.retryAfterSeconds) || 30;
        setRetrySeconds(waitSec);
        setSubmitError(
          payload?.error?.message ?? "Too many submissions. Please wait a moment and try again.",
        );
        return;
      }

      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        setSubmitError(payload?.error?.message ?? "Something went wrong. Please try again.");
        return;
      }

      setSubmitted(true);
      const reset: Record<string, string> = {};
      for (const field of config.fields) reset[field.name] = "";
      setValues(reset);
      setHoneypot("");
    } catch {
      setSubmitError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const isDark = (config?.displayOptions.theme ?? "dark") === "dark";
  const primaryColor = config?.displayOptions.primaryColor || "#10b981";
  const radius = config?.displayOptions.borderRadius ?? 12;
  const fontFamily =
    FONT_STACKS[config?.displayOptions.fontFamily ?? "system"] ?? FONT_STACKS.system;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (notFound || loadError || !config) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] px-4 text-center text-zinc-100">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111113] p-8">
          <AlertCircle className="mx-auto h-8 w-8 text-zinc-500" />
          <h1 className="mt-4 text-lg font-medium">
            {notFound ? "Widget not found" : "Unable to load form"}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {notFound
              ? "This widget may have been removed or deactivated by its owner."
              : loadError}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/5"
          >
            Go home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex min-h-screen flex-col items-center justify-center px-4 py-12 transition-colors ${
        isDark ? "bg-[#09090b] text-zinc-100" : "bg-zinc-50 text-zinc-900"
      }`}
      style={{ fontFamily }}
    >
      <main
        className={`w-full max-w-lg border p-8 shadow-2xl ${
          isDark
            ? "border-white/10 bg-[#111113] text-zinc-100"
            : "border-zinc-200 bg-white text-zinc-900"
        }`}
        style={{ borderRadius: `${radius}px` }}
      >
        {submitted ? (
          <div className="py-6 text-center">
            <CheckCircle2
              className="mx-auto h-10 w-10"
              style={{ color: primaryColor }}
              strokeWidth={1.75}
            />
            <h1 className="mt-4 text-xl font-medium tracking-tight">Thanks — you&apos;re all set!</h1>
            <p className={`mt-2 text-sm ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
              Your response to <span className="font-medium">{config.title}</span> has been received.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className={`mt-6 inline-flex items-center justify-center rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                isDark
                  ? "border-white/10 text-zinc-200 hover:bg-white/5"
                  : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              Submit another response
            </button>
          </div>
        ) : (
          <>
            <header className="mb-6">
              <h1 className="text-2xl font-medium tracking-tight">{config.title}</h1>
              {config.description && (
                <p className={`mt-2 text-sm leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                  {config.description}
                </p>
              )}
            </header>

            <form onSubmit={handleSubmit} className="space-y-4">
              {config.fields.map((field) => {
                const inputId = `hosted-${field.name}`;
                const baseClasses = `mt-1.5 w-full border px-3.5 py-2.5 text-sm outline-none transition-colors ${
                  isDark
                    ? "border-white/10 bg-[#09090b] text-zinc-100 placeholder:text-zinc-500 focus:border-white/30"
                    : "border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500"
                }`;

                return (
                  <div key={field.name}>
                    <label
                      htmlFor={inputId}
                      className={`block text-xs font-medium ${isDark ? "text-zinc-300" : "text-zinc-700"}`}
                    >
                      {field.label}
                      {field.required && <span className="ml-0.5 text-emerald-500">*</span>}
                    </label>
                    {field.type === "textarea" ? (
                      <textarea
                        id={inputId}
                        name={field.name}
                        rows={4}
                        required={field.required}
                        value={values[field.name] ?? ""}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                        className={baseClasses}
                        style={{ borderRadius: `${Math.max(6, Math.round(radius * 0.5))}px` }}
                      />
                    ) : (
                      <input
                        id={inputId}
                        name={field.name}
                        type={field.type === "phone" ? "tel" : field.type}
                        required={field.required}
                        value={values[field.name] ?? ""}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                        className={baseClasses}
                        style={{ borderRadius: `${Math.max(6, Math.round(radius * 0.5))}px` }}
                      />
                    )}
                  </div>
                );
              })}

              {/* Honeypot field — must match backend "website" check */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="hosted-website">Website</label>
                <input
                  id="hosted-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                  {retrySeconds > 0 ? (
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {submitError}
                    {retrySeconds > 0 ? ` Retry in ${retrySeconds}s.` : ""}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || retrySeconds > 0}
                className="flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: primaryColor,
                  borderRadius: `${Math.max(6, Math.round(radius * 0.5))}px`,
                }}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Submitting..." : retrySeconds > 0 ? `Wait ${retrySeconds}s` : config.buttonText}
              </button>
            </form>
          </>
        )}
      </main>

      <footer className="mt-8 text-center">
        <Link
          to="/"
          className={`font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
            isDark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-500 hover:text-zinc-800"
          }`}
        >
          Powered by Widget Platform
        </Link>
      </footer>
    </div>
  );
}
