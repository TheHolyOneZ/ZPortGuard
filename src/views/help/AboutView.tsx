import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Page } from "../Page";

const LINKS = [
  { label: "Website", url: "https://zsync.eu/zportguard", text: "zsync.eu/zportguard" },
  { label: "Source code", url: "https://github.com/TheHolyOneZ/ZPortGuard", text: "github.com/TheHolyOneZ/ZPortGuard" },
  { label: "Report a problem", url: "https://github.com/TheHolyOneZ/ZPortGuard/issues", text: "GitHub issues" },
  { label: "Made by", url: "https://github.com/theholyonez", text: "TheHolyOneZ" },
];

export function AboutView() {
  const [version, setVersion] = useState("");
  useEffect(() => {
    getVersion().then(setVersion).catch(() => setVersion(""));
  }, []);
  return (
    <Page title="About">
      <div className="flex items-center gap-4">
        <img src="/icon.png" alt="" width={56} height={56} className="size-14 rounded-md" />
        <div>
          <p className="display text-22">ZPortGuard</p>
          <p className="mono text-12 text-fg-3">{version ? `Version ${version}` : "Version unknown"}</p>
        </div>
      </div>
      <p className="mt-5 max-w-[60ch] text-13 text-fg-2">
        Watches the ports your dev servers use, shows which process holds each one, and frees a port when something else is
        sitting on it. It runs on your computer only and sends nothing anywhere.
      </p>
      <dl className="mt-6 divide-y divide-line-1 border-y border-line-1">
        {LINKS.map((l) => (
          <div key={l.url} className="flex items-center justify-between gap-4 py-3">
            <dt className="text-13 text-fg-2">{l.label}</dt>
            <dd>
              <button type="button" onClick={() => void openUrl(l.url)} className="t-colors mono rounded-xs px-1 text-12 text-accent-text hover:bg-accent-soft">
                {l.text}
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-12 text-fg-3">Free software under the GPL-3.0 licence.</p>
    </Page>
  );
}
