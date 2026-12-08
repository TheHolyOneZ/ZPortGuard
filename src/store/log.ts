import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { FrontendLogEvent, LogAction } from "@/lib/api";
import { useSettings } from "./settings";

export interface LogRow {
  id: number;
  ts: string;
  port: number;
  pid: number | null;
  process_name: string | null;
  process_path: string | null;
  action: LogAction;
  protocol: "tcp" | "udp";
}

interface LogStore {
  rows: LogRow[];
  loaded: boolean;
  failed: boolean;
  start: () => Promise<() => void>;
  clear: () => Promise<boolean>;
}

let db: Promise<Database> | null = null;
let queue: Promise<void> = Promise.resolve();
const open = () => (db ??= Database.load("sqlite:zportguard.db"));

export const useLog = create<LogStore>((set) => ({
  rows: [],
  loaded: false,
  failed: false,

  start: async () => {
    try {
      const conn = await open();
      const rows = await conn.select<LogRow[]>(
        "SELECT id, ts, port, pid, process_name, process_path, action, protocol FROM events ORDER BY id DESC LIMIT $1",
        [1000]
      );
      set({ rows, loaded: true, failed: false });
    } catch (e) {
      console.error("activity log: load failed", e);
      set({ loaded: true, failed: true });
    }
    const off = await listen<FrontendLogEvent>("log-event", (event) => {
      queue = queue.then(() => insert(event.payload));
    });
    invoke("frontend_ready").catch(() => {});
    return off;
  },

  clear: async () => {
    try {
      const conn = await open();
      await conn.execute("DELETE FROM events");
      set({ rows: [] });
      return true;
    } catch {
      return false;
    }
  },
}));

async function insert(ev: FrontendLogEvent) {
  const profile = useSettings.getState().settings?.active_profile ?? null;
  try {
    const conn = await open();
    const res = await conn.execute(
      "INSERT INTO events (ts, port, pid, process_name, process_path, action, profile_id, protocol) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [ev.ts, ev.port, ev.pid ?? null, ev.process_name ?? null, ev.process_path ?? null, ev.action, profile, ev.protocol]
    );
    const row: LogRow = {
      id: Number(res.lastInsertId ?? Date.now()),
      ts: ev.ts,
      port: ev.port,
      pid: ev.pid ?? null,
      process_name: ev.process_name ?? null,
      process_path: ev.process_path ?? null,
      action: ev.action,
      protocol: ev.protocol,
    };
    useLog.setState((s) => ({ rows: [row, ...s.rows].slice(0, 1000) }));
  } catch (e) {
    console.error("activity log: insert failed", e);
  }
}
