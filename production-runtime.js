/* Cloud diary writer; both supported diary URLs use the existing write-only backend. */
(function(root){
"use strict";
const LIVE_HOST='tao.iron-roast.com';
const DAILY_ENDPOINT="https://script.google.com/macros/s/AKfycbyHguQWdWWyZ6LJYCeKpyg_84QGNPRZ9e33b_3lvI4AS4-bWUia7ZmaGUqWaDgGftc4/exec";
const LIVE_KEY='cara-tao-production-v1';
const OLD_KEY='piano-piano-diary-v2';
const PRIVATE_KEY='cara-tao-private-cloud-config-v1';
const isLive=(loc)=>loc.protocol==='https:'&&(loc.hostname===LIVE_HOST||(loc.hostname==='sc818.github.io'&&/^\/cara-tao-preview(?:\/|$)/.test(loc.pathname)));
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
 const state=empty();
 // Only language and vocabulary preferences are retained. Diary drafts, records
 // and submission receipts are never persisted on this device.
 try{
  for(const keyName of [OLD_KEY,LIVE_KEY,'cara-tao-v28-theme-test','cara-tao-preferences-v1']){
   const old=JSON.parse(storage.getItem(keyName)||'null');
   if(!old)continue;
   for(const k of ['food','pieces','rehab','people']){
    const items=old.options?.[k];
    if(Array.isArray(items))state.options[k]=[...new Set([...state.options[k],...items.filter(v=>typeof v==='string'&&v.trim()&&v.length<=120)])];
   }
   if(old.vocabCounts&&typeof old.vocabCounts==='object')state.vocabCounts={...state.vocabCounts,...old.vocabCounts};
  }
 }catch{}
 let vocabTransfer=null;
 try{
  const staged=storage.getItem('cara-tao-private-vocabulary-v1');
  if(staged){const added=mergeVocabulary(state,JSON.parse(staged));vocabTransfer={ok:true,added};}
  if(typeof loc.hash==='string'&&loc.hash.startsWith('#vocab=')){
   if(loc.hash.length>30000)throw Error('oversized vocabulary');
   const added=mergeVocabulary(state,JSON.parse(decodeURIComponent(loc.hash.slice(7))));vocabTransfer={ok:true,added};
  }
 }catch{vocabTransfer={ok:false};}
 return {live:isLive(loc),state,config:null,blocked:false,vocabTransfer};
}
// Read only the two existing public configuration literals from the pinned original site.
const LEGACY_SOURCE='https://raw.githubusercontent.com/sc818/cara-tao/e6c24419dfe5694793a2bd90a2fa24a238caf9a3/index.html';
async function resolveConfig(loc,existing,fetcher){
 if(!isLive(loc))return null;
 // Reuse the existing cloud writer; no local diary storage or activation.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetcher(LEGACY_SOURCE,{cache:'no-store',credentials:'omit',signal:controller.signal});
  if(!response.ok)return null;
  const source=await response.text();
  const key=source.match(/const MOBILE_DIARY_KEY=['"]([^'"]+)['"]/)?.[1];
  if(!key||! /^[a-f0-9]{64}$/i.test(key))return null;
  return {endpoint:DAILY_ENDPOINT,key};
 }catch{return null;}finally{clearTimeout(timer);}
}
async function request(cfg,action,pending){
 if(!cfg)return {status:'unavailable'};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 try{
  const base={action:'mobile-diary-'+action,key:cfg.key};
  const response=await fetch(cfg.endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},credentials:'omit',redirect:'follow',cache:'no-store',signal:controller.signal,body:JSON.stringify(action==='save'?{...base,payload:pending}:{...base,id:pending.id,date:pending.date})});
  if([404,405,503].includes(response.status))return {status:'unavailable'};
  if([401,403].includes(response.status))return {status:'denied'};
  if(!response.ok)throw Error('request');
  const result=await response.json();if(result?.status==='denied'||result?.code==='denied')return {status:'denied'};return result;
 }finally{clearTimeout(timer);}
}
root.CaraProductionRuntime={isLive,bootstrap,mergeVocabulary,resolveConfig,request,LIVE_KEY};
})(typeof window!=='undefined'?window:globalThis);
