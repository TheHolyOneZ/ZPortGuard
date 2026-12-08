import { getCurrentWindow } from "@tauri-apps/api/window";
import { cx } from "@/lib/cx";

const base = "t-colors flex h-full w-[42px] items-center justify-center text-fg-3 hover:bg-hover hover:text-fg";

export function WindowButtons({ closeLabel = "Close to the tray. Watching goes on." }: { closeLabel?: string }) {
  const win = getCurrentWindow();
  return (
    <div className="flex h-full shrink-0" data-tauri-drag-region="false">
      <button type="button" aria-label="Minimise" title="Minimise" className={base} onClick={() => void win.minimize()}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M1 5.5h8" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      <button type="button" aria-label="Maximise" title="Maximise" className={base} onClick={() => void win.toggleMaximize()}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <rect x="1.1" y="1.1" width="7.8" height="7.8" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      <button
        type="button"
        aria-label={closeLabel}
        title={closeLabel}
        className={cx(base, "hover:bg-danger hover:text-white")}
        onClick={() => void win.hide()}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
