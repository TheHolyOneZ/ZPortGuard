import { invoke } from "@tauri-apps/api/core";

export type PortProtocol = "tcp" | "udp" | "both";
export type MatchType = "exact" | "glob" | "path";
export type Theme = "system" | "dark" | "light";
export type LogAction =
  | "auto_killed"
  | "user_killed"
  | "user_ignored"
  | "dismissed"
  | "conflict_detected"
  | "refused";
export type PortStatus = "clear" | "owned" | "whitelisted" | "conflict" | "hidden";
export type HolderStatus = "owned" | "whitelisted" | "conflict";

export interface MatchedRule {
  list: "whitelist" | "blacklist";
  index: number;
  process_name: string;
  match_type: MatchType;
  port: number | null;
}

export interface Holder {
  pid: number;
  process_name: string | null;
  process_path: string | null;
  process_cwd: string | null;
  protocol: "tcp" | "udp";
  status: HolderStatus;
  rule: MatchedRule | null;
  guard: string | null;
}

export interface PortEntry {
  port: number;
  pid: number | null;
  process_name: string | null;
  process_path: string | null;
  process_cwd: string | null;
  state: "clear" | "in_use" | "unknown";
  protocol: "tcp" | "udp";
  status: PortStatus;
  holders: Holder[];
}

export interface PortConfig {
  port: number;
  label: string | null;
  project_name: string | null;
  project_path: string | null;
  protocol: PortProtocol;
  expected_process: string | null;
}

export interface AutoFixSettings {
  enabled: boolean;
  require_confirmation: boolean;
}

export interface RuleEntry {
  process_name: string;
  port: number | null;
  note: string | null;
  match_type: MatchType;
}

export interface Profile {
  id: string;
  name: string;
  ports: number[];
  auto_fix: AutoFixSettings;
  whitelist: RuleEntry[];
  blacklist: RuleEntry[];
}

export interface Settings {
  schema_version: number;
  ports: PortConfig[];
  profiles: Profile[];
  active_profile: string;
  polling_interval_ms: number;
  autolaunch: boolean;
  start_minimized: boolean;
  kill_other_users: boolean;
  kill_databases: boolean;
  theme: Theme;
}

export interface PortStatusEvent {
  entries: PortEntry[];
  has_conflict: boolean;
  scanned_at: string;
}

export interface ConflictEvent {
  port: number;
  pid: number;
  process_name: string;
  process_path: string | null;
  process_cwd: string | null;
  auto_fixed: boolean;
  protocol: string;
  ts: string;
}

export interface FrontendLogEvent {
  ts: string;
  port: number;
  pid: number | null;
  process_name: string | null;
  process_path: string | null;
  action: LogAction;
  protocol: "tcp" | "udp";
}

export function errorText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}

export function activeProfile(settings: Settings | null): Profile | null {
  if (!settings) return null;
  return settings.profiles.find((p) => p.id === settings.active_profile) ?? settings.profiles[0] ?? null;
}

export function matchesEverything(rule: Pick<RuleEntry, "process_name" | "match_type">): boolean {
  const pattern = rule.process_name.trim();
  if (!pattern) return true;
  if (rule.match_type === "exact") return false;
  if (rule.match_type === "glob") return /^[*?]+$/.test(pattern);
  const rest = /^[a-z]:/i.test(pattern) ? pattern.slice(2) : pattern;
  return /^[*?/\\.]*$/.test(rest);
}

export const api = {
  getPortStatus: (ports: number[]) => invoke<PortEntry[]>("get_port_status", { ports }),
  getWatchedPorts: () => invoke<PortStatusEvent>("get_watched_ports"),
  killPort: (port: number, pid: number) => invoke<string>("kill_port", { port, pid }),
  getSettings: () => invoke<Settings>("get_settings"),
  updateSettings: (settings: Settings) => invoke<void>("update_settings", { settings }),
  addPort: (port: number, label?: string, protocol?: PortProtocol) =>
    invoke<Settings>("add_port", { port, label: label ?? null, protocol: protocol ?? null }),
  removePort: (port: number) => invoke<Settings>("remove_port", { port }),
  setActiveProfile: (profileId: string) => invoke<Settings>("set_active_profile", { profileId }),
  setAutoFix: (profileId: string, enabled: boolean, requireConfirmation?: boolean) =>
    invoke<Settings>("set_auto_fix", {
      profileId,
      enabled,
      requireConfirmation: requireConfirmation ?? null,
    }),
  getActivePorts: () => invoke<number[]>("get_active_ports"),
  updatePortProject: (port: number, projectName: string | null, projectPath: string | null) =>
    invoke<Settings>("update_port_project", { port, projectName, projectPath }),
  updatePortProtocol: (port: number, protocol: PortProtocol) =>
    invoke<Settings>("update_port_protocol", { port, protocol }),
  scanAllActivePorts: () => invoke<PortEntry[]>("scan_all_active_ports"),
  pauseMonitor: () => invoke<void>("pause_monitor"),
  resumeMonitor: () => invoke<void>("resume_monitor"),
  isMonitorPaused: () => invoke<boolean>("is_monitor_paused"),
  openMain: (view?: string) => invoke<void>("open_main", { view: view ?? null }),
  logUserDismissed: (port: number, pid: number, protocol: string, processName?: string) =>
    invoke<void>("log_user_dismissed", { port, pid, protocol, processName: processName ?? null }),
  debugEmitLogEvent: () => invoke<void>("debug_emit_log_event"),
  debugSpawnPortHolder: (port: number, protocol?: string) =>
    invoke<number>("debug_spawn_port_holder", { port, protocol: protocol ?? null }),
};
