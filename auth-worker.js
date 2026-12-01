// ANML21 GitHub App authentication Worker. Configure secrets in Cloudflare, not here.
const BUILD = 'anml-auth-v6';
const HOST = 'https://anml21-auth.mseanml21.workers.dev';
const SITE = 'https://anml21.yonsei.ac.kr';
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
function response(body,status=200,type='text/plain; charset=utf-8',extra={}){
 return new Response(body,{status,headers:{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-ANML-Auth-Version':BUILD,...extra}});
}
function redirect(to,cookies=[]){
 const h=new Headers({'Location':to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
 for(const c of cookies)h.append('Set-Cookie',c);
 return new Response(null,{status:303,headers:h});
}
function json(data,status=200){return response(JSON.stringify(data),status,'application/json; charset=utf-8')}
function loginPage(){
 return response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ANML21 관리자 로그인</title><style>body{font:16px/1.6 system-ui;color:#102946;background:#f3f6f9;margin:0}main{max-width:540px;margin:70px auto;padding:30px;background:white;border:1px solid #dce4eb;border-radius:8px}a{display:inline-block;background:#102946;color:white;text-decoration:none;border-radius:5px;padding:12px 20px}small{color:#647789}</style><main><h1>ANML21 관리자 로그인</h1><p>연구실 저장소에 쓰기 권한이 있는 GitHub 계정으로 로그인하세요.</p><p><a href="/login">GitHub 계정으로 로그인</a></p><small>ANML21 · Publication management</small></main></html>',200,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",'X-Robots-Tag':'noindex, nofollow'});
}
function errorPage(message,status=400){
 return response('<!doctype html><meta charset="utf-8"><title>ANML21 Admin</title><main style="font:16px system-ui;max-width:600px;margin:80px auto;padding:20px"><h2>ANML21 관리자 로그인</h2><p>'+message+'</p><p><a href="/login">다시 로그인</a> · <a href="'+SITE+'/admin.html">기존 토큰 방식</a></p></main>',status,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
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
async function canWrite(token){
 // Use stable numeric repository ID, which is independent of repository renames.
 const r=await githubFetch('https://api.github.com/repositories/1474254861',{headers:ghHeaders(token)});
 if(r.status===401||r.status===403||r.status===404)return false;
 if(!r.ok)throw new GitHubRequestError('repo_http_'+r.status);
 let d;try{d=await r.json()}catch{throw new GitHubRequestError('repo_invalid_json')}
 if(!d||typeof d!=='object'||typeof d.full_name!=='string')throw new GitHubRequestError('repo_unexpected_response');
 return String(d.id)==='1474254861'&&d.full_name.toLowerCase()===REPO.toLowerCase()&&d.permissions?.push===true;
}
function permitted(method,path,query){
 if(method==='GET'){
  if(path==='/git/ref/heads/main')return !query;
  if(/^\/git\/commits\/[a-f0-9]{40}$/.test(path))return !query;
  if(path==='/contents/content.js'||["/contents/data/papers.json","/contents/data/patents.json","/contents/data/international-conferences.json","/contents/data/local-conferences.json","/contents/data/books.json","/contents/data/members.json","/contents/data/professor.json","/contents/data/news.json","/contents/data/gallery.json","/contents/data/seminars.json"].includes(path))return /^\?ref=[a-f0-9]{40}$/.test(query);
 }
 if(query)return false;
 if(method==='POST')return ['/git/blobs','/git/trees','/git/commits'].includes(path);
 return method==='PATCH'&&path==='/git/refs/heads/main';
}
export default {async fetch(request,env){
 const url=new URL(request.url), path=url.pathname, method=request.method;
 if(url.origin!==HOST)return response('Unknown host',404);
 if(method==='GET'&&path==='/version')return json({version:BUILD});
 if(!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET||!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return errorPage('인증 서버 설정이 완료되지 않았습니다.',503);
 let stage='request';
 try{
  if(method==='GET'&&path==='/login'){
   stage='L1';
   const state=random(32), verifier=random(48);
   const challenge=b64(await crypto.subtle.digest('SHA-256',enc.encode(verifier)));
   stage='L2';
   const auth=new URL('https://github.com/login/oauth/authorize');
   auth.search=new URLSearchParams({client_id:String(env.GITHUB_CLIENT_ID).trim(),redirect_uri:HOST+'/callback',state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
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
   let allowed;try{allowed=await canWrite(token)}catch(e){if(e instanceof GitHubRequestError)throw e;const m=String(e?.message||'').toLowerCase();throw new GitHubRequestError(m.includes('url')?'invalid_url':m.includes('header')?'invalid_header':m.includes('null')?'null_response':m.includes('not a function')?'invalid_response_type':'permission_check_exception')}
   if(!allowed)return errorPage('ANML21 저장소 쓰기 권한이 없습니다. 앱 설치 및 개인 권한을 확인하세요. ('+BUILD+')',403);
   stage='C5';
   const ur=await githubFetch('https://api.github.com/user',{headers:ghHeaders(token)});
   if(!ur.ok)return errorPage('GitHub 사용자 정보를 확인하지 못했습니다.',403);
   const user=await ur.json();
   if(typeof user.login!=='string')return errorPage('GitHub 사용자 정보를 확인하지 못했습니다.',403);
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
  if(method==='GET'&&path==='/section.html')return redirect(SITE+'/section.html?view=paper');
  const session=await openSession(request,env);
  if(method==='GET'&&(path==='/'||path==='/admin.html')){
   if(!session)return loginPage();
   stage='A1';
   const ref=await githubFetch(API+'/git/ref/heads/main',{headers:ghHeaders(session.token)});
   if(!ref.ok)return errorPage('관리자 화면의 최신 버전을 확인하지 못했습니다.',502);
   const sha=(await ref.json())?.object?.sha;
   if(!/^[a-f0-9]{40}$/.test(sha||''))return errorPage('관리자 화면의 버전 정보가 올바르지 않습니다.',502);
   const r=await fetch('https://raw.githubusercontent.com/'+REPO+'/'+sha+'/admin.html',{redirect:'manual',cf:{cacheTtl:0}});
   if(!r.ok)return errorPage('관리자 화면을 불러오지 못했습니다.',502);
   return response(await r.text(),200,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://api.crossref.org https://api.github.com; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",'X-Robots-Tag':'noindex, nofollow'});
  }
  if(method==='GET'&&path==='/session'){
   if(!session||!await canWrite(session.token))return json({message:'로그인이 만료되었거나 쓰기 권한이 없습니다.'},401);
   return json({login:session.login});
  }
  if(method==='GET'&&/^\/covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(path)){
   if(!session)return response('Unauthorized',401);
   const r=await fetch(RAW+path.slice(1),{redirect:'manual'});
   if(!r.ok)return response('Not found',404);
   const type=r.headers.get('Content-Type')||'application/octet-stream';
   if(!/^image\/(jpeg|png|webp)(;|$)/i.test(type))return response('Invalid image',415);
   return response(r.body,200,type);
  }
  if(path.startsWith('/api/')){
   if(!session)return json({message:'로그인이 만료되었습니다. 다시 로그인하세요.'},401);
   const endpoint=path.slice(4);
   if(!permitted(method,endpoint,url.search))return json({message:'Unsupported endpoint'},403);
   if(method!=='GET'&&request.headers.get('Origin')!==HOST)return json({message:'Invalid origin'},403);
   if(!await canWrite(session.token))return json({message:'저장소 쓰기 권한이 없습니다.'},403);
   let body;
   if(method!=='GET'){
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return json({message:'JSON required'},415);
    if(Number(request.headers.get('Content-Length'))>5*1024*1024)return json({message:'Request too large'},413);
    body=await request.text();if(body.length>5*1024*1024)return json({message:'Request too large'},413);
   }
   const r=await githubFetch(API+endpoint+url.search,{method,headers:{...ghHeaders(session.token),...(body?{'Content-Type':'application/json'}:{})},...(body?{body}:{})});
   return response([204,205,304].includes(r.status)?null:await r.text(),r.status,'application/json; charset=utf-8');
  }
  return response('Not found',404);
 }catch(e){const kind=e instanceof GitHubRequestError?e.code:['TypeError','OperationError','DataError','InvalidAccessError','SyntaxError','NetworkError','NotSupportedError'].includes(e?.name)?e.name:'Error';console.error('ANML21 auth failure',stage,kind);const msg='인증 서버 요청에 실패했습니다. ('+BUILD+' / '+stage+' / '+kind+')';return path.startsWith('/api/')||path==='/session'?json({message:msg},502):errorPage(msg,502)}
}};
