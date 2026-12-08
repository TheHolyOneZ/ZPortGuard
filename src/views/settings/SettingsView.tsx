import { disable, enable } from "@tauri-apps/plugin-autostart";
import { errorText, Settings, Theme } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toast";
import { Switch } from "@/ui/Switch";
import { Segmented } from "@/ui/Segmented";
import { Group, Page, Row } from "../Page";

export function SettingsView() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  if (!settings) return null;
  const set = (patch: Partial<Settings>) => update({ ...settings, ...patch });

  return (
    <Page title="Settings" lead="These apply to every profile. Auto-Fix and rules are set per profile.">
      <Group title="Startup">
        <Row label="Launch at login" note="ZPortGuard starts with your session and sits in the tray.">
          <Switch
            label="Launch at login"
            checked={settings.autolaunch}
            onChange={async (on) => {
              try {
                if (on) await enable();
                else await disable();
                await set({ autolaunch: on });
              } catch (e) {
                toast.error("Launch at login not changed", errorText(e));
              }
            }}
          />
        </Row>
        <Row label="Start in the tray" note="The window stays hidden when the app starts. Open it from the tray icon.">
          <Switch label="Start in the tray" checked={settings.start_minimized} onChange={(on) => void set({ start_minimized: on })} />
        </Row>
      </Group>

      <Group title="Watching">
        <Row label="Check ports every" note="Shorter notices a taken port sooner and uses a little more CPU. Takes effect right away.">
          <Segmented
            size="sm"
            label="Check ports every"
            value={settings.polling_interval_ms}
            onChange={(v) => void set({ polling_interval_ms: v })}
            options={[
              { value: 500, label: "0.5 s" },
              { value: 1000, label: "1 s" },
              { value: 2000, label: "2 s" },
              { value: 5000, label: "5 s" },
            ]}
          />
        </Row>
      </Group>

      <Group
        title="Safety"
        note="System and desktop services, ZPortGuard itself and the program that started it are never pulled. These two switches open up the rest."
      >
        <Row label="Pull other users' processes" note="Off: anything run by another user or by root is left alone, even on the blacklist. Pulling it also needs the rights to do so.">
          <Switch label="Pull other users' processes" checked={settings.kill_other_users} onChange={(on) => void set({ kill_other_users: on })} />
        </Row>
        <Row label="Pull databases" note="Off: postgres, mysqld, mongod, redis-server and similar are left alone, so a stray click cannot cost you data.">
          <Switch label="Pull databases" checked={settings.kill_databases} onChange={(on) => void set({ kill_databases: on })} />
        </Row>
      </Group>

      <Group title="Appearance">
        <Row label="Theme" note="System follows your desktop's light or dark setting.">
          <Segmented
            size="sm"
            label="Theme"
            value={settings.theme}
            onChange={(v: Theme) => void set({ theme: v })}
            options={[
              { value: "system", label: "System" },
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
          />
        </Row>
      </Group>
    </Page>
  );
}
