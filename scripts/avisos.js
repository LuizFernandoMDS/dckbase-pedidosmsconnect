'use strict';
const portfolios=['Novos casos','Carteira atrasada','A classificar'];
const portfolio=o=>portfolios.includes(o.portfolio)?o.portfolio:portfolios[2];
function demandTypeOptions(selected,includeUnknown=false){
 const labels=['Novas portabilidades','Portabilidades atrasadas','A classificar'];
 return portfolios.slice(0,includeUnknown?3:2).map((value,i)=>'<option value="'+escape(value)+'"'+(value===selected?' selected':'')+'>'+labels[i]+'</option>').join('');
}
const noticeDays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
let noticeViewFilter='open';
const noticeSettingsKey='dckbase-avisos-config';
const defaultSmsHours=24,defaultBillDays=20;
let noticeSettings={smsHours:defaultSmsHours,billDays:defaultBillDays,start:'09:00',end:'18:00',days:['1','2','3','4','5'],holidays:'',lead:0,portText:'',billText:''};
try{Object.assign(noticeSettings,JSON.parse(localStorage.getItem(noticeSettingsKey)||'{}'))}catch{}
const shiftDate=(value,days)=>{
 const d=new Date(value+'T12:00:00Z');
 d.setUTCDate(d.getUTCDate()+days);
 return d.toISOString().slice(0,10);
};
const validNoticeDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value))&&shiftDate(value,0)===value;
const workDay=value=>noticeSettings.days.includes(String(new Date(value+'T12:00:00Z').getUTCDay()))&&!noticeSettings.holidays.split(/[\s,;]+/).includes(value);
const localClock=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
function scheduleNotice(kind,target,date=today(),time=localClock()){
 let day=target;
 const direction=1;
 for(let i=0;!workDay(day)&&i<370;i++)day=shiftDate(day,direction);
 if(day>date)return {day,time:noticeSettings.start,ready:false};
 if(workDay(date)&&time>=noticeSettings.start&&time<noticeSettings.end)return {day:date,time,ready:true};
 if(workDay(date)&&time<noticeSettings.start)return {day:date,time:noticeSettings.start,ready:false};
 day=shiftDate(date,1);
 for(let i=0;!workDay(day)&&i<370;i++)day=shiftDate(day,1);
 return {day,time:noticeSettings.start,ready:false};
}
function contactWhatsApp(value){
 const n=digits(value);
 return /^55[1-9]\d9\d{8}$/.test(n)?n:/^[1-9]\d9\d{8}$/.test(n)?'55'+n:'';
}
const welcomeText=`O acesso ao Meu Vivo Empresas é essencial para liberar todas as facilidades e benefícios do seu plano.

É por lá que você acompanha suas linhas, faturas, solicita suporte e garante muito mais controle do seu negócio. É rapidinho!

🔹 Passo a passo para o primeiro acesso:
1️⃣ Acesse o MVE pelo link https://mve.vivo.com.br/oauth?logout=true
2️⃣ Informe o CPF do responsável
3️⃣ Crie sua senha
4️⃣ Pronto! Já pode usar todas as funções.

💬 "Assim que fizer o primeiro acesso, me confirma por aqui? Assim eu já sigo com a liberação da sua solicitação."`;
const collectionText=`Prezado(a) {cliente}.
Esperamos que esteja bem.
Identificamos em nosso sistema a existência de faturas pendentes de pagamento vinculadas ao seu cadastro.
Solicitamos, por gentileza, que verifique a situação e, caso o pagamento já tenha sido efetuado, desconsidere este aviso e nos encaminhe o comprovante para que possamos atualizar nossos registros.
Caso precise de informações adicionais, estamos à disposição para auxiliá-lo(a) através do site Vivo Empresas ou no contato desde e-mail.
Agradecemos pela atenção e pela parceria. Permanecemos à disposição para quaisquer esclarecimentos.

Atenciosamente,`;
function collectNotices(){
 return data.flatMap(o=>{
  const existing=o.notices||{}, entries=[];
  if(operationEmailOnly(o))return [];
  const acceptances=o.lines.filter(l=>['SMS enviado','Portada','Ativada'].includes(l.stage))
   .map(l=>l.flow?.acceptedAt).filter(at=>at&&Number.isFinite(Date.parse(at))).map(dayAt).sort();
  const direct=validNoticeDate(o.postSaleOn)?o.postSaleOn:'';
  if(direct||acceptances.length||existing.mve)entries.push({id:'mve',kind:'Primeiro acesso ao Meu Vivo Empresas',active:!!(direct||acceptances.length),
   time:direct||(acceptances.length?plus3(acceptances.at(-1)):today())});
  if(existing.mve?.at)entries.push({id:'cobranca',kind:'Conferir faturas pendentes',active:true,time:existing.mve.billOn||shiftDate(dayAt(existing.mve.at),defaultBillDays)});
  return entries.filter(n=>o.clearedNotices?.[n.id]!==n.time&&!(existing[n.id]?.at&&o.clearedNotices?.[n.id]===existing[n.id].at)).map(n=>({...n,o,sent:existing[n.id],contact:contactWhatsApp(o.representativeWhatsApp),scheduled:scheduleNotice(n.id,n.time)}));
 });
}
function showNoticeSettings(){
 const d=$('noticeDialog'),s=noticeSettings;
 d.innerHTML='<form class="post-settings-form"><div class="row between post-dialog-heading"><h2>Configurar horários</h2><button type="button" id="closeNoticeSettings">Fechar</button></div><p>Horário de Brasília. Confirme cada envio no WhatsApp.</p>'+
 '<div class="grid">'+field('Início dos envios','start',s.start,'time','required')+field('Fim dos envios','end',s.end,'time','required')+
 '</div><fieldset class="post-days"><legend>Dias de envio</legend><div class="actions">'+noticeDays.map((x,i)=>'<label><input type="checkbox" name="days" value="'+i+'" '+(s.days.includes(String(i))?'checked':'')+'>'+x+'</label>').join('')+'</div></fieldset>'+
 field('Feriados e folgas (AAAA-MM-DD)','holidays',s.holidays)+'<div class="actions post-dialog-footer"><button class="primary">Salvar horários</button></div></form>';
 $('closeNoticeSettings').onclick=()=>d.close();
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.currentTarget),next={...noticeSettings,...Object.fromEntries(f)};next.days=f.getAll('days');
  if(next.start>=next.end||!next.days.length||next.holidays.split(/[\s,;]+/).filter(Boolean).some(v=>!validNoticeDate(v)))return showValidation('Confira os horários, dias úteis e datas de folga.');
  try{localStorage.setItem(noticeSettingsKey,JSON.stringify(next))}catch{return showValidation('Não foi possível salvar as configurações.')}
  noticeSettings=next;d.close();render();
 };
 d.showModal();
}
function adjustQueuedDeadlines(smsHours,billDays){
 const billingOrders=new Set(collectNotices().filter(n=>n.id==='cobranca'&&!n.sent).map(n=>n.o.id));
 return data.map(order=>{
  const lines=order.lines.map(line=>{
   if(line.stage!=='SPN solicitado'||!line.flow?.spnAt)return line;
   return {...line,flow:{...line.flow,smsDueAt:afterHours(line.flow.spnAt,smsHours)}};
  });
  if(!billingOrders.has(order.id))return {...order,lines};
  const mve=order.notices.mve;
  return {...order,lines,notices:{...order.notices,mve:{...mve,billOn:shiftDate(dayAt(mve.at),billDays)}}};
 });
}
function showNoticeMessages(){
 const dialog=$('noticeDialog');
 dialog.innerHTML='<form class="post-message-form"><div class="row between post-dialog-heading"><h2>Mensagens e prazos</h2><button type="button" id="closeNoticeMessages">Fechar</button></div>'+
 '<p>Use <code>{cliente}</code> para inserir a razão social. As alterações valem para avisos ainda em aberto.</p>'+
 '<div class="grid post-message-grid"><label>Primeiro acesso ao Meu Vivo Empresas<textarea name="portText" rows="5" required>'+escape(noticeSettings.portText||welcomeText)+'</textarea></label>'+
 '<label>Faturas pendentes<textarea name="billText" rows="5" required>'+escape(noticeSettings.billText||collectionText)+'</textarea></label></div>'+
 '<div class="grid">'+field('Espera do SPN (horas)','smsHours',noticeSettings.smsHours,'number','min="0" max="8760" step="1" required')+
 field('Cobrança após primeiro acesso (dias)','billDays',noticeSettings.billDays,'number','min="0" max="365" step="1" required')+'</div>'+
 '<label class="manual-filter"><input name="adjustQueue" type="checkbox"> Ajustar pedidos em fila?</label>'+
 '<p>Marque para recalcular os prazos pendentes a partir das datas originais.</p>'+
 '<div class="actions post-dialog-footer"><button class="primary">Salvar mensagens e prazos</button><button type="button" id="restoreNoticeMessages">Restaurar textos padrão</button></div></form>';
 const form=dialog.querySelector('form');
 $('closeNoticeMessages').onclick=()=>dialog.close();
 $('restoreNoticeMessages').onclick=()=>{
  form.elements.portText.value=welcomeText;
  form.elements.billText.value=collectionText;
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const next={...noticeSettings};
  for(const name of ['portText','billText'])next[name]=form.elements[name].value.trim();
  if(!next.portText||!next.billText)return showValidation('Preencha as duas mensagens.');
  next.smsHours=form.elements.smsHours.valueAsNumber;
  next.billDays=form.elements.billDays.valueAsNumber;
  if(!Number.isInteger(next.smsHours)||next.smsHours<0||next.smsHours>8760||
     !Number.isInteger(next.billDays)||next.billDays<0||next.billDays>365)return showValidation('Confira os prazos de SMS e cobrança.');
  const adjusted=form.elements.adjustQueue.checked?adjustQueuedDeadlines(next.smsHours,next.billDays):null;
  let previous;
  try{
   previous=localStorage.getItem(noticeSettingsKey);
   localStorage.setItem(noticeSettingsKey,JSON.stringify(next));
  }catch{return showValidation('Não foi possível salvar as mensagens e os prazos.')}
  if(adjusted&&!commit(adjusted,'')){
   try{
    if(previous===null)localStorage.removeItem(noticeSettingsKey);
    else localStorage.setItem(noticeSettingsKey,previous);
   }catch{return showValidation('Reabra o painel para conferir quais configurações foram salvas.')}
   return;
  }
  noticeSettings=next;
  dialog.close();
  render();
  showSuccess(adjusted?'Configurações salvas e prazos pendentes ajustados.':'Configurações salvas. Os prazos em fila foram mantidos.');
 };
 dialog.showModal();
}
function noticeText(n){
 const standard=n.id==='cobranca'?collectionText:welcomeText;
 const custom=n.id==='cobranca'?noticeSettings.billText:noticeSettings.portText;
 const template=n.sent?standard:custom||standard;
 return template.replaceAll('{cliente}',()=>n.o.client||'{cliente}');
}
function manualNoticeStatus(n){
 if(n.sent)return 'Enviado';
 if(!n.contact)return 'Informar WhatsApp do representante';
 if(/\{cliente\}/.test(noticeText(n)))return 'Informar nome do cliente';
 return n.scheduled.ready?'Pronto para envio':'Aguardando horário';
}
function findManualNotice(orderId,noticeId){
 return collectNotices().find(n=>n.o.id===orderId&&n.id===noticeId);
}
function postOrderLabel(ref){
 const label=displayOrderRef(ref);
 return label==='Pedido a informar'?label:'Pedido '+label;
}
function openWhatsAppApp(contact,message){
 const query=new URLSearchParams({phone:contact,text:message});
 window.location.assign('whatsapp://send?'+query);
}
const whatsappIcon='<img src="assets/imagens/whatsapp.webp" width="22" height="22" alt="">';
function showManualNotice(displayed,immediate=false,shortcut=false){
 const dialog=$('manualNoticeDialog');
 const current=()=>findManualNotice(displayed.o.id,displayed.id);
 const n=current();
 if(!n)return render();
 const contact=(n.sent?.recipient||n.contact)?'+'+(n.sent?.recipient||n.contact):'WhatsApp do representante não informado';
 const sent=n.sent;
 if(shortcut&&(!n.contact||/\{cliente\}/.test(noticeText(n))))return showValidation(manualNoticeStatus(n)+'.');
 dialog.innerHTML='<form><div class="row between"><h2 id="manualNoticeHeading">'+escape(n.kind)+'</h2><button id="closeManualNotice" type="button">Fechar</button></div>'+
 '<p><strong>'+escape(n.o.client||'Razão social a informar')+'</strong> · '+escape(postOrderLabel(n.o.ref))+'</p>'+
 '<p>Destinatário: <strong>'+escape(contact)+'</strong></p>'+
 '<p>'+escape(sent?'Registrado em '+stamp(sent.at):manualNoticeStatus(n)+' · '+br(n.scheduled.day)+' às '+n.scheduled.time)+'</p>'+
 '<label>Mensagem padrão<textarea id="manualNoticeText" rows="6" readonly>'+escape(sent?.message||noticeText(n))+'</textarea></label>'+
 (!sent&&n.id==='cobranca'?'<label class="manual-filter"><input id="manualDebtCheck" type="checkbox"> Conferi que há fatura pendente para este cliente.</label>':'')+
 (!sent&&!n.scheduled.ready?'<label class="manual-filter"><input id="manualSendNow" type="checkbox" '+(immediate?'checked':'')+'> Enviar agora, fora da programação</label>':'')+
 '<p>O envio usa a conta conectada no aplicativo.</p>'+
 '<div class="actions"><button id="copyManualNotice" type="button">Copiar mensagem</button>'+
 (!sent?'<button id="openManualWhatsApp" type="button" class="wa-action">'+whatsappIcon+'Abrir WhatsApp</button><button id="markManualNotice" type="button">Marcar como enviado</button>':'')+
 '</div><p id="manualNoticeStatus" role="status"></p></form>';
 const status=message=>{$('manualNoticeStatus').textContent=message};
 $('closeManualNotice').onclick=()=>dialog.close();
 let openedEarly=false;
 const canSend=(register=false)=>{
  const live=current();
  const override=$('manualSendNow')?.checked||register&&openedEarly;
  if(!live||!live.active||live.sent||!live.contact||/\{cliente\}/.test(noticeText(live))||(!live.scheduled.ready&&!override)){
   status(live?manualNoticeStatus(live):'O aviso saiu da fila.');return null;
  }
  if(live.contact!==n.contact||noticeText(live)!==noticeText(n)){
   status('Os dados mudaram. Feche e abra a prévia novamente.');return null;
  }
  if(live.id==='cobranca'&&!$('manualDebtCheck').checked){
   status('Confirme a pendência da fatura para continuar.');return null;
  }
  return live;
 };
 $('copyManualNotice').onclick=async()=>{
  if(!sent&&!canSend())return;
  try{await navigator.clipboard.writeText($('manualNoticeText').value);status('Mensagem copiada.')}
  catch{$('manualNoticeText').select();status('Texto selecionado. Use Ctrl+C para copiar.')}
 };
 function openConversation(fromShortcut=false){
  const checkDebt=fromShortcut&&n.id==='cobranca';
  if(!checkDebt&&!canSend())return;
  const warnings=[];
  if(checkDebt)warnings.push('Você conferiu que há fatura pendente para este cliente?');
  if(!current()?.scheduled.ready)warnings.push('O aviso está fora da programação. Deseja abrir o WhatsApp agora?');
  const open=()=>{
   if(checkDebt)$('manualDebtCheck').checked=true;
   const live=canSend();
   if(!live)return;
   openWhatsAppApp(live.contact,noticeText(live));
   openedEarly=!live.scheduled.ready;
   status('Envie pelo aplicativo e volte para registrar o envio.');
  };
  if(warnings.length)showConfirmation(warnings.join(' '),'Abrir WhatsApp',open);
  else open();
 }
 if(!sent){
  $('openManualWhatsApp').onclick=()=>openConversation();
  $('markManualNotice').onclick=()=>{
   if(!canSend(true))return;
   showConfirmation('Você já enviou esta mensagem pelo WhatsApp?','Registrar envio',()=>{
    const live=canSend(true);
    if(!live)return;
    const at=new Date().toISOString();
    const billSchedule=live.id==='mve'?{billOn:shiftDate(dayAt(at),noticeSettings.billDays)}:{};
    const updated={...live.o,notices:{...live.o.notices,[live.id]:{at,...billSchedule,mode:'manual',outsideSchedule:openedEarly||!live.scheduled.ready,recipient:live.contact,message:noticeText(live)}}};
    if(commit(data.map(o=>o.id===updated.id?updated:o),'Envio manual registrado.'))dialog.close();
   });
  };
 }
 dialog.querySelector('form').onsubmit=e=>e.preventDefault();
 dialog.showModal();
 if(shortcut&&!sent)openConversation(true);
}
function noticeGroup(status){
 if(status==='Enviado')return 'sent';
 if(status==='Pronto para envio')return 'ready';
 if(status==='Aguardando horário')return 'scheduled';
 return 'missing';
}
function renderNotices(q){
 const s=noticeSettings;
 $('noticeHours').textContent=s.days.map(day=>noticeDays[day]).join(', ')+' · '+s.start+' às '+s.end+' (Brasília)';
 const orderQuery=normalize($('noticeOrderNumber').value);
 const matching=collectNotices()
  .filter(n=>(n.active||n.sent)&&(!selection||portfolio(n.o)===selection))
  .filter(n=>matchesQueue(q,[n.o.ref,n.o.client,n.o.cnpj,n.o.representativeWhatsApp,n.kind,manualNoticeStatus(n)],[n.o.cnpj,n.o.representativeWhatsApp,n.o.ref]))
  .filter(n=>!orderQuery||normalize(n.o.ref).includes(orderQuery))
  .map(n=>({...n,status:manualNoticeStatus(n),group:noticeGroup(manualNoticeStatus(n))}));
 renderWorkspaceSummary([
  ['ready','send','Prontos para envio',matching.filter(n=>n.group==='ready').length],
  ['waiting','clock','Agendados',matching.filter(n=>n.group==='scheduled').length],
  ['issue','alert','Dados pendentes',matching.filter(n=>n.group==='missing').length]
 ]);
 const groups=[['open','Em aberto'],['ready','Prontos'],['scheduled','Agendados'],['missing','Dados pendentes'],['sent','Enviados']];
 const inView=(n,view)=>view==='open'?n.group!=='sent':n.group===view;
 const views=$('noticeViews');
 views.innerHTML=groups.map(([id,label])=>'<button type="button" data-view="'+id+'" aria-pressed="'+(noticeViewFilter===id)+'">'+label+' <span class="post-count">'+matching.filter(n=>inView(n,id)).length+'</span></button>').join('');
 views.querySelectorAll('button').forEach(button=>button.onclick=()=>{
  noticeViewFilter=button.dataset.view;
  render();
  views.querySelector('[aria-pressed="true"]').focus();
 });
 const entries=matching.filter(n=>inView(n,noticeViewFilter)).sort((a,b)=>{
  if(a.sent&&b.sent)return b.sent.at.localeCompare(a.sent.at);
  const priority=['ready','missing','scheduled'];
  return priority.indexOf(a.group)-priority.indexOf(b.group)||a.scheduled.day.localeCompare(b.scheduled.day)||a.scheduled.time.localeCompare(b.scheduled.time);
 });
 setQueueClear(entries.length,'Os avisos exibidos sairão da fila e deixarão de gerar notificações. Os pedidos e o histórico de envios continuarão salvos.',()=>{
  const byOrder=new Map();
  for(const n of entries){
   if(!byOrder.has(n.o.id))byOrder.set(n.o.id,{});
   byOrder.get(n.o.id)[n.id]=n.sent?.at||n.time;
  }
  if(commit(data.map(o=>byOrder.has(o.id)?{...o,clearedNotices:{...o.clearedNotices,...byOrder.get(o.id)}}:o),''))showSuccess('Fila de pós-venda limpa.');
 });
 const button=(i,label,act)=>'<button type="button" data-index="'+i+'" data-action="'+act+'">'+label+'</button>';
 $('results').innerHTML=entries.length?'<table><thead><tr><th>Cliente / pedido</th><th>Aviso</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+entries.map((n,i)=>{
  const date=n.sent?stamp(n.sent.at):br(n.scheduled.day)+' às '+n.scheduled.time;
  const tone=n.group==='sent'||n.group==='ready'?'good':n.group==='missing'?'due':'';
  return '<tr><td>'+workspaceRecord(n.o.client||'Razão social a informar')+'<br><small>'+escape(postOrderLabel(n.o.ref))+'</small></td>'+
   '<td>'+escape(n.kind)+'</td><td>'+badge(n.status,tone)+'<small class="post-date">'+escape(date)+'</small></td>'+
   '<td><div class="actions">'+button(i,n.sent?'Ver registro':'Revisar mensagem','review')+button(i,'Abrir pedido','edit')+(n.sent?'':'<button type="button" class="wa-action wa-icon" data-index="'+i+'" data-action="whatsapp" aria-label="Abrir WhatsApp" title="Abrir WhatsApp">'+whatsappIcon+'</button>')+'</div></td></tr>';
 }).join('')+'</tbody></table>':'<div class="empty">Nenhum aviso nesta exibição. Confira os filtros ou registre um pós-venda.</div>';
 bindWorkspaceDetails(entries,n=>n.o.id+':'+n.id,n=>workspaceDetailTitle(n.o.client||'Aviso')+
  workspacePeople([['Pedido',postOrderLabel(n.o.ref)],['Representante',n.sent?.recipient||n.contact],['Situação',n.status],['Horário comercial',$('noticeHours').textContent]])+
  '<h3>'+escape(n.kind)+'</h3><div class="operation-next">'+operationIcon(n.sent?'check':'calendar')+
  '<div><strong>'+ (n.sent?'Enviado em':'Programado para')+'</strong><br>'+
  escape(n.sent?stamp(n.sent.at):br(n.scheduled.day)+' às '+n.scheduled.time)+'</div></div>', 'Selecione um aviso para ver a programação.');
 $('results').querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{
  const displayed=entries[Number(b.dataset.index)];
  if(b.dataset.action==='edit'){edit(displayed.o,false,null,[],'','post');return}
  const shortcut=b.dataset.action==="whatsapp";
  showManualNotice(displayed,shortcut,shortcut);
 });
}
$('noticeOrderNumber').oninput=render;
$('noticeSettings').onclick=showNoticeSettings;
$('noticeMessages').onclick=showNoticeMessages;
$('noticeImport').onclick=showDirectPostSale;
setInterval(()=>{if(tab==='Pós-venda')render()},60000);

function prepareDirectPostSale(rows,date,immediate=false){
 const next=[...data],warnings=[],orderIds=[];
 let added=0;
 for(const [i,row] of rows.entries()){
  const cnpj=digits(row.cnpj),client=row.client.trim(),ref=row.ref.trim(),contact=contactWhatsApp(row.contact);
  const warn=message=>warnings.push('Registro '+(i+1)+' · '+message);
  if(!validCNPJ(cnpj)||!client||!contact){warn('Informe razão social, CNPJ válido e WhatsApp do representante.');continue}
  const candidates=next.filter(o=>ref?normalize(o.ref)===normalize(ref):digits(o.cnpj)===cnpj);
  if(candidates.length>1){warn('Mais de um pedido para este CNPJ. Informe o número do pedido.');continue}
  const existing=candidates[0];
  if(existing&&operationEmailOnly(existing)){warn('Este pedido é tratado exclusivamente por e-mail.');continue}
  if(existing&&digits(existing.cnpj)!==cnpj){warn('O número do pedido já está associado a outro CNPJ.');continue}
  if(existing?.notices?.mve){warn('O primeiro acesso já foi enviado. Para cadastrar novamente, exclua esse envio na aba Histórico.');continue}
  const cleared=existing?.postSaleOn&&existing.clearedNotices?.mve===existing.postSaleOn;
  if(existing?.postSaleOn&&!cleared&&!immediate){warn('O primeiro acesso já está na fila. Abra o aviso para revisar a mensagem.');continue}
  if(existing?.representativeWhatsApp&&contactWhatsApp(existing.representativeWhatsApp)!==contact){warn('O telefone diverge do representante no pedido. Atualize o cadastro antes de prosseguir.');continue}
  const clearedNotices={...existing?.clearedNotices};
  delete clearedNotices.mve;
  const record=existing?{...existing,postSaleOn:immediate&&!cleared&&existing.postSaleOn?existing.postSaleOn:date,postSaleQueuedAt:new Date().toISOString(),clearedNotices,representativeWhatsApp:contact}:
   {...order(),ref:ref||'IMP-'+uid(),cnpj,client,representativeWhatsApp:contact,postSaleOn:date,postSaleQueuedAt:new Date().toISOString()};
  if(existing)next[next.indexOf(existing)]=record;
  else next.push(record);
  added++;orderIds.push(record.id);
 }
 return {next,added,warnings,orderIds};
}
function showDirectPostSale(){
 const dlg=$('noticeDialog');
 dlg.innerHTML='<div class="row between post-dialog-heading"><h2>Registrar pós-venda</h2><button id="closeDirectPost">Fechar</button></div>'+
 '<div class="actions post-mode"><button type="button" id="postSingleTab" aria-pressed="true">Um cliente</button><button type="button" id="postBatchTab" aria-pressed="false">Importar em lote</button></div>'+
 '<form id="directPostForm"><div class="grid">'+field('Razão social','client','')+field('CNPJ','cnpj','','text','inputmode="numeric"')+
 field('WhatsApp do representante','contact','','tel')+field('Número do pedido (opcional)','ref','')+
 field('Data para primeiro contato','date',today(),'date','required')+'</div>'+
 '<div class="actions post-dialog-footer"><button class="primary" type="submit">Adicionar à fila</button><button type="submit" value="immediate">Preparar envio agora</button></div></form>'+
 '<section id="directPostBatch" hidden><p>Use uma planilha com Razão social, CNPJ, WhatsApp do representante e, se disponível, Número do pedido.</p>'+
 '<div class="grid">'+field('Data do primeiro contato do lote','batchDate',today(),'date','id="directPostBatchDate"')+'<label>Arquivo Excel, CSV ou TSV<input type="file" id="directPostFile" accept=".xlsx,.csv,.tsv"></label>'+
 '<label>Aba do Excel<select id="directPostSheet" disabled></select></label></div>'+
 '<div class="actions post-dialog-footer"><button id="directPostTemplate">Baixar modelo CSV</button><button id="directPostConfirm" class="primary" disabled>Adicionar lote</button></div></section>'+
 '<p id="directPostStatus" role="status"></p><div id="directPostWarnings"></div>';
 const form=$('directPostForm'),confirmBatch=$('directPostConfirm'),sheet=$('directPostSheet');
 let rows=[],sheets=[],sequence=0;
 function setMode(batch){
  form.hidden=batch;$('directPostBatch').hidden=!batch;
  $('postSingleTab').setAttribute('aria-pressed',String(!batch));$('postBatchTab').setAttribute('aria-pressed',String(batch));
  $('directPostStatus').textContent='';$('directPostWarnings').innerHTML='';
 }
 $('postSingleTab').onclick=()=>setMode(false);
 $('postBatchTab').onclick=()=>setMode(true);
 const show=result=>{
  $('directPostStatus').textContent=result.added+' cliente(s) pode(m) entrar no Pós-venda.';
  $('directPostWarnings').innerHTML=result.warnings.length?'<details open><summary>Ocorrências ('+result.warnings.length+')</summary><ul>'+result.warnings.map(w=>'<li>'+escape(w)+'</li>').join('')+'</ul></details>':'';
 };
 function add(items,date,immediate=false){
  if(!validNoticeDate(date))return showValidation('Informe a data do primeiro contato.');
  const result=prepareDirectPostSale(items,date,immediate);
  show(result);
  if(!result.added)return;
  if(commit(result.next,result.added+' cliente(s) adicionado(s) ao Pós-venda.')){
   noticeViewFilter='open';$('noticeOrderNumber').value='';$('search').value='';selection='';render();
   rows=[];confirmBatch.disabled=true;
   if(result.warnings.length){$('directPostStatus').textContent=result.added+' cliente(s) adicionado(s). Confira as ocorrências abaixo.';return}
   dlg.close();
   if(immediate){const notice=findManualNotice(result.orderIds[0],'mve');if(notice)showManualNotice(notice,true)}
  }
 }
 function load(input){
  const records=input.filter(r=>r.some(value=>String(value??'').trim()));
  if(records.length<2)throw Error('Inclua cabeçalhos e pelo menos um cliente.');
  const map=detectColumns(records[0]);
  const contact=map.representativeWhatsApp>=0?map.representativeWhatsApp:records[0].findIndex(v=>columnKey(v)==='whatsapp do representante');
  if(contact<0||map.client<0||map.cnpj<0)throw Error('Confira os cabeçalhos Razão social, CNPJ e WhatsApp do representante.');
  rows=records.slice(1).map(r=>Object.fromEntries([['client',map.client],['cnpj',map.cnpj],['contact',contact],['ref',map.ref]].map(([k,i])=>[k,String(r[i]??'').trim()])));
  const result=prepareDirectPostSale(rows,$('directPostBatchDate').value||today());
  show(result);confirmBatch.disabled=!result.added;
 }
 function failure(error){rows=[];confirmBatch.disabled=true;$('directPostWarnings').innerHTML='';$('directPostStatus').textContent=error.message;showValidation(error.message)}
 async function readSheet(run,index){try{const result=await sheets[index].get();if(run===sequence)load(result)}catch(e){if(run===sequence)failure(e)}}
 $('closeDirectPost').onclick=()=>{sequence++;dlg.close()};
 $('directPostTemplate').onclick=()=>download('modelo-pos-venda.csv','\uFEFFRazão social;CNPJ;WhatsApp do representante;Número do pedido\r\n','text/csv;charset=utf-8');
 form.onsubmit=e=>{
  e.preventDefault();
  const fields=new FormData(form);
  const immediate=e.submitter?.value==='immediate';
  add([Object.fromEntries(['cnpj','client','contact','ref'].map(k=>[k,String(fields.get(k)||'').trim()]))],immediate?today():form.elements.date.value,immediate);
 };
 confirmBatch.onclick=()=>add(rows,$('directPostBatchDate').value);
 $('directPostFile').onchange=async e=>{
  const file=e.target.files[0],run=++sequence;
  rows=[];confirmBatch.disabled=true;sheet.disabled=true;sheet.innerHTML='';
  $('directPostWarnings').innerHTML='';$('directPostStatus').textContent=file?'Lendo arquivo…':'';
  if(!file)return;
  try{
   if(file.name.toLowerCase().endsWith('.xlsx')){
    const list=await workbook(file);if(run!==sequence)return;
    if(!list.length)throw Error('Nenhuma aba encontrada.');
    sheets=list;sheet.innerHTML=options(list.map(s=>s.name),list[0].name);sheet.disabled=false;
    await readSheet(run,0);
   }else{
    const raw=await file.text();if(run===sequence)load(delimited(raw.replace(/^\uFEFF/,'')));
   }
  }catch(error){if(run===sequence)failure(error)}
 };
 sheet.onchange=()=>{confirmBatch.disabled=true;readSheet(++sequence,sheet.selectedIndex)};
 dlg.showModal();
}
