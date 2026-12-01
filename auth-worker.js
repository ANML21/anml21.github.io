// ANML21 GitHub App authentication Worker. Configure secrets in Cloudflare, not here.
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
 return new Response(body,{status,headers:{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',...extra}});
}
function redirect(to,cookies=[]){
 const h=new Headers({'Location':to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
 for(const c of cookies)h.append('Set-Cookie',c);
 return new Response(null,{status:303,headers:h});
}
function json(data,status=200){return response(JSON.stringify(data),status,'application/json; charset=utf-8')}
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
async function canWrite(token){
 const r=await fetch(API,{headers:ghHeaders(token),redirect:'error'});
 if(!r.ok)return false;
 const d=await r.json();
 return d.full_name?.toLowerCase()===REPO.toLowerCase()&&d.permissions?.push===true;
}
function permitted(method,path,query){
 if(method==='GET'){
  if(path==='/git/ref/heads/main')return !query;
  if(/^\/git\/commits\/[a-f0-9]{40}$/.test(path))return !query;
  if(path==='/contents/content.js')return /^\?ref=[a-f0-9]{40}$/.test(query);
 }
 if(query)return false;
 if(method==='POST')return ['/git/blobs','/git/trees','/git/commits'].includes(path);
 return method==='PATCH'&&path==='/git/refs/heads/main';
}
export default {async fetch(request,env){
 const url=new URL(request.url), path=url.pathname, method=request.method;
 if(url.origin!==HOST)return response('Unknown host',404);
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
   if(!await canWrite(token))return errorPage('ANML21 저장소 쓰기 권한이 없습니다. 앱 설치 및 개인 권한을 확인하세요.',403);
   stage='C5';
   const ur=await fetch('https://api.github.com/user',{headers:ghHeaders(token),redirect:'error'});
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
  if(method==='GET'&&path==='/section.html')return redirect(SITE+'/section.html?view=paper');
  const session=await openSession(request,env);
  if(method==='GET'&&(path==='/'||path==='/admin.html')){
   if(!session)return redirect(HOST+'/login');
   stage='A1';
   const r=await fetch(RAW+'admin.html',{redirect:'error',cf:{cacheTtl:0}});
   if(!r.ok)return errorPage('관리자 화면을 불러오지 못했습니다.',502);
   return response(await r.text(),200,'text/html; charset=utf-8',{'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://api.crossref.org https://api.github.com; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",'X-Robots-Tag':'noindex, nofollow'});
  }
  if(method==='GET'&&path==='/session'){
   if(!session||!await canWrite(session.token))return json({message:'로그인이 만료되었거나 쓰기 권한이 없습니다.'},401);
   return json({login:session.login});
  }
  if(method==='GET'&&/^\/covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(path)){
   if(!session)return response('Unauthorized',401);
   const r=await fetch(RAW+path.slice(1),{redirect:'error'});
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
   const r=await fetch(API+endpoint+url.search,{method,headers:{...ghHeaders(session.token),...(body?{'Content-Type':'application/json'}:{})},...(body?{body}:{}),redirect:'error'});
   return response([204,205,304].includes(r.status)?null:await r.text(),r.status,'application/json; charset=utf-8');
  }
  return response('Not found',404);
 }catch(e){const kind=['TypeError','OperationError','DataError','InvalidAccessError','SyntaxError','NetworkError','NotSupportedError'].includes(e?.name)?e.name:'Error';console.error('ANML21 auth failure',stage,kind);const msg='인증 서버 요청에 실패했습니다. ('+stage+' / '+kind+')';return path.startsWith('/api/')||path==='/session'?json({message:msg},502):errorPage(msg,502)}
}};
