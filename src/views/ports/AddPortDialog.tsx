import { useEffect, useState } from "react";
import { Folder } from "lucide-react";
import { Dialog } from "@/ui/Dialog";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Segmented } from "@/ui/Segmented";
import { activeProfile, api, errorText, PortProtocol } from "@/lib/api";
import { parsePortInput } from "@/lib/parsePortInput";
import { useSettings } from "@/store/settings";
import { useNav } from "@/store/nav";
import { toast } from "@/store/toast";

export function AddPortDialog() {
  const open = useNav((s) => s.addPortOpen);
  const setOpen = useNav((s) => s.setAddPort);
  const select = useNav((s) => s.select);
  const settings = useSettings((s) => s.settings);
  const replace = useSettings((s) => s.replace);
  const [ports, setPorts] = useState("");
  const [label, setLabel] = useState("");
  const [folder, setFolder] = useState("");
  const [protocol, setProtocol] = useState<PortProtocol>("tcp");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const profile = activeProfile(settings);

  useEffect(() => {
    if (open) {
      setPorts("");
      setLabel("");
      setFolder("");
      setProtocol("tcp");
      setError("");
    }
  }, [open]);

  let parsed: number[] = [];
  try {
    parsed = ports.trim() ? parsePortInput(ports) : [];
  } catch {
    parsed = [];
  }
  const single = parsed.length <= 1;

  const submit = async () => {
    let list: number[];
    try {
      list = parsePortInput(ports);
    } catch (e) {
      setError(errorText(e));
      return;
    }
    const already = list.filter((p) => profile?.ports.includes(p));
    if (already.length === list.length) {
      setError(`${already.map((p) => `:${p}`).join(", ")} ${already.length === 1 ? "is" : "are"} already watched in ${profile?.name}.`);
      return;
    }
    setBusy(true);
    try {
      let next = settings!;
      for (const p of list) next = await api.addPort(p, single ? label : undefined, protocol);
      if (folder.trim()) {
        next = {
          ...next,
          ports: next.ports.map((c) => (list.includes(c.port) && !c.project_path ? { ...c, project_path: folder.trim() } : c)),
        };
        await api.updateSettings(next);
      }
      replace(next);
      select(list[0]);
      setOpen(false);
      toast.done(list.length === 1 ? `Watching port ${list[0]}` : `Watching ${list.length} more ports`, `Added to ${profile?.name}.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Add a port"
      description={`It is watched in ${profile?.name ?? "the active profile"} from the next scan.`}
      footer={
        <>
          <Button variant="quiet" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={submit} disabled={!ports.trim()}>
            {parsed.length > 1 ? `Add ${parsed.length} ports` : "Add port"}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-12 font-[600] text-fg-2">Port</span>
          <Field
            autoFocus
            mono
            value={ports}
            invalid={!!error}
            placeholder="3000, 5173 or 8000-8010"
            onChange={(e) => {
              setPorts(e.target.value);
              setError("");
            }}
          />
          {error ? <span className="text-12 text-danger-text">{error}</span> : <span className="text-12 text-fg-3">A list or a range of up to 100 ports works too.</span>}
        </label>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-12 font-[600] text-fg-2">Label</span>
            <Field value={label} disabled={!single} placeholder={single ? "Shop frontend" : "Only for a single port"} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-12 font-[600] text-fg-2">Protocol</span>
            <Segmented label="Protocol" value={protocol} onChange={setProtocol} options={[{ value: "tcp", label: "TCP" }, { value: "udp", label: "UDP" }, { value: "both", label: "Both" }]} />
          </div>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-12 font-[600] text-fg-2">Your project folder</span>
          <Field icon={<Folder />} mono value={folder} placeholder="~/code/shop" onChange={(e) => setFolder(e.target.value)} />
          <span className="text-12 text-fg-3">Processes started inside it count as yours and are never pulled. You can set this later.</span>
        </label>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
