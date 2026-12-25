// Build once and run the selected Chromium checks in sequence. Each script owns its browser.
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const onlyModes = args[0] === 'modes';
if (onlyModes) args.shift();

const modes = 'smoke-session-modes';
const suites = onlyModes
  ? [modes]
  : [
      'smoke-recommended',
      'smoke',
      'smoke-guide',
      'smoke-browse',
      'smoke-search-play',
      'smoke-back',
      'smoke-home',
      'smoke-ended',
      'smoke-music',
      'smoke-history',
      'smoke-session',
      modes,
    ];
for (const script of ['build', ...suites])
  execFileSync(process.execPath, [`scripts/${script}.ts`, ...(script === modes ? args : [])], {
    stdio: 'inherit',
  });
