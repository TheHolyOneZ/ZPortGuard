import { useState } from "react";
import { api, ConflictEvent } from "@/lib/api";
import { usePorts } from "@/store/ports";
import { Button } from "@/ui/Button";
import { shortPath } from "@/lib/format";
import { pull } from "./pull";

function Card({ c }: { c: ConflictEvent }) {
  const dismiss = usePorts((s) => s.dismiss);
  const [busy, setBusy] = useState(false);
  return (
    <div
      role="alertdialog"
      aria-label={`Pull ${c.process_name} off port ${c.port}?`}
      className="pointer-events-auto w-[340px] rounded-md bg-raised p-3.5 shadow-pop"
      style={{ animation: "toast-in var(--dur-3) var(--ease-settle)" }}
    >
      <div className="flex items-start gap-2.5">
        <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-lamp shadow-[0_0_0_3px_var(--lamp-soft)]" />
        <div className="min-w-0">
          <p className="text-13 font-[600]">
            Pull {c.process_name} off port <span className="mono">{c.port}</span>?
          </p>
          <p className="mt-0.5 text-12 text-fg-2">
            PID <span className="mono">{c.pid}</span>
            {c.process_cwd ? (
              <>
                , started in <span className="mono">{shortPath(c.process_cwd)}</span>
              </>
            ) : null}
            . This profile is set to Ask first.
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-1.5">
        <Button
          size="sm"
          variant="quiet"
          disabled={busy}
          onClick={() => {
            api.logUserDismissed(c.port, c.pid, c.protocol, c.process_name).catch(() => {});
            dismiss(c.port, c.pid);
          }}
        >
          Leave it
        </Button>
        <Button
          size="sm"
          variant="danger"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await pull({
              port: c.port,
              holder: {
                pid: c.pid,
                process_name: c.process_name,
                process_path: c.process_path,
                process_cwd: c.process_cwd,
                protocol: c.protocol === "udp" ? "udp" : "tcp",
              },
            });
            setBusy(false);
            if (ok) dismiss(c.port, c.pid);
          }}
        >
          Pull PID {c.pid}
        </Button>
      </div>
    </div>
  );
}

export function ConfirmQueue() {
  const pending = usePorts((s) => s.pending);
  if (!pending.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[55] flex flex-col items-end gap-2">
      {pending.slice(0, 3).map((c) => (
        <Card key={`${c.port}:${c.pid}`} c={c} />
      ))}
      {pending.length > 3 && <p className="pointer-events-auto rounded-sm bg-raised px-2 py-1 text-12 text-fg-2 shadow-pop">{pending.length - 3} more waiting</p>}
    </div>
  );
}
