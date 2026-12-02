'use strict';

const documentSlots=[
 {key:'bko',type:'BKO',result:null,run:0},
 {key:'contract',type:'Contrato',result:null,run:0}
];
const appliedDocuments=new Map();
const slotElement=(slot,suffix)=>$(slot.key+suffix);
function setFileStatus(slot,message,state=''){
 const status=slotElement(slot,'Status');
 status.textContent=message;
 status.dataset.state=state;
}
function resetDocumentIntake(){
 for(const slot of documentSlots){
  slot.run++;
  slot.result=null;
  slot.identityError='';
  slotElement(slot,'File').value='';
  slotElement(slot,'Name').textContent='Nenhum PDF selecionado';
  setFileStatus(slot,'');
 }
 appliedDocuments.clear();
 $('documentStatus').textContent='';
}

function businessNameForComparison(name,cnpj){
 const prefix=name.match(/^(\d{2}\.\d{3}\.\d{3}|\d{8})\s+(?=\p{L})/u);
 return prefix&&digits(prefix[1])===digits(cnpj).slice(0,8)?name.slice(prefix[0].length):name;
}

function applyDocuments(){
 const documents=documentSlots.map(slot=>slot.result).filter(Boolean);
 if(!documents.length)return;
 const result=combineDocuments(documents);
 const cnpj=documents.flatMap(doc=>doc.fields.cnpj??[])[0]?.value;
 const simulation=documents.find(doc=>doc.sim)?.sim;
 if(data.cnpj&&(!cnpj||digits(data.cnpj)!==digits(cnpj))||data.simulacao&&(!simulation||norm(data.simulacao)!==norm(simulation))){
  throw new DocumentIdentityError('Importação bloqueada. O PDF não corresponde ao CNPJ ou à simulação do roteiro aberto.');
 }
 const comparable=(key,value)=>key==='valor_total'?cents(value):norm(key==='cliente'?businessNameForComparison(value,cnpj):value).replace(/[^a-z0-9]/g,'');
 const pending=[];
 const keys=new Set([...Object.keys(result.candidates),...appliedDocuments.keys()]);
 // Somente o campo explícito de instalação pode preencher o endereço do roteiro.
 if(result.candidates.tipoServico?.[0].value.includes('banda larga'))keys.add('enderecoCompleto');
 for(const key of keys){
  if(!fields[key]&&key!=='temTV')continue;
  const entries=result.candidates[key]??[];
  const previous=appliedDocuments.get(key);
  const unique=new Set(entries.map(entry=>comparable(key,entry.value)));
  const installation=key==='enderecoCompleto';
  const canRefresh=!reviewedKeys.has(key)&&(!data[key]||previous===data[key]);
  if(unique.size===1){
   const preferred=key==='cliente'?entries.find(entry=>entry.source.startsWith('Contrato')):null;
   const value=(preferred??entries[0]).value;
   if(canRefresh||installation){
    if(installation)reviewedKeys.delete(key);
    data[key]=value;
    appliedDocuments.set(key,value);
    if(key==='valor_total')manualTotal=true;
   }else if(comparable(key,data[key])!==comparable(key,value)){
    pending.push('Confira “'+fields[key]+'”. O valor em '+entries[0].source+' difere do roteiro: '+value+'.');
   }
  }else{
   if(canRefresh||installation&&!reviewedKeys.has(key)){
    data[key]='';
    appliedDocuments.delete(key);
   }
   if(unique.size>1)pending.push('Confira a divergência em “'+fields[key]+'”: '+entries.map(entry=>entry.value+' ('+entry.source+')').filter((item,i,list)=>list.indexOf(item)===i).join(' / ')+'.');
  }
 }
 documentMode=true;
 warnings=[...result.warnings,...pending];
 recognitionIssues=warnings.filter(message=>!message.startsWith('Assinatura sem confirmação'));
 $('documentStatus').textContent=recognitionIssues.length?'Dados reconhecidos aplicados. Confira as pendências na prévia.':'Dados reconhecidos aplicados ao roteiro.';
 draw();
 notifyIssue();
}

async function selectDocument(slot){
 const file=slotElement(slot,'File').files[0], seq=++slot.run;
 slot.result=null;
 slotElement(slot,'Name').textContent=file?.name??'Nenhum PDF selecionado';
 setFileStatus(slot,file?'Lendo PDF…':'');
 if(!file)return;
 clearTimeout(timer);
 if($('rawInput').value.trim()&&$('rawInput').value.trim()!==revision)applyText();
 try{
  const {readPDF}=await import('./pdf-leitura.mjs');
  const pages=await readPDF(file,slot.type==='BKO');
  if(seq!==slot.run)return;
  if(!pages.some(page=>page.trim()))throw Error('PDF sem texto legível. Use o preenchimento manual.');
  slot.result=extractDocuments(pages,slot.type);
  applyDocuments();
  slot.identityError='';
  setFileStatus(slot,'✓ PDF reconhecido · '+pages.length+(pages.length===1?' página':' páginas'),'ok');
 }catch(error){
  if(seq!==slot.run)return;
  slot.result=null;
  const message=error?.name==='PasswordException'?'PDF protegido por senha.':error.message||'Não foi possível ler o PDF.';
  if(error instanceof DocumentIdentityError)slot.identityError=message;
  slotElement(slot,'File').value='';
  setFileStatus(slot,slot.identityError?'PDF bloqueado · selecione o arquivo correto':'Confira este arquivo','error');
  $('documentStatus').textContent=message;
  showValidation(message);
 }
}
for(const slot of documentSlots)slotElement(slot,'File').onchange=()=>selectDocument(slot);
