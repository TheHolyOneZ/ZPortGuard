import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Power } from "lucide-react";
import { activeProfile, api, errorText } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { usePorts } from "@/store/ports";
import { toast } from "@/store/toast";
import { Mark } from "@/chrome/Mark";
import { Lamp, STATUS_TEXT, STATUS_WORD } from "@/ui/Lamp";
import { Button, IconButton } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { cx } from "@/lib/cx";

export function TrayView() {
  const settings = useSettings((s) => s.settings);
  const replace = useSettings((s) => s.replace);
  const { entries, paused } = usePorts();
  const profile = activeProfile(settings);
  const taken = entries.filter((e) => e.status === "conflict").length;
  const order = { conflict: 0, hidden: 1, whitelisted: 2, owned: 3, clear: 4 };
  const sorted = [...entries].sort((a, b) => order[a.status] - order[b.status] || a.port - b.port);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void getCurrentWindow().hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const open = async (view?: string) => {
    await api.openMain(view);
    await getCurrentWindow().hide();
  };

  const mode = !profile?.auto_fix.enabled ? "off" : profile.auto_fix.require_confirmation ? "ask" : "auto";

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md bg-panel shadow-[inset_0_0_0_1px_var(--line-2)]">
      <header data-tauri-drag-region="deep" className="chrome flex h-10 shrink-0 items-center gap-2 border-b border-line-1 px-3">
        <Mark size={18} />
        <span className="text-13 font-[600] narrow">ZPortGuard</span>
        <span className="ml-auto truncate text-12 text-fg-3">{profile?.name}</span>
      </header>
      <p className={cx("px-3 pb-1 pt-3 text-13 font-[600]", taken ? "text-lamp-text" : "text-fg")}>
        {paused ? "Watching is paused" : taken ? `${taken} ${taken === 1 ? "port is" : "ports are"} taken` : entries.length ? "No port is taken" : "No ports watched"}
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2" aria-label="Watched ports">
        {sorted.map((e) => (
          <li key={e.port}>
            <button
              type="button"
              onClick={() => void open(`port:${e.port}`)}
              className="t-colors flex h-9 w-full items-center gap-2.5 rounded-sm px-1.5 text-left hover:bg-hover"
            >
              <Lamp status={e.status} />
              <span className="mono w-14 shrink-0 text-13">:{e.port}</span>
              <span className="min-w-0 flex-1 truncate text-12 text-fg-2">{e.holders[0]?.process_name ?? ""}</span>
              <span className={cx("shrink-0 text-12 font-[550] narrow", STATUS_TEXT[e.status])}>{STATUS_WORD[e.status]}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-line-1 px-3 py-2.5">
        <Segmented
          size="sm"
          label="Auto-Fix"
          className="w-full"
          value={mode}
          onChange={async (m) => {
            if (!profile) return;
            try {
              replace(await api.setAutoFix(profile.id, m !== "off", m === "off" ? undefined : m === "ask"));
            } catch (err) {
              toast.error("Auto-Fix not changed", errorText(err));
            }
          }}
          options={[
            { value: "off", label: "Watch only" },
            { value: "ask", label: "Ask first" },
            { value: "auto", label: "Auto-Fix" },
          ]}
        />
      </div>
      <footer className="flex items-center gap-1 border-t border-line-1 px-2 py-2">
        <Button size="sm" variant="secondary" onClick={() => void open()}>
          Open ZPortGuard
        </Button>
        <div className="flex-1" />
        <IconButton
          label="Quit ZPortGuard. Ports stop being watched."
          size="sm"
          tone="danger"
          onClick={async () => {
            const { exit } = await import("@tauri-apps/plugin-process");
            await exit(0);
          }}
        >
          <Power />
        </IconButton>
      </footer>
    </div>
  );
}
