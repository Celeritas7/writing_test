import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as module from '../js/technical-access.mjs';
const ghost=fs.readFileSync(new URL('../js/ghost_test.js',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../js/japanese_source.js',import.meta.url),'utf8');
const A='10000000-0000-0000-0000-000000000001',B='10000000-0000-0000-0000-000000000002';
const HUB='20000000-0000-0000-0000-000000000001';
const user=id=>({id,email_confirmed_at:'2026-01-01',is_anonymous:false});
const session=id=>({user:user(id),access_token:'fixture-user-'+id});
function fixture(){
  let current=session(A),callback,verified=A,reply,verificationError=false;
  const calls=[],drafts=[],queued=[],messages=[],records=new Map();
  const config=new Map([['wt_jp_source',JSON.stringify({user:A,log:'japanese_daily_test_log'})]]);
  const node={classList:{add(){},remove(){}},innerHTML:'',textContent:''};
  const env={console,URL,Blob,Date,JSON,Map,Set,Object,Response,Headers,atob,encodeURIComponent,
    setTimeout,clearTimeout,clearInterval,addEventListener(){},navigator:{onLine:true},
    localStorage:{getItem:k=>config.get(k)||null,setItem:(k,v)=>config.set(k,v)},
    location:{hash:'#ghost'},document:{body:node,querySelector:()=>node,getElementById:()=>node},
    SESSION:{user:{id:HUB,email:'fixture@example.test'}},DEMO:false,SUBJECTS:[],TOPICS:[],PROBLEMS:[],ATTEMPTS:[],
    idb:{set:async(k,v)=>{const copy=structuredClone(v);drafts.push([k,copy]);records.set(k,copy);},get:async k=>records.get(k)||null},
    crypto:{randomUUID:()=> '30000000-0000-0000-0000-000000000001'},
    $:()=>node,esc:String,toast:m=>messages.push(m),ask:async()=>true,
    WTOffline:{shouldQueue:()=>false,queue:async r=>queued.push(structuredClone(r))},
    structuredClone
  };
  env.window=env;const context=vm.createContext(env);
  vm.runInContext(ghost+'\n'+source,context);
  vm.runInContext(`renderGhost=()=>{};ghShowEnding=()=>{};ghDrawer=()=>{};ghEnding=()=>({kind:'fixture'});
    GH.ext={src:'jp',technicalUid:'${A}',hubOwner:'${HUB}',label:'fixture'};
    GH.items=[{id:'jp-1',topic_id:'jp',kanji:'犬',prompt:'いぬ',answer:'犬',rev:true}];
    GH.ext.items=GH.items;GH.marks={'jp-1':1};GH.strokes=[{p:[[0,0],[1,1]],w:1}];GH.time={'jp-1':6};
    ghDraftChecked=true;`,context);
  reply=async(url,opts)=>opts.method==='POST'?new Response(null,{status:204}):new Response('[]');
  const api=module.createWritingTechnical({url:module.TECHNICAL_ORIGIN,key:'sb_publishable_fixture',
    createClient:(origin,key,options)=>({auth:{
      getSession:async()=>({data:{session:current}}),
      getUser:async()=>verificationError?{error:Error('fixture verification denied')}:{data:{user:user(verified)}},
      onAuthStateChange:f=>{callback=f;return {data:{subscription:{unsubscribe(){}}}};}
    }}),
    fetchImpl:async(url,opts)=>{calls.push([url,opts]);return reply(url,opts);},
    onInvalidate:()=>context.jpInvalidated()
  });
  context.fixtureModule=module;context.fixtureApi=api;
  vm.runInContext('jpAccess=async()=>({module:fixtureModule,access:fixtureApi});',context);
  return {context,api,calls,drafts,queued,messages,config,records,
    run:code=>vm.runInContext(code,context),
    setReply:f=>{reply=f;},
    failVerification:()=>{verificationError=true;},
    event:(name,id)=>{current=id?session(id):null;verified=id;callback(name,current);}
  };
}
test('actual Ghost save sends reviews, markings and daily log under one verified lease',async()=>{
  const x=fixture();await x.run('ghSaveNow()');
  assert.equal(x.calls.length,5);
  assert.ok(x.calls.every(([url,o])=>url.startsWith(module.TECHNICAL_ORIGIN+'/rest/v1/')&&
    o.headers.Authorization==='Bearer fixture-user-'+A));
  assert.deepEqual(x.calls.filter(([,o])=>o.method==='POST').map(([url])=>new URL(url).pathname.split('/').pop()),
    ['japanese_user_reviews','japanese_user_markings','japanese_daily_test_log']);
  const review=JSON.parse(x.calls[1][1].body)[0];
  assert.equal(review.user_id,A);assert.equal(review.history[0].sid,x.run('GH.sessionId'));
  assert.equal(x.run('GH.technicalReceipt.state'),'complete');
  assert.equal(x.run('GH.locked'),true);
  assert.ok(x.drafts.some(([,d])=>d?.technicalReceipt?.state==='dispatched'));
});
test('lost write acknowledgement retains original IDs/ink and refuses another dispatch',async()=>{
  const x=fixture();x.setReply(async(_url,o)=>{if(o.method==='POST')throw Error('lost response');return new Response('[]');});
  await x.run('ghSaveNow()');
  const ids=x.run('JSON.stringify(GH.attemptIds)'),sid=x.run('GH.sessionId');
  assert.equal(x.run('GH.technicalReceipt.state'),'dispatched');
  assert.equal(x.run('GH.strokes.length'),1);assert.equal(x.run('GH.savePrepared'),true);
  assert.equal(x.queued.length,1);assert.equal(x.queued[0].technicalReceipt.sessionId,sid);
  const n=x.calls.length;await x.run('ghSaveNow()');
  assert.equal(x.calls.length,n);assert.equal(x.run('JSON.stringify(GH.attemptIds)'),ids);
});
test('a later failure holds an acknowledged earlier write instead of replaying or claiming saved',async()=>{
  const x=fixture();x.setReply(async(url,o)=>{
    if(url.includes('japanese_user_markings'))return new Response(null,{status:403});
    return o.method==='POST'?new Response(null,{status:204}):new Response('[]');
  });
  await x.run('ghSaveNow()');
  assert.equal(x.run('GH.technicalReceipt.state'),'acknowledged');
  assert.equal(x.run('GH.locked'),undefined);assert.equal(x.run('GH.savePrepared'),true);
  const n=x.calls.length;await x.run('ghSaveNow()');assert.equal(x.calls.length,n);
});
test('account switch during review read prevents all write dispatch and hides private sheet',async()=>{
  const x=fixture();x.setReply(async()=>{x.event('SIGNED_IN',B);return new Response('[]');});
  await x.run('ghSaveNow()');
  assert.equal(x.calls.length,1);assert.equal(x.calls[0][1].method,'GET');
  assert.equal(x.run('GH.technicalHeld'),true);assert.equal(x.run('GH.strokes.length'),1);
  assert.equal(x.run('JPS.levels'),null);assert.equal(x.run('jpCurrentUid()'),null);
});
test('owner mismatch and unreviewed log destination stop before any data API call',async()=>{
  for(const kind of ['owner','log']){
    const x=fixture();x.config.set('wt_jp_source',JSON.stringify({user:kind==='owner'?B:A,log:kind==='log'?'some_unreviewed_table':''}));
    await x.run('ghSaveNow()');assert.equal(x.calls.length,0);assert.equal(x.run('GH.strokes.length'),1);
  }
});
test('actual source level counts use one lease and exact count, without bare-key fallback',async()=>{
  const x=fixture();x.run('GH.strokes=[];GH.marks={};');
  x.setReply(async(url)=>new Response('[]',{headers:{'content-range':'0-0/3'}}));
  await x.context.jpLoadTab();
  assert.equal(x.run('JPS.levels.length'),5);
  assert.ok(x.calls.slice(0,5).every(([,o])=>o.headers.Prefer==='count=exact'));
});
test('delayed multistep source load cannot publish a sheet after token/account change',async()=>{
  const x=fixture();x.run('GH.strokes=[];GH.marks={};JPS.mode="random";');
  let n=0;x.setReply(async()=>{
    if(++n===1)return new Response('[{"id":1,"kanji":"犬","hiragana":"いぬ"}]');
    x.event('SIGNED_IN',B);return new Response('[]');
  });
  const previous=x.run('GH.ext');
  await x.context.jpStartTopic('topic','fixture words');
  assert.equal(x.run('GH.ext'),previous);assert.equal(x.run('GH.technicalHeld'),true);
});
test('private cached history is hidden without deleting other account records',()=>{
  const x=fixture();x.config.set('gh-sessions',JSON.stringify([
    {src:'jp',technicalUid:A,hubOwner:HUB,items:[]},{src:'jp',technicalUid:B,hubOwner:HUB,items:[]},{src:'jp',items:[]},{src:'hub',items:[]} ]));
  x.run(`JP_VERIFIED_UID='${A}';`);assert.equal(x.context.ghSessions().length,2);
  x.event('SIGNED_OUT',null);assert.equal(x.context.ghSessions().length,1);
  assert.equal(JSON.parse(x.config.get('gh-sessions')).length,4);
});
test('transport rejects other projects/raw endpoints and only permits declared methods',async()=>{
  assert.throws(()=>module.createWritingTechnical({url:'https://other.example',key:'sb_publishable_fixture'}));
  assert.throws(()=>module.splitPath('https://other.example/private'));
  const x=fixture(),lease=await x.api.begin();
  await assert.rejects(x.api.request(lease,'japanese_unified_words',{method:'POST',body:[]}));
  assert.equal(x.calls.length,0);
});
test('retained local packs remain cached; General_apps source and offline replay are unchanged',()=>{
  assert.doesNotMatch(ghost,/fetch\(/);assert.doesNotMatch(source,/Authorization:\s*'Bearer '\s*\+\s*(jpKey|key)/);
  assert.ok(source.includes("key: (typeof JP_ANON_KEY"));
  const sync=fs.readFileSync(new URL('../js/offline_sync.js',import.meta.url),'utf8');
  assert.ok(sync.includes('japanese'));
  const worker=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  assert.ok(worker.includes('technical-access.mjs')&&worker.includes('technical-verified-rest.mjs'));
  assert.doesNotMatch(worker,/caches\.delete/);
});

test('Hub account change during dispatched Technical write stays unconfirmed under original owner',async()=>{
  const x=fixture();x.setReply(async(_url,o)=>{
    if(o.method==='POST'){x.context.SESSION={user:{id:'other-hub'}};return new Response(null,{status:204});}
    return new Response('[]');
  });
  await x.run('ghSaveNow()');
  assert.equal(x.calls.filter(([,o])=>o.method==='POST').length,1);
  assert.equal(x.run('GH.technicalReceipt.state'),'dispatched');
  assert.equal(x.queued[0].owner,HUB);
  assert.equal(x.run('GH.strokes.length'),1);
  assert.equal(x.run('GH.savePrepared'),true);
});
test('new Hub sheet retains immutable unmapped Japanese evidence and reset cannot remove it',async()=>{
  const x=fixture(),legacy={ts:Date.now(),ext:{label:'legacy',items:[{id:'old'}]},
    strokes:[{p:[[1,2]]}],marks:{old:1},sessionId:'old-session',savePrepared:false};
  x.records.set('gh-draft',structuredClone(legacy));
  x.run('GH.ext={label:"legacy"};GH.savePrepared=false;ghFresh();GH.ext=null;GH.items=[{id:"hub"}];GH.marks={hub:1};');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(x.records.get('gh-draft'),legacy);
  await x.run('ghDraftPersist()');
  const index=x.records.get('gh-retained-japanese-index');
  assert.equal(index.length,1);assert.deepEqual(x.records.get(index[0]),legacy);
  assert.equal(x.records.get(index[0]).ext.hubOwner,undefined);
  assert.equal(x.records.get('gh-draft').marks.hub,1);
});
test('Technical draft persistence is bound to original owner despite later account and UI mutation',async()=>{
  const x=fixture();let release;
  const wait=new Promise(r=>{release=r;});let first=true;
  x.context.idb.set=async(k,v)=>{x.records.set(k,structuredClone(v));if(first){first=false;await wait;}};
  const saving=x.run('ghDraftPersist()');
  x.context.SESSION={user:{id:'later-hub'}};
  x.run('GH.ext={src:"jp",technicalUid:"later-technical",hubOwner:"later-hub"};GH.marks={later:3};');
  release();await saving;
  const key='gh-draft-technical-'+HUB+'-'+A;
  assert.equal(x.records.get(key).ext.hubOwner,HUB);
  assert.equal(x.records.get(key).marks['jp-1'],1);
  assert.equal(x.records.get('gh-last-technical-draft-'+HUB).key,key);
  assert.equal(x.records.has('gh-last-technical-draft-later-hub'),false);
});

test('failed server verification without an Auth event hides prior private state and retains original ink',async()=>{
  const x=fixture();await x.context.jpVerifySession();
  x.run('JPS.levels=[{level:"private"}];JPS.dueCount=4;JP_MEAN.private="retained only in cache";');
  await x.run('ghDraftPersist()');
  const key='gh-draft-technical-'+HUB+'-'+A,original=structuredClone(x.records.get(key));
  x.failVerification();await x.context.jpVerifySession();
  assert.equal(x.run('jpCurrentUid()'),null);assert.equal(x.run('GH.technicalHeld'),true);
  assert.equal(x.run('JPS.levels'),null);assert.equal(x.run('JPS.dueCount'),null);
  assert.equal(x.run('Object.keys(JP_MEAN).length'),0);assert.equal(x.run('GH.strokes.length'),1);
  assert.deepEqual(x.records.get(key),original);assert.equal(x.calls.length,0);
});

test('GET denial without an Auth event invalidates cached display even when a leaf loader catches it',async()=>{
  const x=fixture();await x.context.jpVerifySession();
  x.run('JPS.levels=[{level:"private"}];JPS.tab="self";JPS.streak=7;');
  await x.run('ghDraftPersist()');
  const key='gh-draft-technical-'+HUB+'-'+A,original=structuredClone(x.records.get(key));
  x.setReply(async()=>new Response(null,{status:403}));
  await x.context.jpLoadTab();
  assert.equal(x.calls.length,1);assert.equal(x.run('jpCurrentUid()'),null);
  assert.equal(x.run('GH.technicalHeld'),true);assert.equal(x.run('JPS.levels'),null);
  assert.equal(x.run('JPS.streak'),0);assert.equal(x.run('GH.strokes.length'),1);
  assert.deepEqual(x.records.get(key),original);
});

test('downloaded Japanese handwriting is scoped to its original Hub owner without requiring online Auth',async()=>{
  const x=fixture(),pack={id:HUB,label:'offline fixture',items:[{id:'jp-offline',prompt:'犬',answer:'いぬ'}]};
  x.context.WTOffline.japanese=async owner=>owner===HUB?structuredClone(pack):null;
  x.run('GH.strokes=[];GH.marks={};');
  await x.context.ghOpenOfflineJapanese();
  x.run('GH.items=GH.ext.items;GH.strokes=[{p:[[7,8]],w:1}];GH.marks={"jp-offline":1};');
  assert.equal(x.run('GH.ext.hubOwner'),HUB);assert.equal(x.run('ghJapaneseHeld()'),false);
  await x.run('ghDraftPersist()');
  const key='gh-draft-japanese-offline-'+HUB,original=structuredClone(x.records.get(key));
  x.context.SESSION={user:{id:'later-hub'}};
  assert.equal(x.run('ghJapaneseHeld()'),true);
  await assert.rejects(x.run('ghDraftPersist()'),/original Hub account/);
  x.run('GH.ext=null;GH.strokes=[];GH.marks={};ghDraftChecked=false;');
  assert.equal(await x.run('ghDraftRestore()'),false);
  assert.deepEqual(x.records.get(key),original);
  x.context.SESSION={user:{id:HUB}};x.run('ghDraftChecked=false;');
  assert.equal(await x.run('ghDraftRestore()'),true);
  assert.equal(x.run('GH.strokes[0].p[0][0]'),7);
  assert.equal(x.run('ghJapaneseHeld()'),false);assert.equal(x.calls.length,0);
});

test('unmapped old downloaded Japanese drafts stay retained and cannot be claimed by the next Hub account',async()=>{
  const x=fixture(),legacy={ts:Date.now(),ext:{src:'jp',downloaded:true,label:'old private sheet',items:[{id:'old'}]},
    strokes:[{p:[[9,10]]}],marks:{old:1},sessionId:'original-unmapped'};
  x.records.set('gh-draft',structuredClone(legacy));
  x.run('GH.ext=null;GH.strokes=[];GH.marks={};ghDraftChecked=false;');
  assert.equal(await x.run('ghDraftRestore()'),false);
  assert.equal(x.run('GH.ext'),null);
  assert.deepEqual(x.records.get('gh-draft'),legacy);
  const index=x.records.get('gh-retained-japanese-index');
  assert.equal(index.length,1);assert.deepEqual(x.records.get(index[0]),legacy);
  assert.equal(x.records.get(index[0]).ext.hubOwner,undefined);
});

test('Hub switch during downloaded pack read cannot publish or attribute a sheet to the later account',async()=>{
  const x=fixture(),before=x.run('GH.ext');
  x.context.WTOffline.japanese=async()=>{
    x.context.SESSION={user:{id:'later-hub'}};
    return {id:HUB,label:'original private pack',items:[{id:'old'}]};
  };
  await x.context.ghOpenOfflineJapanese();
  assert.equal(x.run('GH.ext'),before);assert.equal(x.run('GH.strokes.length'),1);
  assert.equal(x.run('GH.ext.hubOwner'),HUB);assert.equal(x.calls.length,0);
});

test('Hub switch during independent Technical verification cannot reattribute an existing sheet',async()=>{
  const x=fixture();
  x.context.fixtureApi={...x.api,begin:async()=>{
    const lease=await x.api.begin();x.context.SESSION={user:{id:'later-hub'}};return lease;
  }};
  await x.context.jpVerifySession();
  assert.equal(x.run('jpCurrentUid()'),null);assert.equal(x.run('GH.technicalHeld'),true);
  assert.equal(x.run('GH.ext.hubOwner'),HUB);assert.equal(x.run('GH.strokes.length'),1);
  assert.equal(x.calls.length,0);
});
