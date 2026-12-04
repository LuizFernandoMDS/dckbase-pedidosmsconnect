'use strict';

const operationIcons={
 plus:'<path d="M12 5v14M5 12h14"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 alert:'<path d="M11 4a1.2 1.2 0 0 1 2 0l8 14a1.2 1.2 0 0 1-1 2H4a1.2 1.2 0 0 1-1-2l8-14ZM12 9v4m0 3h.01"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 send:'<path d="M22 2 3 10l8 3 3 8 8-19ZM11 13 22 2"/>',
 user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 5 0 0 1 16 0v2Z"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
 copy:'<rect x="8" y="7" width="12" height="14" rx="2"/><path d="M15 3H6a2 2 0 0 0-2 2v12"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 broom:'<path d="m16 3 5 5-7 7M12 8l4 4-5 9-8-8 9-5ZM6 16l3-3m0 6 3-3"/>',
 repeat:'<path d="M20 7H5m3-3L5 7l3 3m-4 7h15m-3-3 3 3-3 3"/>',
 warning:'<path d="M12 6v7m0 4h.01"/>',
 document:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6"/>',
 more:'<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>'
};
function operationIcon(name){
 return '<svg class="operation-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+operationIcons[name]+'</svg>';
}
const operationGroups=[
 ['ready','Prontos para agir','check'],
 ['waiting','Em acompanhamento','clock'],
 ['issue','Com divergência','alert']
];
const operationActions={
 review:'Conferir status no VivoCorp', request:'Registrar limpeza de SPN aberta', release:'Confirmar limpeza de SPN feita', releaseEarly:'Confirmar limpeza feita antes do prazo',
 sms:'Registrar SMS enviado', resend:'Registrar reenvio do SMS', accept:'Registrar aceite do SMS',
 port:'Registrar portabilidade concluída', error:'Registrar divergência'
};
let operationGroup='',activeOperation='',activeOperationLine='',selectedOperations=new Set();
let smsQueueOnly=false;
const operationKey=(o,l)=>o.id+':'+l.id;

function operationItem(o,l,now){
 const {flow,time,target:agendaTarget,label}=agendaItem(o,l,now);
 let target=agendaTarget;
 let group='waiting',action='',title=label;
 switch(l.stage){
  case 'Conferir cedente':
   if(l.intakeReview==='required'||l.intakeReview==='pending'){
    group=l.intakeReview==='required'?'ready':'waiting';action='review';title=l.intakeReview==='required'?'Conferir status no VivoCorp':'Aguardando retorno';target=flow.reviewDue||'';
   }else{group='ready';action='request'}
   break;
  case correctionStage: group='issue';action='request';title='Reabrir limpeza de SPN';break;
  case 'SPN solicitado':
   if(!flow.spnAt){group='ready';action='start';break}
   title='Limpeza de SPN aberta';
   if(time<=now){group='ready';action='release';title='Conferir limpeza de SPN aberta'}
   break;
  case 'SPN liberado': group='ready';action='sms';title='Enviar SMS';break;
  case 'SMS enviado':
   if(flow.acceptedAt){
    if(target<=dayAt(now)){group='ready';action='port';title='Confirmar portabilidade'}
    else title='Aguardando conclusão';
   }else{
    action='accept';target=validNoticeDate(l.sms)?shiftDate(l.sms,1):'';title=target&&target<=dayAt(now)?'SMS sem aceite · conferir reenvio':'Aguardando aceite do cliente';
   }
   break;
  case 'Portada': case 'Ativada': group='done';title='Concluída';break;
 }
 return {o,l,flow,group,action,title,time,target,key:operationKey(o,l)};
}

function operationRequesters(o){
 return [...new Set([o.requester,...o.lines.flatMap(l=>operationLineSupervisors(o,l)),...supervisors(o),...batches.filter(batch=>batch.links.some(group=>group.some(link=>link.orderId===o.id))).map(batch=>batch.requester)].filter(Boolean))];
}

function operationDueText(item){
 return item.time?stamp(item.time):item.target?br(item.target):item.flow.reviewDue?br(item.flow.reviewDue):'—';
}

function operationItemIcon(item){
 if(item.group==='issue')return 'alert';
 if(item.group==='done')return 'check';
 if(item.action==='sms')return 'send';
 if(item.action==='accept')return 'user';
 return item.group==='waiting'?'clock':item.action==='request'?'calendar':'search';
}
function operationDueMarkup(item,now){
 const day=dayAt(now),due=item.target;
 const prefix=due===day?'Hoje':due===shiftDate(day,1)?'Amanhã':'';
 const late=due&&((item.time&&item.time<now)||due<day);
 const date=due?br(due).slice(0,5)+(item.time?', '+operationTime(item.time):''):'—';
 return '<div class="operation-due'+(late?' overdue':'')+'"><strong>'+escape(date)+'</strong>'+(prefix?'<small>'+prefix+'</small>':'')+'</div>';
}
function operationTime(at){
 return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date(at));
}
function renderOperations(){
 const now=new Date().toISOString(),q=normalize($('operationSearch').value);
 const scopedBatches=operationSpreadsheetBatches();
 const spreadsheetLines=new Set(scopedBatches.flatMap(b=>b.links.flat().map(l=>l.orderId+':'+l.lineId)));
 const batchOptions=$('operationBatch'),batchId=batchOptions.value;
 batchOptions.replaceChildren(new Option('Todos os lotes',''),...scopedBatches.slice().reverse().map(b=>new Option([b.name,b.requester].filter(Boolean).join(' · '),b.id)));
 batchOptions.value=scopedBatches.some(b=>b.id===batchId)?batchId:'';
 $('dailySupervisorReport').onclick=()=>showSupervisorReport();
 const batch=scopedBatches.find(b=>b.id===batchOptions.value);
 const batchLines=batch?new Set(batch.links.flat().map(l=>l.orderId+':'+l.lineId)):null;
 const requestFilter=$('operationRequester'),requester=requestFilter.value;
 const orderRequesters=new Map(data.filter(o=>o.lines.some(l=>spreadsheetLines.has(operationKey(o,l)))).map(o=>[o.id,operationRequesters(o)]));
 const lineNames=(o,l)=>{const names=operationLineSupervisors(o,l);return names.length?names:orderRequesters.get(o.id)||[]};
 const names=[...new Set(data.flatMap(o=>o.lines.filter(l=>spreadsheetLines.has(operationKey(o,l))).flatMap(l=>lineNames(o,l))))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 requestFilter.replaceChildren(new Option('Todos',''),...names.map(name=>new Option(name,name)));
 requestFilter.value=names.includes(requester)?requester:'';
 const due=$('operationDue').value,day=dayAt(now);
 const candidates=data.flatMap(o=>o.lines.map(l=>operationItem(o,l,now))).filter(({o,l,key,target})=>
  spreadsheetLines.has(key)&&(!batchLines||batchLines.has(key))&&(!requestFilter.value||lineNames(o,l).some(name=>normalize(name)===normalize(requestFilter.value)))&&
  matchesQueue(q,[o.client,o.cnpj,o.ref,l.phone,operationLineSeller(o,l),o.seller,...(orderRequesters.get(o.id)||[])],[o.cnpj,o.ref,l.phone])&&
  (!due||(due==='today'&&target&&target<=day)||(due==='future'&&target>day)||(due==='none'&&!target)));
 const total=new Set(candidates.map(i=>i.o.id)).size;
 const summary=$('operationSummary');
 summary.innerHTML=operationGroups.map(([id,title,icon])=>{
  const count=new Set(candidates.filter(item=>item.group===id).map(item=>item.o.id)).size;
  return '<button type="button" class="operation-card '+id+'" data-group="'+id+'" aria-pressed="'+(operationGroup===id)+'"><span aria-hidden="true">'+operationIcon(icon)+'</span><div><span class="operation-card-title">'+title+'</span><div class="operation-card-value"><strong>'+count+'</strong><small>de '+total+' '+(total===1?'pedido':'pedidos')+'</small></div></div></button>';
 }).join('');
 summary.querySelectorAll('button').forEach(b=>b.onclick=()=>{smsQueueOnly=false;operationGroup=operationGroup===b.dataset.group?'':b.dataset.group;renderOperations()});
 const priority=['ready','issue','waiting','done'];
 $('operationSmsQueue').setAttribute('aria-pressed',String(smsQueueOnly));
 const visible=candidates.filter(i=>smsQueueOnly?['release','sms'].includes(i.action):!operationGroup||i.group===operationGroup).sort((a,b)=>
  priority.indexOf(a.group)-priority.indexOf(b.group)||(a.time||a.target||'9999').localeCompare(b.time||b.target||'9999'));
 const orders=new Map();
 for(const item of visible){
  if(!orders.has(item.o.id))orders.set(item.o.id,[]);
  orders.get(item.o.id).push(item);
 }
 if(!visible.some(i=>i.o.id===activeOperation))activeOperation=visible[0]?.o.id||'';
 const selected=visible.find(i=>i.o.id===activeOperation&&i.l.id===activeOperationLine)||
  visible.find(i=>i.o.id===activeOperation);
 activeOperationLine=selected?.l.id||'';
 $('operationBulk').hidden=true;
 const rows=$('operationRows');
 rows.innerHTML='<div class="operation-table"><div class="operation-cols operation-table-head"><span></span><span>Cliente / pedido</span><span>Próxima ação</span><span>Prazo ↑</span><span></span></div>'+
  [...orders.values()].map(items=>{
   const {o}=items[0],last=o.events?.at(-1);
   return '<div class="operation-order'+(activeOperation===o.id?' active':'')+'">'+items.map((item,index)=>{
    const supervisors=lineNames(o,item.l);
    const reason=item.group==='issue'?operationDivergenceReason(item.l):'';
    return '<div class="operation-cols'+(item.l.id===activeOperationLine&&o.id===activeOperation?' operation-line-active':'')+'"><span></span>'+
    '<div class="operation-identity">'+(index===0?'<button type="button" class="operation-client" data-order="'+escape(o.id)+'">'+escape(o.client||'Razão social a informar')+'</button><small>'+escape(o.ref&&!usesInternalRef(o.ref)?'#'+o.ref:postOrderLabel(o.ref))+'</small>':'')+
    '<small>'+escape(formatQueuePhone(item.l.phone))+'</small>'+
    (item.group==='issue'?'<div class="operation-line-supervisor">'+(supervisors.length?supervisors.map(name=>'<button type="button" data-supervisor="'+escape(name)+'" title="Filtrar por supervisor">'+escape(name)+'</button>').join(''):'<small>Supervisor a confirmar</small>')+'</div>':'')+(index===0&&last?'<small class="operation-last">Última movimentação · '+escape(stamp(last.at))+'</small>':'')+'</div>'+
    '<span class="operation-pill '+item.group+'">'+operationIcon(operationItemIcon(item))+'<span>'+escape(item.group==='issue'?(reason||'Negada'):item.action==='request'&&item.group==='ready'?'Abrir limpeza de SPN':item.title)+'</span></span>'+operationDueMarkup(item,now)+
    '<button type="button" class="operation-more" data-line="'+escape(item.key)+'" aria-label="Ver detalhes da linha">'+operationIcon('more')+'</button></div>';}).join('')+'</div>';
  }).join('')+(!orders.size?'<div class="operation-empty">'+operationIcon('search')+'<p>'+(!spreadsheetLines.size?'Importe ou vincule a planilha de portabilidades para começar.':'Nenhuma linha corresponde aos filtros.')+'</p></div>':'')+'</div>';
 rows.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>{
  activeOperation=b.dataset.order;activeOperationLine='';
  renderOperations();
  if(window.matchMedia('(max-width: 940px)').matches)$('operationDetail').scrollIntoView({block:'start'});
 });
 rows.querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>{
  const item=visible.find(i=>i.key===b.dataset.line);
  activeOperation=item.o.id;activeOperationLine=item.l.id;renderOperations();$('operationDetail').scrollIntoView({block:'nearest'});
 });
 rows.querySelectorAll('[data-supervisor]').forEach(b=>b.onclick=()=>{
  requestFilter.value=b.dataset.supervisor;
  renderOperations();
  requestFilter.focus();
 });
 drawOperationDetail(selected?.o,now,selected?.l);
}

function canReleaseEarly(item){
 return item.l.stage==='SPN solicitado'&&!!item.flow.spnAt&&item.group==='waiting';
}

function showOperationLine(item){
 const dialog=$('bulkDialog');
 const options=[...(item.action?[[item.action,operationActions[item.action]||'Registrar horário da solicitação']]:[])];
 if(item.action==='accept')options.push(['resend',operationActions.resend]);
 if(canReleaseEarly(item))options.push(['releaseEarly',operationActions.releaseEarly]);
 if(['SPN solicitado','SPN liberado','SMS enviado'].includes(item.l.stage)&&!item.flow.acceptedAt)options.push(['error',operationActions.error]);
 if(item.action==='accept'&&item.target&&item.target<=today())options.push(['remind','Preparar lembrete interno']);
 dialog.innerHTML='<div class="row between operation-dialog-heading"><h2>'+escape(formatQueuePhone(item.l.phone))+'</h2><form method="dialog"><button>Fechar</button></form></div><p>'+escape(item.title)+'</p><div class="actions operation-line-actions">'+
  options.map(([id,label])=>'<button type="button" data-step="'+id+'"'+(['release','releaseEarly','sms'].includes(id)?' class="primary"':id==='error'?' class="operation-error"':'')+'>'+operationIcon(id==='error'?'alert':id==='sms'?'send':'check')+'<span>'+label+'</span></button>').join('')+'<button id="editOperationLine" type="button">Editar dados</button></div>';
 dialog.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
  dialog.close();
  const id=b.dataset.step;
  if(id==='review')openIntakeReview([item]);
  else if(['start','remind'].includes(id))actOnAgenda(item,id);
  else openOperationBulk([item],id);
 });
 $('editOperationLine').onclick=()=>{dialog.close();edit(item.o,false,null,[],'', ['Conferir cedente',correctionStage,'SPN solicitado'].includes(item.l.stage)?'spn':item.l.stage==='SPN liberado'?'sms':'completion',item.l.id)};
 dialog.showModal();
}

function operationSmsProblems(order,line,date){
 const problems=[];
 if(!order.quote?.trim())problems.push('informe o número da cotação');
 if(!validCNPJ(order.cnpj))problems.push('corrija o CNPJ');
 if(!order.client?.trim())problems.push('informe a razão social');
 if(!line.portabilityNumber?.trim())problems.push('informe o número da portabilidade');
 if(String(line.holder||'').trim().split(/\s+/).length<2)problems.push('informe o nome completo do cedente');
 if(!validCPF(line.cpf))problems.push('corrija o CPF do cedente');
 if(date&&line.flow?.spnAt&&date<dayAt(line.flow.spnAt))problems.push('a data do envio é anterior à solicitação do SPN');
 return problems;
}

function operationSmsFields(items){
 const orders=new Set();
 return items.map(({o,l})=>{
  const first=!orders.has(o.id);
  orders.add(o.id);
  const orderFields=first&&(!o.quote?.trim()||!o.client?.trim()||!validCNPJ(o.cnpj))?
   field('Razão social','client_'+o.id,o.client)+field('CNPJ','cnpj_'+o.id,formatQueueCnpj(o.cnpj))+
   field('Número da cotação','quote_'+o.id,o.quote):'';
  if(!orderFields&&!operationSmsProblems(o,l).some(p=>p.includes('cedente')||p.includes('número da portabilidade')))return '';
  return '<fieldset class="operation-sms-fields"><legend>'+escape(formatQueuePhone(l.phone))+'</legend><div class="grid">'+orderFields+
   field('Nome completo do cedente','holder_'+l.id,l.holder)+field('CPF do cedente','cpf_'+l.id,formatField(l.cpf,'cpf'))+
   field('Número da portabilidade','portability_'+l.id,l.portabilityNumber)+'</div></fieldset>';
 }).join('');
}

function applyOperationAction(item,id,value,now){
 const {o,l}=item;
 const update={...l};
 const flow={...l.flow};
 if(id==='error'){
  if(!['SPN solicitado','SPN liberado','SMS enviado'].includes(l.stage)||flow.acceptedAt)return null;
  update.stage=correctionStage;update.sms='';
  flow.divergences=[...(flow.divergences||[]),{at:now,reason:value}];
  delete flow.smsAt;delete flow.acceptedAt;delete flow.remindedAt;
 }else{
  if(id==='releaseEarly'){
   if(l.stage!=='SPN solicitado'||!flow.spnAt||value!=='confirmed')return null;
  }else if(item.action!==(id==='resend'?'accept':id))return null;
  if(id==='request'){
   if(!o.client||!validCNPJ(o.cnpj)||!o.ref||usesInternalRef(o.ref))return null;
   update.stage='SPN solicitado';
   flow.spnAt=value;flow.smsDueAt=afterHours(value,noticeSettings.smsHours);
   flow.attempts=[...(flow.attempts||[]),value];
   delete flow.smsAt;delete flow.acceptedAt;delete flow.remindedAt;delete flow.releasedAt;delete flow.releasedEarly;
  }
  if(id==='release'||id==='releaseEarly'){
   update.stage='SPN liberado';
   flow.releasedAt=now;
   flow.releasedEarly=!!item.time&&now<item.time;
  }
  if(id==='sms'||id==='resend'){
   if(operationSmsProblems(o,l,value).length||id==='resend'&&value<=l.sms)return null;
   const attempts=flow.smsAttempts|| (l.sms?[{date:l.sms,kind:'send'}]:[]);
   flow.smsAttempts=[...attempts,{date:value,kind:id==='resend'?'resend':'send'}];
   update.stage='SMS enviado';update.sms=value;flow.smsAt=value;
   delete flow.acceptedAt;delete flow.remindedAt;
  }
  if(id==='accept'){
   if(value<l.sms)return null;
   flow.acceptedAt=value+'T12:00:00-03:00';
  }
  if(id==='port')update.stage='Portada';
 }
 return {...update,flow};
}

function openOperationBulk(items,id){
 if(id==='review')return openIntakeReview(items);
 const dialog=$('bulkDialog');
 const valueField=id==='request'?field('Data e hora da abertura no InfoB2B (Brasília)','value',today()+'T'+localClock(),'datetime-local','required'):
  id==='releaseEarly'?'<p>O prazo programado ainda está em andamento. Confirme somente se a limpeza já consta como feita no InfoB2B.</p><label class="operation-release-check"><input type="checkbox" name="value" value="confirmed" required> Conferi a limpeza no InfoB2B.</label>':
  id==='error'?'<label>Motivo da divergência<textarea name="value" required></textarea></label>':
  ['sms','resend','accept'].includes(id)?field('Data confirmada no VivoCorp','value',today(),'date','required max="'+today()+'"'):'';
 dialog.innerHTML='<form><div class="row between"><h2>'+operationActions[id]+'</h2><button id="closeOperationBulk" type="button">Fechar</button></div>'+
  '<p>'+items.length+' linha(s). '+(['request','release','releaseEarly'].includes(id)?'Registre a abertura ou a conclusão da limpeza no InfoB2B.':'Registre o resultado conferido no VivoCorp.')+'</p>'+valueField+
  (['sms','resend'].includes(id)?operationSmsFields(items):'')+
  '<p id="operationBulkError" role="alert"></p><button type="submit"'+(id==='error'?' class="operation-error"':' class="primary"')+'>Salvar registro</button></form>';
 $('closeOperationBulk').onclick=()=>dialog.close();
 dialog.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const form=new FormData(e.currentTarget);
  const now=new Date().toISOString(),raw=String(form.get('value')||'').trim();
  $('operationBulkError').textContent='';
  let value=raw;
  if(id==='request'){
   const timestamp=Date.parse(raw+'-03:00');
   if(!Number.isFinite(timestamp)||timestamp>Date.now())return showValidation('Informe a data e hora em que o SPN foi solicitado.');
   value=new Date(timestamp).toISOString();
  }
  if(id==='releaseEarly'&&raw!=='confirmed')return showValidation('Confirme a limpeza no InfoB2B.');
  if(id==='error'&&!raw)return showValidation('Informe o motivo da divergência.');
  if(['sms','resend','accept'].includes(id)&&(!validNoticeDate(raw)||raw>today()))return showValidation('Confira a data confirmada no VivoCorp.');
  const updates=new Map();
  const blocked=[];
  for(const item of items){
   let o=updates.get(item.o.id)||data.find(o=>o.id===item.o.id);
   let l=o?.lines.find(l=>l.id===item.l.id);
   const phone=formatQueuePhone(item.l.phone);
   if(!l){blocked.push(phone+' · linha removida');continue}
   if(['sms','resend'].includes(id)){
    const read=(key,fallback)=>form.has(key)?String(form.get(key)).trim():fallback;
    o={...o,client:read('client_'+o.id,o.client),cnpj:digits(read('cnpj_'+o.id,o.cnpj)),quote:read('quote_'+o.id,o.quote)};
    l={...l,holder:read('holder_'+l.id,l.holder),cpf:digits(read('cpf_'+l.id,l.cpf)),portabilityNumber:read('portability_'+l.id,l.portabilityNumber)};
    const problems=operationSmsProblems(o,l,value);
    if(id==='resend'&&value<=l.sms)problems.push('use uma data posterior ao último envio ('+br(l.sms)+')');
    if(problems.length){blocked.push(phone+' · '+problems.join(', '));continue}
   }
   if(id==='accept'&&value<l.sms){blocked.push(phone+' · o aceite não pode ser anterior ao último SMS ('+br(l.sms)+')');continue}
   if(id==='request'&&(!o.client||!validCNPJ(o.cnpj)||!o.ref||usesInternalRef(o.ref))){
    blocked.push(phone+' · confira a razão social, o CNPJ e o número do pedido');continue;
   }
   const changed=applyOperationAction(operationItem(o,l,now),id,value,now);
   if(!changed){blocked.push(phone+' · situação atual: '+l.stage+'. Reabra a linha para atualizar as ações');continue}
   updates.set(o.id,{...o,lines:o.lines.map(line=>line.id===l.id?changed:line)});
  }
  if(blocked.length){
   $('operationBulkError').textContent=blocked.join('\n');
   return showValidation(blocked.length===1?blocked[0]:'Revise '+blocked.length+' linha(s). Os motivos estão no formulário.');
  }
  let linked=demands;
  const next=data.map(o=>{
   if(!updates.has(o.id))return o;
   const updated=updates.get(o.id);
   linked=logOrderChange(updated,o,linked);
   return updated;
  });
  if(commit(next,'',linked)){
   selectedOperations.clear();dialog.close();renderOperations();showSuccess(items.length+' linha(s) atualizada(s).');
  }
 };
 dialog.showModal();
}

function operationReport(o,now){
 const requesters=operationRequesters(o);
 return [
  o.client||'Razão social a informar',
  ['CNPJ '+(formatQueueCnpj(o.cnpj)||'a informar'),postOrderLabel(o.ref)].join(' · '),
  ['Solicitante: '+(requesters.join(', ')||'a informar'),'Consultor: '+(o.seller||'a informar')].join(' · '),
  '', 'Histórico do pedido',
  ...(o.events?.length?o.events.map(e=>stamp(e.at)+' — '+spnHistoryText(e.text)):['Sem movimentações registradas.']),
  '', 'Próximas ações',
  ...o.lines.map(l=>{const item=operationItem(o,l,now);return formatQueuePhone(l.phone)+' · '+item.title+' · '+operationDueText(item)})
 ].join('\n');
}

async function copyOperationText(text){
 try{await navigator.clipboard.writeText(text);showSuccess('Texto copiado.')}
 catch{
  const field=document.createElement('textarea');
  field.value=text;field.style.position='fixed';field.style.opacity='0';
  document.body.append(field);field.select();
  const copied=document.execCommand('copy');field.remove();
  if(copied)showSuccess('Texto copiado.');else showValidation('O navegador não permitiu copiar o texto.');
 }
}

function printOperationReport(o,now){
 const report=$('operationPrint');
 report.textContent=operationReport(o,now);
 document.body.classList.add('printing-operation');
 try{window.print()}finally{document.body.classList.remove('printing-operation')}
}

function operationTimeline(events){
 if(!events?.length)return '<p class="timeline-empty">Sem movimentações registradas.</p>';
 const days=new Map();
 for(const event of [...events].sort((a,b)=>a.at.localeCompare(b.at))){
  const day=dayAt(event.at);
  if(!days.has(day))days.set(day,[]);
  days.get(day).push(event);
 }
 return '<div class="operation-timeline">'+[...days].map(([day,entries])=>
  '<section><h4>'+br(day)+'</h4><ol>'+entries.map(e=>{
   const notes=e.text.split('\n').filter(Boolean);
   const primary=notes.find(note=>/Divergência:|Limpeza de SPN solicitada|SPN solicitado|SPN liberado|SMS registrado|SMS reenviado|SMS aceito/.test(note))||notes[0]||e.kind;
   const separator=primary.indexOf(' · ');
   const message=separator>=0?primary.slice(separator+3):primary;
   const danger=notes.some(note=>note.includes('Divergência:'))||e.status==='Com divergência';
   const cleanup=message.startsWith('Limpeza de SPN')||message.startsWith('SPN solicitado');
   const retry=cleanup&&notes.some(note=>note.includes('Corrigir cedente → SPN solicitado'));
   const release=message.startsWith('SPN liberado');
   const icon=danger?'warning':retry?'repeat':cleanup?'broom':/^SMS (registrado|reenviado)/.test(message)?'send':release||message.startsWith('SMS aceito')?'check':'document';
   const title=danger?'Divergência registrada':retry?'Limpeza de SPN reaberta':cleanup?'Limpeza de SPN aberta':release?'Limpeza de SPN feita':
    message.startsWith('SMS reenviado')?'SMS reenviado':message.startsWith('SMS registrado')?'SMS enviado':message.startsWith('SMS aceito')?'SMS aceito':e.status|| (message==='Pedido cadastrado.'?'Pedido cadastrado':'Movimentação do pedido');
   return '<li><time>'+operationTime(e.at)+'</time><span class="timeline-marker '+(danger?'issue':'ready')+'">'+operationIcon(icon)+'</span><div><strong>'+escape(title)+'</strong><p>'+escape(spnHistoryText([...(title==='Pedido cadastrado'?[]:[primary]),...notes.filter(note=>note!==primary&&!note.startsWith('Número do pedido alterado para '))].join('\n')))+'</p></div></li>';
  }).join('')+'</ol></section>').join('')+'</div>';
}
function drawOperationDetail(o,now,line){
 const detail=$('operationDetail');
 if(!o){detail.innerHTML='<h2>Detalhes do pedido</h2><div class="operation-detail-empty">'+operationIcon('calendar')+'<p>Selecione um pedido para ver as movimentações e a próxima ação.</p></div>';return}
 const requesters=line?operationLineSupervisors(o,line):[];
 const supervisors=requesters.length?requesters:operationRequesters(o);
 const seller=line?operationLineSeller(o,line):o.seller;
 const items=o.lines.map(l=>operationItem(o,l,now));
 const next=(line&&items.find(item=>item.l.id===line.id&&item.group!=='done'))||items.find(item=>item.group==='ready'||item.group==='issue')||items.find(item=>item.group==='waiting');
 const negative=operationEmailOnly(o)&&next?.l.stage===correctionStage?next:null;
 const reason=negative?operationDivergenceReason(negative.l):'';
 const cpfButtons=o.lines.filter(line=>line.cpf).map(line=>
  '<button type="button" data-copy-cpf="'+escape(line.id)+'">Copiar CPF · '+escape(line.phone.slice(-4))+'</button>').join('');
 detail.innerHTML='<h2>'+escape(o.ref&&!usesInternalRef(o.ref)?'Pedido #'+o.ref:postOrderLabel(o.ref))+'</h2><p class="operation-company">'+escape(o.client||'Razão social a informar')+'</p>'+
  '<div class="operation-people"><div><strong>Supervisor:</strong> '+escape(supervisors.join(', ')||'A informar')+'</div><div><strong>Consultor:</strong> '+escape(seller||'A informar')+'</div>'+
  (line?'<div><strong>Linha:</strong> '+escape(formatQueuePhone(line.phone))+'</div>':'')+
  (o.cnpj?'<div><strong>CNPJ:</strong> '+escape(formatQueueCnpj(o.cnpj))+' <button id="copyOperationCnpj" type="button">Copiar CNPJ</button></div>':'')+'</div>'+
  '<h3>Histórico do pedido</h3>'+operationTimeline(o.events)+
  (cpfButtons?'<div class="actions operation-cpf">'+cpfButtons+'</div>':'')+
  (next?'<div class="operation-next">'+operationIcon('calendar')+'<div><strong>Próxima ação</strong><br>'+escape(next.title)+' · '+escape(operationDueText(next))+'</div></div>':'')+
  (reason?'<p class="operation-negative-reason"><strong>Motivo da negativa:</strong> '+escape(reason)+'</p>':'')+
  (negative?'<button id="copyNegativeEmail" class="operation-detail-action operation-error" type="button">Copiar aviso de negativa</button>':'')+
  '<div class="actions operation-report"><button id="copyOperationReport" type="button">'+operationIcon('copy')+'Copiar resumo</button><button id="printOperationReport" type="button">'+operationIcon('download')+'Exportar PDF</button></div>';
 detail.querySelectorAll('[data-copy-cpf]').forEach(button=>button.onclick=()=>{
  const line=o.lines.find(line=>line.id===button.dataset.copyCpf);
  if(line)copyOperationText(digits(line.cpf));
 });
 if(negative)$('copyNegativeEmail').onclick=()=>copyOperationText(negativeEmail(o,negative.l));
 if(o.cnpj)$('copyOperationCnpj').onclick=()=>copyOperationText(digits(o.cnpj));
 $('copyOperationReport').onclick=()=>copyOperationText(operationReport(o,now));
 $('printOperationReport').onclick=()=>printOperationReport(o,now);
}

function operationBatchRows(batch,now,supervisor=''){
 const orders=new Map(data.map(o=>[o.id,o]));
 const width=Math.max(...batch.rows.map(r=>r.length));
 const supervisorColumn=detectColumns(batch.rows[0]).supervisor;
 const extra=['DCKBase · Linhas','DCKBase · Status','DCKBase · Próxima ação / prazo','DCKBase · Última movimentação','DCKBase · Motivo da divergência','DCKBase · CNPJ (dígitos)',...(batch.emailOnly?[]:['DCKBase · CPF do cedente (dígitos)'])];
 const heading=Array.from({length:width},(_,i)=>batch.rows[0][i]??'');
 return [[...heading,...extra],...batch.rows.slice(1).flatMap((row,index)=>{
  if(supervisor&&supervisorColumn>=0&&normalize(row[supervisorColumn])!==normalize(supervisor))return [];
  const original=Array.from({length:width},(_,i)=>row[i]??'');
  if(!row.some(v=>String(v??'').trim()))return [[...original,...extra.map(()=>'')]];
  const links=batch.links[index];
  if(!links.length)return [[...original,'','Sem vínculo · revisar',...extra.slice(2).map(()=>'')]];
  const items=links.map(({orderId,lineId})=>{
   const o=orders.get(orderId), l=o?.lines.find(l=>l.id===lineId);
   return l?operationItem(o,l,now):null;
  });
  const list=fn=>items.map(item=>item?fn(item):'Registro removido').join(' | ');
  return [[...original,list(i=>i.l.phone),list(i=>['SPN solicitado','SPN liberado'].includes(i.l.stage)?spnStageLabel(i.l.stage):i.group==='done'?i.l.stage:i.l.excelSync?.state===i.flow.reviewStatus&&['SMS enviado','SMS reenviado','Negada'].includes(i.flow.reviewStatus)?i.flow.reviewStatus:i.title),
   list(i=>i.group==='done'?'—':i.title+' · '+operationDueText(i)),list(i=>i.o.events?.length?stamp(i.o.events.at(-1).at):'—'),
   list(i=>i.flow.divergences?.at(-1)?.reason||i.flow.reviewNote||''),list(i=>digits(i.o.cnpj)),...(batch.emailOnly?[]:[list(i=>digits(i.l.cpf))])]];
 })];
}

function downloadOperationBatch(batch,supervisor=''){
 const cell=value=>{
  const text=String(value??'');
  return '"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';
 };
 const csv='\uFEFF'+operationBatchRows(batch,new Date().toISOString(),supervisor).map(row=>row.map(cell).join(';')).join('\r\n');
 download((batch.name.replace(/\.(xlsx|csv|tsv|txt)(?=$| · )/i,'')+(supervisor?' - '+supervisor:'')).replace(/[<>:"/\\|?*]/g,'-')+'-devolucao.csv',csv,'text/csv;charset=utf-8');
}
$('operationSearch').oninput=renderOperations;
for(const id of ['operationRequester','operationDue','operationBatch'])$(id).onchange=renderOperations;

$('whatsapp').innerHTML=operationIcon('plus')+'Cadastrar avulso';
$('import').innerHTML=operationIcon('upload')+'Importar planilha';
$('operationSearchIcon').innerHTML=operationIcon('search');

let workspaceSelection={};
function configureWorkspaceHeader(){
 const actions=$('workspaceActions');
 const ids=tab==='Auditorias'?['generatorAudit','auditUpload']:tab==='Pós-venda'?['noticeSettings','noticeMessages','noticeImport']:['exportHistory'];
 for(const id of ids)if($(id).parentElement!==actions)actions.append($(id));
 for(const child of actions.children)child.hidden=!ids.includes(child.id);
}
function renderWorkspaceSummary(groups){
 $('workspaceSummary').innerHTML=groups.map(([tone,icon,title,count])=>
  '<div class="operation-card '+tone+'"><span>'+operationIcon(icon)+'</span><div><span class="operation-card-title">'+escape(title)+'</span><div class="operation-card-value"><strong>'+count+'</strong></div></div></div>').join('');
}
function bindWorkspaceDetails(rows,getId,draw,empty){
 const detail=$('workspaceDetail');
 const tableRows=[...$('results').querySelectorAll('tbody tr')];
 let active=rows.find(r=>getId(r)===workspaceSelection[tab])||rows[0];
 function update(){
  detail.innerHTML=active?draw(active):'<h2>Detalhes do registro</h2><div class="operation-detail-empty">'+operationIcon('calendar')+'<p>'+escape(empty)+'</p></div>';
  tableRows.forEach((row,i)=>{
   const selected=rows[i]===active;
   row.classList.toggle('workspace-active',selected);
   row.querySelector('.workspace-record')?.setAttribute('aria-pressed',String(selected));
  });
 }
 tableRows.forEach((row,i)=>{
  const button=row.querySelector('.workspace-record');
  if(button)button.onclick=()=>{
   active=rows[i];workspaceSelection[tab]=getId(active);update();
   detail.querySelector('h2')?.focus();
  };
 });
 update();
}
const workspaceRecord=label=>'<button class="workspace-record operation-client" type="button">'+escape(label)+'</button>';
const workspaceDetailTitle=label=>'<h2 tabindex="-1">'+escape(label)+'</h2>';
function workspacePeople(pairs){
 return '<div class="operation-people">'+pairs.map(([label,value])=>'<div><strong>'+escape(label)+'</strong> '+escape(value||'—')+'</div>').join('')+'</div>';
}
$('workspaceSearchIcon').innerHTML=operationIcon('search');

$('operationSmsQueue').innerHTML=operationIcon('send')+'Envio de SMS';
$('operationSmsQueue').onclick=()=>{
 smsQueueOnly=!smsQueueOnly;operationGroup='';renderOperations();
};
