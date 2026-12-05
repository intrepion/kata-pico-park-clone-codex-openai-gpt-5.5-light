const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),ts=require('typescript');
const {createInstrumenter}=require('istanbul-lib-instrument'),{createCoverageMap}=require('istanbul-lib-coverage');
const src='game.ts',i=createInstrumenter({esModules:false,parserPlugins:['typescript']});
const js=ts.transpileModule(i.instrumentSync(fs.readFileSync(require('node:path').join(__dirname,'..','..',src),'utf8'),src),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const expected=JSON.parse(JSON.stringify(i.lastFileCoverage())),all=createCoverageMap({});
function fixture(data=new Map(),AudioContext){
 const nodes=new Map(),frames=[],draws=[];let now=1000;
 const gradient={addColorStop(){}};
 const ctx=new Proxy({fillText:s=>draws.push(s),createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(t,k)=>t[k]??(()=>{})});
 class N extends EventTarget{
  attrs={};style={};dataset={};children=[];width=1024;height=600;
  getContext(){return ctx}setAttribute(k,v){this.attrs[k]=v}
  click(){this.dispatchEvent(new Event('click'));}
 }
 const node=k=>{if(!nodes.has(k))nodes.set(k,new N);return nodes.get(k);};
 const window=Object.assign(new EventTarget(),{AudioContext,matchMedia:()=>({matches:false})});
 const env=vm.createContext({window,document:{querySelector:node},HTMLElement:N,HTMLCanvasElement:N,localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},performance:{now:()=>now},requestAnimationFrame:f=>frames.push(f)});
 vm.runInContext(js,env,{timeout:1500});
 const key=(code,type='keydown')=>window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));
 return {data,node,draws,key,api:window.pocketParkTest,read:()=>JSON.parse(JSON.stringify(window.pocketParkTest.snapshot())),step(n=1){while(n--){now+=16;a.equal(frames.length,1);frames.shift()(now);}},record(){const proof=JSON.parse(JSON.stringify(env.__coverage__));a.deepEqual(Object.keys(proof),[src]);for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(proof[src][k],expected[k]);all.merge(proof);}};
}
test('crew/settings and all six stage titles are driven by actual UI controls',()=>{
 const f=fixture(),levels=['group-exit','body-stack','shared-key','pressure-plate','timed-door','mixed-finale'];
 f.node('#players-button').click();a.equal(f.read().playerCount,3);
 f.key('KeyP');a.equal(f.read().playerCount,4);f.key('KeyP');a.equal(f.read().playerCount,2);
 f.node('#motion-button').click();a.equal(f.read().reducedMotion,true);f.key('KeyM');a.equal(f.read().mute,true);
 for(const [index,id] of levels.entries()){f.key('Digit'+(index+1));a.equal(f.read().levelId,id);f.step();}
 f.key('KeyN');a.equal(f.read().levelId,levels[0]);
 const g=fixture(f.data);a.equal(g.read().reducedMotion,true);a.equal(g.read().mute,true);a.ok(f.draws.length>0);f.record();g.record();
});
test('keyboard movement is per player and all teammates must exit before a run is recorded',()=>{
 const f=fixture(),start=f.read();f.step(20);f.key('KeyD');f.step(8);f.key('KeyD','keyup');const moved=f.read();
 a.ok(moved.pips[0].x>start.pips[0].x);a.equal(moved.pips[1].x,start.pips[1].x);
 const e=moved.exit;
 f.api.setPipPosition(0,e.x+4,e.y+4);f.step();a.equal(f.read().complete,false);
 f.api.setPipPosition(1,e.x+5,e.y+4);f.step();a.equal(f.read().complete,true);a.ok(Object.keys(f.read().bestTimes).length>0);
 f.key('KeyR');a.equal(f.read().complete,false);a.equal(f.read().pips[0].x,start.pips[0].x);f.record();
});
test.after(()=>{const {lines,branches}=all.getCoverageSummary().toJSON();console.log(JSON.stringify({scope:[src],lines,branches}));fs.writeFileSync(require('node:path').join(__dirname,'coverage-report.json'),JSON.stringify({scope:[src],lines,branches})+'\n');});
test('shared key opens the team door, while a pressure plate requires a Pip or block on it',()=>{
 const f=fixture();f.key('Digit3');a.equal(f.read().doorOpen,false);
 f.api.setPipPosition(1,485,337);f.step();a.equal(f.read().hasSharedKey,true);a.equal(f.read().doorOpen,true);
 f.api.setPipPosition(1,150,420);f.step();a.equal(f.read().doorOpen,true);
 f.key('Digit4');a.equal(f.read().doorOpen,false);a.equal(f.read().hasSharedKey,false);
 f.api.setPipPosition(0,465,472);f.step();a.equal(f.read().plateActive,true);a.equal(f.read().doorOpen,true);
 f.api.setPipPosition(0,110,420);f.step();a.equal(f.read().doorOpen,false);
 f.api.setPushBlockPosition(0,472,470);f.step();a.equal(f.read().plateActive,true);a.equal(f.read().doorOpen,true);
 f.api.setPushBlockPosition(0,325,392);f.step();a.equal(f.read().doorOpen,false);f.record();
});
test('a timed door remains open after the plate is released but expires and can be retriggered',()=>{
 const f=fixture();f.key('Digit5');a.equal(f.read().timedDoorOpen,false);
 f.api.setPipPosition(0,295,390);f.step();a.equal(f.read().plateActive,true);a.equal(f.read().timedDoorOpen,true);
 f.api.setPipPosition(0,104,420);f.step();a.equal(f.read().plateActive,false);
 f.step(30);a.equal(f.read().timedDoorOpen,true);
 f.step(120);a.equal(f.read().timedDoorOpen,false);
 f.api.setPipPosition(0,295,390);f.step();a.equal(f.read().timedDoorOpen,true);
 f.key('KeyR');a.equal(f.read().timedDoorOpen,false);a.equal(f.read().plateActive,false);f.record();
});
test('a Pip pushes a block and final-stage cues play only when sound is on',()=>{
 const tones=[];class Audio{
  currentTime=1;destination={};
  createOscillator(){const o={frequency:{value:0},connect(g){return g},start(){tones.push(o.frequency.value)},stop(){}};return o;}
  createGain(){return {connect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}};}
 }
 const f=fixture(new Map(),Audio);f.key('Digit4');f.api.setPipPosition(0,296,392);f.key('KeyD');f.step(4);f.key('KeyD','keyup');
 a.ok(f.read().pushBlocks[0].x>326);
 f.key('Digit6');f.api.setPipPosition(0,461,312);f.step();a.equal(f.read().hasSharedKey,true);a.equal(f.read().doorOpen,true);
 f.api.setPushBlockPosition(0,615,390);f.step();a.equal(f.read().timedDoorOpen,true);
 const e=f.read().exit;f.api.setPipPosition(0,e.x+4,e.y+4);f.api.setPipPosition(1,e.x+5,e.y+4);f.step();a.equal(f.read().complete,true);a.match(f.node('#status').textContent,/Stage Set clear/);
 a.deepEqual(tones,[740,520,880]);f.key('KeyM');f.key('KeyR');a.deepEqual(tones,[740,520,880]);a.equal(f.read().complete,false);f.record();
});
test('a held jump does not bounce on landing, and a fresh press jumps independently',()=>{
 const f=fixture();f.step(60);
 const ground=f.read().pips;
 a.equal(ground[0].grounded,true);a.equal(ground[1].grounded,true);
 f.key('KeyW');f.step(5);
 a.ok(f.read().pips[0].y<ground[0].y);
 a.equal(f.read().pips[1].y,ground[1].y);
 f.step(70);
 a.deepEqual(f.read().pips,ground,'holding through landing does not auto-jump');
 f.key('KeyW','keyup');f.step();
 f.key('ArrowUp');f.step(5);
 a.ok(f.read().pips[1].y<ground[1].y);
 a.equal(f.read().pips[0].y,ground[0].y);
 f.record();
});
test('a damaged profile recovers and a slower repeat does not overwrite the best time',()=>{
 const f=fixture(new Map([['pocketPark.v1','{damaged']]));
 a.equal(f.read().levelId,'group-exit');a.equal(f.read().playerCount,2);a.deepEqual(f.read().bestTimes,{});
 const finish=()=>{
  const e=f.read().exit;
  f.api.setPipPosition(0,e.x+4,e.y+4);
  f.api.setPipPosition(1,e.x+5,e.y+4);
  f.step();a.equal(f.read().complete,true);
 };
 f.step(2);finish();
 const best=f.read().bestTimes['group-exit'];a.ok(best>0);
 f.key('KeyR');f.step(10);finish();
 a.equal(f.read().bestTimes['group-exit'],best);
 f.record();
});
