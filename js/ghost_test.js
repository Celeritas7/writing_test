/* Ghost test — on-screen handwritten sheet with answer overlay. Depends on globals from learning_hub.js */
let GH={topic:null, marks:{}, strokes:[], tool:'pen', wi:1, ghost:false, items:[], brush:0, time:{}, focus:null, act:0, limit:{}, boxes:(()=>{try{return localStorage.getItem('gh-boxes')!=='0'}catch(e){return true}})(), paper:(()=>{try{return localStorage.getItem('gh-paper')||'warm'}catch(e){return 'warm'}})(), finger:(()=>{try{return localStorage.getItem('gh-finger')==='1'}catch(e){return false}})(), drawer:(()=>{try{return localStorage.getItem('gh-drawer')==='1'}catch(e){return false}})(), more:false};
const GH_W=[1.6,2.6,4.2];

const GH_LANG=/lang|japan|kanji|kana|vocab|word/i;
function ghJapaneseHeld(){
  if(!GH.ext||['hub','lex_import'].includes(GH.ext.src))return false;
  const owner=SESSION&&SESSION.user&&SESSION.user.id;
  return !owner||!GH.ext.hubOwner||GH.ext.hubOwner!==owner||
    (!GH.ext.downloaded&&(GH.technicalHeld||!GH.ext.technicalUid));
}
function ghostTopics(){
  const langSubs=new Set(SUBJECTS.filter(s=>GH_LANG.test(s.name)).map(s=>s.id));
  return TOPICS.filter(t=>(langSubs.has(t.subject_id)||GH_LANG.test(t.name))&&PROBLEMS.some(p=>p.topic_id===t.id&&p.answer));
}
function renderGhost(){
  document.body.classList.add('gh-view');
  if(!ghDraftChecked){ ghDraftRestore().then(ok=>{ renderGhost(); if(ok) toast('Picked up where you left off — unsaved sheet restored.', 4000); }); return; }
  if(ghJapaneseHeld()){
    $('main').innerHTML='<h1>Japanese writing is retained</h1><p>This sheet is retained for its original account. Online sheets also require the original Japanese sign-in. Handwriting and pending results have not been deleted.</p><a class="btn" href="technical-signin.html" target="_blank" rel="noopener">Sign in to Japanese</a> <button class="btn" onclick="jpVerifySession()">Verify Japanese session</button> <button class="btn ghost" onclick="ghExportRetainedJapanese()">Export retained writing</button><p>Existing local packs remain available offline. A save awaiting reconciliation will not be replayed automatically.</p>';
    return;
  }
  const tops=ghostTopics();
  if(!tops.length&&!GH.ext){ $('main').innerHTML=`<div class="kicker">Ghost test</div><h1 style="margin:4px 0 6px">Write on screen</h1>
    <div class="card" style="max-width:640px"><p style="margin:0 0 10px">Ghost test is for <b>language study</b> — word ⇄ reading pairs you write by hand.</p>
    <p style="color:var(--mute);margin:0 0 14px;font-size:13.5px">Pick a set from your Japanese database, or seed a local topic.</p>
    <button class="btn sm" onclick="ghImportPanel()">Browse my Japanese database</button>
    <button class="btn sm ghost" onclick="ghSeed()">Create “Kanji · Certi/Diploma” with 20 items</button>
    <button class="btn sm ghost" onclick="ghToggleLanguagePacks()">🌐 Multilingual packs</button>
    <button class="btn sm ghost" onclick="ghOpenOfflineJapanese()">Saved Japanese sheet</button></div>${ghPanelHtml()}${window.ghPackPanelHtml?ghPackPanelHtml():''}`; return; }
  if(GH.ext&&GH.ext.src==='lex_import'&&
     GH.ext.owner!==(DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id)){
    GH.ext=null; GH.marks={};GH.strokes=[];
    toast('Imported writing sheet belongs to another account and was not opened.',6500);
    return renderGhost();
  }
  if(!GH.ext&&(!GH.topic||!tops.some(t=>t.id===GH.topic))){
    if(!tops.length){
      $('main').innerHTML='<div class="card">No Hub language topics. Open Multilingual packs to import a writing set.</div>';
      return;
    }
    GH.topic=tops[0].id; GH.marks={}; GH.strokes=[];
  }
  const label = GH.ext ? GH.ext.label : (TOPICS.find(x=>x.id===GH.topic)||{}).name;
  GH.items = GH.ext ? GH.ext.items : PROBLEMS.filter(p=>p.topic_id===GH.topic&&p.answer).sort((a,b)=>(a.unit_no||a.number)-(b.unit_no||b.number)).slice(0,20);
  const pills=[`<button class="pill-t ${GH.ext&&GH.ext.src!=='lex_import'?'on':''}" onclick="ghImportPanel()">日 Japanese database</button>`,
    `<button class="pill-t ${GH.ext&&GH.ext.src==='lex_import'?'on':''}" onclick="ghToggleLanguagePacks()">🌐 Language packs</button>`,
    `<button class="pill-t" onclick="ghOpenOfflineJapanese()">Saved Japanese sheet</button>`]
    .concat(tops.map(x=>`<button class="pill-t ${!GH.ext&&GH.topic===x.id?'on':''}" onclick="ghPick('${esc(x.id)}')">${esc(x.name)}</button>`)).join('');
  // On narrow screens the large desktop header is hidden; keep source
  // switching and Hub-topic selection reachable for touch and VoiceOver.
  const ghMobileTopicOptions=tops.map(t=>`<option value="${esc(t.id)}" ${!GH.ext&&GH.topic===t.id?'selected':''}>${esc(t.name)}</option>`).join('');
  const ghMobileSources=`<div class="gh-source-mobile" role="group" aria-label="Choose writing source">
    <button class="btn sm ghost" type="button" onclick="ghImportPanel()" aria-expanded="${!!GH_PANEL}">Japanese sets</button>
    <button class="btn sm ghost" type="button" onclick="ghToggleLanguagePacks()">🌐 Language packs</button>
    <button class="btn sm ghost" type="button" onclick="ghOpenOfflineJapanese()">Saved Japanese sheet</button>
    ${tops.length?`<label for="gh-mobile-topic">Hub topic</label>
      <select id="gh-mobile-topic" aria-label="Choose Hub writing topic" onchange="if(this.value)ghPick(this.value)">
        <option value="" ${GH.ext?'selected':''} disabled>Select topic</option>${ghMobileTopicOptions}
      </select>`:''}
  </div>`;
  const firstRev=GH.items.findIndex(p=>p.rev);
  const cells=GH.items.map((p,i)=>{
    const m=GH.marks[p.id]||0;
    return (i===firstRev&&i>0?`<div class="gh-rule"></div>`:'')+`<div class="gh-item${p.retry?' retry':''}" data-gid="${esc(p.id)}"><button type="button" class="gh-n${m?' m'+m:''}" aria-label="Item ${i+1}: ${m?['','correct','partly correct','wrong'][m]:'unmarked'} — press to cycle the mark" onclick="ghMark(event,'${esc(p.id)}')">${i+1}.</button> <span class="gh-w${p.mean?' en':''}">${esc(p.prompt||p.subtitle)}</span><span class="gh-clk${ghSlowNow(p.id)?' on':''}" aria-label="Slow for this word">◷</span><span class="gh-t-sec">${GH.time[p.id]?Math.round(GH.time[p.id])+'s':''}</span><span class="gh-mk ${['','ok','mid','bad'][m]}">${['','✓','△','✗'][m]}</span><span class="gh-g">${esc(p.answer)}</span></div>`;
  }).join('');
  const nRev=GH.items.filter(p=>p.rev).length, nFwd=GH.items.length-nRev;
  const nMean=GH.items.filter(p=>p.mean).length;
  const meanNote=nMean?`　·　${nMean} in English = meaning→カタカナ`:'';
  const inst = GH.ext&&GH.ext.src==='lex_import'
    ? (window.WTMultiCore.MODES[GH.ext.mode]||'Write your answer')+
      ' · '+GH.ext.language+' · show the reference answer using Show key'
    : (nRev&&nFwd ? `1–${nFwd}　漢字→ひらがな (read)　　${nFwd+1}–${GH.items.length}　ひらがな→漢字 (write)`
    : nRev ? 'ひらがな→漢字 (write) · ghost overlay shows the key in red'
    : 'Write your answer under each item · ghost overlay shows the key in red')+meanNote;
  $('main').innerHTML=`<div class="gh-top"><div class="gh-title"><div class="kicker">Ghost test</div><h1>Write on screen</h1></div><div class="pillbar">${pills}</div></div>
    ${ghMobileSources}
    ${ghPanelHtml()}
    ${window.ghPackPanelHtml?ghPackPanelHtml():''}
    ${GH.ext&&GH.ext.src!=='lex_import'&&GH.ext.src!=='hub'?
      '<div class="gh-online-sheet-download"><button class="btn sm ghost" onclick="ghDownloadJapanese()" '+(window.WTOffline&&WTOffline.shouldQueue()?'disabled':'')+'>Download this Japanese sheet offline</button></div>':''}
    ${GH.ext&&GH.ext.src==='lex_import'?'<p class="ml-local-note">Local-only imported practice · results are saved on this device, not sent to Japanese Study or the shared vocabulary database.</p>':''}
    <div class="gh-bar">
      <button class="btn sm ghost gh-t on" id="gh-pen" aria-pressed="${GH.tool==='pen'}" onclick="ghTool('pen')">✎ Pen</button>
      <button class="btn sm ghost gh-t" id="gh-erase" aria-pressed="${GH.tool==='erase'}" onclick="ghTool('erase')">◌ Eraser</button>
      <button class="btn sm ghost gh-t" id="gh-width" onclick="ghWidth()">Width: M</button>
      <button class="btn sm ghost gh-t ${GH.finger?'on':''}" id="gh-finger" aria-pressed="${GH.finger}" onclick="ghFinger()" title="Write with your finger (page won't scroll while on)">☝ Finger</button>
      <button class="btn sm ghost gh-t" onclick="ghUndo()" title="Undo last stroke (two-finger tap)">↶ Undo</button>
      <span class="gh-bar-sp"></span>
      <button class="btn sm ghost gh-t gh-boxes-b ${GH.boxes?'on':''}" onclick="ghBoxes()" title="Ruled boxes instead of plain lines (B)">▦ Boxes</button>
      <button class="btn sm ghost gh-t gh-paper-b ${GH.paper==='plain'?'on':''}" onclick="ghPaper()" title="Paper — blank white or warm graph paper">${GH.paper==='plain'?'□ Plain':'▤ Grid'}</button>
      <button class="btn sm gh-t gh-ghost gh-ghost-top ${GH.ghost?'on':''}" onclick="ghToggle()" title="Show the answer key faintly under your ink">◐ Show key</button>
      <button class="btn sm ghost gh-t gh-full-btn gh-full-top" onclick="ghFull()" title="Full screen (F)">⤢</button>
    </div>
    <div class="gh-work">
    <div class="gh-dock"><button class="gh-open" onclick="ghDrawer(true)" aria-expanded="${GH.drawer}" aria-controls="gh-drawer-panel"><span>◔ Mark &amp; save</span><span class="gh-cnt" id="gh-cnt" role="status" aria-live="polite" aria-atomic="true">0 / ${GH.items.length} marked</span></button></div>
    <div class="gh-veil"></div>
    <div class="gh-drawer" id="gh-drawer-panel" role="group" aria-label="Marking and save tools">
      <div class="gh-strip">
        <span class="gh-rail-h">Mark by</span>
        <button class="btn sm ghost gh-t gh-mk-b gh-cyc ${GH.brush===0?'on':''}" onclick="ghBrush(0)" title="Tap an item number to cycle ✓ → △ → ✗">⟳ Cycle</button>
        <button class="btn sm ghost gh-t gh-mk-b c1 ${GH.brush===1?'on':''}" onclick="ghBrush(1)">✓</button>
        <button class="btn sm ghost gh-t gh-mk-b c2 ${GH.brush===2?'on':''}" onclick="ghBrush(2)">△</button>
        <button class="btn sm ghost gh-t gh-mk-b c3 ${GH.brush===3?'on':''}" onclick="ghBrush(3)">✗</button>
        <button class="btn sm ghost gh-t gh-more ${GH.more?'on':''}" onclick="ghMore()" aria-expanded="${GH.more}" title="More controls">⋯</button>
        <button class="btn sm ghost gh-t gh-x" onclick="ghDrawer(false)" title="Close">✕</button>
      </div>
      <div class="gh-tally"><div class="gh-tbar"><i class="t1" id="gh-t1"></i><i class="t2" id="gh-t2"></i><i class="t3" id="gh-t3"></i></div><div class="gh-tcnt"><span id="gh-cnt2">0 / ${GH.items.length} marked</span><span id="gh-tsum"></span></div></div>
      <div class="gh-rest">
        <button class="btn sm ghost gh-t" onclick="ghRestPass()" title="Mark every unmarked item ✓">Rest ✓</button>
        <button class="btn sm ghost gh-t gh-danger" onclick="ghClearMarks()">Clear marks</button>
        <button class="btn sm ghost gh-t gh-danger" onclick="ghClear()">Clear ink</button>
        <button class="btn sm gh-t gh-ghost ${GH.ghost?'on':''}" id="gh-ghost" aria-pressed="${GH.ghost}" onclick="ghToggle()" title="Show the answer key faintly under your ink">◐ Show key</button>
        <button class="btn sm ghost gh-t gh-full-btn" onclick="ghFull()" title="Full screen (F)">⤢ Full screen</button>
        <button class="btn sm gh-t gh-exit" onclick="ghFull(false)">✕ Exit full screen</button>
        <button class="btn sm ghost gh-t" onclick="ghImportPanel()">目 Import</button>
        <button class="btn sm gh-save" onclick="ghSave()">Save results</button>
      </div>
      <div class="gh-endcard" id="gh-endcard"></div>
    </div>
    <div class="gh-sheet ${GH.ghost?'ghost-on':''}${GH.locked?' locked':''}" id="gh-sheet">
      <div class="gh-hd"><h2>${esc(label||'Ghost test')}</h2><span class="s">|</span><span class="tt">Ghost test</span><span class="nm">名前 <u></u></span><span class="sc">得点 <b id="gh-score">___</b> / ${GH.items.length}</span></div>
      <p class="gh-inst">${esc(inst)}</p>
      <div class="gh-grid">${cells}</div>
      <canvas id="gh-ink" role="img" aria-label="Handwriting area — write under each word with the pencil"></canvas>
    </div>
    </div>`;
  ghInit();
}
/* ---- import from a second Supabase project (japanese_* tables) ---- */
/* Paste your Japanese project's URL and ANON key here — then the panel comes prefilled. */
const JP_URL = "https://ulgrfumbwjovbjzjiems.supabase.co";
const JP_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsZ3JmdW1id2pvdmJqemppZW1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNzIyNjcsImV4cCI6MjA4Mjk0ODI2N30.ix5Vh4Y3GXNbQbzVtTD_WSko0L3cr5q_eCnTuDEMh7M";
/* Your user_id in the Japanese project. That column is text but holds a uuid,
   so stamp the uuid — not the login email — or new rows won't match the old ones. */
const JP_USER_ID = "5817df8a-043f-4aaf-9832-59ff82a6ae2e";
const JP_DEFAULTS = {table:'', log:'', type:'ghost', n:20};
/* Calendar days are the learner's local days, not UTC: a 07:00 JST session is
   today, and a 1-day interval comes due at local midnight. */
function ghDay(d){ d=d||new Date(); const two=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
function ghDayPlus(days){ const d=new Date(); d.setHours(12,0,0,0); d.setDate(d.getDate()+days); return ghDay(d); }
/* Rows in the Japanese project belong to the user id in Connection settings;
   JP_USER_ID is only the default for that field. */
function jpUser(){ return ((ghCfg().user||'')+'').trim(); }
function jpUserQ(){ const u=jpUser(); return u?'user_id=eq.'+encodeURIComponent(u)+'&':''; }

let GH_PANEL=false;
function ghWho(){ return (SESSION&&SESSION.user&&(SESSION.user.email||SESSION.user.id))||'ghost'; }
const ghCfg=()=>{ let c={}; try{ c=JSON.parse(localStorage.getItem('wt_jp_source')||'{}'); }catch(e){}
  const set={}; for(const k in c) if(c[k]!=null&&String(c[k]).trim()!=='') set[k]=c[k];
  return Object.assign({}, JP_DEFAULTS, {url:JP_URL, key:JP_ANON_KEY, user:JP_USER_ID}, set); };
const ghCfgSet=o=>localStorage.setItem('wt_jp_source', JSON.stringify(o));
window.ghImportPanel=()=>{
  if(window.WTOffline&&WTOffline.shouldQueue()){
    toast('Japanese database browsing needs the internet. Use Saved Japanese sheet or a downloaded Hub topic.',7000);
    return;
  }
  GH_PANEL=!GH_PANEL;renderGhost();
  if(GH_PANEL&&window.jpLoadTab)jpLoadTab();
};
window.ghDownloadJapanese=async()=>{
  if(!window.WTOffline||DEMO||!SESSION||WTOffline.shouldQueue()||
     !GH.ext||GH.ext.src==='lex_import'){
    toast('Choose a Japanese database sheet while online first.',6000);return;
  }
  try{
    await WTOffline.saveJapanese(SESSION.user.id,{label:GH.ext.label,items:GH.items});
    toast('Japanese sheet saved on this iPad: '+GH.items.length+' items. Open it without Internet from Ghost Test.',6500);
  }catch(e){toast('Japanese download failed: '+(e.message||e),7000);}
};
window.ghOpenOfflineJapanese=async()=>{
  if(!window.WTOffline||!SESSION)return;
  const owner=SESSION.user&&SESSION.user.id;
  try{
    const saved=await WTOffline.japanese(owner);
    if(!saved||!saved.items||!saved.items.length)throw Error('No saved Japanese sheet. Download one while online.');
    if(!owner||saved.id!==owner||owner!==(SESSION&&SESSION.user&&SESSION.user.id))
      throw Error('The downloaded Japanese sheet belongs to its original Hub account.');
    if(GH.savePrepared&&!GH.locked)throw Error('Finish retrying the interrupted save first');
    if(GH.strokes.length||Object.values(GH.marks||{}).some(Boolean)){
      const proceed=await ask({title:'Open saved Japanese sheet?',
        body:'<p>Unsubmitted handwriting on the current sheet will be cleared. Save it first if you need it.</p>',
        ok:'Open saved sheet',cancel:'Keep current sheet',danger:true});
      if(!proceed)return;
    }
    if(owner!==(SESSION&&SESSION.user&&SESSION.user.id))throw Error('The Hub account changed. Your writing is retained.');
    if(ghFresh()===false)return;
    GH.ext={label:saved.label+' · downloaded',src:'jp',items:saved.items,downloaded:true,hubOwner:owner};
    GH_PANEL=false;GH.seq=false;renderGhost();
  }catch(e){toast('Could not open Japanese sheet: '+(e.message||e),7000);}
};
window.ghCfgField=(k,v)=>{ const c=ghCfg(); c[k]=v.trim(); ghCfgSet(c); };
function ghPanelHtml(){ return GH_PANEL&&window.jpPanelHtml ? window.jpPanelHtml() : ''; }
window.ghSeed=async()=>{ if(GH.savePrepared&&!GH.locked){toast('Retry the interrupted save first.');return;}
  const KJ=[['生える','はえる'],['六人','ろくにん'],['歩く','あるく'],['先々月','せんせんげつ'],['七人','しちにん'],['一年','いちねん'],['小学校','しょうがっこう'],['少女','しょうじょ'],['千本','せんぼん'],['あの方','あのかた'],['五万円','ごまんえん'],['先週','せんしゅう'],['上手(な)','じょうず'],['休み','やすみ'],['時間','じかん'],['のぼり','上り'],['げんき','元気'],['ちいさい','小さい'],['てま','手間'],['つぶら','円ら']];
  let sub=SUBJECTS.find(s=>GH_LANG.test(s.name));
  if(!sub){ sub={id:'language_study', name:'Language Study', sort_no:(SUBJECTS.length||0)+1};
    if(!DEMO){ const {error}=await sb.from('written_test_subjects').insert(sub); if(error){ toast('Could not create subject: '+error.message,6000); return; } }
    SUBJECTS.push(sub); }
  const topic={id:'kanji_certi', subject_id:sub.id, name:'Kanji · Certi/Diploma', branch_no:(TOPICS.length||0)+1, accent:'#c0392b'};
  const rows=KJ.map(([q,a],i)=>({id:'kanji_certi-'+(i+1), topic_id:topic.id, number:i+1, unit_no:i+1, subtitle:(i<15?'Read: ':'Write: ')+q, prompt:q, answer:a, tier:i<5?'warmup':i<15?'core':'challenge', kind:i<15?'drill':'concept'}));
  if(!DEMO){
    const r1=await sb.from('written_test_topics').insert(topic); if(r1.error){ toast('Could not create topic: '+r1.error.message,6000); return; }
    const r2=await sb.from('written_test_problems').insert(rows); if(r2.error){ toast('Could not add items: '+r2.error.message,6000); return; }
  }
  TOPICS.push(topic); PROBLEMS.push(...rows);
  toast('Kanji topic created with 20 items.');
  GH.topic=topic.id; ghFresh(); renderGhost();
};
/* fresh sheet: new marks, ink and clocks, and the post-save lock lifted */
window.ghFresh=()=>{
  if(GH.savePrepared&&!GH.locked){toast('This sheet has an interrupted save. Retry Save results before starting another sheet.',8500);return false;}
  GH.marks={}; GH.strokes=[]; GH.time={}; GH.focus=null; GH.locked=false;
  GH.sessionId=null; GH.attemptIds={}; GH.attemptTime=null; GH.savePrepared=false; GH.technicalReceipt=null;
  ghDraftClear(); return true;
};

/* ---- local draft ----------------------------------------------------
   Ink, marks, clocks and the loaded set go to IndexedDB (the hub's idb kv
   store) a second after each change, and come back on the next visit for
   7 days. Nothing leaves the device; a save or a new set clears it. */
const GH_DRAFT_KEY='gh-draft', GH_DRAFT_TTL=7*864e5;
const GH_LEX_DRAFT_KEY=id=>'gh-draft-lex-'+id;
const GH_TECH_DRAFT_KEY=(hub,technical)=>'gh-draft-technical-'+hub+'-'+technical;
const GH_TECH_LAST_KEY=hub=>'gh-last-technical-draft-'+hub;
const GH_OFFLINE_JP_DRAFT_KEY=hub=>'gh-draft-japanese-offline-'+hub;
function ghIsJapaneseDraft(d){return !!(d&&d.ext&&!['hub','lex_import'].includes(d.ext.src));}
async function ghRetainLegacyJapaneseDraft(){
  const d=await idb.get(GH_DRAFT_KEY);
  if(!ghIsJapaneseDraft(d))return;
  // Immutable retained copy. No current account is assigned to legacy evidence.
  const key='gh-retained-japanese-'+String(d.ts||0)+'-'+String(d.sessionId||'legacy');
  if(!await idb.get(key))await idb.set(key,d);
  const existing=await idb.get('gh-retained-japanese-index')||[];
  if(!existing.includes(key))await idb.set('gh-retained-japanese-index',[...existing,key]);
}

function ghCurrentDraftKey(){
  if(GH.ext&&GH.ext.src==='jp'&&GH.ext.downloaded){
    const hub=SESSION&&SESSION.user&&SESSION.user.id;
    if(!hub||GH.ext.hubOwner!==hub)throw Error('Downloaded Japanese writing belongs to its original Hub account');
    return GH_OFFLINE_JP_DRAFT_KEY(hub);
  }
  if(GH.ext&&GH.ext.src==='jp'&&GH.ext.technicalUid&&GH.ext.hubOwner){
    const hub=SESSION&&SESSION.user&&SESSION.user.id;
    if(hub!==GH.ext.hubOwner)throw Error('Japanese writing belongs to another Hub account');
    return GH_TECH_DRAFT_KEY(hub,GH.ext.technicalUid);
  }
  if(GH.ext&&GH.ext.src==='lex_import'){
    const owner=DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id;
    if(!owner||GH.ext.owner!==owner)throw Error('Cannot save another account\'s imported draft');
    return GH_LEX_DRAFT_KEY(owner);
  }
  return GH_DRAFT_KEY;
}
let ghDraftT=0;
/* Persist synchronously before a network write, not just the debounced
   ordinary handwriting draft. The same session ID survives interrupted saves. */
async function ghDraftPersist(){
  if(GH.locked||!GH.items.length||typeof idb==='undefined') throw new Error('Local draft storage unavailable');
  const key=ghCurrentDraftKey();
  // Snapshot before awaiting storage: a later UI/account change cannot be
  // attributed to this draft's earlier owner key.
  const snapshot=structuredClone({ts:Date.now(),topic:GH.topic,ext:GH.ext,seq:!!GH.seq,
    marks:GH.marks,strokes:GH.strokes.map(({w,e,own,ox,oy,p})=>({w,e,own,ox,oy,p})),
    time:GH.time,sessionId:GH.sessionId||null,attemptIds:GH.attemptIds||{},
    attemptTime:GH.attemptTime||null,savePrepared:!!GH.savePrepared,
    technicalReceipt:GH.technicalReceipt||null});
  if(key===GH_DRAFT_KEY)await ghRetainLegacyJapaneseDraft();
  await idb.set(key,snapshot);
  const ext=snapshot.ext;
  if(ext&&ext.src==='jp'&&ext.technicalUid&&ext.hubOwner)
    await idb.set(GH_TECH_LAST_KEY(ext.hubOwner),{key,hubOwner:ext.hubOwner,technicalUid:ext.technicalUid});

}
function ghDraftSave(){ clearTimeout(ghDraftT); ghDraftT=setTimeout(async()=>{
  if(GH.locked||!GH.items.length||typeof idb==='undefined') return;
  if(!GH.strokes.length&&!Object.keys(GH.marks).length) return ghDraftClear();
  try{ await ghDraftPersist(); }catch(e){}
},800); }
function ghDraftClear(){
  clearTimeout(ghDraftT);
  if(typeof idb!=='undefined'){
    try{
      const key=ghCurrentDraftKey();
      if(key!==GH_DRAFT_KEY){idb.set(key,null).catch(()=>{});return;}
      // A Hub reset must not remove a legacy Japanese draft occupying the old key.
      idb.get(key).then(d=>{if(!ghIsJapaneseDraft(d))return idb.set(key,null);}).catch(()=>{});
    }catch(e){}
  }
}
let ghDraftChecked=false;
async function ghDraftRestore(){
  if(ghDraftChecked||typeof idb==='undefined') return false; ghDraftChecked=true;
  const hub=DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id;
  let d=null;
  try{
    d=await idb.get(GH_DRAFT_KEY); // legacy path remains readable and retained
    if(ghIsJapaneseDraft(d))await ghRetainLegacyJapaneseDraft();
    // Old unmapped/other-owner Japanese evidence remains stored for private review.
    // It is never assigned to the next account that opens this browser.
    if(ghIsJapaneseDraft(d)&&(!hub||d.ext.hubOwner!==hub))d=null;
    const pointer=hub&&await idb.get(GH_TECH_LAST_KEY(hub));
    if(pointer&&pointer.hubOwner===hub&&pointer.key===GH_TECH_DRAFT_KEY(hub,pointer.technicalUid)){
      const candidate=await idb.get(pointer.key);
      if(candidate&&candidate.ext&&candidate.ext.hubOwner===hub&&
         candidate.ext.technicalUid===pointer.technicalUid&&(!d||candidate.ts>=d.ts))d=candidate;
    }
    const offline=hub&&await idb.get(GH_OFFLINE_JP_DRAFT_KEY(hub));
    if(offline&&offline.ext&&offline.ext.src==='jp'&&offline.ext.downloaded&&
       offline.ext.hubOwner===hub&&(!d||offline.ts>=d.ts))d=offline;
    if(!d||!d.ts||Date.now()-d.ts>GH_DRAFT_TTL){
      const id=DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id;
      if(id)d=await idb.get(GH_LEX_DRAFT_KEY(id));
    }
  }catch(e){}
  if(hub!==(DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id)){ghDraftChecked=false;return false;}
  if(!d||!d.ts||Date.now()-d.ts>GH_DRAFT_TTL) return false;
  if(ghIsJapaneseDraft(d)&&(!hub||d.ext.hubOwner!==hub))return false;
  if(d.ext&&d.ext.src==='lex_import'){
    const current=DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id;
    if(!current||d.ext.owner!==current)return false; // never display another learner's imported sheet
  }
  if(d.ext) GH.ext=d.ext; else if(d.topic) GH.topic=d.topic;
  GH.seq=d.seq; GH.marks=d.marks||{}; GH.strokes=d.strokes||[]; GH.time=d.time||{};
  GH.sessionId=d.sessionId||null; GH.attemptIds=d.attemptIds||{}; GH.attemptTime=d.attemptTime||null;
  GH.savePrepared=!!d.savePrepared; GH.technicalReceipt=d.technicalReceipt||null; GH.locked=false;
  if(GH.ext&&!['hub','lex_import'].includes(GH.ext.src)&&!GH.ext.downloaded)GH.technicalHeld=true;
  return true;
}
window.ghPick=id=>{ if(ghFresh()===false)return; GH.ext=null; GH.topic=id; renderGhost(); };
/* ---- session log: one entry per saved sheet, local to this device, so Review
   can show Japanese-database sheets (they never enter written_test_attempts)
   and offer a retry sheet built from the wrong ones. */
const GH_LOG_KEY='gh-sessions';
function ghAllSessions(){try{return JSON.parse(localStorage.getItem(GH_LOG_KEY)||'[]');}catch(e){return [];}}
window.ghSessions=()=>ghAllSessions().filter(s=>s.src!=='jp'||
  (typeof jpCurrentUid==='function'&&s.technicalUid&&s.technicalUid===jpCurrentUid()&&
   s.hubOwner===(SESSION&&SESSION.user&&SESSION.user.id)));
function ghLogSession(){
  const items=GH.items.map(p=>({id:p.id, prompt:p.prompt, answer:p.answer, kanji:p.kanji||null, rev:!!p.rev, mean:!!p.mean, subtitle:p.subtitle||'', topic_id:p.topic_id, m:GH.marks[p.id]||0}));
  const label=GH.ext?GH.ext.label:((TOPICS.find(t=>t.id===GH.topic)||{}).name||'Ghost test');
  const list=ghAllSessions(); list.unshift({ts:Date.now(), label, technicalUid:GH.ext&&GH.ext.technicalUid||null,hubOwner:SESSION&&SESSION.user&&SESSION.user.id, src:GH.ext?(GH.ext.src||'jp'):'hub', topic:GH.topic, n:items.length, right:items.filter(i=>i.m===1).length, items});
  try{ localStorage.setItem(GH_LOG_KEY, JSON.stringify(list.slice(0,40))); }catch(e){}
}
window.ghRetrySession=i=>{
  const s=ghSessions()[i]; if(!s) return;
  const wrong=s.items.filter(x=>x.m!==1), pick=wrong.length?wrong:s.items;
  if(ghFresh()===false)return;
  GH.ext={label:'Retry · '+s.label, src:s.src,technicalUid:s.technicalUid,hubOwner:s.hubOwner, items:pick.map((x,k)=>({...x, number:k+1, unit_no:k+1, src:s.src==='jp'?'jp':undefined}))};
  location.hash='ghost'; renderGhost();
};
window.ghMark=(e,id)=>{
  e.stopPropagation();
  if(GH.brush) return ghSetMark(id, GH.brush);
  ghSetMark(id, ((GH.marks[id]||0)+1)%4);
};
/* sequence mode: a ✗ word comes back 5 items later, until it's right */
function ghRequeue(id){
  const src=GH.items.find(p=>p.id===id); if(!src) return;
  const gen=(src.gen||0)+1; const rid=id+'#r'+gen;
  if(GH.items.some(p=>p.id===rid)) return;
  const at=Math.min(GH.items.length, GH.items.findIndex(p=>p.id===id)+6);
  GH.items.splice(at,0,{...src, id:rid, gen, retry:true});
  GH.items.forEach((p,i)=>{ p.number=i+1; p.unit_no=i+1; });
  toast('✗ '+(src.kanji||src.prompt)+' — back in 5 words.', 2600);
  renderGhost();
}
function ghScore(){ let s=0,any=false,n=0; const c4=[0,0,0,0]; for(const p of GH.items){ const m=GH.marks[p.id]||0; c4[m]++; if(m){any=true; n++; s+=m===1?1:m===2?.5:0;} } $('gh-score').textContent=any?(s%1?s.toFixed(1):s):'___';
  const c=$('gh-cnt'); if(c) c.textContent=n+' / '+GH.items.length+' marked';
  const c2=$('gh-cnt2'); if(c2) c2.textContent=n+' / '+GH.items.length+' marked';
  const ts=$('gh-tsum'); if(ts) ts.textContent=n?c4[1]+'✓ '+c4[2]+'△ '+c4[3]+'✗':'';
  for(let k=1;k<4;k++){ const b=$('gh-t'+k); if(b) b.style.width=(c4[k]/Math.max(1,GH.items.length)*100)+'%'; } }

/* ---- per-word clock -------------------------------------------------
   Time runs from the moment an item gets focus (you start writing in it,
   or tap it) until you leave it. It pauses after 10s with no activity,
   so a coffee break is not counted as thinking. Seconds go to
   japanese_user_reviews.seconds and into each history entry as `s`.
   Migration: alter table japanese_user_reviews add column seconds int;
-------------------------------------------------------------------- */
const GH_IDLE=10000, GH_TICK=500;
function ghFocus(id){
  if(!id) return;
  GH.act=Date.now();
  if(GH.focus!==id) GH.focus=id;
}
function ghPing(){ GH.act=Date.now(); }
function ghTick(){
  const now=Date.now(), dt=Math.min(now-(GH._last||now), GH_TICK*3)/1000; GH._last=now; // real elapsed time, capped so a throttled tab can't dump seconds in
  if(!GH.focus) return;
  if(now-GH.act>GH_IDLE||document.hidden) return;        // idle or tab hidden: clock paused
  GH.time[GH.focus]=(GH.time[GH.focus]||0)+dt; if(Math.floor(GH.time[GH.focus])%10===0&&dt) ghDraftSave();
  const cell=document.querySelector('.gh-item[data-gid="'+String(GH.focus).replace(/"/g,'\\"')+'"] .gh-t-sec');
  if(cell) cell.textContent=Math.round(GH.time[GH.focus])+'s';
  ghClock(GH.focus);
}
function ghStartClock(){ clearInterval(GH._clock); GH._last=Date.now(); GH._clock=setInterval(ghTick, GH_TICK); }
function ghSeconds(id){ return Math.round(GH.time[id]||0); }

/* ---- Phase 2: slow-but-correct --------------------------------------
   Slow = longer than 1.5x the median of that word's last 3 recorded
   times. No history yet -> a flat 20s. A slow ✓ still advances the
   ladder, but only half the interval, snapped to the nearest ladder
   step: a slow correct answer that would have earned 8 days gets 4.
   The clock icon lights on the item the moment it crosses the line, so
   the shorter interval is never a surprise.
--------------------------------------------------------------------- */
const GH_SLOW_MULT=1.5, GH_SLOW_FLAT=20;
function ghMedian(a){ const v=a.slice().sort((x,y)=>x-y), n=v.length; if(!n) return 0; return n%2 ? v[(n-1)/2] : (v[n/2-1]+v[n/2])/2; }
function ghSlowLimit(prev){
  const past=(Array.isArray(prev&&prev.history)?prev.history:[]).map(h=>+((h&&h.s)||0)).filter(s=>s>0).slice(-3);
  return past.length ? GH_SLOW_MULT*ghMedian(past) : GH_SLOW_FLAT;
}
function ghKeyOf(p){ return p&&(p.kanji||p.prompt); }
const ghDirOf=p=>p&&p.rev?'write':'read';
const ghRK=(k,d)=>k+'\u0001'+d;   // review key: kanji + direction
function ghLimitFor(id){ const p=GH.items.find(x=>x.id===id); return (p&&GH.limit[ghRK(ghKeyOf(p),ghDirOf(p))])||GH_SLOW_FLAT; }
function ghSlowNow(id){ return (GH.time[id]||0) > ghLimitFor(id); }
function ghClock(id){
  const el=document.querySelector('.gh-item[data-gid="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"] .gh-clk');
  if(el) el.classList.toggle('on', ghSlowNow(id));
}
/* one read per sheet — last 3 times per word, so the icon can fire live */
async function ghLoadLimits(){
  GH.limit={};
  if(DEMO||!GH.ext||GH.ext.src==='lex_import'||!GH.items.length||
     window.WTOffline&&WTOffline.shouldQueue())return;
  const list=GH.items.map(ghKeyOf).filter(Boolean);
  const inList='('+list.map(k=>'"'+String(k).replace(/"/g,'')+'"').join(',')+')';
  try{
    const {rows}=await jpGet('japanese_user_reviews?'+jpUserQ()+'kanji=in.'+encodeURIComponent(inList)+'&select=kanji,direction,history');
    for(const row of rows) GH.limit[ghRK(row.kanji,row.direction||'read')]=ghSlowLimit(row);
  }catch(e){}

}

/* ---- marking: tap to cycle, or arm a brush and drag across items ---- */
function ghSetMark(id, m){
  if(GH.locked)return;
  if(GH.savePrepared){toast('Save is pending — retry Save results before changing marks.',5500);return;}
  GH.marks[id]=m;
  const cell=document.querySelector('.gh-item[data-gid="'+String(id).replace(/"/g,'\\"')+'"]');
  if(cell){
    const el=cell.querySelector('.gh-mk');
    el.textContent=['','✓','△','✗'][m];
    el.className='gh-mk '+['','ok','mid','bad'][m];
    const n=cell.querySelector('.gh-n');
    if(n){
      n.className='gh-n'+(m?' m'+m:'');
      const pos=GH.items.findIndex(p=>p.id===id)+1;
      n.setAttribute('aria-label','Item '+pos+': '+
        (['unmarked','correct','partly correct','wrong'][m]||'unmarked')+
        '. Press to cycle the mark.');
    }
  }
  ghScore(); ghDraftSave();
  if(m===3&&GH.seq) ghRequeue(id);
}
window.ghBrush=(b)=>{
  GH.brush = GH.brush===b ? 0 : b;
  ghApplyBrush();
  toast(GH.brush
    ? 'Marker '+['','✓','△','✗'][GH.brush]+' armed — drag across items to mark. Pen is paused; tap the marker again to write.'
    : 'Cycle mode — tap an item number to cycle its mark', 2200);
  renderGhost();
};
function ghApplyBrush(){
  const sh=$('gh-sheet');
  if(ghCv) ghCv.style.pointerEvents = GH.brush ? 'none' : '';
  document.body.classList.toggle('gh-marking', !!GH.brush);
  if(sh){ sh.style.cursor = GH.brush ? 'crosshair' : ''; sh.style.touchAction = GH.brush ? 'none' : ''; }
}
/* hit-test from the sheet: pointerdown captures the pointer, so per-item
   enter events never fire mid-drag */
let ghPainting=false, ghLastPainted=null;
function ghInitBrush(){
  const sh=$('gh-sheet'); if(!sh) return;
  const at=(x,y)=>{ const el=document.elementFromPoint(x,y); const c=el&&el.closest?el.closest('.gh-item'):null; return c?c.dataset.gid:null; };
  const brushAt=(x,y)=>{ const id=at(x,y); if(!id||id===ghLastPainted) return; ghLastPainted=id; ghSetMark(id, GH.brush); };
  sh.addEventListener('pointerdown',e=>{
    if(!GH.brush) return;
    ghPainting=true; ghLastPainted=null;
    if(e.target.releasePointerCapture&&e.target.hasPointerCapture&&e.target.hasPointerCapture(e.pointerId))
      e.target.releasePointerCapture(e.pointerId);
    e.preventDefault();
    brushAt(e.clientX,e.clientY);
  });
  sh.addEventListener('pointermove',e=>{ if(GH.brush&&ghPainting) brushAt(e.clientX,e.clientY); });
  addEventListener('pointerup',()=>{ ghPainting=false; ghLastPainted=null; });
  addEventListener('pointercancel',()=>{ ghPainting=false; ghLastPainted=null; });
  ghApplyBrush();
}
/* fill only the UNMARKED items — never overwrites a ✗ or △ you set */
window.ghRestPass=()=>{
  if(GH.savePrepared){toast('Save pending — marks cannot change until retry completes.',5000);return;}
  let n=0;
  for(const p of GH.items) if(!GH.marks[p.id]){ ghSetMark(p.id, 1); n++; }
  toast(n ? n+' unmarked '+(n===1?'item':'items')+' marked ✓' : 'Every item is already marked', 2200);
};
/* wipe every mark, with a warning. Ink is untouched. */
window.ghClearMarks=async()=>{
  if(GH.savePrepared){toast('Save pending — keep your marks and retry Save results.',6000);return;}
  const n=Object.keys(GH.marks).filter(k=>GH.marks[k]).length;
  if(!n) return toast('No markings to clear', 1800);
  if(!await ask({title:'Clear all '+n+' marks?', body:"<p>Your handwriting stays. This can't be undone.</p>", ok:'Clear marks', cancel:'Keep marks', danger:true})) return;
  GH.marks={}; ghDraftSave();
  renderGhost();
  toast('All markings cleared', 2000);
};

/* ---- ink ---- */
let ghCtx,ghCv,ghCur=null;
function ghSyncA11yControls(){
  const toggles={
    '#gh-pen':GH.tool==='pen','#gh-erase':GH.tool==='erase',
    '#gh-finger':!!GH.finger,'.gh-boxes-b':!!GH.boxes,
    '.gh-paper-b':GH.paper==='plain'
  };
  for(const [selector,value] of Object.entries(toggles)){
    const el=document.querySelector(selector);
    if(el)el.setAttribute('aria-pressed',String(value));
  }
  document.querySelectorAll('.gh-ghost').forEach(el=>
    el.setAttribute('aria-pressed',String(!!GH.ghost)));
  const dock=document.querySelector('.gh-open');
  if(dock)dock.setAttribute('aria-expanded',String(!!GH.drawer));
  const more=document.querySelector('.gh-more');
  if(more)more.setAttribute('aria-expanded',String(!!GH.more));
  document.querySelectorAll('.gh-mk-b').forEach(el=>{
    const brush=el.classList.contains('c1')?1:
      el.classList.contains('c2')?2:el.classList.contains('c3')?3:0;
    el.setAttribute('aria-pressed',String(GH.brush===brush));
  });
}
function ghInit(){
  ghCv=$('gh-ink'); if(!ghCv) return; ghCtx=ghCv.getContext('2d');
  ghResize();
  // One active Pencil or finger pointer owns a stroke. Palm touches and
  // unrelated pointer movement must not be appended to its coordinates.
  ghCv.onpointerdown=e=>{
    if(GH.locked||GH.savePrepared||ghCur||(e.pointerType==='touch'&&!GH.finger))return;
    if((e.pointerType==='pen'||GH.finger)&&e.cancelable)e.preventDefault();
    ghCv.setPointerCapture(e.pointerId);
    const p0=ghPos(e),own=ghOwner(p0);ghFocus(own&&own.id);
    ghCur={pointerId:e.pointerId,w:GH_W[GH.wi],e:GH.tool==='erase',
      own:own&&own.id,ox:own?own.x:0,oy:own?own.y:0,cw:own?own.w:0,
      p:[p0[0]-(own?own.x:0),p0[1]-(own?own.y:0)]};
  };
  ghCv.onpointermove=e=>{
    if(!ghCur||e.pointerId!==ghCur.pointerId)return;
    ghPing();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const ev of evs){
      const q=ghPos(ev);ghCur.p.push(q[0]-ghCur.ox,q[1]-ghCur.oy);
    }
    if(!ghRaf)ghRaf=requestAnimationFrame(()=>{
      ghRaf=0;if(ghCur)ghPaintTail(ghCur);
    });
  };
  const endStroke=(e,cancelled)=>{
    if(!ghCur||e.pointerId!==ghCur.pointerId)return;
    if(ghRaf){cancelAnimationFrame(ghRaf);ghRaf=0;}
    const stroke=ghCur;ghCur=null;
    if(cancelled&&stroke.p.length<4){ghRedraw();return;}
    if(stroke.p.length<4){
      stroke.p=[stroke.p[0],stroke.p[1],stroke.p[0]+.01,stroke.p[1]];
    }
    GH.strokes.push(stroke);ghDraftSave();ghRedraw();
  };
  ghCv.onpointerup=e=>endStroke(e,false);
  // Safari may cancel a gesture when the page scrolls or changes orientation.
  // Preserve meaningful ink already drawn, but never manufacture a tap dot
  // from an otherwise empty canceled gesture.
  ghCv.onpointercancel=e=>endStroke(e,true);
  ghApplyFinger();
  ghInitUndoTap();
  document.body.classList.toggle('gh-drawer-on', !!GH.drawer);
  document.body.classList.toggle('gh-boxes', !!GH.boxes);
  document.body.classList.toggle('gh-paper-plain', GH.paper==='plain');
  document.body.classList.toggle('gh-more-on', !!GH.more);
  if(!window._ghResizeBound){ window._ghResizeBound=1; addEventListener('resize',()=>ghResize()); }
  ghInitBrush();
  ghScore();
  ghSyncA11yControls();
  ghStartClock();
  ghLoadLimits().then(()=>{ for(const p of GH.items) ghClock(p.id); });
}
/* marking drawer. Closed, the bottom is one ◔ Mark & save bar carrying the
   marked count; open, it is the marker strip plus ⋯ (Rest/Clear/Undo/Ghost/
   Full screen/Import/Save) and ✕. It stays open across marks and across
   reloads, floats over the sheet, and on desktop docks bottom-right. */
window.ghDrawer=on=>{
  GH.drawer=!!on;
  try{ localStorage.setItem('gh-drawer', GH.drawer?'1':'0'); }catch(e){}
  document.body.classList.toggle('gh-drawer-on', GH.drawer);
  ghSyncA11yControls();
};
window.ghBoxes=()=>{
  GH.boxes=!GH.boxes;
  try{ localStorage.setItem('gh-boxes', GH.boxes?'1':'0'); }catch(e){}
  document.body.classList.toggle('gh-boxes', GH.boxes);
  const b=document.querySelector('.gh-boxes-b'); if(b) b.classList.toggle('on', GH.boxes);
  ghResizeSoon();   // box geometry changed, so the ink canvas has to re-fit
  ghSyncA11yControls();
};
/* paper theme for the boxes: warm (default) or plain white. Purely cosmetic —
   the geometry is identical, so no canvas re-fit is needed. */
window.ghPaper=()=>{
  GH.paper = GH.paper==='plain' ? 'warm' : 'plain';
  try{ localStorage.setItem('gh-paper', GH.paper); }catch(e){}
  document.body.classList.toggle('gh-paper-plain', GH.paper==='plain');
  const b=document.querySelector('.gh-paper-b');
  if(b){ b.classList.toggle('on', GH.paper==='plain'); b.textContent = GH.paper==='plain' ? '□ Plain' : '▤ Grid'; }
  ghSyncA11yControls();
};
window.ghMore=()=>{
  GH.more=!GH.more;
  document.body.classList.toggle('gh-more-on', GH.more);
  const b=document.querySelector('.gh-more'); if(b) b.classList.toggle('on', GH.more);
  ghSyncA11yControls();
};
/* two-finger tap on the sheet = undo one stroke. Fires immediately, then
   repeats every 0.5s after a 0.6s hold. Cancelled by >12px of drift (that is
   a scroll or a pinch) and ignored while the Pencil is down (palm rejection).
   Works whether or not Finger mode is on. Undo also stays in the drawer. */
function ghInitUndoTap(){
  const sh=$('gh-sheet'); if(!sh||sh._utap) return; sh._utap=1;
  let t0=null,t1=null,first=null,rep=0,hold=0,dead=false,lead=0,saved=null;
  const stop=()=>{ clearTimeout(hold); clearTimeout(lead); clearInterval(rep); hold=rep=lead=0; t0=t1=null; saved=null; dead=false; };
  const fire=()=>{ if(!GH.strokes.length) return stop(); saved=GH.strokes[GH.strokes.length-1]; ghUndo(); toast('Undid stroke', 1200); };
  if(!window._ghPenTrack){
    window._ghPenTrack=1;
    addEventListener('pointerup',e=>{ if(e.pointerType==='pen') GH.penDown=false; },true);
    addEventListener('pointercancel',e=>{ if(e.pointerType==='pen') GH.penDown=false; },true);
  }
  sh.addEventListener('pointerdown',e=>{ if(e.pointerType==='pen') GH.penDown=true; },true);
  sh.addEventListener('touchstart',e=>{
    if(e.touches.length!==2||GH.penDown||dead) return;
    t0=e.touches[0]; t1=e.touches[1];
    first=[t0.clientX,t0.clientY,t1.clientX,t1.clientY];
    e.preventDefault();
    ghUndoSeen();
    lead=setTimeout(()=>{ lead=0; if(dead) return; fire();
      hold=setTimeout(()=>{ rep=setInterval(fire,500); },600); },120);
  },{passive:false});
  sh.addEventListener('touchmove',e=>{
    if(!first||e.touches.length!==2) return;
    const a=e.touches[0],b=e.touches[1];
    const d=Math.max(Math.hypot(a.clientX-first[0],a.clientY-first[1]),
                     Math.hypot(b.clientX-first[2],b.clientY-first[3]));
    if(d>12){ dead=true; clearTimeout(lead); clearTimeout(hold); clearInterval(rep); hold=rep=lead=0;
      if(saved){ GH.strokes.push(saved); saved=null; ghRedraw&&ghRedraw(); } }
  },{passive:true});
  sh.addEventListener('touchend',()=>{ first=null; stop(); });
  sh.addEventListener('touchcancel',()=>{ first=null; stop(); });
  ghUndoHint();
}
/* one-time discovery hint, touch devices only, shown when the sheet opens. */
function ghUndoHint(){
  if(!matchMedia('(hover:none)').matches) return;
  try{ if(localStorage.getItem('gh-undo-hint')) return; }catch(e){ return; }
  setTimeout(()=>toast('Two-finger tap to undo a stroke', 3200), 900);
  ghUndoSeen();
}
function ghUndoSeen(){ try{ localStorage.setItem('gh-undo-hint','1'); }catch(e){} }
/* finger writing. Off by default so a touch-drag scrolls the page; on, the
   canvas swallows touch (touch-action:none) and finger strokes ink like the
   Pencil. Pencil always writes either way. */
function ghApplyFinger(){
  if(ghCv) ghCv.style.touchAction = GH.finger ? 'none' : 'auto';
  const b=$('gh-finger'); if(b){
    b.classList.toggle('on', !!GH.finger);
    b.setAttribute('aria-pressed',String(!!GH.finger));
  }
}
window.ghFinger=()=>{
  GH.finger=!GH.finger;
  try{ localStorage.setItem('gh-finger', GH.finger?'1':'0'); }catch(e){}
  ghApplyFinger();
  toast(GH.finger ? 'Finger writing on — the page will not scroll while you draw'
                  : 'Finger writing off — touch scrolls the page again', 2400);
};
/* layout changed (sidebar, fullscreen, rotate) — the canvas is sized in
   device pixels off the sheet's box, so it must be re-measured after the
   new layout settles, then repainted from the stroke list. */
let ghRzT=0;
window.ghResizeSoon=()=>{ clearTimeout(ghRzT); ghRzT=setTimeout(()=>{ ghResize(); }, 60); };
window.ghFull=(on)=>{
  const want = on===undefined ? !document.body.classList.contains('gh-full') : !!on;
  document.body.classList.toggle('gh-full', want);
  const el=document.documentElement;
  try{
    if(want && el.requestFullscreen) el.requestFullscreen().catch(()=>{});
    else if(!want && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{});
  }catch(e){}
  const b=document.querySelector('.gh-full-btn'); if(b) b.classList.toggle('on', want);
  ghResizeSoon();
};
addEventListener('fullscreenchange',()=>{ if(!document.fullscreenElement) document.body.classList.remove('gh-full'); ghResizeSoon(); });
addEventListener('orientationchange',()=>ghResizeSoon());
addEventListener('keydown',e=>{
  if(!document.body.classList.contains('gh-view')||!$('gh-sheet')) return;
  if(e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]'))return;
  if(e.target&&(
    /input|select|textarea|button/i.test(e.target.tagName)||
    (e.target.closest&&e.target.closest('a,[contenteditable="true"],[role="textbox"]'))
  ))return;
  const k=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&k==='z'){ e.preventDefault(); ghUndo(); return; }
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  if(k==='f') ghFull();
  else if(k==='b') ghBoxes();
  else if(k==='p') ghTool('pen');
  else if(k==='e') ghTool('erase');
  else if(k==='g') ghToggle();
  else if(k==='1'||k==='2'||k==='3') ghBrush(+k);
  else if(k==='0') ghBrush(GH.brush);
  else if(k==='?') toast('Shortcuts — P pen · E eraser · 1/2/3 arm ✓ △ ✗ · 0 back to pen · Ctrl+Z undo · G ghost key · B boxes · F full screen · Esc leave full screen', 9000);
  else if(k==='escape'&&document.body.classList.contains('gh-full')) ghFull(false);
});
function ghResize(){ const sh=$('gh-sheet'); if(!sh||!ghCv) return; const r=sh.getBoundingClientRect(),d=devicePixelRatio||1, h=Math.max(r.height, sh.scrollHeight); ghCv.style.height=h+'px'; ghCv.width=r.width*d; ghCv.height=h*d; ghCtx.setTransform(d,0,0,d,0,0); ghRedraw(); }
/* strokes anchor to the item cell they start in, so re-queueing keeps ink with its question */
function ghOwner(p){
  const sh=$('gh-sheet'); if(!sh||!ghCv) return null;
  const sr=ghCv.getBoundingClientRect();
  for(const el of sh.querySelectorAll('.gh-item')){
    const r=el.getBoundingClientRect(), x=r.left-sr.left, y=r.top-sr.top;
    if(p[0]>=x&&p[0]<=x+r.width&&p[1]>=y&&p[1]<=y+r.height) return {id:el.dataset.gid, x, y, w:r.width};
  }
  return null;
}
/* [x, y, k]: where the owning cell is now, and how much wider or narrower it is
   than when the stroke was drawn — ink scales with the cell on reflow/rotation */
function ghAnchor(s){
  if(!s.own) return [0,0,1];
  const sh=$('gh-sheet'); if(!sh||!ghCv) return [s.ox||0, s.oy||0, 1];
  const el=sh.querySelector('.gh-item[data-gid="'+(window.CSS&&CSS.escape?CSS.escape(s.own):s.own)+'"]');
  if(!el) return [s.ox||0, s.oy||0, 1];
  const sr=ghCv.getBoundingClientRect(), r=el.getBoundingClientRect();
  return [r.left-sr.left, r.top-sr.top, s.cw?r.width/s.cw:1];
}
function ghRedraw(){ if(!ghCtx) return; ghCtx.clearRect(0,0,ghCv.width,ghCv.height); for(const s of GH.strokes){ s.d=0; ghPaint(s); } if(ghCur){ ghCur.d=0; ghPaint(ghCur); } }
let ghRaf=0;
/* draw only the coords added since the last frame — O(new points), not
   O(whole sheet). s.d marks how far this stroke has been committed to pixels. */
function ghPaintTail(s){
  if(!ghCtx) return;
  const p=s.p, a=ghAnchor(s), from=Math.max(0,(s.d||0)-2);
  if(p.length-from<4){ if(p.length>=4) ghStyle(s), ghSeg(p,a,from); s.d=p.length; return; }
  ghStyle(s); ghSeg(p,a,from); s.d=p.length;
}
function ghSeg(p,a,from){ const k=a[2]||1; ghCtx.beginPath(); ghCtx.moveTo(p[from]*k+a[0],p[from+1]*k+a[1]); for(let i=from+2;i<p.length;i+=2) ghCtx.lineTo(p[i]*k+a[0],p[i+1]*k+a[1]); ghCtx.stroke(); }
function ghStyle(s){ ghCtx.globalCompositeOperation=s.e?'destination-out':'source-over'; ghCtx.strokeStyle='#1a1a1a'; ghCtx.lineWidth=s.e?s.w*8:s.w; ghCtx.lineCap='round'; ghCtx.lineJoin='round'; }
function ghPaint(s){ const a=ghAnchor(s); ghStyle(s); ghCtx.lineWidth*=a[2]||1; ghSeg(s.p,a,0); }
function ghPos(e){ const r=ghCv.getBoundingClientRect(); return [e.clientX-r.left, e.clientY-r.top]; }
window.ghTool=t=>{
  GH.tool=t;
  $('gh-pen').classList.toggle('on',t==='pen');
  $('gh-erase').classList.toggle('on',t==='erase');
  ghSyncA11yControls();
};
window.ghWidth=()=>{ GH.wi=(GH.wi+1)%3; $('gh-width').textContent='Width: '+['S','M','L'][GH.wi]; };
window.ghUndo=()=>{
  if(GH.locked||GH.savePrepared)return toast('Finish saving this sheet before editing handwriting.',4500);
  GH.strokes.pop();ghRedraw();ghDraftSave();
};
window.ghClear=async()=>{
  if(GH.locked||GH.savePrepared)return toast('Finish saving this sheet before editing handwriting.',4500);
  if(GH.strokes.length&&!await ask({title:'Erase all handwriting?', body:"<p>Your marks stay. This can't be undone.</p>", ok:'Erase ink', cancel:'Keep ink', danger:true})) return; GH.strokes=[]; ghRedraw(); ghDraftSave(); };
window.ghToggle=()=>{
  GH.ghost=!GH.ghost;
  $('gh-sheet').classList.toggle('ghost-on',GH.ghost);
  document.querySelectorAll('.gh-ghost').forEach(b=>b.classList.toggle('on',GH.ghost));
  ghSyncA11yControls();
};
/* running tally per word: japanese_user_reviews (correct_count, wrong_count, last_rating, next_review) */
/* ladder: 1,2,4,8,16,30,60,120 days — ✓ step+1, △ step-1 (min 1), ✗ step 0 (retry same session) */
const SRS=[0,1,2,4,8,16,30,60,120];
/* half the interval, snapped to the nearest ladder step — ties go shorter,
   never longer than the un-halved step, never under 1 day */
function srsHalfStep(step){
  const want=SRS[step]/2; let best=1;
  for(let i=1;i<SRS.length;i++) if(Math.abs(SRS[i]-want)<Math.abs(SRS[best]-want)) best=i;
  return Math.min(best, Math.max(1, step));
}
function srsNext(prev, rating, slow){
  let step=prev.step==null?0:prev.step, lapses=prev.lapses||0, halved=false;
  if(rating>=5){ step=Math.min(step+1, SRS.length-1); if(slow){ step=srsHalfStep(step); halved=true; } }
  else if(rating>=3) step=Math.max(1, step-1);
  else { if(step>=4) lapses++; step=0; }
  if((prev.wrong_count||0)+(rating<3?1:0)>=5) step=Math.min(step,2);   // leech cap: max 4 days
  return {step, lapses, halved, days:SRS[step]||1};
}
async function jpUpdateReviews(log, scope, sessionId){
  const list=log.map(r=>r.kanji);
  const inList='('+list.map(k=>'"'+String(k).replace(/"/g,'')+'"').join(',')+')';
  const {rows:have}=await jpRead(scope,`japanese_user_reviews?user_id=eq.${encodeURIComponent(scope.owner)}&kanji=in.${encodeURIComponent(inList)}&select=id,kanji,direction,correct_count,wrong_count,user_id,history,step,lapses,seconds`);
  const byK={}; for(const r of have) byK[ghRK(r.kanji,r.direction||'read')]=r;
  const today=new Date(), iso=today.toISOString();
  const plan=[];
  const rows=log.map(l=>{
    const prev=byK[ghRK(l.kanji,l.direction)]||{};
    /* An uncertain response may have committed already. A retry must not
       increment counters a second time for the same saved sheet. */
    if((Array.isArray(prev.history)?prev.history:[]).some(h=>h&&h.sid===sessionId)) return null;
    const slow=!!l.is_correct && (l.seconds||0) > ghSlowLimit(prev);
    const s=srsNext(prev, l.rating, slow);
    plan.push({kanji:l.kanji, direction:l.direction, seconds:l.seconds||0, days:Math.max(1,s.days), slow, halved:!!s.halved});
    const next=ghDayPlus(Math.max(1,s.days));
    const row={kanji:l.kanji, direction:l.direction, last_review:iso, next_review:next, last_rating:l.rating, updated_at:iso, step:s.step, lapses:s.lapses,
      seconds:Math.max(0, l.seconds|0),
      correct_count:(prev.correct_count||0)+(l.is_correct?1:0), wrong_count:(prev.wrong_count||0)+(l.is_correct?0:1),
      history:[...(Array.isArray(prev.history)?prev.history:[]), {d:l.test_date, r:l.rating, s:l.seconds||0, w:slow?1:0, sid:sessionId}].slice(-20)};
    /* user_id is text NOT NULL with no default — a new word 400s without it */
    row.user_id=scope.owner;
    if(prev.id!=null) row.id=prev.id;
    return row;
  }).filter(Boolean);
  await jpPostSplit('japanese_user_reviews', scope, rows);
  return plan;
}
/* かな→kanji (written recall) also drives the 1–5 rating in japanese_user_markings:
   pass → first-two band (2 if unmarked), fail → last-three band (5 if unmarked) */
async function jpUpdateMarkings(items, scope){
  if(!items.length) return 0;
  const inList='('+items.map(i=>'"'+String(i.kanji).replace(/"/g,'')+'"').join(',')+')';
  const {rows:have}=await jpRead(scope,`japanese_user_markings?user_id=eq.${encodeURIComponent(scope.owner)}&kanji=in.${encodeURIComponent(inList)}&select=id,kanji,marking,user_id`);
  const byK={}; for(const r of have) byK[r.kanji]=r;
  const iso=new Date().toISOString();
  const rows=items.map(it=>{
    const prev=byK[it.kanji]||{};
    const cur=parseInt(prev.marking);
    let mark;
    if(it.pass) mark = (cur>=1&&cur<=2) ? cur : 2;      // stay if already in first two, else 2
    else        mark = (cur>=3&&cur<=5) ? cur : 5;      // stay if already in last three, else 5
    const row={kanji:it.kanji, marking:mark, updated_at:iso, marked_at:iso};
    row.user_id=scope.owner;
    if(prev.id!=null) row.id=prev.id;
    return row;
  });
  await jpPostSplit('japanese_user_markings', scope, rows);
  return rows.length;
}
/* PostgREST wants every object in a bulk body to carry the same keys, so rows
   that already have an id (upsert) and brand-new rows (insert) go separately */
async function jpWrite(scope,resource,rows,prefer){
  await jpAssert(scope);
  GH.technicalReceipt={state:'dispatched',technicalUid:scope.lease.uid,owner:scope.owner,
    sessionId:GH.sessionId,resource,at:GH.attemptTime};
  await ghDraftPersist(); // durable intent before every mutation
  await jpAssert(scope);
  try{await scope.access.request(scope.lease,resource,{method:'POST',body:rows,prefer});}
  catch(e){throw jpAccessFailed(e,scope.version);}
  await jpAssert(scope);
  GH.technicalReceipt.state='acknowledged';
  await ghDraftPersist();
}
async function jpPostSplit(resource,scope,rows){
  const known=rows.filter(r=>r.id!=null),fresh=rows.filter(r=>r.id==null);
  for(const [list,prefer] of [[known,'resolution=merge-duplicates,return=minimal'],[fresh,'return=minimal']]){
    if(list.length)await jpWrite(scope,resource,list,prefer);
  }
}
window.ghExportRetainedJapanese=()=>{
  if(!GH.ext||['hub','lex_import'].includes(GH.ext.src))return;
  const owner=SESSION&&SESSION.user&&SESSION.user.id;
  if(!GH.ext.hubOwner||GH.ext.hubOwner!==owner){toast('Retained sheet ownership needs private review before export.',6500);return;}
  const backup={format:'writing-technical-retained-v1',ext:GH.ext,items:GH.items,
    marks:GH.marks,strokes:GH.strokes,time:GH.time,sessionId:GH.sessionId,
    attemptIds:GH.attemptIds,attemptTime:GH.attemptTime,technicalReceipt:GH.technicalReceipt||null};
  const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='private-japanese-writing.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
let GH_SAVING=false;
window.ghSave=async()=>{
  if(GH_SAVING) return;
  const sbtn=document.querySelector('.gh-save'); GH_SAVING=true; if(sbtn){ sbtn.disabled=true; sbtn.textContent='Saving…'; }
  try{ await ghSaveNow(); } catch(e){ toast('Save not confirmed — handwriting kept. '+(e.message||e),8000); } finally{ GH_SAVING=false; const b=document.querySelector('.gh-save'); if(b){ b.disabled=false; b.textContent='Save results'; } }
};
async function ghQueueOfflineSession(rows){
  if(!window.WTOffline)throw Error('Offline results storage is unavailable');
  const owner=SESSION&&SESSION.user&&SESSION.user.id;
  if(!owner)throw Error('Sign in online and download a study pack first');
  GH.sessionId=GH.sessionId||crypto.randomUUID();
  GH.attemptTime=GH.attemptTime||new Date().toISOString();
  GH.savePrepared=true;
  // Reuse exactly the same session ID and result IDs if an online request
  // committed remotely but its acknowledgement was lost.
  await ghDraftPersist();
  const hub=!GH.ext||GH.ext.src==='hub';
  const record={
    id:'ghost-'+GH.sessionId,owner,kind:hub?'hub':'japanese',
    createdAt:GH.attemptTime,rows:hub?rows:[],technicalReceipt:GH.technicalReceipt||null,
    items:GH.items.filter(p=>GH.marks[p.id]).map(p=>({
      id:p.id,topic_id:p.topic_id,prompt:p.prompt,answer:p.answer,
      kanji:p.kanji||null,direction:ghDirOf(p),raw_mark:GH.marks[p.id],
      seconds:ghSeconds(p.id)
    })),
    strokes:GH.strokes.map(({w,e,own,ox,oy,p})=>({w,e,own,ox,oy,p})),
    marks:{...GH.marks}
  };
  await WTOffline.queue(record);
  if(hub){
    const saved=rows.map(r=>({...r,pending_local:true}));
    const ids=new Set(saved.map(r=>r.id));
    ATTEMPTS=[...saved,...ATTEMPTS.filter(r=>!ids.has(r.id))];
  }
  GH.savePrepared=false;ghDraftClear();ghLogSession();
  toast('Saved on iPad · sync pending. Export a private backup from Settings.',7500);
  const end=ghEnding(null);
  if(!end){ghExit();return;}
  GH.locked=true;$('gh-sheet').classList.add('locked');ghDrawer(true);
  ghShowEnding(end);
}

async function ghSaveNow(){
  const log_n=n=>n+' result'+(n===1?'':'s')+' marked';
  if(ghJapaneseHeld()){
    toast('Japanese writing is retained for its original account. Verify that account before saving.',8500);return;
  }
  GH.attemptIds=GH.attemptIds||{};
  GH.attemptTime=GH.attemptTime||new Date().toISOString();
  const rows=GH.items.filter(p=>GH.marks[p.id]).map(p=>{ const m=GH.marks[p.id];
    if(!GH.attemptIds[p.id]) GH.attemptIds[p.id]=crypto.randomUUID();
    return {id:GH.attemptIds[p.id], problem_id:p.id, topic_id:p.topic_id,
      correct:m===1, rating:m===1?5:m===2?3:1,
      notes:m===1?'Ghost check: matched the key.':m===2?'Ghost check: partly right — compare stroke/reading against the key.':'Ghost check: did not match the key.',
      graded_by:'ghost', graded_at:GH.attemptTime,
      ...(!DEMO&&SESSION?{user_id:SESSION.user.id}:{})}; });
  if(!rows.length){ toast('Mark at least one item first.'); return; }
  if(GH.locked) return;
  const unmarked=GH.items.length-rows.length;
  if(unmarked&&!GH.savePrepared){
    const a=await ask({title:unmarked+' item'+(unmarked===1?' is':'s are')+' unmarked', body:'<p>Unmarked items are not saved. Mark the rest ✓, save only the '+rows.length+' you marked, or go back.</p>', ok:'Mark rest ✓ and save', alt:'Save '+rows.length+' only', cancel:'Go back'});
    if(!a) return;
    if(a===true){ ghRestPass(); return ghSaveNow(); }
  }
  if(GH.ext&&GH.ext.src==='jp'&&GH.technicalReceipt&&GH.technicalReceipt.state!=='complete'){
    toast('Japanese save needs reconciliation. Original IDs and handwriting are retained; this sheet will not be sent again automatically.',9500);return;
  }
  /* Offline study, including an interrupted network save while Wi-Fi still
     appears connected, uses durable local queueing instead of data loss. */
  if(!DEMO&&window.WTOffline&&WTOffline.shouldQueue()&&
     (!GH.ext||GH.ext.src!=='lex_import')){
    try{await ghQueueOfflineSession(rows);}
    catch(e){toast('Local save incomplete — handwriting kept: '+(e.message||e),8500);}
    return;
  }
  /* Imported lex-v1 compatible packs are intentionally device-only until
     a verified shared identity and approved evidence API exist. */
  if(GH.ext&&GH.ext.src==='lex_import'){
    const current=DEMO?'demo':SESSION&&SESSION.user&&SESSION.user.id;
    if(!current||GH.ext.owner!==current||!window.WTMulti){
      toast('Imported pack owner does not match this account. No data saved.',7500);return;
    }
    GH.sessionId=GH.sessionId||crypto.randomUUID();
    GH.attemptTime=GH.attemptTime||new Date().toISOString();
    GH.savePrepared=true;
    try{
      if(!DEMO)await ghDraftPersist();
      await WTMulti.saveGhostEvidence();
    }catch(e){
      toast('Local save incomplete; handwriting kept for retry: '+(e.message||e),9000);
      return;
    }
    GH.savePrepared=false;
    ghDraftClear();
    if(!DEMO)ghLogSession();
    toast(DEMO?'Demo writing results kept in memory only':
      'Writing results saved on this device only. Export them from Language packs.',7000);
    const end=ghEnding(null);
    if(!end){ghExit();return;}
    GH.locked=true; $('gh-sheet').classList.add('locked'); ghDrawer(true);
    ghShowEnding(end);
    return;
  }
  const hub=!GH.ext||GH.ext.src==='hub';
  const c=ghCfg();
  const jpKeyNow=(typeof JP!=='undefined'&&JP.key)||'';
  const jpUrlNow=(typeof JP!=='undefined'&&JP.url)||'';
  /* Do not treat a skipped Japanese connection as a successful save. */
  if(!hub&&!DEMO&&(!jpKeyNow||!jpUrlNow||!jpUser()||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jpUser()))){
    toast('Japanese results NOT saved — check the project URL, key and user ID. Your writing is kept.',8500);return;
  }
  GH.sessionId=GH.sessionId||crypto.randomUUID();
  GH.savePrepared=true;
  try{await ghDraftPersist();}
  catch(e){GH.savePrepared=false; toast('Cannot save a safety copy on this device. Nothing sent; check storage. '+e.message,8500);return;}
  if(!DEMO&&hub){
    /* Client-generated attempt IDs make a retry safe when the previous
       request succeeded on the server but its response was lost. */
    const {error}=await sb.from('written_test_attempts').upsert(rows,{onConflict:'id'});
    if(error){
      if(window.WTOffline){
        try{await ghQueueOfflineSession(rows);}
        catch(e){toast('Save failed; handwriting kept for retry: '+(e.message||e),8500);}
      }else toast('Save failed — sheet kept for retry: '+error.message,8000);
      return;
    }
  }
  if(hub) ATTEMPTS=rows.concat(ATTEMPTS);
  let extra='', plan=null;
  const logTable=(GH_PANEL&&$('jp-log')?$('jp-log').value.trim():c.log);
  if(!hub&&!DEMO&&jpUrlNow&&jpKeyNow){
    let scope;
    try{
      scope=await jpBeginRead();
      scope.module.assertLogTable(logTable);
      scope.module.assertRetryState(GH.technicalReceipt);
      if(GH.ext.technicalUid!==scope.lease.uid||GH.ext.hubOwner!==(SESSION&&SESSION.user&&SESSION.user.id))
        throw Object.assign(Error('Retained Japanese sheet owner needs review'),{code:'TECHNICAL_OWNER_MAPPING_REQUIRED'});
      const today=ghDay();
      const log=GH.items.filter(p=>GH.marks[p.id]).map(p=>{const m=GH.marks[p.id];
        return {user_id:scope.owner,kanji:p.kanji||p.prompt,direction:ghDirOf(p),test_type:c.type||'ghost',
          test_date:today,is_correct:m===1,rating:m===1?5:m===2?3:1,seconds:ghSeconds(p.id)};
      }).reduce((acc,r)=>{
        const i=acc.findIndex(x=>x.kanji===r.kanji&&x.direction===r.direction);
        if(i<0){acc.push(r);return acc;}
        const seconds=Math.max(acc[i].seconds||0,r.seconds||0);
        if(r.rating<acc[i].rating)acc[i]=r;
        acc[i].seconds=seconds;return acc;
      },[]);
      plan=await jpUpdateReviews(log,scope,GH.sessionId);
      extra=' · Japanese reviews updated';
      const halved=(plan||[]).filter(x=>x.halved);
      if(halved.length)extra+=' · '+halved.length+' slow ✓ at half interval';
      const writes=GH.items.filter(p=>p.rev&&GH.marks[p.id]).reduce((acc,p)=>{
        const k=p.kanji||p.answer,pass=GH.marks[p.id]===1,i=acc.findIndex(x=>x.kanji===k);
        if(i<0)acc.push({kanji:k,pass});else acc[i].pass=acc[i].pass&&pass;
        return acc;
      },[]);
      if(writes.length){const n=await jpUpdateMarkings(writes,scope);extra+=' · '+n+' writing ratings';}
      if(logTable){
        const bare=log.map(({seconds,...r})=>r);
        await jpWrite(scope,logTable,bare,'return=minimal');
        extra+=' + daily log';
      }
      await jpAssert(scope);
      await ghDraftPersist();
      await jpAssert(scope);
      if(GH.technicalReceipt)GH.technicalReceipt.state='complete';
    }catch(e){
      // Earlier acknowledgements plus a later failure are a partial save.
      // Keep original IDs/ink; these aggregate tables have no atomic receipt.
      if(window.WTOffline&&GH.technicalReceipt){
        try{await WTOffline.queue({id:'ghost-'+GH.sessionId,owner:GH.ext.hubOwner,kind:'japanese',
          createdAt:GH.attemptTime,technicalReceipt:GH.technicalReceipt,attemptIds:{...GH.attemptIds},
          items:GH.items,marks:{...GH.marks},strokes:GH.strokes});}catch(local){}
      }
      toast(jpErrorText(e)+' Original sheet retained for review/export.',9500);
      return;
    }finally{if(scope)scope.access.release(scope.lease);}
  }

  toast((GH.ext?log_n(rows.length):rows.length+' result'+(rows.length===1?'':'s')+' saved')+extra, 5200);
  GH.savePrepared=false;
  ghDraftClear(); // essential review + marking writes were acknowledged
  if(!DEMO) ghLogSession();
  const end=ghEnding(plan);
  if(!end){ ghExit(); return; }
  GH.locked=true; $('gh-sheet').classList.add('locked'); ghDrawer(true);
  ghShowEnding(end);
}
/* Exit: the sheet is done — wipe marks, ink and clocks and start a fresh one. */
window.ghExit=()=>{ ghFresh(); renderGhost(); };

/* ---- Phase 3: endings — drawn on the paper, the way a teacher would ------
   Scored per word (worst mark wins, so a ✗ that came back 5 later still
   counts as ✗). Full marks on a fully marked sheet → a red flower swung
   across the whole answer area, a fresh shape every time. One or two short
   → a quick tick beside 得点. Anything less → the score circled and each wrong
   word dated in its cell (再 Sep 7). The rail shows the result and Exit; the
   sheet is locked until Exit. Partial saves with nothing wrong just reset. */
const GH_PEN='#a8281f';
function ghEnding(plan){
  const words=[];
  for(const p of GH.items){
    const k=ghKeyOf(p), m=GH.marks[p.id]||0, i=words.findIndex(w=>w.k===k&&w.rev===!!p.rev);
    if(i<0) words.push({k, m, ans:p.answer, rev:!!p.rev});
    else if(m>words[i].m) words[i].m=m;
  }
  const n=words.length, all=words.every(w=>w.m), right=words.filter(w=>w.m===1).length;
  const wrong=words.filter(w=>w.m>=2);
  if(all&&right===n) return {kind:'flower', n, right};
  const by={}; for(const x of (plan||[])) by[ghRK(x.kanji,x.direction||'read')]=x;
  const fmt=d=>d.toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const list=wrong.map(w=>{ const x=by[ghRK(w.k,w.rev?'write':'read')]; const d=x?new Date(Date.now()+x.days*864e5):null;
    return {k:w.k, ans:w.ans, m:w.m, rev:w.rev, when:d?fmt(d):'', days:x?x.days:null}; });
  // 18–19 of 20 is the check; smaller sheets scale (≥90 % right, or a single miss on 5+ words)
  if(all&&(right/n>=0.9||(wrong.length===1&&n>=5))) return {kind:'check', n, right, wrong:list};
  if(!wrong.length) return null;
  return {kind:'list', n, right, wrong:list};
}
/* pen marks placed in the sheet's own pixel space, anchored to an element */
function ghPlaceMark(html, anchor, dx, dy){
  const sh=$('gh-sheet'), a=anchor.getBoundingClientRect(), r=sh.getBoundingClientRect();
  const t=document.createElement('div'); t.innerHTML=html; const el=t.firstChild; sh.appendChild(el);
  const w=el.getBoundingClientRect().width, h=el.getBoundingClientRect().height;
  el.style.left=Math.max(6,Math.min(a.left-r.left+dx, r.width-w-6))+'px';
  el.style.top=Math.max(6,Math.min(a.top-r.top+dy, r.height-h-6))+'px';
  el.dataset.end=1; return el;
}
/* the flower: 5 or 6 petals on jittered spokes, each confined to its own
   angular wedge (half the gap to its neighbour) so none cross; every tip
   reaches the edge of the answer area; rounded tips; even 3px pen line. */
function ghFlower(){
  const sh=$('gh-sheet'), r=sh.getBoundingClientRect(), g=sh.querySelector('.gh-grid').getBoundingClientRect();
  const pad=parseFloat(getComputedStyle(sh).paddingLeft)||26;
  const top=g.top-r.top-14, W=r.width-pad*2, H=r.height-top-pad;
  const cx=W/2, cy=H/2, hw=cx-5, hh=cy-5, rnd=(a,b)=>a+Math.random()*(b-a);
  const n=Math.random()<.45?6:5, spin=rnd(0,72);
  const ang=Array.from({length:n},(_,i)=>spin+i*360/n+rnd(-13,13)).sort((a,b)=>a-b);
  const reach=deg=>{ const t=deg*Math.PI/180, dx=Math.abs(Math.sin(t)), dy=Math.abs(Math.cos(t)); return Math.min(dx>1e-4?hw/dx:1e9, dy>1e-4?hh/dy:1e9); };
  const petals=ang.map((a,i)=>{
    const prev=ang[(i-1+n)%n]-(i===0?360:0), next=ang[(i+1)%n]+(i===n-1?360:0);
    const phi=Math.min(a-prev, next-a)/2*.88*Math.PI/180, pd=phi*180/Math.PI*.8;
    const R=Math.min(reach(a), reach(a-pd), reach(a+pd))*rnd(.88,1), tan=Math.tan(phi*.86);
    const d1=R*rnd(.42,.5), l1=d1*tan*.97, l2=R*tan*rnd(.36,.5), f=x=>x.toFixed(1);
    return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(a)})"><path d="M0 0 C ${f(-l1)} ${f(-d1)}, ${f(-l2)} ${f(-R)}, 0 ${f(-R)} C ${f(l2)} ${f(-R)}, ${f(l1)} ${f(-d1)}, 0 0 Z" style="animation-delay:${(.15+i*.24).toFixed(2)}s"></path></g>`;
  }).join('');
  const t=document.createElement('div');
  t.innerHTML=`<svg class="gh-pen gh-flower" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g class="gh-bloom">${petals}</g></svg>`;
  const el=t.firstChild; el.style.left=pad+'px'; el.style.top=top+'px'; el.dataset.end=1; sh.appendChild(el);
  el.querySelectorAll('path').forEach(p=>{ const L=p.getTotalLength(); p.style.strokeDasharray=L; p.style.strokeDashoffset=L; });
}
const GH_TICK_SVG=`<svg class="gh-pen gh-tick" viewBox="0 0 70 60"><path pathLength="100" d="M8 34 C16 38,22 46,26 52 C34 30,46 16,64 6"></path></svg>`;
const GH_CIRC_SVG=`<svg class="gh-pen gh-circ" viewBox="0 0 120 70"><path pathLength="100" d="M62 12 C30 8,10 22,12 38 C14 56,44 64,74 60 C104 56,114 40,106 26 C98 12,74 8,56 12"></path></svg>`;
function ghAnnotate(wrong){
  const by={}; for(const w of wrong) by[ghRK(w.k,w.rev?'write':'read')]=w;
  let i=0;
  for(const p of GH.items){ const w=by[ghRK(ghKeyOf(p),ghDirOf(p))]; if(!w||(GH.marks[p.id]||0)<2) continue;
    const cell=document.querySelector('.gh-item[data-gid="'+String(p.id).replace(/"/g,'\\"')+'"]'); if(!cell) continue;
    const s=document.createElement('span'); s.className='gh-rv'; s.textContent='再 '+w.when; s.dataset.end=1; cell.appendChild(s);
    setTimeout(()=>s.classList.add('on'), 200+(i++)*120); }
}
function ghShowEnding(end){
  ghEndClose();
  if(!end) return;
  const sc=$('gh-score'), card=$('gh-endcard'); if(!sc||!card) return;
  const G=['','✓','△','✗'];
  if(end.kind==='flower'){
    ghFlower();
    card.innerHTML=`<div class="gh-end-lb">Full marks</div><div class="gh-end-big">${end.right} / ${end.n}</div><div class="gh-end-tx">Every word right. Nothing comes back early.</div><button class="btn sm gh-end-exit" onclick="ghExit()">Exit test</button>`;
  } else if(end.kind==='check'){
    ghPlaceMark(GH_TICK_SVG, sc, -6, -30);
    if(end.wrong) ghAnnotate(end.wrong);
    card.innerHTML=`<div class="gh-end-lb">Saved</div><div class="gh-end-big">${end.right} / ${end.n}</div><div class="gh-end-tx">${end.n-end.right} to review — dates are on the sheet.</div><button class="btn sm gh-end-exit" onclick="ghExit()">Exit test</button>`;
  } else {
    ghAnnotate(end.wrong); // no mark on the score for this ending — the list is the message
    const rows=end.wrong.map(w=>`<li><span class="gh-end-m m${w.m}">${G[w.m]}</span><span class="gh-end-w">${esc(w.k)} <small class="gh-end-dir">${w.rev?'書':'読'}</small></span><span class="gh-end-d">${esc(w.when)}</span></li>`).join('');
    card.innerHTML=`<div class="gh-end-lb">${end.wrong.length} to review</div><div class="gh-end-big">${end.right} / ${end.n}</div><ul class="gh-end-ul">${rows}</ul><button class="btn sm gh-end-exit" onclick="ghExit()">Exit test</button>`;
  }
  card.classList.add('on');
}
window.ghEndClose=()=>{ document.querySelectorAll('[data-end]').forEach(x=>x.remove()); const c=$('gh-endcard'); if(c){ c.innerHTML=''; c.classList.remove('on'); } };
window.ghShowEnding=ghShowEnding; window.ghEnding=ghEnding;
/* the wide layout is only for this view — drop it when the route changes */
addEventListener('hashchange',()=>{ if(!/ghost/.test(location.hash)){ document.body.classList.remove('gh-view'); clearInterval(GH._clock); GH.focus=null; } });
