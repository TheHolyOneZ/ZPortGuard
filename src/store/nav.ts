import { create } from "zustand";

export type View = "ports" | "profiles" | "rules" | "activity" | "settings" | "guide" | "about" | "debug";

export const VIEWS: View[] = ["ports", "profiles", "rules", "activity", "settings", "guide", "about", "debug"];

interface NavStore {
  view: View;
  selectedPort: number | null;
  paletteOpen: boolean;
  addPortOpen: boolean;
  setView: (view: View) => void;
  select: (port: number | null) => void;
  setPalette: (open: boolean) => void;
  setAddPort: (open: boolean) => void;
}

export const useNav = create<NavStore>((set) => ({
  view: "ports",
  selectedPort: null,
  paletteOpen: false,
  addPortOpen: false,
  setView: (view) => set({ view }),
  select: (selectedPort) => set({ selectedPort }),
  setPalette: (paletteOpen) => set({ paletteOpen }),
  setAddPort: (addPortOpen) => set({ addPortOpen }),
}));
