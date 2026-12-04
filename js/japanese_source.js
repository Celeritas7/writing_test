/* Japanese source browser — reads the japanese_* project the way the study app does.
   Goi (JLPT level) · Kanji books → chapters · Self-study topics. */
const JP = {
  url: (typeof JP_URL!=='undefined' && JP_URL) || 'https://ulgrfumbwjovbjzjiems.supabase.co',
  key: (typeof JP_ANON_KEY!=='undefined' && JP_ANON_KEY) || ''
};
window.JP=JP;
let JPS = {tab:'goi', levels:null, books:null, chapters:null, topics:null, book:null, level:null, days:null, err:null, busy:false, n:20, conn:false, mode:'weak', dir:'auto', newRate:10, dueCount:null, streak:0};
const JP_MODES=[['weak','Weak first'],['due','Due for review'],['new','Not yet tested'],['random','Random']];
const JP_DIRS=[['auto','Auto'],['k2r','漢字 → reading'],['r2k','かな → kanji']];
/* One direction per word, never twice on a sheet. Auto picks per word from
   its two review rows: the direction that is due (or more overdue) wins; a
   word never tested in 'write' gets 'read' first; a word never tested at all
   is 'read'. `force` may name a direction for a word (Sequence mode). */
/* かな → 漢字 needs something to write. エプロン and テスト answer to themselves,
   so their write direction is prompted by the MEANING instead: "apron →" and you
   write エプロン. A kana-only word with no meaning on file stays read-only. */
const JP_HAS_KANJI=/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const JP_MEAN={};                                  // kanji → meaning_en, filled as rows arrive
const jpHasKanji=k=>JP_HAS_KANJI.test(String(k||''));
function jpNoteMeanings(rows){ for(const r of rows||[]) if(r&&r.kanji) JP_MEAN[r.kanji]=String(r.meaning_en||'').trim(); return rows; }
// unknown meaning counts as writable; jpItems downgrades it once the row is in hand
function jpWritable(k){ return jpHasKanji(k) || !(k in JP_MEAN) || !!JP_MEAN[k]; }
function jpNoKataWrite(out){ for(const k in out) if(out[k]==='write'&&!jpWritable(k)) out[k]='read'; return out; }
window.jpWritable=jpWritable;
async function jpDirectionsFor(scope,kanjis, force){
  const out={}; for(const k of kanjis) out[k]=force&&force[k]||'read';
  if(JPS.dir==='k2r'){ return out; }
  if(JPS.dir==='r2k'){ for(const k of kanjis) out[k]='write'; return jpNoKataWrite(out); }
  try{
    const inList='('+kanjis.map(k=>'"'+String(k).replace(/"/g,'')+'"').join(',')+')';
    const {rows}=await jpRead(scope,`japanese_user_reviews?${jpUserQ()}kanji=in.${encodeURIComponent(inList)}&select=kanji,direction,next_review,last_rating&limit=5000`);
    const by={}; for(const r of rows) (by[r.kanji]=by[r.kanji]||{})[r.direction||'read']=r;
    const today=ghDay();
    for(const k of kanjis){
      if(force&&force[k]) continue;
      const rd=by[k]&&by[k].read, wr=by[k]&&by[k].write;
      if(!rd){ out[k]='read'; continue; }                       // read comes first
      if(!wr){ out[k]=(rd.last_rating||0)>=5?'write':'read'; continue; }   // read solid → start writing
      const rdDue=(rd.next_review||'')<=today, wrDue=(wr.next_review||'')<=today;
      if(rdDue!==wrDue) out[k]=rdDue?'read':'write';
      else out[k]=(wr.next_review||'')<=(rd.next_review||'')?'write':'read';
    }
  }catch(e){if(e&&e.code)throw e;}
  return jpNoKataWrite(out);
}
function jpItems(rows, dirs){
  jpNoteMeanings(rows);
  return rows.map((r,i)=>{
    const mean=String(r.meaning_en||'').trim();
    // kana-only word going the write way is prompted by its meaning, not its reading
    const mn=dirs[r.kanji]==='write'&&!jpHasKanji(r.kanji)&&!!mean;
    const rev=dirs[r.kanji]==='write'&&(jpHasKanji(r.kanji)||mn);
    return {id:'jp-'+(r.id||i), topic_id:'jp', number:i+1, unit_no:i+1,
      prompt:mn?mean:rev?r.hiragana:r.kanji, answer:rev?r.kanji:r.hiragana,
      kanji:r.kanji, rev, mean:mn, subtitle:mn?'':mean, src:'jp'}; });
}
const JP_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* progress.user_id is a uuid in that project — only filter when we actually have one */
function jpUserFilter(){ const u=(ghCfg().user||'').trim(); return JP_UUID.test(u)?`user_id=eq.${u}&`:''; }

function jpKey(){ return JP.key || ''; }
function jpReady(){ return JP.url==='https://ulgrfumbwjovbjzjiems.supabase.co' && !!jpKey(); }
let JP_ACCESS_PROMISE=null, JP_ACCESS_KEY=null, JP_SOURCE_VERSION=0,JP_VERIFIED_UID=null;
function jpCurrentUid(){return JP_VERIFIED_UID;}
function jpInvalidated(){
  JP_SOURCE_VERSION++; JP_VERIFIED_UID=null;
  JPS.levels=JPS.books=JPS.chapters=JPS.topics=JPS.days=JPS.done=JPS.seen=JPS.seenW=null;
  JPS.dueCount=null; JPS.streak=0; JPS.busy=false;
  for(const k of Object.keys(JP_MEAN))delete JP_MEAN[k];
  if(GH.ext&&!['hub','lex_import'].includes(GH.ext.src)&&!GH.ext.downloaded){ GH.technicalHeld=true; }
  JPS.err='Japanese session changed. Verify your Japanese account before continuing. Your writing is retained.';
  if(location.hash==='#ghost')renderGhost();
  else if(location.hash==='#review'&&typeof route==='function')route();
}
function jpAccessFailed(error,version){
  // Server verification/permission failures can occur without an Auth event.
  // Clear private display state at the boundary; retain the original sheet/ink.
  // An already fenced older operation must not invalidate a newer verification.
  if(version===JP_SOURCE_VERSION)jpInvalidated();
  return error;
}
async function jpAccess(){
  const fingerprint=JP.url+'|'+jpKey();
  if(JP_ACCESS_PROMISE&&JP_ACCESS_KEY!==fingerprint){
    const old=await JP_ACCESS_PROMISE; old.access.close(); JP_ACCESS_PROMISE=null;
  }
  if(!JP_ACCESS_PROMISE){
    JP_ACCESS_KEY=fingerprint;
    JP_ACCESS_PROMISE=import('./technical-access.mjs').then(module=>({module,access:module.createWritingTechnical({
      url:JP.url,key:jpKey(),createClient:(...args)=>window.supabase.createClient(...args),onInvalidate:jpInvalidated
    })})).catch(e=>{JP_ACCESS_PROMISE=null;throw e;});
  }
  return JP_ACCESS_PROMISE;
}
async function jpBeginRead(){
  const version=JP_SOURCE_VERSION,owner=jpUser(),hubOwner=SESSION&&SESSION.user&&SESSION.user.id;
  let access,lease;
  try{
    const ready=await jpAccess();access=ready.access;
    lease=await access.begin();
    ready.module.assertOwner(lease,owner);
    if(version!==JP_SOURCE_VERSION||owner!==jpUser()||hubOwner!==(SESSION&&SESSION.user&&SESSION.user.id))
      throw Object.assign(Error('Japanese session changed'),{code:'TECHNICAL_SESSION_CHANGED'});
    JP_VERIFIED_UID=lease.uid;
    return {module:ready.module,access,lease,owner,hubOwner,version};
  }catch(e){if(lease)access.release(lease);throw jpAccessFailed(e,version);}
}
async function jpAssert(scope){
  try{
    await scope.access.assert(scope.lease);
    if(scope.version!==JP_SOURCE_VERSION||scope.owner!==jpUser()||scope.hubOwner!==(SESSION&&SESSION.user&&SESSION.user.id))throw Object.assign(Error('Japanese session changed'),{code:'TECHNICAL_SESSION_CHANGED'});
  }catch(e){throw jpAccessFailed(e,scope.version);}
}
async function jpRead(scope,path,count){
  try{
    await jpAssert(scope);
    const {name,query}=scope.module.splitPath(path);
    const result=await scope.access.request(scope.lease,name,{query,prefer:count?'count=exact':undefined});
    await jpAssert(scope);
    return {rows:result.data,total:result.total};
  }catch(e){throw jpAccessFailed(e,scope.version);}
}
async function jpGet(path,count){
  const scope=await jpBeginRead();
  try{return await jpRead(scope,path,count);}finally{scope.access.release(scope.lease);}
}
async function jpPublishSheet(scope,label,items,seq=false){
  await jpAssert(scope);
  if(GH.savePrepared&&!GH.locked)throw Error('Finish reconciliation or export the retained writing before opening another sheet.');
  if(!GH.locked&&(GH.strokes.length||Object.values(GH.marks).some(Boolean)))
    throw Error('Save or export your current handwriting before opening another sheet.');
  if(ghFresh()===false)throw Error('Current writing is retained.');
  GH.ext={label,items,src:'jp',technicalUid:scope.lease.uid,hubOwner:SESSION&&SESSION.user&&SESSION.user.id};
  GH.technicalHeld=false;GH.seq=seq;GH_PANEL=false;JPS.err=null;JPS.busy=false;renderGhost();
}
async function jpRunRead(fn,args){
  let scope;
  try{scope=await jpBeginRead(); await fn(scope,...args); await jpAssert(scope);}
  catch(e){JPS.err=jpErrorText(e);JPS.busy=false;renderGhost();}
  finally{if(scope)scope.access.release(scope.lease);}
}
function jpErrorText(e){
  const code=e&&e.code;
  if(code==='TECHNICAL_OWNER_MAPPING_REQUIRED')return 'The configured Japanese record owner does not match this Japanese account. Existing records are unchanged; owner mapping needs review.';
  if(code==='TECHNICAL_RECONCILIATION_REQUIRED')return 'A previous Japanese save needs reconciliation. Keep or export the retained sheet; it will not be sent again automatically.';
  if(code==='TECHNICAL_LOG_REVIEW_REQUIRED')return 'This daily-log destination needs review. Nothing was sent.';
  if(code&&code.startsWith('TECHNICAL_'))return 'Japanese access could not be verified. Sign in to the Japanese project, then retry. Your writing is retained.';
  return String(e.message||e);
}
window.jpVerifySession=async()=>{
  let scope;
  try{
    scope=await jpBeginRead();
    if(GH.ext&&!['hub','lex_import'].includes(GH.ext.src)&&!GH.ext.downloaded){
      if(GH.ext.technicalUid!==scope.lease.uid||GH.ext.hubOwner!==(SESSION&&SESSION.user&&SESSION.user.id))
        throw Object.assign(Error('Retained sheet ownership needs review'),{code:'TECHNICAL_OWNER_MAPPING_REQUIRED'});
      await jpAssert(scope);
      GH.technicalHeld=false;
    }
    await jpAssert(scope);
    JPS.err=null;renderGhost();
  }catch(e){if(scope)jpAccessFailed(e,scope.version);JPS.err=jpErrorText(e);renderGhost();}
  finally{if(scope)scope.access.release(scope.lease);}
};
const jpSetTab=t=>{ JPS.tab=t; JPS.err=null; JPS.book=null; JPS.level=null; renderGhost(); window.jpLoadTab(); };
window.jpSetTab=jpSetTab;

async function jpLoadTabFor(scope){
  if(!jpReady()){ JPS.err=null; JPS.conn=true; renderGhost(); return; }
  JPS.busy=true;
  try{
    if(JPS.tab==='goi' && !JPS.levels){
      const out=[];
      for(const lv of ['N1','N2','N3','N4','N5']){
        const {total}=await jpRead(scope,`japanese_unified_words?jlpt_level=eq.${lv}&select=id&limit=1`, true);
        if(total) out.push({level:lv, total});
      }
      JPS.levels=out;
    }
    if(JPS.tab==='kanji' && !JPS.books){
      const {rows}=await jpRead(scope,'japanese_unified_word_books?select=book_code,book_name,chapter&limit=20000');
      const m={};
      for(const r of rows){ const k=r.book_code||r.book_name; if(!k) continue; (m[k]=m[k]||{code:r.book_code, name:r.book_name||r.book_code, words:0, ch:new Set()}); m[k].words++; if(r.chapter!=null) m[k].ch.add(String(r.chapter)); }
      JPS.books=Object.values(m).map(b=>({...b, chapters:[...b.ch].sort((a,b)=>(parseFloat(a)||0)-(parseFloat(b)||0))})).sort((a,b)=>b.words-a.words);
    }
    if(JPS.tab==='self' && !JPS.topics){
      const {rows}=await jpRead(scope,'japanese_self_study_topics?select=id,topic_name,word_count,topic_color&order=topic_name&limit=200');
      JPS.topics=rows;
    }
    JPS.err=null;
  }catch(e){ JPS.err=jpErrorText(e); }
  JPS.busy=false; renderGhost();
  await jpDueCountFor(scope); if(GH_PANEL)renderGhost();
}

async function jpStartSequenceFor(scope){
  JPS.busy=true; JPS.err=null; renderGhost();
  const today=ghDay();
  try{
    const {rows:due}=await jpRead(scope,`japanese_user_reviews?${jpUserQ()}next_review=lte.${today}&select=kanji,direction,next_review&order=next_review.asc&limit=${JPS.n*2}`);
    const force={}; const seenK=[];
    for(const d of due){ if(!force[d.kanji]){ const dd=d.direction||'read'; if(dd==='write'&&!jpWritable(d.kanji)) continue; force[d.kanji]=dd; seenK.push(d.kanji); } }  // earliest due direction wins; a kanji once
    const dueK=seenK.slice(0,JPS.n);
    let words=[];
    if(dueK.length){
      const inList='('+dueK.map(k=>'"'+String(k).replace(/"/g,'')+'"').join(',')+')';
      const {rows}=await jpRead(scope,`japanese_unified_words?kanji=in.${encodeURIComponent(inList)}&select=id,kanji,hiragana,meaning_en&limit=${JPS.n}`);
      const pos=new Map(dueK.map((k,i)=>[k,i]));
      words=rows.sort((a,b)=>(pos.has(a.kanji)?pos.get(a.kanji):999)-(pos.has(b.kanji)?pos.get(b.kanji):999));
    }
    const room=Math.min(JPS.n-words.length, JPS.newRate);
    if(room>0){
      const {rows:seen}=await jpRead(scope,'japanese_user_reviews?'+jpUserQ()+'select=kanji&limit=20000');
      const known=new Set(seen.map(r=>r.kanji));
      const {total}=await jpRead(scope,'japanese_unified_words?select=id&limit=1', true);
      const off=Math.floor(Math.random()*Math.max(1,total-room*10));
      const {rows}=await jpRead(scope,`japanese_unified_words?select=id,kanji,hiragana,meaning_en&order=id&offset=${off}&limit=${room*10}`);
      words=words.concat(rows.filter(r=>!known.has(r.kanji)&&r.kanji&&r.hiragana).slice(0,room));
    }
    if(!words.length) throw new Error('Nothing due and no new words found — all caught up.');
    await jpSetItemsFor(scope,words, 'Sequence · '+dueK.length+' due'+(words.length>dueK.length?' + '+(words.length-dueK.length)+' new':''), true, force);
  }catch(e){ JPS.err=jpErrorText(e); JPS.busy=false; renderGhost(); }
};
async function jpDueCountFor(scope){
  const today=ghDay();
  try{
    const {total}=await jpRead(scope,`japanese_user_reviews?${jpUserQ()}next_review=lte.${today}&select=kanji&limit=1`, true);
    JPS.dueCount=total;   // counts directions: a kanji due both ways counts twice
    const {rows}=await jpRead(scope,'japanese_user_reviews?'+jpUserQ()+'select=last_review,history&order=last_review.desc&limit=600');
    // last_review is overwritten on every save, so a day whose words were all re-reviewed later would vanish;
    // history[].d keeps every attempt date, so the streak is counted from that
    const days=new Set();
    for(const r of rows){ if(r.last_review) days.add(String(r.last_review).slice(0,10)); for(const h of (Array.isArray(r.history)?r.history:[])) if(h&&h.d) days.add(String(h.d).slice(0,10)); }
    let st=0, d=new Date();
    if(!days.has(ghDay(d))) d.setDate(d.getDate()-1);
    while(days.has(ghDay(d))){ st++; d.setDate(d.getDate()-1); }
    JPS.streak=st;
  }catch(e){if(e&&e.code)throw e;}
}

function jpChip(label, sub, on, click){
  return `<button class="card" onclick="${click}" style="text-align:left;padding:12px 14px;border:1px solid ${on?'#c0392b':'var(--line)'};cursor:pointer;background:#fff">
    <div style="font-weight:600;font-size:14px">${esc(label)}</div><div style="font-size:12px;color:var(--mute)">${esc(sub)}</div></button>`;
}
window.jpConnSave=()=>{
  const u=$('jp-url').value.trim().replace(/\/$/,''), k=$('jp-key').value.trim();
  if(u!=='https://ulgrfumbwjovbjzjiems.supabase.co'){JPS.err='Only the Japanese project connection is supported here.';renderGhost();return;}
  jpInvalidated();
  if(u) { JP.url=u; ghCfgField('url',u); }
  if(k) { JP.key=k; ghCfgField('key',k); }
  ghCfgField('log', $('jp-log').value.trim()); ghCfgField('user', $('jp-user').value.trim()); ghCfgField('type', $('jp-type').value.trim()||'ghost');
  JPS.levels=JPS.books=JPS.topics=null; JPS.conn=false; window.jpLoadTab();
};
window.jpConnToggle=()=>{ JPS.conn=!JPS.conn; renderGhost(); };
function jpConnHtml(){
  const c=ghCfg();
  if(!JPS.conn) return `<div style="margin-top:12px"><button class="btn sm ghost" onclick="jpConnToggle()">Connection settings</button></div>`;
  return `<div style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px">
    <div class="formrow" style="margin-top:0">
      <div style="flex:1;min-width:230px"><label>Project URL</label><input id="jp-url" style="width:100%" value="${esc(JP.url||c.url||'')}"></div>
      <div style="flex:1;min-width:230px"><label>Anon key</label><input id="jp-key" style="width:100%" placeholder="eyJhbGciOi…" value="${esc(jpKey())}"></div>
    </div>
    <div class="formrow">
      <div><label>Also log to (optional)</label><input id="jp-log" value="${esc(c.log||'')}" placeholder="leave blank" style="width:220px"></div>
      <div><label>user_id</label><input id="jp-user" placeholder="${esc(ghWho())} (your login)" value="${esc(c.user||'')}" style="width:190px"></div>
      <div><label>test_type</label><input id="jp-type" value="${esc(c.type||'ghost')}" style="width:110px"></div>
      <button class="btn sm" onclick="jpConnSave()">Save &amp; reload</button>
    </div></div>`;
}
window.jpPanelHtml=function(){
  if(!GH_PANEL) return '';
  const tabs=[['goi','Goi · JLPT'],['kanji','Kanji books'],['self','Self study']].map(([k,l])=>`<button class="pill-t ${JPS.tab===k?'on':''}" onclick="jpSetTab('${k}')">${l}</button>`).join('');
  const pickRow=JPS.tab==='goi';
  let body='';
  const errHtml = JPS.err?`<p class="msg err" style="margin-top:12px">${esc(JPS.err)}</p>`:'';
  if(!jpReady()) body=`<p class="msg err" style="margin-top:12px">Japanese connection is unavailable. Review Connection settings before trying again.</p>`;
  else if(JPS.busy) body=`<p style="color:var(--mute);margin-top:12px">Loading…</p>`;
  else if(JPS.tab==='goi') body = JPS.level ? `<button class="btn sm ghost" style="margin:12px 0" onclick="JPS.level=null;renderGhost()">← Levels</button>
      <button class="btn sm" style="margin:12px 0 12px 8px" onclick="jpStartLevel('${esc(JPS.level)}')">Whole ${esc(JPS.level)} · ranked</button>
      <div class="jp-grid">${(JPS.days||[]).map(d=>{ const lb=d.week_day_label||('Week '+d.week+' Day '+d.day);
        return jpDayChip(lb, d.word_count||0, (JPS.done&&JPS.done[lb])||{r:0,w:0}); }).join('')||'<p style="color:var(--mute)">No lesson breakdown for this level.</p>'}</div>`
    : (JPS.levels ? `<div class="jp-grid">${JPS.levels.map(l=>jpChip('JLPT '+l.level, l.total.toLocaleString()+' words', false, `jpOpenLevel('${l.level}')`)).join('')}</div>` : '');
  else if(JPS.tab==='kanji') body = JPS.books ? (JPS.book
      ? `<button class="btn sm ghost" style="margin:12px 0" onclick="JPS.book=null;renderGhost()">← Books</button>
         <div class="jp-grid">${(JPS.books.find(b=>b.code===JPS.book)||{chapters:[]}).chapters.map(c=>jpChip('Chapter '+c, '', false, `jpStartChapter('${esc(JPS.book)}','${esc(c)}')`)).join('')}</div>`
      : `<div class="jp-grid">${JPS.books.map(b=>jpChip(b.name, b.words.toLocaleString()+' words · '+b.chapters.length+' chapters', false, `JPS.book='${esc(b.code)}';renderGhost()`)).join('')}</div>`) : '';
  else body = JPS.topics ? `<div class="jp-grid">${JPS.topics.map(t=>jpChip(t.topic_name, (t.word_count||0)+' words', false, `jpStartTopic('${esc(t.id)}','${esc(t.topic_name)}')`)).join('')}</div>` : '';
  return `<div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:2px">Japanese database</h3>
    <p><a class="btn sm ghost" href="technical-signin.html" target="_blank" rel="noopener">Sign in to Japanese</a> <button class="btn sm ghost" onclick="jpVerifySession()">Verify Japanese session</button></p>
    <p style="color:var(--mute);font-size:13px;margin:0 0 12px">Same collections as your study app. Pick a set — it loads straight into the ghost sheet, and results update <span class="mono">japanese_user_reviews</span> (counts + last 20 attempts).</p>
    <div class="pillbar">${tabs}<span style="margin-left:auto;font-size:12px;color:var(--mute)">Words per test <input type="number" min="5" max="60" value="${JPS.n}" onchange="JPS.n=parseInt(this.value)||20" style="width:70px"></span></div>
    <div class="pillbar" style="margin-top:8px"><span style="font-size:11px;letter-spacing:1px;color:var(--mute);text-transform:uppercase;align-self:center;margin-right:4px">Direction</span>${JP_DIRS.map(([k,l])=>`<button class="pill-t ${JPS.dir===k?'on':''}" onclick="JPS.dir='${k}';renderGhost()">${l}</button>`).join('')}</div>
    <div style="margin-top:14px;padding:14px;border:1px solid #c0392b;border-radius:8px;background:#fdf6f4">
      <div class="pillbar" style="margin:0;align-items:center"><b style="font-size:14px">Sequence mode</b>
      <span style="font-size:12px;color:var(--mute)">${JPS.dueCount==null?'':(JPS.dueCount+' due today')}${JPS.streak?' · 🔥 '+JPS.streak+'-day streak':''}</span>
      <button class="btn sm" style="margin-left:auto" onclick="jpStartSequence()">Start today’s ${JPS.n}</button></div>
      <p style="color:var(--mute);font-size:12.5px;margin:10px 0 0">Due words first (most overdue first), topped up with up to ${JPS.newRate} new ones. Ladder 1·2·4·8·16·30·60·120 days — a ✗ resets the word and it returns 5 items later in the same test.
      <span style="margin-left:6px">New per session <input type="number" min="0" max="20" value="${JPS.newRate}" onchange="JPS.newRate=parseInt(this.value)||0" style="width:60px"></span></p>
    </div>
    <div style="margin-top:14px;padding:14px;border:1px solid var(--line);border-radius:8px;background:#fbfaf6">
      <div class="pillbar" style="margin:0"><span style="font-size:11px;letter-spacing:1px;color:var(--mute);text-transform:uppercase;align-self:center;margin-right:4px">Smart set</span>${JP_MODES.map(([k,l])=>`<button class="pill-t ${JPS.mode===k?'on':''}" onclick="JPS.mode='${k}';renderGhost()">${l}</button>`).join('')}
      <button class="btn sm" style="margin-left:auto" onclick="jpStartSmart()">Start · ${JPS.n} words</button></div>
      <p style="color:var(--mute);font-size:12.5px;margin:10px 0 0">Pulls across your whole vocabulary — no chapter needed. Or browse a specific set below (the same ranking is applied inside it).</p>
    </div>
    ${errHtml}${body}${jpConnHtml()}</div>`;
};
async function jpWordsFor(scope,path, label, order){
  GH.seq=false; JPS.busy=true; renderGhost();
  try{
    let {rows}=await jpRead(scope,path);
    if(order&&order.length){ const pos=new Map(order.map((id,i)=>[String(id),i])); rows=rows.slice().sort((a,b)=>(pos.has(String(a.id))?pos.get(String(a.id)):1e9)-(pos.has(String(b.id))?pos.get(String(b.id)):1e9)); }
    const usable=jpUniq(rows.filter(r=>r.kanji&&r.hiragana));
    const items=jpItems(usable, await jpDirectionsFor(scope,usable.map(r=>r.kanji)));
    if(!items.length) throw new Error('No words with both kanji and reading in that set.');
    await jpPublishSheet(scope,label,items);
  }catch(e){ JPS.err=jpErrorText(e); }
  JPS.busy=false; renderGhost();
}
async function jpStartLevelFor(scope,lv){
  JPS.busy=true; renderGhost();
  try{
    if(JPS.mode==='random'){
      const off=Math.floor(Math.random()*Math.max(1,((JPS.levels.find(x=>x.level===lv)||{}).total||JPS.n)-JPS.n));
      await jpWordsFor(scope,`japanese_unified_words?jlpt_level=eq.${lv}&select=id,kanji,hiragana,meaning_en&order=id&offset=${off}&limit=${JPS.n}`, 'JLPT '+lv+' · random');
      return;
    }
    const ids=await jpRankedFor(scope,lv);
    if(!ids.length) throw new Error(JPS.mode==='due'?'Nothing is due for review in '+lv+' yet.':JPS.mode==='new'?'Every '+lv+' word has been tested — try Weak first.':'No rated words in '+lv+' yet — try Random.');
    await jpWordsFor(scope,`japanese_unified_words?id=in.(${ids.join(',')})&select=id,kanji,hiragana,meaning_en&limit=${JPS.n}`, 'JLPT '+lv+' · '+(JP_MODES.find(m=>m[0]===JPS.mode)||[])[1], ids);
  }catch(e){ JPS.err=jpErrorText(e); JPS.busy=false; renderGhost(); }
};
/* uses your existing ratings: japanese_unified_user_progress (marking, next_review_date, times_wrong) */
async function jpRankedFor(scope,lv){
  const who=ghCfg().user||ghWho();
  const {rows:lvw}=await jpRead(scope,`japanese_unified_words?jlpt_level=eq.${lv}&select=id&limit=20000`);
  const pool=new Set(lvw.map(r=>r.id));
  const {rows:prog}=await jpRead(scope,`japanese_unified_user_progress?${jpUserFilter()}select=word_id,marking,next_review_date,times_wrong,times_correct&limit=20000`);
  const seen=new Map(prog.filter(p=>pool.has(p.word_id)).map(p=>[p.word_id,p]));
  if(JPS.mode==='new') return [...pool].filter(id=>!seen.has(id)).slice(0,JPS.n);
  const today=ghDay();
  let list=[...seen.values()];
  if(JPS.mode==='due') list=list.filter(p=>!p.next_review_date||p.next_review_date<=today);
  const rank=p=>jpRank(p);
  list.sort((a,b)=>rank(a)-rank(b) || (b.times_wrong||0)-(a.times_wrong||0) || String(a.next_review_date||'').localeCompare(String(b.next_review_date||'')));
  return list.slice(0,JPS.n).map(p=>p.word_id);
}
async function jpStartChapterFor(scope,book,ch){
  JPS.busy=true; renderGhost();
  try{
    const {rows}=await jpRead(scope,`japanese_unified_word_books?book_code=eq.${encodeURIComponent(book)}&chapter=eq.${encodeURIComponent(ch)}&select=word_id&limit=2000`);
    const ids=rows.map(r=>r.word_id).filter(Boolean);
    if(!ids.length) throw new Error('No words in that chapter.');
    const bk=(JPS.books.find(b=>b.code===book)||{}).name||book;
    const ordered=await jpRankIdsFor(scope,ids);
    await jpWordsFor(scope,`japanese_unified_words?id=in.(${ordered.join(',')})&select=id,kanji,hiragana,meaning_en&limit=${JPS.n}`, bk+' · Ch '+ch, ordered);
  }catch(e){ JPS.err=jpErrorText(e); JPS.busy=false; renderGhost(); }
};
/* order an explicit id list by the same rating rules (used by chapters) */
async function jpRankIdsFor(scope,ids){
  if(JPS.mode==='random') return ids.slice(0,JPS.n);
  try{
    const who=ghCfg().user||ghWho();
    const {rows:prog}=await jpRead(scope,`japanese_unified_user_progress?${jpUserFilter()}word_id=in.(${ids.join(',')})&select=word_id,marking,next_review_date,times_wrong,times_correct&limit=5000`);
    const seen=new Map(prog.map(p=>[p.word_id,p]));
    if(JPS.mode==='new'){ const fresh=ids.filter(i=>!seen.has(i)); return (fresh.length?fresh:ids).slice(0,JPS.n); }
    const today=ghDay();
    const sorted=[...ids].sort((a,b)=>{ const pa=seen.get(a),pb=seen.get(b);
      const s=p=>{ if(!p) return JPS.mode==='due'?9:5; if(JPS.mode==='due'&&p.next_review_date&&p.next_review_date>today) return 9; return jpRank(p); };
      return s(pa)-s(pb) || ((pb&&pb.times_wrong)||0)-((pa&&pa.times_wrong)||0); });
    return sorted.slice(0,JPS.n);
  }catch(e){ if(e&&e.code)throw e; return ids.slice(0,JPS.n); }
}
function jpRank(p){ const m=String(p.marking==null?'':p.marking).toLowerCase();
  if(/1|wrong|again|hard|x|✕/.test(m)) return 0;
  if(/2|unsure|maybe|\?/.test(m)) return 1;
  if(/3|ok|good/.test(m)) return 2;
  if(/4|easy/.test(m)) return 3;
  if(/5|known|perfect/.test(m)) return 4;
  return (p.times_wrong||0)>(p.times_correct||0)?0:2; }
function jpUniq(rows){ jpNoteMeanings(rows); const s=new Set(); return rows.filter(r=>!s.has(r.kanji)&&s.add(r.kanji)); }
async function jpSetItemsFor(scope,rows, label, seq, force){
  if(GH.savePrepared&&!GH.locked)throw new Error('Finish retrying the interrupted Ghost Test save before opening another set.');
  GH.seq=!!seq;
  const usable=jpUniq(rows.filter(r=>r.kanji&&r.hiragana));
  if(!usable.length) throw new Error('No words with both kanji and reading in that set.');
  const items=jpItems(usable, await jpDirectionsFor(scope,usable.map(r=>r.kanji), force));
  await jpPublishSheet(scope,label,items,!!seq);
}
/* 読 N · 書 M of total — two bars, complete only when both reach total */
function jpDayChip(label, total, done){
  const d=(done&&typeof done==='object')?done:{r:done||0,w:0};
  const wt=(d.wt==null?total:d.wt);   // katakana / kana-only words have nothing to write
  const r=Math.min(d.r||0,total), w=Math.min(d.w||0,wt), full=total&&r>=total&&w>=wt;
  const pr=total?Math.round(100*r/total):0, pw=wt?Math.round(100*w/wt):100;
  return `<button class="card" onclick="jpStartDay('${esc(JPS.level)}','${esc(label)}')" style="text-align:left;padding:12px 14px;border:1px solid ${full?'#2e8b46':'var(--line)'};cursor:pointer;background:#fff">
    <div style="font-weight:600;font-size:14px">${esc(label)}</div>
    <div style="font-size:12px;margin-top:2px"><span style="color:#2e8b46;font-weight:600">読 ${r}</span><span style="color:var(--mute)">/${total}</span> <span style="color:var(--mute)">·</span> <span style="color:#a8281f;font-weight:600">書 ${w}</span><span style="color:var(--mute)">/${wt}</span>${wt<total?`<span style="color:var(--mute)" title="${total-wt} kana-only word${total-wt>1?'s':''} — nothing to write"> ·  かな${total-wt}</span>`:''}</div>
    <div class="meter" style="margin-top:8px;height:3px"><i style="width:${pr}%;background:#2e8b46"></i></div>
    <div class="meter" style="margin-top:3px;height:3px"><i style="width:${pw}%;background:#a8281f"></i></div></button>`;
}
async function jpOpenLevelFor(scope,lv){
  JPS.level=lv; JPS.days=null; JPS.busy=true; JPS.err=null; renderGhost();
  try{
    const {rows}=await jpRead(scope,`japanese_v_words_per_day?level=eq.${encodeURIComponent(lv)}&select=level,week,day,week_day_label,word_count&order=week.asc,day.asc&limit=2000`);
    JPS.days=rows;
    await jpCoverageFor(scope,lv);
  }catch(e){
    if(e&&e.code)throw e;
    try{ const {rows}=await jpRead(scope,`japanese_vocabulary?level=eq.${encodeURIComponent(lv)}&select=schedule_id&limit=5000`);
      const m={}; for(const r of rows){ const k=r.schedule_id; if(k!=null) m[k]=(m[k]||0)+1; }
      JPS.days=Object.keys(m).sort((a,b)=>a-b).map(k=>({week_day_label:'Lesson '+k, word_count:m[k]}));
    }catch(e2){ JPS.err='Could not load '+lv+' lessons: '+(e.message||e); }
  }
  JPS.busy=false; renderGhost();
};
/* Coverage per lesson, per direction. An *attempt* counts — a row exists in
   japanese_user_reviews whether the answer was right or wrong — so the counts
   never drop when you get one wrong. A lesson is complete only when every
   word has been attempted both ways. */
async function jpCoverageFor(scope,lv){
  JPS.done={}; JPS.seen=null; JPS.seenW=null;
  try{
    const {rows:all}=await jpRead(scope,`japanese_v_vocabulary_full?level=eq.${encodeURIComponent(lv)}&select=week_day_label,kanji&limit=20000`);
    const words={};
    for(const r of all){ (words[r.week_day_label]=words[r.week_day_label]||[]).push(r.kanji); }
    const {rows:log}=await jpRead(scope,'japanese_user_reviews?'+jpUserQ()+'select=kanji,direction&limit=20000');
    const seen=new Set(), seenW=new Set();
    for(const r of log){ ((r.direction||'read')==='write'?seenW:seen).add(r.kanji); }
    for(const k of Object.keys(words)){
      const ws=words[k];
      const wr=ws.filter(jpWritable);
      JPS.done[k]={r:ws.filter(w=>seen.has(w)).length, w:wr.filter(w=>seenW.has(w)).length, wt:wr.length};
    }
    JPS.seen=seen; JPS.seenW=seenW;
  }catch(e){ JPS.done=null; }
}
async function jpStartDayFor(scope,lv,label){
  JPS.busy=true; JPS.err=null; renderGhost();
  const q=`japanese_v_vocabulary_full?level=eq.${encodeURIComponent(lv)}&week_day_label=eq.${encodeURIComponent(label)}&select=id,kanji,hiragana,meaning_en&limit=500`;
  try{
    const {rows}=await jpRead(scope,q);
    const ids=rows.map(r=>r.id).filter(v=>v!=null);
    /* prefer the direction not yet attempted: never-read words come up as read,
       read-but-never-written words come up as write. */
    const gap=[], force={};
    if(JPS.seen) for(const r of rows){ if(!r.kanji) continue;
      if(!JPS.seen.has(r.kanji)){ gap.push(r); force[r.kanji]='read'; }
      else if(JPS.seenW&&!JPS.seenW.has(r.kanji)&&jpWritable(r.kanji)){ gap.push(r); force[r.kanji]='write'; } }
    if(gap.length&&gap.length<rows.length*2){
      const take=gap.slice(0,JPS.n);
      await jpSetItemsFor(scope,take, lv+' · '+label+' · '+gap.length+' left', false, force);
      return;
    }
    const ordered=ids.length?await jpRankIdsFor(scope,ids):[];
    const pick=new Set(ordered.map(String));
    const chosen=(ordered.length?rows.filter(r=>pick.has(String(r.id))).sort((a,b)=>ordered.indexOf(a.id)-ordered.indexOf(b.id)):rows).slice(0,JPS.n);
    await jpSetItemsFor(scope,chosen, lv+' · '+label);
  }
  catch(e){ JPS.err=jpErrorText(e); JPS.busy=false; renderGhost(); }
};
async function jpStartSmartFor(scope){
  JPS.busy=true; JPS.err=null; renderGhost();
  const today=ghDay();
  try{
    let ids=[];
    if(JPS.mode==='random'){
      const {total}=await jpRead(scope,'japanese_unified_words?select=id&limit=1', true);
      const off=Math.floor(Math.random()*Math.max(1,total-JPS.n));
      await jpWordsFor(scope,`japanese_unified_words?select=id,kanji,hiragana,meaning_en&order=id&offset=${off}&limit=${JPS.n}`, 'Random · all levels');
      return;
    }
    if(JPS.mode==='due'){
      const {rows}=await jpRead(scope,`japanese_unified_user_progress?${jpUserFilter()}next_review_date=lte.${today}&select=word_id,next_review_date&order=next_review_date.asc&limit=${JPS.n}`);
      ids=rows.map(r=>r.word_id);
      if(!ids.length) throw new Error('Nothing is due for review today.');
    } else if(JPS.mode==='weak'){
      const {rows}=await jpRead(scope,`japanese_unified_user_progress?${jpUserFilter()}select=word_id,marking,next_review_date,times_wrong,times_correct&limit=5000`);
      if(!rows.length) throw new Error('No ratings found yet — try “Not yet tested” or Random.');
      rows.sort((a,b)=>jpRank(a)-jpRank(b) || (b.times_wrong||0)-(a.times_wrong||0));
      ids=rows.slice(0,JPS.n).map(r=>r.word_id);
    } else {
      const {rows:prog}=await jpRead(scope,`japanese_unified_user_progress?${jpUserFilter()}select=word_id&limit=20000`);
      const seen=new Set(prog.map(p=>p.word_id));
      const {total}=await jpRead(scope,'japanese_unified_words?select=id&limit=1', true);
      const off=Math.floor(Math.random()*Math.max(1,total-JPS.n*8));
      const {rows}=await jpRead(scope,`japanese_unified_words?select=id,kanji,hiragana,meaning_en&order=id&offset=${off}&limit=${JPS.n*8}`);
      const fresh=jpUniq(rows.filter(r=>!seen.has(r.id)&&r.kanji&&r.hiragana)).slice(0,JPS.n);
      if(!fresh.length) throw new Error('No untested words in that slice — try again.');
      const items=jpItems(fresh, await jpDirectionsFor(scope,fresh.map(r=>r.kanji)));
      await jpPublishSheet(scope,'Not yet tested · all levels',items); return;
    }
    await jpWordsFor(scope,`japanese_unified_words?id=in.(${ids.join(',')})&select=id,kanji,hiragana,meaning_en&limit=${JPS.n}`, (JP_MODES.find(m=>m[0]===JPS.mode)||[])[1]+' · all levels', ids);
  }catch(e){ JPS.err=jpErrorText(e); JPS.busy=false; renderGhost(); }
};
function jpStartTopicFor(scope,id,name){return jpWordsFor(scope,`japanese_self_study_words?topic_id=eq.${encodeURIComponent(id)}&select=id,kanji,hiragana,meaning_en&limit=${JPS.n}`, name);}

// Public UI actions acquire one verified lease for the whole read workflow.
for(const [name,fn] of Object.entries({jpLoadTab:jpLoadTabFor,jpStartSequence:jpStartSequenceFor,
  jpStartLevel:jpStartLevelFor,jpStartChapter:jpStartChapterFor,jpOpenLevel:jpOpenLevelFor,
  jpStartDay:jpStartDayFor,jpStartSmart:jpStartSmartFor,jpStartTopic:jpStartTopicFor}))
  window[name]=(...args)=>jpRunRead(fn,args);
