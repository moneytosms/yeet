// node tools/spots.mjs <outdir> [maps] [quality] [numbers]: five places outdoors and three indoors (5 to 7, first person) on each map.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const [out='shots/before', maps='island,volcano,canyon,city', quality='high', only=''] = process.argv.slice(2)
const SPOTS = {
  island: [[0,88,0,-0.12],[29,70,0.4,-0.1],[-55,20,1.2,-0.08],[-30,-60,3.6,0.0],[8,-14,2.4,-0.25],[-63,-6,0.6,0,1.5,1],[-74.5,-6,-2.2,0,1.5,1],[58,9,1.9,0,1.5,1]],
  volcano: [[134,10,1.2,0.05],[0,140,0.1,0.12],[20,-60,0.3,-0.1],[60,75,0.7,0.1],[34,5,1.4,-0.15],[2,134,0.4,0,2.2,1],[106,0,1.57,0,4.2,1],[1,-86,0.5,0,17,1]],
  canyon: [[0,60,0,0.05],[30,20,1.2,0],[-60,40,0.8,-0.1],[0,-20,3.1,0.1],[70,-50,2,-0.1],[-29,-11,0.5,0,20.2,1],[-82,-15,0.7,0,20.2,1],[-42.5,-36,0,0,14.9,1]],
  city: [[-22,60,0,0.12],[22,-40,2.6,0.1],[66,22,1.57,0.08],[0,118,0,0.12],[-66,-70,3.9,0.1],[-95,-95,0.8,0,4.2,1],[-77,-78,0.6,0,4.2,1],[-95,-51,2.4,0,8.2,1]],
}
mkdirSync(out,{recursive:true})
const server = await createServer({ server:{port:0,host:'127.0.0.1',hmr:false}, logLevel:'error' }); await server.listen()
const b = await chromium.launch({ channel:'chromium', args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport:{width:1280,height:720} })
p.on('pageerror',e=>console.log('page',e.message)); p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,900));process.exit(1)}})
for (const map of maps.split(',')) {
  await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/?demo=1&map=${map}&scene=match&quality=${quality}&time=3`)
  await p.waitForFunction(()=>window.__ready===true,null,{timeout:25000})
  let spots = SPOTS[map]
  if (!spots.length) spots = await p.evaluate(async (m)=>{ const {getMap}=await import('/src/shared/maps.ts'); const d=getMap(m); const s=d.spawns; return [0,3,6,9,12].map(i=>s[i%s.length]).map((q,i)=>[q.pos.x,q.pos.z,q.yaw,i===2?0.1:-0.06,q.pos.y]) }, map)
  for (let i=0;i<spots.length;i++) {
    if (only && !only.split('').includes(String(i))) continue
    const [x,z,yaw,pitch,y,inside]=spots[i]
    await p.evaluate(([x,z,yaw,pitch,y,inside])=>{ const d=window.__demo; d.self.pos={x,y:y??d.floor(x,z),z}; d.self.vel={x:0,y:0,z:0}; d.cam.mode=inside?'first':'third'; d.cam.yaw=yaw; d.cam.pitch=pitch },[x,z,yaw,pitch,y??null,inside??0])
    await p.waitForTimeout(450)
    await p.screenshot({path:`${out}/${map}-${i}.png`})
    const s = await p.evaluate(()=>window.__stats)
    console.log(map,i,JSON.stringify(s))
  }
}
await b.close(); await server.close(); process.exit(0)
