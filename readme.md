# 🎺 Fahhh!

**Never silently stare at a broken terminal again.**

Fahhh plays the iconic fail sound the moment your code crashes — terminal errors, bad exit codes, Next.js compile failures. You'll hear it before you see it.

---

## How it works

Fahhh watches three things simultaneously:

**Terminal output** — scans every line for keywords like `error`, `failed`, `TypeError`, `ENOENT` and plays the sound instantly when one appears, across any terminal: PowerShell, Git Bash, CMD, or Node.

**Exit codes** — when any shell command exits with a non-zero code, that's a failure. Fahhh catches it and fires.

**Problems panel** — when your TypeScript compiler, ESLint, or Next.js dev server drops new errors into the Problems panel, the sound plays in real time. Crashes that repeat keep playing — one sound per error burst, not per line.

---

## Installation

Search **Fahhh** in the Extensions panel and install. That's it.

---

## Settings

Search `fahhh` in VS Code Settings (`Ctrl+,`):

| Setting | Default | Description |
|---|---|---|
| `fahhh.enabled` | `true` | Master on/off switch |
| `fahhh.volume` | `0.8` | Volume from 0.0 to 1.0 |
| `fahhh.cooldownMs` | `2000` | Minimum gap between sounds in ms — prevents spam during crash loops |
| `fahhh.watchTerminalExit` | `true` | Trigger on non-zero terminal exit codes |
| `fahhh.watchDiagnostics` | `true` | Trigger when new errors appear in the Problems panel |
| `fahhh.errorPatterns` | see below | Keywords to match in terminal output |

Default error patterns:
```
error · Error · ERROR · failed · Failed · FAILED
Exception · fatal · Fatal · npm ERR! · ENOENT · ✗ · ✘
```

---

## Commands

| Command | What it does |
|---|---|
| `Fahhh: Test Sound` | Plays the sound immediately to verify it's working |
| `Fahhh: Toggle On/Off` | Quick enable/disable without opening settings |

Access via `Ctrl+Shift+P` or click the **🎺 Fahhh** item in the status bar.

---

## Platform support

Works on Windows, macOS, and Linux out of the box — no additional software required.

| Platform | Audio method |
|---|---|
| Windows | PowerShell `System.Media.SoundPlayer` |
| macOS | `afplay` (built-in) |
| Linux | `paplay` or `aplay` |

---

## Tips

**Next.js / React projects** — the Problems panel watcher is what catches compile errors from your dev server. As long as VS Code's TypeScript or ESLint extension is active, Fahhh will hear every crash.

**Crash loops** — set `fahhh.cooldownMs` to `3000` or higher if your server is throwing repeated errors and the sound is firing too often.

**Not hearing anything?** — open the Output panel (`Ctrl+Shift+U`) and select **Fahhh Error Sound** from the dropdown. Every trigger, cooldown block, and playback attempt is logged there with full detail.

---

Built by Shiraz Ali