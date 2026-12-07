/* Production-only bootstrap. Public preview never reads or sends production data.
   Private configuration is provisioned separately; no secrets or diary data are embedded. */
(function(root){
"use strict";
const LIVE_HOST='tao.iron-roast.com';
const DAILY_ENDPOINT="https://script.google.com/macros/s/AKfycbyHguQWdWWyZ6LJYCeKpyg_84QGNPRZ9e33b_3lvI4AS4-bWUia7ZmaGUqWaDgGftc4/exec";
const LIVE_KEY='cara-tao-production-v1';
const OLD_KEY='piano-piano-diary-v2';
const PRIVATE_KEY='cara-tao-private-cloud-config-v1';
const isLive=(loc)=>loc.protocol==='https:'&&loc.hostname===LIVE_HOST;
const empty=()=>({app:'cara-tao-production',version:1,records:{},drafts:{},options:{food:[],pieces:[],rehab:[],people:[]},inputs:{},sync:{}});
const key=v=>v.trim().normalize('NFC').toLocaleLowerCase('it');
const validOptions=x=>x&&['food','rehab'].every(k=>Array.isArray(x.options?.[k])&&x.options[k].length<=1000&&x.options[k].every(v=>typeof v==='string'&&v.trim()&&v.length<=120));
function mergeVocabulary(state,x){
 if(!validOptions(x)||x.app!=='cara-tao-vocabulary'||x.version!==1)throw Error('Invalid vocabulary');
 let added=0;state.vocabCounts??={};
 for(const k of ['food','rehab']){
  const known=new Map(state.options[k].filter(v=>typeof v==='string').map(v=>[key(v),v]));
  const counts=new Map(Object.entries(state.vocabCounts[k]||{}));
  for(const raw of x.options[k]){
   const v=raw.trim();let canonical=known.get(key(v));
   if(!canonical){canonical=v;state.options[k].push(v);known.set(key(v),v);added++;}
   const n=x.counts?.[k]?.[raw];
   if(Number.isSafeInteger(n)&&n>0&&n<=100000)counts.set(canonical,Math.max(counts.get(canonical)||0,n));
  }
  state.vocabCounts[k]=Object.fromEntries(counts);
 }
 return added;
}
function bootstrap(storage,loc,migrate){
 if(!isLive(loc))return {live:false};
 try{
  const raw=storage.getItem(OLD_KEY),existing=storage.getItem(LIVE_KEY);
  let state=existing?JSON.parse(existing):empty();
  if(state.app!=='cara-tao-production'||!['records','drafts','options','inputs','sync'].every(k=>state[k]&&typeof state[k]==='object'&&!Array.isArray(state[k])))throw Error('Invalid destination');
  if(raw&&!state.legacyMigration?.complete){
   const result=migrate(JSON.parse(raw),existing?state:null,storage.getItem('piano-piano-lang-v2'));
   if(!result.state)throw Error('Conflicting dates');
   state=result.state;
  }
  let cfg=null;
  try{const x=JSON.parse(storage.getItem(PRIVATE_KEY)||'null');if(x&&typeof x.endpoint==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(x.endpoint)&&typeof x.key==='string'&&x.key.length>=24)cfg=x;}catch{}
  if(cfg?.vocabulary&&!state.privateVocabImported){mergeVocabulary(state,cfg.vocabulary);state.privateVocabImported=true;}
  // Private vocabulary transfer via URL fragment; fragments are not sent in HTTP requests.
  // Apply only on the real origin and clear the fragment only after persistence succeeds.
  let vocabTransfer=null;
  if(typeof loc.hash==='string'&&loc.hash.startsWith('#vocab=')){
   try{
    if(loc.hash.length>30000)throw Error('oversized vocabulary');
    const incoming=JSON.parse(decodeURIComponent(loc.hash.slice(7)));
    const copy=JSON.parse(JSON.stringify(state));
    const added=mergeVocabulary(copy,incoming);
    copy.privateVocabImported=true;
    state=copy;vocabTransfer={ok:true,added};
   }catch{vocabTransfer={ok:false};}
  }
  // A setup page on the same origin can prepare the vocabulary before the site switch.
  // This key contains vocabulary only, never credentials or diary entries.
  const stagedRaw=storage.getItem('cara-tao-private-vocabulary-v1');
  if(stagedRaw){
   try{
    const staged=JSON.parse(stagedRaw);
    const copy=JSON.parse(JSON.stringify(state));
    const added=mergeVocabulary(copy,staged);
    copy.privateVocabImported=true;
    state=copy;
    if(!vocabTransfer&&added>0)vocabTransfer={ok:true,added};
   }catch{if(!vocabTransfer)vocabTransfer={ok:false};}
  }
  // Preserve the old key; only commit the independently named new storage.
  storage.setItem(LIVE_KEY,JSON.stringify(state));
  return {live:true,state,config:cfg,blocked:false,vocabTransfer};
 }catch{return {live:true,state:empty(),config:null,blocked:true};}
}
// Read only the two existing public configuration literals from the pinned original site.
const LEGACY_SOURCE='https://raw.githubusercontent.com/sc818/cara-tao/e6c24419dfe5694793a2bd90a2fa24a238caf9a3/index.html';
async function resolveConfig(loc,existing,fetcher){
 if(!isLive(loc))return null;
 if(existing?.endpoint===DAILY_ENDPOINT&&/^[a-f0-9]{64}$/i.test(existing.key))return existing;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetcher(LEGACY_SOURCE,{cache:'no-store',credentials:'omit',signal:controller.signal});
  if(!response.ok)return null;
  const source=await response.text();
  const endpoint=source.match(/const DIARY_ENDPOINT=['"]([^'"]+)['"]/)?.[1];
  const key=source.match(/const MOBILE_DIARY_KEY=['"]([^'"]+)['"]/)?.[1];
  if(!endpoint||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint)||!key||! /^[a-f0-9]{64}$/i.test(key))return null;
  return {endpoint,key};
 }catch{return null;}finally{clearTimeout(timer);}
}
async function request(cfg,action,pending){
 if(!cfg)return {status:'local'};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 try{
  const base={action:'mobile-diary-'+action,key:cfg.key};
  const response=await fetch(cfg.endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},credentials:'omit',redirect:'follow',cache:'no-store',signal:controller.signal,body:JSON.stringify(action==='save'?{...base,payload:pending}:{...base,id:pending.id,date:pending.date})});
  if([404,405,503].includes(response.status))return {status:'local'};
  if([401,403].includes(response.status))return {status:'denied'};
  if(!response.ok)throw Error('request');
  const result=await response.json();if(result?.status==='denied'||result?.code==='denied')return {status:'denied'};return result;
 }finally{clearTimeout(timer);}
}
root.CaraProductionRuntime={isLive,bootstrap,mergeVocabulary,resolveConfig,request,LIVE_KEY};
})(typeof window!=='undefined'?window:globalThis);
