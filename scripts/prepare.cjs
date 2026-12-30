async function prepare() {
  const fs = require('node:fs');
  const subset = require('subset-font');
  const chars = ['js/app.js','index.html','js/scanner.js'].map(f=>fs.readFileSync(f,'utf8')).join('')+'0123456789';
  for(const weight of [700,800]){
    const font = require.resolve(`@fontsource/line-seed-tw/files/line-seed-tw-chinese-traditional-${weight}-normal.woff2`);
    const data = await subset(fs.readFileSync(font), [...new Set(chars)].join(''), {targetFormat:'woff2'});
    fs.writeFileSync(`assets/fonts/seed-${weight}.woff2`,data);
  }
  const targets = {};
  for (const file of fs.readdirSync('assets/items').filter(f=>f.endsWith('.webp'))) {
    targets[file.split('.')[0]] = 'data:image/webp;base64,'+fs.readFileSync('assets/items/'+file).toString('base64');
  }
  fs.writeFileSync('assets/local-preview.js','window.localItems='+JSON.stringify(targets)+';\n');
}
prepare().catch(e=>{console.error(e);process.exitCode=1});
