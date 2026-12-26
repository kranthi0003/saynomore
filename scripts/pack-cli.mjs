import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import root from '../package.json' with { type: 'json' };
import lock from '../package-lock.json' with { type: 'json' };
import server from '../packages/server/package.json' with { type: 'json' };

mkdirSync('dist', { recursive: true });
const { engines, version } = root;
const dir = mkdtempSync('dist/cli-');
const dependencies = Object.fromEntries(Object.keys(server.dependencies)
  .map(name => [name, lock.packages[`node_modules/${name}`].version]));
const pkg = {
  name: 'saynomore', version, homepage: root.homepage, license: 'MIT', engines, private: true,
  bin: { saynomore: 'cli.mjs' }, dependencies,
};
writeFileSync(`${dir}/package.json`, JSON.stringify(pkg, null, 2));
copyFileSync('LICENSE', `${dir}/LICENSE`);
for (const font of ['dm-sans', 'bricolage-grotesque']) {
  copyFileSync(`node_modules/@fontsource-variable/${font}/LICENSE`, `${dir}/${font}-LICENSE`);
}
copyFileSync('scripts/cli.mjs', `${dir}/cli.mjs`);
chmodSync(`${dir}/cli.mjs`, 0o755);
copyFileSync('packages/server/dist/server.mjs', `${dir}/server.mjs`);
cpSync('packages/web/dist', `${dir}/web`, { recursive: true });
execFileSync('npm', ['pack', '--ignore-scripts', '--silent'], { cwd: dir, stdio: 'inherit' });
renameSync(`${dir}/saynomore-${version}.tgz`, 'dist/saynomore.tgz');
