'use strict';
const $ = id => document.getElementById(id);
const icons = {
 pencil:'<path d="m14.5 5.5 4 4M3 21l4.6-1.1L20 7.5a2.8 2.8 0 0 0-4-4L3.9 15.9z"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 layers:'<rect x="7" y="5" width="13" height="16" rx="2"/><path d="m5 17-2-13a2 2 0 0 1 2-2l10 1"/>',
 bookmark:'<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.4 2.1c-1.3.8-1.8 1.3-1.8 2.7m0 2.8h.01"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 sliders:'<path d="M3 7h8m4 0h6M3 17h3m4 0h11"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 shuffle:'<path d="M3 6h3c4 0 6 12 11 12h4m-4-4 4 4-4 4M3 18h3c2 0 3.2-2.1 4.5-4.3M14 8c1.2-1.5 2-2 3-2h4m-4-4 4 4-4 4"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
 save:'<path d="M4 3h13l3 3v15H4zM8 3v6h8V3m-8 18v-7h8v7"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 link:'<path d="m10 13 4-4m-3-2 2-2a4.3 4.3 0 0 1 6 6l-2 2m-4 3-2 2a4.3 4.3 0 0 1-6-6l2-2"/>',
 check:'<path d="m4 12 5 5L20 6"/>'
};
function icon(name){return '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>';}
function esc(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
document.querySelectorAll('[data-symbol]').forEach(el=>el.innerHTML=icon(el.dataset.symbol));
const groups=['알아차림','관계','도전','성장','회복','표현'];
const groupArts=['planet','hands','plane','sprout','shell','sun'];
const keyPrefix='question-school.life-verb.v1.';
let storageTrouble=false;
function read(key,fallback){try{return JSON.parse(localStorage.getItem(keyPrefix+key))??fallback;}catch{storageTrouble=true;return fallback;}}
function persist(key,value){
  try{localStorage.setItem(keyPrefix+key,JSON.stringify(value));return true;}
  catch{storageTrouble=true;notify('브라우저 저장 공간을 사용할 수 없습니다.');return false;}
}
const legacy=()=>{
  try {
    const old=JSON.parse(localStorage.getItem('playg-custom')||'[]');
    return Array.isArray(old)?old.filter(r=>Array.isArray(r)&&/^\d+$/.test(r[0])&&+r[0]>64&&r[3]&&r[4]).map(r=>({
      id:String(r[0]),hanja:r[1]||'',shadow:r[2]||'',practice:r[3],verb:r[3],en:r[4],dont:r[5]||'',
      group:'표현',art:'sun',question:'이 동사가 내 삶에 등장했던 순간은 언제인가요?',action:'오늘 이 동사를 어떤 행동으로 옮겨 보고 싶나요?'
    })):[];
  } catch{return [];}
};
let custom=read('custom',legacy());
let saved=read('saved',[]);
let notes=read('notes',{});
let prefs=Object.assign({statement:false,english:true,shadow:true},read('prefs',{}));
if(!Array.isArray(custom)) custom=[];
custom=custom.filter(c=>c&&/^\d+$/.test(c.id)&&+c.id>64&&groups.includes(c.group)&&groupArts.includes(c.art)&&typeof c.verb==='string'&&typeof c.question==='string');
if(!Array.isArray(saved))saved=[];
if(!notes||typeof notes!=='object'||Array.isArray(notes))notes={};
const list=()=>[...VERBS,...custom].map(QuestionEditing.resolve);
const getCard=id=>list().find(c=>c.id===id);
const display=c=>prefs.statement?c.practice:c.verb;
const en=c=>String(c.en||'').toLowerCase().replace(/^./,a=>a.toUpperCase());
const hasNote=id=>!!(notes[id]?.answer||notes[id]?.action);
const inDrawer=id=>saved.includes(id)||hasNote(id);
let drawer=location.hash==='#drawer',group='전체',query='',limit=12,current=null,drawn=[],formDrafts=new Map();
let lastOpener=null,notificationTimer=null;
function notify(message){
  const panel=$('utility').open?$('utility'):$('detail').open?$('detail'):null;
  if(panel?.querySelector('.dialog-status')){panel.querySelector('.dialog-status').textContent=message;return;}
  const toast=$('toast');toast.textContent=message;toast.classList.add('show');
  clearTimeout(notificationTimer);notificationTimer=setTimeout(()=>toast.classList.remove('show'),3000);
}
const sortLabels = {ko: '한글순', en: '영어순', random: '랜덤'};
const korean = new Intl.Collator('ko', {sensitivity: 'base', numeric: true});
const english = new Intl.Collator('en', {sensitivity: 'base', numeric: true});
let collectionOrder = 'random';
let randomRanks = new Map();

function resetCollectionOrder() {
  collectionOrder = 'random';
  randomRanks.clear();
}

function shuffleDeck(cards) {
  const ids = cards.map(card => card.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return new Map(ids.map((id, index) => [id, index]));
}

function sortCollection(matches, cards) {
  if (collectionOrder === 'random') {
    if (cards.length !== randomRanks.size || cards.some(card => !randomRanks.has(card.id))) {
      randomRanks = shuffleDeck(cards);
    }
    matches.sort((a, b) => randomRanks.get(a.id) - randomRanks.get(b.id));
    return;
  }
  matches.sort((a, b) => {
    if (collectionOrder === 'en') {
      const hasA = Boolean(a.en), hasB = Boolean(b.en);
      if (hasA !== hasB) return hasA ? -1 : 1;
      const englishOrder = english.compare(a.en || '', b.en || '');
      if (englishOrder) return englishOrder;
    }
    return korean.compare(a.verb, b.verb) || Number(a.id) - Number(b.id);
  });
}

function changeOrder(mode, reshuffle = false) {
  if (mode === collectionOrder && !reshuffle) return;
  const oldFirst = $('grid').querySelector('[data-open]')?.dataset.open;
  collectionOrder = mode;
  if (mode === 'random') randomRanks = shuffleDeck(list());
  limit = 12;
  render();
  if (mode === 'random') {
    const [first, second] = $('grid').querySelectorAll('[data-open]');
    if (second && first.dataset.open === oldFirst) {
      const other = second.dataset.open;
      const rank = randomRanks.get(oldFirst);
      randomRanks.set(oldFirst, randomRanks.get(other));
      randomRanks.set(other, rank);
      render();
    }
  }
}

function collectionDescription(card) {
  if (card.description) return card.description;
  if (card.shadow) return card.shadow + ' ' + card.practice + '.';
  return '내가 실천하고 싶은 행동을 담아 만든 동사 카드다.';
}
function tile(c){
  return '<article class="tile art-'+c.art+'"><button class="tile-main" data-open="'+c.id+'" aria-label="'+esc(c.verb)+' 질문 카드 열기">'+
    '<span class="tile-top"><span class="number">NO. '+c.id+'</span><span class="tag">'+esc(c.group)+'</span></span>'+
    '<i class="art tile-art" aria-hidden="true" style="--art:url('+cardIllustrationPath(c)+')"></i>'+
    '<span class="tile-words"><strong class="tile-title">'+esc(display(c))+'</strong><span class="tile-en" lang="en">'+esc(en(c))+'</span></span>'+
    '<span class="tile-caption">'+esc(drawer ? c.question : collectionDescription(c))+'</span></button>'+
    '<button class="mark" data-mark="'+c.id+'" aria-label="'+esc(c.verb)+' 북마크" aria-pressed="'+saved.includes(c.id)+'">'+icon('bookmark')+'</button></article>';
}
function filters(){
  $('chips').innerHTML=['전체',...groups].map(g=>'<button class="chip '+(g===group?'selected':'')+'" aria-pressed="'+(g===group)+'" data-group="'+g+'">'+g+'</button>').join('');
}
function render(){
  const cards=list(),myCards=cards.filter(c=>inDrawer(c.id));
  const source=drawer?myCards:cards;
  const term=query.trim().toLocaleLowerCase('ko');
  const matches=source.filter(c=>(group==='전체'||c.group===group)&&[c.verb,c.practice,c.en,c.description,c.question,c.hanja,c.group].join(' ').toLocaleLowerCase('ko').includes(term));
  if (!drawer) sortCollection(matches,cards);
  $('ordering').hidden = drawer;
  $('reshuffle').hidden = collectionOrder !== 'random';
  $('reshuffle').disabled = matches.length < 2;
  $('ordering').querySelectorAll('[data-sort]').forEach(button =>
    button.setAttribute('aria-pressed',button.dataset.sort === collectionOrder));
  $('hero').hidden=drawer;$('collection').classList.toggle('drawer-view',drawer);
  $('collection-title').textContent=drawer?'내 서랍':'동사 카드 컬렉션';
  $('collection-count').textContent=source.length;$('saved-count').textContent=myCards.length;
  $('nav-all').classList.toggle('active',!drawer);$('nav-saved').classList.toggle('active',drawer);
  $('nav-all').setAttribute('aria-pressed',!drawer);$('nav-saved').setAttribute('aria-pressed',drawer);
  document.body.classList.toggle('no-detail-en',!prefs.english);
  $('grid').innerHTML=matches.slice(0,limit).map(tile).join('');
  if(!matches.length){
    const emptyDrawer=drawer&&!source.length;
    $('grid').innerHTML='<div class="empty"><h3>'+(emptyDrawer?'아직 서랍이 비어 있어요.':'찾는 카드가 없어요.')+'</h3><p>'+(emptyDrawer?'카드의 북마크를 누르거나 질문에 답을 기록해 보세요.':'다른 동사를 검색하거나 주제를 바꿔 보세요.')+'</p><button class="secondary" data-empty>'+ (emptyDrawer?'카드 탐색하기':'모든 카드 보기')+'</button></div>';
  }
  $('more').hidden=matches.length<=limit;
  $('more').textContent='카드 더 보기 ('+Math.min(limit,matches.length)+' / '+matches.length+')';
  $('list-status').textContent=(drawer?'내 서랍':'컬렉션 · '+sortLabels[collectionOrder])+' · '+matches.length+'장의 카드';
  filters();
}
function resetFilters(){
  group='전체';query='';limit=12;$('search').value='';
}
function changeView(next,writeHash=true){
  drawer=next;resetFilters();
  if(!drawer) resetCollectionOrder();
  if(writeHash && (location.hash==='#drawer')!==next){
    const url=new URL(location.href);url.hash=next?'drawer':'';history.pushState(null,'',url);
  }
  render();window.scrollTo(0,0);
}
function mark(id){
  const next=saved.includes(id)?saved.filter(s=>s!==id):[...saved,id];
  if(!persist('saved',next))return;
  saved=next;const target=document.activeElement;const fromGrid=target?.matches('[data-mark]');render();
  if(fromGrid)($('grid').querySelector('[data-mark="'+id+'"]')||$('nav-saved')).focus({preventScroll:true});
  if($('detail').open){const b=$('detail-save');b.setAttribute('aria-pressed',saved.includes(id));b.innerHTML=icon('bookmark')+(saved.includes(id)?'북마크 해제':'북마크');}
  notify(saved.includes(id)?'내 서랍에 담았습니다.':hasNote(id)?'북마크를 해제했습니다. 기록은 서랍에 있습니다.':'북마크를 해제했습니다.');
}
const header=(title,id)=>'<div class="dialog-head"><h2 id="'+id+'">'+title+'</h2><button class="icon-button" data-close aria-label="닫기">'+icon('close')+'</button></div>';
function rememberDraft() {
  if(!current||!$('answer'))return;
  formDrafts.set(current.id,{answer:$('answer').value,action:$('action').value});
}
function promptLabel(card,field,inputId,title) {
  const personal = QuestionEditing.hasPersonal(card.id,field);
  return '<div class="prompt-heading"><span class="over">'+title+'</span>'+
    '<span class="personal-label" data-personal="'+field+'" '+(personal?'':'hidden')+'>내 질문</span>'+
    '<button type="button" class="edit-prompt" data-edit-prompt="'+field+'" aria-label="'+title+' 수정" title="'+title+' 수정">'+icon('pencil')+'</button></div>'+
    '<label for="'+inputId+'"><span class="prompt" data-prompt="'+field+'" style="display:block">'+esc(card[field])+'</span></label>';
}
function detail(c,fromDraw=false){
  if(!c)return;
  if($('detail').open)rememberDraft();
  else lastOpener=document.activeElement;
  current=c;
  const record=formDrafts.get(c.id)||notes[c.id]||{};
  const root=$('detail');
  root.innerHTML=header(fromDraw?'오늘 뽑은 동사':esc(c.verb)+' · 질문 카드','detail-title')+
  '<div class="detail-body"><div class="detail-aside"><div class="portrait art-'+c.art+'"><div class="portrait-top"><span class="number">NO. '+c.id+'</span><span>'+esc(c.group)+'</span></div>'+
  '<i class="art" style="--art:url('+cardIllustrationPath(c)+')"></i><strong>'+esc(display(c))+'</strong><span class="portrait-em">'+esc(en(c))+'</span><div class="portrait-bottom"><span>Life Verb</span><span class="portrait-hanja">'+esc(c.hanja)+'</span></div></div>'+
  (prefs.shadow&&c.shadow?'<p class="source-line">'+esc(c.shadow)+' '+esc(c.practice)+'.</p>':'')+
  '<div class="detail-controls"><button class="icon-label" id="detail-save" aria-pressed="'+saved.includes(c.id)+'">'+icon('bookmark')+(saved.includes(c.id)?'북마크 해제':'북마크')+'</button>'+
  (VERBS.some(v=>v.id===c.id)?'<button class="icon-label" id="share">'+icon('link')+'링크 복사</button>':'<button class="warn" id="remove-custom">카드 삭제</button>')+'</div></div>'+
  '<div>'+promptLabel(c,'question','answer','돌아보는 질문')+
  '<textarea class="entry" id="answer" maxlength="3000" placeholder="떠오른 장면을 적어 보세요.">'+esc(record.answer)+'</textarea>'+
  promptLabel(c,'action','action','오늘의 실천')+
  '<textarea class="entry" id="action" maxlength="3000" placeholder="내가 해 볼 작은 행동은…">'+esc(record.action)+'</textarea>'+
  '<button class="primary" id="record">'+icon('save')+'기록 저장</button><p class="note-help">기록은 지금 사용하는 브라우저의 내 서랍에 저장됩니다.</p><p class="dialog-status" role="status"></p></div></div>'+
  '<div class="detail-foot"><button class="text-button" id="again">'+icon('shuffle')+'다른 동사 뽑기</button><div class="action-line"><button class="text-button" data-export="verb">'+icon('download')+'동사 PNG</button><button class="text-button" data-export="question">'+icon('download')+'질문 PNG</button></div></div>';
  if(!root.open)root.showModal();root.scrollTop=0;
  QuestionEditing.refresh(true).catch(()=>{});
  root.querySelector('[data-close]').focus({preventScroll:true});
}
function draw(){
  const cards=list();
  let pool=cards.filter(c=>!drawn.includes(c.id)&&c.id!==current?.id);
  if(!pool.length){drawn=[];pool=cards.filter(c=>c.id!==current?.id);}
  const c=pool[Math.floor(Math.random()*pool.length)];drawn.push(c.id);detail(c,true);
}
function saveRecord(){
  const answer=$('answer').value.trim(),action=$('action').value.trim(),id=current.id;
  if(!answer&&!action&&!hasNote(id)){notify('질문이나 실천 중 한 곳에 먼저 적어 주세요.');$('answer').focus();return;}
  const next={...notes};if(answer||action)next[id]={answer,action};else delete next[id];
  if(!persist('notes',next))return;
  notes=next;formDrafts.delete(id);render();
  notify(answer||action?'내 서랍에 기록을 저장했습니다.':'기록을 지웠습니다.');
}
function showUtility(title,body){
  $('utility').innerHTML=header(title,'utility-title')+'<div class="utility-content">'+body+'<p role="status" class="dialog-status"></p></div>';
  if(!$('utility').open)$('utility').showModal();
}
function settings(){
  showUtility('카드 설정',[
    ['statement','동사를 실천 문장으로 보기'],['english','영어 동사와 한자 보기'],['shadow','상세 화면에서 원문 실천 문구 보기']
  ].map(([key,label])=>'<label class="pref-line">'+label+'<input type="checkbox" data-pref="'+key+'" '+(prefs[key]?'checked':'')+'></label>').join('')+
    '<div class="downloads"><h3>카드 내려받기</h3><p>전체 묶음에는 동사 카드와 여는 질문, 공통 뒷면이 들어 있습니다.</p>'+
    '<button class="primary wide" id="zip">'+icon('download')+'전체 카드 ZIP ('+list().length+'장)</button><button class="secondary wide" data-special="question">여는 질문 PNG</button><button class="secondary wide" data-special="back">카드 뒷면 PNG</button></div>');
  if(exporting){$('zip').disabled=true;$('zip').textContent='전체 카드 만드는 중…';}
}
function addForm(){
  showUtility('내 동사 만들기','<form id="new-card"><label class="field"><span>동사</span><input name="verb" maxlength="16" required placeholder="예: 물들이다"></label>'+
  '<label class="field"><span>영어 동사 (선택)</span><input name="en" maxlength="24" placeholder="Color"></label>'+
  '<label class="field"><span>주제</span><select name="group">'+groups.map(g=>'<option>'+g+'</option>').join('')+'</select></label>'+
  '<label class="field"><span>컬렉션에 표시할 설명 (선택)</span><textarea name="description" maxlength="140" placeholder="이 동사가 어떤 행동을 뜻하는지 한 문장으로 적어 주세요."></textarea></label>'+
  '<label class="field"><span>돌아보는 질문</span><textarea name="question" required maxlength="140" placeholder="이 동사로 어떤 이야기를 열고 싶나요?"></textarea></label>'+
  '<label class="field"><span>오늘의 실천 질문 (선택)</span><textarea name="action" maxlength="140" placeholder="오늘 어떤 행동으로 옮겨 볼까요?"></textarea></label>'+
  '<button class="primary wide" type="submit">카드 만들기</button><p class="note-help">직접 만든 카드는 이 브라우저에 저장됩니다.</p></form>');
}
function addCard(form){
  const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
  if(!values.verb||!values.question){notify('동사와 질문을 입력해 주세요.');return;}
  const id=String(Math.max(64,...list().map(c=>Number(c.id)))+1);
  const c={...values,id,practice:values.verb,art:groupArts[groups.indexOf(values.group)],action:values.action||'오늘 이 동사를 어떤 행동으로 옮겨 보고 싶나요?',shadow:'',hanja:'',dont:''};
  const next=[...custom,c];if(!persist('custom',next))return;
  custom=next;$('utility').close();changeView(false);detail(c);notify('내 동사 카드를 만들었습니다.');
}
async function copyLink(url,title){
  try{
    await navigator.clipboard.writeText(url.href);
    CollectionActivity.sync(true);notify('링크를 복사했습니다.');
  } catch {
    showUtility(title,'<label class="field"><span>링크를 복사해 나눠 보세요.</span><input id="copy-url" readonly value="'+esc(url.href)+'"></label>');
    const input=$('copy-url');input.select();
    input.addEventListener('copy',event=>{
      if(event.isTrusted && input.selectionStart===0 && input.selectionEnd===input.value.length) CollectionActivity.sync(true);
    });
  }
}
$('share-site').onclick=async()=>{
  const url=new URL('./',location.href);
  if(navigator.share){
    try{await navigator.share({title:'일생동사 카드',text:'日生動詞 : 빛나는 삶을 위한 움직임',url:url.href});CollectionActivity.sync(true);return;}
    catch(error){if(error.name==='AbortError')return;}
  }
  await copyLink(url,'사이트 링크');
};
async function singleExport(button,kind,c){
  button.disabled=true;
  try{CardExport.download(await CardExport.png(kind,c,prefs),'LifeVerb-'+(c?c.id+'-':'')+kind+'.png');notify('PNG 파일을 만들었습니다.');}
  catch{notify('이미지를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');}
  finally{button.disabled=false;}
}
let exporting=false;
async function exportAll(){
  if(exporting)return;exporting=true;$('zip').disabled=true;
  try{
    await CardExport.archive(list(),{...prefs},(i,n)=>{if($('zip'))$('zip').textContent='PNG 만드는 중 '+i+' / '+n;});
    notify('전체 카드 ZIP 파일을 만들었습니다.');
  }catch{notify('카드 묶음을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');}
  finally{exporting=false;if($('zip')){$('zip').disabled=false;$('zip').textContent='전체 카드 ZIP ('+list().length+'장)';}}
}
$('ordering').addEventListener('click',event=>{
  const button=event.target.closest('[data-sort]');
  if(button) changeOrder(button.dataset.sort);
});
$('reshuffle').onclick=()=>changeOrder('random',true);
$('chips').onclick=e=>{const g=e.target.closest('[data-group]');if(g){group=g.dataset.group;limit=12;render();$('chips').querySelector('[aria-pressed=true]').focus({preventScroll:true});}};
$('search').oninput=e=>{query=e.target.value;limit=12;render();};
$('more').onclick=()=>{const previous=limit;limit+=12;render();$('grid').querySelectorAll('.tile-main')[previous]?.focus({preventScroll:true});};
$('grid').onclick=e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.open)detail(getCard(button.dataset.open));
  if(button.dataset.mark)mark(button.dataset.mark);
  if(button.hasAttribute('data-empty')){
    if(drawer&&!list().some(c=>inDrawer(c.id))) changeView(false);
    else {resetFilters();render();window.scrollTo(0,0);}
  }
};
$('draw').onclick=draw;$('nav-all').onclick=()=>changeView(false);$('nav-saved').onclick=()=>changeView(true);
$('guide').onclick=()=>showUtility('이용 안내','<ol><li><b>동사를 골라요.</b> 컬렉션을 살펴보거나 오늘의 동사를 뽑아 보세요.</li><li><b>한 장을 펼쳐요.</b> 질문을 읽고 떠오르는 경험과 오늘 해 볼 행동을 적으세요.</li><li><b>내 서랍에 담아요.</b> 기록을 저장하거나 북마크를 누르면 다시 찾을 수 있어요.</li></ol><p>내 서랍은 현재 기기와 브라우저에 보관됩니다. 같은 카드를 함께 보고 싶다면 카드의 링크를 복사해 나누세요.</p>');
$('settings').onclick=settings;$('add').onclick=addForm;
$('detail').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.editPrompt)QuestionEditing.openEditor(current.id,b.dataset.editPrompt);
  if(b.id==='again')draw();
  if(b.id==='detail-save')mark(current.id);
  if(b.id==='record')saveRecord();
  if(b.id==='share'){
    const url=new URL('./',location.href);url.searchParams.set('card',current.id);copyLink(url,'카드 링크');
  }
  if(b.dataset.export)singleExport(b,b.dataset.export,current);
  if(b.id==='remove-custom')showUtility('내 카드 삭제','<p>‘'+esc(current.verb)+'’ 카드와 이 카드에 쓴 기록을 삭제할까요?</p><div class="action-line"><button class="secondary" data-close>취소</button><button class="primary" id="confirm-remove">삭제하기</button></div>');
});
$('utility').addEventListener('change',e=>{
  const key=e.target.dataset.pref;if(!key)return;
  const next={...prefs,[key]:e.target.checked};if(persist('prefs',next)){prefs=next;render();}
});
$('utility').addEventListener('submit',e=>{if(e.target.id==='new-card'){e.preventDefault();addCard(e.target);}});
$('utility').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='zip')exportAll();
  if(b.dataset.special)singleExport(b,b.dataset.special,null);
  if(b.id==='confirm-remove'){
    const id=current.id,next=custom.filter(c=>c.id!==id),nextSaved=saved.filter(s=>s!==id),nextNotes={...notes};delete nextNotes[id];
    if(!QuestionEditing.forgetCard(id)||!persist('notes',nextNotes)||!persist('saved',nextSaved)||!persist('custom',next))return;
    custom=next;saved=nextSaved;notes=nextNotes;formDrafts.delete(id);current=null;$('utility').close();$('detail').close();render();notify('직접 만든 카드를 삭제했습니다.');
  }
});
for(const d of [$('detail'),$('utility')]){
  d.addEventListener('click',e=>{
    const rect=d.getBoundingClientRect();
    const outside=e.target===d&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom);
    if(outside||e.target.closest('[data-close]'))d.close();
  });
}
$('detail').addEventListener('close',()=>{
  rememberDraft();current=null;
  if(new URL(location.href).searchParams.has('card')){const url=new URL(location.href);url.searchParams.delete('card');history.replaceState(null,'',url);}
  if(lastOpener?.isConnected) lastOpener.focus({preventScroll:true});
  else ($('grid').querySelector('.tile-main')||$('nav-all')).focus({preventScroll:true});
});
window.addEventListener('popstate',()=>changeView(location.hash==='#drawer',false));
window.addEventListener('pageshow',event=>{
  if(event.persisted){
    if(!drawer){resetCollectionOrder();render();}
    CollectionActivity.sync();
  }
});
window.addEventListener('online',()=>CollectionActivity.sync());
window.addEventListener('storage',e=>{
  if(!e.key?.startsWith(keyPrefix))return;
  QuestionEditing.storageChange(e.key);
  saved=read('saved',[]);notes=read('notes',{});custom=read('custom',legacy());prefs={...prefs,...read('prefs',{})};render();
});
QuestionEditing.initialize();
if(document.prerendering)document.addEventListener('prerenderingchange',()=>CollectionActivity.sync(),{once:true});
else CollectionActivity.sync();
render();
const shared=getCard(new URLSearchParams(location.search).get('card'));
if(shared)detail(shared);
if(storageTrouble)notify('브라우저 저장 공간을 사용할 수 없습니다.');
