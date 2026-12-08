<p align="center">
  <img src="public/icon.png" alt="ZPortGuard" width="96" height="96">
</p>

<h1 align="center">ZPortGuard</h1>

<p align="center">
  See which process holds each of your dev ports, and free a port safely when the wrong one is sitting on it.
</p>

<p align="center">
  Linux, Windows and macOS &nbsp;|&nbsp; GPL-3.0 &nbsp;|&nbsp; no server, no telemetry
</p>

<p align="center">
  <a href="https://zsync.eu/zportguard">Website</a> &nbsp;·&nbsp;
  <a href="#what-it-is">What it is</a> &nbsp;·&nbsp;
  <a href="#a-look-around">Screenshots</a> &nbsp;·&nbsp;
  <a href="#what-it-does">Features</a> &nbsp;·&nbsp;
  <a href="#install">Install</a> &nbsp;·&nbsp;
  <a href="#command-line">Command line</a> &nbsp;·&nbsp;
  <a href="#building-it-yourself">Build it yourself</a>
</p>

<p align="center">
  <img src="screenshots/ports-dark.png" alt="The ports board: each watched port as a jack with a cable to the process holding it, and a detail pane for the selected port" width="920">
</p>

## What it is

`EADDRINUSE` again, and somewhere an old dev server, a test runner or someone else's container is sitting on the port you need. ZPortGuard sits in your tray and watches the ports you give it. Each one is shown as a jack on a board, with a cable to the process holding it: its name, its PID and the folder it was started in.

Tell it where your project lives, and your own dev server counts as **yours**. It is never reported and never stopped. Anything else on the port is **taken**. Depending on the profile, ZPortGuard only shows you, asks first, or frees the port on its own.

Stopping a process is done carefully. On Linux and macOS it is asked to close and only forced after about a second and a half. The PID you saw is checked again right before, so a different process that took the port in the meantime is never hit. System and desktop services, ZPortGuard itself, databases and other users' processes are never stopped. The last two can be allowed in Settings.

Everything runs on your computer. There is no account, no server and nothing is sent anywhere.

## A look around

<table>
  <tr>
    <td width="50%"><img src="screenshots/pull.png" alt="The dialog that asks before a process is pulled off a port" width="100%"></td>
    <td width="50%"><img src="screenshots/ask-first.png" alt="A card in the corner asking whether to pull a process" width="100%"></td>
  </tr>
  <tr>
    <td valign="top"><b>Pull, with the facts first.</b> The dialog names the process, its PID, the folder it runs in and the program, before anything is stopped.</td>
    <td valign="top"><b>Ask first.</b> When a profile is set to Ask first, a card appears once per conflict. Leave it, or pull it.</td>
  </tr>
  <tr>
    <td><img src="screenshots/rules.png" alt="The whitelist and blacklist of the active profile" width="100%"></td>
    <td><img src="screenshots/activity.png" alt="The activity log with taken, pulled and protected events" width="100%"></td>
  </tr>
  <tr>
    <td valign="top"><b>Rules per profile.</b> Match by name, by pattern like <code>python*</code> or by the full program path, on any port or one port.</td>
    <td valign="top"><b>Activity.</b> Every conflict, pull and refusal, stored on your computer and kept across restarts.</td>
  </tr>
  <tr>
    <td><img src="screenshots/profiles.png" alt="Profiles, each with its own ports and mode" width="100%"></td>
    <td><img src="screenshots/palette.png" alt="The command palette opened with Ctrl K" width="100%"></td>
  </tr>
  <tr>
    <td valign="top"><b>Profiles.</b> One per project or client, each with its own ports, mode and rules. Switch from the title bar or the tray.</td>
    <td valign="top"><b>Ctrl K.</b> Jump to a port, switch a profile, pause watching or change the mode without leaving the keyboard.</td>
  </tr>
  <tr>
    <td><img src="screenshots/ports-light.png" alt="The ports board in the light theme" width="100%"></td>
    <td><img src="screenshots/settings.png" alt="Settings with startup, scan interval, safety and theme" width="100%"></td>
  </tr>
  <tr>
    <td valign="top"><b>Light or dark.</b> Or follow your desktop.</td>
    <td valign="top"><b>Settings.</b> Launch at login, how often to check, the two safety switches and the theme.</td>
  </tr>
</table>

<p align="center">
  <img src="screenshots/tray.png" alt="The tray quick view with every watched port and the mode switch" width="300">
  <br>
  <sub>The tray quick view: every watched port at a glance, and the mode for the active profile.</sub>
</p>

## What it does

| | |
|---|---|
| **Yours or taken** | Per port, a project folder or a process name decides what is yours. Without one, every holder counts as taken |
| **Three modes per profile** | Watch only, Ask first (a card asks before anything is stopped) or Auto-Fix (frees the port without asking) |
| **Careful stopping** | Asks the process to close, then forces it (on Windows it is ended directly). Never stops PID 0 or 1, ZPortGuard or the program that started it, kernel threads, or system and desktop services. Databases and other users' processes only when you allow it |
| **The right PID** | A pull is refused if a different process holds the port by the time you confirm |
| **Profiles** | Each profile has its own ports, mode and rules |
| **Whitelist and blacklist** | By process name (any case), by pattern or by full program path, optionally on one port. Blacklist rules that would match every process are refused |
| **One alert per conflict** | One notification and one log entry when a conflict starts, not one every scan |
| **Activity log** | Taken, pulled, left alone and protected events in SQLite on your computer |
| **TCP, UDP or both** | Per port. TCP counts listening sockets only. A port held by a process ZPortGuard cannot read shows as hidden |
| **Tray** | Closing the window keeps watching. The quick view opens with a left click where the desktop supports it, or from Quick view in the tray menu |
| **Keyboard** | Ctrl K searches ports and commands, N adds a port, Ctrl 1 to 5 switch pages |

## Install

Installers for every platform are on [zsync.eu/zportguard](https://zsync.eu/zportguard) and on the [releases page](https://github.com/TheHolyOneZ/ZPortGuard/releases).

| OS | File | Notes |
|---|---|---|
| **Linux** | `.AppImage` | Runs anywhere after `chmod +x` |
| **Linux** | `.deb` | Debian, Ubuntu, Mint |
| **Linux** | `.rpm` | Fedora, RHEL, openSUSE |
| **macOS** | `.dmg (aarch64)` | Apple silicon |
| **macOS** | `.dmg (x64)` | Intel Macs |
| **Windows** | `.exe` | Setup |
| **Windows** | `.msi` | For managed installs |

The builds are not signed, so each system warns the first time. Each release lists a SHA-256 checksum for every file.

> [!IMPORTANT]
> Seeing which process holds a port works as a normal user and needs no extra capabilities. ZPortGuard only stops processes that run as your own user. Processes of other users or of root are left alone unless you turn on **Pull other users' processes** in Settings, and even then the system only allows it if ZPortGuard itself has the rights, for example when it runs as root or as Administrator.

## Command line

The same program works from a terminal:

| Command | What it does |
|---|---|
| `zportguard status` | Lists every listening TCP port and bound UDP port, with PID, process and path |
| `zportguard kill 3000` | Stops what holds port 3000, with the same safety checks and the active profile's whitelist |
| `zportguard watch 4000` | Adds port 4000 to the port list and to the active profile |

A running app picks up a port added with `watch` on its next check.

## Building it yourself

You need [Rust](https://rustup.rs/) (stable), [Node.js](https://nodejs.org/) 18 or newer, [pnpm](https://pnpm.io/) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```bash
pnpm install
pnpm tauri dev
```

```bash
cd src-tauri && cargo test
```

```bash
pnpm tauri build
```

The last one writes a `.deb` and an `.rpm` to `src-tauri/target/release/bundle/`. Add `--bundles appimage` for an AppImage. The published installers for every platform come from the release workflow on GitHub.

Built with [Tauri 2](https://v2.tauri.app/), React 19, TypeScript, Tailwind CSS 4, Zustand and GSAP on the front, Rust with netstat2 and sysinfo underneath, and SQLite for the activity log. Port scanning and stopping happen in Rust without calling `lsof`, `ss` or `netstat`.

## Creator

<table>
<tr>
<td width="80" align="center">
<img src="https://github.com/theholyonez.png" width="64" style="border-radius:50%" alt="TheHolyOneZ" />
</td>
<td>

**TheHolyOneZ**

[GitHub](https://github.com/theholyonez) &nbsp;·&nbsp; [zsync.eu](https://zsync.eu)

</td>
</tr>
</table>

## License

GPL-3.0. See [`LICENSE`](LICENSE).
