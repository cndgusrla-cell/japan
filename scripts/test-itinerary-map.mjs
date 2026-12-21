import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const items=[
 {id:'d',day:2,time:'10:00',position:1,lat:35.7,lng:139.7,title:'D'},
 {id:'b',day:1,time:'11:00',position:2,lat:35.2,lng:139.2,title:'B'},
 {id:'a',day:1,time:'09:00',position:1,lat:35.1,lng:139.1,title:'A'},
 {id:'c',day:1,time:'12:00',position:3,lat:35.3,lng:139.3,title:'C'},
 {id:'e',day:2,time:'12:00',position:2,lat:35.8,lng:139.8,title:'E'},
];
const routes=[{from_id:'a',to_id:'b',actual:true},{from_id:'d',to_id:'e',manual_minutes:20},{from_id:'c',to_id:'d',manual_minutes:40}];
const madeMarkers=[],madeLines=[],drawn=[];
const context=vm.createContext({window:{innerWidth:390},mobile:"schedule",data:{items,routes},day:1,mapReady:true,map:{fitBounds:()=>{},setCenter:()=>{},setZoom:()=>{}},mapMode:'2d',nav:null,markers:[],lines:[],selectedMapItemId:null,
 clearMap:()=>{madeMarkers.length=madeLines.length=drawn.length=0},renderMapLegend:()=>{},validCoord:x=>Number.isFinite(x?.lat)&&Number.isFinite(x?.lng),point:x=>({lat:x.lat,lng:x.lng}),
 cachedRoute:r=>r.actual?{path:[{lat:35.1,lng:139.1},{lat:35.2,lng:139.2}]}:null,drawRoute:(r,c)=>{drawn.push(c);return {}},compactMap:()=>true,cityCenter:()=>({lat:35,lng:139}),
 google:{maps:{LatLngBounds:class{extend(){}},Marker:class{constructor(o){madeMarkers.push(o)}addListener(){}},Polyline:class{constructor(o){madeLines.push(o)}},SymbolPath:{CIRCLE:0}}}
});
vm.runInContext(extract('const STOP_COLORS=','function findItem')+extract('function renderMap(fit=','function hideMapCard'),context);
const result=JSON.parse(vm.runInContext('JSON.stringify(itineraryPlan(data.items,data.routes,0))',context));
assert.deepEqual(result.stops.map(s=>s.label),['1·1','1·2','1·3','2·1','2·2']);
assert.equal(result.stops[0].color,result.stops[3].color);
assert.equal(new Set(result.stops.slice(0,3).map(s=>s.color)).size,3);
assert.equal(result.legs.length,3);
assert.equal(result.legs[0].color,result.stops[1].color);
assert.equal(result.legs[1].route,undefined);
vm.runInContext('renderMap(true)',context);
assert.deepEqual(madeMarkers.map(m=>m.label.text),['1','2','3']);
assert.equal(madeMarkers[0].icon.fillColor,result.stops[0].color);
assert.deepEqual(drawn,[result.stops[1].color]);
assert.equal(madeLines.length,1);
assert.equal(madeLines[0].icons[0].icon.strokeColor,'#626971');
vm.runInContext('day=2;renderMap(true)',context);
assert.deepEqual(madeMarkers.map(m=>m.label.text),['1','2']);
assert.equal(madeLines[0].icons[0].icon.strokeColor,result.stops[4].color);
assert.equal(drawn.length,0);
assert.ok(source.includes('stopColor(n)'));
assert.ok(source.includes('stopInfo(b).color'));
// Co-located stops share a pin without silently hiding visit numbers.
items.push({id:'f',day:2,time:'12:15',position:3,lat:35.8,lng:139.8,title:'Same location'},{id:'g',day:2,time:'12:30',position:4,lat:null,lng:null,title:'Undecided'});
vm.runInContext('renderMap(true)',context);
assert.deepEqual(madeMarkers.map(m=>m.label.text),['1','2·3']);
assert.equal(madeMarkers[1].position.lat,35.8);assert.match(madeMarkers[1].title,/E.*Same location/);
assert.equal(JSON.parse(vm.runInContext('JSON.stringify(mapMarkerGroups(itineraryPlan(data.items,data.routes,2).stops).map(g=>g.stops.map(s=>s.item.id)))',context))[1].length,2);
console.log('PASS: itinerary order, daily palettes, matching route colors, dashed unknown/manual legs, day filters, no cross-day connector.');
