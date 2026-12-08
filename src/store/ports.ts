import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { api, ConflictEvent, PortEntry, PortStatusEvent } from "@/lib/api";

interface PortsStore {
  entries: PortEntry[];
  loaded: boolean;
  scannedAt: string | null;
  paused: boolean;
  pending: ConflictEvent[];
  pulling: Record<string, boolean>;
  dismiss: (port: number, pid: number) => void;
  setPulling: (port: number, pid: number, on: boolean) => void;
  refresh: () => Promise<void>;
  setPaused: (paused: boolean) => Promise<void>;
  start: () => Promise<() => void>;
}

const key = (port: number, pid: number) => `${port}:${pid}`;

export const usePorts = create<PortsStore>((set, get) => ({
  entries: [],
  loaded: false,
  scannedAt: null,
  paused: false,
  pending: [],
  pulling: {},

  dismiss: (port, pid) => set((s) => ({ pending: s.pending.filter((c) => key(c.port, c.pid) !== key(port, pid)) })),

  setPulling: (port, pid, on) =>
    set((s) => {
      const pulling = { ...s.pulling };
      if (on) pulling[key(port, pid)] = true;
      else delete pulling[key(port, pid)];
      return { pulling };
    }),

  refresh: async () => {
    try {
      const ev = await api.getWatchedPorts();
      set({ entries: ev.entries, scannedAt: ev.scanned_at, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  setPaused: async (paused) => {
    if (paused) await api.pauseMonitor();
    else await api.resumeMonitor();
    set({ paused });
  },

  start: async () => {
    const offs = await Promise.all([
      listen<PortStatusEvent>("port-status-changed", (e) => {
        const live = new Set(
          e.payload.entries.flatMap((x) => x.holders.filter((h) => h.status === "conflict").map((h) => key(x.port, h.pid)))
        );
        set((s) => ({
          entries: e.payload.entries,
          scannedAt: e.payload.scanned_at,
          loaded: true,
          pending: s.pending.filter((c) => live.has(key(c.port, c.pid))),
        }));
      }),
      listen<ConflictEvent>("conflict-needs-confirmation", (e) =>
        set((s) =>
          s.pending.some((c) => key(c.port, c.pid) === key(e.payload.port, e.payload.pid))
            ? {}
            : { pending: [...s.pending, e.payload] }
        )
      ),
      listen<ConflictEvent>("conflict-auto-fixed", (e) =>
        set((s) => ({ pending: s.pending.filter((c) => key(c.port, c.pid) !== key(e.payload.port, e.payload.pid)) }))
      ),
      listen<boolean>("monitor-paused", (e) => set({ paused: e.payload })),
      listen("settings-changed", () => {
        void get().refresh();
      }),
    ]);
    api.isMonitorPaused().then((paused) => set({ paused })).catch(() => {});
    await get().refresh();
    return () => offs.forEach((off) => off());
  },
}));
