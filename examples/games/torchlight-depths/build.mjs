// npm run build: bundles src/ and three.js into public/index.html, one file with no outside requests.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const out = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  write: false,
  legalComments: 'inline',
});
const font = readFileSync('node_modules/@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2').toString(
  'base64',
);
const ofl = readFileSync('node_modules/@fontsource/silkscreen/LICENSE', 'utf8').replaceAll('--', '- -').trim();
const { version } = JSON.parse(readFileSync('node_modules/three/package.json', 'utf8'));
const mit = `three.js ${version}, https://threejs.org\n${readFileSync('node_modules/three/LICENSE', 'utf8').replaceAll('--', '- -').trim()}`;
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = () =>
  readFileSync('src/page.html', 'utf8')
    .replace('%OFL%', () => ofl)
    .replace('%MIT%', () => mit)
    .replace('%FONT%', () => font)
    .replace('%SCRIPT%', () => js);
if (process.argv.includes('--check')) {
  const same = readFileSync('public/index.html', 'utf8') === page();
  console.log(same ? 'public/index.html matches src/' : 'public/index.html is stale: npm run build');
  process.exit(same ? 0 : 1);
}
mkdirSync('public', { recursive: true });
const html = page();
writeFileSync('public/index.html', html);
console.log('public/index.html', html.length, 'bytes');
