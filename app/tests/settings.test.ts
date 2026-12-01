// 2026-12-01 (ROADMAP2 11-16): the UI lab's settings (src/settings.ts). Saved copies are read back safely and the lab
// stores them under its own key.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SETTING_DEFS,SETTINGS_KEY,cleanSettings,defaultSettings,loadSettings,saveSettings,settingText} from '../src/settings.ts';

test('every setting has a label, a default inside its range and distinct ids',()=>{
 assert.equal(new Set(SETTING_DEFS.map(d=>d.id)).size,SETTING_DEFS.length);
 for(const d of SETTING_DEFS){assert.ok(d.label,d.id);if(d.kind==='range')assert.ok(d.default>=d.min&&d.default<=d.max,d.id);if(d.kind==='choice')assert.ok(d.options.some(o=>o.id===d.default),d.id);}
});

test('a broken saved copy falls back: unknown keys dropped, wrong types to the default, numbers to the edge and the step',()=>{
 const s=cleanSettings({lookSpeed:99,volume:-3,effects:47,invertY:'yes',hudScale:'huge',extra:1});
 assert.deepEqual(s,{...defaultSettings(),lookSpeed:2.5,volume:0,effects:45});
 assert.deepEqual(cleanSettings(null),defaultSettings());assert.deepEqual(cleanSettings('x'),defaultSettings());
});

test('save and load go through the lab key; a throwing storage still gives the defaults',()=>{
 const mem=new Map<string,string>(),store={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>void mem.set(k,v)};
 assert.ok(saveSettings({...defaultSettings(),invertY:true,lookSpeed:1.3},store));
 assert.deepEqual([...mem.keys()],[SETTINGS_KEY]);assert.match(SETTINGS_KEY,/ui-lab/);
 assert.equal(loadSettings(store).invertY,true);assert.equal(loadSettings(store).lookSpeed,1.3);
 const broken={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}};
 assert.deepEqual(loadSettings(broken),defaultSettings());assert.equal(saveSettings(defaultSettings(),broken),false);
 mem.set(SETTINGS_KEY,'{not json');assert.deepEqual(loadSettings(store),defaultSettings());
});

test('values read as words',()=>{
 const d=(id:string)=>SETTING_DEFS.find(x=>x.id===id)!;
 assert.equal(settingText(d('volume'),80),'80%');assert.equal(settingText(d('invertY'),true),'オン');assert.equal(settingText(d('hudScale'),'large'),'大');
});
