import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const extract=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const located={id:'terminal',day:2,lat:33.59154,lng:130.41971,title:'하카타 버스터미널',time:'08:25'};
const missing={id:'breakfast',day:2,lat:null,lng:null,title:'아침 식사',time:'07:30'};
const actions=[], elements={workspace:{scrollTop:999},gpsBtn:{setAttribute:(...a)=>actions.push(['gps',...a])}};
const ctx=vm.createContext({data:{trip:{id:'test'},items:[located,missing]},day:1,view:'plan',mobile:'schedule',nav:null,mapFocusTicket:0,selectedMapItemId:null,mapReady:true,follow:true,
 findItem:id=>[located,missing].find(x=>x.id===id),point:x=>({lat:x.lat,lng:x.lng}),validCoord:x=>Number.isFinite(x.lat)&&Number.isFinite(x.lng),
 renderDays:()=>actions.push(['days']),renderTimeline:()=>actions.push(['timeline']),setView:(v,m)=>{actions.push(['view',v,m]);ctx.view=v;ctx.mobile=m},
 mapCard:x=>{actions.push(['card',x.id]);ctx.selectedMapItemId=x.id},initMap:async()=>true,requestAnimationFrame:fn=>fn(),renderMap:f=>actions.push(['render',f]),$:id=>elements[id],
 google:{maps:{event:{trigger:(_m,e)=>actions.push(['event',e])}}},map:{setZoom:z=>actions.push(['zoom',z]),panTo:p=>actions.push(['pan',p])}});
vm.runInContext(extract('async function locateItem(x){',"$('expandMap')"),ctx);
await ctx.locateItem(located);
assert.deepEqual(actions.find(a=>a[0]==='view'),['view','plan','map']);assert.equal(ctx.day,2);assert.equal(elements.workspace.scrollTop,0);
assert.deepEqual(actions.find(a=>a[0]==='pan'),['pan',{lat:located.lat,lng:located.lng}]);assert.equal(ctx.selectedMapItemId,'terminal');assert.equal(ctx.follow,false);
actions.length=0;await ctx.locateItem(missing);
assert.deepEqual(actions.find(a=>a[0]==='view'),['view','plan','map']);assert.equal(ctx.selectedMapItemId,'breakfast');assert.equal(actions.some(a=>a[0]==='pan'),false);
// A slow first map request may not override the latest user's chosen stop.
let resume;ctx.initMap=()=>new Promise(r=>resume=r);actions.length=0;
const pending=ctx.locateItem(located);ctx.selectedMapItemId='breakfast';ctx.mapFocusTicket++;resume(true);await pending;
assert.equal(actions.some(a=>a[0]==='pan'),false);
assert.match(src,/id="mapSetLocation"/);assert.match(src,/id="mapStopsBtn"/);
assert.match(src,/showMapStopList\(same\)/);
console.log('PASS: schedule-map tab switch, correct day and focus, location-pending card without false coordinates, cancellation of stale focus, accessible list and location registration.');
