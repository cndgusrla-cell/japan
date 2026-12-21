import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker from '../dist/server/index.js';

// Exercise the actual dialog HTML and callbacks from the deployed app bundle.
const html=readFileSync('web/built.html','utf8');
const app=html.slice(html.indexOf('function newPasswordField('),html.indexOf("let prepTab="));
const controls={addUser:{},passwordBtn:{},usersBtn:{},logoutBtn:{}};
const reset={dataset:{reset:'demo'}};
let rendered='',title='',callback,calls=[];
const context={
  esc:x=>String(x),user:{name:'관리자',role:'admin'},
  modal:(t,h)=>{title=t;rendered=h},
  bindForm:(id,fn)=>{callback=fn},
  $:id=>controls[id],
  $$:q=>q==='[data-reset]'?[reset]:[],
  api:async(...args)=>{calls.push(args);return {users:[{id:'demo',name:'테스트',role:'member'}],members:[]}},
  closeModal:()=>{},toast:()=>{},action:fn=>fn(),logoutLocal:()=>{}
};
vm.createContext(context);
vm.runInContext(app,context);
function check(label){
 assert.match(rendered,new RegExp(label+' \\(4자리 이상\\)'));
 assert.match(rendered,/name="password" type="password" minlength="4"/);
 assert.doesNotMatch(rendered,/minlength="6"|6자리 이상/);
}
context.registerDialog();check('초기 비밀번호');
await assert.rejects(callback({name:'테스트',password:'123'}),/4자리 이상/);
calls=[];await callback({name:'테스트',password:'1234'});assert.deepEqual(calls[0],['/users','POST',{name:'테스트',password:'1234'}]);
await context.usersDialog();reset.onclick();assert.equal(title,'초기 비밀번호 재설정');check('새 비밀번호');
await assert.rejects(callback({password:'123'}),/4자리 이상/);
calls=[];await callback({password:'4321'});assert.deepEqual(calls[0],['/users/demo','PUT',{password:'4321'}]);
context.profileDialog();controls.passwordBtn.onclick();check('새 비밀번호');
await assert.rejects(callback({old:'4321',password:'12'}),/4자리 이상/);
calls=[];await callback({old:'4321',password:'8765'});assert.deepEqual(calls[0],['/password','POST',{old:'4321',password:'8765'}]);
const r=await worker.fetch(new Request('https://test.invalid/?v=4-digit'),{});
assert.equal(r.status,200);
assert.match(r.headers.get('Cache-Control'),/no-store/);
assert.equal(r.headers.get('CDN-Cache-Control'),'no-store');
assert.match(await r.text(),/function newPasswordField/);
console.log('PASS: actual registration, admin reset and personal change forms render the 4-character rule and submit 4 characters; 3-character values rejected; HTML served no-store.');
