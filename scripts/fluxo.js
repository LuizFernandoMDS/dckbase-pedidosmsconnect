'use strict';
const correctionStage='Corrigir cedente';
const flowViews=['Limpeza de SPN','Envio de SMS','Portabilidades em conclusão'];

let workView=flowViews[0];
const dayAt=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
const afterHours=(iso,h)=>new Date(Date.parse(iso)+h*3600000).toISOString();
const smsDeadline=flow=>flow.smsDueAt||afterHours(flow.spnAt,defaultSmsHours);
function agendaItem(o,l,now){
 const flow=l.flow||{}, attempt=flow.spnAt;
 const sms=flow.smsAt||l.sms;
 let target='',label='',time='';
 switch(l.stage){
  case 'Conferir cedente': label='Solicitar limpeza de SPN';break;
  case correctionStage: label='Corrigir cedente e refazer SPN';break;
  case 'SPN solicitado':
   if(!attempt){label='Informar horário da solicitação';break}
   time=smsDeadline(flow);target=dayAt(time);
   label=time<=now?'SMS pendente · conferir SPN no InfoB2B':'Aguardando prazo do SPN';break;
  case 'SPN liberado':label='Tentar envio de SMS';break;
  case 'SMS enviado':
   if(flow.acceptedAt){target=plus3(dayAt(flow.acceptedAt));label='SMS aceito e refletido';break}
   if(sms)target=plus3(sms.length===10?sms:dayAt(sms));
   label=flow.remindedAt?'Lembrete registrado':target&&target<=dayAt(now)?'Lembrar de responder o SMS':'Aguardando resposta ao SMS';break;
  case 'Portada':label='Pronta para ativação';break;
  case 'Ativada':label='Ativada';break;
 }
 return {o,l,flow,target,time,label};
}
function transitionFlow(line,before,now){
 const flow={...line.flow};
 if(line.stage!==before?.stage){
  if(line.stage==='SPN solicitado'){
   flow.attempts=[...(flow.attempts||[]),now];flow.spnAt=now;flow.smsDueAt=afterHours(now,noticeSettings.smsHours);
   delete flow.smsAt;delete flow.remindedAt;delete flow.acceptedAt;delete flow.releasedAt;delete flow.releasedEarly;
  }
  if(line.stage==='SPN liberado'){delete flow.smsAt;delete flow.remindedAt}
  if(line.stage==='SMS enviado'){flow.smsAt=line.sms;delete flow.remindedAt;delete flow.acceptedAt}
  if(line.stage===correctionStage){delete flow.smsAt;delete flow.remindedAt}
 }else if(line.stage==='SMS enviado'&&line.sms!==before?.sms){
  flow.smsAt=line.sms;delete flow.remindedAt;delete flow.acceptedAt;
 }
 return flow;
}
function agendaTone(item){
 if(item.l.stage===correctionStage||item.label.startsWith('Lembrar')||(item.l.stage==='SPN solicitado'&&!item.time))return 'critical';
 if(item.flow.acceptedAt||['SPN liberado','Portada','Ativada'].includes(item.l.stage))return 'ready';
 return 'pending';
}
function renderAgenda(q){
 const now=new Date().toISOString(),base=$('agendaDateMode').value,from=$('agendaFrom').value,to=$('agendaTo').value;
 const agenda=data.flatMap(o=>o.lines.map(l=>agendaItem(o,l,now))).map(item=>({
  ...item,group:base==='origin'?item.o.openedOn||'':item.target
 })).filter(({l,time})=>{
  const waiting=l.stage==='SPN solicitado'&&(!time||time>now);
  return workView===flowViews[0]?waiting||['Conferir cedente',correctionStage].includes(l.stage):
   workView===flowViews[1]?l.stage==='SPN liberado'||l.stage==='SPN solicitado'&&!waiting:
   ['SMS enviado','Portada','Ativada'].includes(l.stage);
 }).filter(({o,l,group,label})=>(!selection||selection===portfolio(o))&&
  (!from||group&&group>=from)&&(!to||group&&group<=to)&&
  (!$('agendaOpen').checked||!['Ativada','Lembrete registrado'].includes(label))&&
  matchesQueue(q,[o.ref,o.quote,o.cnpj,o.client,o.seller,l.phone,l.holder,label,l.stage,...supervisors(o)],[o.cnpj,l.phone,o.ref,o.quote]));
 setQueueClear(agenda.length,'As linhas exibidas e seus respectivos agendamentos serão removidos. Pedidos que ficarem sem linhas e sem auditoria registrada ou aviso enviado também serão removidos.',()=>{
  const ids=new Map();
  for(const {o,l} of agenda){if(!ids.has(o.id))ids.set(o.id,new Set());ids.get(o.id).add(l.id)}
  const next=data.flatMap(o=>{
   const remove=ids.get(o.id);
   if(!remove)return [o];
   const lines=o.lines.filter(l=>!remove.has(l.id));
   const keep=lines.length||o.audit?.status!=='Pendente'||o.audit?.notes||Object.values(o.notices||{}).some(n=>n?.at);
   return keep?[{...o,lines}]:[];
  });
  const remaining=new Set(next.map(o=>o.id));
  const linked=demands.map(d=>({...d,links:d.links.filter(l=>!ids.has(l.id)||remaining.has(l.id))}));
  if(commit(next,'',linked))showSuccess('Fila de portabilidades limpa.');
 });
 const nextMessages=new Map(collectNotices().filter(n=>n.id==='mve'&&!n.sent&&n.active).map(n=>[n.o.id,n]));
 const groups=new Map(), byOrder=new Map(), priority={critical:0,pending:1,ready:2};
 agenda.sort((a,b)=>(a.group||'9999').localeCompare(b.group||'9999')||priority[agendaTone(a)]-priority[agendaTone(b)]||(a.time||'').localeCompare(b.time||''));
 for(const [index,item] of agenda.entries()){
  let record=byOrder.get(item.o.id);
  if(!record){
   record={order:item.o,items:[]};
   byOrder.set(item.o.id,record);
   if(!groups.has(item.group))groups.set(item.group,[]);
   groups.get(item.group).push(record);
  }
  record.items.push({...item,index});
 }
 const counter=agenda.filter(x=>x.label==='Lembrar de responder o SMS').length;
 $('agendaSummary').textContent=byOrder.size+' pedido(s) · '+agenda.length+' linha(s)'+(counter?' · '+counter+' lembrete(s) de SMS pendente(s)':'');
 function lineStatus(item){
  const {o,l,flow,time,target,label}=item,i=item.index,spn=time?stamp(time):br(target)||'A definir';
  const secondary=
   (l.stage==='SPN solicitado'&&!flow.spnAt?'<button data-flow="'+i+'" data-do="start">Registrar solicitação</button>':'')+
   (['SPN solicitado','SPN liberado','SMS enviado'].includes(l.stage)?'<button data-flow="'+i+'" data-do="error">Registrar divergência</button>':'')+
   (l.stage==='SMS enviado'&&!flow.acceptedAt?'<button data-flow="'+i+'" data-do="accept">Registrar SMS aceito</button>':'')+
   (label==='Lembrar de responder o SMS'?'<button data-flow="'+i+'" data-do="remind">Preparar lembrete interno</button>':'');
  const nextMessage=flow.acceptedAt?nextMessages.get(o.id):null;
  const marker=time?(time>now?'Lembrete de SPN agendado':'Prazo de SPN atingido'):
   nextMessage?'WhatsApp manual · Pós-venda':'';
  const planned=nextMessage?br(nextMessage.scheduled.day)+' às '+nextMessage.scheduled.time:spn;
  const detail=(flow.attempts?.length?flow.attempts.length+' tentativa(s) de SPN':'')+(flow.remindedAt?' · Lembrete registrado em '+stamp(flow.remindedAt):'');
  return '<div class="order-line-status"><strong>'+escape(formatQueuePhone(l.phone))+'</strong>'+
   '<span class="state-card state-'+agendaTone(item)+'">'+escape(label)+'</span>'+
   '<div><span class="agenda-time">'+escape(planned)+'</span>'+(marker?'<span class="agenda-meta">'+escape(marker)+'</span>':'')+'</div>'+
   (secondary||detail?'<details class="agenda-extra"><summary>Detalhes da linha</summary><small>'+escape(detail)+'</small><div class="actions">'+secondary+'</div></details>':'')+'</div>';
 }
 function orderRow(record){
  const o=record.order,first=record.items[0],team=[o.seller,...supervisors(o)].filter(Boolean).join(' · ');
  return '<tr><td><strong>'+escape(o.client||'Razão social a informar')+'</strong>'+
   '<span class="agenda-meta">'+escape(o.cnpj?'CNPJ '+formatQueueCnpj(o.cnpj):'CNPJ a informar')+'</span>'+
   '<span class="agenda-meta">'+escape(usesInternalRef(o.ref)?displayOrderRef(o.ref):'Pedido '+o.ref)+'</span></td>'+
   '<td><div class="order-lines">'+record.items.map(lineStatus).join('')+'</div></td>'+
   '<td><button data-flow="'+first.index+'" data-do="edit">Abrir pedido</button><details class="agenda-extra"><summary>Mais detalhes</summary>'+
   '<small>'+escape([o.quote?'Cotação '+o.quote:'',team].filter(Boolean).join(' · '))+'</small>'+demandLinksForOrder(o)+'</details></td></tr>';
 }
 $('results').innerHTML=groups.size?[...groups].map(([day,rows])=>
  '<details class="date-folder" open><summary>'+escape(day?br(day):base==='origin'?'Origem sem data':'Sem agendamento')+
  ' · '+rows.length+' pedido(s) · '+rows.reduce((total,record)=>total+record.items.length,0)+' linha(s)</summary>'+
  '<table class="agenda-table"><thead><tr><th>Cliente e pedido</th><th>Linhas, situação e prazo</th><th>Ações</th></tr></thead><tbody>'+
  rows.map(orderRow).join('')+'</tbody></table></details>').join(''):'<div class="empty">Nenhuma linha para os filtros selecionados.</div>';
 bindDemandLinks($('results'));
 $('results').querySelectorAll('[data-flow]').forEach(b=>b.onclick=()=>actOnAgenda(agenda[Number(b.dataset.flow)],b.dataset.do));
}
function supervisors(o){
 return [...new Set(demands.filter(d=>d.links.some(l=>l.id===o.id)).map(d=>d.supervisor).filter(Boolean))];
}
function actOnAgenda({o,l,flow},action){
 if(action==='edit')return edit(o,false,null,[],'',workView===flowViews[0]?'spn':workView===flowViews[1]?'sms':'completion',l.id);
 const dlg=$('flowDialog'),now=new Date().toISOString();
 const titles={accept:'Confirmar aceite do SMS',start:'Registrar limpeza de SPN aberta',error:'Registrar divergência',remind:'Lembrete para consultor e supervisor'};
 const recipients=[o.seller,...supervisors(o)].filter(Boolean).join(', ');
 const message='Lembrete de portabilidade · '+(o.client||o.ref)+'\nPedido '+o.ref+' · Linha '+l.phone+'\nO cliente precisa responder ao SMS de portabilidade enviado em '+br(l.sms)+'. Favor orientar e acompanhar o retorno.';
 dlg.innerHTML='<form><div class="row between"><h2>'+titles[action]+'</h2><button type="button" id="closeFlow">Fechar</button></div>'+
  (action==='accept'?'<p>Registre somente após verificar o aceite refletido no VivoCorp.</p>'+field('Data do aceite no VivoCorp','accepted',today(),'date','required max="'+today()+'"'):
   action==='error'?'<label>Motivo<textarea required name="reason" placeholder="Ex.: CPF do cedente divergente no VivoCorp"></textarea></label>':
   action==='start'?'<p>Informe a data e a hora em que abriu a limpeza no InfoB2B (horário de Brasília).</p>'+field('Data e hora da solicitação','spnAt',today()+'T'+localClock(),'datetime-local','required'):
   '<p>Para: '+escape(recipients||'Informe os responsáveis no pedido ou na solicitação vinculada.')+'</p><textarea id="flowMessage" readonly rows="5">'+escape(message)+'</textarea><button type="button" id="copyFlow">Copiar lembrete</button>')+
  ((flow.attempts?.length||flow.divergences?.length)?'<details><summary>Histórico de tentativas e divergências</summary><ul>'+[...(flow.attempts||[]).map(at=>'SPN · '+stamp(at)),...(flow.divergences||[]).map(x=>stamp(x.at)+' · '+x.reason)].map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul></details>':'')+
  '<button type="submit" class="primary">'+(action==='remind'?'Confirmar que avisei':'Salvar')+'</button></form>';
 $('closeFlow').onclick=()=>dlg.close();
 if(action==='remind')$('copyFlow').onclick=async()=>{try{await navigator.clipboard.writeText($('flowMessage').value);$('copyFlow').textContent='Copiado'}catch{$('flowMessage').select()}};
 dlg.querySelector('form').onsubmit=e=>{
  e.preventDefault();const form=new FormData(e.currentTarget);
  const nextLine={...l,flow:{...flow}};
  if(action==='accept'){
   const date=String(form.get('accepted'));
   if(!validNoticeDate(date)||date>today()||date<l.sms)return showValidation('Confira a data do aceite no VivoCorp.');
   nextLine.flow.acceptedAt=date+'T12:00:00-03:00';
  }
  if(action==='start'){
   const at=Date.parse(form.get('spnAt')+'-03:00');
   if(!Number.isFinite(at)||at>Date.now())return showValidation('Informe uma data e hora de solicitação que já ocorreu.');
   const iso=new Date(at).toISOString();
   nextLine.flow.spnAt=iso;nextLine.flow.smsDueAt=afterHours(iso,noticeSettings.smsHours);nextLine.flow.attempts=[...(flow.attempts||[]),iso];
  }
  if(action==='error'){
   const reason=String(form.get('reason')).trim();
   if(!reason)return showValidation('Informe o motivo da divergência.');
   nextLine.stage=correctionStage;nextLine.sms='';
   nextLine.flow={...nextLine.flow,divergences:[...(flow.divergences||[]),{at:now,reason}]};
   delete nextLine.flow.smsAt;delete nextLine.flow.remindedAt;delete nextLine.flow.acceptedAt;
  }
  if(action==='remind')nextLine.flow.remindedAt=now;
  const next={...o,lines:o.lines.map(x=>x.id===l.id?nextLine:x)};
  if(commit(data.map(x=>x.id===o.id?next:x),'Registro atualizado.',logOrderChange(next,o)))dlg.close();
 };
 dlg.showModal();
}
function importFlowDate(raw){
 const m=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 const date=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):/^\d{5}(?:\.0+)?$/.test(raw)?shiftDate('1899-12-30',Number(raw)):raw;
 return validNoticeDate(date)?date:'';
}
for(const id of ['agendaDateMode','agendaFrom','agendaTo','agendaOpen'])$(id).onchange=render;
const lastDeadlineAlertKey='dckbase-alertas-de-prazo';
let shownDeadlines={};
const dismissedDeadlineIds=new Set();
let visibleDeadlineIds=[];
$('dismissDeadlines').onclick=()=>{
 for(const id of visibleDeadlineIds)dismissedDeadlineIds.add(id);
 $('deadlineAlerts').hidden=true;
};
try{shownDeadlines=JSON.parse(localStorage.getItem(lastDeadlineAlertKey)||'{}')||{}}catch{}
function checkDeadlines(){
 const now=new Date().toISOString();
 const tasks=data.flatMap(o=>o.lines.map(l=>agendaItem(o,l,now))).filter(x=>
  x.label==='SMS pendente · conferir SPN no InfoB2B'||x.label==='Lembrar de responder o SMS')
  .map(x=>({id:x.l.id+':'+(x.time||x.flow.smsAt||x.l.sms),label:x.label,client:x.o.client}));
 const day=dayAt(now);
 for(const o of data)for(const l of o.lines){
  if(l.stage==='SMS enviado'&&validNoticeDate(l.sms)&&!l.flow?.acceptedAt&&!l.flow?.remindedAt&&shiftDate(l.sms,1)<=day&&plus3(l.sms)>day)
   tasks.push({id:l.id+':reenvio:'+l.sms,label:'SMS sem aceite · conferir reenvio',client:o.client});
 }
 for(const n of collectNotices())if(n.active&&!n.sent&&n.scheduled.ready)tasks.push({id:n.o.id+':'+n.id+':'+n.time+(n.id==='mve'&&n.o.postSaleQueuedAt?':'+n.o.postSaleQueuedAt:''),label:n.kind,client:n.o.client});
 const pending=tasks.filter(t=>!shownDeadlines[t.id]);
 const box=$('deadlineAlerts');
 const visible=tasks.filter(t=>!dismissedDeadlineIds.has(t.id));
 visibleDeadlineIds=visible.map(t=>t.id);
 box.hidden=!visible.length;
 const message=visible.length===1?[visible[0].client,visible[0].label].filter(Boolean).join(' · '):
  visible.length?visible.length+' tarefas chegaram ao prazo. Confira as filas de SMS, portabilidades e Pós-venda.':'';
 if($('deadlineMessage').textContent!==message)$('deadlineMessage').textContent=message;
 if(!pending.length)return;
 if(globalThis.Notification?.permission==='granted'){
  try{new Notification('DCKBase · Prazos operacionais',{body:pending.length===1?pending[0].label:pending.length+' novas tarefas chegaram ao prazo.',tag:'dckbase-prazo'})}catch{}
 }
 for(const task of pending)shownDeadlines[task.id]=true;
 try{localStorage.setItem(lastDeadlineAlertKey,JSON.stringify(shownDeadlines))}catch{}
}
function refreshDesktopAlerts(){
 const enabled=globalThis.Notification?.permission==='granted';
 $('desktopAlertsLabel').textContent=enabled?'Notificações ativas':'Ativar notificações';
 $('desktopAlerts').classList.toggle('notifications-enabled',enabled);
 $('desktopAlerts').title=enabled?'Testar notificações no PC':'Ativar notificações no PC';
}
refreshDesktopAlerts();
window.addEventListener('focus',refreshDesktopAlerts);
$('desktopAlerts').onclick=async()=>{
 if(!globalThis.Notification)return showValidation('Abra o painel pelo endereço local no navegador para usar notificações no PC.');
 try{
  const result=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  refreshDesktopAlerts();
  if(result!=='granted')return showValidation('Permita as notificações nas configurações do navegador.');
  new Notification('DCKBase · Notificações ativadas');
 }catch{showValidation('O navegador não conseguiu exibir a notificação no PC.')}
};
let lastAgendaClock=new Date().toISOString();
setInterval(()=>{
 const now=new Date().toISOString(),previous=lastAgendaClock;
 if(tab==='Registro de portabilidades'&&!document.querySelector('dialog[open]')){
  lastAgendaClock=now;
  const changed=dayAt(previous)!==dayAt(now)||data.some(o=>o.lines.some(l=>{
   if(l.stage!=='SPN solicitado'||!l.flow?.spnAt)return false;
   const due=smsDeadline(l.flow);
   return previous<due&&due<=now;
  }));
  if(changed){render();return}
 }
 checkDeadlines();
},15000);
window.addEventListener('focus',checkDeadlines);
