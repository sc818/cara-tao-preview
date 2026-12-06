/* Pure, staged migration helper. Does not access storage, network, or the live site. Caller must retain original raw storage, validate and persist destination, then enable production sync. */
function planLegacyMigration(legacy,target,legacyLang){
  if(!legacy||legacy.app!=="piano-piano-daily"||legacy.version!==2||!legacy.records||typeof legacy.records!=="object"||Array.isArray(legacy.records))throw Error("Invalid legacy state");
  const clone=x=>JSON.parse(JSON.stringify(x));
  const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
  if(target!=null&&(!obj(target)||target.app!=="cara-tao-production"))throw Error("Invalid destination state");
  const out=target?clone(target):{app:"cara-tao-production",version:1,records:{},drafts:{},options:{food:[],pieces:[],rehab:[],people:[]},inputs:{},sync:{}};
  for(const k of ["records","drafts","options","inputs","sync"])if(!obj(out[k]))throw Error("Invalid destination "+k);
  if(out.legacyMigration?.complete)return {state:out,alreadyMigrated:true,conflicts:[]};
  const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T12:00:00Z"))&&new Date(s+"T12:00:00Z").toISOString().slice(0,10)===s;
  const conflicts=[];
  for(const d of Object.keys(legacy.records)){
    if(!day(d)||!obj(legacy.records[d]))throw Error("Invalid legacy record");
    for(const k of ["records","drafts","inputs","sync"])if(Object.hasOwn(out[k],d)) {conflicts.push(d);break;}
  }
  if(conflicts.length)return {state:null,alreadyMigrated:false,conflicts};
  for(const [d,r] of Object.entries(legacy.records)){
    const sync=legacy.sync?.[d];
    // The old record is the editable copy; never treat an unverified draft as a confirmed record.
    out.drafts[d]=clone(r);
    if(sync?.receipt?.backup==="done"&&typeof sync.last==="string"&&!sync.pending){
      // Old serialized payload represents the last confirmed upload, not necessarily the current draft.
      // Keep the raw snapshot for recovery; do not claim the editable copy is identical.
      (out.legacyConfirmed??={})[d]=clone(sync.last);
    }
  }
  for(const k of ["inputs","sync"])for(const [d,x] of Object.entries(legacy[k]||{})){
    if(!day(d)||!obj(x))throw Error("Invalid legacy "+k);
    if(Object.hasOwn(out[k],d)&&!Object.hasOwn(legacy.records,d))return {state:null,alreadyMigrated:false,conflicts:[d]};
    out[k][d]=clone(x);
  }
  for(const k of ["food","rehab","pieces","people"]){
    if(!Array.isArray(out.options[k]))throw Error("Invalid destination options");
    const seen=new Set(out.options[k].filter(v=>typeof v==="string").map(v=>v.trim().normalize("NFC").toLocaleLowerCase("it")));
    for(const v of Array.isArray(legacy.options?.[k])?legacy.options[k]:[]){if(typeof v!=="string"||!v.trim())continue;const key=v.trim().normalize("NFC").toLocaleLowerCase("it");if(!seen.has(key)){out.options[k].push(v);seen.add(key);}}
  }
  out.legacyMigration={complete:true,source:"piano-piano-diary-v2",language:["it","zh"].includes(legacyLang)?legacyLang:"it"};
  return {state:out,alreadyMigrated:false,conflicts:[]};
}
