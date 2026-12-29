// Rebuild dist/ from source:  node build.mjs
// Joins the two source files, puts the photos inside, and copies the demo page.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const here = (path) => new URL(path, import.meta.url);
const read = (path) => readFileSync(here(path), 'utf8').replaceAll('\r\n', '\n');
const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`Expected exactly one: ${from}`);
  return text.replace(from, () => to);
};

const physics = read('src/physics.js').replace(/^export /gm, '');
const element = swap(read('src/liquid-sphere.js'), "import { LiquidPhysics, SHAPES, LON, LAT } from './physics.js';\n", '')
  .replace(/__PHOTO_([\w-]+)__/g, (_, name) => readFileSync(here(`assets/${name}.webp`)).toString('base64'));

mkdirSync(here('dist/'), { recursive: true });
writeFileSync(here('dist/liquid-sphere.js'), `(() => {\n'use strict';\n${physics}\n${element}})();\n`);
writeFileSync(here('dist/index.html'), swap(read('demo.html'), 'src="dist/liquid-sphere.js"', 'src="liquid-sphere.js"'));
console.log('Built dist/liquid-sphere.js and dist/index.html');
