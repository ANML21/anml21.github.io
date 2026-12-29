// ANML21 GitHub App authentication Worker. Configure secrets in Cloudflare, not here.
const BUILD = 'anml-auth-v29-read-guard';
const HOST = 'https://anml21-auth.mseanml21.workers.dev';
const SITE = 'https://anml21.github.io';
const PREVIEW = 'https://anml21-preview.mseanml21.workers.dev';
const REPO = 'ANML21/anml21.github.io';
const API = 'https://api.github.com/repos/' + REPO;
const RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/';
const FLOW = '__Host-anml_flow', SESSION = '__Host-anml_session';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')), c=>c.charCodeAt(0));
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const cookie = (name,value,age) => name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const getCookie = (request,name) => (request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
/* BEGIN ADMIN SCRIPT POLICY */
// The HTML is trusted release code, not user content. Hash each inline body
// independently. External modules must belong to the configured immutable release.
const ADMIN_CODE_HOST='https://anml21-auth.mseanml21.workers.dev';
const ADMIN_CODE_NAME=/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:js|mjs|css)$/;
const ADMIN_CODE_SHA=/^[a-f0-9]{40}$/;
function adminScriptEntries(html,sha=''){
 const normalized=html.replace(/\r\n?/g,'\n');
 const matches=[...normalized.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
 const entries=matches.map(m=>{
  const attrs=m[1].trim(),body=m[2];
  if(!attrs||/^type=["']module["']$/i.test(attrs)){
   if(body.includes('\0'))throw Error('Invalid inline script');
   return {body,tag:m[0]};
  }
  // Keep a deliberately small markup contract; source ordering is not a security invariant.
  const src=attrs.match(/^(?:(?:type=["']module["']|defer)\s+)?src=(["'])(\/admin-code\/[^"']+)\1(?:\s+(?:type=["']module["']|defer))?$/i);
  if(!src||!ADMIN_CODE_SHA.test(sha)||body.trim())throw Error('Unexpected external admin script');
  const name=src[2].slice('/admin-code/'.length);
  if(!ADMIN_CODE_NAME.test(name)||!/\.(?:js|mjs)$/.test(name))throw Error('Invalid admin module path');
  return {name,src:src[2],tag:m[0]};
 });
 const markup=normalized.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
 if(/<[\w-]+\b[^>]*\son[a-z]+\s*=/i.test(markup))throw Error('Unexpected inline event handler');
 return entries;
}
function adminScriptBodies(html,sha=''){return adminScriptEntries(html,sha).filter(x=>!x.name&&x.body.trim()).map(x=>x.body)}
function adminStyleEntries(html,sha=''){
 const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
 return [...markup.matchAll(/<link\b([^>]*)>/gi)].filter(m=>/\brel\s*=\s*(?:"stylesheet"|'stylesheet'|stylesheet)(?=\s|\/?$)/i.test(m[1])).map(m=>{
  const a=m[1].trim().match(/^rel=(["'])stylesheet\1\s+href=(["'])(\/admin-code\/[^"']+)\2\s*\/?$/i);
  if(!a||!ADMIN_CODE_SHA.test(sha))throw Error('Unexpected admin stylesheet');
  const name=a[3].slice('/admin-code/'.length);
  if(!ADMIN_CODE_NAME.test(name)||!name.endsWith('.css'))throw Error('Invalid admin stylesheet path');
  return {name,src:a[3],tag:m[0]};
 });
}
async function adminScriptPolicy(html,sha=''){
 const entries=adminScriptEntries(html,sha),styles=adminStyleEntries(html,sha);
 const hashes=await Promise.all(entries.filter(x=>!x.name&&x.body.trim()).map(async x=>{
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x.body)));
  return "'sha256-"+btoa(String.fromCharCode(...digest))+"'";
 }));
 const prefix=ADMIN_CODE_HOST+'/admin-code/'+sha+'/';
 const sources=[...new Set(hashes)];if(entries.some(x=>x.name))sources.push(prefix);
 return "default-src 'none'; script-src "+(sources.join(' ')||"'none'")+"; script-src-attr 'none'; style-src 'unsafe-inline'"+(styles.length?' '+prefix:'')+"; connect-src 'self' https://api.crossref.org https://api.github.com; img-src 'self' data: blob: https://yssmc.yonsei.ac.kr; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; worker-src 'none'";
}
async function prepareAdminDocument(html,sha=''){
 const policy=await adminScriptPolicy(html,sha),entries=[...adminScriptEntries(html,sha),...adminStyleEntries(html,sha)];
 let body=html.replace(/\r\n?/g,'\n');
 // The old meta policy is a standalone-source fallback only. The delivered
 // authenticated document has one authoritative HTTP policy, generated here.
 body=body.replace(/<meta\b[^>]*\bhttp-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/gi,'');
 for(const x of entries)if(x.name)body=body.replace(x.tag,x.tag.replace(x.src,'/admin-code/'+sha+'/'+x.name));
 return {body,policy};
}
/* END ADMIN SCRIPT POLICY */
function response(body,status=200,type='text/plain; charset=utf-8',extra={}){
 return new Response(body,{status,headers:{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','X-ANML-Auth-Version':BUILD,...extra}});
}
function redirect(to,cookies=[]){
 const h=new Headers({'Location':to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY'});
 for(const c of cookies)h.append('Set-Cookie',c);
 return new Response(null,{status:303,headers:h});
}
function json(data,status=200){return response(JSON.stringify(data),status,'application/json; charset=utf-8')}
function loginPage(){
 return response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ANML21 관리자 로그인</title><style>body{font:16px/1.6 system-ui;color:#102946;background:#f3f6f9;margin:0}main{max-width:540px;margin:70px auto;padding:30px;background:white;border:1px solid #dce4eb;border-radius:8px}a{display:inline-block;background:#102946;color:white;text-decoration:none;border-radius:5px;padding:12px 20px}small{color:#647789}</style><main><h1>ANML21 관리자 로그인</h1><p>저장소 Write 이상 권한이 있는 GitHub 계정으로 로그인하세요.</p><p><a href="/login">GitHub 계정 선택 및 로그인</a></p><small>ANML21 · Publication management</small></main></html>',200,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",'X-Robots-Tag':'noindex, nofollow'});
}
function errorPage(message,status=400){
 message=String(message).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ANML21 Admin</title><main style="font:16px system-ui;max-width:600px;margin:80px auto;padding:20px"><h2>ANML21 관리자 로그인</h2><p>'+message+'</p><p><a href="/login">다른 GitHub 계정으로 로그인</a></p></main>',status,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
}
async function key(env){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(env.SESSION_SECRET)),{name:'AES-GCM'},false,['encrypt','decrypt'])}
async function seal(data,env){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(HOST)},await key(env),enc.encode(JSON.stringify(data)));
 return b64(iv)+'.'+b64(cipher);
}
async function openSession(request,env){
 try{const [iv,cipher]=getCookie(request,SESSION).split('.');
 const s=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode(HOST)},await key(env),unb64(cipher))));
 return typeof s.token==='string'&&typeof s.login==='string'&&s.exp>Date.now()?s:null;
 }catch{return null}
}
function ghHeaders(token){return {'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'ANML21-Website-Admin'}}
// Never forward authorization outside api.github.com. Manual redirect handling
// also avoids Workers runtime differences around redirect:"error".
class GitHubRequestError extends Error{constructor(code){super(code);this.name='GitHubRequestError';this.code=code}}
async function githubFetch(target,options={}){
 let next=new URL(target);const method=options.method||'GET';
 for(let i=0;i<4;i++){
  if(next.origin!=='https://api.github.com'||next.username||next.password)throw new GitHubRequestError('unsafe_redirect');
  let r;try{r=await fetch(next.toString(),{...options,redirect:'manual'});}catch(e){const m=String(e?.message||'').toLowerCase();throw new GitHubRequestError(m.includes('redirect')?'redirect_runtime':m.includes('header')?'header_error':m.includes('dns')?'dns_error':m.includes('ssl')||m.includes('tls')?'tls_error':'network_error')}
  if(![301,302,303,307,308].includes(r.status))return r;
  if(method!=='GET')throw new GitHubRequestError('write_redirect_'+r.status);
  const loc=r.headers.get('Location');if(!loc)throw new GitHubRequestError('redirect_missing_location');
  next=new URL(loc,next);
 }
 throw new GitHubRequestError('redirect_limit');
}

const DATA_PATHS=new Set(['data/papers.json','data/patents.json','data/international-conferences.json','data/local-conferences.json','data/books.json','data/members.json','data/professor.json','data/news.json','data/gallery.json','data/seminars.json']);
const SHA=/^[0-9a-f]{40}$/;
// A Cloudflare-controlled immutable release reference is independent of GitHub App content writes.
function codeRelease(env){
 const value=String(env.CODE_RELEASE_SHA??'').trim();
 if(!SHA.test(value))throw new RequestError('Missing or invalid CODE_RELEASE_SHA configuration',503);
 return value;
}
function releaseFields(env){
 return {codeRelease:codeRelease(env),codeMode:'pinned'};
}
async function releaseAsset(sha,path){
 if(!SHA.test(sha))throw new RequestError('Invalid release reference',503);
 const name=path.split('/').map(encodeURIComponent).join('/');
 const r=await fetch('https://raw.githubusercontent.com/'+REPO+'/'+sha+'/'+name,{redirect:'manual'});
 if(r.status!==200)throw new RequestError('Approved code release asset unavailable',502);
 return r;
}
const REPO_ID=1474254861;
const IMAGE_PATH=/^covers\/(?:paper-admin-(?:\d+|[a-f0-9-]{36})|(?:pi-admin|member-admin|research-admin|facility-admin|gallery)-[a-f0-9-]{36}|thumb-[A-Za-z0-9_.-]{1,180})\.(?:jpg|jpeg|png|webp)$/;
class RequestError extends Error{constructor(message,status=400){super(message);this.status=status}}
function requireOK(test,message,status=400){if(!test)throw new RequestError(message,status)}
async function identity(token,env,diagnostic=null){
 const deny=reason=>{if(diagnostic)diagnostic.reason=reason;return null};
 const ur=await githubFetch('https://api.github.com/user',{headers:ghHeaders(token)});
 if([401,403].includes(ur.status))return deny('GitHub 계정 정보 조회 거부 (HTTP '+ur.status+')');
 if(!ur.ok)throw new GitHubRequestError('user_http_'+ur.status);
 const u=await ur.json();
 if(!Number.isSafeInteger(u.id)||typeof u.login!=='string'||!/^[A-Za-z0-9-]{1,39}$/.test(u.login))return deny('GitHub 계정 식별 정보 확인 실패');
 if(diagnostic)diagnostic.login=u.login;
 const rr=await githubFetch('https://api.github.com/repositories/'+REPO_ID,{headers:ghHeaders(token)});
 if([401,403,404].includes(rr.status))return deny('GitHub 앱의 저장소 접근 확인 실패 (HTTP '+rr.status+')');
 if(!rr.ok)throw new GitHubRequestError('repo_http_'+rr.status);
 const r=await rr.json();
 if(r.id!==REPO_ID||r.full_name?.toLowerCase()!==REPO.toLowerCase())return deny('저장소 식별 정보 불일치');
 const permissions=r.permissions;
 if(permissions?.admin===true)return {id:u.id,login:u.login,role:'owner'};
 if(permissions?.push===true||permissions?.maintain===true)return {id:u.id,login:u.login,role:'editor'};
 return deny(permissions?'GitHub 응답에 Write 이상 권한이 없음':'GitHub 응답에 저장소 권한 정보가 없음');
}
function concatBytes(...arrays){const out=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let pos=0;for(const a of arrays){out.set(a,pos);pos+=a.length}return out}
function der(tag,bytes){let n=bytes.length;const len=[];if(n<128)len.push(n);else{while(n){len.unshift(n&255);n=Math.floor(n/256)}len.unshift(128|len.length)}return concatBytes(Uint8Array.of(tag,...len),bytes)}
function privateKeyBytes(pem){
 const value=String(pem||'').trim().replace(/\\n/g,'\n');
 const m=value.match(/^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END \1-----$/);
 if(!m)throw new GitHubRequestError('invalid_app_pem');
 const raw=Uint8Array.from(atob(m[2].replace(/\s/g,'')),c=>c.charCodeAt(0));
 if(m[1]==='PRIVATE KEY')return raw;
 return der(0x30,concatBytes(Uint8Array.of(0x02,0x01,0x00,0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00),der(0x04,raw)));
}
let appCache=null;
async function installationToken(env){
 const app=String(env.GITHUB_APP_ID||'').trim(),inst=String(env.GITHUB_INSTALLATION_ID||'').trim();
 if(!/^\d+$/.test(app)||!/^\d+$/.test(inst)||!env.GITHUB_PRIVATE_KEY)throw new GitHubRequestError('missing_app_config');
 if(appCache?.app===app&&appCache?.inst===inst&&appCache?.pem===env.GITHUB_PRIVATE_KEY&&appCache.exp>Date.now()+120000)return appCache.token;
 const now=Math.floor(Date.now()/1000);
 const key=await crypto.subtle.importKey('pkcs8',privateKeyBytes(env.GITHUB_PRIVATE_KEY),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const claims=b64(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64(enc.encode(JSON.stringify({iat:now-60,exp:now+540,iss:app})));
 const jwt=claims+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(claims)));
 const r=await githubFetch('https://api.github.com/app/installations/'+inst+'/access_tokens',{method:'POST',headers:{...ghHeaders(jwt),'Content-Type':'application/json'},body:JSON.stringify({repository_ids:[REPO_ID],permissions:{contents:'write',metadata:'read'}})});
 if(!r.ok)throw new GitHubRequestError('installation_token_http_'+r.status);
 const t=await r.json();if(typeof t.token!=='string'||t.permissions?.contents!=='write')throw new GitHubRequestError('installation_missing_write');
 appCache={app,inst,pem:env.GITHUB_PRIVATE_KEY,token:t.token,exp:Date.parse(t.expires_at)};return t.token;
}
async function apiJSON(token,path,method='GET',body){
 const opts={method,headers:{...ghHeaders(token),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})};
 const stage=path.startsWith('/git/ref')?'ref':path.startsWith('/git/commits')?'commit':path.startsWith('/git/trees')?'tree':path.startsWith('/git/blobs')?'blob':'other';
 let r;
 for(let attempt=0;attempt<3;attempt++){
  r=await githubFetch(API+path,opts);
  if(method!=='GET'||![500,502,503,504].includes(r.status)||attempt===2)break;
  await r.body?.cancel();await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
 }
 if(!r.ok){if(r.status===409||r.status===422)throw new RequestError('GitHub 저장 충돌 또는 변경 제한이 발생했습니다. 최신 데이터를 다시 불러오세요.',409);throw new GitHubRequestError('app_api_'+method.toLowerCase()+'_'+stage+'_http_'+r.status)}
 return r.json();
}
function readPermitted(path,query){
 if(path==='/git/ref/heads/main')return !query;
 if(/^\/git\/commits\/[a-f0-9]{40}$/.test(path))return !query;
 if(path==='/contents/content.js'||(path.startsWith('/contents/')&&DATA_PATHS.has(path.slice(10))))return /^\?ref=[a-f0-9]{40}$/.test(query);
 return false;
}
function plain(v){return !!v&&typeof v==='object'&&!Array.isArray(v)}
function safeUrl(s){if(typeof s!=='string')return false;if(!s)return true;return /^https?:\/\/[^/\s?#@]+(?:[/?#]|$)/i.test(s)&&!/[\x00-\x20\x7f\\]/.test(s)}
function safeImage(s,allowExternal=false){return typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s)||(allowExternal&&safeUrl(s)&&s.startsWith('https://')))}
/* BEGIN GENERATED ANML DATA CONTRACT */
// Manual metrics are editable professor data, independent of the automated snapshot.
function validManualCitationMetrics(m){
 if(!m||typeof m!=='object'||Array.isArray(m)||!['OpenAlex','Google Scholar','Scopus','Web of Science'].includes(m.source))return false;
 if(!Number.isSafeInteger(m.citations)||m.citations<0||!Number.isSafeInteger(m.h_index)||m.h_index<0||m.h_index>Math.sqrt(m.citations))return false;
 if(m.i10_index!==null&&(!Number.isSafeInteger(m.i10_index)||(m.h_index>=10?m.i10_index<m.h_index:m.i10_index>m.h_index)||m.i10_index<0||m.i10_index>Math.floor(m.citations/10)))return false;
 if(typeof m.updated_at!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.updated_at))return false;
 const d=new Date(m.updated_at+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===m.updated_at;
}
function validCitationMetricsSettings(v){
 return v===undefined||!!v&&typeof v==='object'&&!Array.isArray(v)&&['auto','manual'].includes(v.mode)&&(v.mode==='manual'?validManualCitationMetrics(v.manual):v.manual===undefined||validManualCitationMetrics(v.manual));
}
function validateANMLData(path,content){
 const DATA_PATHS=new Set(["data/papers.json","data/patents.json","data/international-conferences.json","data/local-conferences.json","data/books.json","data/members.json","data/professor.json","data/news.json","data/gallery.json","data/seminars.json"]);
 const requireOK=(test,message)=>{if(!test)throw Error(path+' · '+message)};
 const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const safeUrl=s=>typeof s==='string'&&(!s||(/^https?:\/\/[^/\s?#@]+(?:[/?#]|$)/i.test(s)&&!/[\x00-\x20\x7f\\]/.test(s)));
 const safeImage=(s,external=false)=>typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s)||(external&&safeUrl(s)&&s.startsWith('https://')));
 const enc=new TextEncoder();
 requireOK(DATA_PATHS.has(path),'허용되지 않은 데이터 파일입니다.');
 requireOK(typeof content==='string'&&enc.encode(content).length<990000,'데이터 파일 용량 또는 형식 오류');
 let d;try{d=JSON.parse(content)}catch{throw Error(path+' · 유효한 JSON 파일만 저장할 수 있습니다.')}
 const rows=(r)=>Array.isArray(r)&&r.every(plain);
 if(path==='data/members.json')requireOK(plain(d)&&['research-professor','postdoc','student','researcher','alumni'].every(k=>rows(d[k])),'구성원 데이터 형식 오류');
 else if(path==='data/professor.json'){
  requireOK(plain(d)&&['name','position','affiliation'].every(k=>plain(d[k])&&typeof d[k].en==='string'&&typeof d[k].ko==='string')&&plain(d.cv)&&['education','career','awards'].every(k=>rows(d.cv[k]))&&rows(d.personal)&&rows(d.lectures)&&plain(d.sitePages),'교수·연구실 데이터 형식 오류');
  const p=d.sitePages,f=p.facilities;requireOK(plain(p.introduction?.lead)&&rows(p.introduction?.sections)&&plain(p.research?.overview)&&rows(p.research?.fields)&&rows(f?.equipment)&&rows(f?.categories)&&f.categories.length===5,'연구실 페이지 데이터 형식 오류');
  const ids=f.equipment.map(r=>r.id);requireOK(ids.every(x=>Number.isSafeInteger(x)&&x>0)&&new Set(ids).size===ids.length&&f.categories.every(c=>Array.isArray(c.ids)),'장비 번호·분류 오류');
  const ordered=f.categories.flatMap(c=>c.ids);requireOK(ordered.length===ids.length&&new Set(ordered).size===ordered.length&&ordered.every(x=>ids.includes(x)),'장비 분류 중복 또는 누락');
 }else requireOK(rows(d),'목록 데이터 형식 오류');
 if(path==='data/papers.json')requireOK(d.every(r=>Number.isSafeInteger(r.num)&&typeof r.title==='string'&&typeof r.authors==='string')&&new Set(d.map(r=>r.num)).size===d.length,'논문 번호 또는 필수 항목 오류');
 if(path==='data/gallery.json')requireOK(d.every(r=>typeof r.id==='string'&&typeof r.date==='string'&&Array.isArray(r.images)&&r.images.length>0&&r.images.every(s=>typeof s==='string'&&s.startsWith('covers/')&&safeImage(s))),'갤러리 데이터 형식 오류');
 if(path==='data/seminars.json')requireOK(d.every(r=>typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)),'세미나 날짜 오류');
 const check=(test,r,msg)=>requireOK(test,'항목 '+(r.id||r.legacyId||r.num||r.date||'?')+' · '+msg);
 const nonempty=v=>typeof v==='string'&&!!v.trim();
 const unique=(rows,key,optional=false,normalize=v=>v)=>{
  const seen=new Set();for(const r of rows){const v=r[key];if(optional&&(v===undefined||v===''))continue;const k=normalize(v);check(!seen.has(k),r,key+' 중복');seen.add(k)}
 };
 const date=(v,full=false)=>{
  if(typeof v!=='string'||!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(v)||full&&v.length!==10)return false;
  if(v.length===4)return true;const t=v.length===7?v+'-01':v,d=new Date(t+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===t;
 };
 const optional=(r,k,full=false)=>check(r[k]===undefined||r[k]===''||date(r[k],full),r,k+' 날짜 오류');
 const range=(r,a,b)=>check(!r[a]||!r[b]||r[a]<=r[b],r,'종료일이 시작일보다 빠릅니다.');
 const doiKey=v=>String(v).trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase();
 if(path==='data/papers.json'){
  unique(d,'num');unique(d,'doi',true,doiKey);
  for(const r of d){check(r.num>0&&nonempty(r.title)&&nonempty(r.authors)&&Number.isSafeInteger(r.year)&&r.year>=1900&&r.year<=2199,r,'논문 필수 정보 오류');check(['submitted','revised','accepted','in press','published'].includes(r.status),r,'출판 상태 오류');optional(r,'date');if(r.doi)check(typeof r.doi==='string'&&/^10\.\d{4,9}\/\S+$/i.test(doiKey(r.doi)),r,'DOI 형식 오류');if(r.leaderProject!==undefined)check(typeof r.leaderProject==='boolean',r,'리더과제 분류 오류')}
 }
 if(['data/patents.json','data/international-conferences.json','data/local-conferences.json','data/books.json'].includes(path)){
  unique(d,'id');unique(d,'num');
  for(const r of d){check(nonempty(r.id)&&Number.isSafeInteger(r.num)&&r.num>0&&nonempty(r.title)&&nonempty(r.authors),r,'실적 필수 정보 오류');if(path==='data/patents.json'){optional(r,'applicationDate');optional(r,'registrationDate');if(r.leaderProject!==undefined)check(typeof r.leaderProject==='boolean',r,'리더과제 분류 오류')}if(path.includes('-conferences')){optional(r,'startDate',true);optional(r,'endDate',true);optional(r,'partialDate');range(r,'startDate','endDate');check(['unspecified','oral','poster','invited','keynote','plenary'].includes(r.type)&&typeof r.invited==='boolean',r,'발표 분류 오류')}}
 }
 if(path==='data/news.json'){unique(d,'id',true);for(const r of d){check(date(r.date)&&['highlight','lab'].includes(r.category)&&typeof r.title==='string'&&typeof r.ko==='string',r,'공지 날짜·분류·한영 제목 오류');optional(r,'endDate');range(r,'date','endDate')}}
 if(path==='data/gallery.json'){unique(d,'id');for(const r of d)check(nonempty(r.id)&&date(r.date,true)&&(nonempty(r.titleKo)||nonempty(r.titleEn)),r,'앨범 식별자·날짜·제목 오류')}
 if(path==='data/seminars.json'){unique(d,'date');unique(d,'id',true);for(const r of d)check(date(r.date,true)&&new Date(r.date+'T00:00:00Z').getUTCDay()===1&&['scheduled','off'].includes(r.status),r,'세미나 날짜 또는 상태 오류')}
 if(path==='data/professor.json')for(const r of d.lectures)check(['undergraduate','graduate'].includes(r.level)&&[1,2].includes(r.semester)&&['ko','en','code'].every(k=>typeof r[k]==='string')&&(nonempty(r.ko)||nonempty(r.en)),r,'강의 분류 또는 명칭 오류');

 function piSummaryCatalog(p){
  const rows=[];
  for(const kind of ['education','career','awards','personal']){
   const source=kind==='personal'?p.personal:p.cv?.[kind];
   (source||[]).forEach((row,i)=>rows.push({kind,id:row.piId||kind+'-'+(i+1),row}));
  }
  if(p.interests)rows.push({kind:'interests',id:'interests',row:p.interests});
  return rows;
 }
 function piSummaryDefault(p){
  const c=piSummaryCatalog(p),kind=k=>c.filter(x=>x.kind===k),career=kind('career'),awards=kind('awards');
  const main=career.filter(x=>/Post-doc\. Fellow, Department of Chemistry, Michigan State University|^Assistant Professor, Department of Applied Chemistry, Konkuk University|^Assistant, Associate, and Full Professor, Ewha|^Full Professor, Yonsei University/i.test(x.row.en||''));
  const honors=awards.filter(x=>/Underwood Distinguished Professor|Man Jung Han Academic Award|Minister for Science and ICT Award/i.test(x.row.en||''));
  return [
   {titleKo:'학력',titleEn:'Education',items:kind('education').slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
   {titleKo:'주요 대학 경력',titleEn:'Academic Career',items:(main.length?main:career.slice(-4)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
   {titleKo:'연구 관심 분야',titleEn:'Research Interests',items:kind('interests').map(x=>x.id),showDate:false,showThesis:false},
   {titleKo:'주요 수상 및 영예',titleEn:'Selected Honors & Awards',items:(honors.length?honors:awards.slice(-3)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false}
  ];
 }
 function validatePISummary(p){
  const ids=piSummaryCatalog(p).map(x=>x.id);
  if(!ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x))||new Set(ids).size!==ids.length)throw Error('PI 원본 항목 식별자 오류');
  if(p.piSummary===undefined)return;
  if(!Array.isArray(p.piSummary)||p.piSummary.length!==4)throw Error('PI 요약 영역은 4개여야 합니다.');
  for(const g of p.piSummary)if(!g||!['titleKo','titleEn'].every(k=>typeof g[k]==='string'&&g[k].trim()&&g[k].length<=160)||!Array.isArray(g.items)||new Set(g.items).size!==g.items.length||!g.items.every(id=>ids.includes(id))||typeof g.showDate!=='boolean'||typeof g.showThesis!=='boolean')throw Error('PI 요약 제목 또는 표시 항목을 확인하세요.');
 }
 function siteImageOK(s){return typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:png|jpe?g|webp)$/i.test(s))}
 function validateSitePages(p){
  const validText=(o,keys)=>o&&keys.every(k=>typeof o[k]==='string'&&o[k].trim().length>0),validIntro=o=>validText(o,['en','ko','bodyEn','bodyKo']);
  if(!p||!validText(p.introduction?.lead,['en','ko'])||!Array.isArray(p.introduction.sections)||p.introduction.sections.some(r=>!validIntro(r)||(r.cards!==undefined&&(!Array.isArray(r.cards)||r.cards.some(c=>!validIntro(c))))))throw Error('연구실 소개의 한영 제목 및 본문을 확인하세요.');
  if(!validText(p.research?.overview,['en','ko'])||!Array.isArray(p.research.fields)||p.research.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img)))throw Error('연구 분야의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
  if(p.introduction.banner!==undefined&&(!siteImageOK(p.introduction.banner.img)||!['creditEn','creditKo'].every(k=>typeof (p.introduction.banner[k]??'')==='string')))throw Error('연구실 소개 배너의 이미지 및 출처를 확인하세요.');
  if(p.introduction.program!==undefined&&!validText(p.introduction.program,['name','period','en','ko','bodyEn','bodyKo']))throw Error('리더연구단 소개의 필수 문구를 확인하세요.');
  const leader=p.research.leader;if(leader!==undefined&&(!validText(leader.overview,['en','ko'])||!Array.isArray(leader.fields)||leader.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img))))throw Error('리더연구과제의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
  for(const row of [...p.research.fields,...(leader?.fields||[])]){if(row.overviewImg!==undefined&&!siteImageOK(row.overviewImg))throw Error('개요 전용 이미지 경로를 확인하세요.');if(row.detailSections!==undefined&&(!Array.isArray(row.detailSections)||row.detailSections.some(v=>!validIntro(v)||!Array.isArray(v.paperNums)||v.paperNums.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(v.paperNums).size!==v.paperNums.length)))throw Error('연구 상세 소주제의 한영 제목·본문 및 논문 번호를 확인하세요.');}
  const ap=p.research.approach;if(ap!==undefined&&(!validText(ap,['en','ko'])||!['foundation','outcome','analysis'].every(k=>validText(ap[k],['en','ko']))||!Array.isArray(ap.strategies)||ap.strategies.length!==4||ap.strategies.some(x=>!validText(x,['en','ko']))||!Array.isArray(ap.applications)||ap.applications.length!==2||ap.applications.some(x=>!validText(x,['en','ko']))))throw Error('연구 체계의 한영 문구를 확인하세요.');
  const f=p.facilities;
  if(!f||!Array.isArray(f.equipment)||!Array.isArray(f.categories)||f.categories.length!==5||f.categories.some(c=>!validText(c,['en','ko'])||!Array.isArray(c.ids))||f.equipment.some(r=>!validText(r,['en','ko'])||!Number.isSafeInteger(r.id)||r.id<1||!Array.isArray(r.spec)||r.spec.some(x=>typeof x!=='string')||!siteImageOK(r.img)))throw Error('연구 시설의 장비명, 분류 및 사진 정보를 확인하세요.');
  const ids=f.equipment.map(r=>r.id),ordered=f.categories.flatMap(c=>c.ids);
  if(new Set(ids).size!==ids.length||ordered.length!==ids.length||new Set(ordered).size!==ordered.length||ordered.some(id=>!ids.includes(id)))throw Error('장비 분류 또는 번호가 중복되거나 누락되었습니다.');
  return p;
 }

 // Keep the browser's PI-summary and page structure checks authoritative here.
 if(path==='data/professor.json'){
  requireOK(validCitationMetricsSettings(d.citationMetrics),'인용 지표 수동 입력값 또는 갱신 방식 오류');
  const profileText=(o,keys)=>plain(o)&&keys.every(k=>nonempty(o[k]));
  requireOK(['name','position','affiliation'].every(k=>profileText(d[k],['en','ko'])),'PI 이름·직함·소속의 한영 내용 오류');
  requireOK(!d.email||(typeof d.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)),'PI 이메일 형식 오류');
  requireOK(!d.scholar||(safeUrl(d.scholar)&&d.scholar.startsWith('https://')),'PI Google Scholar 주소 오류');
  requireOK(!d.photo||(safeImage(d.photo,true)&&(d.photo.startsWith('covers/')||d.photo.startsWith('https://'))),'PI 사진 경로 오류');
  for(const k of ['education','career','awards'])for(const r of d.cv[k])requireOK(profileText(r,['date','en','ko'])&&(r.thesis===undefined||typeof r.thesis==='string'),'PI 학력·경력·수상 원본 항목 오류');
  for(const r of d.personal)requireOK(profileText(r,['en','ko']),'PI 기타 관심사 한영 내용 오류');
  if(d.interests!==undefined)requireOK(plain(d.interests)&&['en','ko'].every(k=>typeof d.interests[k]==='string'),'PI 연구 관심 분야 형식 오류');
  validatePISummary(d);
  validateSitePages(d.sitePages);
  for(const r of d.lectures)requireOK(r.ko.length<=300&&r.en.length<=300&&r.code.length<=60,'강의명 또는 과목코드 길이 오류');
  const ids=values=>Array.isArray(values)&&values.every(v=>Number.isSafeInteger(v)&&v>0)&&new Set(values).size===values.length;
  const home=d.homepage;
  if(home!==undefined){
   requireOK(plain(home),'메인 페이지 형식 오류');
   if(home.featured!=null)requireOK(rows(home.featured)&&ids(home.featured.map(r=>r.num))&&home.featured.every(r=>safeImage(r.image)&&nonempty(r.image)),'대표 연구 성과 형식 오류');
   for(const k of ['recent','news'])if(home[k]!==undefined){const c=home[k];requireOK(plain(c)&&['auto','manual','pinned'].includes(c.mode)&&Array.isArray(c.ids)&&c.ids.every(v=>typeof v==='string'||Number.isSafeInteger(v))&&new Set(c.ids.map(String)).size===c.ids.length,'메인 페이지 '+k+' 연결 형식 오류')}
   if(home.gallery!==undefined){const g=home.gallery;requireOK(plain(g)&&rows(g.photos)&&g.photos.length<=10&&g.photos.every(r=>nonempty(r.albumId)&&safeImage(r.image)&&nonempty(r.image))&&new Set(g.photos.map(r=>r.image)).size===g.photos.length,'메인 갤러리 연결 형식 오류')}
  }
  for(const r of [...d.sitePages.research.fields,...(d.sitePages.research.leader?.fields||[])])if(r.paperNums!==undefined)requireOK(ids(r.paperNums),'연구 분야 관련 논문 번호 오류');
 }
 if(path==='data/seminars.json'){
  const names=v=>[...(typeof v==='string'?[v]:[v?.ko,v?.en])].filter(x=>typeof x==='string').map(x=>x.normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')).filter(Boolean);
  for(const r of d){
   const slots=['research1','research2','journal'],valid=v=>v===undefined||typeof v==='string'||plain(v)&&['en','ko'].every(k=>typeof v[k]==='string');
   check(slots.every(k=>valid(r[k])),r,'발표자 형식 오류');
   if(r.status!=='off'){const seen=new Set();for(const k of slots){const keys=new Set(names(r[k]));check(![...keys].some(x=>seen.has(x)),r,'동일 발표자 중복 지정');keys.forEach(x=>seen.add(x))}}
  }
 }
 let count=0;
 function walk(v,depth=0){
  requireOK(++count<200000&&depth<24,'데이터 구조가 너무 큽니다.');
  if(Array.isArray(v)){for(const x of v)walk(x,depth+1);return}
  if(!plain(v))return;
  for(const [k,x] of Object.entries(v)){
   requireOK(!['__proto__','constructor','prototype'].includes(k),'허용되지 않은 필드');
   if(['url','scholar'].includes(k))requireOK(safeUrl(x),'허용되지 않은 링크 주소');
   if(['img','overviewImg','cover','thumbnail','photo'].includes(k))requireOK(safeImage(x,k==='photo'),'허용되지 않은 이미지 주소');
   walk(x,depth+1)
  }
 }
 walk(d);return d;
}
/* END GENERATED ANML DATA CONTRACT */
/* BEGIN GENERATED ANML REFERENCE CONTRACT */
function brokenAdminReferences(data,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())){
 const homeNewsKey=r=>String(r.id||r.legacyId||'');
 const plainInline=v=>String(v??'').replace(/<\/?(?:sub|sup|i)>/g,'');
 const weeklySlots=['research1','research2','journal'];
 function weeklyName(p){return typeof p==='string'?p:p?.ko||p?.en||''}
 function weeklyNameKey(v){return String(v||'').normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')}
 function weeklyAliases(p){return [...new Set((typeof p==='string'?[p]:[p?.ko,p?.en]).map(weeklyNameKey).filter(Boolean))]}
 function sameWeeklyPerson(a,b){const keys=weeklyAliases(a);return keys.length>0&&weeklyAliases(b).some(k=>keys.includes(k))}
 const issues=new Map(),p=data.professor,home=p.homepage||{};
 const papers=new Set(data.publications.filter(x=>['published','in press'].includes(x.status)).map(x=>String(x.num)));
 const news=new Set(data.news.map(homeNewsKey));
 const add=(id,label,detach)=>issues.set(id,{label,detach});
 const checkList=(owner,field,valid,key,id,label)=>{
  const values=owner?.[field]||[];
  for(const item of values){
   if(valid(item))continue;
   const value=key(item);
   add(JSON.stringify([id,value]),label(item),()=>{owner[field]=owner[field].filter(candidate=>key(candidate)!==value)});
  }
 };
 checkList(home,'featured',r=>papers.has(String(r.num)),r=>String(r.num),'home.featured',r=>'메인 페이지 › 대표 연구 › 논문 #'+r.num);
 if(['manual','pinned'].includes(home.recent?.mode))checkList(home.recent,'ids',id=>papers.has(String(id)),String,'home.recent',id=>'메인 페이지 › 최근 논문 › #'+id);
 if(['manual','pinned'].includes(home.news?.mode))checkList(home.news,'ids',id=>news.has(String(id)),String,'home.news',id=>'메인 페이지 › 공지 및 소식 › '+id);
 checkList(home.gallery,'photos',photo=>data.gallery.some(album=>String(album.id)===String(photo.albumId)&&album.images.includes(photo.image)),
  photo=>JSON.stringify([String(photo.albumId),photo.image]),'home.gallery',photo=>'메인 페이지 › 구성원 및 갤러리 › '+photo.image);
 const research=p.sitePages?.research;
 for(const [tab,fields] of [['연구실 연구분야',research?.fields],['리더연구과제',research?.leader?.fields]]){
  for(const [i,field] of (fields||[]).entries()){
   const topic=field.topicId||field.frameworkRole||field.ko||field.en||i;
   const label='연구 분야 › '+tab+' › '+plainInline(field.ko||field.en||'주제 '+(i+1));
   checkList(field,'paperNums',num=>papers.has(String(num)),String,[tab,topic],num=>label+' › 관련 논문 #'+num);
   for(const [j,row] of (field.detailSections||[]).entries()){
    const heading=plainInline(row.ko||row.en||'소주제 '+(j+1));
    checkList(row,'paperNums',num=>papers.has(String(num)),String,[tab,topic,j],num=>label+' › '+heading+' › 관련 논문 #'+num);
   }
  }
 }
 const people=['research-professor','postdoc','student','researcher'].flatMap(k=>data.members[k]||[]);
 const slots={research1:'연구 발표 1',research2:'연구 발표 2',journal:'논문 발표'};
 for(const r of data.seminars){
  if(r.status==='off'||r.date<today)continue;
  for(const k of weeklySlots){
   const name=weeklyName(r[k]);
   if(name&&!people.some(person=>sameWeeklyPerson(person,r[k])))add(JSON.stringify(['seminar',r.id||r.date,k,name]),'세미나 일정 › '+r.date+' › '+slots[k]+' › '+name,()=>{r[k]=''});
  }
 }
 return issues;
}
function introducedReferenceIssues(base,next,today){
 const old=brokenAdminReferences(base,today);
 return [...brokenAdminReferences(next,today)].filter(([key])=>!old.has(key)).map(([,issue])=>issue);
}
/* END GENERATED ANML REFERENCE CONTRACT */
function validateJSON(path,content){
 requireOK(DATA_PATHS.has(path),'허용되지 않은 데이터 파일입니다.',403);
 try{return validateANMLData(path,content)}catch(e){throw new RequestError(e.message)}
}

async function readBody(request,max){
 requireOK(/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''),'JSON required',415);
 requireOK(!(Number(request.headers.get('Content-Length'))>max),'Request too large',413);
 const reader=request.body?.getReader();requireOK(reader,'JSON required');
 const chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new RequestError('Request too large',413)}chunks.push(value)}}finally{reader.releaseLock()}
 let data;try{data=JSON.parse(dec.decode(concatBytes(...chunks)))}catch{throw new RequestError('Invalid JSON')}
 requireOK(plain(data),'Invalid request');return data;
}
function validateImage(path,data){
 requireOK(typeof path==='string'&&IMAGE_PATH.test(path),'허용되지 않은 이미지 경로',403);
 requireOK(typeof data==='string'&&data.length<=12*1024*1024,'이미지 용량 초과',413);
 const m=data.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 requireOK(m&&m[2].length%4===0,'이미지 데이터 형식 오류');
 const ext=path.split('.').pop();requireOK((m[1]==='jpeg'&&['jpg','jpeg'].includes(ext))||m[1]===ext,'이미지 확장자 불일치');
 let raw;try{raw=atob(m[2])}catch{throw new RequestError('이미지 인코딩 오류')}
 const n=raw.length;requireOK(!/^covers\/gallery-/.test(path)||n<=350000,'갤러리 사진은 저장 시 350KB 이하이어야 합니다.',413);let valid=false;
 if(m[1]==='jpeg')valid=n>4&&raw.charCodeAt(0)===255&&raw.charCodeAt(1)===216&&raw.charCodeAt(n-2)===255&&raw.charCodeAt(n-1)===217;
 if(m[1]==='png')valid=n>=45&&raw.slice(0,8)==='\x89PNG\r\n\x1a\n'&&raw.slice(12,16)==='IHDR'&&raw.slice(n-8,n-4)==='IEND';
 if(m[1]==='webp')valid=n>=20&&raw.slice(0,4)==='RIFF'&&raw.slice(8,12)==='WEBP'&&((raw.charCodeAt(4)|raw.charCodeAt(5)<<8|raw.charCodeAt(6)<<16|raw.charCodeAt(7)<<24)>>>0)===n-8;
 requireOK(valid,'실제 JPG, PNG, WebP 파일만 저장할 수 있습니다.');return m[2];
}
async function readReceipt(value,env,user){
 try{const [iv,cipher]=String(value||'').split('.');const x=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode(HOST)},await key(env),unb64(cipher))));
 if(x.kind==='upload-v7'&&x.user===user.id&&x.exp>Date.now()&&IMAGE_PATH.test(x.path)&&SHA.test(x.sha))return x;
 }catch{}throw new RequestError('이미지 저장 확인 정보가 만료되었거나 올바르지 않습니다.');
}
async function uploadImage(request,env,user){
 const body=await readBody(request,13*1024*1024),content=validateImage(body.path,body.data);
 const token=await installationToken(env),blob=await apiJSON(token,'/git/blobs','POST',{content,encoding:'base64'});
 requireOK(SHA.test(blob.sha),'이미지 저장 응답 오류',502);
 return json({receipt:await seal({kind:'upload-v7',user:user.id,path:body.path,sha:blob.sha,exp:Date.now()+3600000},env)});
}
// Validate an atomic candidate against the exact base commit, never a moving main.
const REFERENCE_FILES={'professor':'data/professor.json','publications':'data/papers.json','news':'data/news.json','gallery':'data/gallery.json','members':'data/members.json','seminars':'data/seminars.json'};
async function validateDataTransaction(token,head,baseTree,changes){
 const changed=new Map(changes.filter(x=>DATA_PATHS.has(x.path)).map(x=>[x.path,x.content]));
 const required=Object.entries(REFERENCE_FILES);
 if(!required.some(([,path])=>changed.has(path)))return;
 const snapshot=await apiJSON(token,'/git/trees/'+baseTree+'?recursive=1');
 requireOK(!snapshot.truncated&&Array.isArray(snapshot.tree),'참조 검증용 저장소 목록을 읽을 수 없습니다.',409);
 const files=new Map(snapshot.tree.map(x=>[x.path,x]));
 const base=Object.fromEntries(await Promise.all(required.map(async ([key,path])=>{
  const blob=files.get(path);
  requireOK(blob?.type==='blob'&&/^100(?:644|755)$/.test(blob.mode)&&SHA.test(blob.sha)&&Number.isSafeInteger(blob.size)&&blob.size>0&&blob.size<990000,'참조 검증용 데이터 파일 오류: '+path,409);
  const text=await readScanText(head,blob);
  // Existing data must be readable; newly introduced errors are compared below.
  let value;try{value=JSON.parse(text)}catch{throw new RequestError('기존 데이터 JSON 오류: '+path,409)}
  return [key,value];
 })));
 const next={...base};
 for(const [key,path] of required)if(changed.has(path))next[key]=validateJSON(path,changed.get(path));
 let issues;
 try{issues=introducedReferenceIssues(base,next)}catch{throw new RequestError('기존 데이터 또는 변경 데이터의 연결 구조가 올바르지 않습니다.',409)}
 requireOK(!issues.length,'연결이 끊기는 변경은 저장할 수 없습니다. 관련 항목을 해제하거나 교체하여 함께 저장하세요.\n'+issues.map(issue=>issue.label).join('\n'),400);
}
// Preparing writes creates an unreferenced commit. Only finalization may move main.
async function writeResult(token,env,user,head,kind,result,prepare){
 requireOK(SHA.test(result.sha||''),'GitHub 커밋 응답 오류',502);
 if(prepare)return json({...result,ticket:await seal({purpose:'prepared-write-v1',user:user.id,head,kind,result},env)});
 await apiJSON(token,'/git/refs/heads/main','PATCH',{sha:result.sha,force:false});
 return json(result);
}
async function publishPreparedWrite(request,env,user){
 const {ticket}=await readBody(request,2048);
 let write;
 try{
  const [iv,cipher]=ticket.split('.');
  write=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode(HOST)},await key(env),unb64(cipher))));
 }catch{}
 requireOK(write?.purpose==='prepared-write-v1'&&write.user===user.id&&
  (write.kind==='save'||user.role==='owner'&&['restore','delete'].includes(write.kind))&&
  SHA.test(write.head||'')&&SHA.test(write.result?.sha||''),'유효한 저장 확인 정보가 필요합니다.',403);
 const token=await installationToken(env),{sha}=write.result;
 async function alreadyPublished(){
  const head=(await apiJSON(token,'/git/ref/heads/main')).object?.sha;
  requireOK(SHA.test(head||''),'최신 저장소 버전을 확인할 수 없습니다.',502);
  if(head===sha)return true;
  if(head===write.head)return false;
  const comparison=await apiJSON(token,'/compare/'+sha+'...'+head);
  requireOK(comparison.merge_base_commit?.sha===sha,'다른 변경이 먼저 저장되었습니다. 최신 데이터를 다시 불러오세요.',409);
  return true;
 }
 if(!await alreadyPublished()){
  try{await apiJSON(token,'/git/refs/heads/main','PATCH',{sha,force:false})}
  catch(e){if(!(e instanceof RequestError&&e.status===409)||!await alreadyPublished())throw e}
 }
 return json(write.result);
}
async function saveContent(request,env,user,prepare=false){
 const b=await readBody(request,5*1024*1024);
 requireOK(typeof b.head==='string'&&SHA.test(b.head)&&Array.isArray(b.files)&&b.files.length<=DATA_PATHS.size&&Array.isArray(b.images)&&b.images.length<=160&&(b.files.length+b.images.length)>0,'저장 요청 형식 오류');
 const tree=[],seen=new Set();
 for(const f of b.files){requireOK(plain(f)&&!seen.has(f.path),'중복 데이터 파일');validateJSON(f.path,f.content);seen.add(f.path);tree.push({path:f.path,mode:'100644',type:'blob',content:f.content})}
 for(const receipt of b.images){const x=await readReceipt(receipt,env,user);requireOK(!seen.has(x.path),'중복 이미지 파일');seen.add(x.path);tree.push({path:x.path,mode:'100644',type:'blob',sha:x.sha})}
 const token=await installationToken(env);
 const ref=await apiJSON(token,'/git/ref/heads/main');
 requireOK(ref.object?.sha===b.head,'다른 관리자가 변경했습니다. 최신 데이터를 다시 불러오세요.',409);
 const commitBase=await apiJSON(token,'/git/commits/'+b.head);
 requireOK(SHA.test(commitBase.tree?.sha),'저장 기준 오류',502);
 await validateDataTransaction(token,b.head,commitBase.tree.sha,tree);
 const tr=await apiJSON(token,'/git/trees','POST',{base_tree:commitBase.tree.sha,tree});
 requireOK(SHA.test(tr.sha),'GitHub 트리 응답 오류',502);
 const title=typeof b.message==='string'?b.message.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,180):'Update website content';
 const commit=await apiJSON(token,'/git/commits','POST',{message:title+'\n\nEditor: '+user.login+' (GitHub ID '+user.id+')',tree:tr.sha,parents:[b.head]});
 return writeResult(token,env,user,b.head,'save',{sha:commit.sha},prepare);
}


const ROOT_IMAGE=/^(?:Figure[1-5]|facility-\d+|member-(?:postdoc|student|researcher|research-professor)-\d+)\.(?:jpe?g|png|webp)$/i;
const IMAGE_EXT=/\.(?:jpe?g|png|webp|gif|svg|ico)$/i;
const COVER_FILE=/^covers\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i;
const RESTORED_IMAGE=/^covers\/restored-[a-f0-9-]{36}\.(?:jpe?g|png|webp)$/;
const isHistoryImage=path=>COVER_FILE.test(path)||ROOT_IMAGE.test(path);

async function maintenanceHistory(token,params){
 const path=params.get('path'),head=params.get('head'),page=params.get('page');
 requireOK(DATA_PATHS.has(path)&&SHA.test(head||'')&&/^[1-9]\d{0,3}$/.test(page||''),'이력 조회 요청이 올바르지 않습니다.');
 const query=new URLSearchParams({sha:head,path,per_page:'15',page});
 const rows=await apiJSON(token,'/commits?'+query);
 requireOK(Array.isArray(rows),'GitHub 이력 응답 오류',502);
 return json(rows.map(row=>({
  sha:row.sha,
  commit:{message:row.commit?.message,author:{name:row.commit?.author?.name,date:row.commit?.author?.date},committer:{date:row.commit?.committer?.date}},
  author:{login:row.author?.login}
 })));
}
async function historyImageTree(token,sha){
 requireOK(SHA.test(sha||''),'올바르지 않은 GitHub 버전입니다.');
 const commit=await apiJSON(token,'/git/commits/'+sha);
 requireOK(SHA.test(commit.tree?.sha),'GitHub 버전 확인 오류',502);
 const result=await apiJSON(token,'/git/trees/'+commit.tree.sha+'?recursive=1');
 requireOK(!result.truncated&&Array.isArray(result.tree),'이 버전의 이미지 목록을 안전하게 확인할 수 없습니다.',409);
 const paths=result.tree.filter(f=>isHistoryImage(f.path));
 return {
  tree:commit.tree.sha,
  occupied:new Set(paths.map(f=>f.path)),
  images:paths.filter(f=>f.type==='blob'&&/^100(?:644|755)$/.test(f.mode)).map(f=>[f.path,f.sha])
 };
}
async function maintenanceRestore(request,env,user,prepare=false){
 const b=await readBody(request,3*1024*1024);
 requireOK(SHA.test(b.head||'')&&SHA.test(b.source||'')&&b.source!==b.head&&
  DATA_PATHS.has(b.path)&&Array.isArray(b.images)&&b.images.length<=500,'복원 요청 형식 오류');
 validateJSON(b.path,b.content);
 const token=await installationToken(env),ref=await apiJSON(token,'/git/ref/heads/main');
 requireOK(ref.object?.sha===b.head,'비교 후 새 변경이 저장되었습니다. 최신 이력을 불러오고 다시 비교해 주세요.',409);
 const tree=[{path:b.path,mode:'100644',type:'blob',content:b.content}];
 let baseTree;
 if(b.images.length){
  const [now,then]=await Promise.all([historyImageTree(token,b.head),historyImageTree(token,b.source)]);
  baseTree=now.tree;
  const old=new Map(then.images),seen=new Set();
  for(const copy of b.images){
   requireOK(plain(copy)&&typeof copy.from==='string'&&typeof copy.to==='string'&&
    isHistoryImage(copy.from)&&(copy.to===copy.from||RESTORED_IMAGE.test(copy.to))&&
    !now.occupied.has(copy.to)&&!seen.has(copy.to)&&b.content.includes(JSON.stringify(copy.to)),'이미지 복원 경로가 올바르지 않습니다.');
   const sha=old.get(copy.from);
   requireOK(SHA.test(sha||''),'선택 버전에서 복원할 이미지를 찾을 수 없습니다.',409);
   seen.add(copy.to);tree.push({path:copy.to,mode:'100644',type:'blob',sha});
  }
 }else{
  const base=await apiJSON(token,'/git/commits/'+b.head);
  baseTree=base.tree?.sha;
 }
 requireOK(SHA.test(baseTree||''),'복원 기준 버전 확인 오류',502);
 await validateDataTransaction(token,b.head,baseTree,tree);
 const tr=await apiJSON(token,'/git/trees','POST',{base_tree:baseTree,tree});
 requireOK(SHA.test(tr.sha||''),'GitHub 트리 저장 오류',502);
 const label=typeof b.label==='string'?b.label.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,100):'';
 const title='Restore '+b.path+(label?' · '+label:'')+' from '+b.source.slice(0,12);
 const commit=await apiJSON(token,'/git/commits','POST',{message:title+'\n\nSource: '+b.source+'\nEditor: '+user.login+' (GitHub ID '+user.id+')',tree:tr.sha,parents:[b.head]});
 return writeResult(token,env,user,b.head,'restore',{sha:commit.sha,previous:b.head},prepare);
}

/* Authenticated immutable data manifest: no arbitrary repository access. */
async function dataManifest(token){
 const ref=await apiJSON(token,'/git/ref/heads/main'),head=ref.object?.sha;
 requireOK(SHA.test(head),'저장소 버전 확인 실패',502);
 const commit=await apiJSON(token,'/git/commits/'+head);
 const tree=await apiJSON(token,'/git/trees/'+commit.tree.sha+'?recursive=1');
 requireOK(!tree.truncated&&Array.isArray(tree.tree),'데이터 목록을 안전하게 읽을 수 없습니다.',409);
 const files={};for(const path of ['content.js',...DATA_PATHS]){
  const b=tree.tree.find(x=>x.path===path&&x.type==='blob');
  requireOK(b&&SHA.test(b.sha)&&b.size<1000000,'데이터 파일 확인 실패: '+path,409);
  files[path]={sha:b.sha,size:b.size};
 }
 return json({head,files,version:BUILD,writeProtocol:'prepared-v1'});
}
/* Maintenance scan: authenticated continuation independent of instance memory. */
const managedDeletionPath=path=>/^covers\/(?:(?:pi-admin|member-admin|research-admin|facility-admin|gallery|paper-admin|restored)-[a-f0-9-]{36}|paper-admin-\d+|thumb-(?:news-)?[a-f0-9-]{36}|thumb-gallery-[a-f0-9-]{36})\.(?:jpe?g|png|webp)$/i.test(path);
const SCAN_BATCH=12,SCAN_TTL=30*60*1000;
async function scanSnapshot(token){
 const ref=await apiJSON(token,'/git/ref/heads/main'),head=ref.object?.sha;
 requireOK(SHA.test(head),'저장소 버전 확인 실패',502);
 const commit=await apiJSON(token,'/git/commits/'+head);
 requireOK(SHA.test(commit.tree?.sha),'저장소 트리 확인 실패',502);
 const tree=await apiJSON(token,'/git/trees/'+commit.tree.sha+'?recursive=1');
 requireOK(!tree.truncated&&Array.isArray(tree.tree),'파일 목록이 너무 커서 안전하게 검사할 수 없습니다.',409);
 const blobs=tree.tree.filter(x=>x.type==='blob');
 const sortPath=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
 const texts=blobs.filter(x=>/\.(?:html?|[cm]?js|json|md|txt|css|ya?ml|xml|svg|webmanifest|toml|ini|csv|tsx?|jsx|py|sh|php|vue|svelte)$/i.test(x.path)||/(?:^|\/)(?:README|Dockerfile|Makefile)$/i.test(x.path)).sort(sortPath);
 requireOK(texts.every(x=>Number.isSafeInteger(x.size)&&x.size<=1000000&&SHA.test(x.sha)),'참조 파일이 너무 커서 안전하게 검사할 수 없습니다.',409);
 const candidates=blobs.filter(b=>COVER_FILE.test(b.path)||ROOT_IMAGE.test(b.path)).sort(sortPath);
 requireOK(candidates.length<=10000,'이미지 목록이 너무 커서 안전하게 검사할 수 없습니다.',409);
 return {head,treeSHA:commit.tree.sha,blobs,texts,candidates};
}
async function openScanProof(proof,env,user){
 let state;
 try{
  if(typeof proof!=='string'||proof.length>80000)throw Error('invalid');
  const parts=proof.split('.');if(parts.length!==2)throw Error('invalid');
  state=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(parts[0]),additionalData:enc.encode(HOST)},await key(env),unb64(parts[1]))));
 }catch{throw new RequestError('검사 정보가 유효하지 않습니다. 다시 검사하세요.',409)}
 requireOK(state?.purpose==='maintenance-scan-v19'&&state.user===user.id&&state.exp>Date.now()&&SHA.test(state.head)&&SHA.test(state.treeSHA),'검사 정보가 만료되었거나 계정이 다릅니다. 다시 검사하세요.',409);
 return state;
}
function checkScanState(state,snapshot){
 const {head,treeSHA,texts,candidates}=snapshot;
 requireOK(state.head===head&&state.treeSHA===treeSHA,'저장소가 변경되었습니다. 다시 검사하세요.',409);
 requireOK(Number.isSafeInteger(state.next)&&state.next>=0&&state.next<=texts.length&&state.total===texts.length&&typeof state.used==='string'&&typeof state.legacy==='string'&&state.used.length===candidates.length&&state.legacy.length===candidates.length&&/^[01]*$/.test(state.used)&&/^[01]*$/.test(state.legacy),'검사 정보가 일치하지 않습니다. 다시 검사하세요.',409);
}
async function readScanText(head,x){
 const r=await fetch('https://raw.githubusercontent.com/'+REPO+'/'+head+'/'+x.path.split('/').map(encodeURIComponent).join('/'),{redirect:'manual',cf:{cacheTtl:0}});
 requireOK(r.ok,'참조 파일 확인 실패: '+x.path,502);
 const text=await r.text(),bytes=enc.encode(text);
 requireOK(bytes.length===x.size,'참조 파일 크기 불일치: '+x.path,409);
 const prefix=enc.encode('blob '+bytes.length+'\0');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',concatBytes(prefix,bytes))),v=>v.toString(16).padStart(2,'0')).join('');
 requireOK(digest===x.sha,'참조 파일 검증 실패: '+x.path,409);
 return text;
}
function scanUsedPaths(text,candidates,used){
 let normalized=text.replace(/\\\//g,'/').replace(/&amp;/g,'&');
 try{normalized+='\n'+decodeURIComponent(normalized)}catch{}
 normalized=normalized.toLowerCase();
 candidates.forEach((b,i)=>{if(used[i]==='0'&&(normalized.includes(b.path.toLowerCase())||normalized.includes(b.path.split('/').pop().toLowerCase())))used[i]='1'});
}
function scanLegacyPaths(text,index,legacy){
 function collect(v){if(typeof v==='string'){if(/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png)$/i.test(v)&&index.has(v))legacy[index.get(v)]='1'}else if(Array.isArray(v))v.forEach(collect);else if(v&&typeof v==='object')Object.values(v).forEach(collect)}
 collect(JSON.parse(text));
}
function completedScanResult(snapshot,state,proof){
 const {head,treeSHA,blobs,texts,candidates}=snapshot;
 const groups={images:0,data:0,other:0,thumbnails:0};
 for(const b of blobs){const size=b.size||0;if(/^covers\/thumb-/.test(b.path))groups.thumbnails+=size;else if(IMAGE_EXT.test(b.path))groups.images+=size;else if(b.path.startsWith('data/'))groups.data+=size;else groups.other+=size}

 const category=(path)=>/^covers\/gallery-/.test(path)?'gallery':/^covers\/paper-/.test(path)?'cover':/^covers\/thumb-/.test(path)?'gallery':/^Figure[1-5]\./i.test(path)||/^covers\/research-/.test(path)?'research':/^facility-/.test(path)||/^covers\/facility-/.test(path)?'facility':'portrait';
 const unused=candidates.filter((b,i)=>managedDeletionPath(b.path)&&state.used[i]==='0').map(b=>({path:b.path,size:b.size,sha:b.sha})).sort((a,b)=>b.size-a.size);
 const protectedCount=candidates.filter(b=>!managedDeletionPath(b.path)).length;
 const legacy=candidates.filter((b,i)=>state.legacy[i]==='1').map(b=>({path:b.path,size:b.size,kind:category(b.path)})).sort((a,b)=>b.size-a.size);
 const largest=blobs.filter(b=>IMAGE_EXT.test(b.path)).sort((a,b)=>b.size-a.size).slice(0,12).map(b=>({path:b.path,size:b.size}));
 return {head,treeSHA,groups,total:blobs.reduce((sum,b)=>sum+(b.size||0),0),count:blobs.length,unused,legacy,largest,protectedCount,scannedFiles:texts.length,scanComplete:true,proof};
}
async function maintenanceScan(token,env,user,proof){
 const snapshot=await scanSnapshot(token),{head,treeSHA,texts,candidates}=snapshot;
 const state=proof?await openScanProof(proof,env,user):{purpose:'maintenance-scan-v19',user:user.id,exp:Date.now()+SCAN_TTL,head,treeSHA,next:0,total:texts.length,used:'0'.repeat(candidates.length),legacy:'0'.repeat(candidates.length)};
 checkScanState(state,snapshot);
 const used=state.used.split(''),legacy=state.legacy.split(''),index=new Map(candidates.map((b,i)=>[b.path,i]));
 const batch=texts.slice(state.next,state.next+SCAN_BATCH);
 for(let i=0;i<batch.length;i+=4){
  const rows=await Promise.all(batch.slice(i,i+4).map(async x=>({path:x.path,text:await readScanText(head,x)})));
  for(const row of rows){scanUsedPaths(row.text,candidates,used);if(DATA_PATHS.has(row.path))scanLegacyPaths(row.text,index,legacy)}
 }
 state.next+=batch.length;state.used=used.join('');state.legacy=legacy.join('');
 const nextProof=await seal(state,env);
 if(state.next<texts.length)return {head,scanComplete:false,scannedFiles:state.next,totalScanFiles:texts.length,proof:nextProof};
 return completedScanResult(snapshot,state,nextProof);
}
async function maintenanceDelete(request,env,user,prepare=false){
 const b=await readBody(request,128000);
 requireOK(SHA.test(b.head||'')&&Array.isArray(b.paths)&&b.paths.length>0&&b.paths.length<=100&&b.paths.every(p=>typeof p==='string')&&new Set(b.paths).size===b.paths.length,'삭제 요청 형식 오류');
 const state=await openScanProof(b.proof,env,user);
 const token=await installationToken(env),snapshot=await scanSnapshot(token);
 checkScanState(state,snapshot);
 requireOK(state.next===snapshot.texts.length&&state.head===b.head,'참조 검사가 완료되지 않았습니다. 다시 검사하세요.',409);
 const scan=completedScanResult(snapshot,state,b.proof);
 const allowed=new Set(scan.unused.map(x=>x.path));
 requireOK(b.paths.every(p=>allowed.has(p)),'현재 참조 중이거나 보호된 파일은 삭제할 수 없습니다.',403);
 requireOK(scan.scanComplete&&SHA.test(scan.treeSHA),'참조 검사가 완료되지 않았습니다.',409);
 const ref=await apiJSON(token,'/git/ref/heads/main');
 requireOK(ref.object?.sha===scan.head,'삭제 직전에 저장소가 변경되었습니다. 다시 검사하세요.',409);
 const tr=await apiJSON(token,'/git/trees','POST',{base_tree:scan.treeSHA,tree:b.paths.map(path=>({path,mode:'100644',type:'blob',sha:null}))});
 const commit=await apiJSON(token,'/git/commits','POST',{message:'Remove '+b.paths.length+' unreferenced image files\n\nEditor: '+user.login+' (GitHub ID '+user.id+')',tree:tr.sha,parents:[scan.head]});
 return writeResult(token,env,user,b.head,'delete',{sha:commit.sha,deleted:b.paths.length},prepare);
}

/* BEGIN PUBLIC PROXY SCRIPT POLICY */
const PUBLIC_SCRIPT_PATHS=new Set(['/seo.js','/site-content.js','/back-to-top.js','/scroll-reveal.js','/editor-navigation.js','/public-home-render.js','/public-home-stage.js','/public-home-motion.js','/public-section-route.js','/public-section-render.js','/public-section-motion.js']);
async function publicProxyPolicy(html,origin){
 const normalized=html.replace(/\r\n?/g,'\n');
 const hashes=new Set(),sources=new Set();
 for(const [,attrs,body] of normalized.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  const src=attrs.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
  if(src){
   const url=new URL(src[1]??src[2],origin+'/');
   if(url.origin!==origin||url.username||url.password||url.hash||!PUBLIC_SCRIPT_PATHS.has(url.pathname)||body.trim())throw Error('Unexpected public script source');
   sources.add(origin+url.pathname);
  }else{
   if(/\bsrc\s*=/i.test(attrs)||body.includes('\0'))throw Error('Unexpected public script structure');
   if(body.trim()){
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body)));
    hashes.add("'sha256-"+btoa(String.fromCharCode(...digest))+"'");
   }
  }
 }
 if(!hashes.size||!sources.size)throw Error('Missing public script policy inputs');
 return "default-src 'none'; script-src "+[...hashes,...sources].join(' ')+"; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'";
}
/* END PUBLIC PROXY SCRIPT POLICY */

// Public website proxy: never forward the browser session, authorization, or body.
// Only known public documents and static assets may be served on this origin.
function publicPath(path){
 let p;try{p=decodeURIComponent(path)}catch{return false}
 if(!p.startsWith('/')||/[\\%\x00-\x1f\x7f?#]/.test(p)||/%2f|%5c/i.test(path))return false;
 if(p==='/'||p==='/index.html'||p==='/section.html')return true;
 if(p.split('/').slice(1).some(x=>!x||x.startsWith('.')))return false;
 if(p.split('/').some(x=>/^admin(?:[-_.]|$)/i.test(x)))return false;
 return /\.(?:css|js|json|woff2?|ttf|otf|jpe?g|png|webp|gif|svg|ico|avif|pdf|txt|xml|webmanifest)$/i.test(p);
}
// Only live data and images may be fetched from mutable Pages.
// The metrics snapshot is public read-only data, never part of the editable DATA_PATHS.
const isLivePublicData=path=>DATA_PATHS.has(path)||path==='scholar-metrics.json';
async function livePublicAsset(request,url){
 if(!['GET','HEAD'].includes(request.method))return response('Method not allowed',405,'text/plain; charset=utf-8',{'Allow':'GET, HEAD'});
 if(!publicPath(url.pathname))return response('Not found',404);
 const upstream=new URL(SITE);upstream.pathname=url.pathname;upstream.search=url.search;
 const livePath=decodeURIComponent(url.pathname).slice(1);
 if(!isLivePublicData(livePath)&&!LIVE_IMAGE.test(livePath))return response('Not found',404);
 // New, minimal headers (not a copy of the inbound request).
 const headers=new Headers();
 for(const name of ['Accept','Accept-Language','If-None-Match','If-Modified-Since','Range']){
  const value=request.headers.get(name);if(value!==null)headers.set(name,value);
 }
 const r=await fetch(upstream.toString(),{method:request.method,headers,redirect:'manual'});
 const h=new Headers();
 for(const name of ['Content-Type','Cache-Control','ETag','Last-Modified','Content-Range','Accept-Ranges','Content-Disposition']){
  const value=r.headers.get(name);if(value!==null)h.set(name,value);
 }
 h.set('X-Robots-Tag','noindex, nofollow');
 h.set('X-Content-Type-Options','nosniff');
 h.set('Referrer-Policy','strict-origin-when-cross-origin');
 h.set('X-Frame-Options','DENY');
 h.set('X-ANML-Auth-Version',BUILD);
 if([301,302,303,307,308].includes(r.status)){
  const loc=r.headers.get('Location');if(!loc)return response('Invalid website redirect',502);
  const target=new URL(loc,upstream);
  if(target.origin!==SITE||!publicPath(target.pathname))return response('Unexpected website redirect',502);
  return new Response(null,{status:r.status,headers:{'Location':target.pathname+target.search+target.hash,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
 }
 // Treat HTML from missing assets as an error, not as executable public content.
 const type=h.get('Content-Type')||'';
 if(/^text\/html(?:;|$)/i.test(type))return response('Not found',404);
 if(/\.svg$/i.test(url.pathname))h.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox");
 return new Response(request.method==='HEAD'||[204,205,304].includes(r.status)?null:r.body,{status:r.status,headers:h});
}

// In pinned mode, executable and presentation assets never come from mutable main.
const RELEASE_MIME={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',otf:'font/otf',pdf:'application/pdf',txt:'text/plain; charset=utf-8',xml:'application/xml; charset=utf-8',webmanifest:'application/manifest+json'};
const LIVE_IMAGE=/\.(?:jpe?g|png|webp|gif|svg|ico|avif)$/i;
const IMAGE_MIME=/^image\/(?:jpeg|png|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon|avif)(?:;|$)/i;
async function pinnedPublicSite(request,url,sha){
 if(!['GET','HEAD'].includes(request.method))return response('Method not allowed',405,'text/plain; charset=utf-8',{'Allow':'GET, HEAD'});
 if(!publicPath(url.pathname))return response('Not found',404);
 const path=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);
 const isData=isLivePublicData(path),isImage=LIVE_IMAGE.test(path);
 if(isData||isImage){
  const asset=await livePublicAsset(request,url);
  const type=asset.headers.get('Content-Type')||'';
  if(![200,206,304].includes(asset.status))return response('Content unavailable',asset.status===404?404:502);
  if(asset.status!==304&&!(isData?/^application\/json(?:;|$)/i.test(type):IMAGE_MIME.test(type)))return response('Invalid content type',415);
  const h=new Headers(asset.headers);
  h.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox");
  if(isData)h.set('Cache-Control','no-cache');
  return new Response(asset.body,{status:asset.status,headers:h});
 }
 const ext=path.split('.').pop().toLowerCase(),type=RELEASE_MIME[ext];
 if(!type)return response('Not found',404);
 const raw=await releaseAsset(sha,path);
 let body=raw.body,policy="default-src 'none'; sandbox";
 if(ext==='html'){
  body=await raw.text();
  try{policy=await publicProxyPolicy(body,url.origin)}catch{return response('Approved public document security policy validation failed',502)}
 }
 if(request.method==='HEAD'){if(body&&typeof body.cancel==='function')await body.cancel();body=null}
 return response(body,200,type,{'Content-Security-Policy':policy,'X-ANML-Code-Release':sha});
}
async function servePublic(request,url,env){
 try{return await pinnedPublicSite(request,url,codeRelease(env))}
 catch(e){return response(e instanceof RequestError?e.message:'Public website temporarily unavailable',e instanceof RequestError?e.status:502)}
}

/* BEGIN ADMIN EDIT BRIDGE */
const EDIT_BRIDGE_SCRIPT = `(()=>{
 const origin='https://anml21-preview.mseanml21.workers.dev',peer=window.opener;
 const nonce=new URLSearchParams(location.search).get('nonce')||'',status=document.getElementById('status'),open=document.getElementById('open');
 if(!peer||!/^[a-f0-9-]{36}$/.test(nonce)){status.textContent='공개 편집 화면에서 다시 열어 주세요.';return}
 let target='',started=false,channel=null;
 const reply=(state)=>{try{peer.postMessage({type:'ANML_EDIT_BRIDGE_RESULT',nonce,state},origin)}catch{}};
 function enter(loggedIn){
  try{sessionStorage.setItem('anml21-bridge-edit',target)}catch{}
  location.replace(loggedIn?'/admin.html?edit='+encodeURIComponent(target):'/login');
 }
 async function route(){
  let loggedIn=false;
  try{const r=await fetch('/session',{cache:'no-store',credentials:'same-origin',redirect:'error'});loggedIn=r.ok}catch{}
  if(!loggedIn){reply('login');enter(false);return}
  open.hidden=false;open.onclick=()=>{reply('opening');enter(true)};
  if(typeof BroadcastChannel!=='function'){reply('opening');enter(true);return}
  try{
   channel=new BroadcastChannel('anml21-admin-navigation-v1');
   const tabs=new Map();let selected='',finished=false;
   const finish=ok=>{if(finished)return;finished=true;channel.close();status.textContent=ok?'기존 관리자 탭에 편집 위치를 전달했습니다.':'기존 관리자 탭의 작업 상태를 확인해 주세요.';reply(ok?'reused':'busy');if(ok)window.close()};
   channel.onmessage=e=>{const d=e.data;if(!d||d.request!==nonce)return;
    if(d.type==='present'&&typeof d.id==='string'&&!selected)tabs.set(d.id,{id:d.id,active:!!d.active});
    if(d.type==='result'&&selected)finish(d.ok===true);
   };
   channel.postMessage({type:'discover',request:nonce});
   setTimeout(()=>{if(finished)return;const list=[...tabs.values()].sort((a,b)=>Number(b.active)-Number(a.active));if(!list.length){finished=true;channel.close();reply('opening');enter(true);return}
    selected=list[0].id;channel.postMessage({type:'edit',id:selected,request:nonce,target});setTimeout(()=>finish(false),2200);
   },500);
  }catch{reply('opening');enter(true)}
 }
 window.addEventListener('message',e=>{
  if(started||e.origin!==origin||e.source!==peer||e.data?.type!=='ANML_EDIT_BRIDGE_REQUEST'||e.data.nonce!==nonce)return;
  const value=e.data.target;if(typeof value!=='string'||value.length>199||!/^[A-Za-z0-9:_-]+$/.test(value))return;
  started=true;target=value;status.textContent='관리자 탭 연결 중…';route();
 });
 peer.postMessage({type:'ANML_EDIT_BRIDGE_READY',nonce},origin);
 setTimeout(()=>{if(!started)status.textContent='연결 시간이 초과되었습니다. 공개 화면에서 다시 시도하세요.'},10000);
})()`;
async function editBridge(){
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(EDIT_BRIDGE_SCRIPT)));
 const policy="default-src 'none'; script-src 'sha256-"+btoa(String.fromCharCode(...digest))+"'; script-src-attr 'none'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
 return response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>관리자 연결</title><style>body{font:16px system-ui;max-width:36rem;margin:3rem auto;padding:1rem;color:#102946}button{padding:.7rem}</style><h1>관리자 연결</h1><p id="status" role="status">공개 편집 화면 연결 중…</p><button id="open" hidden>새 관리자 탭으로 계속</button><script>'+EDIT_BRIDGE_SCRIPT+'</script></html>',200,'text/html; charset=utf-8',{'Content-Security-Policy':policy});
}
/* END ADMIN EDIT BRIDGE */

// Best-effort per-isolate backpressure, not a global quota or an auth boundary.
// Only count navigation and login reads. Never interrupt a save, logout or callback.
const bursts = new Map();
let burstMinute = -1;
const burstWarnings = new Set();
function guardReads(request,url){
 if(request.method!=='GET'&&request.method!=='HEAD')return null;
 const path=url.pathname;
 let group;
 if(url.origin===HOST){
  if(path==='/login')group='login';
  else if(['/session','/admin','/admin.html','/admin-navigation-source'].includes(path))group='admin';
 }else if(url.origin===PREVIEW&&['/','/index.html','/section.html'].includes(path))group='preview';
 if(!group)return null;
 const ip=request.headers.get('CF-Connecting-IP');
 if(!ip||ip.length>64)return null;
 const now=Date.now(),minute=Math.floor(now/60000);
 if(minute!==burstMinute){bursts.clear();burstWarnings.clear();burstMinute=minute}
 const key=group+'|'+ip;
 if(!bursts.has(key)&&bursts.size>=4096)bursts.delete(bursts.keys().next().value);
 const count=(bursts.get(key)||0)+1;
 bursts.set(key,count);
 if(count<=(group==='login'?20:120))return null;
 if(!burstWarnings.has(group)){
  burstWarnings.add(group);
  console.warn('ANML_REQUEST_LIMIT',group);
 }
 const wait=60-Math.floor(now/1000)%60;
 const msg='요청이 많습니다. '+wait+'초 후 다시 시도하세요.';
 const api=path==='/session';
 return response(api?JSON.stringify({message:msg}):msg,429,api?'application/json; charset=utf-8':'text/plain; charset=utf-8',{'Retry-After':String(wait)});
}
export default {async fetch(request,env){
 const url=new URL(request.url), path=url.pathname, method=request.method;
 const limited=guardReads(request,url);if(limited)return limited;
 if(url.origin===PREVIEW){
  if(path==='/version'&&method==='GET'){try{return json({version:BUILD,mode:'preview',...releaseFields(env)})}catch(e){return json({version:BUILD,codeMode:'invalid'},503)}}
  if(/^\/(?:admin(?:[\/.-]|$)|api(?:\/|$)|session(?:\/|$)|login(?:\/|$)|callback(?:\/|$)|logout(?:\/|$)|signed-out(?:\/|$)|edit-bridge(?:\/|$))/i.test(path))return response('Not found',404);
  return servePublic(request,url,env);
 }
 if(url.origin!==HOST)return response('Unknown host',404);
 if(method==='GET'&&path==='/version'){try{return json({version:BUILD,previewOrigin:PREVIEW,...releaseFields(env)})}catch(e){return json({version:BUILD,codeMode:'invalid'},503)}}
 if(method==='GET'&&path==='/edit-bridge')return editBridge();
 if(path.startsWith('/admin-code/')){
  if(!['GET','HEAD'].includes(method)||url.search)return response('Not found',404);
  try{
   const sha=codeRelease(env),m=path.match(/^\/admin-code\/([a-f0-9]{40})\/(.+)$/);
   if(!m||m[1]!==sha||!ADMIN_CODE_NAME.test(m[2]))return response('Not found',404);
   const raw=await releaseAsset(sha,'admin-code/'+m[2]);
   const type=m[2].endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8';
   if(method==='HEAD')await raw.body?.cancel();
   return response(method==='HEAD'?null:raw.body,200,type,{'Content-Security-Policy':"default-src 'none'; sandbox",'X-ANML-Code-Release':sha});
  }catch(e){return response('Approved admin code unavailable',e instanceof RequestError?e.status:502)}
 }
 // Public requests must not depend on OAuth configuration or trigger GitHub identity calls.
 const reserved=['/login','/callback','/logout','/signed-out','/admin','/admin.html','/session','/version','/api','/admin-assets','/admin-navigation-source','/edit-bridge'];
 const isAuth=reserved.includes(path)||path.startsWith('/api/')||path.startsWith('/admin-assets/');
 if(!isAuth){
   if(['GET','HEAD'].includes(method)&&['/','/index.html','/section.html'].includes(path))return redirect(PREVIEW+path+url.search);
   // Keep image display on the admin origin, never executable public resources.
   if(!/\.(?:jpe?g|png|webp|gif|svg|ico|avif)$/i.test(path))return response('Not found',404);
   try{const asset=await livePublicAsset(request,url);
    if(![200,206,304].includes(asset.status))return response('Not found',404);
    if(asset.status!==304&&!/^image\/(?:jpeg|png|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon|avif)(?:;|$)/i.test(asset.headers.get('Content-Type')||''))return response('Invalid image',415);
    const headers=new Headers(asset.headers);headers.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox");
    return new Response(asset.body,{status:asset.status,headers});
   }catch{return response('Public image unavailable',502)}
 }
 if(!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET||!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return errorPage('인증 서버 설정이 완료되지 않았습니다.',503);
 let stage='request';
 try{
  if(method==='GET'&&path==='/login'){
   stage='L1';
   const state=random(32), verifier=random(48);
   const challenge=b64(await crypto.subtle.digest('SHA-256',enc.encode(verifier)));
   stage='L2';
   const auth=new URL('https://github.com/login/oauth/authorize');
   auth.search=new URLSearchParams({client_id:String(env.GITHUB_CLIENT_ID).trim(),redirect_uri:HOST+'/callback',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}).toString();
   stage='L3';
   return redirect(auth.toString(),[cookie(FLOW,await seal({state,verifier,exp:Date.now()+600000},env),600)]);
  }
  if(method==='GET'&&path==='/callback'){
   stage='C1';
   let flow;
   try{const [iv,cipher]=getCookie(request,FLOW).split('.');flow=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode(HOST)},await key(env),unb64(cipher))))}catch{}
   const code=url.searchParams.get('code'),state=url.searchParams.get('state');
   if(!flow||flow.exp<=Date.now()||!state||state!==flow.state||!code)return errorPage('로그인 요청이 만료되었거나 취소되었습니다.');
   stage='C2';
   const r=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'ANML21-Website-Admin'},body:new URLSearchParams({client_id:String(env.GITHUB_CLIENT_ID).trim(),client_secret:String(env.GITHUB_CLIENT_SECRET).trim(),code,redirect_uri:HOST+'/callback',code_verifier:flow.verifier}).toString(),redirect:'manual'});
   if(!r.ok)return errorPage('GitHub 인증 요청 실패 (C2, HTTP '+r.status+').',502);
   stage='C3';
   const d=await r.json();
   if(typeof d.access_token!=='string'){const allowed=['incorrect_client_credentials','redirect_uri_mismatch','bad_verification_code','incorrect_code_verifier','access_denied','unverified_user_email','application_suspended'];return errorPage('GitHub 인증에 실패했습니다. (C3'+(allowed.includes(d.error)?': '+d.error:'')+')');}
   const token=d.access_token;
   stage='C4';
   const diagnostic={};
   const user=await identity(token,env,diagnostic);
   if(!user)return errorPage('홈페이지 관리자 권한을 확인하지 못했습니다. 인증 계정: '+(diagnostic.login||'확인 불가')+' · 사유: '+(diagnostic.reason||'권한 확인 실패')+'. Write 이상 권한이 있는 계정을 선택해 주세요. ('+BUILD+')',403);
   const age=Math.min(8*3600,Number(d.expires_in)||8*3600)-60;
   if(age<=0)return errorPage('로그인 토큰이 만료되었습니다.');
   stage='C6';
   const value=await seal({token,login:user.login,exp:Date.now()+age*1000},env);
   stage='C7';
   return redirect(HOST+'/admin.html',[cookie(FLOW,'',0),cookie(SESSION,value,age)]);
  }
  if(path==='/logout'&&method==='POST'){
   if(request.headers.get('Origin')!==HOST)return json({message:'Invalid origin'},403);
   const s=await openSession(request,env);
   if(s){try{await fetch('https://api.github.com/applications/'+encodeURIComponent(env.GITHUB_CLIENT_ID)+'/token',{method:'DELETE',headers:{...ghHeaders(s.token),'Authorization':'Basic '+btoa(env.GITHUB_CLIENT_ID+':'+env.GITHUB_CLIENT_SECRET),'Content-Type':'application/json'},body:JSON.stringify({access_token:s.token}),redirect:'error'})}catch{}}
   return response(null,204,'text/plain',{'Set-Cookie':cookie(SESSION,'',0)});
  }
  if(method==='GET'&&path==='/signed-out')return loginPage();
  if(method==='GET'&&path==='/admin')return redirect('/admin.html'+url.search);
  const session=await openSession(request,env);
  if(method==='GET'&&path==='/admin.html'){
   if(!session)return loginPage();
   stage='A1';
   if(!await identity(session.token,env))return errorPage('현재 GitHub 계정에는 홈페이지 관리자 권한이 없습니다. Write 이상 권한이 있는 다른 계정으로 로그인하세요.',403);
   const sha=codeRelease(env);
   const r=await releaseAsset(sha,'admin.html');
   const html=await r.text();
   let prepared;try{prepared=await prepareAdminDocument(html,sha)}catch{return errorPage('관리자 화면 보안 검사에 실패했습니다. 승인된 코드와 Worker 버전을 확인하세요.',502)}
   return response(prepared.body,200,'text/html; charset=utf-8',{'Content-Security-Policy':prepared.policy,'X-Robots-Tag':'noindex, nofollow','X-ANML-Code-Release':sha});
  }
  if(method==='GET'&&path==='/admin-navigation-source'){
   if(!session||!await identity(session.token,env))return response('Unauthorized',401);
   const sha=codeRelease(env),raw=await releaseAsset(sha,'index.html');
   return response(await raw.text(),200,'text/plain; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; sandbox"});
  }
  if(method==='GET'&&path==='/session'){
   const user=session?await identity(session.token,env):null;
   if(!user)return json({message:'로그인이 만료되었거나 관리자 권한이 없습니다.'},401);
   return json(user);
  }
  // Latest-commit image previews retain their previous access controls under a dedicated path.
  const asset=path.startsWith('/admin-assets/')?path.slice('/admin-assets/'.length):'';
  if(method==='GET'&&/^covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(asset)){
   if(!session||!await identity(session.token,env))return response('Unauthorized',401);
   const r=await fetch(RAW+asset,{redirect:'manual'});
   if(!r.ok)return response('Not found',404);
   const type=r.headers.get('Content-Type')||'application/octet-stream';
   if(!/^image\/(jpeg|png|webp)(;|$)/i.test(type))return response('Invalid image',415);
   return response(r.body,200,type);
  }
  if(method==='GET'&&ROOT_IMAGE.test(asset)){
   const user=session?await identity(session.token,env):null;
   if(user?.role!=='owner')return response('Forbidden',403);
   const r=await fetch(RAW+asset,{redirect:'manual',cf:{cacheTtl:0}});
   if(!r.ok)return response('Not found',404);
   const type=r.headers.get('Content-Type')||'application/octet-stream';
   if(!/^image\/(?:jpeg|png|webp)(?:;|$)/i.test(type))return response('Invalid image',415);
   return response(r.body,200,type);
  }
  if(path.startsWith('/api/')){
   const user=session?await identity(session.token,env):null;
   if(!user)return json({message:'로그인이 만료되었거나 관리자 권한이 없습니다.'},401);
   const endpoint=path.slice(4),prepare=url.search==='?prepare=1';
   if(endpoint==='/data-manifest'&&method==='GET'&&!url.search){
    return await dataManifest(session.token);
   }
   if(endpoint==='/maintenance/history'&&method==='GET'){
    if(user.role!=='owner')return json({message:'총괄 관리자 전용 기능입니다.'},403);
    return await maintenanceHistory(await installationToken(env),url.searchParams);
   }
   if(endpoint==='/maintenance/history-tree'&&method==='GET'){
    if(user.role!=='owner')return json({message:'총괄 관리자 전용 기능입니다.'},403);
    return json((await historyImageTree(await installationToken(env),url.searchParams.get('ref'))).images);
   }
   if(endpoint==='/write/commit'&&method==='POST'&&!url.search){
    if(request.headers.get('Origin')!==HOST)return json({message:'Invalid origin'},403);
    return await publishPreparedWrite(request,env,user);
   }
   if(endpoint==='/maintenance/restore'&&method==='POST'&&(!url.search||prepare)){
    if(user.role!=='owner'||request.headers.get('Origin')!==HOST)return json({message:'총괄 관리자 전용 기능입니다.'},403);
    return await maintenanceRestore(request,env,user,prepare);
   }
   if(endpoint==='/maintenance/scan'&&!url.search){
    if(user.role!=='owner')return json({message:'총괄 관리자 전용 기능입니다.'},403);
    if(method!=='POST')return json({message:'관리자 페이지를 새로고침하여 새 검사 기능을 사용하세요.'},409);
    if(request.headers.get('Origin')!==HOST)return json({message:'Invalid origin'},403);
    const b=await readBody(request,128000);
    requireOK(b.proof===undefined||typeof b.proof==='string','검사 요청 형식 오류');
    return json(await maintenanceScan(await installationToken(env),env,user,b.proof));
   }
   if(endpoint==='/maintenance/delete'&&method==='POST'&&(!url.search||prepare)){
    if(user.role!=='owner'||request.headers.get('Origin')!==HOST)return json({message:'총괄 관리자 전용 기능입니다.'},403);
    return await maintenanceDelete(request,env,user,prepare);
   }
   // Deployment tracking: fixed read-only paths; use the authenticated user session.
   if(method==='GET'&&((endpoint==='/actions/runs'&&url.search==='?branch=main&per_page=20')||(/^\/compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40}$/.test(endpoint)&&!url.search))){
    const r=await githubFetch(API+endpoint+url.search,{headers:ghHeaders(session.token)});
    const limits={};
    for(const name of ['X-RateLimit-Limit','X-RateLimit-Remaining','X-RateLimit-Reset','Retry-After']){const value=r.headers.get(name);if(value!==null)limits[name]=value}
    return response(await r.text(),r.status,'application/json; charset=utf-8',limits);
   }
   if(method==='GET'&&readPermitted(endpoint,url.search)){
    const r=await githubFetch(API+endpoint+url.search,{headers:ghHeaders(session.token)});
    return response(await r.text(),r.status,'application/json; charset=utf-8');
   }
   if(method!=='POST'||(url.search&&!(prepare&&endpoint==='/save'))||!['/upload','/save','/check-installation'].includes(endpoint))return json({message:'허용되지 않은 API입니다.'},403);
   if(request.headers.get('Origin')!==HOST)return json({message:'Invalid origin'},403);
   if(endpoint==='/check-installation'){
    if(user.role!=='owner')return json({message:'관리자 전용 확인 기능입니다.'},403);
    const appToken=await installationToken(env);
    const ref=await apiJSON(appToken,'/git/ref/heads/main');
    return json({ok:SHA.test(ref.object?.sha),role:user.role,login:user.login,id:user.id});
   }
   if(endpoint==='/upload')return await uploadImage(request,env,user);
   return await saveContent(request,env,user,prepare);
  }
  return response('Not found',404);
 }catch(e){if(e instanceof RequestError)return json({message:e.message},e.status);const kind=e instanceof GitHubRequestError?e.code:['TypeError','OperationError','DataError','InvalidAccessError','SyntaxError','NetworkError','NotSupportedError'].includes(e?.name)?e.name:'Error';console.error('ANML21 auth failure',stage,kind);const msg='인증 서버 요청에 실패했습니다. ('+BUILD+' / '+stage+' / '+kind+')';return path.startsWith('/api/')||path==='/session'?json({message:msg},502):errorPage(msg,502)}
}};