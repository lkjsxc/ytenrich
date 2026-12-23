// Build: node scripts/build.ts [--firefox] [--watch].

import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as esbuild from 'esbuild';
import sharp from 'sharp';
import { chromiumManifest, firefoxManifest } from '../src/manifest.ts';

const watch = process.argv.includes('--watch');
const firefox = process.argv.includes('--firefox');
const out = firefox ? 'dist-firefox' : 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** The commit this build comes from. A source archive (`git archive`, the reviewer source zip) carries it in
 * build-id.txt (export-subst), so a build from that archive names the same commit; a checkout asks git, and marks
 * uncommitted changes. */
function buildId(): { commit: string; date: string } {
  const archived = /^([0-9a-f]{40}) (\d{4}-\d\d-\d\d)$/.exec(
    readFileSync('build-id.txt', 'utf8').trim(),
  );
  if (archived) return { commit: archived[1]!, date: archived[2]! };
  const git = (...args: string[]): string =>
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    const dirty = git('status', '--porcelain', '--untracked-files=no') ? '-dirty' : '';
    return { commit: git('rev-parse', 'HEAD') + dirty, date: git('log', '-1', '--format=%cs') };
  } catch {
    return { commit: 'unknown', date: '' };
  }
}
const build = buildId();

const common: esbuild.BuildOptions = {
  bundle: true,
  target: firefox ? 'firefox140' : 'chrome120',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  loader: { '.css': 'text' },
  define: { __FIREFOX__: String(firefox), __BUILD__: JSON.stringify(build) },
  logLevel: 'warning',
  legalComments: 'none',
};
const builds: esbuild.BuildOptions[] = [
  {
    ...common,
    entryPoints: ['src/youtube/bridge.ts'],
    outfile: `${out}/bridge.js`,
    format: 'iife',
  },
  {
    ...common,
    entryPoints: ['src/youtube/gain.ts'],
    outfile: `${out}/gain.js`,
    format: 'iife',
  },
  {
    ...common,
    entryPoints: ['src/content/index.ts'],
    outfile: `${out}/content.js`,
    format: 'iife',
  },
  {
    ...common,
    entryPoints: ['src/background/index.ts'],
    outfile: `${out}/background.js`,
    format: 'esm',
  },
  {
    ...common,
    entryPoints: ['src/pages/options/index.ts'],
    outfile: `${out}/options.js`,
    format: 'esm',
  },
];

const statics = async (): Promise<void> => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  const base = firefox ? firefoxManifest : chromiumManifest;
  // The toolbar button's tooltip names the exact build.
  const title = `ytenrich ${version} (${build.commit.slice(0, 7)})`;
  const manifest = { ...base, version, action: { ...base.action, default_title: title } };
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 1));
  cpSync('src/_locales', `${out}/_locales`, { recursive: true });
  for (const css of ['wm.css', 'youtube.css', 'page.css', 'topbar.css', 'music.css'])
    copyFileSync(`src/youtube/${css}`, `${out}/${css}`);
  copyFileSync('src/pages/options/options.html', `${out}/options.html`);
  for (const file of ['LICENSE', 'NOTICE']) copyFileSync(file, `${out}/${file}`);
  await Promise.all(
    Object.entries(manifest.icons).map(([size, path]) =>
      sharp('src/icon.svg').resize(Number(size)).png().toFile(`${out}/${path}`),
    ),
  );
};

await statics();
if (watch) {
  for (const b of builds) await (await esbuild.context(b)).watch();
  console.log('watching');
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
  console.log('ok build');
}
