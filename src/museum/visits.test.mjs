import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const js=await build({entryPoints:['src/museum/visits.ts'],platform:'node',format:'esm',bundle:true,write:false});
const {openShelf}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'));
const storage=()=>{
 const db=new Map();
 return {getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
};
const editions=[{id:'a',runs:true},{id:'b',runs:false}];

test('The first visit is a baseline. New records and new player support are separate.',()=>{
 const db=storage(),session=storage();
 const first=openShelf('s',editions,db,session);
 assert.deepEqual(first.changed,{added:[],enabled:[]});
 const current=[editions[0],{id:'b',runs:true},{id:'c',runs:true}];
 const next=openShelf('s',current,db,session);
 assert.deepEqual(next.changed,{added:['c'],enabled:['b']});
 assert.deepEqual(openShelf('s',current,db,session).changed,next.changed);
 assert.deepEqual(openShelf('s',current,db,storage()).changed,first.changed);
});

test('Seen, heart, curator and note are independent. Only valid picks can leave the browser.',()=>{
 const store=storage(),seed=['a'];
 const owner=openShelf('local',editions,store);
 owner.mark('a');owner.mark('b');owner.mark('a');
 owner.toggle('a');owner.star('b',seed);owner.write('a','<private note>');
 owner.star('a',seed);owner.addPicks(['b','invalid','b'],seed);
 const reopened=openShelf('local',editions,store);
 assert.deepEqual(reopened.seen,['a','b']);assert.deepEqual(reopened.favorites,['a']);
 assert.deepEqual(reopened.picks(seed),['b']);assert.deepEqual(seed,['a']);
 assert.equal(reopened.note('a'),'<private note>');
 reopened.star('b',seed);reopened.write('a','');
 assert.deepEqual(openShelf('local',editions,store).picks(seed),[]);
 assert.equal(openShelf('local',editions,store).note('a'),'');
 const visitor=openShelf('public',editions,store);assert.deepEqual(visitor.favorites,[]);
});

test('Storage loss does not block the gallery or leak notes into another tab',()=>{
 const broken={getItem:()=>null,setItem:()=>{throw Error('Storage disabled')}};
 const s=openShelf('s',editions,broken,broken);
 s.write('b','Remember');s.mark('a');s.toggle('b');
 assert.equal(s.persistent,false);assert.equal(s.note('b'),'Remember');
 assert.deepEqual(s.favorites,['b']);assert.deepEqual(s.seen,['a']);
 assert.equal(openShelf('s',editions,broken).note('b'),'');
});
