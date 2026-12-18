// Cloudflare Workers upload only public assets, not the repository root.
import { cp, lstat, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dest = join(root, '.worker-assets');
const temporary = dest + '.stage';
const publicFiles = [
  '_headers','404.css','404.html','battle-ui.js','daily-v98-core.mjs','daily-v98.css','daily-v98.js','fridge-core.mjs',
  'foodscan-studio-v1.css','foodscan-studio-v1.mjs','foodscan-workbench-v1.css','foodscan-editorial-v1.css','growth-ui.css','growth-ui.js','icon-192.png','icon-512.png','icon-maskable-512.png','icon.svg','index.html','llms.txt',
  'manifest.webmanifest','market-hint-v71.js','og.png','public-catalog.css','public-catalog.js','robots.txt',
  'sitemap-pages.xml','sitemap-products.xml','sitemap.xml','sw.js','swap-impact-core-v1.mjs','swap-impact-ui-v1.mjs','swap-tracker-core-v1.mjs','ui-v80.css'
];
const publicTrees = ['assets','challenge','demo','how','licenses','prices'];

await rm(temporary, { recursive: true, force: true });
await mkdir(temporary, { recursive: true });
try {
  for (const name of [...publicFiles,...publicTrees]) {
    await cp(join(root,name),join(temporary,name),{
      recursive:true,
      filter:async source=>!source.slice(root.length).split(/[\\/]/).some(part=>part.startsWith('.')) && !(await lstat(source)).isSymbolicLink(),
    });
  }
  await rm(dest, { recursive: true, force:true });
  await rename(temporary,dest);
} finally {
  await rm(temporary,{recursive:true,force:true});
}
console.log('FoodScan Worker assets prepared in .worker-assets/');
