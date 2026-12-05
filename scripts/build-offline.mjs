// 配布用の単体HTML（play-offline.html）を作るスクリプト。
// 使い方: node scripts/build-offline.mjs
//
// index.html を元に、style.css と script タグの JS をすべてインラインにし、
// 画像（assets/...）を data URI に置き換えます。
// お客さんの PNG は大きいので、Python の Pillow があれば 510px の WebP に縮めて埋め込みます。
// Pillow が無いときは PNG のまま埋め込みます（ファイルが大きくなります）。

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path));
const text = (path) => read(path).toString('utf8');
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const dataUri = (path) => 'data:' + MIME[extname(path)] + ';base64,' + read(path).toString('base64');

function guestImage(file) {
  const path = join(root, 'assets', 'customers', file + '.png');
  const script = [
    'import sys, io, base64',
    'from PIL import Image',
    'im = Image.open(sys.argv[1]).convert("RGBA")',
    'im.thumbnail((510, 510), Image.LANCZOS)',
    'buf = io.BytesIO()',
    'im.save(buf, "WEBP", quality=80, method=6)',
    'sys.stdout.write(base64.b64encode(buf.getvalue()).decode())'
  ].join('\n');
  for (const python of ['python', 'python3', 'py']) {
    try {
      const out = execFileSync(python, ['-c', script, path], { maxBuffer: 64 << 20 }).toString().trim();
      if (out) return 'data:image/webp;base64,' + out;
    } catch { /* 次の候補を試す */ }
  }
  console.warn('Pillow が見つからないので PNG のまま埋め込みます: ' + file);
  return dataUri('assets/customers/' + file + '.png');
}

// CSS 内の url("assets/...") を data URI に置き換える
const css = text('style.css').replace(/url\("(assets\/[^"]+)"\)/g, (_, path) => 'url("' + dataUri(path) + '")');

// お客さんの画像
const guestFiles = readdirSync(join(root, 'assets', 'customers'))
  .filter((name) => name.endsWith('.png'))
  .map((name) => name.slice(0, -4))
  .sort();
const guestData = Object.fromEntries(guestFiles.map((file) => [file, guestImage(file)]));

// 仕入れ箱はCSS、抽選結果は食材キーに対応する画像として埋め込む。
const gachaFiles = readdirSync(join(root, 'assets', 'gacha'))
  .filter((file) => file.endsWith('.webp') && !file.startsWith('crate-'));
const gachaData = Object.fromEntries(gachaFiles.map((file) => [
  file.slice(0, -5), dataUri('assets/gacha/' + file)
]));

const index = text('index.html');
const scripts = [...index.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const GACHA_ART_PATH = "'assets/gacha/' + itemKey + '.webp'";
const GUEST_PATH = `'url("assets/customers/' + guest.image + '.png")'`;

const inlineScripts = scripts.map((src) => {
  let code = text(src);
  if (src === 'app.js') {
    if (!code.includes(GUEST_PATH)) throw new Error('app.js のお客さん画像パスの組み立てが見つかりません');
    if (!code.includes(GACHA_ART_PATH)) throw new Error('app.js の食材画像パスの組み立てが見つかりません');
    code = code.replace(GACHA_ART_PATH, 'GACHA_ILLUSTRATION_DATA[itemKey]');
    code = code.replace(GUEST_PATH, `'url("' + GUEST_IMAGE_DATA[guest.image] + '")'`);
  }
  if (code.includes('</script')) throw new Error(src + ' に </script が含まれています');
  return code;
});
const appAt = scripts.indexOf('app.js');
inlineScripts.splice(appAt, 0, 'const GUEST_IMAGE_DATA = ' + JSON.stringify(guestData) + ';\n' +
  'const GACHA_ILLUSTRATION_DATA = ' + JSON.stringify(gachaData) + ';\n');

let html = index
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '\n</style>')
  .replace(/\s*<script defer src="[^"]+"><\/script>/g, '');
// defer と同じ順番・タイミングにするため、本文の最後で実行する
html = html.replace('</body>', () => inlineScripts.map((code) => '<script>\n' + code + '\n</script>\n').join('') + '</body>');

const leftover = html.match(/["'(]assets\/[^"')]+/g);
if (leftover) throw new Error('assets/ への参照が残っています: ' + leftover.join(', '));

writeFileSync(join(root, 'play-offline.html'), html);
console.log('play-offline.html: ' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MB, scripts: ' + scripts.join(', '));
