import { ReactNode } from "react";
import { Kbd } from "@/ui/Kbd";
import { Lamp } from "@/ui/Lamp";
import { PortStatus } from "@/lib/api";
import { Page } from "../Page";

function H({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-8 text-15 font-[650] first:mt-0">{children}</h2>;
}

function P({ children }: { children: ReactNode }) {
  return <p className="mb-2 max-w-[66ch] text-13 text-fg-2">{children}</p>;
}

function Code({ children }: { children: ReactNode }) {
  return <code className="mono rounded-xs bg-sunken px-1 py-px text-fg shadow-ring">{children}</code>;
}

const WORDS: [PortStatus, string, string][] = [
  ["clear", "free", "Nothing listens on the port."],
  ["owned", "yours", "The process runs from the port's project folder or has the name you set for it."],
  ["whitelisted", "allowed", "A whitelist rule in this profile matches it."],
  ["conflict", "taken", "Something else holds the port. This is what Pull and Auto-Fix act on."],
  ["hidden", "hidden", "A socket is open, but its process cannot be read. Usually another user or the system."],
];

const KEYS: [string, string][] = [
  ["Ctrl K", "Search ports and commands"],
  ["N", "Add a port"],
  ["Up, Down", "Move through the ports list"],
  ["Ctrl 1 to 5", "Ports, Profiles, Rules, Activity, Settings"],
  ["Esc", "Close a dialog or the quick view"],
];

export function GuideView() {
  return (
    <Page title="Guide" lead="How ZPortGuard decides what a port's state is, and what it will and will not stop.">
      <H>Reading the ports list</H>
      <P>
        Each watched port is a jack. The lamp and the word on the right say its state, the cable leads to the process that
        holds it, with its PID and the folder it was started in.
      </P>
      <dl className="mb-2 divide-y divide-line-1 border-y border-line-1">
        {WORDS.map(([status, word, text]) => (
          <div key={word} className="flex items-baseline gap-3 py-2.5">
            <dt className="flex w-24 shrink-0 items-center gap-2 text-13 font-[600]">
              <Lamp status={status} className="translate-y-[-1px]" />
              {word}
            </dt>
            <dd className="text-13 text-fg-2">{text}</dd>
          </div>
        ))}
      </dl>

      <H>Yours or taken</H>
      <P>
        Open a port and fill in <b className="font-[600] text-fg">Whose port is this</b>. A process whose working folder or
        program sits inside your project folder, like <Code>~/code/shop</Code>, counts as yours. So does a process with the
        name you enter, like <Code>vite</Code>. Yours is never reported, never pulled and never counted as a conflict. Without
        either field, every process on the port counts as taken.
      </P>

      <H>Pulling a process</H>
      <P>
        Pull stops the process holding the port. On Linux and macOS it first asks the process to close and gives it about a
        second and a half, then forces it. On Windows it is ended directly. The PID you saw is checked again first: if a different process has taken the port in the meantime,
        nothing is stopped and you are told.
      </P>

      <H>Auto-Fix</H>
      <P>
        Each profile has one of three modes. <b className="font-[600] text-fg">Watch only</b> reports a taken port and
        nothing else. <b className="font-[600] text-fg">Ask first</b> shows a card in the corner for each new conflict.{" "}
        <b className="font-[600] text-fg">Auto-Fix</b> pulls the process without asking. In Ask first, a blacklisted process
        is pulled without the card. You get one notification and one log entry when a conflict starts, not one every scan.
      </P>

      <H>Rules</H>
      <P>
        Rules belong to the active profile. <b className="font-[600] text-fg">Name</b> matches the process name in any case,
        and <Code>node</Code> also matches <Code>node.exe</Code>. <b className="font-[600] text-fg">Pattern</b> uses{" "}
        <Code>*</Code> for anything and <Code>?</Code> for one character, from the start of the name: <Code>python*</Code>{" "}
        matches <Code>python3.11</Code> but not <Code>my-python</Code>. <b className="font-[600] text-fg">Path</b> compares the
        full program path, with <Code>*</Code> allowed, so <Code>/usr/bin/python*</Code> works and <Code>/usr</Code> alone
        matches nothing. A rule can be limited to one port. Blacklist rules that would match every process, like{" "}
        <Code>*</Code> or <Code>/</Code>, are refused.
      </P>

      <H>What is never pulled</H>
      <P>
        PID 0 and 1, ZPortGuard itself and the program that started it, kernel threads, and system and desktop services such
        as systemd, sshd, Xorg, launchd, svchost, explorer and the Docker daemon. Databases and other users' processes are
        left alone too, until you allow them in Settings, Safety. The rows show a lock with the reason instead of Pull.
      </P>

      <H>Profiles</H>
      <P>
        A profile is a set of ports with its own Auto-Fix mode and rules. Switch profiles from the title bar or the tray. New
        ports go into the profile in use.
      </P>

      <H>The window and the tray</H>
      <P>
        Closing the window keeps ZPortGuard watching in the tray. Quit it from the tray menu. A left click on the tray icon
        opens the quick view where the desktop supports it. On Linux use Quick view in the tray menu.
      </P>

      <H>Keyboard</H>
      <dl className="mb-2 divide-y divide-line-1 border-y border-line-1">
        {KEYS.map(([k, v]) => (
          <div key={k} className="flex items-center gap-3 py-2">
            <dt className="w-28 shrink-0">
              <Kbd>{k}</Kbd>
            </dt>
            <dd className="text-13 text-fg-2">{v}</dd>
          </div>
        ))}
      </dl>

      <H>Command line</H>
      <P>
        <Code>zportguard status</Code> lists every listening port with its process. <Code>zportguard kill 3000</Code> stops
        what holds port 3000 with the same safety checks and whitelist as the app. <Code>zportguard watch 4000</Code> adds a
        port to your list and to the profile in use.
      </P>
    </Page>
  );
}
