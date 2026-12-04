'use strict';
const $=id=>document.getElementById(id);
const key='dckbase-operacoes-v1';
const themeKey='dckbase-operacoes-tema';
const themeToggle=$('themeToggle');
try{themeToggle.checked=localStorage.getItem(themeKey)==='dark'}catch{}
function applyTheme(){document.documentElement.dataset.theme=themeToggle.checked?'dark':'light'}
themeToggle.onchange=()=>{applyTheme();try{localStorage.setItem(themeKey,document.documentElement.dataset.theme)}catch{}};
applyTheme();
const steps=['Conferir cedente','SPN solicitado','SPN liberado','SMS enviado','Portada','Ativada','Corrigir cedente'];
const spnStageLabel=value=>({'SPN solicitado':'Limpeza de SPN aberta','SPN liberado':'Limpeza de SPN feita'})[value]||value;
const spnHistoryText=value=>String(value??'').replace(/Limpeza de SPN solicitada|SPN solicitado/g,'Limpeza de SPN aberta').replace(/SPN liberado/g,'Limpeza de SPN feita');
const auditStates=['Pendente','Recontato','Aprovada','Com divergência'];
const types=['Móvel + banda larga','Banda larga','Móvel'];
const checks={identity:'Titular e dados do pedido',line:'Linhas e plano móvel',fiber:'Endereço e plano de banda larga',price:'Valor e condições da contratação'};
const uid=()=>crypto.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const digits=v=>String(v??'').replace(/\D/g,'');
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validPhone=v=>/^\d{10,11}$/.test(digits(v));
function validCPF(value){
  const n=digits(value);
  if(n.length!==11||/^(\d)\1+$/.test(n))return false;
  return [9,10].every(k=>([...n.slice(0,k)].reduce((s,d,i)=>s+Number(d)*(k+1-i),0)*10%11)%10===Number(n[k]));
}
const dayInSaoPaulo=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const today=()=>dayInSaoPaulo();
const plus3=d=>{const date=new Date(d+'T12:00:00Z');if(!Number.isFinite(+date))return '';date.setUTCDate(date.getUTCDate()+3);return date.toISOString().slice(0,10)};
const br=d=>d?d.split('-').reverse().join('/'):'';
const due=l=>l.stage==='SMS enviado'&&plus3(l.sms)&&plus3(l.sms)<=today();
const auditChecks=type=>['identity',...(type!=='Banda larga'?['line']:[]),...(type!=='Móvel'?['fiber']:[]),'price'];
const order=()=>({id:uid(),ref:'',seller:'',client:'',cnpj:'',cpf:'',type:types[0],contact:'',details:'',portfolio:'Novos casos',billDate:'',openedOn:today(),lines:[],audit:{status:'Pendente',checks:[],date:'',notes:''}});
const line=()=>({id:uid(),phone:'',carrier:'',holder:'',cpf:'',stage:steps[0],protocol:'',sms:'',note:''});
let data=[],demands=[],batches=[],tab='Registro de portabilidades',selection='',draft,original,reviewWarnings=[],reviewSource='';
try{const saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved))data=saved;else if(saved?.version===2&&Array.isArray(saved.orders)&&Array.isArray(saved.demands)){data=saved.orders;demands=saved.demands;batches=Array.isArray(saved.batches)?saved.batches.filter(validBatch):[];}}catch{ $('notice').textContent='Não foi possível ler os registros deste navegador.'; }
const snapshot=(orders,list,lots=batches)=>({version:2,orders,demands:list,batches:lots});
function validBatch(b){return !!b&&typeof b.id==='string'&&typeof b.name==='string'&&typeof b.requester==='string'&&Array.isArray(b.rows)&&Array.isArray(b.rows[0])&&b.rows.every(r=>Array.isArray(r)&&r.every(v=>v==null||['string','number','boolean'].includes(typeof v)))&&Array.isArray(b.links)&&b.links.length===b.rows.length-1&&b.links.every(group=>Array.isArray(group)&&group.every(l=>typeof l.orderId==='string'&&typeof l.lineId==='string'));}
function commit(next,message,list=demands,lots=batches){try{localStorage.setItem(key,JSON.stringify(snapshot(next,list,lots)));}catch{alert('Não foi possível salvar neste navegador.');return false;}data=next;demands=list;batches=lots;render();$('notice').textContent=message;return true}
function selectTab(next,filter='') {if(next!==tab&&(next==='Histórico'||tab==='Histórico'))$('search').value='';tab=next;selection=filter;render()}
const options=(items,current)=>items.map(v=>'<option'+(v===current?' selected':'')+'>'+escape(v)+'</option>').join('');
function badge(status,style=''){return '<span class="pill '+style+'">'+escape(status)+'</span>'}
const navigation = [
 ['Registro de portabilidades', '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>'],
 ['Auditorias', '<path d="M15 5h3a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2h3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 14 2.5 2.5L16 11"/>'],
 ['Pós-venda', '<path d="M21 11a8 8 0 0 1-8 8H9l-5 2v-5a8 8 0 0 1-1-5 8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z"/><path d="M8 10h8m-8 4h5"/>'],
 ['Histórico', '<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>']
];
function matchesQueue(q,fields,identifiers=[]){
 if(!q)return true;
 if(fields.some(value=>normalize(value).includes(q)))return true;
 const number=digits(q);
 return number.length>=3&&/^[\d.+()/\s-]+$/.test(q)&&identifiers.some(value=>digits(value).includes(number));
}
function setQueueClear(count,description,run){
 const button=$('clearQueue');
 button.disabled=!count;
 button.onclick=count?async()=>{
  if(!confirm('Limpar '+count+' registro(s) exibido(s) em “'+$('queue').textContent+'”? '+description))return;
  button.disabled=true;
  try{await run()}catch{showValidation('Não foi possível limpar a fila. Tente novamente.')}
  finally{render()}
 }:null;
}
function render(){
 checkDeadlines();
 setQueueClear(0);
 $('tabs').innerHTML=navigation.map(([label,shape])=>{
  const current=label===tab;
  return '<button data-tab="'+label+'" '+(current?'aria-current="page" aria-selected="true"':'aria-selected="false"')+' type="button">'+
   '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+shape+'</svg>'+
   '<span>'+(label==='Registro de portabilidades'?'Operações':label)+'</span></button>';
 }).join('');
 $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>selectTab(b.dataset.tab));

 const central=tab==='Registro de portabilidades',agendaView=central&&flowViews.includes(workView),auditView=tab==='Auditorias',noticeView=tab==='Pós-venda',historyView=tab==='Histórico';
 $('mainHeading').textContent=central?'Operações de portabilidade':tab;
 const controls=$('panelControls');
 const controlParent=document.querySelector('.sidebar');
 if(controls.parentElement!==controlParent)controlParent.append(controls);
 $('workspaceGrid').hidden=central;
 $('workspaceActions').hidden=central;
 $('operations').hidden=!central;$('operationEntry').hidden=!central;
 $('otherEntry').hidden=central;$('otherResults').hidden=central;
 if(central){$('workViews').hidden=true;$('agendaFilters').hidden=true;renderOperations();return}
 $('queue').textContent=central?workView:tab;
 $('workViews').hidden=!central;$('agendaFilters').hidden=!agendaView;
 $('workViews').innerHTML=flowViews.map(v=>'<button type="button" aria-pressed="'+(v===workView)+'">'+v+'</button>').join('');
 $('workViews').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(workView===b.textContent)return;workView=b.textContent;selection='';$('search').value='';$('agendaFrom').value='';$('agendaTo').value='';render()});
 $('actionHeading').closest('.panel').hidden=true;
 configureWorkspaceHeader();
 $('searchHeading').closest('.top').classList.toggle('history-top',historyView);
 $('historyDates').hidden=!historyView;
 $('queueFilter').hidden=historyView||auditView;
 $('exportHistory').hidden=!historyView;
 $('clearQueue').hidden=historyView;
 $('noticeActions').hidden=!noticeView;
 $('noticeViews').hidden=!noticeView;
 $('noticeOrderFilter').hidden=!noticeView;
 $('auditActions').hidden=!auditView;$('auditDates').hidden=true;
 $('resetSearchFilters').hidden=auditView;
 $('actionHeading').textContent=noticeView?'Fila de WhatsApp':auditView?'Receber roteiro de auditoria':'Entrada de pedidos';
 $('actionDescription').textContent=noticeView?'Prepare as mensagens e registre os envios pelo WhatsApp.':auditView?'Importe o documento emitido pelo consultor.':'Importe uma planilha ou cole os dados do pedido.';
 $('searchHeading').textContent=historyView?'Buscar registros':noticeView?'Buscar avisos':auditView?'Buscar auditorias':'Buscar pedidos';
 $('dates').hidden=true;$('newDemand').hidden=true;
 $('dailyReport').hidden=!(auditView||central);
 $('filterLabel').textContent=noticeView||agendaView?'Tipo de demanda':'Filtrar por situação';
 $('search').placeholder=auditView?'Razão social, CNPJ ou consultor':'Pedido, vendedor, cliente ou linha';
 const filters=noticeView||agendaView?portfolios:auditView?auditPdfStates:types;
 $('filter').innerHTML='<option value="">Todos</option>'+(noticeView||agendaView?demandTypeOptions(selection,true):options(filters,selection));
 $('searchHint').textContent=historyView?'Filtre movimentações e envios por cliente, pedido ou período.':agendaView?'Busque nesta etapa. Os filtros de data e tipo de demanda também valem para a limpeza.':auditView?'Busque pelo cliente, CNPJ, consultor ou situação.':'Busque pelo cliente, CNPJ, pedido ou WhatsApp do representante.';
 $('search').placeholder=agendaView?'Cliente, CNPJ, pedido, cotação, linha ou situação':auditView?'Cliente, CNPJ, consultor ou situação':'Cliente, CNPJ, pedido ou WhatsApp do representante';
 $('noticeOrderFilter').parentElement.classList.toggle('audit-search-only',auditView);
 if(historyView)$('search').placeholder='Cliente, CNPJ ou número do pedido';
 const q=normalize($('search').value);
 if(agendaView)renderAgenda(q);
 else if(auditView)renderAuditInbox(q);
 else if(noticeView)renderNotices(q);
 else if(historyView)renderHistory(q);
 labelResponsiveTables($('results'));
}
function labelResponsiveTables(container){
 for(const table of container.querySelectorAll('table')){
  const headings=Array.from(table.querySelectorAll('thead th'),th=>th.textContent.trim());
  if(!headings.length)continue;
  table.classList.add('responsive-results');
  table.setAttribute('role','table');
  for(const group of [table.tHead,...table.tBodies]){
   if(!group)continue;
   group.setAttribute('role','rowgroup');
   for(const row of group.rows){
    row.setAttribute('role','row');
    for(const [i,cell] of Array.from(row.cells).entries()){
     const isHeading=group===table.tHead;
     cell.setAttribute('role',isHeading?'columnheader':'cell');
     if(isHeading)continue;
     const label=document.createElement('span');
     label.className='mobile-cell-label';
     label.setAttribute('aria-hidden','true');
     label.textContent=headings[i]||'Ações';
     const value=document.createElement('div');
     value.className='mobile-cell-content';
     value.append(...cell.childNodes);
     cell.append(label,value);
    }
   }
  }
 }
}
function bindDemandLinks(container){
 container.querySelectorAll('[data-linked-demand]').forEach(b=>b.onclick=()=>editDemand(demands.find(d=>d.id===b.dataset.linkedDemand)));
 container.querySelectorAll('[data-new-linked-demand]').forEach(b=>b.onclick=()=>editDemand(undefined,data.find(o=>o.id===b.dataset.newLinkedDemand)));
}
$('search').oninput=render;$('filter').onchange=e=>{selection=e.target.value;render()};
const displayOrderRef=value=>usesInternalRef(value)?'Pedido a informar':value||'Pedido a informar';
function formatField(value,kind){
 let number=digits(value);
 if(kind==='phone'){
  if((number.length===12||number.length===13)&&number.startsWith('55'))number=number.slice(2);
  if(number.length<3||number.length>11)return number;
  const local=number.slice(2),prefix=local.length>8?5:4;
  return '('+number.slice(0,2)+') '+local.slice(0,prefix)+(local.length>prefix?'-'+local.slice(prefix):'');
 }
 const parts=kind==='cnpj'?[2,3,3,4,2]:[3,3,3,2];
 const separators=kind==='cnpj'?['.','.','/','-']:['.','.','-'];
 if(number.length>parts.reduce((total,size)=>total+size,0))return number;
 let position=0;
 return parts.map((size,i)=>{
  const part=number.slice(position,position+size);position+=size;
  return part?(i?separators[i-1]:'')+part:'';
 }).join('');
}
const formatQueueCnpj=value=>formatField(value,'cnpj');
const formatQueuePhone=value=>formatField(value,'phone');
$('resetSearchFilters').onclick=()=>{
 $('search').value='';selection='';
 if(tab==='Histórico'){
  $('historyFrom').value='';$('historyTo').value='';
 }else if(tab==='Auditorias'){
  for(const id of ['auditFrom','auditTo','auditSignatureFilter'])$(id).value='';
  $('auditDateField').value='received';
 }else if(tab==='Pós-venda'){
  noticeViewFilter='open';$('noticeOrderNumber').value='';
 }
 else{
  $('agendaFrom').value='';$('agendaTo').value='';
  $('agendaDateMode').value='target';$('agendaOpen').checked=false;
 }
 render();
};
function field(label,name,value,type='text',attrs=''){
 const mask=name==='cnpj'?'cnpj':name==='cpf'||name.endsWith('_cpf')?'cpf':type==='tel'?'phone':'';
 return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+escape(mask?formatField(value,mask):value)+'" '+(mask?'data-mask="'+mask+'" ':'')+attrs+'></label>';
}
document.addEventListener('input',event=>{
 const input=event.target,mask=input.dataset?.mask;
 if(!mask)return;
 const value=formatField(input.value,mask);
 if(value!==input.value)input.value=value;
});
let activeEditorLine='',editorMode='',selectedSpnLines=new Set();
function edit(item,focusAudit=false,prefill=null,warnings=[],source='',mode='',lineId=''){
 editorMode=mode;activeEditorLine=lineId;selectedSpnLines=new Set(lineId?[lineId]:[]);original=item;reviewWarnings=warnings;reviewSource=source;draft=structuredClone(item??prefill??order());drawEditor();$('editor').showModal();if(focusAudit)$('audit')?.scrollIntoView({block:'start'});
}
function capture(){
 const form=new FormData($('orderform'));
 if(editorMode==='spn')selectedSpnLines=new Set(form.getAll('spnLines'));
 for(const k of ['ref','seller','requester','client','cnpj','cpf','type','contact','details','quote','portfolio','billDate','openedOn','representativeWhatsApp'])draft[k]=form.get(k).trim()||(k==='ref'&&usesInternalRef(draft.ref)?draft.ref:'');
 if(form.has('auditStatus'))draft.audit={status:form.get('auditStatus'),date:form.get('auditDate'),notes:form.get('auditNotes').trim(),checks:form.getAll('auditCheck')};
 draft.lines.forEach(l=>{for(const k of ['phone','carrier','holder','cpf','stage','sms','protocol','note','portabilityNumber'])l[k]=form.has(l.id+'_'+k)?form.get(l.id+'_'+k).trim():l[k]});
}
function drawEditor(){
 const o=draft,a=o.audit;
 const spn=editorMode==='spn',sms=editorMode==='sms',post=editorMode==='post',completion=editorMode==='completion';
 const heading={spn:'Limpeza de SPN',sms:'Validar envio de SMS',completion:'Concluir portabilidade',post:'Contato para pós-venda'}[editorMode]||'Editar pedido';
 const currentLine=o.lines.find(l=>l.id===activeEditorLine);
 const pendingLines=o.lines.filter(l=>[steps[0],correctionStage].includes(l.stage));
 const canRequest=spn&&pendingLines.length>0;
 const hasSchedule=spn&&currentLine?.stage==='SPN solicitado'&&currentLine.flow?.spnAt;
 const ref=field('Número do pedido','ref',usesInternalRef(o.ref)?'':o.ref,'text','placeholder="Informe o número real"');
 const company=field('Razão social','client',o.client)+field('CNPJ','cnpj',o.cnpj,'text','inputmode="numeric"');
 const quote=field('Número da cotação','quote',o.quote);
 const whatsapp=field('WhatsApp do representante do CNPJ','representativeWhatsApp',o.representativeWhatsApp,'tel');
 const primary=company+ref+(sms||completion?quote:'')+(post?whatsapp:'');
 const extra=field('Solicitante','requester',o.requester)+(!sms&&!completion?quote:'')+(!post?whatsapp:'')+field('Vendedor','seller',o.seller)+field('CPF do cliente / responsável','cpf',o.cpf,'text','inputmode="numeric"')+
  '<label>Serviço<select name="type" id="servicetype">'+options(types,o.type)+'</select></label>'+field('Telefone de contato do cliente','contact',o.contact,'tel')+
  '<label>Tipo de demanda<select name="portfolio">'+demandTypeOptions(portfolio(o),true)+'</select></label>'+field('Vencimento da primeira fatura','billDate',o.billDate,'date')+field('Data de origem do pedido','openedOn',o.openedOn,'date')+
  '<label class="wide">Detalhes da venda<textarea name="details">'+escape(o.details)+'</textarea></label>';
 const lineFields=l=>{
  const n=k=>l.id+'_'+k;
  const number=field('Linha com DDD',n('phone'),l.phone,'tel','required');
  const allowed=steps.filter(stage=>stage===l.stage||(!editorMode||spn&&['Conferir cedente','SPN solicitado',correctionStage].includes(stage)||
   sms&&(l.stage==='SPN solicitado'&&stage==='SPN liberado'||l.stage==='SPN liberado'&&stage==='SMS enviado')||
   completion&&(l.stage==='SMS enviado'&&stage==='Portada'||l.stage==='Portada'&&stage==='Ativada')));
  const stage='<label>Etapa<select name="'+n('stage')+'">'+allowed.map(value=>'<option value="'+escape(value)+'"'+(value===l.stage?' selected':'')+'>'+escape(spnStageLabel(value))+'</option>').join('')+'</select></label>';

  const cedent=field('Nome completo do cedente',n('holder'),l.holder)+field('CPF do cedente',n('cpf'),l.cpf,'text','inputmode="numeric"');
  const smsFields=field('Nº da portabilidade',n('portabilityNumber'),l.portabilityNumber)+field('Data do SMS',n('sms'),l.sms,'date','max="'+today()+'"');
  const spnStage=spn?'<input type="hidden" name="'+n('stage')+'" value="'+escape(l.stage)+'">':stage;
  const eligible=pendingLines.some(p=>p.id===l.id);
  const choose=spn&&eligible?'<label class="spn-line-choice"><input type="checkbox" name="spnLines" value="'+escape(l.id)+'" '+(selectedSpnLines.has(l.id)||o.lines.length===1?'checked':'')+'> Incluir na solicitação</label>':'';
  const legend=spn?formatQueuePhone(l.phone)||'Nova linha':'Dados da linha';
  return '<fieldset class="stage-line"><legend>'+escape(legend)+'</legend><div class="grid">'+number+spnStage+
   (spn?(l.stage===correctionStage?cedent:''):sms?cedent+smsFields:completion?smsFields:'')+choose+'</div>'+
   (spn?'<button type="button" class="spn-remove-line" data-remove="'+escape(l.id)+'">Remover linha</button>':
    '<details><summary>Dados adicionais da linha</summary><div class="grid">'+(!sms?cedent:'')+(!sms&&!completion?smsFields:'')+
    field('Operadora de origem',n('carrier'),l.carrier)+field('Observação',n('note'),l.note)+'</div><button type="button" data-remove="'+escape(l.id)+'">Remover linha</button></details>')+'</fieldset>';

 };
 const mainLines=o.lines.filter(l=>l.id===activeEditorLine);
 const otherLines=o.lines.filter(l=>l.id!==activeEditorLine);
 const lineContent=spn?'<section class="spn-lines"><div class="row between"><h3>Linhas do pedido ('+o.lines.length+')</h3><button type="button" id="addline">Adicionar linha</button></div>'+o.lines.map(lineFields).join('')+'</section>':mainLines.map(lineFields).join('')+(otherLines.length?(mainLines.length||post?
   '<details><summary>Outras linhas do pedido</summary>'+otherLines.map(lineFields).join('')+'</details>':otherLines.map(lineFields).join('')):'');
 $('editor').innerHTML='<form id="orderform"'+(spn?' class="spn-editor"':'')+'><div class="row between"><h2>'+heading+'</h2><button type="button" id="closeedit">Fechar</button></div>'+
 (spn?(hasSchedule?'<p class="workflow-marker">Lembrete de SPN · '+escape(stamp(smsDeadline(currentLine.flow)))+'</p>':
   '<p class="spn-intro">Abra a limpeza no InfoB2B. Ao registrar aqui, começa o prazo de '+noticeSettings.smsHours+' h.</p>'):sms?'<p>Confira a limpeza no InfoB2B. Acompanhe o disparo e o aceite do SMS no VivoCorp.</p>':'')+
 (spn?'<section class="spn-order" aria-label="Identificação do pedido"><h3>Dados do pedido</h3><div class="grid">'+primary+'</div></section>':'<div class="grid">'+primary+'</div>')+lineContent+
 '<details class="editor-extra"><summary>Dados complementares</summary><div class="grid">'+extra+'</div>'+(!spn?'<button type="button" id="addline">Adicionar linha</button>':'')+'</details>'+
 (!spn?'<details class="legacy-audit"><summary>Auditoria vinculada</summary><fieldset id="audit"><legend>Auditoria por ligação</legend><div class="grid"><label>Resultado<select name="auditStatus">'+options(auditStates,a.status)+'</select></label>'+
 field('Data da ligação','auditDate',a.date,'date','max="'+today()+'"')+'</div><div class="checks">'+auditChecks(o.type).map(k=>'<label><input type="checkbox" name="auditCheck" value="'+k+'" '+(a.checks.includes(k)?'checked':'')+'>'+checks[k]+'</label>').join('')+'</div>'+
 '<label>Observações<textarea name="auditNotes" placeholder="Divergência, retorno combinado ou protocolo">'+escape(a.notes)+'</textarea></label></fieldset></details>':'')+
 '<div class="row stage-actions">'+(canRequest?'<button class="primary" type="submit" value="request-spn">Registrar limpeza de SPN aberta</button>':'')+
 '<button '+(canRequest?'':'class="primary" ')+'type="submit">Salvar dados</button>'+(original?'<button type="button" id="delete">Excluir pedido</button>':'')+'</div><p id="editerror" role="alert"></p></form>';
 $('closeedit').onclick=()=>$('editor').close();
 $('addline').onclick=()=>{capture();const added=line();draft.lines.push(added);activeEditorLine=added.id;selectedSpnLines.add(added.id);drawEditor();$('orderform').querySelector('[name$="_phone"]:last-of-type')?.focus()};
 $('servicetype').onchange=()=>{capture();drawEditor()};
 $('editor').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(!confirm('Remover esta linha do pedido? A alteração será aplicada ao salvar.'))return;capture();draft.lines=draft.lines.filter(l=>l.id!==b.dataset.remove);drawEditor()});
 if(original)$('delete').onclick=()=>{if(confirm('Excluir o pedido e suas linhas?')&&commit(data.filter(x=>x.id!==o.id),'Pedido excluído.',demands.map(d=>d.links.some(l=>l.id===o.id)?{...d,events:[...d.events,event('Pedido '+o.ref,'Pedido excluído do painel.')]}:d)))$('editor').close()};
 $('orderform').onsubmit=e=>{
  e.preventDefault();capture();
  const fail=m=>{$('editerror').textContent=m;showValidation(m)};
  draft.cnpj=digits(draft.cnpj);draft.cpf=digits(draft.cpf);
  if(draft.cnpj&&!validCNPJ(draft.cnpj))return fail('Confira o CNPJ do cliente.');
  if(draft.cpf&&!validCPF(draft.cpf))return fail('Confira o CPF do cliente ou responsável.');
  if(!draft.ref&&e.submitter?.value!=='request-spn')return fail('Preencha o número do pedido.');
  if(draft.contact&&!validPhone(formatQueuePhone(draft.contact)))return fail('Confira o telefone para auditoria. Informe o DDD.');
  if(data.some(x=>x.id!==o.id&&normalize(x.ref)===normalize(o.ref)))return fail('Confira o número do pedido. Já existe um registro com esse número.');
  if(e.submitter?.value==='request-spn'){
   const selected=o.lines.filter(l=>selectedSpnLines.has(l.id)&&[steps[0],correctionStage].includes(l.stage));
   if(!selected.length)return fail('Marque pelo menos uma linha para registrar a solicitação.');
   const missing=[!o.client&&'razão social',!o.cnpj&&'CNPJ',(!o.ref||usesInternalRef(o.ref))&&'número do pedido'].filter(Boolean);
   if(missing.length)return fail('Para registrar o SPN, informe: '+missing.join(', ')+'.');
   for(const l of selected)l.stage='SPN solicitado';
  }
  if(o.type==='Banda larga'&&o.lines.length)return fail('Confira o serviço selecionado. Este pedido tem linhas em portabilidade.');
  const seen=new Set();
  for(const l of o.lines){
   l.phone=digits(l.phone);l.cpf=digits(l.cpf);
   if(!validPhone(l.phone))return fail('Informe cada linha com DDD.');
   if(seen.has(l.phone)||data.some(x=>x.id!==o.id&&x.lines.some(y=>y.phone===l.phone&&y.stage!=='Ativada')))return fail('Linha duplicada ou já em acompanhamento: '+l.phone+'.');
   seen.add(l.phone);
   if(l.cpf&&!validCPF(l.cpf))return fail('Confira o CPF do cedente da linha '+l.phone+'.');
   const previous=original?.lines.find(x=>x.id===l.id),previousStage=previous?.stage;
   const stageIndex=l.stage===correctionStage?0:steps.indexOf(l.stage);
   if(previousStage===correctionStage&&!['Corrigir cedente','SPN solicitado'].includes(l.stage))return fail('Depois de corrigir o cedente, registre a nova abertura da limpeza de SPN.');
   if(l.stage!==previousStage&&previousStage==='SPN solicitado'&&stageIndex>=2&&(!previous.flow?.spnAt||Date.parse(smsDeadline(previous.flow))>Date.now()))return fail('Registre a solicitação e aguarde o prazo de limpeza de SPN deste pedido.');
   if((!previousStage||previousStage==='Conferir cedente')&&stageIndex>=2)return fail('Registre primeiro a solicitação de limpeza de SPN.');
   if(l.stage==='Portada'&&previousStage==='SMS enviado'&&(!previous.flow?.acceptedAt||plus3(dayAt(previous.flow.acceptedAt))>today()))return fail('Registre o aceite e aguarde o prazo antes de concluir a portabilidade.');
   if(l.stage==='SMS enviado'&&previousStage!=='SMS enviado'&&previousStage!=='SPN liberado')return fail('Confirme a liberação do SPN antes de registrar o SMS.');
   if(l.stage==='SMS enviado'&&previous?.flow?.spnAt&&l.sms<dayAt(previous.flow.spnAt))return fail('A data do SMS deve ser posterior ou igual à da solicitação de SPN.');
   l.flow=transitionFlow(l,previous,new Date().toISOString());
   if(stageIndex>(previousStage===correctionStage?0:steps.indexOf(previousStage))){
    const missing=[];
    if(stageIndex>=1){
     if(usesInternalRef(draft.ref))missing.push('número real do pedido');
     if(!draft.cnpj)missing.push('CNPJ');
     if(!draft.client)missing.push('razão social');
    }
    if(stageIndex>=3){
     if(!draft.quote)missing.push('número da cotação');
     if(l.holder.split(/\s+/).length<2)missing.push('nome completo do cedente');
     if(!validCPF(l.cpf))missing.push('CPF válido do cedente');
     if(!l.portabilityNumber)missing.push('nº da portabilidade');
    }
    if(missing.length)return fail('Para avançar a linha '+l.phone+', informe '+missing.join(', ')+'.');
   }
   if(l.stage==='SMS enviado'&&!l.sms)return fail('Informe a data de envio do SMS da linha '+l.phone+'.');
  }
  if(!spn&&auditChecks(o.type).some(k=>!o.audit.checks.includes(k))&&o.audit.status==='Aprovada')return fail('Confirme todos os itens do serviço antes de aprovar a auditoria.');
  if(!spn&&o.audit.status!=='Pendente'&&!o.audit.date)return fail('Informe a data da ligação.');
  if(!spn&&o.audit.status==='Com divergência'&&!o.audit.notes)return fail('Descreva a divergência nas observações.');
  if(commit(original?data.map(x=>x.id===o.id?o:x):[o,...data],e.submitter?.value==='request-spn'?'Limpeza de SPN aberta. A conferência foi agendada para daqui a '+noticeSettings.smsHours+' h.':'Pedido salvo.',logOrderChange(o,original)))$('editor').close();
 };
}

function delimited(text){
 const first=text.split(/\r?\n/).slice(0,15).sort((a,b)=>(b.match(/[;\t,]/g)||[]).length-(a.match(/[;\t,]/g)||[]).length)[0]||'';
 const sep=first.includes('\t')?'\t':first.includes(';')?';':',';
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'&&quoted&&text[i+1]==='"'){field+='"';i++}
  else if(c==='"'&&(quoted||!field))quoted=!quoted;
  else if(!quoted&&c===sep){row.push(field);field=''}
  else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;rows.push([...row,field]);row=[];field=''}
  else field+=c;
 }
 if(quoted)throw Error('Há aspas sem fechamento no texto.');
 if(field||row.length)rows.push([...row,field]);
 return rows;
}
async function workbook(file){
 if(file.size>15e6)throw Error('Divida a planilha em arquivos de até 15 MB.');
 const buf=await file.arrayBuffer(),v=new DataView(buf),bytes=new Uint8Array(buf),decoder=new TextDecoder();
 let end=v.byteLength-22;
 while(end>=Math.max(0,v.byteLength-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
 if(end<Math.max(0,v.byteLength-65557))throw Error('Arquivo XLSX inválido.');
 const entries=new Map();let p=v.getUint32(end+16,true);
 for(let i=0;i<v.getUint16(end+10,true);i++){
  if(v.getUint32(p,true)!==0x02014b50)throw Error('Estrutura XLSX incompatível.');
  const n=v.getUint16(p+28,true);
  entries.set(decoder.decode(bytes.slice(p+46,p+46+n)),{offset:v.getUint32(p+42,true),method:v.getUint16(p+10,true),size:v.getUint32(p+20,true),expanded:v.getUint32(p+24,true)});
  p+=46+n+v.getUint16(p+30,true)+v.getUint16(p+32,true);
 }
 async function xml(name){
  const e=entries.get(name);if(!e)return null;
  if(e.expanded>40e6)throw Error('A aba excede o tamanho suportado.');
  const start=e.offset+30+v.getUint16(e.offset+26,true)+v.getUint16(e.offset+28,true);
  const part=bytes.slice(start,start+e.size);
  if(![0,8].includes(e.method))throw Error('Compactação XLSX incompatível.');
  const raw=e.method===0?part:await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const doc=new DOMParser().parseFromString(decoder.decode(raw),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('XML inválido na planilha.');
  return doc;
 }
 const book=await xml('xl/workbook.xml'),relations=await xml('xl/_rels/workbook.xml.rels'),strings=await xml('xl/sharedStrings.xml');
 const joined=el=>[...el.querySelectorAll('t')].map(t=>t.textContent).join('');
 const shared=[...(strings?.querySelectorAll('si')??[])].map(joined);
 return [...(book?.querySelectorAll('sheet')??[])].map(sheet=>{
  const rel=[...(relations?.querySelectorAll('Relationship')??[])].find(r=>r.getAttribute('Id')===sheet.getAttribute('r:id'));
  const target=rel?.getAttribute('Target')??'';
  return {name:sheet.getAttribute('name'),get:async()=>{
   const doc=await xml(target.startsWith('/')?target.slice(1):'xl/'+target);
   if(!doc)throw Error('Aba não encontrada.');
   return [...doc.querySelectorAll('sheetData > row')].map(r=>{
    const row=[];for(const c of r.querySelectorAll('c')){
     const letters=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]??'';
     const index=[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
     if(index<0||index>16383)continue;
     const val=c.querySelector('v')?.textContent??'';
     row[index]=c.getAttribute('t')==='s'?shared[Number(val)]??'':c.getAttribute('t')==='inlineStr'?joined(c):val;
    }return row;
   });
  }};
 });
}
const columns={
 ref:['Número do pedido','pedido','protocolo pedido','id pedido','n pedido','nº pedido','numero pedido','nro pedido','codigo do pedido','nº do pedido','protocolo do pedido','NR_PEDIDO'],
 quote:['Número da cotação','cotacao','numero cotacao','n da cotacao','n cotacao','id cotacao','codigo cotacao','NR_COTACAO'],
 supervisor:['Supervisor','NM_SUPERVISOR'],
 seller:['Vendedor','consultor','responsavel'],
 client:['Razão social','nome empresarial','cliente','nome cliente','nome do cliente','empresa','nome','nome completo','NM_CLIENTE'],
 cnpj:['CNPJ do cliente','cnpj','CD_CNPJ_CLIENTE'],
 type:['Serviço','tipo','tipo venda','produto','TP_SOLICITACAO'],
 contact:['Telefone para auditoria','contato','telefone contato'],
 details:['Detalhes da venda','plano','observacao','detalhes'],
 phone:['Linha em portabilidade','linhas em portabilidade','linha a portar','linhas a portar','linha portada','linhas portadas','linha','linhas','numero da linha','numero portado','msisdn','telefone a portar','telefone portado','telefone portabilidade','NR_LINHA'],
 genericPhone:['Telefone','celular','numero de telefone','telefone celular'],
 portabilityNumber:['Número da portabilidade','n da portabilidade','n portabilidade','numero portabilidade','protocolo de portabilidade','id portabilidade'],
 carrier:['Operadora de origem','operadora','doadora','NM_OPERADORA_DOADORA'],
 representativeWhatsApp:['WhatsApp do representante do CNPJ','whatsapp representante','telefone representante'],
 openedOn:['Data de origem do pedido','data de origem','data do pedido','data de entrada'],
 stage:['Etapa da linha confirmada no VivoCorp','etapa da linha','etapa','status portabilidade'],
 billDate:['Vencimento da primeira fatura','vencimento','data de vencimento','primeira fatura'],
 holder:['Nome do cedente','cedente','nome cedente','nome completo do cedente','titular'],
 cpf:['CPF do cedente','cpf cedente','documento cedente','cpf do titular da linha'],
 customerCpf:['CPF do cliente','cpf do responsavel','cpf']
};
function columnKey(value){
 return normalize(String(value??'').replace(/[º°]/g,'')).replace(/[^a-z0-9]+/g,' ').replace(/\bnro\b/g,'n').trim();
}
function detectColumns(header){
 const keys=Array.from(header,columnKey);
 return Object.fromEntries(Object.entries(columns).map(([k,names])=>[k,names.map(columnKey).map(alias=>keys.indexOf(alias)).find(i=>i>=0)??-1]));
}
function importedPhones(value){
 return [...new Set(value.split(/[,;/|\n]+/).map(v=>{
  const n=digits(v);
  return /^55\d{10,11}$/.test(n)?n.slice(2):n;
 }).filter(validPhone))];
}
const usesInternalRef=ref=>String(ref||'').startsWith('IMP-');
function importDialog(initial=portfolios[0],initialFile=null,onImported=null){
 let sourceFile=initialFile;
 const modal=$('importer');let rows=[],sheets=[],preview=[],lineLinks=[],loaded=0,fileRun=0,detected={},reportFile=false,excluded=0;
 modal.innerHTML='<div class="row between"><h2>Importar planilha</h2><button id="closeimport">Fechar</button></div><p>Selecione a planilha. O painel identifica as colunas e prepara os registros automaticamente.</p>'+
 '<div class="grid"><label>Tipo de demanda<select id="importPortfolio">'+demandTypeOptions(initial)+'</select></label>'+field('Solicitante do lote','importRequester','','text','id="importRequester"')+
 '<label><span class="entry-action"><img src="assets/imagens/excel.svg" alt="">Arquivo Excel, CSV ou TSV</span><input id="importfile" type="file" accept=".xlsx,.csv,.tsv,.txt"></label><label>Aba<select id="sheet" disabled></select></label></div>'+
 '<div class="actions"><button id="template">Baixar modelo CSV</button></div><div id="mapping"></div><p id="importstatus" role="status"></p><div id="importpreview" class="scroll"></div><button id="applyimport" class="primary" disabled>Importar</button>';
 $('closeimport').onclick=()=>modal.close();
 $('template').onclick=()=>download('modelo-pedidos.csv','\uFEFF'+Object.entries(columns).filter(([k])=>k!=='genericPhone').map(([,x])=>x[0]).join(';')+'\r\n','text/csv;charset=utf-8');
 $('importPortfolio').onchange=()=>{if(rows.length>1)review()};
 const fail=e=>{rows=[];preview=[];$('mapping').textContent='';$('importpreview').textContent='';$('applyimport').disabled=true;$('importstatus').textContent=e.message;showValidation(e.message)};
 function loadRows(input){
  const ranked=input.slice(0,15).map((row,index)=>({index,score:Object.values(detectColumns(row)).filter(v=>v>=0).length})).sort((a,b)=>b.score-a.score);
  const header=ranked[0]?.score>=2?ranked[0].index:0;
  rows=input.slice(header);

  if(rows.length<2)throw Error('Inclua cabeçalhos e pelo menos um registro.');
  detected=detectColumns(rows[0]);
  const headers=rows[0].map(columnKey);
  reportFile=['nr pedido','nr linha','tp solicitacao','supervisor'].every(key=>headers.includes(key));
  excluded=0;
  if(reportFile){
   const candidates=rows.slice(1).filter(row=>columnKey(row[detected.type]).includes('com portabilidade'));
   excluded=rows.length-1-candidates.length;
   rows=[rows[0],...candidates];
   $('importPortfolio').value=portfolios[1];
  }
  const needsMapping=detected.phone<0||detected.ref<0||detected.cnpj<0;
  $('mapping').innerHTML=needsMapping?'<details><summary>Ajustar colunas (opcional)</summary><div class="grid">'+Object.entries(columns).map(([k,names])=>{
   const match=detected[k];
   return '<label>'+names[0]+'<select data-map="'+k+'"><option value="-1">Sem coluna</option>'+Array.from(rows[0],(h,i)=>'<option value="'+i+'" '+(i===match?'selected':'')+'>'+escape(h||'Coluna '+(i+1))+'</option>').join('')+'</select></label>';
  }).join('')+'</div></details>':'';
  $('mapping').querySelectorAll('select').forEach(s=>s.onchange=review);review();
 }
 function review(){
  const map={...detected,...Object.fromEntries([...$('mapping').querySelectorAll('select')].map(s=>[s.dataset.map,Number(s.value)]))};
  const grouped=new Map(),issues=[],phones=new Map(data.flatMap(o=>o.lines.filter(l=>l.stage!=='Ativada').map(l=>[l.phone,o.ref])));
  lineLinks=rows.slice(1).map(()=>[]);
  let skipped=0,inferred=0;
  for(const [i,r] of rows.slice(1).entries()){
   const get=k=>String(r[map[k]]??'').trim();
   const realRef=get('ref'),quote=get('quote'),seller=get('seller'),typed=columnKey(get('type'));
   const cpfText=get('cpf')||(get('holder')&&columnKey(rows[0][map.customerCpf])==='cpf'?get('customerCpf'):'');
   const cpf=digits(cpfText).padStart(11,'0');
   const explicitNonPort=/banda larga|^fibra$|^internet$|^linha nova$|^novo numero$|^ativacao nova$|sem portabilidade/.test(typed);
   const explicitPort=/portabilidade|\bportar\b|\bportado\b/.test(typed)&&!explicitNonPort;
   const candidate=get('phone')||(!explicitNonPort?get('genericPhone'):'');
   const lineNumbers=importedPhones(candidate);
   const warn=message=>issues.push('Registro '+(i+1)+' · '+message);
   if(explicitNonPort&&!get('phone')){skipped++;warn('Serviço sem portabilidade.');continue}
   if(!lineNumbers.length){skipped++;warn('Linha a portar não identificada ou inválida.');continue}
   const doc=digits(get('cnpj'));
   const companyKey=doc||normalize(get('client'));
   const groupKey=realRef?'pedido:'+normalize(realRef):quote&&companyKey?'cotacao:'+normalize(quote)+':'+companyKey:'linha:'+lineNumbers[0];
   const existingOrder=grouped.get(groupKey)||(realRef?data.find(o=>normalize(o.ref)===normalize(realRef)):null);
   const identityMatches=existingOrder&&doc&&digits(existingOrder.cnpj)===doc.padStart(14,'0');
   const known=identityMatches?existingOrder.lines:[];
   lineLinks[i]=known.filter(l=>lineNumbers.includes(l.phone)).map(l=>({orderId:existingOrder.id,lineId:l.id,supervisor:get('supervisor'),seller}));
   const usable=lineNumbers.filter(phone=>!phones.has(phone)&&!known.some(l=>l.phone===phone));
   if(usable.length!==lineNumbers.length)warn('Linha já cadastrada ou repetida no lote.');
   if(!usable.length){if(!lineLinks[i].length)skipped++;continue}
   const key=groupKey;
   const existing=realRef?data.find(o=>normalize(o.ref)===normalize(realRef)):null;
   const previous=grouped.get(key)||existing;
   if(previous?.type==='Banda larga'){skipped++;warn('Pedido já cadastrado como banda larga.');continue}
   if(previous&&previous.cnpj&&digits(get('cnpj'))&&previous.cnpj!==digits(get('cnpj')).padStart(14,'0')){skipped++;warn('CNPJ diferente para o mesmo número de pedido.');continue}
   const type=/combo|movel.*(fibra|banda larga)/.test(typed)?types[0]:types[2];
   const o=previous?{...previous,lines:[...previous.lines]}:{...order(),ref:realRef||'IMP-'+uid(),quote,seller,type,openedOn:'',portfolio:$('importPortfolio').value};
   o.quote ||= quote;
   o.seller ||= seller;
   const customerCpf=digits(get('customerCpf')).padStart(11,'0');
   if(validCPF(customerCpf)&&(!cpfText||map.cpf>=0))o.cpf ||= customerCpf;
   if(!get('phone')&&!explicitPort)inferred+=usable.length;
   o.openedOn ||= importFlowDate(get('openedOn'));
   for(const k of ['client','contact','details','representativeWhatsApp'])o[k]||=get(k);
   const rawDate=get('billDate');
   const parts=rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
   let billDate=parts?parts[3]+'-'+parts[2].padStart(2,'0')+'-'+parts[1].padStart(2,'0'):rawDate;
   if(/^\d{5}(?:\.0+)?$/.test(rawDate))billDate=shiftDate('1899-12-30',Number(rawDate));
   if(validNoticeDate(billDate)&&(!o.billDate||o.billDate===billDate))o.billDate=billDate;
   else if(rawDate)issues.push('Registro '+(i+1)+' · Confira o vencimento da primeira fatura.');
   const cnpj=get('cnpj');
   if(cnpj){
    const doc=digits(cnpj).padStart(14,'0');
    if(validCNPJ(doc)&&(!o.cnpj||o.cnpj===doc))o.cnpj=doc;
    else issues.push('Registro '+(i+1)+' · Confira o CNPJ do cliente.');
   }
   const stageLabel=normalize(get('stage'));
   const confirmedStage=['Portada','Ativada'].find(v=>normalize(v)===stageLabel);
   if(stageLabel&&(!confirmedStage||o.portfolio!==portfolios[1]))issues.push('Registro '+(i+1)+' · Etapa ignorada. Use Portada ou Ativada somente na carteira atrasada, após conferir no VivoCorp.');
   const valid=!cpfText||validCPF(cpf);
   if(!valid)warn('Confira o CPF do cedente.');
   for(const phone of usable){
    const imported={...line(),phone,seller,supervisor:get('supervisor'),...(reportFile?{intakeReview:'required'}:{}),carrier:get('carrier'),holder:get('holder'),cpf:cpfText&&valid?cpf:'',
     portabilityNumber:get('portabilityNumber'),
     stage:o.portfolio===portfolios[1]&&confirmedStage&&(get('phone')||explicitPort)?confirmedStage:steps[0],
     note:valid?'':'Conferir CPF informado na planilha.'};
    o.lines.push(imported);
    lineLinks[i].push({orderId:o.id,lineId:imported.id,supervisor:get('supervisor'),seller});
    phones.set(phone,o.ref);
   }
   grouped.set(key,o);

  }
  preview=[...grouped.values()];loaded=preview.reduce((n,o)=>n+o.lines.length-(data.find(x=>x.id===o.id)?.lines.length||0),0);
  const linkedRows=lineLinks.filter(group=>group.length).length;
  $('importstatus').textContent=(reportFile?excluded+' registros fora do escopo. Comunicação por e-mail. ':'')+linkedRows+' registro(s) vinculado(s) à devolução. '+preview.length+' pedido(s), '+loaded+' linha(s) para importar. '+skipped+' registro(s) ignorado(s). ' + preview.flatMap(o=>o.lines).filter(l=>l.stage==='Portada').length+' linha(s) importada(s) como Portada.'+(inferred?' '+inferred+' telefone(s) entram na limpeza para conferir se são linhas a portar.':'');
  $('importpreview').innerHTML=(preview.length?'<table class="agenda-table"><thead><tr><th>Cliente e pedido</th><th>Linhas</th><th>Situação</th></tr></thead><tbody>'+preview.slice(0,12).map(o=>{
   const missing=usesInternalRef(o.ref)||!o.cnpj||!o.client;
   return '<tr><td><strong>'+escape(o.client||'Cliente a identificar')+'</strong><span class="agenda-meta">'+escape(usesInternalRef(o.ref)?'Pedido a informar':o.ref)+'</span></td><td>'+o.lines.length+'</td><td><span class="state-card state-'+(missing?'pending':'ready')+'">'+(missing?'Dados pendentes':'Pronto para importar')+'</span></td></tr>';
  }).join('')+'</tbody></table>':'')+
   (issues.length?'<details><summary>Ver avisos ('+issues.length+')</summary><ol>'+issues.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ol></details>':'');
  $('applyimport').disabled=!preview.length&&!lineLinks.some(group=>group.length);

 }

 async function readImportFile(file){
  if(!file)return;
  sourceFile=file;
  const seq=++fileRun;$('applyimport').disabled=true;$('sheet').disabled=true;$('importstatus').textContent='Lendo arquivo…';
  try{
   if(file.name.toLowerCase().endsWith('.xlsx')){
    const list=await workbook(file);if(seq!==fileRun)return;sheets=list;
    if(!sheets.length)throw Error('Nenhuma aba encontrada.');
    $('sheet').innerHTML=options(sheets.map(s=>s.name),sheets[0].name);$('sheet').disabled=false;
    await readSheet(seq,0);
   }else{const raw=await file.text();if(seq===fileRun)loadRows(delimited(raw.replace(/^\uFEFF/,'')))}
  }catch(error){if(seq===fileRun)fail(error)}
 }
 $('importfile').onchange=e=>readImportFile(e.target.files[0]);
 async function readSheet(seq,index){
  try{const result=await sheets[index].get();if(seq===fileRun)loadRows(result)}catch(e){if(seq===fileRun)fail(e)}
 }
 $('sheet').onchange=e=>{const index=e.target.selectedIndex;$('applyimport').disabled=true;readSheet(++fileRun,index)};
 $('applyimport').onclick=()=>{
  review();
  if(!preview.length&&!lineLinks.some(group=>group.length))return;
  let linked=demands;
  const incoming=new Map(preview.map(o=>[o.id,o]));
  for(const o of preview)if(o.lines.length)linked=logOrderChange(o,data.find(x=>x.id===o.id),linked);
  const next=[...data.map(o=>incoming.get(o.id)||o),...preview.filter(o=>!data.some(x=>x.id===o.id))];
  const file=sourceFile;
  const batch={id:uid(),emailOnly:reportFile,name:file.name+(sheets.length?' · '+$('sheet').value:''),requester:$('importRequester').value.trim(),rows:rows.map(r=>Array.from(r,v=>String(v??''))),links:lineLinks};
  if(commit(next,loaded+' linha(s) importada(s).',linked,[...batches,batch])){workView=flowViews[0];selectTab('Registro de portabilidades');modal.close();onImported?.(file)}
 };
 modal.showModal();
 if(initialFile)readImportFile(initialFile);
}
$('import').onclick=()=>importDialog();
function download(name,content,mime){
 const url=URL.createObjectURL(new Blob([content],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('backup').onclick=()=>download('dckbase-backup-'+today()+'.json',JSON.stringify(snapshot(data,demands),null,2),'application/json');
$('restore').onclick=()=>$('backupfile').click();
const strings=(value,fields)=>value&&fields.every(k=>typeof value[k]==='string');
const idOk=id=>/^[a-z0-9-]+$/i.test(id);
const dateOk=d=>!d||/^\d{4}-\d{2}-\d{2}$/.test(d)&&!!plus3(d);
function validBackup(o){
 return strings(o,['id','ref','seller','client','type','contact','details'])&&idOk(o.id)&&o.ref.trim()&&types.includes(o.type)&&
 (o.events===undefined||Array.isArray(o.events)&&o.events.every(validActivity))&&
 (o.quote===undefined||typeof o.quote==='string')&&
 strings(o.audit,['status','date','notes'])&&auditStates.includes(o.audit.status)&&dateOk(o.audit.date)&&Array.isArray(o.audit.checks)&&o.audit.checks.every(k=>Object.hasOwn(checks,k))&&
 Array.isArray(o.lines)&&new Set(o.lines.map(l=>l?.id)).size===o.lines.length&&o.lines.every(l=>strings(l,['id','phone','carrier','holder','cpf','stage','protocol','sms','note'])&&(l.portabilityNumber===undefined||typeof l.portabilityNumber==='string')&&idOk(l.id)&&validPhone(l.phone)&&steps.includes(l.stage)&&dateOk(l.sms));
}
$('backupfile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  const b=JSON.parse(await file.text());
  if(![1,2].includes(b?.version)||!Array.isArray(b.orders)||!b.orders.every(validBackup)||new Set(b.orders.map(o=>o.id)).size!==b.orders.length||new Set(b.orders.map(o=>normalize(o.ref))).size!==b.orders.length)throw Error();
  const list=b.version===1?[]:b.demands;
  if(!Array.isArray(list)||!list.every(validDemand)||new Set(list.map(d=>d.id)).size!==list.length)throw Error();
  if(confirm('Restaurar '+b.orders.length+' pedido(s) e '+list.length+' demanda(s)? O backup substituirá os registros que estão neste navegador.'))commit(b.orders,'Backup restaurado.',list,Array.isArray(b.batches)?b.batches.filter(validBatch):[]);
 }catch{$('notice').textContent='Arquivo inválido. Escolha um backup JSON do DCKBase.'}
};
const demandStates=['Aberta','Em andamento','Aguardando retorno','Concluída'];
const demand=()=>({id:uid(),title:'',supervisor:'',received:today(),deadline:'',request:'',status:'Aberta',links:[],events:[]});
const event=(kind,text)=>({at:new Date().toISOString(),kind,text});
const stamp=at=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'medium'}).format(new Date(at));
const late=d=>d.status!=='Concluída'&&d.deadline&&d.deadline<today();
function renderDemands(q){
 const from=$('from').value,to=$('to').value;
 const rows=demands.filter(d=>(!from||d.received>=from)&&(!to||d.received<=to)&&
 (!q||[d.title,d.supervisor,...d.links.map(l=>l.ref)].some(v=>normalize(v).includes(q)))&&
 (!selection||selection===d.status||(selection==='Prazo vencido'&&late(d))))
 .sort((a,b)=>b.received.localeCompare(a.received)||String(b.events.at(-1)?.at).localeCompare(String(a.events.at(-1)?.at)));
 $('results').innerHTML=rows.length?'<table><thead><tr><th>Demanda / supervisor</th><th>Recebida</th><th>Prazo de retorno</th><th>Situação</th><th>Pedidos</th><th></th></tr></thead><tbody>'+
 rows.map(d=>'<tr><td><strong>'+escape(d.title)+'</strong><br><small>'+escape(d.supervisor)+'</small></td><td>'+br(d.received)+'</td><td>'+(d.deadline?br(d.deadline):'—')+(late(d)?'<br>'+badge('Prazo vencido','due'):'')+'</td><td>'+badge(d.status,d.status==='Concluída'?'good':'')+'</td><td>'+escape(d.links.map(l=>l.ref).join(', ')||'—')+'</td><td><button data-demand="'+d.id+'">Abrir</button></td></tr>').join('')+
 '</tbody></table>':'<div class="empty"><div><strong>'+(demands.length?'Nenhuma demanda encontrada':'Nenhuma demanda cadastrada')+'</strong><small>'+(demands.length?'Confira o período e os filtros.':'Registre o que foi solicitado e acompanhe os retornos.')+'</small></div></div>';
 $('results').querySelectorAll('[data-demand]').forEach(b=>b.onclick=()=>editDemand(demands.find(d=>d.id===b.dataset.demand)));
}
function demandLinksForOrder(o){
 const linked=demands.filter(d=>d.links.some(l=>l.id===o.id));
 return '<div class="linked-actions">'+linked.map(d=>'<button data-linked-demand="'+escape(d.id)+'" title="'+escape(d.title)+'">Demanda: '+escape(d.title)+'</button>').join('')+
 '<button data-new-linked-demand="'+escape(o.id)+'">Nova demanda</button></div>';
}
function editDemand(previous,linkedOrder){
 const d=previous??demand(),dialog=$('demandDialog');
 if(linkedOrder)d.links=[{id:linkedOrder.id,ref:linkedOrder.ref}];
 const choices=[...data.map(o=>({id:o.id,ref:o.ref})),...d.links.filter(l=>!data.some(o=>o.id===l.id))];
 dialog.innerHTML='<form id="demandForm"><div class="row between"><h2>'+(previous?'Demanda':'Nova demanda')+'</h2><button type="button" id="closeDemand">Fechar</button></div><div class="grid">'+
 field('Assunto','title',d.title,'text','required')+field('Supervisor / solicitante','supervisor',d.supervisor,'text','required')+
 field('Data do recebimento','received',d.received,'date','required max="'+today()+'"')+field('Prazo de retorno','deadline',d.deadline,'date')+
 '<label>Situação<select name="status">'+options(demandStates,d.status)+'</select></label>'+
 '<label class="wide">Solicitação recebida<textarea name="request" required>'+escape(d.request)+'</textarea></label></div>'+
 '<details'+(d.links.length?' open':'')+'><summary>Vincular pedidos cadastrados</summary><div class="checks demand-links">'+
 (choices.length?choices.map(l=>'<label><input type="checkbox" name="link" value="'+escape(l.id)+'" '+(d.links.some(x=>x.id===l.id)?'checked':'')+'>'+escape(l.ref)+(data.some(o=>o.id===l.id)?'':' (excluído)')+'</label>').join(''):'<p>Cadastre um pedido para vinculá-lo aqui.</p>')+'</div></details>'+
 (previous?'<div class="linked-actions">'+data.filter(o=>d.links.some(l=>l.id===o.id)).map(o=>'<button type="button" data-linked-order="'+escape(o.id)+'">Abrir pedido '+escape(o.ref)+'</button>').join('')+'</div>':'')+
 '<fieldset><legend>Registrar andamento ou retorno</legend><label>Tipo<select name="kind">'+options(['Andamento','Retorno ao supervisor','Evidência / protocolo'],'Andamento')+'</select></label>'+
 '<label>Registro<textarea name="entry" placeholder="O que foi feito, para quem foi enviado ou qual protocolo ficou registrado"></textarea></label></fieldset>'+
 (previous?'<fieldset><legend>Histórico</legend><ol class="timeline">'+d.events.slice().reverse().map(e=>'<li><small>'+stamp(e.at)+' · '+escape(e.kind)+'</small><div>'+escape(e.text)+'</div></li>').join('')+'</ol></fieldset>':'')+
 '<button class="primary" type="submit">Salvar demanda</button><p id="demandError" role="alert"></p></form>';
 $('closeDemand').onclick=()=>dialog.close();
 dialog.querySelectorAll('[data-linked-order]').forEach(button=>button.onclick=()=>{
  dialog.close();
  edit(data.find(o=>o.id===button.dataset.linkedOrder));
 });
 $('demandForm').onsubmit=e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget),get=k=>String(f.get(k)??'').trim();
  const next={...d,events:[...d.events],links:choices.filter(l=>f.getAll('link').includes(l.id))};
  for(const k of ['title','supervisor','received','deadline','request','status'])next[k]=get(k);
  const error=m=>{$('demandError').textContent=m;showValidation(m)};
  if(!next.title||!next.supervisor||!next.request)return error('Preencha o assunto, o supervisor e a solicitação.');
  if(next.deadline&&next.deadline<next.received)return error('O prazo precisa ser igual ou posterior à data de recebimento.');
  if(!previous)next.events.push(event('Recebimento','Solicitante: '+next.supervisor+' · Recebida em '+br(next.received)+'\n'+next.request));
  else{
   const labels={title:'Assunto',supervisor:'Supervisor',received:'Recebimento',deadline:'Prazo',request:'Solicitação',status:'Situação'};
   const changes=Object.keys(labels).filter(k=>d[k]!==next[k]).map(k=>labels[k]+': '+(d[k]||'—')+' → '+(next[k]||'—'));
   if(d.links.map(l=>l.id).join()!==next.links.map(l=>l.id).join())changes.push('Pedidos vinculados: '+(next.links.map(l=>l.ref).join(', ')||'—'));
   if(changes.length)next.events.push(event('Alteração',changes.join('\n')));
  }
  if(get('entry'))next.events.push(event(get('kind'),get('entry')));
  const list=previous?demands.map(x=>x.id===d.id?next:x):[next,...demands];
  if(commit(data,'Demanda salva.',list))dialog.close();
 };
 dialog.showModal();
}
function logOrderChange(o,before,linkedDemands=demands){
 const notes=[],movements=[];
 if(!before)notes.push('Pedido cadastrado.');
 before??=order();
 if(o.audit.status!==before.audit.status||o.audit.date!==before.audit.date)notes.push('Auditoria: '+before.audit.status+' → '+o.audit.status+(o.audit.date?' · Ligação em '+br(o.audit.date):''));
 if(o.audit.notes!==before.audit.notes&&o.audit.notes)notes.push('Observação de auditoria: '+o.audit.notes);
 for(const l of o.lines){
  const prev=before.lines.find(x=>x.id===l.id);
  if(prev){
   const sent=l.sms&&l.sms!==prev.sms&&l.flow?.smsAttempts?.length>(prev.flow?.smsAttempts?.length||0);
   const reviewed=l.flow?.reviewAt&&l.flow.reviewAt!==prev.flow?.reviewAt;
   if(reviewed)notes.push('Linha '+l.phone+' · Conferência no VivoCorp: '+l.flow.reviewStatus+(l.flow.reviewNote?' · '+l.flow.reviewNote:'')+'.');
   if(reviewed||sent||prev.stage!==l.stage||l.flow?.spnAt!==prev.flow?.spnAt||l.flow?.acceptedAt!==prev.flow?.acceptedAt||l.flow?.remindedAt!==prev.flow?.remindedAt){
    const spnDate=l.flow?.spnAt&&l.flow.spnAt!==prev.flow?.spnAt?dayAt(l.flow.spnAt):
     l.flow?.releasedAt&&l.flow.releasedAt!==prev.flow?.releasedAt?dayAt(l.flow.releasedAt):'';
    movements.push({lineId:l.id,...(spnDate?{date:spnDate}:{}),sms:sent?l.flow.smsAttempts.at(-1).kind:!reviewed&&l.sms&&l.sms!==prev.sms?(prev.sms?'resend':'send'):'',stage:l.stage,review:reviewed?l.flow.reviewStatus:'',reason:l.flow?.reviewNote||l.flow?.divergences?.at(-1)?.reason||''});
   }
  }
  if(!prev||prev.stage!==l.stage)notes.push('Linha '+l.phone+': '+(prev?prev.stage+' → ':'')+l.stage);
  if(l.flow?.releasedAt&&l.flow.releasedAt!==prev?.flow?.releasedAt)notes.push('Linha '+l.phone+' · SPN liberado no InfoB2B'+(l.flow.releasedEarly?' antes do prazo programado':'')+'.');
  if(l.sms&&(l.sms!==prev?.sms)&&!(l.flow?.reviewAt!==prev?.flow?.reviewAt&&l.flow?.reviewStatus==='SMS já enviado'))notes.push('Linha '+l.phone+' · '+(prev?.sms?'SMS reenviado':'SMS registrado')+' em '+br(l.sms)+'.');
  if(l.flow?.spnAt&&l.flow.spnAt!==prev?.flow?.spnAt)notes.push('Linha '+l.phone+' · Limpeza de SPN solicitada no InfoB2B em '+stamp(l.flow.spnAt)+'. Conferência de SMS agendada para '+stamp(smsDeadline(l.flow))+'.');
  if(l.flow?.acceptedAt&&l.flow.acceptedAt!==prev?.flow?.acceptedAt)notes.push('Linha '+l.phone+' · SMS aceito no VivoCorp em '+br(dayAt(l.flow.acceptedAt))+'.');
  if(l.flow?.remindedAt&&l.flow.remindedAt!==prev?.flow?.remindedAt)notes.push('Linha '+l.phone+' · Lembrete interno registrado.');
  if((l.flow?.divergences?.length||0)>(prev?.flow?.divergences?.length||0))notes.push('Linha '+l.phone+' · Divergência: '+l.flow.divergences.at(-1).reason);
  if(l.protocol&&(l.protocol!==prev?.protocol))notes.push('Linha '+l.phone+' · Protocolo SPN '+l.protocol+'.');
 }
 for(const l of before.lines)if(!o.lines.some(x=>x.id===l.id))notes.push('Linha '+l.phone+' removida.');
 if(o.requester!==before.requester&&o.requester)notes.push('Solicitante: '+o.requester+'.');
 if(o.ref!==before.ref)notes.push('Número do pedido alterado para '+o.ref+'.');
 if(!notes.length)return linkedDemands;
 const activity={...event('Pedido '+o.ref,notes.join('\n')),orderId:o.id,movements};
 o.events=[...(before.events??[]),activity];
 return linkedDemands.map(d=>d.links.some(l=>l.id===o.id)?{...d,links:d.links.map(l=>l.id===o.id?{...l,ref:o.ref}:l),events:[...d.events,activity]}:d);
}
function validActivity(e){
 return strings(e,['at','kind','text'])&&Number.isFinite(Date.parse(e.at));
}
function validDemand(d){
 return strings(d,['id','title','supervisor','received','deadline','request','status'])&&idOk(d.id)&&d.received&&dateOk(d.received)&&dateOk(d.deadline)&&demandStates.includes(d.status)&&
 Array.isArray(d.links)&&d.links.every(l=>strings(l,['id','ref'])&&idOk(l.id))&&Array.isArray(d.events)&&d.events.every(validActivity);
}
$('newDemand').onclick=()=>editDemand();
$('from').onchange=render;
$('to').onchange=render;
function validCNPJ(value){
 const n=digits(value);
 if(n.length!==14||/^(\d)\1+$/.test(n))return false;
 return [12,13].every(k=>{
  const mod=[...n.slice(0,k)].reverse().reduce((sum,x,i)=>sum+Number(x)*(i%8+2),0)%11;
  return Number(n[k])===(mod<2?0:11-mod);
 });
}
function parseMessage(text){
 const draft=order(),warnings=[],found=[],holders=[],cedents=[],seen=new Set();
 const rest=[],portabilityNumbers=[];
 let pendingLabel='';
 const parts=text.trim().replace(/\r/g,'').split(/\n|\s+\|\s+/).map(x=>x.trim().replace(/^[-•]\s*/,''));
 const company=/(?<!\d)(?:\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{14})(?!\d)/g;
 const social=/(?<!\d)(?:\d{3}\.\d{3}\.\d{3}-\d{2})(?!\d)/g;
 const telephone=/(?<![\d.])(?:\+55\s*)?(?:\(\d{2}\)|\d{2})[ \t.-]*\d{4,5}[ \t.-]*\d{4}(?![\d.])/g;
 const addDocument=(key,n)=>{
  if(draft[key]&&draft[key]!==n){warnings.push('Há mais de um '+key.toUpperCase()+'. Confira o documento do cliente.');return}
  draft[key]=n;
 };
 for(const part of parts){
  if(!part)continue;
  const colon=part.indexOf(':');
  const rawLabel=colon>=0?columnKey(part.slice(0,colon).replace(/[*_]/g,'')):'';
  const label=rawLabel||pendingLabel;
  const value=colon>=0?part.slice(colon+1).trim().replace(/^[*_]+|[*_]+$/g,'').trim():part;
  pendingLabel=/^(linha[s]?|linhas a portar|linhas em portabilidade|telefones a portar)$/.test(label)?label:'';
  if(!value)continue;
  if(/^(pedido|(?:numero|n|no) (?:do )?pedido|id pedido|protocolo do pedido)$/.test(label)){draft.ref||=value;continue}
  if(/^(vendedor|consultor|responsavel)$/.test(label)){draft.seller||=value;continue}
  if(/^(cliente|razao|razao social|empresa|nome empresarial)$/.test(label)){draft.client||=value;continue}
  const referenceLabel=label.replace(/^n[º°o.]\s*|^n\s+/, 'numero ');
  if(/^(cotacao|(?:numero|n|no) (?:da )?cotacao)$/.test(label)){draft.quote||=value;continue}
  if(/^(nome completo do cedente|nome do cedente|nome cedente|cedente)$/.test(label)){holders.push(value);continue}
  if(/^(operadora|operadora de origem|doadora)$/.test(label)){draft.sourceCarrier||=value;continue}
  if(label==='numero da portabilidade'||referenceLabel==='numero da portabilidade'){portabilityNumbers.push(value);continue}
  const isContact=/^(telefone para auditoria|contato|telefone de contato|telefone contato|numero de contato)$/.test(label);
  const isLine=/^(linha[s]?(?: (?:a portar|em portabilidade|portadas?|moveis))?|portabilidade|numero portado|numero da linha|numeros das linhas|telefones a portar)$/.test(label);
  const isCpf=/\bcpf\b/.test(label);
  const isCedent=/cedente/.test(label);
  const hasLabel=isCpf||/\bcnpj\b/.test(label);
  if(/^(cep|endereco|numero|complemento|protocolo|plano|valor|servico|produto|fidelidade|prazo)$/.test(label)){rest.push(part);continue}
  let residual=value.replace(company,raw=>{
   const n=digits(raw);
   if(validCNPJ(n)&&!isCpf){addDocument('cnpj',n);return ' '}
   warnings.push('Confira um número identificado como possível CNPJ.');return ' ';
  }).replace(social,raw=>{
   const n=digits(raw);
   if(validCPF(n)){if(isCedent)cedents.push(n);else addDocument('cpf',n)}
   else warnings.push('Confira um número identificado como possível CPF.');
   return ' ';
  });
  if(isCpf){
   const n=digits(residual);
   if(n){if(validCPF(n)){if(isCedent)cedents.push(n);else addDocument('cpf',n)}else warnings.push('O CPF informado precisa de revisão.')}
   continue;
  }
  if(hasLabel){if(digits(residual))warnings.push('O CNPJ informado precisa de revisão.');continue}
  for(const match of residual.matchAll(telephone)){
   const raw=match[0],n=digits(raw.replace(/^\+55\s*/, ''));
   const bare=/^\d{11}$/.test(raw);
   if(!validPhone(n))continue;
   if(bare&&!isContact&&!isLine&&validCPF(n)){warnings.push('Número de 11 dígitos sem rótulo pode ser CPF ou telefone. Confira no texto original.');continue}
   if(isContact){if(draft.contact&&draft.contact!==n)warnings.push('Há mais de um telefone de contato.');else draft.contact=n;continue}
   if(!seen.has(n)){seen.add(n);found.push({...line(),phone:n})}
  }
  rest.push(part);
 }
 if(!found.length&&portabilityNumbers.length===1){
  const raw=portabilityNumbers[0].replace(/^\+55\s*/, '');
  if(/^[0-9(). \t-]+$/.test(raw)&&validPhone(raw))found.push({...line(),phone:digits(raw)});
 }
 draft.lines=found;
 for(const l of found)l.carrier=draft.sourceCarrier||'';
 delete draft.sourceCarrier;
 if(found.length===1){
  if(holders.length===1)found[0].holder=holders[0];
  if(cedents.length===1)found[0].cpf=cedents[0];
  if(portabilityNumbers.length===1)found[0].portabilityNumber=portabilityNumbers[0];
 }
 if(portabilityNumbers.length&&(found.length!==1||portabilityNumbers.length!==1))warnings.push('Confira a associação entre o nº da portabilidade e a linha.');
 if((holders.length||cedents.length)&&(found.length!==1||holders.length>1||cedents.length>1))warnings.push('Confira a associação entre cedentes e linhas. Os dados não foram distribuídos automaticamente.');
 const service=normalize(text);
 const fiber=/\bfibra\b|banda[ -]larga/.test(service);
 draft.type=found.length?(fiber?types[0]:types[2]):fiber?types[1]:types[0];
 draft.details=rest.map(x=>x.replace(company,'[CNPJ]').replace(social,'[CPF]')).join('\n');
 return {draft,warnings:[...new Set(warnings)]};
}
$('whatsapp').onclick=()=>{
 const dialog=$('whatsappDialog');
 dialog.innerHTML='<form id="textOrderForm"><div class="row between"><h2 class="entry-action"><img src="assets/imagens/texto.svg" alt="">Cadastrar avulso</h2><button type="button" id="closeTextOrder">Fechar</button></div>'+
 '<label>Texto recebido (opcional)<textarea name="source" rows="4" maxlength="30000" placeholder="Cole os dados recebidos por mensagem"></textarea></label>'+
 '<div class="grid">'+field('Solicitante','requester','')+field('Consultor','seller','')+field('CNPJ','cnpj','','text','required inputmode="numeric"')+field('Razão social','client','','text','required')+field('Nº do pedido','ref','','text','placeholder="Se informado no texto"')+field('Nº da cotação','quote','','text','placeholder="Se informada no texto"')+
 '<label class="wide">Linhas a portar<textarea name="phones" rows="3" required placeholder="Uma linha com DDD por linha"></textarea></label></div>'+
 '<button class="primary" type="submit">Registrar na limpeza de SPN</button><p id="textOrderError" role="alert"></p></form>';
 const form=$('textOrderForm');
 const fail=msg=>{$('textOrderError').textContent=msg;showValidation(msg)};
 $('closeTextOrder').onclick=()=>dialog.close();
 let recognized=null, previousSource='';
 const autoValues={};
 function fillFromSource(){
  const source=form.elements.source.value.trim();
  if(source===previousSource)return;
  previousSource=source;
  recognized=source?parseMessage(source):null;
  const d=recognized?.draft;
  const values={cnpj:d?.cnpj,client:d?.client,ref:d?.ref,quote:d?.quote,phones:d?.lines.map(l=>l.phone).join('\n')};
  for(const [key,value] of Object.entries(values)){
   const input=form.elements[key];
   if(!input.value||input.value===autoValues[key]){
    input.value=input.dataset.mask?formatField(value,input.dataset.mask):key==='phones'&&value?value.split('\n').map(formatQueuePhone).join('\n'):value||'';
    autoValues[key]=input.value;
   }
  }
  $('textOrderError').textContent=source?(recognized.warnings[0]||'Dados reconhecidos. Confira antes de registrar.'):'';
 }
 form.elements.source.addEventListener('input',fillFromSource);
 form.onsubmit=e=>{
  e.preventDefault();const f=new FormData(form);
  const cnpj=digits(f.get('cnpj')),client=f.get('client').trim(),ref=f.get('ref').trim();
  const phones=f.get('phones').split(/[\n,;]+/).filter(v=>v.trim()).map(v=>digits(v.replace(/^\s*\+55\s*/,'')));
  if(!validCNPJ(cnpj))return fail('Confira o CNPJ.');
  if(!client)return fail('Informe a razão social.');
  if(!phones.length||phones.some(n=>!validPhone(n)))return fail('Informe as linhas com DDD, uma por linha.');
  const existing=ref?data.find(o=>normalize(o.ref)===normalize(ref)):null;
  if(existing&&(!existing.cnpj||digits(existing.cnpj)!==cnpj))return fail('O número do pedido já está cadastrado com outro CNPJ ou sem CNPJ. Confira o cadastro.');
  if(existing?.type==='Banda larga')return fail('O pedido está cadastrado como banda larga. Confira o serviço antes de adicionar linhas.');
  if(new Set(phones).size!==phones.length||data.some(o=>o.lines.some(l=>l.stage!=='Ativada'&&phones.includes(l.phone))))return fail('Uma das linhas está repetida ou já está em acompanhamento.');
  const detected=recognized?.draft;
  const newLines=phones.map(phone=>detected?.lines.find(l=>l.phone===phone)||{...line(),phone});
  const record=existing?{...existing,requester:existing.requester||f.get('requester').trim(),seller:existing.seller||f.get('seller').trim(),lines:[...existing.lines,...newLines]}:
   {...order(),cnpj,client,ref:ref||'IMP-'+uid(),quote:f.get('quote').trim(),type:types[2],
    seller:f.get('seller').trim()||detected?.seller||'',requester:f.get('requester').trim(),contact:detected?.contact||'',lines:newLines};
  const linked=logOrderChange(record,existing);
  const next=existing?data.map(o=>o.id===existing.id?record:o):[...data,record];
  if(commit(next,existing?'Linhas adicionadas ao pedido existente.':'Pedido registrado para limpeza de SPN.',linked)){
   workView=flowViews[0];$('search').value='';selectTab('Registro de portabilidades');dialog.close();
  }
 };
 dialog.showModal();
};
$('editor').addEventListener('close',()=>{reviewSource='';reviewWarnings=[];$('editor').innerHTML='';});
window.addEventListener('focus',render);

function dailyReport(date){
 const onDate=e=>dayInSaoPaulo(new Date(e.at))===date;
 const time=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
 const section=(title,records,eventsFor,labelFor)=>{
  const groups=records.map(record=>({record,events:eventsFor(record).filter(onDate).sort((a,b)=>a.at.localeCompare(b.at))}))
   .filter(group=>group.events.length);
  const entries=groups.map(({record,events})=>[labelFor(record),...events.map(e=>'- '+time.format(new Date(e.at))+' · '+(e.kind??e.status)+(e.text?'\n  '+e.text.replace(/\n/g,'\n  '):''))].join('\n'));
  return title+' ('+groups.length+')\n'+(entries.join('\n\n')||'Sem movimentações registradas.');
 };
 const portOrders=data.filter(o=>o.type!=='Banda larga'&&(o.lines.length||o.events?.some(e=>e.text.includes('Linha '))));
 const portOrderIds=new Set(portOrders.map(o=>o.id));
 return [
  'Relatório do dia · '+br(date),
  section('Auditorias',auditPDFs,r=>r.events,r=>[r.cliente,r.consultor].filter(Boolean).join(' · ')),
  section('Demandas',demands,d=>d.events.filter(e=>!e.orderId||!portOrderIds.has(e.orderId)),d=>[d.title,d.supervisor,d.links.length?'Pedidos '+d.links.map(l=>l.ref).join(', '):''].filter(Boolean).join(' · ')),
  section('Portabilidades',portOrders,o=>o.events??[],o=>[o.client,'Pedido '+o.ref].filter(Boolean).join(' · '))
 ].join('\n\n');
}
$('dailyReport').onclick=()=>{
 const date=today(), content=dailyReport(date);
 $('reportText').value=content;
 $('reportStatus').textContent=auditLoadError;
 $('reportDialog').showModal();
 $('downloadReport').onclick=()=>download('relatorio-dckbase-'+date+'.txt',content,'text/plain;charset=utf-8');
};
$('copyReport').onclick=async()=>{
 try{
  await navigator.clipboard.writeText($('reportText').value);
  $('reportStatus').textContent='Relatório copiado.';
 }catch{
  $('reportText').select();
  $('reportStatus').textContent='Texto selecionado. Use Ctrl+C para copiar.';
 }
};
