const verbApiBase = 'https://play-your-life-verb.yesandthomas.chatgpt.site/api';
async function requestVerbApi(path,{method='GET',body,token,keepalive=false}={}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['X-Verb-Session'] = token;
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  try {
    const response = await fetch(verbApiBase+path,{method,headers,keepalive,body:body===undefined?undefined:JSON.stringify(body),
      credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});
    if (!response.ok) throw Object.assign(new Error('request_failed'),{status:response.status});
    return await response.json();
  } finally { clearTimeout(timer); }
}

/* Published questions live on the server. Personal wording is stored on this browser. */
const QuestionEditing = (() => {
  const sessionKey = 'question-school.life-verb.admin-session';
  const fields = {question:'돌아보는 질문', action:'실천 질문'};
  let shared = {}, personal = {}, session = null;
  let inflight = null, epoch = 0, lastRead = 0, expiryTimer;
  const slot = (id,field) => id + '.' + field;
  const original = id => VERBS.find(c=>c.id===id) || custom.find(c=>c.id===id);
  const commonText = (card,field) => shared[slot(card.id,field)]?.text ?? card[field];
  const revision = (id,field) => shared[slot(id,field)]?.revision || 0;
  const hasSession = () => !!session && session.expires > Date.now();
  const editingPublic = id => hasSession() && builtInIllustrations.has(id);

  function readPersonal() {
    const data = read('personal-questions',{});
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  }
  function hasPersonal(id,field) {
    return !editingPublic(id) && typeof personal[slot(id,field)] === 'string';
  }
  function resolve(card) {
    const resolved = {...card};
    for (const field of Object.keys(fields)) {
      resolved[field] = hasPersonal(card.id,field) ? personal[slot(card.id,field)] : commonText(card,field);
    }
    return resolved;
  }
  function parseShared(data) {
    if (!Array.isArray(data)) throw new Error('invalid_questions');
    const result = {};
    for (const row of data) {
      if (!builtInIllustrations.has(row?.id) || !Object.hasOwn(fields,row.field) ||
          typeof row.text !== 'string' || !row.text.trim() || row.text.length > 240 ||
          !Number.isSafeInteger(row.revision) || row.revision < 1) throw new Error('invalid_question');
      result[slot(row.id,row.field)] = row;
    }
    return result;
  }
  function cacheShared() {
    try { localStorage.setItem(keyPrefix+'published-questions',JSON.stringify(Object.values(shared))); } catch {}
  }
  function refreshViews() {
    $('admin-login').innerHTML = icon('lock') + (hasSession() ? '관리자 로그아웃' : '관리자 로그인');
    render();
    if (!current || !$('detail').open) return;
    const updated = getCard(current.id);
    if (!updated) return;
    current = updated;
    for (const field of Object.keys(fields)) {
      const prompt = $('detail').querySelector('[data-prompt="'+field+'"]');
      if (prompt) prompt.textContent = current[field];
      const note = $('detail').querySelector('[data-personal="'+field+'"]');
      if (note) note.hidden = !hasPersonal(current.id,field);
    }
  }

  function refresh(force=false) {
    if (inflight) return inflight;
    if (!force && Date.now()-lastRead<10000) return Promise.resolve();
    const before = epoch;
    inflight = requestVerbApi('/questions').then(data=>{
      if (before!==epoch) return;
      const latest = parseShared(data.questions);
      const changed = JSON.stringify(shared)!==JSON.stringify(latest);
      shared=latest;lastRead=Date.now();cacheShared();
      if(changed)refreshViews();
    }).finally(()=>{inflight=null;});
    return inflight;
  }
  function setSession(value) {
    session=value;clearTimeout(expiryTimer);
    try {
      if(value)sessionStorage.setItem(sessionKey,JSON.stringify(value));
      else sessionStorage.removeItem(sessionKey);
    } catch {}
    if(value)expiryTimer=setTimeout(()=>{setSession(null);},Math.max(0,value.expires-Date.now()));
    refreshViews();
  }
  function storageChange(key) {
    if(key===keyPrefix+'personal-questions'){personal=readPersonal();refreshViews();}
    if(key===keyPrefix+'published-questions')refresh(true).catch(()=>{});
  }
  function writePersonal(id,field,text) {
    const next=readPersonal();
    if(text===null)delete next[slot(id,field)];
    else next[slot(id,field)]=text;
    if(!persist('personal-questions',next))return false;
    personal=next;refreshViews();return true;
  }
  function forgetCard(id) {
    const next=readPersonal();
    for(const field of Object.keys(fields))delete next[slot(id,field)];
    if(!persist('personal-questions',next))return false;
    personal=next;return true;
  }
  function adminDialog() {
    if(hasSession()) {
      showUtility('관리자 모드','<p>연필을 눌러 공통 기본 질문을 편집할 수 있습니다.</p><button class="secondary wide" id="end-admin">관리자 로그아웃</button>');
      return;
    }
    showUtility('관리자 로그인','<form id="admin-form"><p>로그인하면 모든 방문자가 보는 기본 질문을 수정할 수 있습니다.</p>'+
      '<label class="field"><span>관리자 비밀번호</span><input name="password" type="password" autocomplete="current-password" required maxlength="256"></label>'+
      '<button type="submit" class="primary wide">로그인</button></form>');
    $('admin-form').elements.password.focus();
  }
  async function login(form) {
    const button=form.querySelector('button');button.disabled=true;
    try {
      const data=await requestVerbApi('/session',{method:'POST',body:{password:form.elements.password.value}});
      if(!/^[a-f0-9]{64}$/.test(data.token)||!Number.isFinite(data.expires))throw Error('invalid_session');
      if(!form.isConnected||!$('utility').open){await requestVerbApi('/session',{method:'DELETE',token:data.token});return;}
      form.elements.password.value='';setSession({token:data.token,expires:data.expires});
      $('utility').close();notify('관리자 모드입니다. 카드의 연필을 눌러 기본 질문을 수정하세요.');
    } catch(error) {
      if(form.isConnected && $('utility').open)notify(error.status===401?'비밀번호를 확인해 주세요.':error.status===429?'로그인 시도가 많습니다. 10분 뒤에 다시 시도해 주세요.':'로그인 서버에 연결할 수 없습니다. 다시 시도해 주세요.');
    } finally {button.disabled=false;}
  }
  async function logout(button) {
    button.disabled=true;
    try {
      if(session)await requestVerbApi('/session',{method:'DELETE',token:session.token});
    } catch(error) {
      if(error.status!==401){button.disabled=false;notify('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.');return;}
    }
    setSession(null);
    if(button.isConnected && $('utility').open)$('utility').close();
    notify('관리자 모드를 종료했습니다.');
  }
  function openEditor(id,field) {
    const card=original(id);
    if(!card||!Object.hasOwn(fields,field))return;
    const isPublic=editingPublic(id), label=fields[field];
    const scope=isPublic?'공통 기본 질문':'내 질문';
    const initial=isPublic?commonText(card,field):resolve(card)[field];
    const note=isPublic?'저장하면 앞으로 이 카드를 여는 모든 방문자의 기본 질문이 바뀝니다.':'수정한 질문은 이 브라우저에서 나에게만 보입니다.';
    const reset=!isPublic && hasPersonal(id,field)?'<button type="button" class="text-button" id="reset-question">기본 질문으로 되돌리기</button>':'';
    showUtility(scope+' 수정','<form id="prompt-form" data-card="'+id+'" data-field="'+field+'" data-public="'+isPublic+'" data-revision="'+revision(id,field)+'">'+
      '<p class="editor-context">'+esc(card.verb)+' · '+label+'</p><label class="field"><span>'+scope+'</span>'+
      '<textarea name="wording" rows="4" required maxlength="240">'+esc(initial)+'</textarea></label><p class="note-help">'+note+'</p>'+
      '<div class="action-line editor-actions"><button type="submit" class="primary">'+scope+' 저장</button><button type="button" class="secondary" data-close>취소</button></div>'+reset+'</form>');
    $('prompt-form').elements.wording.focus();
  }
  async function savePrompt(form) {
    const {card:id,field,public:publicMode}=form.dataset;
    const value=form.elements.wording.value.trim(),card=original(id);
    if(!card || !value || value.length>240){notify('질문을 1~240자로 입력해 주세요.');return;}
    if(publicMode!=='true') {
      if(writePersonal(id,field,value===commonText(card,field)?null:value)){
        $('utility').close();notify('내 질문을 저장했습니다.');
      }
      return;
    }
    if(!hasSession()){notify('관리자 세션이 끝났습니다. 다시 로그인해 주세요.');return;}
    const button=form.querySelector('[type=submit]');button.disabled=true;
    try {
      const row=await requestVerbApi('/questions/'+id+'/'+field,{method:'PUT',token:session.token,body:{text:value,revision:Number(form.dataset.revision)}});
      Object.assign(shared,parseShared([row]));epoch++;lastRead=0;cacheShared();refreshViews();
      if(form.isConnected && $('utility').open)$('utility').close();
      notify('공통 기본 질문을 저장했습니다.');
    } catch(error) {
      if(error.status===401)setSession(null);
      if(error.status===409){
        try{await refresh(true);}catch{}
        if(form.isConnected && $('utility').open)notify('다른 곳에서 먼저 수정했습니다. 변경 내용을 복사한 뒤 창을 닫고 최신 질문을 확인해 주세요.');
      } else if(form.isConnected && $('utility').open)notify(error.status===401?'관리자 세션이 끝났습니다. 다시 로그인해 주세요.':'공통 질문을 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.');
    } finally {button.disabled=false;}
  }
  function initialize() {
    personal=readPersonal();
    try {shared=parseShared(read('published-questions',[]));} catch {shared={};}
    let previous;
    try{previous=JSON.parse(sessionStorage.getItem(sessionKey));}catch{}
    if(previous?.expires>Date.now() && /^[a-f0-9]{64}$/.test(previous.token)){
      requestVerbApi('/session',{token:previous.token}).then(result=>{
        if(!session)setSession({token:previous.token,expires:result.expires});
      }).catch(()=>{});
    }
    $('admin-login').onclick=adminDialog;
    $('utility').addEventListener('submit',event=>{
      const form=event.target;
      if(form.id!=='admin-form' && form.id!=='prompt-form')return;
      event.preventDefault();if(form.id==='admin-form')login(form);else savePrompt(form);
    });
    $('utility').addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(button?.id==='end-admin')logout(button);
      if(button?.id==='reset-question'){
        const {card,field}=button.form.dataset;
        if(writePersonal(card,field,null)){ $('utility').close();notify('기본 질문으로 되돌렸습니다.'); }
      }
    });
    refresh(true).catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh().catch(()=>{});});
  }
  return {initialize,resolve,hasPersonal,refresh,openEditor,forgetCard,storageChange};
})();
