// With Google Chrome installed, run npm install --no-save playwright @fontsource/line-seed-tw
// then node scripts/print-cards.cjs. The PNGs and the PDF use the very same page layout.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'print');
const cards = [
  ['beluga', '白鯨'], ['penguin', '企鵝'], ['turtle', '綠蠵龜'],
  ['clownfish', '小丑魚'], ['ray', '魟魚'], ['jellyfish', '水母']
];
const embed = (file, type) =>
  `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
const image = key => embed(path.join(root, 'assets', key + '.webp'), 'image/webp');
const face = weight => {
  const file = require.resolve(`@fontsource/line-seed-tw/files/line-seed-tw-chinese-traditional-${weight}-normal.woff2`);
  return `@font-face{font-family:Seed;font-weight:${weight};src:url(${embed(file, 'font/woff2')}) format('woff2')}`;
};

const styles = `
  ${face(700)} ${face(800)}
  @page { size: A4; margin: 0 }
  body {
    margin: 0;
    font-family: Seed, 'PingFang TC', sans-serif;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  article {
    width: 794px;
    height: 1122px;
    position: relative;
    background: #fff;
    overflow: hidden;
  }
  article + article { break-before: page }
  .sheet { position: absolute; inset: 29px; overflow: hidden }
  .sea { width: 100%; height: 100% }
  img { position: absolute; display: block }
  .logo { width: 472px; left: 132px; top: 8px }
  /* Keep the square, including the white area around the drawing, free of decoration. */
  .animal { width: 602px; height: 602px; left: 67px; top: 221px }
  footer { position: absolute; inset: auto 0 0; color: #fff; text-align: center; padding-bottom: 26px }
  h1, p { display: flex; align-items: center; justify-content: center; margin: 0 }
  h1 {
    gap: 28px; font-size: 76px; font-weight: 800; line-height: 1.25; letter-spacing: 4px;
    transform: rotate(-3deg) skewX(-12deg); text-shadow: 4px 5px 0 #ff1678;
  }
  .station {
    color: #13103f; background: #fff600; text-shadow: none;
    font-size: 30px; line-height: 52px; padding: 0 20px;
    box-shadow: 5px 5px #13103f, 9px 9px #49f7fe;
  }
  p { margin-top: 18px; font-size: 29px; line-height: 40px; font-weight: 700; gap: 14px; letter-spacing: 1px }
  p svg { width: 40px; height: 40px }
`;

const border = id => `<svg viewBox="0 0 736 1064" class="sea" aria-hidden="true">
  <defs>
    <pattern id="dots-${id}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
      <circle fill="#13103f" cx="5" cy="5" r="2"/>
    </pattern>
  </defs>
  <path fill="#49f7fe" d="M0 0H736V190L0 197Z"/>
  <path fill="url(#dots-${id})" opacity=".48" d="M0 0H300L0 165ZM736 0H483L736 165Z"/>
  <path fill="#13103f" d="M0 0H190L0 95ZM0 128L139 87L0 154ZM0 177L402 161L0 197ZM736 12L528 139L736 129ZM736 136L418 192L736 182Z"/>
  <path fill="#ff1678" d="M0 128L0 81L146 13L59 96L106 79ZM736 8L533 92L680 64L603 101L736 82Z"/>
  <path fill="#fff600" stroke="#13103f" stroke-width="4" d="M140 38L130 70L156 86L119 90L93 128L99 94L68 93L107 74ZM662 86L669 112L701 109L670 127L669 155L655 136L622 154L644 120L633 102L654 108Z"/>
  <path fill="#fff" d="M57 25L57 44L77 46L54 53L47 75L45 56L23 54L47 46ZM705 25L705 43L721 45L702 52L694 74L693 54L673 52L696 45Z"/>
  <g fill="none" stroke-width="10">
    <path stroke="#49f7fe" transform="translate(5 5)" d="M111 210H42V308M625 210H694V308M111 829H42V731M625 829H694V731"/>
    <path stroke="#13103f" d="M111 210H42V308M625 210H694V308M111 829H42V731M625 829H694V731"/>
  </g>
  <path fill="#ff1678" d="M0 870L736 843V1064H0Z"/>
  <path fill="#13103f" d="M0 889L736 857V1064H0Z"/>
  <path fill="#49f7fe" d="M0 904L141 929L0 923ZM0 935L121 940L0 967ZM736 862L598 913L736 893ZM736 906L622 919L736 921Z"/>
  <path fill="#fff600" d="M627 873L632 896L657 894L632 905L623 930L619 909L595 913L619 900ZM85 928L90 950L116 947L89 958L81 983L77 963L53 966L77 955Z"/>
  <path fill="none" stroke="#13103f" stroke-width="16" d="M0 0H736V1064H0Z"/>
</svg>`;

const camera = `<svg viewBox="0 0 40 40" aria-hidden="true" stroke="#49f7fe" stroke-width="3.5" fill="none" stroke-linejoin="round">
  <path d="M9 11H12L15 6H25L28 11H32Q37 11 37 16V29Q37 34 32 34H8Q3 34 3 29V16Q3 11 9 11Z"/>
  <circle cx="20" cy="22" r="7"/>
</svg>`;

const poster = ([id, name], i) => `
<article>
  <div class="sheet">
    ${border(id)}
    <img class="logo" src="${image('art/title')}" alt="海洋明星集章趣">
    <img class="animal" src="${image('items/' + id)}" alt="${name}">
    <footer>
      <h1><span class="station">第 0${i + 1} 站</span>${name}</h1>
      <p>${camera}掃描上方圖案，滑過所有小圖就能蓋章！</p>
    </footer>
  </div>
</article>`;

async function generate() {
  fs.mkdirSync(path.join(output, 'cards'), { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 794, height: 1122 }, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
      <title>海洋明星集章趣｜六站圖卡</title><style>${styles}</style><body>
      ${cards.map(poster).join('')}</body></html>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    for (const [i, [id]] of cards.entries()) {
      await page.locator('article').nth(i).screenshot({ path: path.join(output, 'cards', id + '.png') });
    }
    await page.pdf({ path: path.join(output, 'ocean-cards.pdf'), preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}

generate().catch(error => { console.error(error); process.exitCode = 1; });
