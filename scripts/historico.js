'use strict';

const historyNoticeLabels = {
 mve:'Primeiro acesso ao Meu Vivo Empresas',
 cobranca:'Conferir faturas pendentes'
};
const historyTrash = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>';

function filteredHistory(query,from,to){
 return data.flatMap(order=>{
  if(!matchesQueue(query,[order.client,order.ref,order.cnpj],[order.ref,order.cnpj]))return [];
  return Object.entries(historyNoticeLabels).flatMap(([id,label])=>{
   const sent=order.notices?.[id];
   if(!sent?.at||!Number.isFinite(Date.parse(sent.at)))return [];
   const day=dayAt(sent.at);
   return (!from||day>=from)&&(!to||day<=to)?[{order,id,label,sent}]:[];
  });
 }).sort((a,b)=>Date.parse(b.sent.at)-Date.parse(a.sent.at));
}

function removeHistoryEntry(row){
 const {order,id,sent}=row;
 const message=id==='mve'
  ? 'Excluir o envio de primeiro acesso de '+order.client+'? Isso libera um novo cadastro no Pós-venda e cancela a cobrança vinculada se ela ainda estiver pendente.'
  : 'Excluir o registro de cobrança de '+order.client+'? A cobrança sairá do histórico e da fila atual.';
 showConfirmation(message,'Excluir registro',()=>{
  const current=data.find(item=>item.id===order.id);
  if(!current||current.notices?.[id]?.at!==sent.at)return showValidation('O registro mudou. Confira o histórico.');
  const notices={...current.notices};
  const clearedNotices={...current.clearedNotices};
  delete notices[id];
  if(id==='mve'){
   clearedNotices.mve=current.postSaleOn||today();
   if(!notices.cobranca)delete clearedNotices.cobranca;
  }else if(notices.mve?.at){
   clearedNotices.cobranca=notices.mve.billOn||shiftDate(dayAt(notices.mve.at),defaultBillDays);
  }
  const next={...current,notices,clearedNotices};
  if(id==='mve'){
   const accepted=current.lines.filter(line=>['SMS enviado','Portada','Ativada'].includes(line.stage))
    .map(line=>line.flow?.acceptedAt).filter(at=>at&&Number.isFinite(Date.parse(at))).map(dayAt).sort();
   if(!current.postSaleOn&&accepted.length)clearedNotices.mve=plus3(accepted.at(-1));
  }
  if(commit(data.map(item=>item.id===next.id?next:item),''))showSuccess('Registro excluído do histórico.');
 });
}

function exportHistory(rows){
 const cell=value=>{
  const text=String(value??'');
  const safe=/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)?"'"+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
 };
 const records=[['Cliente','CNPJ','Pedido','Aviso','Data e hora do envio'],...rows.map(({order,label,sent})=>
  [order.client,formatQueueCnpj(order.cnpj),usesInternalRef(order.ref)?'':order.ref,label,stamp(sent.at)])];
 download('historico-pos-venda-'+today()+'.csv','\uFEFF'+records.map(row=>row.map(cell).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}

function renderHistory(query){
 const rows=filteredHistory(query,$('historyFrom').value,$('historyTo').value);
 $('queue').textContent='Histórico de Pós-venda';
 $('exportHistory').disabled=!rows.length;
 $('exportHistory').onclick=()=>exportHistory(rows);
 $('results').innerHTML=rows.length?'<table><thead><tr><th>Cliente / pedido</th><th>Aviso enviado</th><th>Data do envio</th><th>Ações</th></tr></thead><tbody>'+
  rows.map(({order,label,sent},i)=>'<tr><td><strong>'+escape(order.client||'Razão social a informar')+'</strong><br><small>'+escape(
   [formatQueueCnpj(order.cnpj),postOrderLabel(order.ref)].filter(Boolean).join(' · '))+'</small></td><td>'+escape(label)+'</td><td>'+escape(stamp(sent.at))+
   '</td><td><button type="button" class="history-delete clear-queue" title="Excluir registro" aria-label="Excluir registro do histórico" data-history-index="'+i+'">'+historyTrash+'</button></td></tr>').join('')+
  '</tbody></table>':'<div class="empty">Nenhum envio encontrado neste período ou para este cliente.</div>';
 $('results').querySelectorAll('[data-history-index]').forEach(button=>{
  button.onclick=()=>removeHistoryEntry(rows[Number(button.dataset.historyIndex)]);
 });
}
for(const id of ['historyFrom','historyTo'])$(id).onchange=render;
