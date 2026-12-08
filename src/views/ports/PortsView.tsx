import { useEffect, useMemo, useRef } from "react";
import { Pause, Play, Plus } from "lucide-react";
import { activeProfile, api, errorText } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { usePorts } from "@/store/ports";
import { useNav } from "@/store/nav";
import { toast } from "@/store/toast";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { Empty, Skeleton } from "@/ui/Empty";
import { clock, plural } from "@/lib/format";
import { JackRow } from "./JackRow";
import { PortDetail } from "./PortDetail";

type FixMode = "off" | "ask" | "auto";

export function PortsView() {
  const settings = useSettings((s) => s.settings);
  const replace = useSettings((s) => s.replace);
  const { entries, loaded, paused, scannedAt, pulling, setPaused } = usePorts();
  const selected = useNav((s) => s.selectedPort);
  const select = useNav((s) => s.select);
  const setAddPort = useNav((s) => s.setAddPort);
  const list = useRef<HTMLDivElement>(null);
  const profile = activeProfile(settings);

  const sorted = useMemo(() => {
    const order = { conflict: 0, hidden: 1, whitelisted: 2, owned: 3, clear: 4 };
    return [...entries].sort((a, b) => order[a.status] - order[b.status] || a.port - b.port);
  }, [entries]);

  const current = sorted.find((e) => e.port === selected) ?? sorted[0];

  useEffect(() => {
    if (current && current.port !== selected) select(current.port);
  }, [current?.port]);

  const counts = useMemo(() => {
    const c = { conflict: 0, owned: 0, whitelisted: 0, clear: 0, hidden: 0 };
    for (const e of entries) c[e.status]++;
    return c;
  }, [entries]);

  if (!settings || !loaded) {
    return (
      <div className="flex flex-col gap-2 p-6" aria-busy="true" aria-label="Loading ports">
        <Skeleton className="mb-4 h-7 w-40" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  }

  const mode: FixMode = !profile?.auto_fix.enabled ? "off" : profile.auto_fix.require_confirmation ? "ask" : "auto";
  const setMode = async (m: FixMode) => {
    if (!profile) return;
    try {
      replace(await api.setAutoFix(profile.id, m !== "off", m === "off" ? undefined : m === "ask"));
    } catch (e) {
      toast.error("Auto-Fix not changed", errorText(e));
    }
  };

  const summary = [
    counts.conflict && `${counts.conflict} taken`,
    counts.hidden && `${counts.hidden} hidden`,
    counts.owned && `${counts.owned} yours`,
    counts.whitelisted && `${counts.whitelisted} allowed`,
    counts.clear && `${counts.clear} free`,
  ]
    .filter(Boolean)
    .join(", ");

  const move = (delta: number) => {
    if (!sorted.length) return;
    const i = Math.max(0, sorted.findIndex((e) => e.port === current?.port));
    const next = sorted[Math.min(sorted.length - 1, Math.max(0, i + delta))];
    select(next.port);
    document.querySelector(`[data-jack="${next.port}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="flex h-full min-w-0">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h1 className="display text-22">Ports</h1>
            <p className="num mt-1 text-12 text-fg-3">
              {entries.length ? `${summary} in ${profile?.name}.` : `No ports in ${profile?.name}.`}
              {scannedAt && !paused && entries.length > 0 && ` Checked ${clock(scannedAt)}.`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Segmented
              size="sm"
              label="Auto-Fix"
              value={mode}
              onChange={(m) => void setMode(m)}
              options={[
                { value: "off", label: "Watch only", hint: "Nothing is pulled without you" },
                { value: "ask", label: "Ask first", hint: "Auto-Fix asks before it pulls" },
                { value: "auto", label: "Auto-Fix", hint: "Taken ports are freed without asking" },
              ]}
            />
            <Button size="sm" variant="secondary" icon={paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />} onClick={() => void setPaused(!paused)}>
              {paused ? "Resume" : "Pause"}
            </Button>
            {entries.length > 0 && (
              <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} kbd="N" onClick={() => setAddPort(true)}>
                Add port
              </Button>
            )}
          </div>
        </header>

        {paused && (
          <div className="mx-6 mb-3 flex items-center justify-between gap-3 rounded-md bg-sunken px-3 py-2 shadow-ring">
            <p className="text-12 text-fg-2">
              Watching is paused. This list is from {scannedAt ? clock(scannedAt) : "the last scan"} and nothing is pulled.
            </p>
            <Button size="xs" variant="quiet" onClick={() => void setPaused(false)}>
              Resume
            </Button>
          </div>
        )}

        {entries.length === 0 ? (
          <Empty
            className="px-6"
            title={`${profile?.name ?? "This profile"} watches no ports yet`}
            action={
              <Button variant="primary" icon={<Plus className="size-3.5" />} kbd="N" onClick={() => setAddPort(true)}>
                Add a port
              </Button>
            }
          >
            Add the ports your dev servers use, like 3000 or 5173. ZPortGuard shows who holds each one and can free it for you.
          </Empty>
        ) : (
          <div
            ref={list}
            role="listbox"
            tabIndex={0}
            aria-label="Watched ports"
            aria-activedescendant={current ? `jack-${current.port}` : undefined}
            className="@container min-h-0 flex-1 overflow-y-auto px-3 pb-4"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                move(1);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                move(-1);
              } else if (e.key === "Home") {
                e.preventDefault();
                move(-sorted.length);
              } else if (e.key === "End") {
                e.preventDefault();
                move(sorted.length);
              }
            }}
          >
            <div className="flex flex-col gap-0.5">
              {sorted.map((entry) => (
                <JackRow
                  key={entry.port}
                  id={`jack-${entry.port}`}
                  entry={entry}
                  config={settings.ports.find((p) => p.port === entry.port)}
                  selected={entry.port === current?.port}
                  pulling={entry.holders.some((h) => pulling[`${entry.port}:${h.pid}`])}
                  onSelect={() => select(entry.port)}
                />
              ))}
            </div>
            <p className="px-3 pt-4 text-12 text-fg-4">{plural(entries.length, "port")} on the board. Arrow keys move, N adds a port.</p>
          </div>
        )}
      </section>
      {current && <PortDetail key={current.port} entry={current} />}
    </div>
  );
}
