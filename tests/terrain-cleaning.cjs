const fs=require('node:fs'),assert=require('node:assert/strict')
global.window=global;global.document={createElement:()=>require('@napi-rs/canvas').createCanvas(1,1)};global.innerWidth=640;global.innerHeight=360
const script=fs.readFileSync(process.argv[2]||'app/src/main/assets/index.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(script)
const start=performance.now()
new Function(script.split('var Wd=new Vd')[0]+';Object.assign(globalThis,{Ms,wr,db,Cd,lpLayer,Nn,mh,Sn,me,lpRims,lpImpact,lpImpactGrid,w,tt,ve,Ve,Tt,Ph,It,Th,_b,Wi,Oe,gi,Xe,jn,ee,Ah,kh,Oh,Dn,Ms,lpPack,lpEnvelope,Tp});})();')()
const pits=Array.from(lpRims.values()).flat()
console.log('boot functions ms',performance.now()-start,'pits',pits.length)
assert(pits.length>4500)
assert.equal(jn.length,311)
for(const pit of pits){
 const {x,y,z,depth,r}=pit
 assert(Math.abs(lpImpact(x,y,z)+depth)<1e-8)
 const dir=new w(x,y,z).normalize()
 assert(Math.abs(me(dir).length()-tt-Sn(dir.x,dir.y,dir.z))<1e-7)
 const edge=ve(dir,r,0).multiplyScalar(tt)
 assert(lpImpact(edge.x,edge.y,edge.z)>0)
}
let dirt=new Ms(),group=new It(),scatter=new Ph(group,dirt)
let p={g:{S:{player:{}}},dir:Ve.clone(),onGround:true}
for(let n=0;n<250;n++){p.dir=ve(Ve,n*.8,0);scatter.tracks.move(p)}
assert.equal(scatter.tracks.mesh.count,192)
assert(scatter.tracks.mesh.instanceMatrix.array.every(Number.isFinite))
scatter.update(.2,me(p.dir))
console.log('rocks',scatter.rocks.map(m=>m.count),'props',Object.keys(scatter.props))
const terrain=new Th(new It(),dirt)
for(let preset=0;preset<4;preset++){
 terrain.setQuality(preset)
 let a=terrain.node(0,6,29,30),b=terrain.node(0,6,30,30)
 terrain.build(a);terrain.build(b)
 for(let k=0;k<=terrain.N;k++){
  for(let attr of ['position','normal']){
   function read(node,x){let v=new w().fromBufferAttribute(node.mesh.geometry.attributes[attr],k*(terrain.N+1)+x);if(attr==='position')v.add(node.center);return v}
   assert(read(a,terrain.N).distanceTo(read(b,0))<.00001)
  }
 }
}
console.log('adjacent terrain: 4 presets OK')
assert.equal(Object.keys(scatter.props).length,15)
for(const obj of Object.values(scatter.props))assert(obj.m.geometry.attributes.position.count>0)
const center=Nn(0,1024,1024,new w())
dirt.locateDir(center)
const slot=dirt._ci,cell=dirt._k
const types=dirt.getTypes(slot)
const ledger=new Float64Array(16),robot=new Float64Array(16)
const cells=dirt.materialize(slot)
for(let type=1;type<=gi;type++){
 types[cell]=type
 cells[cell]=255
 dirt.adjust(slot,Wi*255-dirt.sum[slot]);dirt.touch(slot)
 ledger.fill(0);robot.fill(0)
 const prev=dirt.total
 for(let k=0;k<4;k++){
   const amt=dirt.clean(center,.38,()=>100,k%2?robot:ledger)
   if(type===15)assert.equal(cells[cell],Math.max(0,170-85*k))
   if(cells[cell]===0)assert.equal(dirt.clean(center,.38,()=>100,robot),0)
 }
 assert.equal(cells[cell],0)
 assert.equal(prev-dirt.total,255)
 assert(Math.abs(ledger[type]+robot[type]-1)<1e-8)
}
console.log('all 15 types, layer boundaries, overlap and removed mass OK')
const chunk=dirt.materialize(12)
for(let i=0;i<Wi;i++)chunk[i]=i%256
dirt.touch(12)
const partial=dirt.materialize(14);partial[27]=7;partial[51]=173;dirt.touch(14)
for(let k=0;k<4;k++){
 const next=new Ms();next.load(JSON.parse(JSON.stringify(dirt.serialize())))
 assert.deepEqual(next.data[12],chunk);assert.deepEqual(next.data[14],partial);dirt=next
}
let raw=dirt.serialize()
assert.throws(()=>new Ms().load({...raw,x:[[12,'Aw==']]}))
const base=dirt.total
ledger.fill(0)
const returned=dirt.bulk(12,40,ledger)
assert(Math.abs(ledger.reduce((a,b)=>a+b,0)-returned)<1e-7)
assert(Math.abs((base-dirt.total)/255-returned)<1e-7)
assert.equal(dirt.bulk(12,-5,ledger),0)
console.log('exact saves, damaged corrections, remote mass OK')
