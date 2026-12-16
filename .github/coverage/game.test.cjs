const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),ts=require('typescript');
const {createInstrumenter}=require('istanbul-lib-instrument'),{createCoverageMap}=require('istanbul-lib-coverage');
const src='game.ts',i=createInstrumenter({esModules:false,parserPlugins:['typescript']});
const js=ts.transpileModule(i.instrumentSync(fs.readFileSync(require('node:path').join(__dirname,'..','..',src),'utf8'),src),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const expected=JSON.parse(JSON.stringify(i.lastFileCoverage())),all=createCoverageMap({});
function fixture(data=new Map(),AudioContext,missing=null){
 const nodes=new Map(),frames=[],draws=[];let now=1000;
 const gradient={addColorStop(){}};
 const ctx=new Proxy({fillText:s=>draws.push(s),createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(t,k)=>t[k]??(()=>{})});
 class N extends EventTarget{
  attrs={};style={};dataset={};children=[];width=1024;height=600;
  getContext(){return missing==='context'?null:ctx}setAttribute(k,v){this.attrs[k]=v}
  click(){this.dispatchEvent(new Event('click'));}
 }
 const node=k=>{if(missing===k)return null;if(!nodes.has(k))nodes.set(k,new N);return nodes.get(k);};
 const window=Object.assign(new EventTarget(),{AudioContext,matchMedia:()=>({matches:false})});
 const env=vm.createContext({window,document:{querySelector:node},HTMLElement:N,HTMLCanvasElement:N,localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},performance:{now:()=>now},requestAnimationFrame:f=>frames.push(f)});
 const launch=()=>vm.runInContext(js,env,{timeout:1500});
 const record=()=>{const proof=JSON.parse(JSON.stringify(env.__coverage__));a.deepEqual(Object.keys(proof),[src]);for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(proof[src][k],expected[k]);all.merge(proof);};
 if(missing)return {launch,record};
 launch();
 const key=(code,type='keydown')=>window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));
 return {data,node,draws,key,api:window.pocketParkTest,read:()=>JSON.parse(JSON.stringify(window.pocketParkTest.snapshot())),step(n=1){while(n--){now+=16;a.equal(frames.length,1);frames.shift()(now);}},record};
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
test.after(()=>{if(process.env.COVERAGE_OUTPUT)fs.writeFileSync(process.env.COVERAGE_OUTPUT,JSON.stringify(all.toJSON()));const {lines,branches}=all.getCoverageSummary().toJSON();console.log(JSON.stringify({scope:[src],lines,branches}));fs.writeFileSync(require('node:path').join(__dirname,'coverage-report.json'),JSON.stringify({scope:[src],lines,branches})+'\n');});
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

test('Pips stop against walls and jumping beneath a platform cannot pass through it',()=>{
 const f=fixture();f.step(60);
 f.api.setPipPosition(0,36,476);f.key('KeyA');f.step(2);f.key('KeyA','keyup');
 a.equal(f.read().pips[0].x,36);
 f.api.setPipPosition(0,896,476);f.key('KeyD');f.step(2);f.key('KeyD','keyup');
 a.equal(f.read().pips[0].x,896);
 f.api.setPipPosition(0,230,476);f.step();
 const airborne=[];f.key('KeyW');
 for(let frame=0;frame<25;frame++){f.step();airborne.push(f.read().pips[0].y);}
 f.key('KeyW','keyup');
 a.equal(Math.min(...airborne),432);
 a.equal(f.read().pips[0].y,476);
 f.record();
});

test('stacking catches a falling Pip on the other player, without moving the base',()=>{
 const f=fixture();
 f.api.setPipPosition(0,130,476);
 f.api.setPipPosition(1,132,440);
 f.step(12);
 const [base,upper]=f.read().pips;
 a.equal(base.y,476);
 a.equal(upper.y+28,base.y);
 a.equal(upper.grounded,true);
 f.record();
});

test('blocks and Pips cannot push through either edge of the room',()=>{
 const f=fixture();f.key('Digit4');
 for(const [blockX,pipX,key] of [[36,68,'KeyA'],[892,864,'KeyD']]){
  f.api.setPushBlockPosition(0,blockX,472);
  f.api.setPipPosition(0,pipX,476);
  f.key(key);f.step(5);f.key(key,'keyup');
  a.equal(f.read().pushBlocks[0].x,blockX);
  a.equal(f.read().pips[0].x,pipX);
 }
 const block=f.read().pushBlocks[0].x;
 f.api.setPipPosition(0,500,476);f.key('KeyA');f.step(3);f.key('KeyA','keyup');
 a.equal(f.read().pushBlocks[0].x,block);
 f.record();
});

test('finishing freezes the score clock and movement; reduced motion shortcut is persisted',()=>{
 const f=fixture();
 f.key('KeyV');a.equal(f.read().reducedMotion,true);
 a.equal(fixture(f.data).read().reducedMotion,true);
 const {exit}=f.read();
 f.api.setPipPosition(0,exit.x+5,exit.y+5);f.api.setPipPosition(1,exit.x+8,exit.y+5);f.step();
 const completed=f.read();
 a.equal(completed.complete,true);
 f.key('KeyD');f.step(10);f.key('KeyD','keyup');
 a.equal(f.read().elapsedMs,completed.elapsedMs);
 a.deepEqual(f.read().pips,completed.pips);
 f.record();
});

test('startup reports the missing canvas or unavailable rendering context clearly',()=>{
 for (const [missing,error] of [['#game',/Unexpected element #game/],['context',/Canvas 2D is unavailable/]]){
  const f=fixture(new Map(),undefined,missing);
  a.throws(f.launch,error);
  f.record();
 }
});

test('fixture controls clamp supported settings and single-step the actual game and renderer',()=>{
 const f=fixture();
 f.api.setLevel(100);a.equal(f.read().levelId,'mixed-finale');
 f.api.setLevel(-100);a.equal(f.read().levelId,'group-exit');
 f.api.setPlayerCount(10);a.equal(f.read().pips.length,4);
 f.api.setPlayerCount(0);a.equal(f.read().pips.length,2);
 const before=f.read(),draws=f.draws.length;
 f.api.tick(16);
 a.equal(f.read().elapsedMs,before.elapsedMs+16);
 a.ok(f.draws.length>draws);
 f.record();
});
