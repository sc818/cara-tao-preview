/* Production protocol adapter, staged. The caller supplies an authorized endpoint and credential at runtime. No cloud requests occur until explicitly invoked. */
(function(root){
"use strict";
const strings={it:{"quote":"Pensiero del giorno","today":"Oggi","history":"Archivio","charts":"Grafici","settings":"Impostazioni","date":"Data del diario","rome":"Data secondo il fuso orario di Roma","section":"Il diario di oggi","noPressure":"Puoi scrivere soltanto quello che desideri. Si salva automaticamente.","sleep":"Sonno","sleepHint":"Ieri sera e stamattina","bed":"A che ora sei andata a letto?","wake":"A che ora ti sei svegliata?","pills":"Hai preso il sonnifero?","dose":"Dose assunta","goodSleep":"Hai dormito bene?","wakes":"Quante volte ti sei svegliata?","yes":"Sì","no":"No","good":"Bene","soSo":"Così così","bad":"Male","notSet":"Non indicato","food":"Alimentazione","foodHint":"Apri il menu e scegli gli alimenti, oppure aggiungine uno","breakfast":"Colazione","lunch":"Pranzo","dinner":"Cena","newFood":"Scrivi il nome di un piatto o alimento","breakfastExample":"Es.: biscotti, yogurt, banana, caffè\nPuoi scrivere o scegliere più alimenti","lunchExample":"Es.: noodles istantanei, uova, verdure, frutti di mare\nPuoi scrivere o scegliere più alimenti","dinnerExample":"Es.: pasta, pizza, riso saltato con uova\nPuoi scrivere o scegliere più alimenti","multiFoodHint":"Aggiungi un alimento alla volta; sarà disponibile anche per gli altri pasti.","add":"Aggiungi","often":"Alimenti disponibili","noMeal":"Puoi lasciare vuoto","practice":"Studio del violoncello","practiceHint":"Brano, autovalutazione e note","donePractice":"Hai studiato oggi?","pieces":"Brano / repertorio","piecesPlaceholder":"Scrivi il nome del brano","rating":"Come valuti lo studio di oggi?","improve":"Cosa vorresti migliorare?","improvePlaceholder":"Scrivi liberamente, se vuoi","minutes":"Minuti (facoltativo)","rehab":"Riabilitazione","rehabHint":"Attività e sensazioni","doneRehab":"Hai svolto riabilitazione oggi?","rehabKind":"Tipo di attività","formal":"Terapia al centro","home":"Esercizi a casa","rehabContent":"Attività svolta","rehabPlaceholder":"Es. logopedia, esercizio...","feeling":"Come ti sei sentita?","easy":"Facile","ok":"Così così","hard":"Difficile","body":"Benessere e umore","bodyHint":"Poche scelte, senza obblighi","bowel":"Evacuazione","bowelCondition":"Com’è andata?","diarrhea":"Diarrea","normal":"Normale","constipation":"Stitichezza","hour":"Ora","minute":"Minuti","mood":"Umore di oggi","moodGood":"Sereno","moodNeutral":"Normale","moodLow":"Giù di morale","energy":"Come ti senti fisicamente?","energetic":"Piena di energia","averageEnergy":"Normale","fatigued":"Stanca","limbSymptoms":"Disturbi fisici","limbNormal":"Nessuno","tremor":"Tremori","weakness":"Senza forze","limbAches":"Dolori agli arti","neckAches":"Dolori a spalle e collo","bodyNote":"Parte del corpo o dettaglio (facoltativo)","bodyNoteExample":"Es.: piede sinistro, gamba destra, spalle","weight":"Peso (kg)","weightHint":"Facoltativo","selectMultiple":"Seleziona (puoi scegliere più voci)","doneSelect":"Fine","addOneFood":"Aggiungi un alimento","social":"Incontri e note del giorno","socialHint":"Amici, attività e pensieri","metFriends":"Hai incontrato degli amici oggi?","metPeople":"Chi hai incontrato?","activitiesTogether":"Cosa avete fatto insieme?","addPerson":"Aggiungi","newPerson":"Nome di un’altra persona","socialPractice":"Suonare insieme","socialWalk":"Passeggiata","socialEat":"Mangiare insieme","socialChat":"Chiacchierare","saveToday":"Salva il diario di oggi sul dispositivo","expenses":"Spese e pagamenti","expensesHint":"Scegli una voce e indica l’importo","expenseKind":"Voce di spesa","expenseAmount":"Importo (€)","expenseNote":"Nota (solo per Altre spese)","notePlaceholder":"Es. riparazione lavatrice","addExpense":"Aggiungi spesa","updateExpense":"Salva modifica","cancelEdit":"Annulla modifica","dayTotal":"Totale registrato oggi","noExpenses":"Nessuna spesa registrata","other":"Altri pensieri e note","otherHint":"Qualcosa che vuoi raccontare","otherPlaceholder":"Oggi è successo... Puoi anche usare il microfono della tastiera.","voiceStart":"🎙 Dettatura","voiceStop":"■ Ferma","voiceUnsupported":"Puoi usare il microfono della tastiera del telefono.","saveStatus":"Salvataggio locale automatico","saveOK":"Salvato su questo dispositivo","saveFail":"Non è stato possibile salvare! Esporta una copia e verifica il browser.","btnCopy":"Copia per ChatGPT","copyNote":"Copia il diario e incollalo tu in ChatGPT: non è una sincronizzazione automatica.","copyOK":"Testo copiato","copyFail":"Seleziona e copia il testo manualmente.","historyTitle":"Giorni registrati","historyNone":"Nessun diario salvato","viewDay":"Apri il giorno","chartsTitle":"I tuoi dati","chartNote":"Grafici basati soltanto su quello che è stato registrato. I vuoti non sono zeri.","foodChart":"Pasti annotati negli ultimi 7 giorni","foodChartDesc":"Numero di pasti con almeno un alimento scritto o selezionato.","spendChart":"Spese registrate negli ultimi 7 giorni","spendCategory":"Spese per categoria (mese selezionato)","ratingChart":"Autovalutazioni degli ultimi 14 giorni","sleepChart":"Intervallo fra letto e risveglio","sleepChartDesc":"Intervallo di orario, non ore effettivamente dormite.","noChart":"Non ci sono ancora dati sufficienti.","nutritionNote":"Le quantità di proteine, verdure e frutta non vengono stimate dai soli nomi dei piatti. La valutazione nutrizionale non è attiva in questa versione.","settingsTitle":"Dati e backup","localNotice":"La bozza resta in questo browser. Tocca «Salva diario» per salvarla in Notion e fare una copia su Google Drive.","backup":"Esporta backup JSON","csv":"Esporta CSV (per grafici)","import":"Importa backup","importWarning":"L’importazione aggiunge solo giorni mancanti; non sovrascrive i giorni già salvati.","privacy":"Per proteggere i dati personali non condividere i backup senza consenso.","deleteDay":"Elimina il diario di questa data","deleteConfirm":"Eliminare definitivamente il diario selezionato? Esporta prima un backup se serve.","importConfirm":"Importare i giorni assenti e le opzioni personalizzate?","importSuccess":"Importazione completata","importError":"File non valido o impossibile da importare","expenseError":"Inserisci un importo valido, maggiore di zero, con massimo due decimali.","noSummary":"Nessun dato","unknown":"Non indicato","newOption":"La voce è stata aggiunta alle opzioni","savedLabel":"Dati sul dispositivo","mealRecorded":"Pasti annotati","expCount":"Spese registrate","legacy":"Dati precedenti V1 importati (controlla i dettagli).","deleteExpense":"Eliminare questa spesa?","menuEdit":"Modifica","menuRemove":"Elimina","install":"Per usarla come app: pubblica la versione PWA in HTTPS e aggiungila alla schermata Home.","copyHeader":"Diario PIANO PIANO","importV1":"Puoi anche importare un backup JSON della V1. I dati originali della V1 non vengono modificati."}};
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
// Stable UUID for an identical complete diary payload. A changed payload has a new
// revision ID; the server must separately upsert the canonical diary by date.
async function revisionId(payload){
 const bytes=new TextEncoder().encode('cara-tao-diary-revision-v1\n'+JSON.stringify(payload));
 const hash=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)).slice(0,16);
 hash[6]=(hash[6]&15)|64;
 hash[8]=(hash[8]&63)|128;
 const hex=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
async function sync(record,day,entry,persist,request,makeId){
 const nextPayload=diaryPayload(record,day);
 if(!entry.pending){
  if(entry.last===JSON.stringify(nextPayload)&&entry.receipt?.backup==='done')return 'duplicate';
  entry.pending={...nextPayload,id:await makeId(nextPayload)};
  if(!persist())return 'storage';
 }
 if(!persist())return 'storage';
 const pending=entry.pending;
 try{
  let result=await request('lookup',pending);
  if(result?.status==='missing'){
   if(result.id!==pending.id)return 'uncertain';
   result=await request('save',pending);
  }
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
root.CaraProductionSync={diaryPayload,sync,revisionId};
})(typeof window!=='undefined'?window:globalThis);
