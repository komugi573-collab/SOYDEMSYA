const fs=require('node:fs'),assert=require('node:assert/strict')
global.window=global;global.document={createElement:()=>require('@napi-rs/canvas').createCanvas(1,1)};global.innerWidth=640;global.innerHeight=360
const script=fs.readFileSync(process.argv[2]||'app/src/main/assets/index.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(script)
const start=performance.now()
new Function(script.split('var Wd=new Vd')[0]+';Object.assign(globalThis,{Gh,Da,Na,De,je,wo,Xa,Je,zd,Lh,Dh,Fh,vh,Ms,wr,db,Cd,lpLayer,Nn,mh,Sn,me,lpRims,lpImpact,lpImpactGrid,w,tt,ve,Ve,Tt,Ph,It,Th,_b,Wi,Oe,gi,Xe,jn,ee,Ah,kh,Oh,Dn,Ms,lpPack,lpEnvelope,Tp});})();')()
const scene=new It,game=new mh(wr(),new Ms),robots=new vh(game),fx=new Lh(scene),world=new kh(game,robots,scene,fx),scatter=new Ph(scene,game.dirt)
const cam=new Je(75,1.6,.1,14000),sound=new Proxy({},{get:()=>()=>{}})
const player=new Oh(game,world,scatter,scene,cam,fx,sound),sky={day:.5}
let time=0
function frame(input={}){
 player.update(.04,time+=.04,{...zd(),...input},sky)
 cam.updateMatrixWorld()
 assert(cam.matrixWorld.elements.every(Number.isFinite))
}
game.S.credits=1e9
game.S.toggles.tp=true
for(const tool of Da){
 if(!game.S.tools[tool.id])assert.equal(game.buyTool(tool.id),null)
 game.S.tool=tool.id
 for(let k=0;k<16;k++)frame({use:true,mz:.1})
 const item=player.avatar.userData.mount.children[0]
 assert(item.children.length>0)
 assert.equal(player.avatar.userData.mount.name,tool.id)
 assert(player.tipWorld().toArray().every(Number.isFinite))
 if(tool.id==="nh_sort")assert(game.stats().has.scanDirt)
 game.S.toggles.tp=false;frame({use:true});game.S.toggles.tp=true
}
assert.equal(je.pro.price,450000);console.log('Tools',Da.length,je.pro.power)
assert.equal(Cd(db(game)).state.tool,game.S.tool)
let position=player.dir.clone()
for(const [idx,vehicle] of Na.entries()){
 const id=vehicle.id
 assert.equal(game.buyVehicle(id),null)
 const origin=ve(Ve,25+idx*18,16)
 assert(world.summon(id,origin,player.fwd),id)
 player.enterVehicle(id)
 for(let k=0;k<18;k++)frame({mz:1,mx:.3,lookX:.02,looking:true})
 const unit=player.vehicle
 assert(unit.speed>0,id)
 assert(unit.obj.children.length)
 assert(Number.isFinite(unit.r))
 unit.obj.updateMatrixWorld()
 unit.obj.traverse(n=>assert(n.matrixWorld.elements.every(Number.isFinite),id))
 player.cockpit=true;frame();player.cockpit=false
 frame({jumpPressed:true})
 for(let k=0;k<12;k++)frame()
 assert.equal(unit.speed,0,id)
 const snapshot=Cd(db(game)).state
 assert.equal(snapshot.player.vehicle,id)
 player.exitVehicle()
 assert(!game.S.player.vehicle,id)
 assert(player.dir.distanceTo(unit.dir)*tt>vehicle.size,id)
 frame()
 console.log(id,'ok')
}
console.log('fleet',Na.length)
const panels=Object.create(Gh.prototype)
const session={game,world,player}
Object.assign(panels,{app:{session,audio:sound,thumbs:{img:()=>''}},cur:name=>name,render(){},result(message){this.err=message},close(){}})
assert(JSON.stringify(panels.p_shop(game,session)).includes('Призма'))
panels.cur=()=>'garage'
assert(JSON.stringify(panels.p_inv(game,session)).includes('Кузов'))
player.enterVehicle("nh_atlas")
frame()
const cargo=game.stats().container,baseClean=game.vehStats("nh_atlas").power
panels.act('module')
assert.equal(game.S.vehicles.nh_atlas.module,1)
assert(game.vehStats("nh_atlas").power>baseClean)
assert(game.stats().container<cargo)
panels.act('module')
assert(game.stats().scan>=130)
assert.equal(Cd(db(game)).state.vehicles.nh_atlas.module,2)
const stock=JSON.stringify(game.S.container),cash=game.S.credits,charge=game.S.vehicles.nh_atlas.charge
assert(player.recover());assert.equal(stock,JSON.stringify(game.S.container))
assert.equal(cash,game.S.credits);assert.equal(charge,game.S.vehicles.nh_atlas.charge)
assert(player.dir.distanceTo(Ve)*tt<20)
player.exitVehicle()
player.enterVehicle('nh_relay')
assert.equal(game.buyRobot('r_small',player.vehicle.dir),null)
const bot=game.S.robots.at(-1)
bot.bat=.25
game.S.vehicles.nh_relay.charge=.8
for(let n=0;n<20;n++)frame()
assert(bot.bat>.25)
assert(game.S.vehicles.nh_relay.charge<.8)
assert(player.servicing)
console.log('shop, module selector, recovery, charging OK')
