import { useLayoutEffect, useRef } from "react";
import { Bug, Cable, CircleHelp, History, Info, Layers, ListFilter, Settings2 } from "lucide-react";
import { useNav, View } from "@/store/nav";
import { usePorts } from "@/store/ports";
import { gsap, reducedMotion } from "@/lib/motion";
import { cx } from "@/lib/cx";

const TOP: { view: View; label: string; Icon: typeof Cable; key: string }[] = [
  { view: "ports", label: "Ports", Icon: Cable, key: "1" },
  { view: "profiles", label: "Profiles", Icon: Layers, key: "2" },
  { view: "rules", label: "Rules", Icon: ListFilter, key: "3" },
  { view: "activity", label: "Activity", Icon: History, key: "4" },
  { view: "settings", label: "Settings", Icon: Settings2, key: "5" },
];

const BOTTOM: { view: View; label: string; Icon: typeof Cable }[] = [
  { view: "guide", label: "Guide", Icon: CircleHelp },
  { view: "about", label: "About", Icon: Info },
  ...(import.meta.env.DEV ? [{ view: "debug" as View, label: "Debug suite (development only)", Icon: Bug }] : []),
];

export function Rail() {
  const view = useNav((s) => s.view);
  const setView = useNav((s) => s.setView);
  const conflicts = usePorts((s) => s.entries.filter((e) => e.status === "conflict").length);
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const target = root.current?.querySelector<HTMLElement>(`[data-view="${view}"]`);
    const el = bar.current;
    if (!target || !el || !root.current) return;
    const y = target.offsetTop + 8;
    const h = target.offsetHeight - 16;
    if (first.current || reducedMotion()) {
      gsap.set(el, { y, height: h, autoAlpha: 1 });
      first.current = false;
    } else {
      gsap.to(el, { y, height: h, duration: 0.32, ease: "back.out(1.6)" });
    }
  }, [view]);

  const item = (v: View, label: string, Icon: typeof Cable, key?: string) => (
    <button
      key={v}
      type="button"
      data-view={v}
      aria-label={label}
      aria-current={view === v ? "page" : undefined}
      title={key ? `${label}  Ctrl ${key}` : label}
      onClick={() => setView(v)}
      className={cx(
        "t-colors relative flex size-10 items-center justify-center rounded-md",
        view === v ? "bg-raised text-accent-text" : "text-fg-3 hover:bg-hover hover:text-fg"
      )}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
      {v === "ports" && conflicts > 0 && (
        <span className="num absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-lamp px-1 text-[10px] font-[700] leading-none text-[#1d0d02]">
          {conflicts}
        </span>
      )}
    </button>
  );

  return (
    <nav ref={root} aria-label="Main" className="chrome relative flex w-[var(--rail-w)] shrink-0 flex-col items-center gap-1 bg-ground pb-3 pt-1">
      <span ref={bar} aria-hidden className="invisible absolute left-0 top-0 w-[3px] rounded-r-full bg-accent" />
      {TOP.map((t) => item(t.view, t.label, t.Icon, t.key))}
      <div className="flex-1" />
      {BOTTOM.map((t) => item(t.view, t.label, t.Icon))}
    </nav>
  );
}
