import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { api, errorText, Settings } from "@/lib/api";
import { toast } from "./toast";

interface SettingsStore {
  settings: Settings | null;
  error: string | null;
  load: () => Promise<void>;
  update: (settings: Settings) => Promise<boolean>;
  replace: (settings: Settings) => void;
  start: () => Promise<() => void>;
}

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: null,
  error: null,

  load: async () => {
    try {
      set({ settings: await api.getSettings(), error: null });
    } catch (e) {
      set({ error: errorText(e) });
    }
  },

  update: async (next) => {
    const prev = get().settings;
    set({ settings: next });
    try {
      await api.updateSettings(next);
      return true;
    } catch (e) {
      set({ settings: prev });
      toast.error("Not saved", errorText(e));
      return false;
    }
  },

  replace: (settings) => set({ settings }),

  start: async () => {
    const un = await listen<Settings>("settings-changed", (e) => set({ settings: e.payload }));
    if (!get().settings) await get().load();
    return un;
  },
}));
