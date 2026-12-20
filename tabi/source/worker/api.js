const enc = new TextEncoder();
const id = () => crypto.randomUUID();
const now = () => Date.now();
const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))), b=>b.toString(16).padStart(2,'0')).join('');
async function pwHash(p,s) {
 const key = await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);
 return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(s),iterations:100000},key,256)),b=>b.toString(16).padStart(2,'0')).join('');
}
const same = (a,b) => {if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++) x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0};
const msg = (m,status=400) => {throw Object.assign(new Error(m),{status})};
const str = (x,max=200) => String(x??'').trim().slice(0,max);
const req = (x,max=200) => {let v=str(x,max);if(!v)msg('필수 항목을 입력하세요.');return v};
const date = x => {if(!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x)))msg('올바른 날짜를 입력하세요.');return x};
const int=(v,min,max)=>{let x=Number(v);if(!Number.isInteger(x)||x<min||x>max)msg('수치의 범위를 확인하세요.');return x};
const photoURL=x=>{let v=str(x,2000);if(v&&!/^https:\/\//i.test(v))msg('사진 URL은 HTTPS 주소만 가능합니다.');return v};
const coord=(x,limit)=>{if(x===null||x===undefined||x==='')return null;let v=Number(x);if(!Number.isFinite(v)||Math.abs(v)>limit)msg('좌표가 올바르지 않습니다.');return v};
const json=(x,status=200,headers={})=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
const secureURL=x=>{let v=str(x,2000);if(v&&!/^https?:\/\//i.test(v))msg('링크는 http 또는 https 주소를 입력하세요.');return v};
// Only store user-supplied, official Google Maps share links. Never fetch or scrape them.
function googleShareURL(value){
 if(!value)return '';
 const raw=String(value).trim();if(raw.length>3000)msg('Google 지도 공유 링크가 너무 깁니다.');
 let u;try{u=new URL(raw)}catch{msg('올바른 Google 지도 공유 링크를 입력하세요.')}
 const h=u.hostname,p=u.pathname,google=/^(www\.|maps\.)?google\.(com|co\.jp|co\.kr|com\.au|co\.uk)$/.test(h);
 const supported=(h==='maps.app.goo.gl'&&p.length>1)||(h==='goo.gl'&&p.startsWith('/maps/'))||(google&&(p==='/maps'||p.startsWith('/maps/')||(h.startsWith('maps.')&&p==='/')));
 if(u.protocol!=='https:'||u.username||u.password||u.port||!supported)msg('Google 지도에서 공유한 HTTPS 주소만 입력할 수 있습니다.');
 return u.href;
}
function googleDuration(v){return Math.round(parseFloat(String(v||'0').replace(/s$/,''))*1000)}
function decodePolyline(encoded){let i=0,lat=0,lng=0,path=[];const next=()=>{let b,r=0,shift=0;do{if(i>=encoded.length||shift>30)throw Error('Invalid polyline');b=encoded.charCodeAt(i++)-63;r|=(b&31)<<shift;shift+=5}while(b>=32);return (r&1)?~(r>>1):r>>1};while(i<encoded.length){lat+=next();lng+=next();path.push({lat:lat/1e5,lng:lng/1e5})}return path}
function googleError(e,status){const reason=e?.details?.find(d=>d.reason)?.reason||e?.status||'HTTP_'+status;let detail=String(e?.message||'').replace(/AIza[0-9A-Za-z_-]+/g,'[KEY]').slice(0,240);return {reason:reason.replace(/[^A-Z_0-9]/gi,'').slice(0,70),detail}}
async function googleRouteRequest(env,origin,destination,mode,departure){
 const key=env.GOOGLE_ROUTES_KEY||env.GOOGLE_MAPS_KEY;if(!key)return {ok:false,reason:'KEY_MISSING',detail:'Routes API 서버 키가 설정되지 않았습니다.'};
 const w=p=>({location:{latLng:{latitude:p.lat,longitude:p.lng}}});
 const payload={origin:w(origin),destination:w(destination),travelMode:mode==='WALKING'?'WALK':mode==='DRIVING'?'DRIVE':'TRANSIT',computeAlternativeRoutes:true,languageCode:'ko',regionCode:'JP',units:'METRIC',polylineQuality:'HIGH_QUALITY'};
 if(mode==='TRANSIT'&&departure)payload.departureTime=departure;
 try{const res=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':'routes.duration,routes.distanceMeters,routes.description,routes.polyline.encodedPolyline,routes.legs.steps.travelMode,routes.legs.steps.navigationInstruction,routes.legs.steps.transitDetails,routes.legs.steps.startLocation,routes.travelAdvisory.transitFare'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
 const j=await res.json();if(!res.ok)return {ok:false,...googleError(j.error,res.status)};
 const routes=(j.routes||[]).map(r=>({path:decodePolyline(r.polyline?.encodedPolyline||''),duration:googleDuration(r.duration),distance:r.distanceMeters||0,description:r.description||'',provider:'Google Routes REST',fare:r.travelAdvisory?.transitFare?.currencyCode==='JPY'?'¥'+(r.travelAdvisory.transitFare.units||0):'',steps:(r.legs||[]).flatMap(l=>(l.steps||[]).map(s=>{const t=s.transitDetails,stop=t?.stopDetails,line=t?.transitLine;const p=s.startLocation?.latLng;return{text:t?((line?.nameShort||line?.name||'대중교통')+' · '+(stop?.departureStop?.name||'승차')+' → '+(stop?.arrivalStop?.name||'하차')+(t.headsign?' · '+t.headsign+' 방면':'')+(t.stopCount?' · '+t.stopCount+'개 정거장':'')):(s.navigationInstruction?.instructions||'도보 이동'),start:p?{lat:p.latitude,lng:p.longitude}:null,mode:s.travelMode}}))})).filter(r=>r.path.length>1&&r.duration>0);
 return routes.length?{ok:true,routes}:{ok:false,reason:'ZERO_RESULTS',detail:'해당 출발 시각에 조회 가능한 경로가 없습니다.'};
 }catch(e){return{ok:false,reason:'NETWORK_ERROR',detail:'Routes API와 서버 연결에 실패했습니다.'}}
}
const JAPAN_PROVIDER='Japan Transit';
const japanPoint=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180?{lat:p.lat,lng:p.lon}:null;
function geoDistance(a,b){const r=Math.PI/180,d=(b.lat-a.lat)*r,e=(b.lng-a.lng)*r;return 12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin(d/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(e/2)**2)))}
function japanOptions(j,departure){
 const ms=Date.parse(departure),local=new Date(ms+32400000).toISOString(),date=local.slice(0,10).replaceAll('-',''),base=Date.parse(local.slice(0,10)+'T00:00:00+09:00'),requested=(ms-base)/1000;
 if(j.date!==date||j.timezone!=='Asia/Tokyo'||!Array.isArray(j.options))return [];
 const clock=s=>{if(!Number.isFinite(s))return '';const n=Math.floor(s/60),d=Math.floor(n/1440),m=((n%1440)+1440)%1440;return (d>0?'+'+d+'일 ':'')+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
 const iso=s=>new Date(base+s*1000).toISOString();
 const output=[];
 for(const o of j.options.slice(0,8)){
  const q=o.journey;if(!q||!Array.isArray(q.legs)||!q.legs.some(l=>l.kind==='transit')||!Number.isFinite(q.arrivalSecs)||!Number.isFinite(q.departureSecs)||q.arrivalSecs<=requested||q.arrivalSecs-requested>86400)continue;
  const raw=o.map?.segments;if(!Array.isArray(raw))continue;
  const pts=new Map((o.map?.points||[]).map(p=>[p.id,p]));
  const segments=raw.map(s=>({path:(s.polyline||[]).map(japanPoint).filter(Boolean),approximate:!['osmWalk','gtfsShape','gsiRailCenterline','openRailwayMap'].includes(s.geometrySource),kind:s.kind,source:s.geometrySource})).filter(s=>s.path.length>1);
  const path=segments.flatMap(s=>s.path);if(path.length<2||path.length>8000)continue;
  const access=Math.max(0,Number(q.accessWalkSecs)||0),egress=Math.max(0,Number(q.egressWalkSecs)||0),train=q.legs.filter(l=>l.kind==='transit'),first=train[0],last=train.at(-1),steps=[];
  const add=(text,mode,start)=>steps.push({text:str(text,500),mode,start:japanPoint(pts.get(start))});
  const walkMin=n=>Math.max(1,Math.ceil(n/60))+'분';
  if(access)add('출발지 → '+(first.from?.name||'승차역')+' · 도보 약 '+walkMin(access),'WALK','origin');
  for(const l of q.legs){
   const from=l.from?.name||'승차',to=l.to?.name||'하차',platform=l.from?.platformCode?' · '+l.from.platformCode+'번 승강장':'';
   if(l.kind==='transit')add(clock(l.departureSecs)+' 출발 · '+(l.routeName||'대중교통')+' · '+from+' → '+to+platform+(l.headsign?' · '+l.headsign+' 방면':'')+' · '+clock(l.arrivalSecs)+' 도착'+(l.headwayBased?' (배차 간격 기준)':''),'TRANSIT',l.from?.id);
   else if(l.kind==='walk')add('환승 도보 · '+from+' → '+to+(Number.isFinite(l.arrivalSecs-l.departureSecs)?' · 약 '+walkMin(l.arrivalSecs-l.departureSecs):''),'WALK',l.from?.id);
  }
  if(egress)add((last.to?.name||'하차역')+' → 목적지 · 도보 약 '+walkMin(egress),'WALK',last.to?.id);
  const feedIds=new Set(train.flatMap(l=>l.feedIds||[])),feeds=(j.coverage?.feeds||[]).filter(f=>feedIds.has(f.feedId));
  const credits=[...new Set(feeds.map(f=>str(f.name,240)).filter(Boolean))];
  if(segments.some(s=>['osmWalk','openRailwayMap'].includes(s.source)))credits.push('© OpenStreetMap contributors');
  if(segments.some(s=>s.source==='openRailwayMap'))credits.push('OpenRailwayMap');
  if(segments.some(s=>s.source==='gsiRailCenterline'))credits.push('国土地理院 (GSI) 鉄道中心線');
  const fare=q.fare,price=fare&&Number.isFinite(fare.ticket)&&fare.ticket>0&&(fare.currency==='JPY'||!fare.currency)?'¥'+fare.ticket+' (제공된 승차권 요금)':'';
  output.push({provider:JAPAN_PROVIDER,path,segments,duration:Math.round((q.arrivalSecs-requested)*1000),distance:Math.round(segments.reduce((sum,s)=>sum+s.path.slice(1).reduce((n,p,i)=>n+geoDistance(s.path[i],p),0),0)),departureTime:iso(Math.max(requested,q.departureSecs-access)),arrivalTime:iso(q.arrivalSecs),firstBoardTime:iso(q.departureSecs),description:train.map(l=>l.routeName||'대중교통').join(' → '),transferCount:Math.max(0,train.length-1),fare:price,steps,approximate:segments.some(s=>s.approximate),credits,stale:feeds.some(f=>f.stale),queriedAt:new Date().toISOString()});
 }
 return output.sort((a,b)=>a.duration-b.duration).slice(0,4);
}
async function japanRouteRequest(origin,destination,departure){
 const dep=departure||new Date().toISOString(),local=new Date(Date.parse(dep)+32400000).toISOString(),u=new URL('https://api.transit.ls8h.com/api/v1/guidance/plan');
 u.search=new URLSearchParams({from:'geo:'+origin.lat+','+origin.lng,to:'geo:'+destination.lat+','+destination.lng,date:local.slice(0,10).replaceAll('-',''),time:local.slice(11,19),type:'departure',numItineraries:'4'}).toString();
 try{const res=await fetch(u.toString(),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(16000)});if(!res.ok)return {ok:false,reason:'HTTP_'+res.status};const j=await res.json(),routes=japanOptions(j,dep);return routes.length?{ok:true,routes}:{ok:false,reason:'ZERO_RESULTS'};}catch{return {ok:false,reason:'NETWORK_ERROR'}}
}
async function queryRoute(env,a,b,mode,depart){
 if(mode!=='TRANSIT')return googleRouteRequest(env,a,b,mode,depart);
 const japan=await japanRouteRequest(a,b,depart);if(japan.ok)return japan;
 const google=await googleRouteRequest(env,a,b,mode,depart);
 return google.ok?google:{...google,diagnostics:['Japan Transit: '+japan.reason,'Google Routes REST: '+google.reason+(google.detail?' · '+google.detail:'')]};
}
// Store only the chosen itinerary (not raw feeds/timetable datasets).
function routeSnapshot(v){
 if(!v||v.provider!==JAPAN_PROVIDER||!Array.isArray(v.segments)||!Array.isArray(v.steps)||!Number.isFinite(v.duration)||v.duration<=0||v.duration>86400000)return '';
 const cleanPoint=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180?{lat:p.lat,lng:p.lng}:null;
 const segments=v.segments.slice(0,60).map(s=>({path:Array.isArray(s.path)?s.path.slice(0,8000).map(cleanPoint).filter(Boolean):[],approximate:!!s.approximate,kind:str(s.kind,20),source:str(s.source,40)})).filter(s=>s.path.length>1);
 const path=segments.flatMap(s=>s.path);if(path.length<2||path.length>8000)return '';
 const r={provider:JAPAN_PROVIDER,segments,duration:v.duration,distance:Math.max(0,Math.min(3000000,Number(v.distance)||0)),description:str(v.description,800),fare:str(v.fare,100),departureTime:str(v.departureTime,40),arrivalTime:str(v.arrivalTime,40),firstBoardTime:str(v.firstBoardTime,40),steps:v.steps.slice(0,60).map(s=>({text:str(s.text,500),mode:str(s.mode,20),start:cleanPoint(s.start)})),transferCount:Math.max(0,Math.min(50,Number(v.transferCount)||0)),approximate:segments.some(s=>s.approximate),credits:Array.isArray(v.credits)?v.credits.slice(0,30).map(c=>str(c,240)):[],stale:!!v.stale,queriedAt:str(v.queriedAt,40)};
 const json=JSON.stringify(r);return json.length<=350000?json:'';
}

const allowedOrigin='https://cndgusrla-cell.github.io';
// Retrieve fresh Google Places photos only on demand; never persist photo URLs or media.
async function placePhotoRequest(env,item,index=0){
 const key=env.GOOGLE_MAPS_KEY;if(!key)return {ok:false,reason:'KEY_MISSING'};
 const call=async(url,fields,body)=>{const r=await fetch(url,{method:body?'POST':'GET',headers:{'X-Goog-Api-Key':key,...(fields?{'X-Goog-FieldMask':fields}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error('HTTP_'+r.status);return r.json()};
 try{
 let photos=[],nearbyName='';
 if(item.place_id&&/^[A-Za-z0-9_-]+$/.test(item.place_id)){const p=await call('https://places.googleapis.com/v1/places/'+encodeURIComponent(item.place_id),'photos');photos=p.photos||[]}
 else if(Number.isFinite(item.lat)&&Number.isFinite(item.lng)&&item.address){
 const found=await call('https://places.googleapis.com/v1/places:searchText','places.id,places.location,places.photos',{textQuery:item.address,languageCode:'ja',regionCode:'JP',pageSize:3,locationBias:{circle:{center:{latitude:item.lat,longitude:item.lng},radius:500}}});
 const best=(found.places||[]).filter(p=>p.location&&Math.hypot((p.location.latitude-item.lat)*111000,(p.location.longitude-item.lng)*90000)<1000).sort((a,b)=>Math.hypot(a.location.latitude-item.lat,a.location.longitude-item.lng)-Math.hypot(b.location.latitude-item.lat,b.location.longitude-item.lng))[0];photos=best?.photos||[];
 }
 // Some intersections and neighborhoods have no Place photos. Only use a nearby,
 // named real place's photo as a clearly labeled vicinity preview.
 if(!photos.length&&Number.isFinite(item.lat)&&Number.isFinite(item.lng)){
 const near=await call('https://places.googleapis.com/v1/places:searchNearby','places.displayName,places.location,places.photos',{languageCode:'ko',regionCode:'JP',maxResultCount:12,rankPreference:'DISTANCE',locationRestriction:{circle:{center:{latitude:item.lat,longitude:item.lng},radius:225}}});
 const dist=p=>Math.hypot((p.location.latitude-item.lat)*111000,(p.location.longitude-item.lng)*90000);
 const match=(near.places||[]).filter(p=>p.photos?.length&&p.displayName?.text&&p.location&&dist(p)<=245).sort((a,b)=>dist(a)-dist(b))[0];
 if(match){photos=match.photos;nearbyName=match.displayName.text}
 }
 const photo=photos[index];if(!photo)return {ok:false,reason:'NO_PHOTOS'};
 if(!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photo.name||''))return {ok:false,reason:'NO_PHOTOS'};
 const media=await call('https://places.googleapis.com/v1/'+photo.name+'/media?maxWidthPx=640&skipHttpRedirect=true');
 if(!/^https:\/\//i.test(media.photoUri||''))return {ok:false,reason:'NO_PHOTOS'};
 return {ok:true,url:media.photoUri,authors:(photo.authorAttributions||[]).map(a=>({name:str(a.displayName,200),uri:/^https:\/\//i.test(a.uri||'')?a.uri:''})).filter(a=>a.name),provider:'Google Maps',nearbyName,more:photos.length>index+1};
 }catch(e){return {ok:false,reason:'PHOTO_SERVICE_UNAVAILABLE'}}
}
const PREP_TASKS=[
 ['출입국','여권 원본 및 유효기간 확인','여행 기간과 체류 자격 확인. 여권 번호가 담긴 사진은 불필요하게 공유하지 않기.'],
 ['출입국','왕복 항공권·탑승 시간 및 터미널 확인','항공사 앱/메일 확인, 귀국편 터미널도 별도 확인.'],
 ['출입국','숙소 주소·연락처 및 예약 확인','일본어 주소를 오프라인에서도 확인할 수 있도록 저장.'],
 ['출입국','Visit Japan Web 등록 또는 현장 신고 준비','선택 사항. 입국·세관 절차용 QR은 공식 사이트에서 확인.'],
 ['출입국','여행자보험 가입 여부 확인','증권과 긴급 연락처를 저장.'],
 ['결제·교통','일본 엔화 현금 준비','작은 가게, 현금 충전 및 비상용.'],
 ['결제·교통','해외 결제 카드 및 수수료 확인','해외 결제 차단 해제, 예비 카드 준비.'],
 ['결제·교통','Apple Wallet Suica/PASMO 또는 실물 IC카드','아이폰 지갑에 일본 교통카드 추가·충전 테스트. 일반 Apple Pay 카드 태그와 다름.'],
 ['결제·교통','공항 왕복 교통편 결정','특급열차·리무진 버스는 별도 티켓을 확인.'],
 ['결제·교통','현지 대중교통 동선 및 마지막 열차 확인','일정의 경로 검색과 운행일 시간표를 확인.'],
 ['통신·전자기기','eSIM·유심 또는 로밍 준비','데이터 개통 방법과 사용 기간 확인.'],
 ['통신·전자기기','휴대폰 및 충전기·충전 케이블','휴대폰 충전과 긴급 연락용.'],
 ['통신·전자기기','110V A형 돼지코·전압 확인','일본은 100V, 플러그 A형이 일반적. 기기의 지원 전압 확인.'],
 ['통신·전자기기','보조배터리·기내 반입 규정 확인','위탁 금지 및 항공사별 배터리 규정 확인.'],
 ['통신·전자기기','Google 지도·번역 앱 오프라인 저장','일본어 번역과 숙소 주변 지도 저장.'],
 ['통신·전자기기','예약·교통 QR/티켓 오프라인 저장','인터넷 없이도 열 수 있도록 원본 앱/파일 준비.'],
 ['짐·생활','계절에 맞는 옷·속옷·양말','날씨 확인 후 준비. 겨울에는 외투·보온용품.'],
 ['짐·생활','편한 신발·접이식 우산','도보 이동과 갑작스러운 비 대비.'],
 ['짐·생활','세면도구·화장품·개인 위생용품','기내 액체류 반입 규정 확인.'],
 ['짐·생활','상비약·개인 복용약','일본 반입 규정 및 필요한 처방 증빙 확인.'],
 ['짐·생활','캐리어·가방·짐 잠금 및 네임택','수하물 크기와 무게, 항공사 규정 확인.'],
 ['짐·생활','휴지·물티슈·손소독제','이동 중 사용할 소형 휴대용품.'],
 ['출발 전','여권·휴대폰·지갑 최종 확인','원본 여권과 필수 물품은 몸에 지니기.'],
 ['출발 전','공항 이동 및 체크인 계획 확인','항공사 안내에 맞춰 탑승 수속 시간 잡기.'],
 ['출발 전','비상 연락처·숙소 주소 저장','동행자 연락처 및 일본 긴급번호 확인.'],
 ['출발 전','예약 취소·변경 정책 확인','예약 기한 및 날짜·이름 오류 점검.']
];
function reservationDrafts(items,trip){
 const d=day=>new Date(Date.parse(trip.start_date)+(day-1)*86400000).toISOString().slice(0,10);
 const drafts=[['항공권 · 왕복','항공',trip.start_date,'','항공사 예약 내역·탑승 안내 확인.',''],['숙소','숙소',trip.start_date,'','숙소 예약 확인서 및 체크인 정보.',''],['공항 이동편 · 왕복','교통',trip.start_date,'','특급/버스 선택 시 좌석 예약 확인. 일반열차 이용 시 해당 없음으로 변경.',''],['여행자보험','보험',trip.start_date,'','증권·긴급 연락처 확인.','']];
 for(const i of items){const t=i.title;
 if(/디즈니랜드|디즈니씨/i.test(t))drafts.push([t,'입장권',d(i.day),'https://www.tokyodisneyresort.jp/en/tdl/ticket/usage','티켓 유형·입장 시각 확인. QR은 방문일에만 표시될 수 있어 공식 앱 확인.',i.id]);
 else if(/도쿄타워.*전망대|씨캔들|스카이트리|teamlab|팀랩/i.test(t))drafts.push([t,'입장권',d(i.day),'','전망대·입장 시간 및 예약 필요 여부 확인.',i.id]);
 }
 return drafts;
}
const validBookingStatus=x=>{if(!['pending','booked','not_needed'].includes(x))msg('예약 상태를 확인하세요.');return x};
function reservationLink(x){const s=str(x,2500);if(!s)return '';try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw Error();return u.href}catch{msg('HTTPS 링크를 입력하세요.')}} 
const bookingKey=(tid,rid,fid)=>'reservation/'+tid+'/'+rid+'/'+fid;
async function api(request,env) {
 const u=new URL(request.url),path=u.pathname.replace(/^\/api/,'').split('/').filter(Boolean),method=request.method;
 const origin=request.headers.get('origin');
 const cors=origin===allowedOrigin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'x-tabi-session,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Vary':'Origin'}:{};
 if(method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 const out=(x,s=200)=>json(x,s,cors);
 if(origin&&origin!==allowedOrigin&&origin!==u.origin)return out({error:'허용되지 않은 출처입니다.'},403);
 if(!env.DB)return out({error:'데이터베이스 연결이 아직 준비되지 않았습니다.'},503);
 const db=env.DB, query=(sql,...args)=>db.prepare(sql).bind(...args), first=async(sql,...args)=>query(sql,...args).first(), all=async(sql,...args)=>(await query(sql,...args).all()).results, run=async(sql,...args)=>query(sql,...args).run();
 try{
 if(path[0]==='health')return out({ok:true,db:!!(await first('SELECT 1 AS ok'))});
 const body=method==='POST'||method==='PUT'?await request.json():{};
 if(path[0]==='login'&&method==='POST'){
 const name=req(body.name,80),password=req(body.password,200),ip=request.headers.get('cf-connecting-ip')||'unknown';
 const lock=await first('SELECT * FROM login_limits WHERE ip=?',ip);if(lock&&now()-lock.window_start<600000&&lock.attempts>=8)msg('로그인 시도가 너무 많습니다. 10분 뒤 다시 시도하세요.',429);
 await run('INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET attempts=CASE WHEN window_start < ? THEN 1 ELSE attempts+1 END, window_start=CASE WHEN window_start < ? THEN excluded.window_start ELSE window_start END',ip,now(),now()-600000,now()-600000);
 let user=await first('SELECT * FROM users WHERE name=?',name);
 if(!user&&name==='김충현'&&env.ADMIN_INITIAL_PASSWORD&&same(password,env.ADMIN_INITIAL_PASSWORD)){
 const salt=id();await run('INSERT OR IGNORE INTO users(id,name,salt,hash,role) VALUES(?,?,?,?,?)',id(),name,salt,await pwHash(password,salt),'admin');user=await first('SELECT * FROM users WHERE name=?',name);
 }
 if(!user||!same(await pwHash(password,user.salt),user.hash))msg('이름 또는 비밀번호가 맞지 않습니다.',401);
 await run('DELETE FROM login_limits WHERE ip=?',ip);await run('DELETE FROM sessions WHERE expires<?',now());
 const token=id()+id();await run('INSERT INTO sessions VALUES(?,?,?)',await hash(token),user.id,now()+7*86400000);
 return out({token,user:{id:user.id,name:user.name,role:user.role}});
 }
 const token=request.headers.get('x-tabi-session')||'';if(!token)msg('로그인이 필요합니다.',401);
 const user=await first('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?',await hash(token),now());if(!user)msg('로그인 시간이 만료되었습니다.',401);
 const admin=()=>{if(user.role!=='admin')msg('관리자 권한이 필요합니다.',403)};
 if(path[0]==='me')return out({user,mapsKey:env.GOOGLE_MAPS_KEY||''});
 if(path[0]==='logout'&&method==='POST'){await run('DELETE FROM sessions WHERE token_hash=?',await hash(token));return out({ok:true})}
 if(path[0]==='password'&&method==='POST'){
 const curr=await first('SELECT * FROM users WHERE id=?',user.id); if(!same(await pwHash(req(body.old,200),curr.salt),curr.hash))msg('현재 비밀번호가 올바르지 않습니다.');
 const p=req(body.password,200);if(p.length<6)msg('새 비밀번호는 6자리 이상으로 설정하세요.');
 const salt=id();await db.batch([query('UPDATE users SET salt=?,hash=? WHERE id=?',salt,await pwHash(p,salt),user.id),query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?',user.id,await hash(token))]);return out({ok:true});
 }
 if(path[0]==='users'){
 admin();if(method==='GET')return out({users:await all('SELECT id,name,role,created_at FROM users ORDER BY name'),members:await all('SELECT * FROM members')});
 if(method==='POST'){const name=req(body.name,80),password=req(body.password,200);if(password.length<6)msg('비밀번호는 6자리 이상으로 설정하세요.');if(await first('SELECT id FROM users WHERE name=?',name))msg('이미 등록된 이름입니다.');let uid=id(),salt=id();await run('INSERT INTO users(id,name,salt,hash) VALUES(?,?,?,?)',uid,name,salt,await pwHash(password,salt));return out({id:uid})}
 if(method==='PUT'){const uid=path[1],p=req(body.password,200);if(p.length<6)msg('비밀번호는 6자리 이상이어야 합니다.');if(uid===user.id)msg('내 비밀번호 변경을 이용하세요.');const salt=id();await db.batch([query('UPDATE users SET salt=?,hash=? WHERE id=? AND role<>?',salt,await pwHash(p,salt),uid,'admin'),query('DELETE FROM sessions WHERE user_id=?',uid)]);return out({ok:true})}
 if(method==='DELETE'){if(path[1]===user.id)msg('관리자는 삭제할 수 없습니다.');await run('DELETE FROM users WHERE id=? AND role<>?',path[1],'admin');return out({ok:true})}
 }
 if(path[0]!=='trips')msg('존재하지 않는 기능입니다.',404);
 if(!path[1]){
 if(method==='GET'){const sql=user.role==='admin'?'SELECT t.*, (SELECT COUNT(*) FROM members WHERE trip_id=t.id) AS member_count FROM trips t ORDER BY start_date':'SELECT t.*, (SELECT COUNT(*) FROM members WHERE trip_id=t.id) AS member_count FROM trips t JOIN members m ON t.id=m.trip_id WHERE m.user_id=? ORDER BY start_date';return out({trips:await all(sql,...(user.role==='admin'?[]:[user.id]))})}
 if(method==='POST'){admin();const a=date(body.start_date),b=date(body.end_date);if(b<a||Date.parse(b)-Date.parse(a)>60*86400000)msg('여행은 최대 61일로 지정할 수 있습니다.');const tid=id();await run('INSERT INTO trips VALUES(?,?,?,?,?,?,?)',tid,req(body.name,100),req(body.city,100),a,b,str(body.description,1000),now());return out({id:tid})}
 }
 const tid=path[1];const trip=await first('SELECT * FROM trips WHERE id=?',tid);if(!trip)msg('여행을 찾을 수 없습니다.',404);
 if(user.role!=='admin'&&!await first('SELECT user_id FROM members WHERE trip_id=? AND user_id=?',tid,user.id))msg('이 여행에 접근할 권한이 없습니다.',403);
 const touch=()=>run('UPDATE trips SET updated_at=? WHERE id=?',now(),tid);
 if(path[2]==='route-query'&&method==='POST'){
 const mode=req(body.mode,20);if(!['TRANSIT','WALKING','DRIVING'].includes(mode))msg('이동 수단을 확인하세요.');
 const parsePoint=p=>{const lat=coord(p?.lat,90),lng=coord(p?.lng,180);if(lat===null||lng===null)msg('좌표가 필요합니다.');return{lat,lng}};
 const a=parsePoint(body.origin),b=parsePoint(body.destination);
 let depart='';if(mode==='TRANSIT'&&body.departure){const d=new Date(body.departure);if(!Number.isFinite(d.getTime()))msg('출발 시각 오류');depart=d.toISOString()}
 const bucket=Math.floor(now()/3600000);const q=await run('INSERT INTO route_usage(user_id,time_bucket,requests) VALUES(?,?,1) ON CONFLICT(user_id,time_bucket) DO UPDATE SET requests=requests+1 WHERE requests<40',user.id,bucket);if(q.meta.changes===0)return out({ok:false,reason:'RATE_LIMIT',detail:'시간당 서버 경로 조회 한도(40회)에 도달했습니다. 잠시 후 다시 시도하세요.'});
 await run('DELETE FROM route_usage WHERE time_bucket<?',bucket-48);
 return out(await queryRoute(env,a,b,mode,depart));
 }
 
 if(!path[2]&&method==='GET')return out({trip,items:await all('SELECT * FROM items WHERE trip_id=? ORDER BY day,time,position',tid),routes:await all('SELECT * FROM routes WHERE trip_id=?',tid),tasks:await all('SELECT * FROM tasks WHERE trip_id=? ORDER BY updated_at',tid),prep_initialized:!!(await first('SELECT trip_id FROM prep_settings WHERE trip_id=?',tid)),reservations:await all('SELECT * FROM reservations WHERE trip_id=? ORDER BY visit_date,updated_at',tid),reservation_files:await all('SELECT * FROM reservation_files WHERE trip_id=? ORDER BY created_at',tid),expenses:await all('SELECT * FROM expenses WHERE trip_id=? ORDER BY date,updated_at',tid),members:await all('SELECT u.id,u.name FROM members m JOIN users u ON u.id=m.user_id WHERE trip_id=? ORDER BY name',tid)});
 if(!path[2]&&method==='PUT'){admin();const a=date(body.start_date),b=date(body.end_date);if(b<a||Date.parse(b)-Date.parse(a)>60*86400000)msg('여행 기간을 확인하세요.');const n=Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;if(await first('SELECT id FROM items WHERE trip_id=? AND day>?',tid,n))msg('기간을 줄이기 전에 범위를 벗어난 일정을 이동하세요.');await run('UPDATE trips SET name=?,city=?,start_date=?,end_date=?,description=?,updated_at=? WHERE id=?',req(body.name,100),req(body.city,100),a,b,str(body.description,1000),now(),tid);return out({ok:true})}
 if(!path[2]&&method==='DELETE'){admin();if(env.BUCKET){const files=await all('SELECT id,reservation_id FROM reservation_files WHERE trip_id=?',tid);for(const f of files)await env.BUCKET.delete(bookingKey(tid,f.reservation_id,f.id))}await run('DELETE FROM trips WHERE id=?',tid);return out({ok:true})}
 if(path[2]==='members'&&method==='PUT'){admin();const uid=req(body.user_id,80);if(body.assigned){if(!await first('SELECT id FROM users WHERE id=?',uid))msg('사용자를 찾을 수 없습니다.');await run('INSERT OR IGNORE INTO members VALUES(?,?)',tid,uid)}else await run('DELETE FROM members WHERE trip_id=? AND user_id=?',tid,uid);await touch();return out({ok:true})}
 if(path[2]==='items'&&path[3]&&path[4]==='photo'&&method==='GET'){
 const item=await first('SELECT * FROM items WHERE id=? AND trip_id=?',path[3],tid);if(!item)msg('일정이 없습니다.',404);
 return out(await placePhotoRequest(env,item,int(u.searchParams.get('index')||0,0,2)));
 }
 if(path[2]==='items'){
 const iid=path[3];if(method==='DELETE'){const it=await first('SELECT id FROM items WHERE id=? AND trip_id=?',iid,tid);if(!it)msg('일정이 없습니다.',404);await db.batch([query('DELETE FROM routes WHERE trip_id=? AND (from_id=? OR to_id=?)',tid,iid,iid),query('DELETE FROM items WHERE id=? AND trip_id=?',iid,tid)]);await touch();return out({ok:true})}
 if(method==='POST'||method==='PUT'){const day=int(body.day,1,Math.round((Date.parse(trip.end_date)-Date.parse(trip.start_date))/86400000)+1), time=str(body.time,5);if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))msg('시간을 확인하세요.');const lat=coord(body.lat,90),lng=coord(body.lng,180);if((lat===null)!==(lng===null))msg('위도와 경도를 함께 입력하세요.');const vals=[day,time,req(body.title,150),str(body.category,30)||'기타',str(body.notes,3000),str(body.address,300),str(body.place_id,300),lat,lng,photoURL(body.photo),int(body.cost||0,0,100000000),int(body.position||0,-100000,100000),now(),user.name];
 if(method==='POST'){const extra=[int(body.duration_minutes||0,0,1440),str(body.reservation_status,30),secureURL(body.reservation_url),body.completed?1:0];let newId=id();await run('INSERT INTO items(id,trip_id,day,time,title,category,notes,address,place_id,lat,lng,photo,cost,position,updated_at,updated_by,duration_minutes,reservation_status,reservation_url,completed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',newId,tid,...vals,...extra);await touch();return out({id:newId})}
 const prev=await first('SELECT * FROM items WHERE id=? AND trip_id=?',iid,tid);if(!prev)msg('일정이 없습니다.',404);if(Number(body.updated_at)!==prev.updated_at)msg('다른 팀원이 먼저 수정했습니다. 새로고침 후 다시 편집하세요.',409);
 const extra=[int(body.duration_minutes??prev.duration_minutes??0,0,1440),str(body.reservation_status??prev.reservation_status,30),secureURL(body.reservation_url??prev.reservation_url),body.completed===undefined?prev.completed:(body.completed?1:0)];const updated=await run('UPDATE items SET day=?,time=?,title=?,category=?,notes=?,address=?,place_id=?,lat=?,lng=?,photo=?,cost=?,position=?,updated_at=?,updated_by=?,duration_minutes=?,reservation_status=?,reservation_url=?,completed=? WHERE id=? AND trip_id=? AND updated_at=?',...vals,...extra,iid,tid,prev.updated_at);if(updated.meta.changes!==1)msg('다른 팀원이 먼저 수정했습니다.',409);
 if(prev.lat!==lat||prev.lng!==lng||prev.day!==day||prev.time!==time||prev.duration_minutes!==extra[0])await run('DELETE FROM routes WHERE trip_id=? AND (from_id=? OR to_id=?)',tid,iid,iid);await touch();return out({ok:true})
 }
 }
 if(path[2]==='routes'&&method==='DELETE'){await run('DELETE FROM routes WHERE trip_id=? AND from_id=? AND to_id=?',tid,path[3],path[4]);await touch();return out({ok:true})}
 if(path[2]==='routes'&&method==='POST'){
 const from=req(body.from_id,80),to=req(body.to_id,80),mode=req(body.mode,20),alt=int(body.alt||0,0,10);if(!['TRANSIT','WALKING','DRIVING'].includes(mode))msg('지원하지 않는 이동수단입니다.');const a=await first('SELECT * FROM items WHERE id=? AND trip_id=?',from,tid),b=await first('SELECT * FROM items WHERE id=? AND trip_id=?',to,tid);if(!a||!b||a.day!==b.day||from===to)msg('같은 날의 서로 다른 일정을 선택하세요.');const manual=int(body.manual_minutes||0,0,1440);const provider=manual?'manual':str(body.provider,80);const snapshot=mode==='TRANSIT'&&provider===JAPAN_PROVIDER&&!manual?routeSnapshot(body.snapshot):'';const share=mode==='TRANSIT'?googleShareURL(body.google_share_url):'';const shareNote=share?str(body.google_share_note,500):'';if(provider==='Google Maps link'&&!share)msg('공유 링크가 필요합니다.');if(share&&provider===JAPAN_PROVIDER&&!snapshot)msg('지도에 표시할 경로가 필요합니다.');await run('INSERT INTO routes(trip_id,from_id,to_id,mode,alt,departure,updated_at,manual_minutes,manual_notes,provider,transit_snapshot,google_share_url,google_share_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(trip_id,from_id,to_id) DO UPDATE SET mode=excluded.mode,alt=excluded.alt,departure=excluded.departure,updated_at=excluded.updated_at,manual_minutes=excluded.manual_minutes,manual_notes=excluded.manual_notes,provider=excluded.provider,transit_snapshot=excluded.transit_snapshot,google_share_url=excluded.google_share_url,google_share_note=excluded.google_share_note',tid,from,to,mode,alt,str(body.departure,40),now(),manual,str(body.manual_notes,1000),provider,snapshot,share,shareNote);await touch();return out({ok:true})
 }
 if(path[2]==='prep-init'&&method==='POST'){
 if(await first('SELECT trip_id FROM prep_settings WHERE trip_id=?',tid))return out({ok:true});
 const items=await all('SELECT * FROM items WHERE trip_id=?',tid),t=now(),q=[];
 const tasks=[...PREP_TASKS];if(items.some(i=>/디즈니/.test(i.title)))tasks.push(['결제·교통','Tokyo Disney Resort 공식 앱 및 티켓 등록','공식 앱 다운로드·로그인·QR 확인. 입장권/예약은 예약 탭에서 관리.']);
 if(items.some(i=>/가마쿠라|에노시마/.test(i.title)))tasks.push(['결제·교통','가마쿠라·에노시마 JR·에노덴 경로 확인','JR/에노덴 IC 카드 이용 구간과 에노시마 입장권을 구분.']);
 for(const [category,title,detail] of tasks)q.push(query('INSERT INTO tasks(id,trip_id,title,done,updated_at,updated_by,category,detail) SELECT ?,?,?,0,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM prep_settings WHERE trip_id=?) AND NOT EXISTS(SELECT 1 FROM tasks WHERE trip_id=? AND title=?)',id(),tid,title,t,user.name,category,detail,tid,tid,title));
 for(const [title,category,visit,url,notes,item] of reservationDrafts(items,trip))q.push(query('INSERT INTO reservations(id,trip_id,item_id,title,category,visit_date,status,url,notes,updated_at,updated_by) SELECT ?,?,?,?,?,?,\'pending\',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM prep_settings WHERE trip_id=?) AND NOT EXISTS(SELECT 1 FROM reservations WHERE trip_id=? AND title=?)',id(),tid,item||null,title,category,visit,url,notes,t,user.name,tid,tid,title));
 q.push(query('INSERT OR IGNORE INTO prep_settings VALUES(?,?)',tid,t));await db.batch(q);await touch();return out({ok:true});
 }
 if(path[2]==='reservations'){
 const rid=path[3];let res=rid?await first('SELECT * FROM reservations WHERE id=? AND trip_id=?',rid,tid):null;if(rid&&!res)msg('예약 항목이 없습니다.',404);
 if(path[4]==='files'){
 if(!env.BUCKET)msg('사진 저장소에 아직 연결되지 않았습니다.',503);const fid=path[5];
 if(method==='POST'&&!fid){
 const files=await all('SELECT id FROM reservation_files WHERE reservation_id=? AND trip_id=?',rid,tid);if(files.length>=6)msg('예약 한 건에는 사진 6장까지 저장할 수 있습니다.');
 const mime=str(body.mime,40);if(!['image/png','image/jpeg','image/webp'].includes(mime))msg('PNG, JPEG, WebP 이미지만 지원합니다.');
 const b64=String(body.base64||'');if(b64.length>11200000)msg('사진은 최대 8MB입니다.',413);let bytes;try{bytes=Uint8Array.from(atob(b64),x=>x.charCodeAt(0))}catch{msg('이미지를 읽을 수 없습니다.')}
 if(!bytes.length||bytes.length>8*1024*1024)msg('사진은 최대 8MB입니다.',413);
 const signature=mime==='image/png'&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71||mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||mime==='image/webp'&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';if(!signature)msg('이미지 형식이 올바르지 않습니다.');
 const f=id(),key=bookingKey(tid,rid,f),qr=reservationLink(body.qr_url);await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});try{await run('INSERT INTO reservation_files VALUES(?,?,?,?,?,?,?,?)',f,rid,tid,str(body.filename,180)||'예약 캡처',mime,bytes.length,qr,now())}catch(e){await env.BUCKET.delete(key);throw e}
 await touch();return out({id:f,qr_url:qr});
 }
 const f=await first('SELECT * FROM reservation_files WHERE id=? AND reservation_id=? AND trip_id=?',fid,rid,tid);if(!f)msg('저장된 사진이 없습니다.',404);
 if(method==='GET'){const obj=await env.BUCKET.get(bookingKey(tid,rid,fid));if(!obj)msg('사진 파일이 없습니다.',404);return new Response(obj.body,{headers:{'Content-Type':f.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...cors}})}
 if(method==='DELETE'){await env.BUCKET.delete(bookingKey(tid,rid,fid));await run('DELETE FROM reservation_files WHERE id=? AND trip_id=?',fid,tid);await touch();return out({ok:true})}
 }
 if(method==='DELETE'&&rid){const files=await all('SELECT id FROM reservation_files WHERE reservation_id=? AND trip_id=?',rid,tid);if(files.length&&!env.BUCKET)msg('사진 저장소에 연결되지 않았습니다.',503);for(const f of files)await env.BUCKET.delete(bookingKey(tid,rid,f.id));await run('DELETE FROM reservations WHERE id=? AND trip_id=?',rid,tid);await touch();return out({ok:true})}
 if(method==='PUT'&&rid&&body.status!==undefined&&Object.keys(body).length===1){await run('UPDATE reservations SET status=?,updated_at=?,updated_by=? WHERE id=? AND trip_id=?',validBookingStatus(body.status),now(),user.name,rid,tid);await touch();return out({ok:true})}
 if(method==='POST'||method==='PUT'&&rid){const item=body.item_id?req(body.item_id,80):null;if(item&&!await first('SELECT id FROM items WHERE id=? AND trip_id=?',item,tid))msg('연결할 일정을 확인하세요.');const args=[item,req(body.title,200),req(body.category,40),body.visit_date?date(body.visit_date):'',validBookingStatus(body.status||'pending'),reservationLink(body.url),str(body.notes,2000),now(),user.name];if(rid){await run('UPDATE reservations SET item_id=?,title=?,category=?,visit_date=?,status=?,url=?,notes=?,updated_at=?,updated_by=? WHERE id=? AND trip_id=?',...args,rid,tid);await touch();return out({id:rid})}else{const r=id();await run('INSERT INTO reservations(id,trip_id,item_id,title,category,visit_date,status,url,notes,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)',r,tid,...args);await touch();return out({id:r})}}
 }
 if(path[2]==='tasks'){
 if(method==='POST'){await run('INSERT INTO tasks(id,trip_id,title,done,updated_at,updated_by,category,detail) VALUES(?,?,?,?,?,?,?,?)',id(),tid,req(body.title,300),0,now(),user.name,str(body.category,40)||'직접 추가',str(body.detail,500));await touch();return out({ok:true})}
 if(method==='PUT'){await run('UPDATE tasks SET done=?,updated_at=?,updated_by=? WHERE id=? AND trip_id=?',body.done?1:0,now(),user.name,path[3],tid);await touch();return out({ok:true})}
 if(method==='DELETE'){await run('DELETE FROM tasks WHERE id=? AND trip_id=?',path[3],tid);await touch();return out({ok:true})}
 }
 if(path[2]==='expenses'){
 if(method==='POST'){await run('INSERT INTO expenses VALUES(?,?,?,?,?,?,?)',id(),tid,req(body.title,200),int(body.amount,1,100000000),req(body.payer,80),date(body.date),now());await touch();return out({ok:true})}
 if(method==='DELETE'){await run('DELETE FROM expenses WHERE id=? AND trip_id=?',path[3],tid);await touch();return out({ok:true})}
 }
 msg('존재하지 않는 기능입니다.',404);
 }catch(e){return out({error:e.status?e.message:'서버 처리 중 오류가 발생했습니다. 잠시 후 다시 시도하세요.'},e.status||500)}
}
