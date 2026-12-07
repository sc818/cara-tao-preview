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
