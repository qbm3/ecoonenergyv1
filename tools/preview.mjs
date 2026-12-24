/* Copies the finished site into another folder, ready to publish as a public preview.
   Run: node tools/preview.mjs ../ecoonenergy-test */
import process from 'node:process';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const out = process.argv[2];
if (!out) throw new Error('Say where to put it, for example: node tools/preview.mjs ../ecoonenergy-test');
mkdirSync(out, { recursive: true });
for (const f of readdirSync('.').filter(name => name.endsWith('.html'))) {
  const html = readFileSync(f, 'utf8');
  const tag = '<meta name="robots" content="noindex, nofollow">';
  writeFileSync(`${out}/${f}`, html.includes('name="robots"') ? html : html.replace('</title>', `</title>\n  ${tag}`));
}
cpSync('assets', `${out}/assets`, { recursive: true });
writeFileSync(`${out}/.nojekyll`, '');
writeFileSync(`${out}/README.md`, '# Eco One website preview\n\nA preview of the new Eco One website. Forms send nothing and take no payment.\n');
console.log('Preview copied to ' + out);
