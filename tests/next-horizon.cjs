const fs=require('fs'),assert=require('node:assert/strict')
global.window=global;global.document={};global.innerWidth=640;global.innerHeight=360
const data=new Map()
global.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
let script=fs.readFileSync('app/src/main/assets/index.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(script)
new Function('assert',script.split('var Wd=new Vd')[0]+';Object.assign(globalThis,{Ms,wr,db,Cd,lpEnvelope,Sh,wh,wi,ws,Ys,bp,Vd,Ms,Wi,Oe,js,Mp,_p});})();')(assert)
let game={S:wr(),dirt:new Ms}
console.log(Oe,Wi,db(game).length)
game.S.credits=456
game.dirt.uni[12]=128
game.dirt.data[5]=new Uint8Array(Wi).fill(255)
game.dirt.data[5][15]=0
let raw=db(game),v1=JSON.parse(raw)
v1.ver=1;v1.body=JSON.stringify({state:game.S,dirt:game.dirt.serialize()});v1.sum=Sh(v1.body)
for(const v of [raw,JSON.stringify(v1)]){
 Mp(1,v);const x=wh(1)
 assert.equal(x.state.credits,456);assert.equal(x.dirt.uni[12],128);assert.equal(x.dirt.data[5][15],0)
}
console.log("v1/v2 OK")
let key=[...data.keys()].find(k=>k.endsWith('slot1'))
data.set(key,"damaged")
assert(wh(1).restored)
assert.equal(_p(1),raw)
console.log("backup export OK")
for(const patch of [{z:''},{u:[[1,30],[1,40]]},{u:[[2,null]]},{d:[[3,'AA==']]},{d:[[-1,'AA==']]}]){
 let body=JSON.parse(JSON.parse(raw).body)
 Object.assign(body.planets.moon.dirt,patch)
 assert.throws(()=>Mp(1,lpEnvelope(body,{})))
 assert.equal(data.get(key),'damaged')
}
assert.throws(()=>Mp(1,'x'.repeat(16777217)),/16/)
console.log("validation OK")
localStorage.setItem=()=>{throw Error('quota')}
let a=Object.create(Vd.prototype)
Object.assign(a,{mode:'play',slot:1,session:{world:{sync(){}},player:{save(){}},game},sky:{phase:1},hud:{toast(){}},dialog(html){assert(html.includes('987654'));a.exported=true}})
game.S.credits=987654
a.exportSlot(1);assert(a.exported);assert.equal(wh(1).state.credits,456)
console.log("quota OK")
a.settings={showFps:true};a.renderer={info:{render:{calls:2},memory:{}}}
for(let i=0;i<25;i++)a.sampleFrame(.02)
assert(Math.abs(a.diagnostics.frameMs-20)<.001)
console.log('timing OK')
