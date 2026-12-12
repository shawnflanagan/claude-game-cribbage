// Package a normal Vite production build into one file, including the
// original licenses. No service worker or localhost server is required.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
const read = (path) => readFileSync(path, 'utf8');
const notices = [
  '.',
  'node_modules/react',
  'node_modules/react-dom',
  'node_modules/lucide-react',
  'node_modules/@fontsource-variable/dm-sans',
  'node_modules/@fontsource-variable/lora',
]
  .map((p) => p + '\n' + read(p + '/LICENSE'))
  .join('\n\n');
const html = read('dist/index.html')
  .replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/, (_, path) => {
    const css = read('dist/assets/' + basename(path)).replace(
      /url\(([^)]*?\.(png|woff2))\)/g,
      (_, asset, type) => {
        const data = readFileSync('dist/assets/' + basename(asset)).toString(
          'base64',
        );
        return (
          'url(data:' +
          (type === 'png' ? 'image/png' : 'font/woff2') +
          ';base64,' +
          data +
          ')'
        );
      },
    );
    return '<style>' + css + '</style>';
  })
  .replace(
    /<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/,
    (_, path) =>
      '<script type="module">' +
      read('dist/assets/' + basename(path)).replaceAll(
        '</script',
        '<\\/script',
      ) +
      '</script>',
  )
  .replace(
    '</html>',
    () =>
      '<script type="text/plain" id="licenses">' + notices + '</script></html>',
  );
if (
  html.includes('/assets/') ||
  !html.includes('data:font/woff2') ||
  !html.includes('data:image/png')
)
  throw Error('Asset inlining failed');
writeFileSync('dist/Cribbage.html', html);
