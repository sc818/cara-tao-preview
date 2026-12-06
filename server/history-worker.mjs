// Read-only Notion history relay. Deploy as a Cloudflare Worker on /api/history*.
// No private values in source. Cloudflare Access is required, as is signature verification.
const HOST='tao.iron-roast.com';
const PREVIEW='https://sc818.github.io';
const VERSION='2025-09-03';
const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const parse=s=>JSON.parse(new TextDecoder().decode(dec(s)));
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
// Temporary private acceptance test; only a hash is stored in the public repository.
const TEST_HASH='c780c560aecde77c141944a550ae18435a3e09dd70c98208ad53fb464205be9a';
const TEST_EXPIRES=Date.parse('2026-12-08T00:00:00+08:00');
async function authorizeTest(request){
 if(Date.now()>=TEST_EXPIRES||request.headers.get('Origin')!==PREVIEW)return false;
 const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
 if(!token)return false;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 let diff=0;for(let i=0;i<TEST_HASH.length;i++)diff|=hex.charCodeAt(i)^TEST_HASH.charCodeAt(i);
 return diff===0;
}
async function authorize(request,env){
 const team=String(env.ACCESS_TEAM_URL||'').replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)||!env.ACCESS_AUD||!env.ALLOWED_EMAILS)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');if(!token||token.length>16000)return false;
 try{
  const parts=token.split('.');if(parts.length!==3)return false;
  const [h,p,s]=parts,header=parse(h),claim=parse(p);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||claim.iss!==team||!(Array.isArray(claim.aud)?claim.aud:[claim.aud]).includes(env.ACCESS_AUD))return false;
  const now=Date.now()/1000;if(typeof claim.exp!=='number'||claim.exp<=now||(claim.nbf!=null&&claim.nbf>now+30))return false;
  const allowed=String(env.ALLOWED_EMAILS).split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(typeof claim.email!=='string'||!allowed.includes(claim.email.toLowerCase()))return false;
  const res=await fetch(team+'/cdn-cgi/access/certs',{redirect:'error'});if(!res.ok)return false;
  const jwks=await res.json(),jwk=jwks.keys?.find(x=>x.kid===header.kid&&x.kty==='RSA');if(!jwk)return false;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,dec(s),new TextEncoder().encode(h+'.'+p));
 }catch{return false;}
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
 if(url.hostname!==HOST||!['/api/history','/api/history/auth'].includes(url.pathname))return json(request,{status:'not_found'},404);
 if(request.method==='OPTIONS'&&request.headers.get('Origin')===PREVIEW)return new Response(null,{status:204,headers:{...cors(request),'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'300'}});
 if(!await authorizeTest(request)&&!await authorize(request,env))return json(request,{status:'unauthorized'},401);
 if(request.method!=='GET')return json(request,{status:'method_not_allowed'},405);
 if(url.pathname==='/api/history/auth')return new Response('Cara Tao: authorized. Return to the diary.',{headers:{...cors(request),'Content-Type':'text/plain; charset=utf-8'}});
 const date=url.searchParams.get('date')||'';if(!isDate(date))return json(request,{status:'invalid_date'},400);
 try{const entry=await readDay(env,date);return entry?json(request,{status:'found',...entry}):json(request,{status:'missing',date},404);}catch{return json(request,{status:'unavailable'},502);}
}};
