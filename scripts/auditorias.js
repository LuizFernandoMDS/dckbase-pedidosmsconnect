'use strict';
const auditPdfStates=['Pendente','Recontato','Aprovada','Com divergência'];
let auditPDFs=[], auditDB, auditLoadError='';
function auditDatabase(){
 if(!auditDB)auditDB=new Promise((resolve,reject)=>{
  const request=indexedDB.open('dckbase-auditorias-pdf',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('auditorias',{keyPath:'id'});
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return auditDB;
}
async function auditStore(mode,action){
 const db=await auditDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('auditorias',mode),req=action(tx.objectStore('auditorias'));
  tx.oncomplete=()=>resolve(req.result);
  tx.onabort=()=>reject(tx.error??req.error);
 });
}
const cnpjDisplay=n=>digits(n).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5');
const auditTimestamp=d=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(d));
function auditCallDates(record){
 const oldDate=e=>{
  const m=(e.text||'').match(/Ligação em (\d{2})\/(\d{2})\/(\d{4})\./);
  return m?m[3]+'-'+m[2]+'-'+m[1]:'';
 };
 return [record.callDate,...record.events.map(e=>e.callDate||oldDate(e))].filter(Boolean);
}
function filterAuditInbox(records,{q,from,to,dateKey,status,signature}){
 const inRange=date=>!!date&&(!from||date>=from)&&(!to||date<=to);
 return records.filter(r=>
  (!status||status===r.status)&&
  (!signature||signature===(r.signature??auditSignatureStates[0]))&&
  (!(from||to)||(dateKey==='call'?auditCallDates(r):[r.receivedDate]).some(inRange))&&
  matchesQueue(q,[r.cliente,r.consultor,r.cnpj,r.status,r.signature??auditSignatureStates[0],r.filename,r.divergenceType],[r.cnpj])
 ).sort((a,b)=>(dateKey==='call'?(b.callDate||'').localeCompare(a.callDate||''):0)||b.receivedAt.localeCompare(a.receivedAt));
}
const auditDivergences=['Produtos (planos vendidos)','Endereço da instalação','Outra divergência'];
function renderAuditInbox(q){
 $('auditCount').textContent=auditPDFs.filter(r=>['Pendente','Recontato'].includes(r.status)).length;
 renderWorkspaceSummary([
  ['ready','check','Aprovadas',auditPDFs.filter(r=>r.status==='Aprovada').length],
  ['waiting','clock','Pendentes e recontatos',auditPDFs.filter(r=>['Pendente','Recontato'].includes(r.status)).length],
  ['issue','alert','Com divergência',auditPDFs.filter(r=>r.status==='Com divergência').length]
 ]);
 bindWorkspaceDetails([],r=>r.id,()=>'', 'Receba um PDF para acompanhar a auditoria.');
 const summary=$('auditFilterSummary');summary.textContent='';
 if(auditLoadError){$('results').textContent=auditLoadError;return}
 const rows=filterAuditInbox(auditPDFs,{q});
 summary.textContent=rows.length+' de '+auditPDFs.length+' auditoria(s).';
 setQueueClear(rows.length,'Os PDFs e os registros de auditoria exibidos serão excluídos deste navegador.',async()=>{
  const ids=new Set(rows.map(r=>r.id));
  await auditStore('readwrite',store=>{
   let request;
   for(const id of ids)request=store.delete(id);
   return request;
  });
  auditPDFs=auditPDFs.filter(r=>!ids.has(r.id));
  $('notice').textContent='';
  showSuccess('Fila de auditorias limpa.');
 });
 $('results').innerHTML=rows.length?'<table><thead><tr><th>Cliente / CNPJ</th><th>Consultor</th><th>Recebido</th><th>Data da ligação</th><th>Situação</th><th>Arquivos</th><th></th></tr></thead><tbody>'+
 rows.map(r=>'<tr><td>'+workspaceRecord(r.cliente||'Razão social a informar')+ '<br><small>'+cnpjDisplay(r.cnpj)+'</small></td><td>'+escape(r.consultor)+'</td><td>'+br(r.receivedDate)+'</td><td>'+(br(r.callDate)||'—')+'</td><td>'+badge(r.status,r.status==='Aprovada'?'good':r.status==='Com divergência'?'due':'')+'<br><small>Assinatura · '+escape(r.signature??auditSignatureStates[0])+'</small></td><td><button type="button" data-view-audit="'+escape(r.id)+'">Abrir PDF</button></td><td><button type="button" data-edit-audit="'+escape(r.id)+'">Registrar ligação</button></td></tr>').join('')+
 '</tbody></table>':'<div class="empty"><div><strong>'+(auditPDFs.length?'Nenhum resultado':'Nenhum roteiro recebido')+'</strong><small>'+(auditPDFs.length?'Confira o período, situação e termos da busca.':'Receba o PDF emitido pelo gerador para iniciar a auditoria.')+'</small></div></div>';
 bindWorkspaceDetails(rows,r=>r.id,r=>workspaceDetailTitle(r.cliente||'Auditoria')+
  workspacePeople([['CNPJ',cnpjDisplay(r.cnpj)],['Consultor',r.consultor],['Situação',r.status],...(r.divergenceType?[['Divergência',r.divergenceType]]:[]),['Assinatura',r.signature??auditSignatureStates[0]],['Recebido em',br(r.receivedDate)],['Última ligação',br(r.callDate)]])+
  '<h3>Histórico da auditoria</h3>'+operationTimeline(r.events), 'Selecione uma auditoria para consultar as ligações.');
 $('results').querySelectorAll('[data-view-audit]').forEach(b=>b.onclick=()=>viewAuditPDF(auditPDFs.find(r=>r.id===b.dataset.viewAudit)));
 $('results').querySelectorAll('[data-edit-audit]').forEach(b=>b.onclick=()=>editAuditPDF(auditPDFs.find(r=>r.id===b.dataset.editAudit),false));
}
function viewAuditPDF(r){
 const url=URL.createObjectURL(r.pdf);
 const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
}
function downloadAuditPDF(r){
 const url=URL.createObjectURL(r.pdf),link=document.createElement('a');
 link.href=url;link.download=r.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const auditSignatureStates=['Sem confirmação','Pendente','Confirmada'];
async function readAuditPDF(file){
 if(file.size>20e6)throw Error('O PDF deve ter até 20 MB.');
 const header=await file.slice(0,8).text();
 if(!header.startsWith('%PDF-'))throw Error('Selecione um documento PDF válido.');
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const tail=await file.slice(Math.max(0,file.size-65536)).text();
 const encoded=tail.match(/(?:^|\n)%DCKBASE-AUDIT-1 ([A-Za-z0-9+/=]{1,12000})\r?\n/)?.[1];
 let meta;
 if(encoded){
  try{
   const parsed=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))));
   if(strings(parsed,['id','cliente','cnpj','consultor','issuedOn'])&&idOk(parsed.id)&&parsed.id.length<=80&&parsed.cliente.length<=300&&parsed.consultor.length<=300&&/^\d{2}\/\d{2}\/\d{4}$/.test(parsed.issuedOn))meta=parsed;
  }catch{}
 }
 return {id:meta?.id??hash,hash,cliente:meta?.cliente??'',cnpj:validCNPJ(meta?.cnpj)?meta.cnpj:'',consultor:meta?.consultor??'',issuedOn:meta?.issuedOn??'',filename:file.name,pdf:file,receivedAt:new Date().toISOString(),receivedDate:today(),status:'Pendente',signature:auditSignatureStates.includes(meta?.assinatura)?meta.assinatura:auditSignatureStates[0],callDate:'',notes:'',events:[]};
}
const paymentChoices=['Sem registro','Boleto','Débito automático'];
const bankFields=['bank','branch','account','paymentNote'];
function paymentHandoff(audit){
 return [
  'Solicitação de alteração da forma de pagamento',
  'Cliente: '+audit.cliente,
  'CNPJ: '+cnpjDisplay(audit.cnpj),
  audit.callDate?'Ligação: '+br(audit.callDate):'',
  'O cliente solicitou débito automático em substituição ao boleto durante a auditoria.',
  'Banco: '+audit.bank,
  'Agência: '+audit.branch,
  'Conta: '+audit.account,
  audit.paymentNote?'Observação: '+audit.paymentNote:'',
  'Por favor, registre a solicitação e confirme o retorno.'
 ].filter(Boolean).join('\n');
}

function editAuditPDF(record,intake){
 const dialog=$('auditIntakeDialog');
 dialog.innerHTML='<form id="auditIntakeForm"><div class="row between"><h2>'+(intake?'Conferir roteiro recebido':'Auditoria por ligação')+'</h2><button id="closeAuditIntake" type="button">Fechar</button></div>'+
 '<p>'+escape(record.filename)+(record.issuedOn?' · Emitido em '+escape(record.issuedOn):'')+'</p>'+
 (intake&&(!record.cliente||!record.cnpj)?'<p>Complete a identificação antes de salvar na fila.</p>':'')+
 '<div class="actions"><button id="viewAuditIntake" type="button">Abrir roteiro</button><button id="downloadAuditIntake" type="button">Baixar PDF</button></div><div class="grid">'+
 field('Razão social','cliente',record.cliente,'text','required maxlength="300"')+field('CNPJ','cnpj',cnpjDisplay(record.cnpj),'text','required inputmode="numeric"')+
 field('Consultor / origem da demanda','consultor',record.consultor,'text','maxlength="300"')+
 '<label>Situação<select name="status" id="auditStatusInput">'+options(auditPdfStates,record.status)+'</select></label>'+
 '<label>Assinatura<select name="signature">'+options(auditSignatureStates,record.signature??auditSignatureStates[0])+'</select></label>'+
 field('Data da ligação','callDate',record.callDate,'date','max="'+today()+'"')+
 '<fieldset class="wide"><legend>Forma de pagamento confirmada</legend>'+
 '<label>Escolha do cliente<select name="payment" id="auditPayment">'+options(paymentChoices,record.payment??paymentChoices[0])+'</select></label>'+
 '<div id="auditDebitFields"'+(record.payment==='Débito automático'?'':' hidden')+'><div class="grid">'+
 field('Banco','bank',record.bank??'','text','maxlength="80"')+
 field('Agência','branch',record.branch??'','text','maxlength="24"')+
 field('Conta com dígito','account',record.account??'','text','maxlength="32"')+
 '<label class="wide">Observação sobre o débito automático<textarea name="paymentNote" maxlength="1000">'+escape(record.paymentNote??'')+'</textarea></label></div>'+
 '<button id="auditCopyPayment" type="button">Copiar repasse ao solicitante</button><p id="auditPaymentStatus" role="status"></p></div></fieldset>'+
 '<label class="wide" id="auditDivergenceField"'+(record.status==='Com divergência'?'':' hidden')+'>Tipo de divergência<select name="divergenceType"><option value="">Selecione</option>'+options(auditDivergences,record.divergenceType)+'</select></label>'+
 '<label class="wide">Observações<textarea name="notes" maxlength="12000">'+escape(record.notes)+'</textarea></label></div>'+
 (record.events.length?'<details><summary>Histórico de registros</summary><ol class="timeline">'+record.events.slice().reverse().map(e=>'<li><small>'+auditTimestamp(e.at)+' · '+escape(e.status)+'</small><div>'+escape(e.text)+'</div></li>').join('')+'</ol></details>':'')+
 '<div class="actions"><button id="saveAuditIntake" class="primary">'+(intake?'Salvar na fila':'Salvar auditoria')+'</button></div><p id="auditIntakeError" role="alert"></p></form>';
 $('closeAuditIntake').onclick=()=>dialog.close();
 $('viewAuditIntake').onclick=()=>viewAuditPDF(record);
 $('downloadAuditIntake').onclick=()=>downloadAuditPDF(record);
 const debit=$('auditDebitFields');
 $('auditStatusInput').onchange=()=>{
  $('auditDivergenceField').hidden=$('auditStatusInput').value!=='Com divergência';
 };
 $('auditPayment').onchange=()=>{debit.hidden=$('auditPayment').value!=='Débito automático'};
 const readPayment=form=>{
  const payment=String(form.get('payment')??paymentChoices[0]);
  return {payment,...Object.fromEntries(bankFields.map(key=>[key,payment==='Débito automático'?String(form.get(key)??'').trim():'']))};
 };
 $('auditCopyPayment').onclick=async()=>{
  const f=new FormData($('auditIntakeForm'));
  const draft={...readPayment(f),cliente:String(f.get('cliente')).trim(),cnpj:digits(f.get('cnpj')),callDate:String(f.get('callDate')??'')};
  const status=$('auditPaymentStatus');
  status.textContent='';
  if(!draft.cliente||!validCNPJ(draft.cnpj)||bankFields.slice(0,3).some(key=>!draft[key])){
   status.textContent='Preencha razão social, CNPJ, banco, agência e conta para gerar o repasse.';
   return;
  }
  const message=paymentHandoff(draft);
  try{
   await navigator.clipboard.writeText(message);
   status.textContent='Repasse copiado.';
  }catch{
   const copy=document.createElement('textarea');
   copy.readOnly=true;
   copy.value=message;
   copy.setAttribute('aria-label','Texto para copiar');
   status.append(copy);
   copy.select();
  }
 };
 $('auditIntakeForm').onsubmit=async e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget), next={...record,events:[...record.events]};
  for(const k of ['cliente','cnpj','consultor','status','signature','callDate','notes'])next[k]=String(f.get(k)??'').trim();
  next.divergenceType=next.status==='Com divergência'?String(f.get('divergenceType')||''):'';
  Object.assign(next,readPayment(f));
  next.cnpj=digits(next.cnpj);
  const fail=msg=>{$('auditIntakeError').textContent=msg;showValidation(msg)};
  if(!next.cliente)return fail('Preencha a razão social.');
  if(!validCNPJ(next.cnpj))return fail('Confira o CNPJ.');
  if(next.status!=='Pendente'&&!next.callDate){fail('Informe a data da ligação ou da tentativa de contato.');return}
  if(next.status==='Com divergência'&&!auditDivergences.includes(next.divergenceType))return fail('Selecione o tipo de divergência.');
  if(next.status==='Com divergência'&&!next.notes){fail('Descreva a divergência nas observações.');return}
  const save=$('saveAuditIntake');save.disabled=true;
  const changes=['cliente','cnpj','consultor'].some(k=>next[k]!==record[k]);
  const paymentChanged=['payment',...bankFields].some(key=>(next[key]??'')!==(record[key]??(key==='payment'?paymentChoices[0] : '')));
  if(intake||changes||paymentChanged||['status','signature','callDate','notes','divergenceType'].some(k=>next[k]!== (record[k]??''))){
   const detail=intake?(next.consultor?'Roteiro recebido de '+next.consultor+'.':'Roteiro recebido.'):changes?'Dados de identificação revisados.':'Resultado registrado.';
   next.events.push({at:new Date().toISOString(),status:next.status,callDate:next.callDate,text:[detail,next.divergenceType?'Divergência: '+next.divergenceType+'.':'',next.signature!==(record.signature??auditSignatureStates[0])?'Assinatura: '+next.signature+'.':'',next.callDate?'Ligação em '+br(next.callDate)+'.':'',paymentChanged?'Forma de pagamento: '+next.payment+'.':'',next.notes].filter(Boolean).join('\n')});
  }
  try{
   await auditStore('readwrite',store=>intake?store.add(next):store.put(next));
   auditPDFs=intake?[next,...auditPDFs]:auditPDFs.map(r=>r.id===next.id?next:r);
   dialog.close();render();$('notice').textContent=intake?'Roteiro salvo na fila de auditoria.':'Auditoria atualizada.';
  }catch(err){fail(err?.name==='ConstraintError'?'Este roteiro já foi recebido.':err?.name==='QuotaExceededError'?'Espaço insuficiente no navegador para salvar os arquivos.':'O navegador não conseguiu salvar a auditoria e os arquivos.');save.disabled=false}
 };
 dialog.showModal();
}
$('auditUpload').onclick=()=>$('auditFile').click();
$('auditFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 const action=$('auditUpload');action.disabled=true;
 try{
  const record=await readAuditPDF(file);
  if(auditPDFs.some(r=>r.id===record.id||r.hash===record.hash))throw Error('Este roteiro já está na fila de auditoria.');
  editAuditPDF(record,true);
 }catch(error){$('notice').textContent=error.message||'Não foi possível ler o PDF.'}
 finally{action.disabled=false}
};
for(const id of ['auditFrom','auditTo','auditSignatureFilter','auditDateField'])$(id).onchange=render;
auditStore('readonly',store=>store.getAll()).then(rows=>{auditPDFs=rows;render()}).catch(()=>{auditLoadError='Não foi possível acessar os PDFs salvos neste navegador.';render()});

render();
