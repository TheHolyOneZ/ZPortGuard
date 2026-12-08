import { Search } from "lucide-react";
import { Mark } from "./Mark";
import { WindowButtons } from "./WindowButtons";
import { Listbox } from "@/ui/Listbox";
import { Kbd } from "@/ui/Kbd";
import { useSettings } from "@/store/settings";
import { usePorts } from "@/store/ports";
import { useNav } from "@/store/nav";
import { api, errorText } from "@/lib/api";
import { toast } from "@/store/toast";
import { cx } from "@/lib/cx";

export function TitleBar() {
  const settings = useSettings((s) => s.settings);
  const replace = useSettings((s) => s.replace);
  const paused = usePorts((s) => s.paused);
  const conflicts = usePorts((s) => s.entries.filter((e) => e.status === "conflict").length);
  const setPalette = useNav((s) => s.setPalette);
  const setView = useNav((s) => s.setView);

  const switchProfile = async (id: string) => {
    try {
      replace(await api.setActiveProfile(id));
    } catch (e) {
      toast.error("Profile not switched", errorText(e));
    }
  };

  return (
    <header
      data-tauri-drag-region="deep"
      className="chrome flex h-[var(--titlebar-h)] shrink-0 items-center gap-3 bg-ground pl-3"
    >
      <div className="flex w-[calc(var(--rail-w)-12px)] shrink-0 items-center justify-center text-fg">
        <Mark />
      </div>
      <span className="-ml-2 text-13 font-[550] text-fg-2 narrow">ZPortGuard</span>
      {settings && (
        <div data-tauri-drag-region="false" className="ml-2">
          <Listbox
            label="Active profile"
            prefix="Profile"
            value={settings.active_profile}
            options={settings.profiles.map((p) => ({ value: p.id, label: p.name, hint: `${p.ports.length}` }))}
            onChange={(id) => void switchProfile(id)}
            bare
            footer={
              <button
                type="button"
                onClick={() => setView("profiles")}
                className="t-colors flex h-8 w-full items-center rounded-sm px-2 text-13 text-fg-2 hover:bg-hover hover:text-fg"
              >
                Manage profiles
              </button>
            }
          />
        </div>
      )}
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => setPalette(true)}
        className="t-colors hidden h-7 w-[260px] items-center gap-2 rounded-sm bg-sunken px-2.5 text-12 text-fg-3 shadow-ring hover:text-fg-2 min-[960px]:flex"
      >
        <Search className="size-3.5" aria-hidden />
        <span className="flex-1 truncate whitespace-nowrap text-left">Search ports and commands</span>
        <Kbd>Ctrl K</Kbd>
      </button>
      <div className="flex-1" />
      <span
        className={cx("flex items-center gap-2 text-12 narrow", paused ? "text-fg-3" : conflicts ? "text-lamp-text" : "text-fg-2")}
        aria-live="polite"
      >
        <span
          aria-hidden
          className={cx("size-1.5 rounded-full", paused ? "bg-fg-4" : conflicts ? "bg-lamp" : "bg-owned")}
        />
        {paused ? "Paused" : conflicts ? `${conflicts} taken` : "Watching"}
      </span>
      <WindowButtons />
    </header>
  );
}
