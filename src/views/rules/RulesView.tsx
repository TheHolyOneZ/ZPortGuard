import { useState } from "react";
import { Plus, X } from "lucide-react";
import { activeProfile, MatchType, matchesEverything, RuleEntry } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toast";
import { Button, IconButton } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Segmented } from "@/ui/Segmented";
import { Page } from "../Page";

type List = "whitelist" | "blacklist";

const HINT: Record<MatchType, string> = {
  exact: "The process name, any case. node also matches node.exe.",
  glob: "* stands for anything, ? for one character. python* matches python3.11.",
  path: "The full program path. Use * for parts of it, like /usr/bin/python*.",
};

const PLACEHOLDER: Record<MatchType, string> = {
  exact: "node",
  glob: "python*",
  path: "/usr/bin/python*",
};

function RuleList({ list, title, note }: { list: List; title: string; note: string }) {
  const settings = useSettings((s) => s.settings)!;
  const update = useSettings((s) => s.update);
  const profile = activeProfile(settings)!;
  const [name, setName] = useState("");
  const [port, setPort] = useState("");
  const [type, setType] = useState<MatchType>("exact");
  const [error, setError] = useState("");
  const rules = profile[list];

  const save = (next: RuleEntry[]) =>
    update({ ...settings, profiles: settings.profiles.map((p) => (p.id === profile.id ? { ...p, [list]: next } : p)) });

  const add = async () => {
    const rule: RuleEntry = { process_name: name.trim(), port: port ? Number(port) : null, note: null, match_type: type };
    if (!rule.process_name) return;
    if (rule.port !== null && (!Number.isInteger(rule.port) || rule.port < 1 || rule.port > 65535)) {
      setError("The port has to be between 1 and 65535.");
      return;
    }
    if (list === "blacklist" && matchesEverything(rule)) {
      setError(`${rule.process_name} would match every process. Make it more specific.`);
      return;
    }
    if (await save([...rules, rule])) {
      setName("");
      setPort("");
    }
  };

  const remove = async (i: number) => {
    const removed = rules[i];
    if (await save(rules.filter((_, j) => j !== i))) {
      toast.done(`Removed ${removed.process_name}`, undefined, {
        label: "Undo",
        run: () => {
          const now = activeProfile(useSettings.getState().settings)![list];
          void save([...now.slice(0, i), removed, ...now.slice(i)]);
        },
      });
    }
  };

  return (
    <section className="mb-8">
      <h2 className="text-15 font-[650]">{title}</h2>
      <p className="mt-0.5 text-12 text-fg-3">{note}</p>
      <form
        className="mt-3 flex flex-wrap items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Field
          aria-label={`${title}: process`}
          mono
          wrapClassName="min-w-[180px] flex-1"
          value={name}
          invalid={!!error}
          placeholder={PLACEHOLDER[type]}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
        />
        <Segmented label="Match by" value={type} onChange={setType} options={[{ value: "exact", label: "Name" }, { value: "glob", label: "Pattern" }, { value: "path", label: "Path" }]} />
        <Field
          aria-label="Only on port"
          mono
          inputMode="numeric"
          wrapClassName="w-[112px]"
          value={port}
          placeholder="Any port"
          onChange={(e) => {
            setPort(e.target.value.replace(/[^0-9]/g, ""));
            setError("");
          }}
        />
        <Button type="submit" variant="secondary" icon={<Plus className="size-3.5" />} disabled={!name.trim()}>
          Add
        </Button>
      </form>
      <p className={error ? "mt-1.5 text-12 text-danger-text" : "mt-1.5 text-12 text-fg-3"}>{error || HINT[type]}</p>
      <ul className="mt-3 divide-y divide-line-1 border-y border-line-1">
        {rules.length === 0 && <li className="py-3 text-12 text-fg-3">No rules yet.</li>}
        {rules.map((r, i) => (
          <li key={`${r.process_name}-${r.port}-${i}`} className="flex h-10 items-center gap-3">
            <span className="mono min-w-0 flex-1 truncate text-13">{r.process_name}</span>
            <span className="w-16 text-12 text-fg-3">{r.match_type === "exact" ? "name" : r.match_type === "glob" ? "pattern" : "path"}</span>
            <span className="mono w-20 text-12 text-fg-3">{r.port ? `:${r.port}` : "any port"}</span>
            <IconButton label={`Remove ${r.process_name}`} size="sm" tone="danger" onClick={() => void remove(i)}>
              <X />
            </IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RulesView() {
  const settings = useSettings((s) => s.settings);
  const profile = activeProfile(settings);
  if (!settings || !profile) return null;
  return (
    <Page
      title="Rules"
      lead={
        <>
          Rules for <span className="font-[600] text-fg">{profile.name}</span>. A process that runs from a port's project folder is
          always yours and needs no rule.
        </>
      }
    >
      <RuleList list="whitelist" title="Whitelist" note="Never pulled, and never reported as taking a port." />
      <RuleList
        list="blacklist"
        title="Blacklist"
        note="Pulled without asking in Ask first and in Auto-Fix. With Watch only it is reported like any other process."
      />
      <p className="text-12 text-fg-3">
        Some processes are never pulled, whatever the rules say: system and desktop services, ZPortGuard itself, databases and
        other users' processes unless you allow them in Settings.
      </p>
    </Page>
  );
}
