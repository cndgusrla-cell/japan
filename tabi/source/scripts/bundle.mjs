import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const html=read('web/index.html').replace('/*__CSS__*/',()=>read('web/style.css')).replace('/*__CLIENT__*/',()=>read('web/app.js'));
writeFileSync('web/built.html',html);
writeFileSync('dist/server/index.js',read('worker/api.js')+'\nconst HTML='+JSON.stringify(html)+';\nexport default {async fetch(request,env){let p=new URL(request.url).pathname;if(p.startsWith("/api/"))return api(request,env);if(p==="/"||p==="/index.html")return new Response(HTML,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","Permissions-Policy":"geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self)"}});return new Response("Not found",{status:404})}};');
