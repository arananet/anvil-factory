import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = name => fs.readFileSync('public/'+name,'utf8');
const html=read('index.html');
test('English entry point and offline assets',()=>{
  assert.match(html,/lang="en"/);
  assert.match(html,/>How to play</);
  for(const [,file] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    assert.ok(fs.statSync('public/'+file).size);
    if(file.endsWith('.js')) new vm.Script(read(file));
  }
  assert.match(read('relato.js'),/The promise/);
});
const setup=`
const {min,max,sin,abs}=Math,clamp=(n,a=0,b=1)=>min(b,max(a,n));
const hero={},keys=new Set(),held=new Map(),touch=false;
let mode='play',elapsed=0,fall=0,landing=0,view=0,grace=0,buffer=0,noticeUntil=0,endStart;
const matchMedia=()=>({matches:false}), $=()=>({style:{},children:[],setAttribute(){}});
function updateUI(){} function cue(){} function clearInput(){}
`;
const game=read('juego.js');
const run=code=>vm.runInNewContext(setup+read('combate.js')+'\n'+game.slice(game.indexOf('const ledges='),game.indexOf('function ground('))+
  '\nburst=spark=breeze=()=>{};spawn();'+code,{assert});
test('four cranes return Ren to the missing crane and five unlock the shrine',()=>run(`
  for(const f of plumes.slice(0,4)){
    Object.assign(hero,{x:f.x,y:f.y+43,floor:f.index});move(.01);
  }
  assert.equal(count,4);
  function arrive(){Object.assign(hero,{x:goal-178,y:540,floor:21});move(.01)}
  arrive();assert.equal(fight,false);assert.equal(hero.floor,18);
  hero.x=plumes[4].x;move(.01);arrive();
  assert.equal(count,5);assert.equal(stage,'shadows');
`));
test('double jump caps airborne impulses at two',()=>run(`
  for(let i=0;i<3;i++){buffer=.1;move(.01)}
  assert.equal(hero.jumps,2);assert.ok(hero.vy>-470);
`));
test('parry window and final counter',()=>run(`
  stage='swords';foe=60;state='windup';clock=.8;swing=.1;
  duel(.01);assert.equal(state,'bind');
  state='open';guard=1;spent=false;duel(.01);
  assert.equal(mode,'ending');assert.equal(guard,0);
`));
