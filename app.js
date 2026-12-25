import {createIcons,Route,Layers,CircleHelp,Github,Download,Upload,Plus,Minus,Search,Package,X,Bus,TrainFront,Ship,Copy,FileJson,Check,Maximize,Trash2,Pencil} from 'lucide'
import {gunzipSync,zipSync,strToU8} from 'fflate'
import Papa from 'papaparse'
const $=id=>document.getElementById(id),icons=()=>createIcons({icons:{Route,Layers,CircleHelp,Github,Download,Upload,Plus,Minus,Search,Package,X,Bus,TrainFront,Ship,Copy,FileJson,Check,Maximize,Trash2,Pencil}})
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),fmt=n=>n.toLocaleString('ko-KR')
const icon=n=>'<i data-lucide="'+n+'"></i>',btn=(id,label,ic='',cl='')=>'<button id="'+id+'" class="'+cl+'">'+(ic?icon(ic):'')+label+'</button>'
const json=x=>JSON.stringify(x,null,2),check=(ok,msg)=>{if(!ok)throw Error(msg)}
const mode=x=>/^(bus|brt|express_bus|village_bus)$/.test(x)?'bus':x==='river_bus'?'water':'rail'
const color=x=>/^#[0-9a-f]{6}$/i.test(x)?x:'#087c68'
const badge=r=>'<span class="badge" style="--h:'+color(r.color)+'">'+icon({bus:'bus',rail:'train-front',water:'ship'}[mode(r.mode)])+'</span>'
const trips=x=>x.verifiedJourneys?.length?x.verifiedJourneys:x.draftJourneys||[]
let catalog=[],queue=[],working=false,selected=new Set(),active,route,version,limit=80,tab=0,dir=0,filtered=[],timer,serial=0,job,objectUrl
const modal=$('popup')
function toast(msg){clearTimeout(timer);$('toast').textContent=msg;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4500)}
function fail(e){const msg=e.message||String(e);if(modal.open){$('err')?.remove();const el=document.createElement('div');el.id='err';el.className='warning';el.textContent=msg;$('body').prepend(el);$('body').scrollTop=0}else toast(msg)}
window.addEventListener('unhandledrejection',e=>{e.preventDefault();fail(e.reason)})
window.addEventListener('error',e=>fail(e.error||e.message))
function close(){job?.terminate();job=null;modal.close()}
function pop(title,body,buttons=''){$('popTitle').textContent=title;$('body').innerHTML=body;$('bottom').innerHTML=buttons;icons();if(!modal.open)modal.showModal();$('body').scrollTop=0}
$('close').onclick=close;modal.oncancel=close
function download(name,data){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(new Blob([data]));const a=document.createElement('a');a.href=objectUrl;a.download=name;a.click()}
function info(r){return {name:r.line?.ko,id:r.id,op:r.operator?.ko,place:r.regionKo||r.regionId,region:r.regionId,mode:r.mode,color:r.color||r.lineColor,no:r.routeNumber,label:r.categoryKo||r.category,draft:r.releaseStatus!=='verified',raw:r}}
const options=(a,v)=>a.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(t)+'</option>').join('')
function update(){
 $('count').textContent=queue.length;$('selected').textContent=fmt(selected.size)+'개 선택'
 $('export').disabled=!selected.size;$('all').checked=filtered.length>0&&filtered.every(r=>selected.has(r));$('all').indeterminate=!$('all').checked&&filtered.some(r=>selected.has(r))
}
function list(reset=true){
 if(reset){limit=80;$('list').scrollTop=0}
 const q=$('q').value.toLowerCase().trim()
 filtered=(working?queue:catalog).filter(r=>(!$('region').value||r.region===$('region').value)&&(!$('mode').value||mode(r.mode)===$('mode').value)&&(!q||[r.name,r.no,r.op,r.id,r.place].join(' ').toLowerCase().includes(q)))
 $('total').textContent=fmt(filtered.length)+'개 노선'
 $('list').innerHTML=filtered.slice(0,limit).map((r,i)=>'<div class="row '+(active===r?'on':'')+'" tabindex="0" role="button" data-i="'+i+'"><input type="checkbox" aria-label="'+esc(r.name)+' 선택" '+(selected.has(r)?'checked':'')+'>'+badge(r)+'<div class="name"><b>'+esc(r.name)+'</b><small>'+esc(r.place)+' · '+esc(r.op)+'</small></div></div>').join('')+(filtered.length>limit?btn('more','더 보기','','more'):'')+(filtered.length?'':'<div class="empty">표시할 노선이 없습니다.</div>')
 if($('more'))$('more').onclick=()=>{limit+=80;list(false)}
 icons();update()
}
$('list').onclick=e=>{
 const row=e.target.closest('.row');if(!row)return
 const r=filtered[row.dataset.i]
 if(e.target.type==='checkbox'){if(e.target.checked)selected.add(r);else selected.delete(r);update();return}
 show(r);if(innerWidth<760)$('detail').scrollIntoView({behavior:'smooth'})
}
$('list').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('.row'))e.target.click()}
$('all').onchange=()=>{for(const r of filtered)$('all').checked?selected.add(r):selected.delete(r);list(false)}
function filter(){list();if(!filtered.includes(active))show(filtered[0])}
function reset(){for(const k of ['region','mode','q'])$(k).value='';selected.clear();filter()}
$('reset').onclick=reset;$('region').onchange=$('mode').onchange=filter
let debounce;$('q').oninput=()=>{clearTimeout(debounce);debounce=setTimeout(filter,200)}
function view(work){
 if(!version)return
 working=work;$('browse').classList.toggle('active',!work);$('work').classList.toggle('active',work)
 $('title').textContent=work?'작업 목록':'노선 탐색'
 $('caption').textContent=work?'등록할 노선을 선택하고 검사를 거쳐 변경 파일을 내려받으세요.':'대한민국 '+fmt(catalog.length)+'개 노선 · 정식 정류장 '+fmt(version.counts.uniqueStops)+'개 · 정식 운행계통 '+fmt(version.counts.playableDirections)+'개'
 $('export').innerHTML=icon('package')+(work?'검사 및 PATCH 생성':'역추출 ZIP')
 active=null;reset()
}
$('work').onclick=()=>view(true);$('browse').onclick=()=>view(false)
function unpack(x){
 if(x.encoding==='subtype-route-gzip-v1'){const r=JSON.parse(new TextDecoder().decode(gunzipSync(Uint8Array.from(atob(x.data),c=>c.charCodeAt(0))))).route;check(r.id===x.routeId,'압축 ID 오류');return r}
 return x.route||x
}
async function get(r){
 if(r.raw)return r.raw
 check(/^data\/kr\/generated\/routes\/kr-[a-z0-9-]+\.json$/.test(r.src),'지원되지 않는 경로')
 const local=['kr-bus-chuncheon-250000100','kr-bus-seoul-100000024','kr-rail-urban-8247017'].includes(r.id)
 const res=await fetch(local?'./'+r.id+'.json?ref='+version.sha:'https://raw.githubusercontent.com/s3h0726/SUBTYPE/'+version.sha+'/'+r.src)
 check(res.ok,'노선 조회 실패 '+res.status)
 const x=unpack(await res.json());check(r.id===x.id,'노선 ID 불일치');return x
}
async function show(r){
 const token=++serial;active=r;route=null;tab=dir=0;list(false)
 $('detail').innerHTML='<div class="empty">'+(r?'노선과 정차 순서를 읽고 있습니다.':working?'신규 노선을 작성하거나 파일을 가져오세요.':'검색 조건에 맞는 노선이 없습니다.')+'</div>'
 if(!r)return
 try{const x=await get(r);if(token!==serial)return;route=x;render()}
 catch(e){if(token===serial)$('detail').innerHTML='<div class="empty">'+esc(e.message)+'<br>'+btn('retry','다시 시도')+'</div>';if($('retry'))$('retry').onclick=()=>show(r)}
}
function render(){
 const r=active,x=route,js=trips(x),j=js[dir],ss=j?.stations||x.stations||[],g=j?.geometry||x.geometry||[]
 const item=(a,b)=>'<div><span>'+esc(a)+'</span><b>'+esc(b||'—')+'</b></div>'
 let content=''
 if(tab===0){
 content='<div class="directions"><h3>운행 경로</h3><select id="direction" aria-label="운행계통">'+options(js.map((d,i)=>[i,(i+1)+' · '+(d.patternName?.ko||d.directionId)]),dir)+'</select></div><div class="map" id="map"></div><div class="metrics">'+item('기점',ss[0]?.ko)+item('종점',ss.at(-1)?.ko)+item('정차 수',ss.length+'개')+item('운행계통',js.length+'개')+'</div><h3>정차 순서</h3><div style="--h:'+color(r.color)+'">'+ss.map((s,i)=>'<div class="stop"><small>'+String(i+1).padStart(2,'0')+'</small><span class="dot"></span><b>'+esc(s.ko)+'</b><code>'+esc(s.id)+'</code></div>').join('')+'</div>'
 }else if(tab===1){
 content='<div class="grid">'+[['노선 ID',r.id],['지역',r.place],['운영사',r.op],['공동배차',x.operatorNamesKo?.join(', ')],['분류',r.label],['RGB',r.color],['상태',r.draft?'초안 · 시간표 미검증':'정식'],['운행계통',js.length],['원본 배치',r.origins?.join(', ')],['공개 파일',r.src],['출처',x.sourceRefs?.[0]?.url],['자료 기준일',x.sourceRefs?.[0]?.sourceDate]].map(([k,v])=>'<div class="label"><span>'+k+'</span>'+esc(v||'—')+'</div>').join('')+'</div>'
 }else content='<pre class="raw">'+esc(json(x))+'</pre>'
 $('detail').innerHTML='<div class="routehead"><div class="line">'+badge(r)+'<div><h2>'+esc(r.name)+'</h2><div class="meta">'+esc(r.op)+' · '+esc(r.place)+' <span class="pill">'+esc(r.label)+'</span>'+(r.draft?'<span class="pill">초안</span>':'')+'</div></div></div><div class="actions">'+(working?btn('edit','편집','pencil')+btn('remove','제외','trash-2'):btn('clone','복제','copy'))+btn('single','JSON','file-json')+'</div></div><div class="tabbar">'+['경로 및 정차지','노선 정보','원본 JSON'].map((v,i)=>btn('t'+i,v,'',i===tab?'active':'')).join('')+'</div><div class="inside">'+content+'</div>'
 for(let i=0;i<3;i++)$('t'+i).onclick=()=>{tab=i;render()}
 $('single').onclick=()=>download(x.id+'.json',json(x))
 if(!working)$('clone').onclick=()=>edit(structuredClone(x),null,r)
 else{$('edit').onclick=()=>edit(structuredClone(x),r);$('remove').onclick=()=>{queue=queue.filter(v=>v!==r);selected.delete(r);filter()}}
 if($('direction'))$('direction').onchange=e=>{dir=+e.target.value;render()}
 if(!tab)draw(g,ss,color(r.color))
 icons()
}
function draw(points,ss,c){
 const el=$('map')
 if(!points.length){el.innerHTML='<div class="empty">선형 정보가 없습니다.</div>';return}
 let w=el.clientWidth,h=el.clientHeight,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
 for(const [y,x] of points){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
 const scale=Math.min((w-70)/Math.max(.00001,(maxX-minX)*.8),(h-62)/Math.max(.00001,maxY-minY))
 const xy=([y,x])=>[w/2+(x-(minX+maxX)/2)*scale*.8,h/2-(y-(minY+maxY)/2)*scale].map(n=>+n.toFixed(2))
 const d='M'+points.map(xy).join('L')
 let z=1,dx=0,dy=0,start
 const pos=ss.map(s=>xy(points[s.geometryIndex]||[s.latitude,s.longitude]))
 el.innerHTML='<svg class="track" aria-label="정차지와 실제 선형" viewBox="0 0 '+w+' '+h+'"><g id="track"><path d="'+d+'" fill="none" stroke="white" stroke-width="8" stroke-linejoin="round"/><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="4" stroke-linejoin="round"/>'+pos.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="3.4" fill="white" stroke="'+c+'" stroke-width="2"><title>'+esc(ss[i].ko)+'</title></circle>').join('')+[0,pos.length-1].filter(i=>pos[i]).map((i,k)=>{const [x,y]=pos[i];return '<circle cx="'+x+'" cy="'+y+'" r="7" fill="'+c+'" stroke="white" stroke-width="2"/><text x="'+x+'" y="'+(y+(k?23:-13))+'" text-anchor="'+(x<w*.28?'start':x>w*.72?'end':'middle')+'" style="font-size:13px;fill:#17373b;font-weight:bold;paint-order:stroke;stroke:white;stroke-width:4">'+esc(ss[i].ko)+'</text>'}).join('')+'</g></svg><div class="stamp">경로 선형 · 북쪽 기준</div><div class="controls">'+btn('plus','','plus')+btn('minus','','minus')+btn('fit','','maximize')+'</div>'
 function move(){$('track').setAttribute('transform','translate('+(dx+w*(1-z)/2)+' '+(dy+h*(1-z)/2)+') scale('+z+')')}
 $('plus').onclick=()=>{z=Math.min(12,z*1.4);move()};$('minus').onclick=()=>{z=Math.max(.6,z/1.4);move()};$('fit').onclick=()=>{z=1;dx=dy=0;move()}
 for(const [k,t] of [['plus','확대'],['minus','축소'],['fit','전체 보기']])$(k).title=t
 el.onpointerdown=e=>{if(!e.target.closest('button')){start=[e.clientX-dx,e.clientY-dy];el.setPointerCapture(e.pointerId)}}
 el.onpointermove=e=>{if(start){dx=e.clientX-start[0];dy=e.clientY-start[1];move()}}
 el.onlostpointercapture=()=>start=null
}

const fields='id regionId regionKo municipalityKo mode number line operatorId operator coOperators category categoryKo color url license date journey pattern direction trip order stopId ko original lat lon path'.split(' ')
const defaults=Object.assign(Object.fromEntries(fields.map(k=>[k,''])),{mode:'bus',category:'city_bus',color:'#00775A',direction:'forward',order:'1'})
function flat(rows){
 const groups=new Map()
 for(const v of rows){
 const r={...defaults,...v};check(r.id&&r.journey,'id와 journey 열이 필요합니다.')
 if(!groups.has(r.id))groups.set(r.id,new Map())
 const g=groups.get(r.id);if(!g.has(r.journey))g.set(r.journey,[]);g.get(r.journey).push(r)
 }
 return [...groups].map(([id,dirs])=>{
 const a=dirs.values().next().value[0]
 check(a.url?.startsWith('https://')&&a.license&&/^\d{4}-\d\d-\d\d$/.test(a.date),'출처·이용 조건·날짜를 확인하세요.')
 const r={schemaVersion:2,id,countryId:'kr',regionId:a.regionId,regionKo:a.regionKo,mode:a.mode,category:a.category,normalizedCategory:a.category,categoryKo:a.categoryKo,regionalCategory:a.categoryKo,line:{ko:a.line},operatorId:a.operatorId,operator:{ko:a.operator},color:a.color,geometryReady:true,releaseStatus:'verified',sourceRefs:[{url:a.url,license:a.license,sourceDate:a.date}],operationalEvidence:{url:a.url,checkedAt:a.date},verifiedJourneys:[]}
 if(a.number)r.routeNumber=r.originalRouteNumber=String(a.number)
 if(a.municipalityKo)r.municipalityKo=a.municipalityKo
 if(a.coOperators)r.operatorNamesKo=[...new Set([a.operator,...a.coOperators.split('|')])]
 for(const [uid,group] of dirs){
 const stations=[],geometry=[],directedSegments=[]
 group.sort((a,b)=>a.order-b.order)
 const base=group[0]
 check(base.trip&&base.direction&&group.length>=2,uid+' 운행 근거·방향·정차 수 확인')
 group.forEach((s,i)=>{
 check(+s.order===i+1&&s.stopId&&s.ko,uid+' 정차 순서 또는 이름 오류')
 for(const k of fields.slice(0,16))check(!s[k]||s[k]===a[k],id+' 공통 열 불일치 '+k)
 stations.push({id:String(s.stopId),ko:s.ko,sourceName:s.original||s.ko,latitude:+s.lat,longitude:+s.lon,geometryIndex:Math.max(0,geometry.length-1),sourceStationOrder:i+1})
 if(i===group.length-1){check(!s.path,'종점 path는 비워야 합니다.');return}
 const pts=typeof s.path==='string'?JSON.parse(s.path):s.path
 check(pts?.length>=2&&(!i||json(geometry.at(-1))===json(pts[0])),uid+' 경로 단절 '+s.order)
 directedSegments.push({fromStationId:String(s.stopId),toStationId:String(group[i+1].stopId),geometry:pts})
 for(const p of pts.slice(i?1:0))geometry.push(p)
 })
 const pattern=base.pattern||stations.at(-1).ko+' 방면'
 r.verifiedJourneys.push({id:uid,patternId:uid,patternName:{ko:pattern},directionId:base.direction,tripIds:[String(base.trip)],stations,geometry,directedSegments,service:{id:uid,nameKo:pattern,stops:stations.map(s=>s.id)}})
 }
 const j=r.verifiedJourneys[0];return {...r,stations:j.stations,geometry:j.geometry}
 })
}
function enqueue(records,replace){
 const next=records.map(info)
 check(next.length&&next.every(v=>v.name&&v.id&&trips(v.raw).length),'노선 원본과 계통을 확인하세요.')
 const retained=queue.filter(x=>x!==replace)
 check(new Set(retained.concat(next).map(r=>r.id)).size===retained.length+next.length,'작업 목록에 같은 ID가 있습니다.')
 queue=retained.concat(next);close();view(true);selected=new Set(next);show(next[0]);toast(next.length+'개 노선을 작업 목록에 저장했습니다.')
}
function edit(x={},replace,from){
 const fresh=!x.id
 const regions=[...new Map(catalog.map(r=>[r.region,r.place])).entries()]
 const uniq=k=>[...new Set(catalog.map(r=>r[k]).filter(Boolean))].sort().map(v=>[v,v])
 const defs=[['id','노선 ID',from?'':x.id],['ko','노선 한글명',x.line?.ko],['number','노선 번호',x.routeNumber],['region','지역',x.regionId,regions],['mode','교통수단',x.mode||'bus',uniq('mode')],['category','분류',x.category||'city_bus',uniq('cat')],['kind','하위 분류',x.categoryKo],['color','RGB',color(x.color||x.lineColor)],['oid','운영사 ID',from?.oid||x.operatorId],['operator','운영사 한글명',from?.op||x.operator?.ko],['url','운행 근거 URL',from?'':x.operationalEvidence?.url],['date','확인일 YYYY-MM-DD',from?'':x.operationalEvidence?.checkedAt],['license','이용 조건',from?'':x.sourceRefs?.[0]?.license]]
 const guide='계통별 JSON 배열을 입력하세요. 각 행의 path에는 다음 정류장까지 실제 선형을 [위도, 경도] 배열로 넣고 종점은 비웁니다.'
 const sample=[1,2].map(n=>({journey:'',pattern:'',direction:'forward',trip:'',order:n,stopId:'',ko:'',lat:'',lon:'',path:n===1?[]:''}))
 pop(from?'기존 노선 복제':fresh?'신규 노선 작성':'노선 편집','<div class="grid">'+defs.map(([k,t,v,opt])=>'<label><span>'+t+'</span>'+(opt?'<select id="f'+k+'">'+options(opt,v)+'</select>':'<input id="f'+k+'" value="'+esc(v)+'">')+'</label>').join('')+'</div><p>'+(fresh?guide:'계통 JSON에서 정류장, 방향, 구간 선형, 실제 tripIds를 확인하세요. 첫 계통은 대표 경로로 동기화됩니다.')+'</p><textarea aria-label="계통 데이터" id="journeys" spellcheck="false">'+esc(json(fresh?sample:trips(x)))+'</textarea><label class="line"><input type="checkbox" id="proof">출처와 현재 운행·방향·정류장·실제 선형을 확인했습니다.</label>',btn('save','작업 목록에 저장','check','solid'))
 $('save').onclick=()=>{
 const v=Object.fromEntries(defs.map(([k])=>[k,$('f'+k).value.trim()]))
 check($('proof').checked,'운행 근거와 실제 경로를 확인하세요.')
 check(/^kr-[a-z0-9-]+$/.test(v.id)&&!v.id.startsWith('kr-bus-chuncheon-')&&!catalog.some(r=>r.id===v.id),'새로운 정식 노선 ID를 입력하세요. 예시 kr-bus-기관영문-번호')
 check(v.ko&&v.oid&&v.operator&&v.license&&/^https:\/\/\S+$/.test(v.url)&&/^\d{4}-\d\d-\d\d$/.test(v.date),'노선명·운영사·공식 HTTPS 출처·확인일·이용 조건을 입력하세요.')
 const data=JSON.parse($('journeys').value),place=$('fregion').selectedOptions[0].text
 if(fresh){enqueue(flat(data.map(s=>({...s,id:v.id,line:v.ko,number:v.number,mode:v.mode,category:v.category,regionId:v.region,regionKo:place,operator:v.operator,operatorId:v.oid,categoryKo:v.kind,color:v.color,url:v.url,date:v.date,license:v.license}))));return}
 const changed=x.id!==v.id
 const js=data.map((j,i)=>{
 const uid=changed?v.id+'-direction-'+(i+1):j.id
 if(changed){j.id=j.patternId=uid}
 j.service={...j.service,id:changed?uid:j.service?.id||uid,nameKo:j.patternName.ko,stops:j.stations.map(s=>s.id)}
 return j
 })
 const first=js[0]
 check(first,'계통이 필요합니다.')
 for(const key of ['draftJourneys','mergedRecords','mergeIntoRouteId','operationalEvidenceByJourney','canonicalLineId'])delete x[key]
 if(v.operator!==x.operator?.ko)delete x.operatorNamesKo
 Object.assign(x,{id:v.id,countryId:'kr',schemaVersion:2,regionId:v.region,regionKo:place,mode:v.mode,category:v.category,normalizedCategory:v.category,categoryKo:v.kind,regionalCategory:v.kind,operator:{...x.operator,ko:v.operator},operatorId:v.oid,line:{...x.line,ko:v.ko},color:v.color,releaseStatus:'verified',geometryReady:true,verifiedJourneys:js,stations:first.stations,geometry:first.geometry,directedSegments:first.directedSegments,services:js.map(j=>j.service),sourceRefs:[{url:v.url,license:v.license,sourceDate:v.date}],operationalEvidence:{url:v.url,checkedAt:v.date}})
 if(v.number)x.routeNumber=x.originalRouteNumber=v.number
 else{delete x.routeNumber;delete x.originalRouteNumber}
 if('lineColor' in x)x.lineColor=v.color
 enqueue([x],replace)
 }
}
$('add').onclick=()=>{check(version,'목록을 먼저 불러오세요.');edit()}
$('upload').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';const rows=[],records=[]
 for(const file of files){
 const text=(await file.text()).replace(/^\uFEFF/,'')
 let data
 if(/\.csv$/i.test(file.name)){const csv=Papa.parse(text,{header:true,skipEmptyLines:'greedy'});check(!csv.errors.length,file.name+' CSV 오류 '+csv.errors[0]?.message);data=csv.data}
 else if(/\.xml$/i.test(file.name)){const doc=new DOMParser().parseFromString(text,'application/xml');check(!doc.querySelector('parsererror'),'XML 문법 오류');data=[...doc.documentElement.children].map(row=>Object.fromEntries([...row.attributes,...row.children].map(f=>[f.localName,f.value??f.textContent])))}
 else{const obj=JSON.parse(text);data=Array.isArray(obj)?obj:obj.routes||[obj]}
 for(const x of data){if(x.route||x.encoding||x.verifiedJourneys||x.draftJourneys)records.push(unpack(x));else rows.push(x)}
 }
 if(rows.length){
 const unknown=Object.keys(rows[0]).filter(k=>!fields.includes(k))
 if(unknown.length){
 pop('외부 필드 연결',unknown.map((k,i)=>'<label class="label"><span>'+esc(k)+'</span><select id="m'+i+'"><option value="">제외</option>'+options(fields.map(v=>[v,v]))+'</select></label>').join(''),btn('mapOk','적용','','solid'))
 $('mapOk').onclick=()=>enqueue(records.concat(flat(rows.map(x=>{const y={...x};unknown.forEach((k,i)=>{const key=$('m'+i).value;if(key)y[key]=x[k]});return y}))))
 return
 }
 records.push(...flat(rows))
 }
 enqueue(records)
}
$('templates').onclick=()=>download('SUBTYPE_templates.zip',zipSync({'route_template.csv':strToU8('\ufeff'+Papa.unparse([defaults])),'route_template.json':strToU8(json([defaults])),'README.txt':strToU8('한 행은 한 정차입니다. id는 kr-로 시작합니다. journey는 고유 계통 ID, trip은 운행 근거, order는 1부터 연속입니다. path에는 다음 정차지까지 실제 [[위도,경도],...]를 넣고 마지막은 비우세요. 날짜 YYYY-MM-DD, 색상 #RRGGBB. 공동배차명은 |로 구분합니다.')}))
$('guide').onclick=()=>pop('사용법','<h3>기존 노선에서 시작</h3><p>검색 후 노선을 누르면 실제 선형과 방향별 정차 순서가 표시됩니다. 복제로 새 ID를 만들거나 여러 노선을 체크해 역추출 ZIP을 받으세요. 초안은 실제 운행 근거와 선형을 확인한 후에만 정식 등록하세요.</p><h3>신규·대량 입력</h3><p>신규 노선에서 직접 작성하거나 양식 ZIP을 내려받아 CSV, JSON 또는 같은 열 구조의 XML을 가져오세요. 정차 순서는 방향별 1부터 시작합니다. 출처와 이용 권한은 직접 확인해야 합니다.</p><h3>저장소 반영</h3><p>작업 목록에서 등록할 노선을 체크한 뒤 검사 및 PATCH 생성을 누르세요. 기준 SHA와 변경 전 해시를 확인하고 PATCH 내부만 저장소에 반영하세요. 전체 재빌드와 게임 완주는 별도 검사입니다.</p><div class="warning">한국 정식 버스·철도 신규 등록 전용입니다. 기존 ID 덮어쓰기와 자동 푸시는 지원하지 않습니다. 새로고침하면 임시 작업이 사라지므로 JSON을 저장하세요.</div>',btn('saveAll','작업 목록 JSON 저장','download'))
$('guide').addEventListener('click',()=>{$('saveAll').onclick=()=>download('routes.json',json(queue.map(r=>r.raw)));$('saveAll').disabled=!queue.length})
$('export').onclick=async()=>{
 const items=[...selected]
 if(!working){
 const f={},token=Symbol();window.extraction=token
 pop('선택한 노선 역추출','<p id="msg"></p><progress id="progress" max="'+items.length+'"></progress>')
 for(const [i,r] of items.entries()){
 if(!modal.open||window.extraction!==token||!$('msg'))return
 $('msg').textContent=(i+1)+' / '+items.length+' · '+r.name
 const x=await get(r);if(!modal.open||!$('progress'))return
 f['TEMPLATES/'+r.id+'.json']=strToU8(json(x));f['RELATED/'+r.id+'.json']=strToU8(json({...r,sha:version.sha}));$('progress').value=i+1
 }
 download('SUBTYPE_ROUTES.zip',zipSync(f));close();return
 }
 pop('등록 전 검사','<h3>'+items.length+'개 신규 노선</h3><p>기준 main · '+esc(version.sha.slice(0,10))+'<br>기존 ID는 보호합니다. 대용량 자료 처리는 수십 초가 걸릴 수 있습니다.</p><label class="line"><input type="checkbox" id="approve">동일 지역·운영사·번호의 다른 경로를 확인했으며 별도 등록합니다.</label>',btn('build','검사 및 생성','package','solid'))
 $('build').onclick=()=>{
 check(!version.stale,'main이 변경되어 새 배포가 필요합니다.');const approve=$('approve').checked
 pop('변경 파일 생성','<p id="msg">시작 중</p><progress max="100" id="progress"></progress>',btn('cancel','취소'))
 $('cancel').onclick=close
 job=new Worker('./worker.js',{type:'module'})
 job.onerror=e=>{fail(Error(e.message));job?.terminate()}
 job.onmessage=({data:d})=>{
 if(d.error){job.terminate();job=null;pop('등록 중단','<div class="warning">'+esc(d.error)+'</div><p>수정 후 다시 검사하세요. 기존 파일은 변경되지 않았습니다.</p>');return}
 if(!d.result){$('progress').value=d.value;$('msg').textContent=d.message;return}
 job.terminate();job=null
 const r=d.result
 pop('PATCH 준비 완료','<h3>'+fmt(r.before)+'개에서 '+fmt(r.after)+'개로 증가</h3><p>신규 '+r.changes.filter(x=>x[1]==='A').length+'개 · 수정 '+r.changes.filter(x=>x[1]==='M').length+'개 · SHA '+version.sha.slice(0,10)+'</p>'+r.warnings.map(x=>'<div class="warning">'+esc(x)+'</div>').join('')+'<pre class="raw">'+esc(r.changes.map(x=>x[1]+'  '+x[0]).join('\n'))+'</pre><p>정적 검사 완료 · 실제 게임과 배포는 별도 확인이 필요합니다.</p>',btn('saveZip','PATCH ZIP 다운로드','download','solid'))
 $('saveZip').onclick=()=>download('SUBTYPE_OUTPUT_'+version.sha.slice(0,8)+'.zip',d.zip)
 }
 job.postMessage({version,records:items.map(r=>r.raw),approve})
 }
}
async function init(){
 icons();version=await(await fetch('./version.json',{cache:'no-cache'})).json()
 $('version').textContent='main · '+version.sha.slice(0,7);$('source').href='https://github.com/s3h0726/SUBTYPE/tree/'+version.sha
 catalog=JSON.parse(new TextDecoder().decode(gunzipSync(new Uint8Array(await(await fetch('./catalog.bin?ref='+version.sha)).arrayBuffer()))))
 const preferred=['kr-bus-chuncheon-250000100','kr-bus-seoul-100000024','kr-rail-urban-8247017']
 const rank=r=>preferred.indexOf(r.id)<0?99:preferred.indexOf(r.id)
 catalog.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'ko',{numeric:true}))
 $('region').innerHTML+=options([...new Map(catalog.map(r=>[r.region,r.place]))].sort((a,b)=>a[1].localeCompare(b[1],'ko')))
 view(false)
 try{const res=await fetch('https://api.github.com/repos/s3h0726/SUBTYPE/commits/main');if(!res.ok)throw Error();if((await res.json()).sha!==version.sha){$('alert').hidden=false;$('alert').textContent='main이 갱신됐습니다. 현재 기준 파일을 덮어쓰지 말고 사이트 저장소에서 Actions를 다시 실행해 주세요.';$('build')?.setAttribute('disabled','');version.stale=true}}catch{$('alert').hidden=false;$('alert').textContent='최신 버전을 조회하지 못했습니다. 적용 전 표시된 SHA를 확인하세요.'}
}
init().catch(e=>{$('detail').innerHTML='<div class="empty">'+esc(e.message)+' · 새로고침하여 다시 시도하세요.</div>'})
