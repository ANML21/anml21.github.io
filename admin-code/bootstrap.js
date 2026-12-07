
/* Independent bootstrap: also runs when the main editor script cannot initialize. */
(function(){
 var host='https://anml21-auth.mseanml21.workers.dev';
 function el(id){return document.getElementById(id)}
 function fail(message){
  if(!el('workspace').hidden)return;
  el('authHeading').textContent='관리자 연결 확인 필요';
  el('authProgress').dataset.state='error';
  el('authProgress').hidden=false;
  el('authStatusTitle').textContent='관리자 화면 초기화 실패';
  el('authStatusText').textContent='페이지를 다시 열거나 최신 Chrome 또는 Safari에서 접속하세요.';
  el('authDetails').textContent=String(message||'초기화가 시작되지 않았습니다.').slice(0,240);
  el('authDetails').hidden=false;
  el('authRecovery').hidden=false;
 }
 if(location.origin!==host){
  el('authStatusTitle').textContent='관리자 인증 서버로 이동 중…';
  el('authStatusText').textContent='정식 관리자 페이지 주소로 연결합니다.';
  el('authRecovery').hidden=false;
  location.replace(host+'/admin.html');
  return;
 }
 var timer=setTimeout(function(){if(!window.ANMLAdminAuthStarted)fail('관리자 스크립트가 시작되지 않았습니다.');},8000);
 window.addEventListener('error',function(e){if(!window.ANMLAdminAuthStarted)fail(e.message||'스크립트 실행 오류');});
 window.addEventListener('unhandledrejection',function(e){if(el('workspace').hidden&&el('authProgress').dataset.state==='checking')fail(e.reason&&e.reason.message||'인증 초기화 오류');});
 window.ANMLAdminAuthStarting=function(){window.ANMLAdminAuthStarted=true;clearTimeout(timer);};
})();
