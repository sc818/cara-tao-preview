/* Production protocol adapter, staged. The caller supplies an authorized endpoint and credential at runtime. No cloud requests occur until explicitly invoked. */
(function(root){
"use strict";
const strings={it:{"bed":"A che ora sei andata a letto?","wake":"A che ora ti sei svegliata?","pills":"Hai preso il sonnifero?","dose":"Dose assunta","goodSleep":"Hai dormito bene?","wakes":"Quante volte ti sei svegliata?","sleep":"Sonno","food":"Alimentazione","breakfast":"Colazione","lunch":"Pranzo","dinner":"Cena","practice":"Studio del violoncello","pieces":"Brano / repertorio","minutes":"Minuti (facoltativo)","rating":"Come valuti lo studio di oggi?","improve":"Cosa vorresti migliorare?","rehab":"Riabilitazione","rehabKind":"Tipo di attività","rehabContent":"Attività svolta","feeling":"Come ti sei sentita?","weight":"Peso (kg)","bowel":"Evacuazione","bowelCondition":"Com’è andata?","mood":"Umore di oggi","energy":"Come ti senti fisicamente?","limbSymptoms":"Disturbi fisici","bodyNote":"Parte del corpo o dettaglio (facoltativo)","metFriends":"Hai incontrato degli amici oggi?","metPeople":"Chi hai incontrato?","activitiesTogether":"Cosa avete fatto insieme?","yes":"Sì","no":"No","good":"Bene","soSo":"Così così","bad":"Male","moodGood":"Sereno","moodNeutral":"Normale","moodLow":"Giù di morale","averageEnergy":"Normale","limbNormal":"Nessuno","tremor":"Tremori","weakness":"Senza forze","limbAches":"Dolori agli arti","neckAches":"Dolori a spalle e collo","formal":"Terapia al centro","home":"Esercizi a casa","easy":"Facile","ok":"Così così","hard":"Difficile","socialPractice":"Suonare insieme","socialWalk":"Passeggiata","socialEat":"Mangiare insieme","socialChat":"Chiacchierare"}};
const meals=['breakfast','lunch','dinner'];
const categoryDefs=[['groceries','生活採買','Spesa quotidiana'],['restaurants','餐廳外食','Ristorante / fuori casa'],['water','水費','Acqua'],['electric','電費','Elettricità'],['gas','瓦斯費','Gas'],['mobile','手機費','Telefono cellulare'],['tvnet','電視／網路費','TV / Internet'],['medical','醫療','Spese mediche'],['transport','交通','Trasporti'],['other','其他費用','Altre spese']];
function diaryPayload(record, day){
 const lines=(...items)=>items.filter(Boolean).join('\n');
 const line=(label,value)=>value==null||value===''?'':strings.it[label]+': '+value;
 const translated=value=>value?(strings.it[value]||value):'';
 const {sleep,practice,rehab,social}=record;
 const sections={
  sleep:lines(line('bed',sleep.bed),line('wake',sleep.wake),line('pills',translated(sleep.pills)),line('dose',sleep.pills==='yes'?sleep.dose:''),line('goodSleep',translated(sleep.quality)),line('wakes',sleep.wakes),line('sleep',record.legacySleepHours===''?'':record.legacySleepHours+' h')),
  food:lines(...meals.map(meal=>line(meal,record.meals[meal].join(', '))),line('food',record.legacyFood.join(', '))),
  practice:lines(line('practice',translated(practice.done)),...(practice.done==='yes'?[line('pieces',practice.pieces),line('minutes',practice.minutes),line('rating',practice.rating),line('improve',practice.improve)]:[])),
  rehab:lines(line('rehab',translated(rehab.done)),...(rehab.done==='yes'?[line('rehabKind',translated(rehab.kind)),line('rehabContent',rehab.content),line('minutes',rehab.minutes),line('feeling',translated(rehab.feeling)),line('improve',rehab.improve)]:[])),
  body:lines(line('weight',record.weight?record.weight+' kg':''),line('bowel',translated(record.bowel)),line('bowelCondition',translated(record.bowelType)),line('mood',translated({good:'moodGood',neutral:'moodNeutral',low:'moodLow'}[record.mood])),line('energy',translated(record.energy==='average'?'averageEnergy':record.energy)),line('limbSymptoms',record.limbSymptoms.map(x=>translated(x==='normal'?'limbNormal':x)).join(', ')),line('bodyNote',record.bodyNote)),
  expenses:lines(...record.expenses.filter(e=>Number.isFinite(e?.cents)).map(e=>[categoryDefs.find(x=>x[0]===e.category)?.[2]||'Altre spese',(e.cents/100).toFixed(2)+' EUR',e.note].filter(Boolean).join(' · '))),
  social:lines(line('metFriends',translated(social.met)),line('metPeople',social.people.join(', ')),line('activitiesTogether',social.activities.map(translated).join(', ')))
 };
 return {date:day,sections,notes:record.notes,fields:{
  '活動':lines(sections.practice,sections.rehab,sections.social),
  '睡眠':sections.sleep,'飲食':sections.food,
  '心情':record.mood?({good:'好',neutral:'普通',low:'低落'}[record.mood]||''):'',
  '身體感受':sections.body,'提及人物':social.people.join('、'),
  '排便':({yes:'有',no:'無'})[record.bowel]||''
 }};
}
async function sync(record,day,entry,persist,request,makeId){
 const nextPayload=diaryPayload(record,day);
 if(!entry.pending){
  if(entry.last===JSON.stringify(nextPayload)&&entry.receipt?.backup==='done')return 'duplicate';
  entry.pending={...nextPayload,id:makeId()};
  if(!persist())return 'storage';
 }
 if(!persist())return 'storage';
 const pending=entry.pending;
 try{
  let result=await request('lookup',pending);
  if(result?.status==='missing')result=await request('save',pending);
  if(['local','denied'].includes(result?.status))return result.status;
  if(result?.id!==pending.id)return 'uncertain';
  if(['saved','duplicate'].includes(result.status)&&['done','pending'].includes(result.backup)){
   entry.receipt={id:pending.id,backup:result.backup};
   if(result.backup==='done'){const {id,...data}=pending;entry.last=JSON.stringify(data);delete entry.pending;}
   return persist()?(result.backup==='pending'?'backup':result.status):'storage';
  }
  if(['rejected','conflict'].includes(result.status)){delete entry.pending;return persist()?result.status:'storage';}
  return ['local','denied'].includes(result?.status)?result.status:'uncertain';
 }catch{return 'uncertain';}
}
root.CaraProductionSync={diaryPayload,sync};
})(typeof window!=='undefined'?window:globalThis);
