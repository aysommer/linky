import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { cursorTo, emitKeypressEvents, moveCursor, clearScreenDown } from 'node:readline';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('./', import.meta.url));
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const releases = 'https://github.com/aysommer/linky/releases';
const web = join(root, 'apps/web');
const project = join(root, 'apps/windows/src/Linky.App/Linky.App.csproj');
const stdin = process.stdin;
const stdout = process.stdout;

const help = `Linky

  node linky.mjs
  node linky.mjs build web|windows --mode development|production [--no-open]
  node linky.mjs build windows --mode production --platform arm64 --no-open
  node linky.mjs install web
  node linky.mjs install windows [--file <installer>]

Windows builds require the .NET and Windows SDKs. Web builds use Node.js 24 LTS.`;

function select(prompt, options) {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('Pass a command and an application when running outside a terminal. See --help.');
  }

  return new Promise((resolveSelection) => {
    let selected = 0;
    const display = () => {
      cursorTo(stdout, 0);
      clearScreenDown(stdout);
      stdout.write(options.map(([, label], index) => (
        `${index === selected ? '\x1b[32m  >' : '   '} ${label}\x1b[0m\n`
      )).join(''));
    };

    const onKey = (_, key) => {
      if (key.name === 'return' || key.name === 'escape' || (key.ctrl && key.name === 'c')) {
        stdin.off('keypress', onKey);
        stdin.setRawMode(false);
        stdin.pause();
        resolveSelection(key.name === 'return' ? options[selected][0] : null);
      } else if (key.name === 'up' || key.name === 'down') {
        const direction = key.name === 'up' ? -1 : 1;
        selected = (selected + direction + options.length) % options.length;
        moveCursor(stdout, 0, -options.length);
        display();
      }
    };

    stdout.write(`\n${prompt} (arrows, Enter, Esc)\n`);
    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.on('keypress', onKey);
    stdin.resume();
    display();
  });
}

function run(command, args, { capture = false, env = process.env, cwd = root } = {}) {
  return new Promise((resolveRun, reject) => {
    let result = '';
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    });
    if (capture) child.stdout.setEncoding('utf8').on('data', (chunk) => { result += chunk; });
    child.once('error', (error) => {
      reject(error.code === 'ENOENT' ? new Error(`Cannot find ${command}. Install it and reopen your terminal.`) : error);
    });
    child.once('close', (code, signal) => {
      if (code === 0) resolveRun(result.trim());
      else if (signal === 'SIGINT' || [130, 3221225786, -1073741510].includes(code)) {
        process.exitCode = 130;
        resolveRun('');
      } else reject(new Error(`${command} exited with ${signal ?? code}.`));
    });
  });
}

function npm(args) {
  const options = { cwd: web };
  if (process.env.npm_execpath) {
    return run(process.execPath, [process.env.npm_execpath, ...args], options);
  }
  if (windows) return run('cmd.exe', ['/d', '/c', 'npm.cmd', ...args], options);
  return run('npm', args, options);
}

async function buildWeb(mode, noOpen, installing) {
  const installedLock = join(web, 'node_modules/.package-lock.json');
  const lock = join(web, 'package-lock.json');
  if (!existsSync(installedLock) || statSync(lock).mtimeMs > statSync(installedLock).mtimeMs) {
    await npm(['ci']);
    if (process.exitCode) return;
  }

  if (mode === 'development') {
    await npm(['run', 'dev', ...(noOpen ? [] : ['--', '--open'])]);
    return;
  }

  await npm(['run', 'build']);
  if (process.exitCode) return;
  console.log(`Built ${join(web, 'dist')}`);
  if (installing) console.log('Use the browser install command to install Linky. Press Ctrl+C to stop the preview.');
  if (!noOpen || installing) await npm(['run', 'preview', '--', '--open']);
}

async function buildWindows(mode, requestedPlatform, noOpen) {
  const architecture = process.env.PROCESSOR_ARCHITEW6432 || process.env.PROCESSOR_ARCHITECTURE;
  const platform = requestedPlatform ?? (architecture?.toLowerCase() === 'arm64' ? 'arm64' : process.arch);
  if (!['x64', 'arm64'].includes(platform)) throw new Error('Choose --platform x64 or arm64 for the Windows build.');
  const configuration = mode === 'production' ? 'Release' : 'Debug';
  const properties = [
    `-p:Configuration=${configuration}`,
    `-p:Platform=${platform === 'arm64' ? 'ARM64' : 'x64'}`,
    ...(mode === 'production' ? ['-p:SelfContained=true'] : []),
  ];
  await run('dotnet', ['build', project, ...properties]);
  if (process.exitCode) return;
  const target = await run('dotnet', ['msbuild', project, '-getProperty:TargetDir', ...properties], { capture: true });
  if (process.exitCode) return;
  const executable = join(target.split(/\r?\n/).at(-1), 'Linky.App.exe');
  if (!existsSync(executable)) throw new Error(`No executable was built at ${executable}.`);
  console.log(`Built ${executable}`);
  if (!noOpen) {
    await new Promise((resolveLaunch, reject) => {
      const child = spawn(executable, [], { cwd: resolve(executable, '..'), detached: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolveLaunch();
      });
    });
  }
}

async function installWindows(file) {
  if (file && !windows) throw new Error('Opening a local MSIX installer requires Windows.');
  const installer = file && resolve(process.env.INIT_CWD || process.cwd(), file);
  if (installer) {
    const extensions = ['.appinstaller', '.msixbundle', '.msix'];
    if (!extensions.includes(extname(installer).toLowerCase()) || !existsSync(installer) || !statSync(installer).isFile()) {
      throw new Error(`Choose an existing ${extensions.join(', ')} installer.`);
    }
  }

  if (!windows) {
    console.log(releases);
    await run(mac ? 'open' : 'xdg-open', [releases]);
    return;
  }

  console.log(installer ? `Opening ${installer}` : 'Choose Linky.appinstaller from the Windows release when available.');
  const command = installer ? 'Invoke-Item -LiteralPath $env:LINKY_INSTALLER' : 'Start-Process $env:LINKY_INSTALLER';
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; ${command}`], {
    env: { ...process.env, LINKY_INSTALLER: installer ?? releases },
  });
}

function normalizeLegacy(args) {
  if (!args.some((argument) => argument.toLowerCase() === '-target')) return args;
  const aliases = { '-target': null, '-mode': '--mode', '-platform': '--platform', '-noopen': '--no-open' };
  const normalized = ['build'];
  for (const argument of args) {
    const flag = argument.toLowerCase();
    if (flag in aliases) {
      if (aliases[flag]) normalized.push(aliases[flag]);
    } else {
      normalized.push(flag);
    }
  }
  return normalized;
}

async function main() {
  const { positionals, values } = parseArgs({
    args: normalizeLegacy(process.argv.slice(2)),
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      mode: { type: 'string' },
      platform: { type: 'string' },
      file: { type: 'string' },
      'no-open': { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }

  let [action, application] = positionals;
  let mode = values.mode?.toLowerCase();
  let installer = values.file;
  if (!action && Object.keys(values).length === 0) {
    console.log('\nLinky');
    application = await select('Choose an application', [
      ['web', 'Web'],
      ['windows', 'Windows application'],
    ]);
    if (!application) return;
    const choice = await select('Choose an action', [
      ...(application === 'web' || (windows && existsSync(project)) ? [
        ['development', 'Development'],
        ['production', 'Production'],
      ] : []),
      ['install', application === 'windows' && !windows ? 'Download Windows installer' : 'Install'],
    ]);
    if (!choice) return;
    action = choice === 'install' ? 'install' : 'build';
    if (action === 'build') mode = choice;
    else if (application === 'windows' && windows) {
      const source = await select('Choose a Windows installer', [
        ['download', 'Download from GitHub Releases'],
        ['local', 'Open a local installer'],
      ]);
      if (!source) return;
      if (source === 'local') {
        const prompt = createInterface({ input: stdin, output: stdout });
        try {
          installer = (await prompt.question('Path to the installer (blank to cancel): ')).trim().replace(/^"(.*)"$/, '$1');
          if (!installer) return;
        } finally {
          prompt.close();
        }
      }
    }
  }

  if (positionals.length > 2 || !['build', 'install'].includes(action)
    || !['web', 'windows'].includes(application)) {
    throw new Error('Choose build or install and an application. See --help.');
  }
  if (action === 'build' && application === 'windows' && !windows) throw new Error('Building WinUI requires Windows.');
  if (values.platform && (action !== 'build' || application !== 'windows')) throw new Error('--platform is only for Windows builds.');
  if (values.file && (action !== 'install' || application === 'web')) throw new Error('--file is only for native installers.');
  if (action === 'install') {
    if (values.mode || values['no-open']) throw new Error('--mode and --no-open apply to builds.');
    if (application === 'web') await buildWeb('production', false, true);
    else await installWindows(installer);
    return;
  }

  if (mode === 'dev') mode = 'development';
  if (!['development', 'production'].includes(mode)) throw new Error('Choose --mode development or --mode production.');
  if (application === 'web') await buildWeb(mode, values['no-open'], false);
  else await buildWindows(mode, values.platform?.toLowerCase(), values['no-open']);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
