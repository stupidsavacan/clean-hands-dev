// 2026-12-02: the model ledger (docs/ASSETS.md, scripts/spec-assets.ts). Look there before making a model.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assetsMarkdown,sameNames,SAME_NAME,FOLDERS,assetRows} from '../scripts/spec-assets.ts';

test('docs/ASSETS.md is current',()=>{
 assert.equal(readFileSync(new URL('../../docs/ASSETS.md',import.meta.url),'utf8').replace(/\r\n/g,'\n'),assetsMarkdown(),'run: npm run docs');});

test('a model does not take a name another assets folder already uses (or the pair is explained)',()=>{
 for(const s of sameNames())assert.ok(SAME_NAME[s.id],`${s.id} is in ${s.folders.join(' and ')}: use the one that exists, or explain the pair in SAME_NAME (scripts/spec-assets.ts)`);});

test('every assets folder says how it is made and how it reaches the game',()=>{
 for(const f of new Set(assetRows().map(r=>r.folder)))assert.ok(FOLDERS[f],`assets/${f}: add it to FOLDERS in scripts/spec-assets.ts`);});

test('the game build reads models only from inside the repo',()=>{
 const embed=readFileSync(new URL('../scripts/embed-npcs.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(embed,/resolve\(root,'\.\.\/\.\.\//,'embed-npcs reads a folder outside the repo');});
