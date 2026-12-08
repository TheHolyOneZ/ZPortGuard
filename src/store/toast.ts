import { create } from "zustand";

export type ToastTone = "done" | "error" | "note";

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; run: () => void };
}

interface ToastStore {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  push: (t) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.action ? 6000 : 3800);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const toast = {
  done: (title: string, description?: string, action?: Toast["action"]) =>
    useToasts.getState().push({ tone: "done", title, description, action }),
  error: (title: string, description?: string) => useToasts.getState().push({ tone: "error", title, description }),
  note: (title: string, description?: string) => useToasts.getState().push({ tone: "note", title, description }),
};
