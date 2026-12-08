import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { activeProfile, api, errorText, Settings } from "@/lib/api";
import { useNav, View } from "@/store/nav";
import { useSettings } from "@/store/settings";
import { usePorts } from "@/store/ports";
import { toast } from "@/store/toast";
import { STATUS_WORD } from "@/ui/Lamp";
import { Kbd } from "@/ui/Kbd";
import { gsap, reducedMotion } from "@/lib/motion";
import { cx } from "@/lib/cx";

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  mono?: boolean;
  run: () => void;
}

const GO: [View, string, string?][] = [
  ["ports", "Ports", "Ctrl 1"],
  ["profiles", "Profiles", "Ctrl 2"],
  ["rules", "Rules", "Ctrl 3"],
  ["activity", "Activity", "Ctrl 4"],
  ["settings", "Settings", "Ctrl 5"],
  ["guide", "Guide"],
  ["about", "About"],
];

export function Palette() {
  const open = useNav((s) => s.paletteOpen);
  const setOpen = useNav((s) => s.setPalette);
  const { setView, select, setAddPort } = useNav();
  const settings = useSettings((s) => s.settings);
  const replace = useSettings((s) => s.replace);
  const update = useSettings((s) => s.update);
  const entries = usePorts((s) => s.entries);
  const paused = usePorts((s) => s.paused);
  const setPaused = usePorts((s) => s.setPaused);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setQ("");
      setActive(0);
      el.showModal();
      input.current?.focus();
      if (!reducedMotion()) gsap.fromTo(el, { y: -8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.2, ease: "power3.out", clearProps: "transform,opacity,visibility" });
    } else if (!open && el.open) el.close();
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    if (!settings) return [];
    const profile = activeProfile(settings);
    const out: Command[] = [];
    for (const e of entries) {
      const name = e.holders[0]?.process_name;
      out.push({
        id: `port-${e.port}`,
        group: "Ports",
        mono: true,
        label: `:${e.port}`,
        hint: name ? `${name}, ${STATUS_WORD[e.status]}` : STATUS_WORD[e.status],
        run: () => {
          setView("ports");
          select(e.port);
        },
      });
    }
    out.push({ id: "add", group: "Actions", label: "Add a port", hint: "N", run: () => (setView("ports"), setAddPort(true)) });
    out.push({ id: "pause", group: "Actions", label: paused ? "Resume watching" : "Pause watching", run: () => void setPaused(!paused) });
    if (profile) {
      const fix = (enabled: boolean, ask: boolean) => async () => {
        try {
          replace(await api.setAutoFix(profile.id, enabled, ask));
        } catch (e) {
          toast.error("Auto-Fix not changed", errorText(e));
        }
      };
      out.push({ id: "fix-off", group: "Actions", label: `Watch only in ${profile.name}`, run: fix(false, true) });
      out.push({ id: "fix-ask", group: "Actions", label: `Ask first in ${profile.name}`, run: fix(true, true) });
      out.push({ id: "fix-auto", group: "Actions", label: `Auto-Fix in ${profile.name}`, run: fix(true, false) });
    }
    for (const p of settings.profiles) {
      if (p.id === settings.active_profile) continue;
      out.push({
        id: `profile-${p.id}`,
        group: "Profiles",
        label: `Use profile ${p.name}`,
        hint: `${p.ports.length} ports`,
        run: async () => {
          try {
            replace(await api.setActiveProfile(p.id));
          } catch (e) {
            toast.error("Profile not switched", errorText(e));
          }
        },
      });
    }
    for (const [v, label, hint] of GO) out.push({ id: `go-${v}`, group: "Go to", label, hint, run: () => setView(v) });
    for (const t of ["system", "dark", "light"] as Settings["theme"][]) {
      if (t !== settings.theme) out.push({ id: `theme-${t}`, group: "Appearance", label: `Theme: ${t[0].toUpperCase()}${t.slice(1)}`, run: () => void update({ ...settings, theme: t }) });
    }
    return out;
  }, [settings, entries, paused]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return commands.filter((c) => c.group !== "Ports" || entries.length <= 6);
    return commands.filter((c) => words.every((w) => `${c.label} ${c.hint ?? ""} ${c.group}`.toLowerCase().includes(w)));
  }, [q, commands]);

  useEffect(() => setActive(0), [q]);

  const run = (c?: Command) => {
    if (!c) return;
    setOpen(false);
    c.run();
  };

  let lastGroup = "";
  return (
    <dialog
      ref={ref}
      aria-label="Search ports and commands"
      onCancel={(e) => {
        e.preventDefault();
        setOpen(false);
      }}
      onMouseDown={(e) => e.target === ref.current && setOpen(false)}
      className="mx-auto mt-[12vh] w-[560px] max-w-[calc(100vw-32px)] overflow-hidden rounded-lg bg-panel p-0 text-fg shadow-dialog"
    >
      {open && (
        <div
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(shown.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              run(shown[active]);
            }
          }}
        >
          <label className="flex h-12 items-center gap-3 border-b border-line-1 px-4">
            <Search className="size-4 text-fg-3" aria-hidden />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Type a port, a command or a profile"
              aria-label="Search"
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-list"
              aria-activedescendant={shown[active] ? `cmd-${shown[active].id}` : undefined}
              className="flex-1 bg-transparent text-15 outline-none"
            />
            <Kbd>Esc</Kbd>
          </label>
          <ul id="palette-list" role="listbox" className="max-h-[360px] overflow-y-auto p-1.5">
            {shown.length === 0 && <li className="px-3 py-6 text-13 text-fg-3">Nothing matches {q}.</li>}
            {shown.map((c, i) => {
              const head = c.group !== lastGroup ? c.group : null;
              lastGroup = c.group;
              return (
                <li key={c.id} role="presentation">
                  {head && <p className="px-2.5 pb-1 pt-2.5 text-12 font-[600] text-fg-3">{head}</p>}
                  <div
                    id={`cmd-${c.id}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(c)}
                    className={cx("flex h-9 items-center gap-3 rounded-sm px-2.5 text-13", i === active ? "bg-hover text-fg" : "text-fg-2")}
                  >
                    <span className={cx("min-w-0 flex-1 truncate", c.mono && "mono")}>{c.label}</span>
                    {c.hint && (c.hint.startsWith("Ctrl") || c.hint === "N" ? <Kbd>{c.hint}</Kbd> : <span className="truncate text-12 text-fg-3">{c.hint}</span>)}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </dialog>
  );
}
