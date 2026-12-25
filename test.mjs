import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {unzipSync} from 'fflate'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const b=await chromium.launch({channel:'chrome',headless:true})
const p=await b.newPage({viewport:{width:1400,height:960}})
p.setDefaultTimeout(18000)
p.on('pageerror',e=>console.error(e))
p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
const click=s=>p.locator('#'+s).click()
const wait=s=>p.locator('#'+s).waitFor()
const zip=async id=>{
 const result=p.waitForEvent('download')
 await click(id)
 return unzipSync(fs.readFileSync(await (await result).path()))
}
try{
 await p.goto('http://127.0.0.1:8267/')
 await wait('direction')
 console.log(await p.locator('.routehead').innerText())
 assert((await p.locator('.routehead').innerText()).includes('춘천 1번'))
 assert((await p.locator('.stop').count())>10)
 await p.locator('.row input').first().check()
 const extract=await zip('export')
 assert(JSON.parse(extract['TEMPLATES/kr-bus-chuncheon-250000100.json']?Buffer.from(extract['TEMPLATES/kr-bus-chuncheon-250000100.json']).toString():'{}').draftJourneys.length===2)
 console.log('PASS reverse')
 await p.locator('.row').nth(1).click()
 await p.locator('.routehead:not(:has(.pill:nth-child(2)))').first().waitFor({timeout:3000}).catch(()=>{})
 await wait('clone');await click('clone')
 for(const [k,v] of Object.entries({id:'kr-bus-site-check',ko:'시험 버스 99999번',number:'99999',operator:'시험교통',oid:'kr-site-test',color:'#227799',url:'https://github.com/s3h0726/SUBTYPE',license:'Test only',date:'2026-12-25'}))await p.fill('#f'+k,v)
 await p.check('#proof');await click('save');await wait('edit')
 await click('export');await click('build')
 await p.locator('#saveZip, #body .warning').first().waitFor({timeout:65000})
 await wait('saveZip')
 const files=await zip('saveZip')
 const data=n=>JSON.parse(Buffer.from(files[n]).toString())
 const idx='data/kr/generated/index.json',old=data('BACKUP/'+idx),next=data('PATCH/'+idx)
 assert.equal(next.routes.length,old.routes.length+1)
 assert.deepEqual(old.routes,next.routes.slice(0,-1))
 const r=next.routes.at(-1)
 assert.equal(r.lineColor,'#227799')
 assert.equal(r.id,'kr-bus-site-check')
 const payload=data('PATCH/'+r.lazySource)
 const raw=JSON.parse(gunzipSync(Buffer.from(payload.data,'base64'))).route
 const canon=Object.keys(files).find(n=>n.startsWith('PATCH/data/kr/canonical/'))
 fs.mkdirSync('stage/data/kr/canonical',{recursive:true})
 fs.mkdirSync('stage/js',{recursive:true})
 fs.cpSync('game/tools','stage/tools',{recursive:true})
 fs.copyFileSync('game/js/feature-flags.js','stage/js/feature-flags.js')
 fs.writeFileSync('stage/'+canon.slice(6),files[canon])
 execFileSync('node',['tools/build-kr-canonical.cjs','--publish'],{cwd:'stage'})
 assert.deepEqual(JSON.parse(fs.readFileSync('stage/'+idx)).routes[0],r)
 assert.deepEqual(raw.verifiedJourneys,data(canon).routes[0].verifiedJourneys)
 console.log('PASS official compiler',old.routes.length,next.routes.length,Object.keys(files))
 await click('close'); await click('browse')
 await p.setViewportSize({width:390,height:850})
 await wait('direction')
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1))
 console.log('PASS mobile')
}catch(e){console.log((await p.locator('body').innerText()).slice(-1050));throw e}
finally{await b.close()}
