'use strict';

const excelFields={
 status:['Situação atual','Situação','Status da portabilidade','Status'],
 date:['Data da tratativa','Data de tratativa'],
 due:['Previsão ou próximo retorno','Previsão','Próximo retorno'],
 note:['Motivo','Motivo da negativa','Observação'],
 time:['Hora da tratativa','Horário da tratativa']
};
const excelStates=new Map([
 ['sms enviado','SMS enviado'],['sms reenviado','SMS reenviado'],
 ['portado','Portada'],['portabilidade concluida','Portada'],['portada','Portada'],['linha portada','Portada'],['concluida','Portada'],
 ['portabilidade negada','Negada'],['negado','Negada'],['negada','Negada'],['erro de portabilidade','Negada'],
 ['aguardando aceite','Aguardando aceite'],['pendente','Pendente'],
 ['spn solicitado','SPN solicitado'],['limpeza aberta','SPN solicitado'],['limpeza de spn refeita','SPN solicitado'],['limpeza de spn aberta','SPN solicitado'],
 ['spn liberado','SPN liberado'],['limpeza de spn feita','SPN liberado']
]);
let excelHandle=null,excelFileName='',excelSyncBusy=false,excelReadBusy=false,excelVersion='',excelFailureCount=0;

function excelStatus(message){
 const node=$('excelSyncStatus');
 node.hidden=false;
 node.textContent=message;
}
function excelBatch(fileName){
 const name=normalize(fileName);
 const latest=[...batches].reverse();
 return latest.find(batch=>normalize(batch.name).split(' · ')[0]===name)||
  (isNovemberFile(name)?latest.find(batch=>isNovemberFile(batch.name)):undefined);
}
function excelColumns(head){
 const keys=head.map(columnKey);
 return Object.fromEntries(Object.entries(excelFields).map(([key,aliases])=>
  [key,aliases.map(value=>keys.indexOf(columnKey(value))).find(index=>index>=0)??-1]));
}
function excelDate(raw){
 const number=Number(raw);
 if(/^\d{5}(?:\.\d+)?$/.test(raw)&&number<100000)return shiftDate('1899-12-30',Math.floor(number));
 return importFlowDate(raw);
}
function excelTime(raw){
 if(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(raw))return raw.slice(0,5);
 if(/^0(?:\.\d+)?$/.test(raw)){
  const minutes=Math.min(1439,Math.round(Number(raw)*1440));
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
 }
 return '';
}
function excelLineKey(ref,phone){return normalize(ref)+':'+phone}

function excelTransition(line,entry){
 const {state,date,due,note,at}=entry;
 const flow={...line.flow,reviewStatus:state,reviewDue:due,reviewNote:note};
 const next={...line,flow};
 switch(state){
  case 'Portada':
   next.stage=line.stage==='Ativada'?'Ativada':'Portada';next.intakeReview='';break;
  case 'Negada':
   next.stage=correctionStage;next.sms='';next.intakeReview='';
   flow.divergences=[...(flow.divergences||[]),{at:at||date+'T12:00:00-03:00',reason:note}];
   delete flow.smsAt;delete flow.acceptedAt;delete flow.remindedAt;
   break;
  case 'SPN solicitado':
   next.stage=state;next.sms='';next.intakeReview='';
   flow.spnAt=at;flow.smsDueAt=afterHours(at,noticeSettings.smsHours);
   flow.attempts=[...new Set([...(flow.attempts||[]),at])];
   delete flow.smsAt;delete flow.acceptedAt;delete flow.remindedAt;delete flow.releasedAt;
   break;
  case 'SPN liberado':
   next.stage=state;next.intakeReview='';flow.releasedAt=at||date+'T12:00:00-03:00';break;
  case 'SMS enviado':case 'SMS reenviado':{
   const kind=state==='SMS reenviado'?'resend':'send';
   next.stage='SMS enviado';next.sms=date;next.intakeReview='';
   flow.smsAt=date;
   const attempts=flow.smsAttempts||(line.sms?[{date:line.sms,kind:'send'}]:[]);
   flow.smsAttempts=attempts.some(x=>x.date===date&&x.kind===kind)?attempts:[...attempts,{date,kind}];
   if(line.sms!==date||line.stage!=='SMS enviado'){
    delete flow.acceptedAt;delete flow.remindedAt;
   }
   break;
  }
  case 'Pendente':case 'Aguardando aceite':
   if(line.stage==='Conferir cedente')next.intakeReview='pending';
   break;
 }
 return next;
}

function applyExcelRows(input,batch){
 const header=input.slice(0,15).findIndex(row=>{const map=detectColumns(row);return map.ref>=0&&map.phone>=0});
 if(header<0)throw Error('Não achei as colunas de pedido e linha na aba vinculada.');
 const base=detectColumns(input[header]),map=excelColumns(input[header]);
 if(map.status<0||map.date<0)return {message:'Vínculo pronto. Crie as colunas Situação atual e Data da tratativa no Excel e salve.'};
 const indexedOrders=new Map(data.map(order=>[order.id,order]));
 const linked=new Map();
 for(const link of batch.links.flat()){
  const order=indexedOrders.get(link.orderId),line=order?.lines.find(l=>l.id===link.lineId);
  if(line)linked.set(excelLineKey(order.ref,line.phone),{order,line});
 }
 const changes=new Map(),conflicts=new Set(),issues=[];
 for(const [index,row] of input.slice(header+1).entries()){
  const value=key=>String(row[map[key]]??'').trim();
  if(!value('status'))continue;
  const ref=String(row[base.ref]??'').trim();
  const phones=importedPhones(String(row[base.phone]??''));
  const targets=phones.map(phone=>linked.get(excelLineKey(ref,phone)));
  const issue=message=>issues.push('Linha '+(header+index+2)+' da aba: '+message);
  if(!targets.length||targets.some(target=>!target)){issue('pedido ou telefone sem vínculo; importe a linha primeiro');continue}
  const status=excelStates.get(columnKey(value('status'))),date=excelDate(value('date')),due=excelDate(value('due'));
  const note=value('note'),time=excelTime(value('time'));
  const cnpj=digits(row[base.cnpj]);
  if(cnpj&&targets.some(target=>target.order.cnpj&&digits(target.order.cnpj)!==cnpj.padStart(14,'0'))){issue('CNPJ divergente do pedido vinculado');continue}
  if(!status){issue('situação não reconhecida: “'+value('status')+'”');continue}
  if(!date||date>today()){issue('informe uma data da tratativa válida');continue}
  if(value('due')&&!due){issue('confira a data de previsão ou retorno');continue}
  if(status==='Negada'&&!note){issue('informe o motivo da negativa');continue}
  if(status==='SPN solicitado'&&!time){issue('informe a hora da tratativa para calcular o prazo da limpeza de SPN');continue}
  const at=time?new Date(date+'T'+time+':00-03:00').toISOString():'';
  if(at&&at>new Date().toISOString()){issue('a hora da tratativa está no futuro');continue}
  const entry={state:status,date,due,note,at};
  const signature=JSON.stringify(entry);
  for(const target of targets){
   const {order,line}=target,key=operationKey(order,line);
   if(changes.has(key)&&changes.get(key).signature!==signature){conflicts.add(key);issue('situações divergentes para o mesmo pedido e linha');}
   changes.set(key,{...target,entry,signature});
  }
 }
 const pending=new Map();
 for(const [key,{order,line,entry,signature}] of changes){
  if(conflicts.has(key)||line.excelSync?.signature===signature)continue;
  if(line.excelSync?.date>entry.date){issues.push('Pedido '+order.ref+' · tratativa anterior à última sincronizada.');continue}
  if(!pending.has(order.id))pending.set(order.id,new Map());
  pending.get(order.id).set(line.id,{entry,signature});
 }
 let count=0,negatives=0;
 const applied=[];
 const now=new Date().toISOString();
 const next=data.map(order=>{
  const work=pending.get(order.id);
  if(!work)return order;
  const notes=[],movements=[];
  const lines=order.lines.map(line=>{
   const change=work.get(line.id);
   if(!change)return line;
   const {entry,signature}=change;
   const updated=excelTransition(line,entry);
   const sameEvent=line.excelSync?.date===entry.date&&line.excelSync?.state===entry.state;
   updated.excelSync={signature,date:entry.date,state:entry.state};
   notes.push('Linha '+line.phone+' · '+entry.state+' em '+br(entry.date)+(entry.note?' · '+entry.note:'')+'.');
   const sms=!sameEvent&&(entry.state==='SMS enviado'?'send':entry.state==='SMS reenviado'?'resend':'');
   movements.push({lineId:line.id,stage:updated.stage,review:entry.state,date:entry.date,sms:sms||'',reason:entry.note});
   applied.push({orderId:order.id,lineId:line.id,client:order.client,ref:order.ref,phone:line.phone,state:entry.state,date:entry.date,supervisor:operationLineSupervisors(order,line)[0]||''});
   count++;
   if(entry.state==='Negada'&&!sameEvent)negatives++;
   return updated;
  });
  return {...order,lines,events:[...(order.events||[]),{at:now,kind:'Sincronização do Excel',text:notes.join('\n'),movements}]};
 });
 if(count&&!commit(next,''))throw Error('A sincronização não pôde ser salva no navegador.');
 const message=count+' linha(s) atualizada(s).'+(negatives?' '+negatives+' negativa(s) para comunicar por e-mail.':'')+(issues.length?' '+issues.length+' ocorrência(s).':'');
 return {message,issues,applied};
}

function showExcelChanges(entries,fileName){
 if(!entries?.length)return;
 const container=$('excelSyncResults');
 $('excelSyncChanges').hidden=false;
 container.innerHTML=entries.map((entry,index)=>
  '<div class="excel-change"><strong>'+escape(entry.client||postOrderLabel(entry.ref))+'</strong><small>'+
  escape(postOrderLabel(entry.ref)+' · Final '+entry.phone.slice(-4)+' · '+spnStageLabel(entry.state)+' · '+br(entry.date)+(entry.supervisor?' · '+entry.supervisor:''))+
  '</small><div class="actions"><button type="button" data-excel-order="'+index+'">Ver pedido</button>'+
  (entry.supervisor?'<button type="button" data-excel-report="'+index+'">Preparar e-mail</button>':'')+'</div></div>').join('');
 container.querySelectorAll('[data-excel-order]').forEach(button=>button.onclick=()=>{
  const entry=entries[Number(button.dataset.excelOrder)];
  const order=data.find(o=>o.id===entry.orderId);
  if(!order)return showValidation('O pedido não está mais na fila.');
  $('operationSearch').value=order.ref;
  $('operationRequester').value='';$('operationDue').value='';$('operationBatch').value='';
  smsQueueOnly=false;operationGroup='';activeOperation=order.id;renderOperations();
  $('operationDetail').scrollIntoView({block:'nearest'});
 });
 container.querySelectorAll('[data-excel-report]').forEach(button=>button.onclick=()=>{
  const entry=entries[Number(button.dataset.excelReport)];
  showSupervisorReport({supervisor:entry.supervisor,date:entry.date,november:isNovemberFile(fileName)});
 });
}

async function readLinkedExcel(file,manual){
 if(excelSyncBusy)return;
 if(!/\.xlsx$/i.test(file.name)){excelStatus('Selecione uma planilha .xlsx.');return}
 excelSyncBusy=true;
 try{
  const version=[file.name,file.lastModified,file.size].join(':');
  if(!manual&&version===excelVersion)return;
  const batch=excelBatch(file.name);
  if(!batch){
   if(manual)importDialog(portfolios[1],file,original=>readLinkedExcel(original,true));
   else excelStatus('Vínculo autorizado. Importe o lote neste endereço para sincronizar as situações.');
   return;
  }
  const sheets=await workbook(file);
  const sheetName=batch.name.split(' · ').slice(1).join(' · ');
  const sheet=sheetName?sheets.find(s=>s.name===sheetName):sheets[0];
  if(!sheet)throw Error('A aba importada não foi encontrada. Confira o nome da aba no Excel.');
  const result=applyExcelRows(await sheet.get(),batch);
  excelVersion=version;excelFailureCount=0;
  const details=result.issues?.slice(0,3).join(' ');
  excelStatus((excelHandle?'Excel vinculado · ':'Leitura manual · ')+file.name+' · '+result.message+(details?' '+details:''));
  $('excelLink').textContent=excelHandle?.kind==='file'?'Trocar arquivo vinculado':'Vincular Excel';
  if(result.applied?.length){showExcelChanges(result.applied,file.name);$('excelSyncChanges').open=true;}
  else if($('excelSyncChanges').hidden){
   const orders=new Map(data.map(o=>[o.id,o]));
   const saved=batch.links.flat().flatMap(link=>{
    const order=orders.get(link.orderId),line=order?.lines.find(l=>l.id===link.lineId);
    return line?.excelSync?[{orderId:order.id,lineId:line.id,client:order.client,ref:order.ref,phone:line.phone,state:line.excelSync.state,date:line.excelSync.date,supervisor:operationLineSupervisors(order,line)[0]||''}]:[];
   }).sort((a,b)=>b.date.localeCompare(a.date));
   showExcelChanges(saved.slice(0,30),file.name);
  }
  if(manual&&details)showValidation(details);
 }catch(error){
  excelStatus('Não foi possível sincronizar. Salve no Excel e tente de novo. '+error.message);
 }finally{excelSyncBusy=false}
}

async function excelBindingStore(mode,action){
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('dckbase-excel-vinculo',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('vinculo');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('vinculo',mode),request=action(tx.objectStore('vinculo'));
   tx.oncomplete=()=>resolve(request.result);
   tx.onerror=()=>reject(tx.error);
   tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close()}
}

function setExcelBinding(handle,fileName=''){
 excelHandle=handle;excelFileName=fileName;excelVersion='';excelFailureCount=0;
 $('excelManualRead').hidden=false;
 const binding={handle,fileName};
 excelBindingStore('readwrite',store=>store.put(binding,'ativo')).catch(()=>{});
}

async function syncExcelHandle(manual){
 if(excelSyncBusy||excelReadBusy||!excelHandle)return;
 excelReadBusy=true;
 const handle=excelHandle;
 try{
  const permission=manual&&handle.requestPermission?await handle.requestPermission({mode:'read'}):
   handle.queryPermission?await handle.queryPermission({mode:'read'}):'granted';
  if(permission!=='granted'){
   excelStatus('Vínculo aguardando permissão. Clique em Sincronizar agora para liberar a leitura.');
   return;
  }
  const fileHandle=handle.kind==='directory'?await handle.getFileHandle(excelFileName):handle;
  const file=await fileHandle.getFile();
  if(handle===excelHandle)await readLinkedExcel(file,manual);
 }catch(error){
  excelFailureCount++;
  if(manual||excelFailureCount>=3)excelStatus('A leitura do arquivo falhou. Salve no Excel e verifique o vínculo. '+error.message);
 }finally{excelReadBusy=false}
}
$('excelLink').onclick=async()=>{
 if(!window.showOpenFilePicker){
  excelStatus('Leitura contínua indisponível neste navegador. Abra o painel no Chrome ou use a seleção manual.');
  $('excelSyncFile').click();
  return;
 }
 try{
  const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Planilha do Excel',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});
  if(!handle)return;
  setExcelBinding(handle);
  await syncExcelHandle(true);
 }catch(error){
  if(error.name!=='AbortError')excelStatus('O navegador não liberou a leitura contínua. Abra o painel pelo endereço local do servidor ou use a leitura manual.');
 }
};
$('excelLinkFolder').onclick=async()=>{
 if(!window.showDirectoryPicker)return excelStatus('O navegador não oferece vínculo por pasta. Use o Chrome ou faça a leitura manual.');
 try{
  const folder=await window.showDirectoryPicker({mode:'read'});
  const files=[];
  for await(const [name,handle] of folder.entries()){
   if(handle.kind==='file'&&!name.startsWith('~$')&&/\.xlsx$/i.test(name)&&excelBatch(name))files.push(name);
  }
  if(!files.length)return excelStatus('A pasta não contém o XLSX do lote importado. Confira a pasta onde o Excel salva o arquivo.');
  const selected=batches.find(batch=>batch.id===$('operationBatch').value)?.name.split(' · ')[0];
  const exact=files.find(name=>name===selected);
  if(exact||files.length===1){
   setExcelBinding(folder,exact||files[0]);
   await syncExcelHandle(false);
   return;
  }
  const dialog=$('bulkDialog');
  dialog.innerHTML='<div class="row between"><h2>Escolher o XLSX da pasta</h2><form method="dialog"><button>Cancelar</button></form></div>'+
   '<label>Planilha<select id="excelFolderFile">'+options(files,files[0])+'</select></label>'+
   '<div class="actions"><button type="button" class="primary" id="confirmExcelFolder">Vincular planilha</button></div>';
  $('confirmExcelFolder').onclick=()=>{
   setExcelBinding(folder,$('excelFolderFile').value);dialog.close();syncExcelHandle(false);
  };
  dialog.showModal();
 }catch(error){
  if(error.name!=='AbortError')excelStatus('O navegador não liberou a pasta. Confira a permissão ou use a leitura manual.');
 }
};
$('excelSync').onclick=()=>excelHandle?syncExcelHandle(true):$('excelSyncFile').click();
$('excelManualRead').onclick=()=>$('excelSyncFile').click();
$('excelSyncFile').onchange=event=>{
 const file=event.target.files[0];event.target.value='';
 if(file)readLinkedExcel(file,true);
};
setInterval(()=>{if(excelHandle)syncExcelHandle(false)},2000);
window.addEventListener('focus',()=>{if(excelHandle)syncExcelHandle(false)});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&excelHandle)syncExcelHandle(false);
});
if(typeof indexedDB!=='undefined'){
 excelBindingStore('readonly',store=>store.get('ativo')).then(binding=>{
  if(excelHandle||!binding?.handle)return;
  excelHandle=binding.handle;excelFileName=binding.fileName;
  $('excelManualRead').hidden=false;
  syncExcelHandle(false);
 }).catch(()=>{});
}
