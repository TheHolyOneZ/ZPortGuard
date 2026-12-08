import { Lock } from "lucide-react";
import { PortConfig, PortEntry } from "@/lib/api";
import { Lamp, STATUS_TEXT, STATUS_WORD } from "@/ui/Lamp";
import { Button, Spinner } from "@/ui/Button";
import { shortPath } from "@/lib/format";
import { cx } from "@/lib/cx";
import { usePullDialog } from "./pull";

const cableColor: Record<string, string> = {
  conflict: "var(--lamp)",
  owned: "var(--owned)",
  whitelisted: "var(--allowed)",
  hidden: "var(--fg-4)",
  clear: "transparent",
};

const HEX = "M11 1.6 19.1 6.3 19.1 15.7 11 20.4 2.9 15.7 2.9 6.3Z";

export function Socket({ status, selected }: { status: PortEntry["status"]; selected?: boolean }) {
  const held = status !== "clear";
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="shrink-0">
      <path d={HEX} fill="var(--sunken)" stroke={selected ? "var(--accent)" : "var(--line-3)"} strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="11" cy="11" r="4.4" fill="var(--ground)" stroke="var(--line-2)" />
      {held && <circle data-plug-tip cx="11" cy="11" r="3.3" fill={cableColor[status]} />}
    </svg>
  );
}

const PROTO_WORD: Record<string, string> = { udp: "UDP", both: "TCP and UDP" };

interface JackRowProps {
  entry: PortEntry;
  config?: PortConfig;
  selected: boolean;
  pulling: boolean;
  id: string;
  onSelect: () => void;
}

export function JackRow({ entry, config, selected, pulling, id, onSelect }: JackRowProps) {
  const ask = usePullDialog((s) => s.ask);
  const primary = entry.holders.find((h) => h.pid === entry.pid) ?? entry.holders[0];
  const more = entry.holders.length - 1;
  const label = config?.project_name || config?.label;
  const canPull = entry.status === "conflict" && primary && primary.status === "conflict" && !primary.guard;
  const guarded = entry.status === "conflict" && primary?.guard;

  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      data-jack={entry.port}
      onMouseDown={onSelect}
      className={cx(
        "jack t-colors group relative flex h-12 items-center gap-3 rounded-sm pl-3 pr-2 @max-[520px]:gap-2.5",
        selected ? "bg-raised shadow-ring" : "hover:bg-hover"
      )}
    >
      <Lamp status={entry.status} />
      <div className="flex w-[88px] shrink-0 flex-col @max-[520px]:w-[78px]">
        <span className="mono text-13 font-[550] text-fg">:{entry.port}</span>
        <span className="truncate text-11 text-fg-3" title={label ?? undefined}>
          {label || (config?.protocol ? PROTO_WORD[config.protocol] : undefined) || "\u00a0"}
        </span>
      </div>
      <Socket status={entry.status} selected={selected} />
      <span className="-ml-[15px] flex h-[22px] w-11 shrink-0 items-center @max-[520px]:w-8" aria-hidden>
        {entry.status !== "clear" && (
          <span
            data-cable
            className={cx("block h-[3px] w-full rounded-r-full", entry.status === "hidden" && "border-t-2 border-dashed border-fg-4 bg-transparent")}
            style={entry.status === "hidden" ? undefined : { background: cableColor[entry.status] }}
          />
        )}
      </span>
      <div className="jack-plug flex min-w-0 flex-1 flex-col" data-plug-primary>
        {primary ? (
          <>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-13 font-[600] text-fg">{primary.process_name ?? "unknown"}</span>
              <span className="mono shrink-0 text-12 text-fg-3">{primary.pid}</span>
              {more > 0 && <span className="shrink-0 text-12 text-fg-3">and {more} more</span>}
            </span>
            <span className="jack-cwd mono truncate text-11 text-fg-3" title={primary.process_cwd ?? undefined}>
              {shortPath(primary.process_cwd) || shortPath(primary.process_path) || " "}
            </span>
          </>
        ) : entry.status === "hidden" ? (
          <>
            <span className="truncate text-13 text-fg-2">Held by a process you cannot see</span>
            <span className="truncate text-11 text-fg-3">Probably another user or the system</span>
          </>
        ) : null}
      </div>
      <span className={cx("jack-word w-14 shrink-0 text-right @max-[520px]:hidden text-12 font-[550] narrow", STATUS_TEXT[entry.status])}>
        {STATUS_WORD[entry.status]}
      </span>
      <div className="flex w-[64px] shrink-0 justify-end">
        {pulling ? (
          <span className="flex h-6 items-center gap-1.5 px-2 text-12 text-fg-3">
            <Spinner /> Pulling
          </span>
        ) : canPull ? (
          <Button
            size="xs"
            variant="danger"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => ask({ port: entry.port, holder: primary })}
            aria-label={`Pull ${primary.process_name ?? "process"} PID ${primary.pid} off port ${entry.port}`}
          >
            Pull
          </Button>
        ) : guarded ? (
          <span className="flex size-6 items-center justify-center text-fg-3" title={`Protected: ${primary!.guard}`} aria-label={`Protected: ${primary!.guard}`}>
            <Lock className="size-3.5" aria-hidden />
          </span>
        ) : null}
      </div>
    </div>
  );
}
