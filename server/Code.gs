/* CARA TAO — date-keyed daily write engine. Staged; not connected to production. */
function caraDailyNormalize(p) {
  const sections = ['sleep','food','practice','rehab','body','expenses','social'];
  const scalarFields = ['心情','排便','提及人物'];
  if (!p || typeof p !== 'object' || typeof p.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
      !Number.isFinite(Date.parse(p.date+'T00:00:00Z')) ||
      new Date(p.date+'T00:00:00Z').toISOString().slice(0,10)!==p.date ||
      typeof p.id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id)) throw Error('invalid-payload');
  if (!p.sections || typeof p.sections !== 'object') throw Error('invalid-sections');
  const asText = x => {
    if (x==null) return '';
    if (typeof x !== 'string' || x.length > 24000) throw Error('invalid-text');
    return x.replace(/\r\n?/g,'\n').trim();
  };
  const clean={date:p.date,id:p.id.toLowerCase(),sections:{},notes:asText(p.notes),fields:{}};
  sections.forEach(k=>clean.sections[k]=asText(p.sections[k]));
  scalarFields.forEach(k=>clean.fields[k]=asText(p.fields && p.fields[k]));
  if(JSON.stringify(clean).length>48000) throw Error('payload-too-large');
  return clean;
}

function caraDailyMergeText(before, after) {
  // Match complete, labeled fields; unlabeled continuations are kept intact.
  const tokenize = s => {
    let out=[];
    for(const line of String(s||'').split('\n')) {
      if(!line.trim()) continue;
      const m=line.match(/^([^:：\n]{1,160})[:：]\s*(.*)$/);
      if(m) out.push({key:m[1].trim().toLowerCase().normalize('NFC').replace(/[?？]+$/,'').trim(),value:line.trim()});
      else if(out.length) out[out.length-1].value+='\n'+line;
      else out.push({key:null,value:line});
    }
    return out;
  };
  const result=tokenize(before);
  for(const item of tokenize(after)) {
    const i=item.key===null?-1:result.findIndex(x=>x.key===item.key);
    if(i>=0)result[i]=item;
    else if(!result.some(x=>x.value===item.value))result.push(item);
  }
  return result.map(x=>x.value).join('\n');
}

function caraDailyMergeExpenses(before,after) {
  // A full resubmission is not a new expense. Preserve the greatest observed
  // multiplicity of identical lines, including deliberately repeated items.
  const a=String(before||'').split('\n').map(x=>x.trim()).filter(Boolean);
  const b=String(after||'').split('\n').map(x=>x.trim()).filter(Boolean);
  const count=new Map(),seen=new Map();
  a.forEach(x=>count.set(x,(count.get(x)||0)+1));
  for(const x of b){const n=(seen.get(x)||0)+1;seen.set(x,n);if(n>(count.get(x)||0)){a.push(x);count.set(x,n);}}
  return a.join('\n');
}

function caraDailyMergeNotes(before,after) {
  const a=String(before||'').trim(), b=String(after||'').trim();
  if(!b||a===b)return a;
  if(!a||b.startsWith(a+'\n'))return b;
  if(a.split(/\n{2,}/).includes(b))return a;
  return a+'\n\n'+b;
}

function caraDailyClearDependents(sections) {
  const clear=(k, trigger, dependent) => {
    const lines=sections[k].split('\n');
    const hit=lines.some(line=>trigger.test(line.trim()));
    if(!hit)return;
    sections[k]=lines.filter(line=>!dependent.test(line.trim())).join('\n');
  };
  clear('practice',/^(?:Studio del violoncello|Hai studiato oggi\??|練琴)\s*[:：]\s*(?:No|沒有|否|無)$/i,/^(?:Brano \/ repertorio|Minuti \(facoltativo\)|Come valuti lo studio di oggi\??|Cosa vorresti migliorare\??|練習曲目|練習分鐘數|給自己評分|需要改進的地方)\s*[:：]/i);
  clear('rehab',/^(?:Riabilitazione|Hai svolto riabilitazione oggi\??|復健)\s*[:：]\s*(?:No|沒有|否|無)$/i,/^(?:Tipo di attività|Attività svolta|Minuti \(facoltativo\)|Come ti sei sentita\??|Cosa vorresti migliorare\??|復健類型|復健內容|復健分鐘數|今天感覺|需要改進的地方)\s*[:：]/i);
  clear('sleep',/^(?:Hai preso il sonnifero\??|是否服用安眠藥)\s*[:：]\s*(?:No|沒有|否|無)$/i,/^(?:Dose assunta|服用藥量)\s*[:：]/i);
  clear('social',/^(?:Hai incontrato degli amici oggi\??|今天有與朋友見面嗎\??)\s*[:：]\s*(?:No|沒有|否|無)$/i,/^(?:Chi hai incontrato\??|Cosa avete fatto insieme\??|今天見了誰|一起做了什麼)\s*[:：]/i);
  clear('body',/^(?:Evacuazione|排便)\s*[:：]\s*(?:No|沒有|否|無)$/i,/^(?:Com[’']è andata\??|排便狀況)\s*[:：]/i);
  return sections;
}

function caraDailyMerge(previous, payload) {
  const p=caraDailyNormalize(payload);
  if(previous && previous.date!==p.date)throw Error('date-mismatch');
  const prior=previous||{date:p.date,sections:{},notes:'',fields:{},revisions:[]};
  if(!Array.isArray(prior.revisions))throw Error('invalid-state');
  if(prior.revisions.includes(p.id))return {duplicate:true,state:prior};
  if(prior.revisions.length>=256)throw Error('revision-limit');
  const sections={};
  for(const k of Object.keys(p.sections))sections[k]=k==='expenses'?
    caraDailyMergeExpenses(prior.sections[k],p.sections[k]):
    caraDailyMergeText(prior.sections[k],p.sections[k]);
  caraDailyClearDependents(sections);
  const fields={...prior.fields};
  for(const k of Object.keys(p.fields))if(p.fields[k])fields[k]=p.fields[k];
  if(/^(?:Hai incontrato degli amici oggi\??|今天有與朋友見面嗎\??)\s*[:：]\s*(?:No|沒有|否|無)$/im.test(sections.social))fields['提及人物']='';
  fields['活動']=[sections.practice,sections.rehab,sections.social].filter(Boolean).join('\n');
  fields['睡眠']=sections.sleep;
  fields['飲食']=sections.food;
  fields['身體感受']=sections.body;
  const state={date:p.date,sections,notes:caraDailyMergeNotes(prior.notes,p.notes),fields,revisions:[...prior.revisions,p.id],backup:'pending'};
  if(JSON.stringify(state).length>64000)throw Error('merged-diary-too-large');
  return {duplicate:false,state};
}

function caraDailyBody(state) {
  // Same human-readable format consumed by the current bilingual history parser.
  const keys=['sleep','food','practice','rehab','body','expenses','social'];
  return [state.date,...keys.map(k=>state.sections[k]),state.notes].filter(Boolean).join('\n\n');
}

function caraDailySave(store, payload) {
  const clean=caraDailyNormalize(payload);
  return store.withLock(()=>{
    const current=store.load(clean.date);
    // Never discard legacy pages or choose among duplicate pages automatically.
    if(current && (!current.state || current.conflict))return {status:'conflict',id:clean.id,code:'existing-day-needs-migration'};
    const result=caraDailyMerge(current&&current.state,clean);
    let state=result.state;
    if(result.duplicate && state.backup==='done')return {status:'duplicate',id:clean.id,backup:'done'};
    // Save the canonical date record first, marking Drive as pending.
    // All retries use the latest canonical state, never restore an older revision.
    state={...state,backup:'pending'};
    const ref=store.writeNotion(clean.date,state,current);
    try {
      store.writeDrive(clean.date,caraDailyBody(state));
      store.markDone(clean.date,{...state,backup:'done'},ref);
      return {status:result.duplicate?'duplicate':'saved',id:clean.id,backup:'done'};
    } catch (_) {
      return {status:result.duplicate?'duplicate':'saved',id:clean.id,backup:'pending'};
    }
  });
}


/* Setup: use Script Properties for NOTION_TOKEN (write-capable integration)
 * and optionally CARA_WRITE_KEY (private device secret). No secrets in code.
 * TEST mode is default; LIVE mode needs explicit CARA_MODE=live.
 * Existing legacy diaries and duplicate date records are never overwritten.
 */
const CARA_DS='8c28fc54-c67e-415c-a63d-cb7c21dd2921';
const CARA_DRIVE='1RgV8DF4oHV3ZmNAwHLgfz7l4Aq6yuqVm';
const CARA_MARKER='PIANO PIANO · 00000000-0000-4000-8000-000000000000 · CARA_STATE_V1\n';
const caraProps=()=>PropertiesService.getScriptProperties();
function caraConfig(){
  const p=caraProps(),live=p.getProperty('CARA_MODE')==='live';
  const token=p.getProperty('NOTION_TOKEN');
  if(!token)throw Error('Set NOTION_TOKEN in Script Properties');
  const folder=live?CARA_DRIVE:p.getProperty('CARA_TEST_FOLDER_ID');
  if(!folder)throw Error('Run caraSetup first');
  return {token,live,folder,type:live?'真實日記':'模擬測試'};
}
function caraNotion(c,path,method='get',data){
  const o={method,headers:{Authorization:'Bearer '+c.token,'Notion-Version':'2025-09-03'},muteHttpExceptions:true};
  if(data!==undefined){o.contentType='application/json';o.payload=JSON.stringify(data);}
  const r=UrlFetchApp.fetch('https://api.notion.com/v1/'+path,o);
  const status=r.getResponseCode();
  if(status<200||status>=300)throw Error('Notion HTTP '+status+' '+path.split('/')[0]);
  return JSON.parse(r.getContentText());
}
function caraRT(s){
  const a=Array.from(String(s||''));
  const chunks=[];
  for(let i=0;i<a.length;i+=850)chunks.push({type:'text',text:{content:a.slice(i,i+850).join('')}});
  if(chunks.length>100)throw Error('Text too long');
  return chunks;
}
function caraPlain(block){return (block[block.type]?.rich_text||[]).map(t=>t.plain_text??t.text?.content??'').join('');}
function caraBlock(s){return {object:'block',type:'paragraph',paragraph:{rich_text:caraRT(s)}};}
function caraPageProperties(c,state){
  const p={'日期':{date:{start:state.date}},'日記標題':{title:caraRT(c.live?state.date:'[TEST] '+state.date)},'紀錄類型':{select:{name:c.type}},'Google Drive 備份':{select:{name:state.backup==='done'?'已備份':'待備份'}}};
  ['活動','睡眠','飲食','心情','身體感受','提及人物'].forEach(k=>p[k]={rich_text:caraRT(state.fields[k])});
  if(['有','無'].includes(state.fields['排便']))p['排便']={select:{name:state.fields['排便']}};
  return p;
}
function caraFind(c,date){
  const r=caraNotion(c,'data_sources/'+CARA_DS+'/query','post',{page_size:100,filter:{and:[{property:'日期',date:{equals:date}},{property:'紀錄類型',select:{equals:c.type}}]}});
  const a=r.results.filter(p=>!p.archived&&!p.in_trash);
  if(r.has_more||a.length>1)return {conflict:true};
  if(!a.length)return null;
  const page=a[0];
  const b=caraNotion(c,'blocks/'+page.id+'/children?page_size=100');
  if(b.has_more)return {conflict:true};
  const markers=b.results.filter(x=>x.type==='paragraph'&&caraPlain(x).startsWith(CARA_MARKER));
  if(markers.length!==1)return {conflict:true};
  const body=b.results.filter(x=>x.type==='paragraph'&&x.id!==markers[0].id);
  if(body.length!==1||b.results.length!==2)return {conflict:true};
  const state=JSON.parse(caraPlain(markers[0]).slice(CARA_MARKER.length));
  if(state.date!==date)return {conflict:true};
  return {state,page:page.id,stateBlock:markers[0].id,bodyBlock:body[0].id};
}
function caraUpdateBlock(c,id,text){caraNotion(c,'blocks/'+id,'patch',{paragraph:{rich_text:caraRT(text)}});}
function caraDriveFile(c,date){
  const folder=DriveApp.getFolderById(c.folder);
  const files=folder.getFilesByName(date);
  let f=null;
  while(files.hasNext()){if(f)throw Error('Duplicate Drive filename; manual review required');f=files.next();}
  if(f&&f.getMimeType()!==MimeType.GOOGLE_DOCS)throw Error('Existing file not a Google Doc');
  return {folder,file:f};
}
function caraStore(c){
  return {
    withLock(fn){const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Busy');try{return fn();}finally{lock.releaseLock();}},
    load(date){return caraFind(c,date);},
    writeNotion(date,state,current){
      // Refuse conflicting existing backups before touching the diary.
      const f=caraDriveFile(c,date);
      if(!current&&f.file)throw Error('Existing backup without managed diary');
      const body=caraDailyBody(state);
      const metadata=CARA_MARKER+JSON.stringify(state);
      if(!current){
        const page=caraNotion(c,'pages','post',{parent:{type:'data_source_id',data_source_id:CARA_DS},properties:caraPageProperties(c,state),children:[caraBlock(body),caraBlock(metadata)]});
        const created=caraFind(c,date);
        if(!created||created.conflict||created.page!==page.id)throw Error('Create verification failed');
        return created;
      }
      // Metadata first: interrupted writes can reconstruct the body on retry.
      caraUpdateBlock(c,current.stateBlock,metadata);
      caraUpdateBlock(c,current.bodyBlock,body);
      caraNotion(c,'pages/'+current.page,'patch',{properties:caraPageProperties(c,state)});
      return current;
    },
    writeDrive(date,body){
      const f=caraDriveFile(c,date);
      let doc;
      if(f.file)doc=DocumentApp.openById(f.file.getId());
      else {doc=DocumentApp.create(date);DriveApp.getFileById(doc.getId()).moveTo(f.folder);}
      doc.getBody().setText(body);doc.saveAndClose();
      const verified=caraDriveFile(c,date);
      if(!verified.file||DocumentApp.openById(verified.file.getId()).getBody().getText()!==body)throw Error('Backup verification failed');
    },
    markDone(date,state,ref){
      caraNotion(c,'pages/'+ref.page,'patch',{properties:{'Google Drive 備份':{select:{name:'已備份'}}}});
      caraUpdateBlock(c,ref.stateBlock,CARA_MARKER+JSON.stringify(state));
    }
  };
}
function caraSetup(){
  const p=caraProps();
  if(p.getProperty('CARA_MODE')==='live')throw Error('Setup is test-only');
  if(!p.getProperty('CARA_TEST_FOLDER_ID'))p.setProperty('CARA_TEST_FOLDER_ID',DriveApp.createFolder('Cara Tao 寫入測試（非正式日記）').getId());
  // Verify access, without printing secrets.
  const c=caraConfig();
  const ds=caraNotion(c,'data_sources/'+CARA_DS);
  if(!ds.properties?.['日期']||!ds.properties?.['紀錄類型'])throw Error('Wrong data source');
  DriveApp.getFolderById(c.folder).getName();
  console.log('TEST setup OK; Notion connection and test Drive folder verified.');
}
function caraTest(){
  const c=caraConfig();
  if(c.live)throw Error('Test prohibited in live mode');
  // Use a fresh synthetic date (far future), clearly marked TEST.
  const date='2099-12-'+String(1+Math.floor(Math.random()*28)).padStart(2,'0');
  if(caraFind(c,date)||caraDriveFile(c,date).file)throw Error('Test date occupied; run again');
  const make=(sections)=>({date,id:Utilities.getUuid(),sections,notes:'',fields:{}});
  const a=make({food:'Colazione: TEST caffè'});
  const b=make({food:'Pranzo: TEST riso'});
  const store=caraStore(c);
  const first=caraDailySave(store,a);
  const second=caraDailySave(store,b);
  const retry=caraDailySave(store,b);
  const saved=caraFind(c,date),file=caraDriveFile(c,date).file;
  const expected='Colazione: TEST caffè\nPranzo: TEST riso';
  if(first.backup!=='done'||second.backup!=='done'||retry.status!=='duplicate'||saved.state.sections.food!==expected||!file)throw Error('Test failed; do not deploy live');
  console.log('PASS: one Notion page, one Drive file, same-date supplement, duplicate retry. Test date '+date);
}
function caraResponse(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);}
function doPost(e){
  let q;
  try{
    q=JSON.parse(e.postData.contents);
    const key=caraProps().getProperty('CARA_WRITE_KEY');
    const privateAccess=!!key&&key.length>=32&&q.key===key;
    const c=caraConfig();
    const requestDate=q.action==='mobile-diary-save'?q.payload?.date:q.date;
    // Existing public website identifier is NOT a private authentication secret.
    // Existing-client compatibility is write-only for valid dates through today; no diary content is returned.
    const existingClient=typeof q.key==='string'&&/^[a-f0-9]{64}$/i.test(q.key)&&
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,q.key,Utilities.Charset.UTF_8).map(x=>((x+256)%256).toString(16).padStart(2,'0')).join('')==='dc643749482b0cab6cd7f2d9b64824f7340e73c6fbc68fb7a5174e080c7a8428';
    const today=Utilities.formatDate(new Date(),'Europe/Rome','yyyy-MM-dd');
    if(!privateAccess&&!(c.live&&existingClient&&typeof requestDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(requestDate)&&requestDate<=today))return caraResponse({status:'denied'});
    // Web tests can only write explicitly synthetic dates in the isolated test folder.
    if(!c.live && !/^2099-12-(?:0[1-9]|1[0-9]|2[0-8])$/.test(requestDate||''))return caraResponse({status:'denied'});
    if(c.live && (typeof requestDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(requestDate)||!Number.isFinite(Date.parse(requestDate+'T00:00:00Z'))||new Date(requestDate+'T00:00:00Z').toISOString().slice(0,10)!==requestDate||requestDate>today))return caraResponse({status:'denied'});
    if(q.action==='mobile-diary-save')return caraResponse(caraDailySave(caraStore(c),q.payload));
    if(q.action==='mobile-diary-lookup'){
      // The new client must include date as well as id. Old client is unchanged.
      if(!/^\d{4}-\d{2}-\d{2}$/.test(q.date||'')||!q.id)return caraResponse({status:'rejected',id:q.id});
      const s=caraFind(c,q.date);
      if(s?.conflict)return caraResponse({status:'conflict',id:q.id});
      if(s?.state.revisions.includes(q.id)){
        if(s.state.backup==='done')return caraResponse({status:'duplicate',id:q.id,backup:'done'});
        // Returning missing tells the client to resend the original payload to finish backup.
      }
      return caraResponse({status:'missing',id:q.id});
    }
    return caraResponse({status:'rejected',id:q.id});
  }catch(_){return caraResponse({status:'uncertain',id:q?.payload?.id||q?.id});}
}

// Run once in the editor; the existing key is reused, never rotated silently.
function caraPrepareWebTest(){
  const c=caraConfig();if(c.live)throw Error('Test only');
  const p=caraProps();
  let key=p.getProperty('CARA_WRITE_KEY');
  if(!key){key=(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'');p.setProperty('CARA_WRITE_KEY',key);}
  if(!/^[a-f0-9]{64}$/i.test(key))throw Error('Invalid existing key');
  console.log('Private test link (do not post a screenshot or share): https://sc818.github.io/cara-tao-preview/write-test.html#key='+key);
}
