// Run from apps/hub after building. Render the site's own artwork without network access.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const cards = [
  ['home', 'Independent developer', 'Open-source tools', 'for coding agents.', 'home'],
  ['projects', 'Project directory', 'Open-source', 'projects', '404'],
  ['tools', 'Stack Builder', 'Tool Atlas', 'for MCP servers', 'tools'],
  ['scoop-bucket', 'Windows installation', 'Scoop Bucket', 'for Windows', 'scoop-bucket'],
  [
    'reliquary-benchmarks',
    'Reliquary-TC  /  Benchmarks',
    'Note retrieval',
    'Recall at 10',
    'vault',
  ],
  [
    'alexandria-benchmarks',
    'Alexandria MCP  /  Benchmarks',
    'Source routing',
    'Recall at 20',
    'alexandria-mcp',
  ],
];
const asset = (file, mime = 'image/webp') =>
  'data:' + mime + ';base64,' + readFileSync('public/' + file).toString('base64');
const tokens = readFileSync('src/styles/tokens.css', 'utf8').replace('@theme {', ':root {');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
  mkdirSync('public/og/summit', { recursive: true });
  for (const [file, label, title, accent, art] of cards) {
    let instrument;
    if (art === 'home') {
      instrument =
        '<img class="logo" src="' + asset('brand/Veil-Stacked-Ivory.svg', 'image/svg+xml') + '">';
    } else if (art === 'vault') {
      instrument = '<img class="vault" src="' + asset('brand/vault-900.webp') + '">';
    } else {
      const html = readFileSync(
        'dist/client/' + (art === '404' ? '404.html' : art + '/index.html'),
        'utf8',
      );
      instrument = await page.evaluate((markup) => {
        const svg = new DOMParser()
          .parseFromString(markup, 'text/html')
          .querySelector('svg.project-artwork, svg.illustration');
        if (!svg) throw Error('Missing project engraving');
        return svg.outerHTML;
      }, html);
    }
    await page.setContent(`<!doctype html><style>
      ${tokens}
      @font-face{font-family:Inter;src:url(${asset('fonts/inter-latin.woff2', 'font/woff2')})}
      body{margin:0;background:#090d13 url(${asset('brand/summit-night.webp')}) center bottom/cover no-repeat;color:var(--foreground);font-family:Inter}
      main{height:630px;background:linear-gradient(90deg,#060b11ed, #060b1191 43%,transparent 83%),linear-gradient(0deg,#06090f9c,transparent 39%);position:relative}
      .brand{position:absolute;width:245px;top:64px;left:68px}
      section{position:absolute;left:68px;top:216px}
      header,footer{font:600 18px/1.2 Consolas,monospace;letter-spacing:2.2px;text-transform:uppercase;color:var(--accent)}
      header:before{content:'';display:inline-block;width:37px;height:3px;background:#cf4141;vertical-align:middle;margin-right:16px}
      h1{font-size:70px;font-weight:535;letter-spacing:-3.5px;line-height:1.08;margin:24px 0;text-shadow:0 2px 14px #070f19}
      span{display:block;color:var(--accent)}
      footer{position:absolute;bottom:56px;left:70px;font-size:16px;color:#f5eee2}
      aside{position:absolute;top:105px;right:62px;width:408px;height:408px;display:grid;place-items:center;color:var(--accent);background:radial-gradient(circle,#050b11e0 28%, #0a111dc4 61%,transparent 71%)}
      aside::before,aside::after{content:'';position:absolute;inset:0;border-radius:50%;border:1px solid #eac98499}
      aside::after{inset:10px;border:2px dotted #eac9849c;box-shadow:0 0 0 5px #05090f70}
      svg,.vault{width:83%;filter:drop-shadow(0 16px 9px #0103099c)}
      .logo{width:73%}
      i{position:absolute;right:-5px;height:12px;width:12px;background:#dd483c;border-radius:50%;box-shadow:0 0 12px #cf41419c}
      </style><main><img class="brand" src="${asset('brand/Joined-Wordmark-Ivory.svg', 'image/svg+xml')}"><section><header>${label}</header><h1>${title}<span>${accent}</span></h1></section><aside>${instrument}<i></i></aside><footer>the40thieves.dev</footer></main>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (image) => image.decode()));
      if (
        document.querySelector('section').getBoundingClientRect().right >=
        document.querySelector('aside').getBoundingClientRect().left
      )
        throw Error('Title overlaps artwork');
    });
    await page.screenshot({ path: 'public/og/summit/' + file + '.jpg', quality: 91 });
  }
} finally {
  await browser.close();
}
