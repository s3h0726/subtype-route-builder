import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
const sha=execFileSync('git',['-C','game','rev-parse','HEAD'],{encoding:'utf8'}).trim()
const read=n=>fs.readFileSync('game/'+n,'utf8')
const json=n=>JSON.parse(read(n))
const write=(n,b)=>fs.writeFileSync('dist/'+n,b)
fs.mkdirSync('dist')
for(const n of ['index.html','style.css'])write(n,fs.readFileSync(n))
write('LICENSE.txt',read('LICENSE'))
const files={index:'data/kr/generated/index.json',mirror:'js/korea-index-data.js',summary:'js/country-catalog-summary.js',policy:'data/kr/publication-policy.json',report:'reports/kr-rebuild/catalog-validation.json',home:'index.html',extra:'js/chuncheon-game-index.js',editor:'data/editor-overrides.json'}
const data=json(files.index)
assert.equal(data.canonicalContract,'kr-canonical-v1')
const parse=(s,key)=>JSON.parse(s.split(key+'=')[1].trim().replace(/;$/,''))
assert.deepEqual(data,parse(read(files.mirror),'window.TRT_KOREA_INDEX'))
assert.deepEqual(data.counts,json(files.report))
const extra=parse(read(files.extra),'globalThis.TRT_CHUNCHEON_GAME')
const summary=parse(read(files.summary),'window.TRT_COUNTRY_SUMMARY')
assert.equal(data.routes.length+extra.length,summary.kr.routes)
const pack=(n,s)=>write(n+'.bin',gzipSync(s))
for(const [k,n] of Object.entries(files))pack(k,read(n))
const stops=new Map,services=new Set,origins={}
for(const batch of data.counts.batches)for(const r of json('data/kr/canonical/'+batch).routes){
 const id=r.mergeIntoRouteId||r.id
 ;(origins[id]??=[]).push(batch)
 for(const j of r.verifiedJourneys||[]){
 services.add(j.id);if(j.service?.id)services.add(j.service.id)
 for(const s of j.stations)stops.set(s.id,[s.ko,s.latitude,s.longitude])
 }
}
assert.equal(stops.size,data.counts.uniqueStops)
pack('lookup',JSON.stringify({stops:[...stops],services:[...services]}))
pack('catalog',JSON.stringify([...data.routes,...extra].map(r=>({id:r.id,name:r.line.ko,region:r.regionId,place:r.regionKo||r.regionId,op:r.operator?.ko,oid:r.operatorId,mode:r.mode,cat:r.category,label:r.categoryKo||r.category,no:r.routeNumber,color:r.lineColor||r.color,src:r.lazySource,stops:r.stationCount,dirs:r.serviceCount,draft:r.releaseStatus==='draft',origins:origins[r.id]}))))
for(const id of ['kr-bus-chuncheon-250000100','kr-bus-seoul-100000024','kr-rail-urban-8247017'])write(id+'.json',read('data/kr/generated/routes/'+id+'.json'))
write('version.json',JSON.stringify({sha,files,summary,counts:data.counts}))
const lib=read('tools/lib/kr-canonical.cjs')
const airport=read('tools/lib/kr-airport-catalog.cjs')
assert(lib.includes('function validateRoute(')&&airport.includes('function airportFields('))
fs.writeFileSync('canonical.js',lib.slice(lib.indexOf('const MODES'),lib.indexOf('let sparseSourceWays'))+
 'function verifiedSparseEdge(){return false}\n'+lib.slice(lib.indexOf('function validateRoute'),lib.indexOf('function readBatches'))+
 airport.slice(airport.indexOf('const AIRPORTS'),airport.indexOf('module.exports'))+'\nexport {validateRoute,airportFields}')
await build({entryPoints:['app.js','worker.js'],bundle:true,outdir:'dist',format:'esm',minify:true,legalComments:'eof'})
console.log(sha,stops.size,summary.kr)
