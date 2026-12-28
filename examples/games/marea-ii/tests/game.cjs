const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = fs.readFileSync('index.html','utf8');
assert.match(html, /lang="en"/);
for (const [,file] of html.matchAll(/src="([^"]+)"/g)) assert.ok(fs.statSync(file).size);
const source = ['city','actors','marea','network','screen'].map(name=>fs.readFileSync(name+'.js','utf8'));
new vm.Script(source.join('\n'));
for (const hz of [30,60,90,144]) {
  const context = {assert,hz,innerWidth:1200,matchMedia:()=>({matches:false}),
    document:{body:{},getElementById:()=>({getContext:()=>({})}),querySelectorAll:()=>[]},
    localStorage:{getItem(){},setItem(){},removeItem(){}}};
  vm.runInNewContext(source.slice(0,3).join('\n')+`
    function frameStep(){
      for(let t=1/hz;t>0;t-=1/120)tick(min(t,1/120));
    }
    function wait(seconds){for(let n=0;n<seconds*hz;n++)frameStep()}
    assert.equal(levels.length,10);
    room(0);
    assert.equal(notice,'Iria, pick up the blue battery.');
    controls.add('r');
    for(let n=0;n<2*hz&&p.x<140;n++)frameStep();
    action('j');wait(.66);assert.ok(p.hang);
    controls.clear();
    const edge=p.edge, samples=[];
    for(let n=0;n<hz;n++){frameStep();assert.equal(p.edge,edge);samples.push(p.x)}
    assert.ok(max(...samples)-min(...samples)>4);
    action('j');wait(.9);assert.equal(p.floor,1);
    room(9);controls.add('x');wait(1.03);
    assert.ok(p.hot>0);assert.equal(foes[0].hp,19);
    action('c');assert.ok(!shots.some(q=>!q.good));
  `,context);
  console.log('Passed at',hz,'Hz');
}
