// Puts a build into one HTML file that needs no network:
//   node spike/single-file.mjs <angular|react> <out.html>
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [stack, out] = process.argv.slice(2);
const root = fileURLToPath(new URL('..', import.meta.url));
const { app, build, dist, licences } = {
  angular: {
    app: 'apps/dashboard',
    build: ['ng', 'build', '--configuration=production,phone'],
    dist: 'dist-phone/browser',
    licences: ['dist-phone/3rdpartylicenses.txt'],
  },
  react: {
    app: 'apps/dashboard-react',
    build: ['vite', 'build', '--mode', 'phone'],
    dist: 'dist-phone',
    licences: ['react', 'react-dom', '@dnd-kit/react', '@dnd-kit/dom'].map(
      (name) => `node_modules/${name}/LICENSE`
    ),
  },
}[stack];

const cwd = join(root, app);
const r = spawnSync('npx', build, { cwd, stdio: 'inherit' });
if (r.status !== 0) process.exit(1);

const read = (...path) => readFileSync(join(cwd, ...path), 'utf8');
const files = readdirSync(join(cwd, dist), { recursive: true });
const only = (ending) => {
  const found = files.filter((f) => f.endsWith(ending));
  if (found.length !== 1) {
    console.error(`Expected one ${ending} file, found: ${found.join(', ')}`);
    process.exit(1);
  }
  return read(dist, found[0]);
};

const text = [
  readFileSync(join(root, 'packages/contracts/css/OFL.txt'), 'utf8'),
  ...licences.map((path) => read(path)),
].join('\n\n----------\n\n');
const html = read(dist, 'index.html')
  .replace(/<script[^>]*src=[^>]*><\/script>/g, '')
  .replace(/<link[^>]*(stylesheet|modulepreload)[^>]*>/g, '')
  .replace(/<title>.*<\/title>/, '<title>m-control: przeciąganie</title>')
  .replace('<html lang="en"', '<html lang="pl"')
  .replace(
    '</head>',
    () => `<style>${only('.css')}</style>
<script type="text/plain" id="licences">
${text.replaceAll('</script', '<\\/script')}
</script></head>`
  )
  .replace(
    '</body>',
    () =>
      `<script type="module">${only('.js').replaceAll('</script', '<\\/script')}</script></body>`
  );
writeFileSync(out, html);
console.log(`${out}: ${Math.round(html.length / 1024)} KB`);
