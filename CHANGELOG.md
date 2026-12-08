# Changelog

## 1.2.1

Safer stopping, your own dev server is no longer treated as the problem, and a new look built around a patch bay.

- Your own dev server is left alone. Give a port your project folder or the process name, and a process started there counts as yours: it is never reported, never stopped and does not count as a conflict. Before, anything on a watched port that was not whitelisted was a conflict, so Auto-Fix could stop your own server on every scan.
- Stopping is careful now. On Linux and macOS a process is asked to close first and only forced after about a second and a half. PID 0 and 1, ZPortGuard itself and the program that started it, kernel threads and system and desktop services (systemd, sshd, Xorg, launchd, svchost, explorer, the Docker daemon and more) are never stopped. Databases and other users' processes are left alone unless you allow them in Settings, Safety. This applies to Auto-Fix, the Pull button and the command line alike.
- Pull stops the exact process you saw. If another process has taken the port in the meantime, nothing is stopped and you are told. Whitelisted processes cannot be stopped by hand or from the command line either.
- One notification and one log entry when a conflict starts. Before, both came again on every scan, every two seconds by default.
- A port you remove is really gone. Before, it stayed in its profiles, so it was still watched and could still be stopped by Auto-Fix.
- A port you add is watched right away, also on the Default profile every new install starts with. Before, it was added to the list but not watched.
- The activity log is saved again, Launch at login works and the tray quick view gets live data. They were missing permissions. Startup events are logged too, the first scan now waits for the window.
- Closing the window keeps ZPortGuard running in the tray, and it can be opened again from the tray. Before, closing it removed the window for good and the activity log stopped.
- Rules match the way the Guide says: names ignore case and a missing .exe, patterns are anchored, and a path rule compares the full program path, with * allowed. Before, a path rule like /usr matched almost everything. Blacklist rules that would match every process are refused. The badge on each port now comes from the same matching the backend uses.
- The tray no longer undoes changes from the main window when you switch Auto-Fix there.
- Only listening TCP sockets count, so a connection that merely uses the port is no longer a conflict. Every process on a port is shown, and a port held by a process ZPortGuard cannot read shows as hidden instead of free.
- Times in the activity list are the real event times, and the Activity page counts the stored events.
- Scanning reads details only for processes on your watched ports instead of every process on the system.
- New look: one window with the ports as jacks, a cable to the process holding each one, and a detail pane with the PID, folder, program, the reason for its state and its recent history. Dark and light themes, a custom title bar, Ctrl K to search ports and commands, N to add a port, and Undo after removing a port, a profile or a rule.
- A new app icon: a Z laid out as one patch cable, plugged into a jack at each end. The same mark is in the title bar and the tray.
- Each profile now has one of three modes: Watch only, Ask first or Auto-Fix. In Ask first a blacklisted process is stopped without the card.
- Deleting a profile keeps its ports in your list instead of removing the ones only it used.
- The debug suite only exists in development builds and runs in a temporary profile, so it can no longer stop processes on your real ports or delete your rules.
- The command line: `zportguard watch` now also adds the port to the active profile so it is really watched, `zportguard kill` uses the same safety checks, and `zportguard help` explains each command.
- Version 1.2.1.

## 1.2.0

See the [1.2.0 release](https://github.com/TheHolyOneZ/ZPortGuard/releases/tag/v1.2.0).
