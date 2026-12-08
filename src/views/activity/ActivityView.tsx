import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useLog, LogRow } from "@/store/log";
import { toast } from "@/store/toast";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Segmented } from "@/ui/Segmented";
import { Dialog } from "@/ui/Dialog";
import { Empty, Skeleton } from "@/ui/Empty";
import { ago, clock, plural, shortPath } from "@/lib/format";
import { cx } from "@/lib/cx";
import { ACTION_SHORT, ACTION_TONE } from "./words";

type Filter = "all" | "taken" | "pulled" | "left";

const FILTER: Record<Filter, (r: LogRow) => boolean> = {
  all: () => true,
  taken: (r) => r.action === "conflict_detected",
  pulled: (r) => r.action === "auto_killed" || r.action === "user_killed",
  left: (r) => r.action === "dismissed" || r.action === "user_ignored" || r.action === "refused",
};

export function ActivityView() {
  const { rows, loaded, failed, clear } = useLog();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 15000);
    return () => clearInterval(id);
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) => FILTER[filter](r) && (!needle || String(r.port).includes(needle) || (r.process_name ?? "").toLowerCase().includes(needle))
    );
  }, [rows, filter, q]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-end justify-between gap-3 px-6 pb-4 pt-5">
        <div>
          <h1 className="display text-22">Activity</h1>
          <p className="num mt-1 text-12 text-fg-3">{plural(rows.length, "event")} kept on this computer, newest first.</p>
        </div>
        <Button size="sm" variant="danger" disabled={!rows.length} onClick={() => setConfirm(true)}>
          Clear activity
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2 px-6 pb-3">
        <Field aria-label="Search activity" icon={<Search />} size="sm" wrapClassName="w-[240px]" value={q} placeholder="Port or process" onChange={(e) => setQ(e.target.value)} />
        <Segmented
          size="sm"
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "taken", label: "Taken" },
            { value: "pulled", label: "Pulled" },
            { value: "left", label: "Left alone" },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {!loaded ? (
          <div className="flex flex-col gap-1.5 px-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : failed ? (
          <Empty title="The activity log could not be opened">The database file may be locked by another copy of ZPortGuard. Restart the app to try again.</Empty>
        ) : rows.length === 0 ? (
          <Empty title="Nothing has happened yet">When a process takes one of your ports, or something is pulled, it shows up here and stays after a restart.</Empty>
        ) : shown.length === 0 ? (
          <Empty
            title="No events match"
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQ("");
                  setFilter("all");
                }}
              >
                Show everything
              </Button>
            }
          >
            Nothing matches {q ? <span className="mono">{q}</span> : "this filter"}.
          </Empty>
        ) : (
          <table className="w-full table-fixed border-separate border-spacing-0 text-13">
            <thead className="sticky top-0 z-10 bg-panel text-left text-12 text-fg-3">
              <tr>
                <th className="w-[88px] py-2 pl-3 font-[550]">Time</th>
                <th className="w-[72px] py-2 font-[550]">Port</th>
                <th className="py-2 font-[550]">Process</th>
                <th className="w-[84px] py-2 font-[550]">PID</th>
                <th className="w-[124px] py-2 pr-3 font-[550]">What happened</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="t-colors hover:bg-hover">
                  <td className="num border-t border-line-1 py-2 pl-3 text-12 text-fg-3" title={ago(r.ts)}>
                    {clock(r.ts)}
                  </td>
                  <td className="mono border-t border-line-1 py-2 text-fg-2">:{r.port}</td>
                  <td className="truncate border-t border-line-1 py-2 pr-3" title={r.process_path ?? undefined}>
                    {r.process_name ?? <span className="text-fg-3">unknown</span>}
                    {r.process_path && <span className="mono ml-2 text-11 text-fg-3">{shortPath(r.process_path)}</span>}
                  </td>
                  <td className="mono border-t border-line-1 py-2 text-12 text-fg-3">{r.pid ?? ""}</td>
                  <td className={cx("border-t border-line-1 py-2 pr-3 text-12 font-[550] narrow", ACTION_TONE[r.action])}>{ACTION_SHORT[r.action]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Clear the activity log?"
        description={`All ${plural(rows.length, "event")} are deleted from this computer. This cannot be undone. Your ports and rules stay.`}
        footer={
          <>
            <Button variant="quiet" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              autoFocus
              onClick={async () => {
                setConfirm(false);
                if (await clear()) toast.done("Activity cleared");
                else toast.error("Activity not cleared", "The database could not be written.");
              }}
            >
              Clear activity
            </Button>
          </>
        }
      />
    </div>
  );
}
