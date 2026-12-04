'use strict';

const intakeStatuses=['Concluída','Negada','Pendente','SMS já enviado'];
let indexedBatches, supervisorsByLine, sellersByLine, emailOnlyOrders;
function indexIntakeBatches(){
 if(indexedBatches===batches)return;
 indexedBatches=batches;
 supervisorsByLine=new Map();
 sellersByLine=new Map();
 emailOnlyOrders=new Set();
 for(const batch of batches){
  const {seller:sellerColumn,supervisor:supervisorColumn}=detectColumns(batch.rows[0]);
  batch.links.forEach((group,index)=>{
   for(const link of group){
    if(batch.emailOnly)emailOnlyOrders.add(link.orderId);
    const key=link.orderId+':'+link.lineId;
    const seller=link.seller||String(batch.rows[index+1]?.[sellerColumn]||'').trim();
    if(seller)sellersByLine.set(key,seller);
    const supervisor=link.supervisor||String(batch.rows[index+1]?.[supervisorColumn]||'').trim();
    if(!supervisor)continue;
    if(!supervisorsByLine.has(key))supervisorsByLine.set(key,new Set());
    supervisorsByLine.get(key).add(supervisor);
   }
  });
 }
}
function operationLineSupervisors(order,line){
 indexIntakeBatches();
 return [...new Set([line.supervisor,...(supervisorsByLine.get(operationKey(order,line))||[])].filter(Boolean))];
}
function operationLineSeller(order,line){
 indexIntakeBatches();
 return sellersByLine.get(operationKey(order,line))||line.seller||order.seller||'';
}
function operationDivergenceReason(line){
 return String(line.flow?.divergences?.at(-1)?.reason||line.flow?.reviewNote||'').trim();
}
function operationEmailOnly(order){
 indexIntakeBatches();
 return emailOnlyOrders.has(order.id);
}
function requestFilterValue(){return $('operationRequester').value}

function applyIntakeReview(line,status,note,due,smsDate,now){
 if(!['required','pending'].includes(line.intakeReview)||line.stage!=='Conferir cedente')return null;
 const stage=status==='Concluída'?'Portada':status==='Negada'?correctionStage:status==='SMS já enviado'?'SMS enviado':line.stage;
 const flow={...line.flow,reviewAt:now,reviewStatus:status,reviewNote:note,reviewDue:due};
 if(status==='Negada')flow.divergences=[...(flow.divergences||[]),{at:now,reason:note}];
 if(status==='SMS já enviado')flow.smsAt=smsDate;
 return {...line,stage,flow,intakeReview:status==='Pendente'?'pending':'',sms:status==='SMS já enviado'?smsDate:line.sms};
}

function openIntakeReview(items){
 const dialog=$('bulkDialog');
 dialog.innerHTML='<form><div class="row between"><h2>Conferir status no VivoCorp</h2><button id="closeIntakeReview" type="button">Fechar</button></div>'+
 '<p>'+items.length+' linha(s). Registre o resultado já conferido. Para situações diferentes, trate as linhas separadamente.</p>'+
 '<label>Situação<select name="reviewStatus" required>'+options(intakeStatuses,'Pendente')+'</select></label>'+
 '<div id="intakeSmsDate" hidden>'+field('Data do SMS já enviado','smsDate','','date','max="'+today()+'"')+'</div>'+
 field('Previsão de portabilidade ou próximo retorno','due','','date')+
 '<label>Motivo ou observação<textarea name="note" rows="3"></textarea></label>'+
 '<div class="actions"><button class="primary">Salvar conferência</button></div></form>';
 const form=dialog.querySelector('form');
 const toggle=()=>{$('intakeSmsDate').hidden=form.elements.reviewStatus.value!=='SMS já enviado'};
 form.elements.reviewStatus.onchange=toggle;
 toggle();
 $('closeIntakeReview').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();
  const input=new FormData(form),status=input.get('reviewStatus'),note=String(input.get('note')||'').trim();
  const due=String(input.get('due')||''),smsDate=String(input.get('smsDate')||'');
  if(!intakeStatuses.includes(status))return showValidation('Escolha a situação conferida.');
  if(status==='Negada'&&!note)return showValidation('Registre o motivo da negativa.');
  if(status==='SMS já enviado'&&(!validNoticeDate(smsDate)||smsDate>today()))return showValidation('Informe a data do SMS já enviado.');
  if(due&&!validNoticeDate(due))return showValidation('Confira a data de previsão ou retorno.');
  const now=new Date().toISOString(),updates=new Map();
  for(const item of items){
   const o=updates.get(item.o.id)||data.find(order=>order.id===item.o.id);
   const l=o?.lines.find(line=>line.id===item.l.id);
   const updated=l&&applyIntakeReview(l,status,note,due,smsDate,now);
   if(!updated)return showValidation('A situação de uma das linhas mudou. Atualize a seleção.');
   updates.set(o.id,{...o,lines:o.lines.map(line=>line.id===l.id?updated:line)});
  }
  let linked=demands;
  const next=data.map(o=>{
   const updated=updates.get(o.id);
   if(!updated)return o;
   linked=logOrderChange(updated,o,linked);
   return updated;
  });
  if(commit(next,'',linked)){
   dialog.close();
   selectedOperations.clear();renderOperations();
   showSuccess(status==='Negada'?'Negativa registrada. Solicite a limpeza e comunique o supervisor por e-mail com cópia ao solicitante.':'Conferência registrada.');
  }
 };
 dialog.showModal();
}

const november2026Totals=new Map([
 ['Nill Rocha do Amaral',183],
 ['Rogerio da Silva Trindade',178],
 ['George Hilton Ferreira Goncalves',166],
 ['Pedro Freitas Granieri de Oliveira',144],
 ['Mayara Ferreira de Oliveira Rezende',93],
 ['Barbara Alves Moreira',1]
]);
const isNovemberFile=name=>/^portabilidades finalizadas novembro(?:\s*\(\d+\))*\.(xlsx|csv|tsv)(?:$| · )/.test(normalize(name));
const novemberBatches=()=>batches.filter(batch=>isNovemberFile(batch.name));
const operationSpreadsheetBatches=()=>batches.filter(batch=>batch.emailOnly||isNovemberFile(batch.name));

function supervisorReport(supervisor,date,now=new Date().toISOString(),november=false){
 const base=november?[...november2026Totals].find(([name])=>normalize(name)===normalize(supervisor))?.[1]:undefined;
 const allowed=new Set((november?novemberBatches():operationSpreadsheetBatches()).flatMap(batch=>batch.links.flat().map(link=>link.orderId+':'+link.lineId)));
 const items=new Map();
 for(const order of data){
  const lines=new Map(order.lines.map(line=>[line.id,line]));
  for(const event of order.events||[]){
   for(const movement of event.movements||[]){
    if((movement.date||dayAt(event.at))!==date)continue;
    const line=lines.get(movement.lineId);
    if(!line)continue;
    const names=operationLineSupervisors(order,line);
    if(!(names.length?names:operationRequesters(order)).includes(supervisor))continue;
    const key=operationKey(order,line);
    if(allowed&&!allowed.has(key))continue;
    if(!items.has(key))items.set(key,{order,line,changes:[],sent:false,resent:false});
    const item=items.get(key);
    item.sent ||= movement.sms==='send';
    item.resent ||= movement.sms==='resend';
    item.changes.push(spnStageLabel(movement.review|| (movement.sms==='resend'?'SMS reenviado':movement.stage)));
   }
  }
 }
 const all=[...items.values()];
 const concluded=all.filter(({line})=>['Portada','Ativada'].includes(line.stage));
 const pending=new Map(),forecast=new Map();
 for(const {order,line} of all){
  const item=operationItem(order,line,now);
  if(item.group==='done')continue;
  const status=item.title;
  pending.set(status,(pending.get(status)||0)+1);
  const accepted=line.flow?.acceptedAt;
  const planned=accepted?plus3(dayAt(accepted)):line.flow?.reviewDue||'';
  if(validNoticeDate(planned))forecast.set(planned,(forecast.get(planned)||0)+1);
 }
 const forecasts=[...forecast].sort(([a],[b])=>a.localeCompare(b))
  .map(([day,count])=>br(day)+' ('+count+')').join(', ');
 const pendingText=[...pending].map(([status,count])=>status+' ('+count+')').join('; ');
 return [
  'Assunto — Portabilidades'+(november?' de novembro/2026':'')+' | '+supervisor+' | '+br(date),'',
  'Olá, '+supervisor.split(' ')[0]+'. Segue a posição das portabilidades tratadas no dia '+br(date)+'.','',
  ...(base===undefined?[]:['Total de portabilidades na base de novembro/2026: '+base]),
  'Total de portabilidades tratadas no dia: '+all.length,
  'Portabilidades com SMS enviado: '+all.filter(item=>item.sent).length,
  'Portabilidades com SMS reenviado ao cedente: '+all.filter(item=>item.resent).length,
  'Portabilidades concluídas confirmadas: '+concluded.length,'',
  'Previsões ou próximos retornos registrados: '+(forecasts||'sem data registrada no dia')+'.',
  'Pendências e respectivas tratativas: '+(pendingText||'sem pendências entre as linhas tratadas no dia')+'.','',
  'A planilha da equipe em anexo detalha a situação atual por cliente.'
 ].join('\n');
}

const reportContactsKey='dckbase-contatos-devolutiva';
function reportEmailLink(to,cc,text){
 const [heading,...body]=text.split('\n');
 const subject=heading.replace(/^Assunto — /,'');
 const link='mailto:'+encodeURIComponent(to)+'?cc='+encodeURIComponent(cc)+'&subject='+encodeURIComponent(subject);
 const full=link+'&body='+encodeURIComponent(body.join('\n').trimStart());
 return {url:full.length<=1800?full:link,hasBody:full.length<=1800};
}

function showSupervisorReport(preselected={}){
 const dialog=$('bulkDialog');
 const names=[...new Set([...november2026Totals.keys(),...data.flatMap(operationRequesters)])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 if(!names.length)return showValidation('Importe os pedidos com a coluna Supervisor ou informe o solicitante do lote.');
 dialog.innerHTML='<div class="row between"><h2>Devolutiva por e-mail</h2><form method="dialog"><button>Fechar</button></form></div>'+
 '<p>Ao enviar o e-mail, coloque o solicitante em cópia. As contagens usam as movimentações registradas na data escolhida e cada linha conta uma vez no total.</p>'+
 '<div class="grid"><label>Supervisor<select id="reportSupervisor">'+options(names,preselected.supervisor||requestFilterValue())+'</select></label>'+
 field('Data','reportDay',preselected.date||today(),'date','id="reportSupervisorDay" max="'+today()+'"')+
 '<label>Base<select id="reportScope"><option value="november">Novembro/2026</option><option value="all">Todos os lotes de acompanhamento</option></select></label>'+
 field('Mês/ano do anexo','reportMonth',today().slice(0,7),'month','id="reportMonth" required')+'</div>'+
 '<div class="grid">'+field('Para · e-mail do supervisor','reportTo','','email','id="reportTo"')+
 field('Cc · e-mail da Bárbara','reportCc','','email','id="reportCc"')+'</div>'+
 '<label>Texto do e-mail<textarea rows="12" id="reportSupervisorText" readonly></textarea></label>'+
 '<div class="actions"><button class="primary" id="copySupervisorReport" type="button">Copiar e-mail</button><button id="openSupervisorEmail" type="button">Abrir no e-mail</button><button id="reportTeamCsv" type="button">Baixar planilha da equipe</button></div><p id="reportMailStatus" role="status"></p>';
 $('reportScope').value=(preselected.november??(!!novemberBatches().length||!data.length))?'november':'all';
 const syncReference=()=>{
  const month=$('reportMonth');
  const november=$('reportScope').value==='november';
  month.value=november?'2026-11':($('reportSupervisorDay').value||today()).slice(0,7);
  month.readOnly=november;
 };
 syncReference();
 let contacts={supervisors:{},cc:''};
 try{
  const stored=JSON.parse(localStorage.getItem(reportContactsKey)||'{}');
  if(stored&&typeof stored==='object')contacts={supervisors:stored.supervisors||{},cc:stored.cc||''};
 }catch{}
 const contactKey=()=>normalize($('reportSupervisor').value);
 const loadTo=()=>{$('reportTo').value=contacts.supervisors[contactKey()]||''};
 const saveContacts=()=>{
  const to=$('reportTo').value.trim(),cc=$('reportCc').value.trim();
  if((to&&!$('reportTo').validity.valid)||(cc&&!$('reportCc').validity.valid))return;
  contacts.supervisors[contactKey()]=to;contacts.cc=cc;
  try{localStorage.setItem(reportContactsKey,JSON.stringify(contacts))}catch{}
 };
 $('reportCc').value=contacts.cc;
 loadTo();
 $('reportTo').onchange=saveContacts;
 $('reportCc').onchange=saveContacts;
 const refresh=()=>{
  const date=$('reportSupervisorDay').value;
  const valid=validNoticeDate(date)&&date<=today();
  $('reportSupervisorText').value=valid?supervisorReport($('reportSupervisor').value,date,undefined,$('reportScope').value==='november'):'';
  $('copySupervisorReport').disabled=!valid;
  $('openSupervisorEmail').disabled=!valid;
  const supervisor=$('reportSupervisor').value;
  const pool=$('reportScope').value==='november'?novemberBatches():operationSpreadsheetBatches();
  const team=teamSpreadsheetRows(pool,supervisor);
  const month=$('reportMonth').value;
  const canDownload=team.length>1&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  $('reportTeamCsv').disabled=!canDownload;
  $('reportTeamCsv').onclick=canDownload?()=>downloadTeamSpreadsheet(team,supervisor,month):null;
 };
 $('reportScope').onchange=()=>{syncReference();refresh()};
 $('reportMonth').oninput=refresh;
 $('reportSupervisor').onchange=()=>{loadTo();refresh()};
 $('reportSupervisorDay').oninput=refresh;
 $('copySupervisorReport').onclick=()=>copyOperationText($('reportSupervisorText').value);
 $('openSupervisorEmail').onclick=()=>{
  const to=$('reportTo').value.trim(),cc=$('reportCc').value.trim();
  if(!to||!$('reportTo').validity.valid)return showValidation('Informe o e-mail do supervisor selecionado.');
  if(!cc||!$('reportCc').validity.valid)return showValidation('Informe o e-mail da Bárbara para o campo Cc.');
  saveContacts();
  const draft=reportEmailLink(to,cc,$('reportSupervisorText').value);
  $('reportMailStatus').textContent=draft.hasBody?'Confira o rascunho no aplicativo de e-mail. Baixe a planilha da equipe e anexe ao rascunho.':
   'O relatório é longo. O rascunho abre com destinatários e assunto. Use Copiar e-mail e cole o texto antes de enviar.';
  window.location.assign(draft.url);
 };
 refresh();
 dialog.showModal();
}

function negativeEmail(order,line){
 const supervisor=operationLineSupervisors(order,line).join(', ')||operationRequesters(order).join(', ');
 const reason=line.flow?.divergences?.at(-1)?.reason||'Motivo a confirmar no VivoCorp.';
 const cleanup=line.flow?.spnAt&&['SPN solicitado','SPN liberado'].includes(line.stage)?'Limpeza de SPN aberta no InfoB2B em '+br(dayAt(line.flow.spnAt))+'.':'Próxima ação: abrir a limpeza de SPN no InfoB2B.';
 return ['Assunto — Negativa de portabilidade | '+postOrderLabel(order.ref),'',
  supervisor?'Olá, '+supervisor+'.':'Olá,',
  'A portabilidade do '+postOrderLabel(order.ref)+' (linha final '+line.phone.slice(-4)+') apresentou negativa.',
  ...(operationLineSeller(order,line)?['Vendedor: '+operationLineSeller(order,line)]:[]),
  'Motivo: '+reason,cleanup,
  'Por favor, oriente o consultor a conferir o nome completo e o CPF do cedente e providenciar o procedimento necessário para retomar a portabilidade.'].join('\n');
}
