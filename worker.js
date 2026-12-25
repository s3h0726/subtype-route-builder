import {gzipSync,gunzipSync,zipSync,strToU8,strFromU8} from 'fflate'
import {airportFields,validateRoute} from './canonical.js'
const json=JSON.stringify,utf=strToU8,pretty=o=>json(o,null,2)+'\n'
function check(ok,msg){if(!ok)throw Error(msg)}
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')
const progress=(value,message)=>postMessage({value,message})
const base64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=24000)s+=String.fromCharCode(...bytes.subarray(i,i+24000));return btoa(s)}
function assigned(t,k){const key=k+'=',i=t.indexOf(key);check(i>=0,k+' 형식 변경');return [t.slice(0,i+key.length),JSON.parse(t.slice(i+key.length).trim().replace(/;$/,''))]}
async function execute({records,version,approve}){
 const raw={},decoder=new TextDecoder(),files=version.files
 async function load(k){const res=await fetch('./'+k+'.bin?ref='+version.sha);check(res.ok,k+' 다운로드 실패');const b=gunzipSync(new Uint8Array(await res.arrayBuffer()));if(k in files)raw[files[k]]=b;return decoder.decode(b)}
 progress(4,'정식 데이터와 원본 해시 준비 중')
 const index=JSON.parse(await load('index')),counts=index.counts
 const [prefix,mirror]=assigned(await load('mirror'),'window.TRT_KOREA_INDEX')
 check(json(index)===json(mirror),'브라우저 색인 불일치')
 const [summaryPrefix,summary]=assigned(await load('summary'),'window.TRT_COUNTRY_SUMMARY')
 const policy=JSON.parse(await load('policy')),report=JSON.parse(await load('report')),editor=JSON.parse(await load('editor'))
 let home=await load('home')
 const extra=assigned(await load('extra'),'globalThis.TRT_CHUNCHEON_GAME')[1]
 const current=index.routes.concat(extra),ids=new Set(current.map(r=>r.id)),ops=new Map(index.operators.map(o=>[o.id,o.names.ko]))
 const regions=new Set(current.map(r=>r.regionId)),cats=new Set(current.map(r=>r.category))
 check(json(report)===json(counts)&&summary.kr.routes===ids.size&&policy.publicRouteCount===index.routes.length,'데이터 버전 불일치')
 progress(22,'기존 정류장과 계통 대조 중')
 const lookup=JSON.parse(await load('lookup')),stops=new Map(lookup.stops),services=new Set(lookup.services)
 check(stops.size===counts.uniqueStops,'정류장 수 불일치')
 const added=[],warnings=[],patch={},backup={},changes=[],before=ids.size
 const put=(n,v)=>{const b=utf(v);if(raw[n])backup['BACKUP/'+n]=raw[n];patch['PATCH/'+n]=b}
 const names=new Map()
 for(const r of current){const key=[r.regionId,r.routeNumber||r.line.ko].join('|');if(!names.has(key))names.set(key,[]);names.get(key).push(r)}
 for(let i=0;i<records.length;i++){
 const r=records[i],id=r.id
 progress(25+Math.floor(45*i/records.length),(i+1)+' / '+records.length+' · '+id)
 try{
 check(/^kr-[a-z0-9-]{1,105}$/.test(id)&&!id.startsWith('kr-bus-chuncheon-'),'정식 신규 ID가 필요합니다.')
 check(!ids.has(id),'기존 또는 입력 노선과 ID가 겹칩니다.')
 check(r.countryId==='kr'&&regions.has(r.regionId)&&cats.has(r.category),'한국 지역 또는 분류를 확인하세요.')
 check(!r.mergeIntoRouteId&&!r.draftJourneys?.length&&r.releaseStatus==='verified','미검증 초안과 병합 자료는 등록할 수 없습니다.')
 check(!r.lazy&&!r.lazySource&&!r.previewContract&&r.playStatus!=='RESEARCH_PLAYABLE','원본 데이터를 사용하세요.')
 if(r.color){check(/^#[0-9a-f]{6}$/i.test(r.color),'RGB 형식 오류');if('lineColor'in r)r.lineColor=r.color}
 const errors=validateRoute(r);check(!errors.length,errors.join(' · '))
 const first=r.verifiedJourneys[0]
 check((!r.stations||json(r.stations)===json(first.stations))&&(!r.geometry||json(r.geometry)===json(first.geometry)),'대표 정차열 또는 경로와 첫 계통 불일치')
 const key=[r.regionId,r.routeNumber||r.line.ko].join('|'),same=names.get(key)||[]
 if(same.length){check(approve||!same.some(v=>v.operatorId===r.operatorId),'같은 지역·운영사·번호의 노선이 있습니다. 경로를 확인한 후 별도 등록을 선택하세요.');warnings.push(id+' · 동일 지역·번호 '+same.map(x=>x.id).join(', '))}
 names.set(key,[...same,r])
 if(ops.has(r.operatorId))check(ops.get(r.operatorId)===r.operator.ko,'운영사 ID와 한글명이 기존 데이터와 다릅니다.')
 else{if([...ops.values()].includes(r.operator.ko))warnings.push(id+' · 동명 운영사 확인');ops.set(r.operatorId,r.operator.ko);index.operators.push({id:r.operatorId,names:{...r.operator,ja:r.operator.ko,en:r.operator.ko}})}
 if(editor.lines?.[id]||editor.operators?.[r.operatorId])warnings.push(id+' · 편집표 우선 적용값 확인')
 for(const j of r.verifiedJourneys){
 for(const uid of new Set([j.id,j.service.id])){check(uid&&!services.has(uid),'계통 ID 충돌 '+uid);services.add(uid)}
 for(const s of j.stations){const prev=stops.get(s.id);if(prev)check(prev[0]===s.ko&&Math.hypot(prev[1]-s.latitude,prev[2]-s.longitude)<.0005,'정류장명 또는 좌표 충돌 '+s.id);stops.set(s.id,[s.ko,s.latitude,s.longitude])}
 }
 const batch='builder-'+(await hash(utf(id))).slice(0,20)+'-batch.json'
 check(!counts.batches.includes(batch),'원본 배치 충돌')
 const path='data/kr/generated/routes/'+id+'.json'
 const source='data/kr/canonical/'+batch
 put(source,json({schemaVersion:2,routes:[r]})+'\n')
 const route={...r,canonicalContract:'kr-canonical-v1',...airportFields(r)}
 const packed=gzipSync(utf(json({route})),{mtime:0})
 put(path,json({encoding:'subtype-route-gzip-v1',routeId:id,data:base64(packed)})+'\n')
 const {stations,geometry,directedSegments,verifiedJourneys:j,services:ignored,...meta}=route
 const row={...meta,lazy:true,lazySource:path,stationCount:Math.max(...j.map(x=>x.stations.length)),serviceCount:j.length,serviceWindows:j.map(x=>x.serviceDates||{}),searchStations:[...new Set(j.flatMap(x=>x.stations.map(s=>s.ko)))],stations:[],services:[]}
 ids.add(id);index.routes.push(row);counts.batches.push(batch);counts.playableDirections+=j.length
 const category=route.normalizedCategory||route.category
 check(cats.has(category),'정규 분류 확인')
 counts.byCategory[category]=(counts.byCategory[category]||0)+1
 counts.byMode[route.mode]=(counts.byMode[route.mode]||0)+1
 summary.kr.stops+=row.stationCount
 added.push({id,source,path})
 }catch(e){throw Error(id+' · '+e.message)}
 }
 check(added.length,'선택된 신규 노선 없음')
 counts.batches.sort();counts.uniqueStops=stops.size;policy.publicRouteCount=counts.publicRoutes=index.routes.length;summary.kr.routes=ids.size
 progress(75,'전체 색인과 캐시 버전 생성 중')
 put(files.index,pretty(index));put(files.mirror,prefix+json(index)+';\n');put(files.summary,summaryPrefix+json(summary)+';\n');put(files.policy,pretty(policy));put(files.report,pretty(counts))
 for(const key of ['mirror','summary']){
 const name=files[key],digest=await hash(patch['PATCH/'+name])
 const old=home;home=home.replace(new RegExp(name.replaceAll('.','\\.')+'\\?v=[\\w.-]+'),name+'?v='+digest.slice(0,12))
 check(old!==home,'캐시 버전 교체 실패 '+name)
 }
 put(files.home,home)
 for(const [path,b] of Object.entries(patch)){const n=path.slice(6);changes.push([n,raw[n]?'M':'A',raw[n]?await hash(raw[n]):'',await hash(b)])}
 const result={sha:version.sha,before,after:ids.size,added,changes,warnings}
 progress(86,'PATCH와 백업을 ZIP으로 압축 중')
 const zip=zipSync({...patch,...backup,'REPORT/dependency_report.json':utf(pretty(result)),'REPORT/changed_files.csv':utf('\ufeffpath,type,before_sha256,after_sha256\n'+changes.map(x=>x.join(',')).join('\n')),'REPORT/validation_report.txt':utf('PASS · 한국 증분 데이터, 정류장·계통 참조, 목록 동기화\nNOT TESTED · 사용자 입력의 실제 게임 완주, 전체 재빌드, 배포\n'+warnings.join('\n')),'README.txt':utf('기준 '+version.sha+'\nmain과 변경 전 해시를 대조한 후 PATCH 안의 파일만 동일 경로에 복사하세요. BACKUP은 원본입니다. 자동 반영되지 않습니다.')},{level:4})
 postMessage({result,zip},[zip.buffer])
}
onmessage=e=>execute(e.data).catch(error=>postMessage({error:error.message}))
