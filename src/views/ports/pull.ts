import { create } from "zustand";
import { api, errorText, Holder } from "@/lib/api";
import { usePorts } from "@/store/ports";
import { toast } from "@/store/toast";
import { gsap, reducedMotion } from "@/lib/motion";

export interface PullTarget {
  port: number;
  holder: Pick<Holder, "pid" | "process_name" | "process_path" | "process_cwd" | "protocol">;
}

interface PullStore {
  target: PullTarget | null;
  ask: (t: PullTarget) => void;
  close: () => void;
}

export const usePullDialog = create<PullStore>((set) => ({
  target: null,
  ask: (target) => set({ target }),
  close: () => set({ target: null }),
}));

function animateOut(port: number, pid: number): Promise<void> {
  const row = document.querySelector<HTMLElement>(`[data-jack="${port}"]`);
  if (!row || reducedMotion()) return Promise.resolve();
  const plug = row.querySelectorAll<HTMLElement>(`[data-plug="${pid}"], [data-plug-primary]`);
  const cable = row.querySelector<HTMLElement>("[data-cable]");
  const tip = row.querySelector<SVGElement>("[data-plug-tip]");
  return new Promise((resolve) => {
    const tl = gsap.timeline({ onComplete: () => resolve() });
    tl.to(plug, { x: 6, duration: 0.09, ease: "power2.in" })
      .to(plug, { x: 22, autoAlpha: 0, duration: 0.24, ease: "power3.out" })
      .to(cable, { scaleX: 0, transformOrigin: "0% 50%", duration: 0.24, ease: "power3.inOut" }, "<")
      .to(tip, { scale: 0.4, autoAlpha: 0, transformOrigin: "50% 50%", duration: 0.16, ease: "power2.in" }, "<0.08");
  });
}

export async function pull(target: PullTarget): Promise<boolean> {
  const { port, holder } = target;
  const name = holder.process_name ?? "the process";
  const ports = usePorts.getState();
  ports.setPulling(port, holder.pid, true);
  try {
    await api.killPort(port, holder.pid);
    await animateOut(port, holder.pid);
    toast.done(`Pulled ${name} off port ${port}`, `PID ${holder.pid} has stopped and the port is free.`);
    return true;
  } catch (e) {
    toast.error(`Port ${port} still taken`, errorText(e));
    return false;
  } finally {
    ports.setPulling(port, holder.pid, false);
    await ports.refresh();
  }
}
