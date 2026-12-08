import { lazy, Suspense, useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { TitleBar } from "@/chrome/TitleBar";
import { Rail } from "@/chrome/Rail";
import { Palette } from "@/chrome/Palette";
import { Toaster } from "@/ui/Toaster";
import { useSettings } from "@/store/settings";
import { usePorts } from "@/store/ports";
import { useLog } from "@/store/log";
import { useNav, View } from "@/store/nav";
import { useTheme } from "@/lib/theme";
import { PortsView } from "@/views/ports/PortsView";
import { PullDialog } from "@/views/ports/PullDialog";
import { AddPortDialog } from "@/views/ports/AddPortDialog";
import { ConfirmQueue } from "@/views/ports/ConfirmQueue";
import { ProfilesView } from "@/views/profiles/ProfilesView";
import { RulesView } from "@/views/rules/RulesView";
import { ActivityView } from "@/views/activity/ActivityView";
import { SettingsView } from "@/views/settings/SettingsView";
import { GuideView } from "@/views/help/GuideView";
import { AboutView } from "@/views/help/AboutView";
import { TrayView } from "@/views/TrayView";

const label = getCurrentWindow().label;
const DebugView = import.meta.env.DEV ? lazy(() => import("@/views/debug/DebugView").then((m) => ({ default: m.DebugView }))) : null;
const SHORTCUT_VIEWS: View[] = ["ports", "profiles", "rules", "activity", "settings"];

function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

function useStart(withLog: boolean) {
  useEffect(() => {
    const offs: Promise<() => void>[] = [useSettings.getState().start(), usePorts.getState().start()];
    if (withLog) offs.push(useLog.getState().start());
    return () => {
      offs.forEach((p) => void p.then((off) => off()));
    };
  }, []);
}

function Main() {
  useStart(true);
  const theme = useSettings((s) => s.settings?.theme);
  const view = useNav((s) => s.view);
  useTheme(theme);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const nav = useNav.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        nav.setPalette(!nav.paletteOpen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        nav.setView(SHORTCUT_VIEWS[Number(e.key) - 1]);
        return;
      }
      if (document.querySelector("dialog[open]") || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === "n" && nav.view === "ports") {
        e.preventDefault();
        nav.setAddPort(true);
      }
    };
    window.addEventListener("keydown", onKey);
    const un = listen<string>("zpg:navigate", (e) => {
      const nav = useNav.getState();
      if (e.payload.startsWith("port:")) {
        nav.setView("ports");
        nav.select(Number(e.payload.slice(5)));
      } else nav.setView(e.payload as View);
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      void un.then((off) => off());
    };
  }, []);

  return (
    <div className="flex h-full flex-col bg-ground">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Rail />
        <main className="min-w-0 flex-1 overflow-hidden rounded-tl-lg bg-panel shadow-[inset_1px_1px_0_var(--line-1)]">
          {view === "ports" && <PortsView />}
          {view === "profiles" && <ProfilesView />}
          {view === "rules" && <RulesView />}
          {view === "activity" && <ActivityView />}
          {view === "settings" && <SettingsView />}
          {view === "guide" && <GuideView />}
          {view === "about" && <AboutView />}
          {view === "debug" && DebugView && (
            <Suspense fallback={null}>
              <div className="h-full overflow-y-auto px-6 py-5">
                <DebugView />
              </div>
            </Suspense>
          )}
        </main>
      </div>
      <Palette />
      <AddPortDialog />
      <PullDialog />
      <ConfirmQueue />
      <Toaster />
    </div>
  );
}

function Tray() {
  useStart(false);
  useTheme(useSettings((s) => s.settings?.theme));
  return (
    <>
      <TrayView />
      <Toaster />
    </>
  );
}

export default function App() {
  return label === "tray" ? <Tray /> : <Main />;
}
