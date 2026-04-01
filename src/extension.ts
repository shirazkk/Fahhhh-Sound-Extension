import * as vscode from 'vscode';
import * as path from 'path';
import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FahhhConfig {
  enabled: boolean;
  volume: number;
  cooldownMs: number;
  watchTerminalExit: boolean;
  watchDiagnostics: boolean;
  errorPatterns: string[];
}

// ─── Sound Playback ───────────────────────────────────────────────────────────

function playSoundFile(filePath: string, volume: number): void {
  const platform = process.platform;
  outputChannel.appendLine(`[Fahhh] playSoundFile — platform: ${platform}`);
  outputChannel.appendLine(`[Fahhh] playSoundFile — path: ${filePath}`);

  try {
    if (platform === 'win32') {
      // Write a temp .ps1 script file — avoids ALL escaping/quoting issues
      const tmpScript = path.join(os.tmpdir(), 'fahhh_play.ps1');
      const scriptContent = [
        `Add-Type -AssemblyName System.Windows.Forms`,
        `$player = New-Object System.Media.SoundPlayer`,
        `$player.SoundLocation = "${filePath}"`,
        `$player.Load()`,
        `$player.PlaySync()`
      ].join('\r\n');

      fs.writeFileSync(tmpScript, scriptContent, 'utf8');
      outputChannel.appendLine(`[Fahhh] Wrote temp script: ${tmpScript}`);
      outputChannel.appendLine(`[Fahhh] Script contents:\n${scriptContent}`);

      const proc = cp.spawn('powershell.exe', [
        '-NoProfile',
        '-NonInteractive', 
        '-WindowStyle', 'Hidden',
        '-ExecutionPolicy', 'Bypass',
        '-File', tmpScript
      ], {
        detached: false,
        stdio: 'pipe'
      });

      proc.stdout?.on('data', (data: Buffer) => {
        outputChannel.appendLine(`[Fahhh] PowerShell stdout: ${data.toString().trim()}`);
      });

      proc.stderr?.on('data', (data: Buffer) => {
        outputChannel.appendLine(`[Fahhh] PowerShell stderr: ${data.toString().trim()}`);
      });

      proc.on('error', (err) => {
        outputChannel.appendLine(`[Fahhh] PowerShell spawn error: ${err.message}`);
      });

      proc.on('exit', (code) => {
        outputChannel.appendLine(`[Fahhh] PowerShell exited with code: ${code}`);
      });

    } else if (platform === 'darwin') {
      cp.spawn('afplay', [filePath], { detached: true, stdio: 'ignore' }).unref();

    } else {
      type PlayerEntry = [string, string[]];
      const players: PlayerEntry[] = [
        ['paplay', [filePath]],
        ['aplay', [filePath]],
      ];
      const tryNext = (i: number): void => {
        if (i >= players.length) { return; }
        const [cmd, args] = players[i];
        const proc = cp.spawn(cmd, args, { detached: true, stdio: 'ignore' });
        proc.on('error', () => tryNext(i + 1));
        proc.unref();
      };
      tryNext(0);
    }
  } catch (e) {
    outputChannel.appendLine(`[Fahhh] playSoundFile exception: ${e}`);
  }
}

// ─── Module-level state ───────────────────────────────────────────────────────

let lastSoundTime = 0;
let statusBarItem: vscode.StatusBarItem;
let diagnosticsListener: vscode.Disposable | undefined;
let previousErrorCount = 0;
let soundFilePath = '';
let outputChannel: vscode.OutputChannel;

// ─── Config ───────────────────────────────────────────────────────────────────

function getConfig(): FahhhConfig {
  const cfg = vscode.workspace.getConfiguration('fahhh');
  return {
    enabled: cfg.get<boolean>('enabled', true),
    volume: cfg.get<number>('volume', 0.8),
    cooldownMs: cfg.get<number>('cooldownMs', 2000),
    watchTerminalExit: cfg.get<boolean>('watchTerminalExit', true),
    watchDiagnostics: cfg.get<boolean>('watchDiagnostics', true),
    errorPatterns: cfg.get<string[]>('errorPatterns', ['error', 'Error', 'ERROR', 'failed', 'Failed']),
  };
}

// ─── Sound trigger ────────────────────────────────────────────────────────────

function maybePlaySound(reason: string): void {
  const cfg = getConfig();
  outputChannel.appendLine(`[Fahhh] maybePlaySound called — reason: ${reason}`);
  outputChannel.appendLine(`[Fahhh] enabled: ${cfg.enabled}, cooldown: ${cfg.cooldownMs}ms`);

  if (!cfg.enabled) {
    outputChannel.appendLine('[Fahhh] BLOCKED — extension is disabled');
    return;
  }

  const now = Date.now();
  const timeSinceLast = now - lastSoundTime;

  if (timeSinceLast < cfg.cooldownMs) {
    outputChannel.appendLine(`[Fahhh] BLOCKED — cooldown active (${timeSinceLast}ms < ${cfg.cooldownMs}ms)`);
    return;
  }

  lastSoundTime = now;
  outputChannel.appendLine(`[Fahhh] ✅ PLAYING SOUND — ${soundFilePath}`);
  outputChannel.appendLine(`[Fahhh] File exists: ${fs.existsSync(soundFilePath)}`);
  outputChannel.appendLine(`[Fahhh] Platform: ${process.platform}`);

  playSoundFile(soundFilePath, cfg.volume);

  statusBarItem.text = '🎺 FAHHH!';
  statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  setTimeout(() => updateStatusBar(), 2000);
}

// ─── Status bar ───────────────────────────────────────────────────────────────

function updateStatusBar(): void {
  const cfg = getConfig();
  statusBarItem.text = cfg.enabled ? '🎺 Fahhh: ON' : '🔇 Fahhh: OFF';
  statusBarItem.tooltip = 'Click to toggle Fahhh Error Sound';
  statusBarItem.backgroundColor = undefined;
}

// ─── Diagnostics watcher ──────────────────────────────────────────────────────

function countErrors(): number {
  let total = 0;
  for (const [, diagnostics] of vscode.languages.getDiagnostics()) {
    total += diagnostics.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
  }
  return total;
}

function setupDiagnosticsWatcher(): void {
  diagnosticsListener?.dispose();
  if (!getConfig().watchDiagnostics) { return; }

  previousErrorCount = countErrors();
  outputChannel.appendLine(`[Fahhh] Diagnostics watcher started. Current error count: ${previousErrorCount}`);

  diagnosticsListener = vscode.languages.onDidChangeDiagnostics(() => {
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.watchDiagnostics) { return; }

    const currentErrors = countErrors();
    outputChannel.appendLine(`[Fahhh] Diagnostics changed — previous: ${previousErrorCount}, current: ${currentErrors}`);

    if (currentErrors > previousErrorCount) {
      const newErrors = currentErrors - previousErrorCount;
      outputChannel.appendLine(`[Fahhh] ${newErrors} new error(s) detected in Problems panel`);
      maybePlaySound(`${newErrors} new diagnostic error(s)`);
    }

    previousErrorCount = currentErrors;
  });
}

// ─── Terminal watcher ─────────────────────────────────────────────────────────

function setupTerminalWatcher(context: vscode.ExtensionContext): void {
  const termWindow = vscode.window;

  // Method 1 — shell integration exit code (VS Code 1.80+, most reliable)
  if (typeof termWindow.onDidEndTerminalShellExecution === 'function') {
    outputChannel.appendLine('[Fahhh] ✅ Shell integration API available (onDidEndTerminalShellExecution)');

    context.subscriptions.push(
      termWindow.onDidEndTerminalShellExecution((event: vscode.TerminalShellExecutionEndEvent) => {
        const exitCode = event?.exitCode;
        outputChannel.appendLine(`[Fahhh] Shell execution ended — exit code: ${exitCode}`);
        if (typeof exitCode === 'number' && exitCode !== 0) {
          maybePlaySound(`terminal exit code ${exitCode}`);
        }
      })
    );
  } else {
    outputChannel.appendLine('[Fahhh] ⚠️ onDidEndTerminalShellExecution not available on this VS Code version');
  }

  // Method 2 — terminal data (watch output text for error patterns)
  // onDidWriteTerminalData is a proposed API not present in stable @types/vscode,
  // so we access it via a typed shim to keep the compiler happy while preserving
  // the runtime availability check.
  interface TerminalDataWriteEvent { readonly terminal: vscode.Terminal; readonly data: string; }
  type WindowWithTerminalData = typeof vscode.window & {
    onDidWriteTerminalData: (
      listener: (e: TerminalDataWriteEvent) => void
    ) => vscode.Disposable;
  };
  const termWindowExt = termWindow as unknown as WindowWithTerminalData;

  if (typeof termWindowExt.onDidWriteTerminalData === 'function') {
    outputChannel.appendLine('[Fahhh] ✅ Terminal data API available (onDidWriteTerminalData)');

    context.subscriptions.push(
      termWindowExt.onDidWriteTerminalData((event: TerminalDataWriteEvent) => {
        const cfg = getConfig();
        if (!cfg.enabled || !cfg.watchTerminalExit) { return; }

        const data = event.data ?? '';
        const matched = cfg.errorPatterns.find(p => data.includes(p));

        if (matched) {
          outputChannel.appendLine(`[Fahhh] Terminal pattern matched: "${matched}"`);
          setTimeout(() => maybePlaySound(`terminal pattern: "${matched}"`), 300);
        }
      })
    );
  } else {
    outputChannel.appendLine('[Fahhh] ⚠️ onDidWriteTerminalData not available on this VS Code version');
  }
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────

export function activate(context: vscode.ExtensionContext): void {
  outputChannel = vscode.window.createOutputChannel('Fahhh Error Sound');
  outputChannel.show(true);
  outputChannel.appendLine('[Fahhh] ====== Extension activating ======');
  outputChannel.appendLine(`[Fahhh] VS Code version: ${vscode.version}`);
  outputChannel.appendLine(`[Fahhh] Platform: ${process.platform}`);

  soundFilePath = context.asAbsolutePath(path.join('sounds', 'error.wav'));
  outputChannel.appendLine(`[Fahhh] Sound file path: ${soundFilePath}`);
  outputChannel.appendLine(`[Fahhh] Sound file exists: ${fs.existsSync(soundFilePath)}`);

  if (!fs.existsSync(soundFilePath)) {
    vscode.window.showErrorMessage(`Fahhh: Sound file missing at ${soundFilePath}. Re-install the extension.`);
    return;
  }

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'fahhh.toggle';
  updateStatusBar();
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('fahhh.testSound', () => {
      outputChannel.appendLine('[Fahhh] Manual test triggered');
      lastSoundTime = 0;
      maybePlaySound('manual test');
      vscode.window.showInformationMessage('🎺 FAHHH! Check the Output panel if no sound played.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('fahhh.toggle', () => {
      const cfg = vscode.workspace.getConfiguration('fahhh');
      const current = cfg.get<boolean>('enabled', true);
      cfg.update('enabled', !current, vscode.ConfigurationTarget.Global);
      updateStatusBar();
      vscode.window.showInformationMessage(!current ? '🎺 Fahhh: ON' : '🔇 Fahhh: OFF');
    })
  );

  setupTerminalWatcher(context);
  setupDiagnosticsWatcher();

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('fahhh')) {
        updateStatusBar();
        setupDiagnosticsWatcher();
        outputChannel.appendLine('[Fahhh] Config updated');
      }
    })
  );

  outputChannel.appendLine('[Fahhh] ====== Extension ready 🎺 ======');
}

export function deactivate(): void {
  diagnosticsListener?.dispose();
}