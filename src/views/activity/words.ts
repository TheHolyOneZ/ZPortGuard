import { LogAction } from "@/lib/api";

export const ACTION_WORD: Record<LogAction, string> = {
  conflict_detected: "took the port",
  auto_killed: "was pulled by Auto-Fix",
  user_killed: "was pulled by you",
  dismissed: "was left alone",
  user_ignored: "was left alone",
  refused: "was protected and kept running",
};

export const ACTION_SHORT: Record<LogAction, string> = {
  conflict_detected: "took it",
  auto_killed: "Auto-Fix pulled",
  user_killed: "you pulled",
  dismissed: "left alone",
  user_ignored: "left alone",
  refused: "protected",
};

export const ACTION_TONE: Record<LogAction, string> = {
  conflict_detected: "text-lamp-text",
  auto_killed: "text-owned-text",
  user_killed: "text-owned-text",
  dismissed: "text-fg-3",
  user_ignored: "text-fg-3",
  refused: "text-allowed",
};
