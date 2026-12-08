import { ReactNode, useEffect, useState } from "react";
import { Folder, Lock, Terminal } from "lucide-react";
import { activeProfile, Holder, PortConfig, PortEntry, PortProtocol, Settings } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { useLog } from "@/store/log";
import { usePorts } from "@/store/ports";
import { useNav } from "@/store/nav";
import { toast } from "@/store/toast";
import { Field } from "@/ui/Field";
import { Segmented } from "@/ui/Segmented";
import { Switch } from "@/ui/Switch";
import { Button, Spinner } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { STATUS_TEXT, STATUS_WORD } from "@/ui/Lamp";
import { ago, clock, shortPath } from "@/lib/format";
import { cx } from "@/lib/cx";
import { ACTION_WORD } from "@/views/activity/words";
import { usePullDialog } from "./pull";

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-line-1 px-5 py-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-12 font-[650] text-fg-2">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function why(h: Holder, config: PortConfig | undefined): string {
  if (h.status === "owned") {
    if (config?.expected_process && h.process_name?.toLowerCase().replace(/\.exe$/, "") === config.expected_process.toLowerCase().replace(/\.exe$/, ""))
      return `Yours: its name matches ${config.expected_process}.`;
    return `Yours: it runs from ${shortPath(config?.project_path) || "your project folder"}.`;
  }
  if (h.status === "whitelisted") return `Allowed by the whitelist rule ${h.rule?.process_name}.`;
  if (h.rule?.list === "blacklist") return `On the blacklist (${h.rule.process_name}). Ask first and Auto-Fix pull it without asking.`;
  if (!config?.project_path && !config?.expected_process) return "Taken. Set your project folder below so ZPortGuard can tell your own server apart.";
  return "Taken: it does not run from your project folder.";
}

function HolderBlock({ port, h, config }: { port: number; h: Holder; config?: PortConfig }) {
  const ask = usePullDialog((s) => s.ask);
  const pulling = usePorts((s) => !!s.pulling[`${port}:${h.pid}`]);
  return (
    <div className="rounded-md bg-sunken p-3 shadow-ring" data-plug={h.pid}>
      <div className="flex items-baseline gap-2">
        <span className="truncate text-13 font-[650]">{h.process_name ?? "unknown"}</span>
        <span className="mono text-12 text-fg-3">PID {h.pid}</span>
        <span className="mono ml-auto text-11 text-fg-3">{h.protocol.toUpperCase()}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-12">
        <dt className="text-fg-3">Started in</dt>
        <dd className="mono truncate text-fg-2" title={h.process_cwd ?? undefined}>
          {shortPath(h.process_cwd) || "unknown"}
        </dd>
        <dt className="text-fg-3">Program</dt>
        <dd className="mono truncate text-fg-2" title={h.process_path ?? undefined}>
          {shortPath(h.process_path) || "unknown"}
        </dd>
      </dl>
      <p className={cx("mt-2 text-12", h.status === "conflict" ? "text-lamp-text" : h.status === "owned" ? "text-owned-text" : "text-allowed")}>
        {why(h, config)}
      </p>
      {h.status === "conflict" &&
        (h.guard ? (
          <p className="mt-2 flex items-start gap-1.5 text-12 text-fg-2">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-fg-3" aria-hidden />
            Never pulled, because {h.guard}.
          </p>
        ) : (
          <div className="mt-2.5 flex justify-end">
            {pulling ? (
              <span className="flex h-7 items-center gap-1.5 text-12 text-fg-3">
                <Spinner /> Pulling
              </span>
            ) : (
              <Button size="sm" variant="danger" onClick={() => ask({ port, holder: h })}>
                Pull PID {h.pid}
              </Button>
            )}
          </div>
        ))}
    </div>
  );
}

function TextSetting({
  value,
  onSave,
  placeholder,
  icon,
  mono,
  label,
}: {
  value: string | null;
  onSave: (v: string | null) => void;
  placeholder: string;
  icon?: ReactNode;
  mono?: boolean;
  label: string;
}) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const commit = () => {
    const v = draft.trim() || null;
    if (v !== (value ?? null)) onSave(v);
  };
  return (
    <Field
      aria-label={label}
      size="sm"
      icon={icon}
      mono={mono}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setDraft(value ?? "");
      }}
    />
  );
}

export function PortDetail({ entry }: { entry: PortEntry }) {
  const settings = useSettings((s) => s.settings)!;
  const update = useSettings((s) => s.update);
  const rows = useLog((s) => s.rows);
  const select = useNav((s) => s.select);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const config = settings.ports.find((p) => p.port === entry.port);
  const profile = activeProfile(settings)!;
  const history = rows.filter((r) => r.port === entry.port).slice(0, 6);

  const patchPort = (patch: Partial<PortConfig>) =>
    update({ ...settings, ports: settings.ports.map((p) => (p.port === entry.port ? { ...p, ...patch } : p)) });

  const remove = async () => {
    const before: Settings = settings;
    const next: Settings = {
      ...settings,
      ports: settings.ports.filter((p) => p.port !== entry.port),
      profiles: settings.profiles.map((p) => ({ ...p, ports: p.ports.filter((x) => x !== entry.port) })),
    };
    setConfirmRemove(false);
    if (await update(next)) {
      select(null);
      toast.done(`Stopped watching port ${entry.port}`, "Running processes were not touched.", {
        label: "Undo",
        run: () => {
          void update(before).then((ok) => ok && select(entry.port));
        },
      });
    }
  };

  return (
    <aside aria-label={`Port ${entry.port}`} className="flex h-full w-[var(--detail-w)] shrink-0 flex-col overflow-y-auto border-l border-line-1">
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-baseline gap-3">
          <h2 className="mono text-30 font-[500] text-fg">:{entry.port}</h2>
          <span className={cx("text-13 font-[600] narrow", STATUS_TEXT[entry.status])}>{STATUS_WORD[entry.status]}</span>
        </div>
        <p className="mt-1 text-12 text-fg-3">
          {config?.label || config?.project_name || "No label"}
          {", watched in "}
          {profile.name}
        </p>
      </div>

      <Section title={entry.holders.length > 1 ? `On this port (${entry.holders.length})` : "On this port"}>
        {entry.holders.length ? (
          <div className="flex flex-col gap-2">
            {entry.holders.map((h) => (
              <HolderBlock key={h.pid} port={entry.port} h={h} config={config} />
            ))}
          </div>
        ) : entry.status === "hidden" ? (
          <p className="text-12 text-fg-2">
            Something is listening, but its process cannot be read. It most likely belongs to another user or the system, so
            it is never pulled.
          </p>
        ) : (
          <p className="text-12 text-fg-2">Nothing is listening on {entry.port} right now.</p>
        )}
      </Section>

      <Section title="Whose port is this">
        <div className="flex flex-col gap-2">
          <TextSetting
            label="Project folder"
            icon={<Folder />}
            mono
            value={config?.project_path ?? null}
            placeholder="~/code/shop"
            onSave={(v) => void patchPort({ project_path: v })}
          />
          <TextSetting
            label="Process name"
            icon={<Terminal />}
            mono
            value={config?.expected_process ?? null}
            placeholder="Process name, like vite"
            onSave={(v) => void patchPort({ expected_process: v })}
          />
          <p className="text-12 text-fg-3">A process started in this folder, or with this name, counts as yours. It is never pulled and never notified.</p>
        </div>
      </Section>

      <Section title="Port">
        <div className="flex flex-col gap-3">
          <TextSetting label="Label" value={config?.label ?? null} placeholder="Label, like Shop frontend" onSave={(v) => void patchPort({ label: v })} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-12 text-fg-2">Protocol</span>
            <Segmented
              size="sm"
              label="Protocol"
              value={config?.protocol ?? "tcp"}
              onChange={(v: PortProtocol) => void patchPort({ protocol: v })}
              options={[
                { value: "tcp", label: "TCP" },
                { value: "udp", label: "UDP" },
                { value: "both", label: "Both" },
              ]}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-12 text-fg-2">Watched in {profile.name}</span>
            <Switch
              size="sm"
              label={`Watched in ${profile.name}`}
              checked={profile.ports.includes(entry.port)}
              onChange={(on) =>
                void update({
                  ...settings,
                  profiles: settings.profiles.map((p) =>
                    p.id === profile.id ? { ...p, ports: on ? [...new Set([...p.ports, entry.port])] : p.ports.filter((x) => x !== entry.port) } : p
                  ),
                })
              }
            />
          </div>
        </div>
      </Section>

      <Section title="Recent">
        {history.length ? (
          <ol className="flex flex-col gap-1.5">
            {history.map((r) => (
              <li key={r.id} className="flex items-baseline gap-2 text-12">
                <span className="num w-[64px] shrink-0 whitespace-nowrap text-fg-3" title={ago(r.ts)}>
                  {clock(r.ts)}
                </span>
                <span className="truncate text-fg-2">
                  {r.process_name ?? "unknown"} {ACTION_WORD[r.action]}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-12 text-fg-3">Nothing has happened on this port yet.</p>
        )}
      </Section>

      <div className="mt-auto border-t border-line-1 px-3 py-3">
        <Button variant="danger" size="sm" onClick={() => setConfirmRemove(true)}>
          Stop watching this port
        </Button>
      </div>

      <Dialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={`Stop watching port ${entry.port}?`}
        description="It is removed from every profile. Whatever runs on it keeps running."
        footer={
          <>
            <Button variant="quiet" onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
            <Button variant="danger" autoFocus onClick={remove}>
              Stop watching
            </Button>
          </>
        }
      />
    </aside>
  );
}
