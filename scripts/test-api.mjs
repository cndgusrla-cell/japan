import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON;'+readFileSync('drizzle/0000_initial.sql','utf8')+readFileSync('drizzle/0001_planning.sql','utf8')+readFileSync('drizzle/0002_transit.sql','utf8')+readFileSync('drizzle/0003_google_share.sql','utf8')+readFileSync('drizzle/0004_preparation.sql','utf8'));
function prepared(sql,args=[]){return {bind(...a){return prepared(sql,a)},async first(){return sqlite.prepare(sql).get(...args)},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:r.changes}}}}}
const DB={prepare:sql=>prepared(sql),async batch(q){sqlite.exec('BEGIN');try{const res=[];for(const v of q)res.push(await v.run());sqlite.exec('COMMIT');return res}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const env={DB,ADMIN_INITIAL_PASSWORD:'TEST-ONLY-123',GOOGLE_MAPS_KEY:'test-only'};
async function api(path,method='GET',body,token,status=200,origin){const headers={};if(token)headers['X-Tabi-Session']=token;if(origin)headers.Origin=origin;let r=await worker.fetch(new Request('https://test.invalid/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);let j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j}
const admin=(await api('/login','POST',{name:'김충현',password:'TEST-ONLY-123'})).token;
assert.equal((await api('/me','GET',undefined,admin)).user.role,'admin');
await api('/me','GET',undefined,undefined,401);
const newTrip=async name=>(await api('/trips','POST',{name,city:'도쿄',start_date:'2027-01-05',end_date:'2027-01-09'},admin)).id;
const a=await newTrip('A팀'),b=await newTrip('B팀');
await api('/users','POST',{name:'TooShort',password:'123'},admin,400);
const four=(await api('/users','POST',{name:'FourMinimum',password:'1234'},admin)).id;
let fourToken=(await api('/login','POST',{name:'FourMinimum',password:'1234'})).token;
await api('/password','POST',{old:'1234',password:'123'},fourToken,400);
await api('/password','POST',{old:'1234',password:'4321'},fourToken);
await api('/users/'+four,'PUT',{password:'123'},admin,400);
await api('/users/'+four,'PUT',{password:'5678'},admin);
fourToken=(await api('/login','POST',{name:'FourMinimum',password:'5678'})).token;
assert.equal((await api('/me','GET',undefined,fourToken)).user.name,'FourMinimum');
await api('/users/'+four,'DELETE',undefined,admin);
const uid=(await api('/users','POST',{name:'테스트',password:'member-123'},admin)).id;
await api('/trips/'+a+'/members','PUT',{user_id:uid,assigned:true},admin);
const member=(await api('/login','POST',{name:'테스트',password:'member-123'})).token;
assert.deepEqual((await api('/trips','GET',undefined,member)).trips.map(x=>x.id),[a]);
await api('/trips/'+b,'GET',undefined,member,403);
await api('/users','GET',undefined,member,403);
const p='/trips/'+a;
const item={day:1,time:'09:00',title:'도쿄역',category:'공항·역',lat:35.6812,lng:139.7671,notes:'공동 편집 검증',cost:100,duration_minutes:45,reservation_status:'예약 완료',reservation_url:'https://example.com/ticket'};
const i=(await api(p+'/items','POST',item,member)).id;
const j=(await api(p+'/items','POST',{...item,title:'우에노역',time:'10:00',lat:35.714,lng:139.777},admin)).id;
const s=await api(p,'GET',undefined,admin);
assert.equal(s.items.length,2);assert.equal(s.items[0].duration_minutes,45);assert.equal(s.items[0].reservation_status,'예약 완료');
await new Promise(r=>setTimeout(r,2));
await api(p+'/items/'+i,'PUT',{...item,title:'공동 수정',updated_at:s.items[0].updated_at},admin);
await api(p+'/items/'+i,'PUT',{...item,updated_at:s.items[0].updated_at},member,409);

await api(p+'/routes','POST',{from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',manual_minutes:35,manual_notes:'테스트 교통편'},member);
const manual=await api(p,'GET',undefined,admin);assert.equal(manual.routes[0].manual_minutes,35);
await api(p+'/routes/'+i+'/'+j,'DELETE',undefined,member);assert.equal((await api(p,'GET',undefined,admin)).routes.length,0);
await api(p+'/routes','POST',{from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',provider:'Google Routes REST'},member);
const query={origin:{lat:35.6812,lng:139.7671},destination:{lat:35.714,lng:139.777},mode:'TRANSIT',departure:'2027-01-05T09:45:00+09:00'};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{if(url.startsWith('https://api.transit.ls8h.com/'))return new Response(JSON.stringify({options:[]}),{status:200});assert.equal(url,'https://routes.googleapis.com/directions/v2:computeRoutes');assert.equal(opts.headers['X-Goog-Api-Key'],'test-only');assert.equal(JSON.parse(opts.body).travelMode,'TRANSIT');return new Response(JSON.stringify({routes:[{duration:'1200s',distanceMeters:4200,polyline:{encodedPolyline:'_p~iF~ps|U_ulLnnqC_mqNvxq'+'`@'},legs:[]}]}),{status:200})};
const routeRes=await api(p+'/route-query','POST',query,member);assert.equal(routeRes.ok,true);assert.equal(routeRes.routes[0].duration,1200000);assert.equal(routeRes.routes[0].path.length,3);
globalThis.fetch=async()=>new Response(JSON.stringify({error:{status:'PERMISSION_DENIED',message:'Routes API disabled',details:[{reason:'SERVICE_DISABLED'}]}}),{status:403});
const denied=await api(p+'/route-query','POST',query,member);assert.equal(denied.ok,false);assert.equal(denied.reason,'SERVICE_DISABLED');
await api('/trips/'+b+'/route-query','POST',query,member,403);
// The provider's public route schema includes access/egress, transit legs and segmented geometry.
const fixture={date:'20270105',timezone:'Asia/Tokyo',coverage:{feeds:[{feedId:'test-feed',name:'Test attribution',stale:false}]},options:[{journey:{departureSecs:35400,arrivalSecs:36600,accessWalkSecs:120,egressWalkSecs:60,legs:[{kind:'transit',routeName:'Test train',headsign:'Test terminus',feedIds:['test-feed'],from:{id:'a',name:'Station A'},to:{id:'b',name:'Station B'},departureSecs:35400,arrivalSecs:36540}]},map:{points:[{id:'a',lat:35.68,lon:139.77},{id:'b',lat:35.71,lon:139.77}],segments:[{kind:'walk',geometrySource:'estimatedWalk',polyline:[{lat:35.6812,lon:139.7671},{lat:35.68,lon:139.77}]},{kind:'transit',geometrySource:'gtfsShape',polyline:[{lat:35.68,lon:139.77},{lat:35.71,lon:139.77}]}]}}]};
globalThis.fetch=async(url)=>{const u=new URL(url);assert.equal(u.host,'api.transit.ls8h.com');assert.equal(u.searchParams.get('date'),'20270105');assert.equal(u.searchParams.get('time'),'09:45:00');assert.equal(u.searchParams.get('from'),'geo:35.6812,139.7671');return new Response(JSON.stringify(fixture))};
const japan=await api(p+'/route-query','POST',query,member);assert.equal(japan.ok,true);const chosen=japan.routes[0];assert.equal(chosen.provider,'Japan Transit');assert.equal(chosen.duration,1500000);assert.equal(chosen.arrivalTime,'2027-01-05T01:10:00.000Z');assert.equal(chosen.segments[0].approximate,true);assert.equal(chosen.segments[1].approximate,false);assert.deepEqual(chosen.credits,['Test attribution']);assert.equal(chosen.steps.length,3);
await api(p+'/routes','POST',{from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',provider:'Japan Transit',snapshot:chosen},member);
const savedJapan=(await api(p,'GET',undefined,admin)).routes[0];assert.equal(savedJapan.provider,'Japan Transit');assert.equal(JSON.parse(savedJapan.transit_snapshot).arrivalTime,chosen.arrivalTime);assert.equal(JSON.parse(savedJapan.transit_snapshot).segments.length,2);
// Shared link and chosen path are independent, durable team data.
const shared='https://maps.app.goo.gl/ExampleRouteForTest';
const selection={from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',provider:'Japan Transit',snapshot:chosen,google_share_url:shared,google_share_note:'Test train via Station A'};
await api(p+'/routes','POST',selection,member);
const linked=(await api(p,'GET',undefined,admin)).routes[0];assert.equal(linked.google_share_url,shared);assert.equal(linked.google_share_note,'Test train via Station A');assert.equal(JSON.parse(linked.transit_snapshot).segments.length,2);
await api(p+'/routes','POST',{...selection,google_share_url:'https://maps.app.goo.gl.evil.example/abc'},member,400);
await api(p+'/routes','POST',{...selection,google_share_url:'https://google.com/url?q=evil'},member,400);
await api(p+'/routes','POST',{...selection,snapshot:undefined},member,400);
await api('/trips/'+b+'/routes','POST',selection,member,403);
await api(p+'/routes','POST',{from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',provider:'Google Maps link',google_share_url:shared,google_share_note:'Link only'},member);
const only=(await api(p,'GET',undefined,admin)).routes[0];assert.equal(only.provider,'Google Maps link');assert.equal(only.transit_snapshot,'');assert.equal(only.manual_minutes,0);assert.equal(only.google_share_url,shared);

await api(p+'/routes','POST',{from_id:i,to_id:j,mode:'TRANSIT',alt:0,departure:'2027-01-05T09:45',provider:'Google Routes REST'},member);
assert.equal((await api(p,'GET',undefined,admin)).routes[0].transit_snapshot,'');
assert.equal((await api(p,'GET',undefined,admin)).routes[0].google_share_url,'');

// Fresh photo lookup returns attribution, never persists media URI, and enforces access.
const photoItem=(await api(p+'/items','POST',{...item,title:'사진 테스트',place_id:'ChIJ_Test'},member)).id;
let photoCalls=0;
globalThis.fetch=async(url,opts)=>{photoCalls++;assert.equal(opts.headers['X-Goog-Api-Key'],'test-only');if(url.includes('/media?')){assert.ok(url.includes('maxWidthPx=640'));return new Response(JSON.stringify({photoUri:'https://lh3.googleusercontent.com/test-photo'}))}
 assert.equal(url,'https://places.googleapis.com/v1/places/ChIJ_Test');assert.equal(opts.headers['X-Goog-FieldMask'],'photos');return new Response(JSON.stringify({photos:[{name:'places/ChIJ_Test/photos/Photo_Test',authorAttributions:[{displayName:'Photographer',uri:'https://maps.google.com/example'}]}]}))};
const pic=await api(p+'/items/'+photoItem+'/photo','GET',undefined,member);assert.equal(pic.ok,true);assert.equal(pic.url,'https://lh3.googleusercontent.com/test-photo');assert.deepEqual(pic.authors,[{name:'Photographer',uri:'https://maps.google.com/example'}]);assert.equal(photoCalls,2);
await api(p+'/items/'+photoItem+'/photo','GET',undefined,member);assert.equal(photoCalls,4);
await api('/trips/'+b+'/items/'+photoItem+'/photo','GET',undefined,member,403);
await api(p+'/items/not-found/photo','GET',undefined,member,404);
globalThis.fetch=async()=>new Response(JSON.stringify({photos:[]}));
assert.equal((await api(p+'/items/'+photoItem+'/photo','GET',undefined,member)).reason,'NO_PHOTOS');
assert.equal((await api(p,'GET',undefined,admin)).items.find(x=>x.id===photoItem).photo,'');
await api(p+'/items/'+photoItem,'DELETE',undefined,member);
globalThis.fetch=originalFetch;

await api(p+'/tasks','POST',{title:'여권'},member);
await api(p+'/expenses','POST',{title:'교통비',amount:1234,payer:'테스트',date:'2027-01-05'},member);
const t=await api(p,'GET',undefined,admin);assert.equal(t.items[0].title,'공동 수정');assert.equal(t.routes.length,1);assert.equal(t.routes[0].provider,'Google Routes REST');assert.equal(t.tasks.length,1);assert.equal(t.expenses.length,1);
// Checklist seed is idempotent and never overwrites team work.
await api(p+'/prep-init','POST',{},member);const seeded=await api(p,'GET',undefined,member);assert.equal(seeded.prep_initialized,true);assert.ok(seeded.tasks.length>=26);assert.ok(seeded.reservations.length>=4);
await api(p+'/prep-init','POST',{},member);assert.equal((await api(p,'GET',undefined,member)).tasks.length,seeded.tasks.length);
const reservation=seeded.reservations[0];await api(p+'/reservations/'+reservation.id,'PUT',{status:'booked'},member);assert.equal((await api(p,'GET',undefined,member)).reservations.find(x=>x.id===reservation.id).status,'booked');
const blobs=new Map();env.BUCKET={put:async(k,v)=>blobs.set(k,v),get:async k=>blobs.has(k)?{body:blobs.get(k)}:null,delete:async k=>blobs.delete(k)};
const shot={filename:'ticket.png',mime:'image/png',base64:'iVBORw0KGgo=',qr_url:'https://example.com/ticket'};
const f=await api(p+'/reservations/'+reservation.id+'/files','POST',shot,member);
assert.equal(blobs.size,1);const stored=(await api(p,'GET',undefined,member)).reservation_files;assert.equal(stored[0].qr_url,shot.qr_url);
const imagePath=p+'/reservations/'+reservation.id+'/files/'+f.id;
const img=await worker.fetch(new Request('https://test.invalid/api'+imagePath,{headers:{'X-Tabi-Session':member}}),env);assert.equal(img.status,200);assert.equal(img.headers.get('Content-Type'),'image/png');assert.equal(img.headers.get('Cache-Control'),'private, no-store');assert.equal(new Uint8Array(await img.arrayBuffer()).length,8);
await api(imagePath,'GET',undefined,undefined,401);await api('/trips/'+b+'/reservations/'+reservation.id+'/files/'+f.id,'GET',undefined,member,403);
await api(p+'/reservations/'+reservation.id+'/files','POST',{...shot,qr_url:'javascript:alert(1)'},member,400);
await api(p+'/reservations/'+reservation.id+'/files','POST',{...shot,base64:'YWJj'},member,400);
await api(imagePath,'DELETE',undefined,member);assert.equal(blobs.size,0);
await api(p+'/reservations/'+reservation.id,'DELETE',undefined,member);assert.ok(!(await api(p,'GET',undefined,member)).reservations.some(x=>x.id===reservation.id));
console.log('PASS: prep templates, no duplicate seeding, reservation status, private R2 upload/read/delete, QR link and image validation, cross-team access denied');
await api('/trips/'+a+'/members','PUT',{user_id:uid,assigned:false},admin);
await api(p,'GET',undefined,member,403);
await api(p,'DELETE',undefined,admin);
await api('/trips/'+b,'DELETE',undefined,admin);
await api('/users/'+uid,'DELETE',undefined,admin);
await api('/logout','POST',{},admin);
await api('/me','GET',undefined,admin,401);
console.log('PASS: administrator, login, session, team assignment/isolation, multi-user editing, conflict detection, route selection, manual route, Google share link validation/team storage/link-only, REST calculation/denial, reservation/duration, checklist, expenses, removal, logout');
