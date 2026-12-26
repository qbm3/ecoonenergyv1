/* Copies the finished site into another folder, ready to publish as the shared test site.
   Run: node tools/preview.mjs ../ecoonenergy-test */
import process from 'node:process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const out = process.argv[2];
if (!out) throw new Error('Say where to put it, for example: node tools/preview.mjs ../ecoonenergy-test');
mkdirSync(out, { recursive: true });
rmSync(`${out}/assets`, { recursive: true, force: true }); // so files removed here are removed there too
for (const f of readdirSync('.').filter(name => name.endsWith('.html'))) {
  // Links shared from the test site show its own preview image, not the live one.
  const html = readFileSync(f, 'utf8').replaceAll('https://ecoonenergy.com/assets/', 'https://qbm3.github.io/ecoonenergy-test/assets/');
  const tag = '<meta name="robots" content="noindex, nofollow">';
  writeFileSync(`${out}/${f}`, html.includes('name="robots"') ? html : html.replace('</title>', `</title>\n  ${tag}`));
}
cpSync('assets', `${out}/assets`, { recursive: true });
writeFileSync(`${out}/.nojekyll`, '');
writeFileSync(`${out}/README.md`, '# Eco One website\n\nFor the team to give feedback on. Search engines are asked to skip it.\n\nThe six reviews on the home page (names, photos and quotes) and the before and after wheel photo are placeholders. Swap them for real ones before launch.\n');
console.log('Preview copied to ' + out);
