// Read-only Notion history relay. Deploy as a Cloudflare Worker on /api/history*.
// Permanent private link, no Cloudflare Access login. Only the link hash is stored here.
const HOST='tao.iron-roast.com';
const PREVIEW='https://sc818.github.io';
const VERSION='2025-09-03';
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const PRIVATE_HASH='8404a1b858314fd513df419a1f422d6de20e5b941f6b4e604215e4f113e9aaee';
async function privateLink(request){
 const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
 if(!token)return false;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 let diff=0;for(let i=0;i<PRIVATE_HASH.length;i++)diff|=hex.charCodeAt(i)^PRIVATE_HASH.charCodeAt(i);
 return diff===0;
}
function cors(request){const origin=request.headers.get('Origin');const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};if(origin===PREVIEW){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Credentials']='true';}return headers;}
function json(request,value,status=200){return new Response(JSON.stringify(value),{status,headers:{...cors(request),'Content-Type':'application/json; charset=utf-8'}});}
async function notion(env,path,body){
 const r=await fetch('https://api.notion.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+env.NOTION_READ_TOKEN,'Notion-Version':VERSION,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error('notion');return r.json();
}
const plain=a=>Array.isArray(a)?a.map(t=>String(t.plain_text??t.text?.content??'')).join(''):'';
function prop(p){if(!p)return '';if(p.type==='rich_text'||p.type==='title')return plain(p[p.type]);if(p.type==='select'||p.type==='status')return p[p.type]?.name||'';return '';}
async function pageText(env,id,depth=0){
 if(depth>8)throw Error('nested limit');
 let cursor,output=[],count=0;
 do{
  const r=await notion(env,'blocks/'+encodeURIComponent(id)+'/children?page_size=100'+(cursor?'&start_cursor='+encodeURIComponent(cursor):''));
  for(const b of r.results||[]){
   if(++count>1000)throw Error('block limit');
   const value=b[b.type],text=plain(value?.rich_text);
   // Submission headings contain internal receipt identifiers; preserve submitted diary text, not internal metadata.
   if(text&&!/^PIANO PIANO · [0-9a-f-]{36} · /i.test(text))output.push(text);
   if(b.has_children&&b.type!=='child_page'&&b.type!=='child_database')output.push(...await pageText(env,b.id,depth+1));
  }
  cursor=r.has_more?r.next_cursor:null;if(r.has_more&&!cursor)throw Error('pagination');
 }while(cursor);return output;
}
async function readDay(env,date){
 const ds=String(env.NOTION_DATA_SOURCE_ID||'');if(!/^[0-9a-f-]{32,36}$/i.test(ds)||!env.NOTION_READ_TOKEN)throw Error('configuration');
 const pages=[];let cursor;
 do{
  const r=await notion(env,'data_sources/'+ds+'/query',{page_size:100,filter:{and:[{property:'日期',date:{equals:date}},{property:'紀錄類型',select:{equals:'真實日記'}}]},...(cursor?{start_cursor:cursor}:{})});
  pages.push(...(r.results||[]).filter(p=>p.object==='page'&&!p.in_trash&&!p.archived&&p.properties?.日期?.date?.start?.slice(0,10)===date&&prop(p.properties?.紀錄類型)==='真實日記'));
  cursor=r.has_more?r.next_cursor:null;if(r.has_more&&!cursor)throw Error('pagination');
 }while(cursor);
 if(!pages.length)return null;
 if(pages.length!==1)throw Error('duplicate date');
 const page=pages[0],blocks=await pageText(env,page.id),p=page.properties;
 const fields={};for(const k of ['睡眠','飲食','活動','身體感受','原文摘錄','繁體中文翻譯摘錄','心情','排便']){const v=prop(p[k]);if(v)fields[k]=v;}
 const text=blocks.join('\n\n').trim()||Object.entries(fields).map(([k,v])=>k+'\n'+v).join('\n\n');
 return {date,text,fields,source:'notion',url:page.url};
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.hostname!==HOST||url.pathname!=='/api/history')return json(request,{status:'not_found'},404);
 if(request.method==='OPTIONS'&&request.headers.get('Origin')===PREVIEW)return new Response(null,{status:204,headers:{...cors(request),'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'300'}});
 if(!await privateLink(request))return json(request,{status:'unauthorized'},401);
 if(request.method!=='GET')return json(request,{status:'method_not_allowed'},405);
 const date=url.searchParams.get('date')||'';if(!isDate(date))return json(request,{status:'invalid_date'},400);
 try{const entry=await readDay(env,date);return entry?json(request,{status:'found',...entry}):json(request,{status:'missing',date},404);}catch{return json(request,{status:'unavailable'},502);}
}};
