import { useState } from "react";
import { Dialog } from "@/ui/Dialog";
import { Button } from "@/ui/Button";
import { isWindows, shortPath } from "@/lib/format";
import { pull, usePullDialog } from "./pull";

export function PullDialog() {
  const target = usePullDialog((s) => s.target);
  const close = usePullDialog((s) => s.close);
  const [busy, setBusy] = useState(false);
  const h = target?.holder;
  const name = h?.process_name ?? "this process";

  return (
    <Dialog
      open={!!target}
      onClose={() => !busy && close()}
      title={target ? `Pull ${name} off port ${target.port}?` : ""}
      description={
        h && (
          <>
            This stops {name} (PID <span className="mono">{h.pid}</span>).{" "}
            {isWindows
              ? "Windows ends it right away."
              : "It gets about a second and a half to close cleanly before it is forced."}{" "}
            Any work it has not saved is lost.
          </>
        )
      }
      footer={
        <>
          <Button variant="quiet" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            autoFocus
            onClick={async () => {
              if (!target) return;
              setBusy(true);
              close();
              await pull(target);
              setBusy(false);
            }}
          >
            Pull PID {h?.pid}
          </Button>
        </>
      }
    >
      {h && (
        <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5 rounded-md bg-sunken p-3 text-12 shadow-ring">
          <dt className="text-fg-3">Started in</dt>
          <dd className="mono truncate text-fg-2" title={h.process_cwd ?? undefined}>
            {shortPath(h.process_cwd) || "unknown"}
          </dd>
          <dt className="text-fg-3">Program</dt>
          <dd className="mono truncate text-fg-2" title={h.process_path ?? undefined}>
            {shortPath(h.process_path) || "unknown"}
          </dd>
          <dt className="text-fg-3">Socket</dt>
          <dd className="mono text-fg-2">
            {h.protocol.toUpperCase()} {target?.port}
          </dd>
        </dl>
      )}
    </Dialog>
  );
}
