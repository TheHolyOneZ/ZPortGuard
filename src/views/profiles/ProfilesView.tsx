import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { api, errorText, Profile } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { useNav } from "@/store/nav";
import { toast } from "@/store/toast";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Segmented } from "@/ui/Segmented";
import { Dialog } from "@/ui/Dialog";
import { Page } from "../Page";
import { plural, profileId } from "@/lib/format";
import { cx } from "@/lib/cx";

type FixMode = "off" | "ask" | "auto";

function ProfileBlock({ profile }: { profile: Profile }) {
  const settings = useSettings((s) => s.settings)!;
  const update = useSettings((s) => s.update);
  const replace = useSettings((s) => s.replace);
  const setView = useNav((s) => s.setView);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const active = settings.active_profile === profile.id;
  const mode: FixMode = !profile.auto_fix.enabled ? "off" : profile.auto_fix.require_confirmation ? "ask" : "auto";

  const patch = (p: Partial<Profile>) =>
    update({ ...settings, profiles: settings.profiles.map((x) => (x.id === profile.id ? { ...x, ...p } : x)) });

  const activate = async () => {
    try {
      replace(await api.setActiveProfile(profile.id));
      toast.done(`Using ${profile.name}`, profile.ports.length ? `Watching ${plural(profile.ports.length, "port")}.` : "It has no ports yet.");
    } catch (e) {
      toast.error("Profile not switched", errorText(e));
    }
  };

  const remove = async () => {
    const before = settings;
    const rest = settings.profiles.filter((p) => p.id !== profile.id);
    setConfirmDelete(false);
    const ok = await update({ ...settings, profiles: rest, active_profile: active ? rest[0].id : settings.active_profile });
    if (ok) toast.done(`Deleted ${profile.name}`, "Its ports stay in your other profiles.", { label: "Undo", run: () => void update(before) });
  };

  return (
    <article className={cx("rounded-md p-4", active ? "bg-sunken shadow-[inset_0_0_0_1px_var(--accent-line)]" : "shadow-ring")}>
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="display text-17">{profile.name}</h2>
        {active ? (
          <span className="flex items-center gap-1 text-12 font-[600] text-accent-text">
            <Check className="size-3.5" aria-hidden /> In use
          </span>
        ) : (
          <Button size="xs" variant="secondary" onClick={activate}>
            Use this profile
          </Button>
        )}
        <span className="ml-auto text-12 text-fg-3">
          {plural(profile.whitelist.length, "whitelist rule")}, {plural(profile.blacklist.length, "blacklist rule")}
        </span>
      </header>

      <div className="mt-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-12 text-fg-2">When another process takes a port</span>
          <Segmented
            size="sm"
            label={`Auto-Fix for ${profile.name}`}
            value={mode}
            onChange={(m) => void patch({ auto_fix: { enabled: m !== "off", require_confirmation: m !== "auto" } })}
            options={[
              { value: "off", label: "Watch only" },
              { value: "ask", label: "Ask first" },
              { value: "auto", label: "Auto-Fix" },
            ]}
          />
        </div>
        <div>
          <span className="text-12 text-fg-2">Ports</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={`Ports in ${profile.name}`}>
            {settings.ports.length === 0 && <span className="text-12 text-fg-3">No ports yet. Add them on the Ports page.</span>}
            {settings.ports.map((p) => {
              const on = profile.ports.includes(p.port);
              return (
                <button
                  key={p.port}
                  type="button"
                  aria-pressed={on}
                  title={p.label ?? undefined}
                  onClick={() => void patch({ ports: on ? profile.ports.filter((x) => x !== p.port) : [...profile.ports, p.port] })}
                  className={cx(
                    "t-colors mono h-7 rounded-xs px-2 text-12",
                    on ? "bg-accent-soft text-accent-text shadow-[inset_0_0_0_1px_var(--accent-line)]" : "text-fg-3 shadow-ring hover:text-fg-2"
                  )}
                >
                  :{p.port}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <footer className="mt-4 flex items-center gap-2">
        <Button
          size="xs"
          variant="quiet"
          onClick={async () => {
            if (!active) await activate();
            setView("rules");
          }}
        >
          Edit rules
        </Button>
        {profile.id !== "default" && settings.profiles.length > 1 && (
          <Button size="xs" variant="danger" className="ml-auto" onClick={() => setConfirmDelete(true)}>
            Delete profile
          </Button>
        )}
      </footer>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete ${profile.name}?`}
        description="Its rules and Auto-Fix choice go with it. The ports stay in your list."
        footer={
          <>
            <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" autoFocus onClick={remove}>
              Delete profile
            </Button>
          </>
        }
      />
    </article>
  );
}

export function ProfilesView() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  if (!settings) return null;

  const create = async () => {
    const id = profileId(name);
    if (!id) return;
    if (settings.profiles.some((p) => p.id === id)) {
      setError(`There is already a profile called ${name.trim()}.`);
      return;
    }
    const ok = await update({
      ...settings,
      profiles: [...settings.profiles, { id, name: name.trim(), ports: [], auto_fix: { enabled: false, require_confirmation: true }, whitelist: [], blacklist: [] }],
    });
    if (ok) {
      setName("");
      toast.done(`Created ${name.trim()}`, "Pick its ports below.");
    }
  };

  return (
    <Page title="Profiles" lead="A profile is a set of ports with its own Auto-Fix choice and rules, so you can switch between projects in one click.">
      <form
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Field
          aria-label="New profile name"
          wrapClassName="flex-1"
          value={name}
          invalid={!!error}
          placeholder="New profile, like Client work"
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
        />
        <Button type="submit" variant="secondary" icon={<Plus className="size-3.5" />} disabled={!profileId(name)}>
          Create
        </Button>
      </form>
      {error && <p className="-mt-4 mb-4 text-12 text-danger-text">{error}</p>}
      <div className="flex flex-col gap-3">
        {settings.profiles.map((p) => (
          <ProfileBlock key={p.id} profile={p} />
        ))}
      </div>
    </Page>
  );
}
