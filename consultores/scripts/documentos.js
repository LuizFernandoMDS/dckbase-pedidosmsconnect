'use strict';

const simulationPattern=/\bS\d{8,}\b/i;
const tvPlanPattern=/\b(?:vivo play|tv por assinatura|vivo tv)\b/i;
const compositionPattern=/^C\d{8,}$/i;
const isBusinessName=value=>/\p{L}/u.test(value??'');
const cellsOf=row=>row.split(/\s*\|\s*/);
const pdfMoney=text=>cents(text.replace(/\.(\d{2})$/ ,',$1'));
const cleanAddress=text=>text.replace(/\s*-*\s*ponto refer[eê]ncia:.*$/i,'').replace(/[\s-]+$/,'').trim();
const cepFormat=value=>value.replace(/^(\d{5})(\d{3})$/,'$1-$2');
const joinAddress=(street,parts)=>[cleanAddress(street),...parts].filter(Boolean).join(', ');

const installationLabel=/^endereco d[ea] instalacao(?:\s*[:–-]\s*|$)/;
const installationBoundary=/^(tipo endereco|svas|servicos migrados|conta cobranca|endereco (?:da )?receita|endereco (?:de )?cobranca|endereco cadastral|restricao agendamento|simulacao|portfolio|comercial:)/;
const installationHeaders=new Set(['endereco','logradouro','numero','complemento','bairro','cep','municipio','cidade','uf','qtd. composicoes']);

function readInstallationAddress(rows, index){
 const title=cellsOf(rows[index]);
 const inline=title[0].replace(/^endere[cç]o d[ea] instala[cç][aã]o\s*[:–-]?\s*/i,'');
 const street=inline?[inline,...title.slice(1)]:title.slice(1);
 const parts=[...street];
 for(const row of rows.slice(index+1)){
  let cells=cellsOf(row);
  const label=norm(cells[0]);
  // Em alguns BKOs, o rótulo do tipo de imóvel divide a linha com os dados do endereço.
  const sharedLocationRow=/^tipo endereco(?: de)? instalacao$/.test(label)
   &&cells.length>=5&&/^\d{5}-?\d{3}$/.test(cells[2])&&/^[a-z]{2}$/i.test(cells[4]);
  if(sharedLocationRow)cells=cells.slice(1);
  else if(installationBoundary.test(label)||installationLabel.test(label))break;
  cells=cells.filter(cell=>!installationHeaders.has(norm(cell)));
  if(!cells.length)continue;
  if(cells.length>=4&&/^\d{5}-?\d{3}$/.test(cells[1])&&/^[a-z]{2}$/i.test(cells[3])&&street.length){
   return joinAddress(street.join(' ').replace(/\s+-\s+(?=apartamento|apto|bloco|sala)/i,', '),[cells[0],cells[2],cells[3],cepFormat(cells[1])]);
  }
  street.push(cells.join(' '));
  parts.push(...cells);
 }
 const content=parts.join(', ').replace(/\s*-*\s*ponto\s*,?\s*(?:de\s+)?refer[eê]ncia\s*:\s*\.?\s*,?/gi,', ');
 const postalCodes=[...content.matchAll(/(?<!\d)\d{5}[ -]?\d{3}(?!\d)/g)];
 if(postalCodes.length!==1)return '';
 const match=postalCodes[0];
 const address=(content.slice(0,match.index)+content.slice(match.index+match[0].length))
  .replace(/^\s*cep\s*:\s*/i,'').replace(/\bcep\s*:\s*,?/gi,'')
  .replace(/(\b[A-Z]{2})\s*,\s*\d+\s*$/, '$1')
  .replace(/,\s*,+/g,',').replace(/^[,\s]+|[,\s]+$/g,'');
 if(!/\p{L}{3}/u.test(address)||!/\d/.test(address))return '';
 return joinAddress(address,[cepFormat(match[0].replace(/\D/g,''))]);
}

function extractDocuments(pages,type){
 const all=pages.join('\n'), rows=linesOf(all), fields={}, offers=new Map(), terminals=new Map(), warnings=[];
 const add=(key,value,page)=>{
  if(!value)return;
  (fields[key]??=[]).push({value,source:type+' · pág. '+page});
 };
 const sim=all.match(simulationPattern)?.[0].toUpperCase();
 const signed=type==='Contrato'&&pages.some(page=>/\bClicksign\b/i.test(all)&&/assinou como representante legal em\s+\d/i.test(page)&&/processo de assinatura finalizado/i.test(page));
 if(type==='BKO'&&!rows.some(row=>norm(row)==='formulario bko'))throw Error('O arquivo selecionado como BKO não foi reconhecido.');
 if(type==='Contrato'&&!rows.some(row=>norm(row)==='resumo da contratacao'))throw Error('O resumo da contratação não foi localizado no PDF.');
 let current, activeContractService;
 for(const [pageIndex,page] of pages.entries()){
  const n=pageIndex+1,list=linesOf(page);
  const summaryPage=list.includes('Detalhes da Oferta');
  if(type==='Contrato'&&summaryPage)activeContractService=list.includes('Dados de Instalação')?null:'vencimentoMovel';
  for(const [index,row] of list.entries()){
   const cols=cellsOf(row), label=norm(cols[0]), next=cellsOf(list[index+1]??'');
   const text=cols.join(' ');
   if(type==='BKO'){
    if(label==='razao social'&&norm(cols[1])==='documento'){
     if(validDocument(next[1],true)){
      if(isBusinessName(next[0]))add('cliente',next[0],n);
      add('cnpj',formatDoc(next[1],true),n);
     }
    }
    if(norm(cols[1])==='representante legal'){
     add('responsavel',cols[0],n);
     if(validDocument(cols[2],false))add('cpf',formatDoc(cols[2],false),n);
     add('email',cols.find(v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)),n);
     add('contato',cols.slice(3).map(phone).find(Boolean),n);
    }
    if(label==='endereco receita'||label==='endereco cobranca'){
     const [_,address,district,cep,city,state]=cols;
     add(label.endsWith('receita')?'enderecoCadastral':'enderecoCobranca',joinAddress(address,[district,city,state,cepFormat(cep??'')]),n);
    }
    if(label==='forma pagamento'){
     const payment=list.slice(index+1,index+4).find(v=>/^(boleto|d[eé]bito autom[aá]tico|cart[aã]o)$/i.test(v));
     add('formaPagamento',payment,n);
    }
    const mobileDue=text.match(/M[oó]vel:\s*Dia\s*(\d{1,2})/i);
    if(mobileDue)add('vencimentoMovel',mobileDue[1],n);
    if(label==='data agendamento'){
     const slots=list.slice(index+1).filter((_,i,a)=>a.slice(0,i+1).every(v=>/^\d{2}\/\d{2}\/\d{4}\s*\|/.test(v)));
     add('opcoesInstalacao',slots.map(v=>v.replace(' | ',' · ')).join('\n'),n);
    }
    const id=row.match(/composiç[aã]o\s*n[°º]\s*(C\d+)/i)?.[1];
    if(id){current={id,source:'BKO · pág. '+n,components:[]};offers.set(id,current)}
    if(current&&/^comercial:/i.test(row)&&!current.name){
     current.name=row.replace(/^comercial:\s*/i,'');
     current.fixed=/\bbanda larga\b/i.test(current.name);
     current.tv=tvPlanPattern.test(current.name);
    }
    if(current&&/(habilitaç[aã]o|portabilidade|nova linha)/i.test(text)&&cols.some(v=>/^R\$/.test(v))){
     const amounts=cols.filter(v=>/^R\$/.test(v));
     current.amount=pdfMoney(amounts.at(-1));
     current.operation=cols.find(v=>/habilitaç[aã]o|portabilidade|nova linha/i.test(v));
     const operationIndex=cols.indexOf(current.operation);
     current.quantity=(current.fixed||current.tv)?1:Number(cols[operationIndex+2])||null;
     current.term=Number(cols[operationIndex+((current.fixed||current.tv)?1:3)])||null;
    }
    if(current&&/chip\s*-\s*esim/i.test(row))current.chip='eSIM';
    if(current&&!current.fixed&&!current.tv&&/\/\s*R\$\s*(?!0[,.]00)\d+[,.]\d{2}\s*\//.test(row))current.reviewPrice=true;
    if(installationLabel.test(label)&&current?.fixed)add('enderecoCompleto',readInstallationAddress(list,index),n);
    continue;
   }
   const customerDocument=next.join(' ').match(/^Documento:\s*(\S+)/i)?.[1];
   if(/^à\s+/i.test(row)&&customerDocument&&validDocument(customerDocument,true)){
    const name=row.replace(/^à\s+/i,'');
    if(isBusinessName(name))add('cliente',name,n);
    add('cnpj',formatDoc(customerDocument,true),n);
   }
   if(list.some(value=>norm(value)==='resumo da contratacao')){
    add('responsavel',text.match(/^Representante Legal:\s*(.+)/i)?.[1],n);
    const contact=text.match(/^CPF:\s*(\S+)\s+Telefone:\s*([\d() -]+)\s+E-mail:\s*(\S+)/i);
    if(contact){
     if(validDocument(contact[1],false))add('cpf',formatDoc(contact[1],false),n);
     add('contato',phone(contact[2]),n);add('email',contact[3],n);
    }
    const headerAddress=text.match(/^Endereço:\s*(.+)/i)?.[1];
    if(headerAddress)add('enderecoCadastral',joinAddress(headerAddress,[next.join(' ').match(/^CEP:\s*(\S+)/i)?.[1]]),n);
   }
   if(activeContractService&&list.includes('Condições Comerciais')){
    add(activeContractService,text.match(/^Data de Vencimento:.*todo dia\s*(\d{1,2})/i)?.[1],n);
   }
   if(!compositionPattern.test(cols[0]))continue;
   const dateIndex=cols.findIndex(v=>/^\d{2}\/\d{2}\/\d{4}$/.test(v));
   if(dateIndex>0&&summaryPage){
    current=offers.get(cols[0])??{id:cols[0],source:'Contrato · pág. '+n,components:[],term:Number(cols[dateIndex+2])||null};
    offers.set(cols[0],current);
    const amount=pdfMoney(cols[dateIndex+1]??'');
    if(amount!==null)current.components.push(amount);else current.reviewPrice=true;
    let name=cols.slice(1,dateIndex).find(v=>/smart empresas|banda larga/i.test(v)||tvPlanPattern.test(v));
    if(!name&&/^vivo play$/i.test(list[index-1]??''))name=list[index-1];
    if(name&&/^vivo play$/i.test(name)&&/^[\p{L}][\p{L} -]{1,35}$/u.test(list[index+1]??''))name+=' '+list[index+1];
    if(name&&tvPlanPattern.test(name))current.tv=true;
    const speed=(list[index+1]??'').match(/^\d+\s*Mbps$/i)?.[0];
    if(name||speed){current.fixed=Boolean(speed||/banda larga/i.test(name));current.name=name??'Banda Larga '+speed}
   }
  }
  if(type==='Contrato'&&summaryPage){
   const subtotal=list.find(row=>/^Total\s*\|\s*R\$/i.test(row));
   const published=subtotal?pdfMoney(cellsOf(subtotal)[1]):null;
   const pageOffers=[...offers.values()].filter(offer=>offer.source==='Contrato · pág. '+n);
   const computed=pageOffers.flatMap(offer=>offer.components).reduce((sum,value)=>sum+value,0);
   if(published===null||computed!==published){
    for(const offer of pageOffers)offer.reviewPrice=true;
    warnings.push('Não foi possível conciliar o total do contrato na página '+n+'.');
   }
  }
  if(type==='Contrato'&&list.some(row=>norm(row)==='relacao de terminais da negociacao')){
   for(const row of list){
    for(const m of row.matchAll(/(C\d{8,})\s*\|\s*(\d{2})\s*\|\s*(\d{4,5}-\d{4})/gi)){
     const numbers=terminals.get(m[1])??new Set();
     const number=phone(m[2]+m[3]);
     if(number)numbers.add(number);
     terminals.set(m[1],numbers);
    }
   }
  }
 }
 if(type==='Contrato'){
  for(const offer of offers.values())offer.amount=!offer.reviewPrice&&offer.components.length?offer.components.reduce((sum,value)=>sum+value,0):null;
 }
 if(!sim||!fields.cnpj?.length)warnings.push(type+': simulação ou CNPJ do cliente não identificado. Confira antes de combinar arquivos.');
 return {type,sim,fields,offers,terminals,signed,warnings};
}

class DocumentIdentityError extends Error {}

function combineDocuments(documents){
 const warnings=documents.flatMap(doc=>doc.warnings), candidates={};
 const identities=documents.flatMap(doc=>doc.fields.cnpj??[]).map(entry=>digits(entry.value));
 const simulations=[...new Set(documents.map(doc=>doc.sim).filter(Boolean))];
 if(new Set(identities).size>1||simulations.length>1)throw new DocumentIdentityError('Importação bloqueada. Os documentos têm CNPJs ou números de simulação diferentes.');
 if(documents.length>1&&documents.some(doc=>!doc.sim||!doc.fields.cnpj?.length))throw new DocumentIdentityError('Importação bloqueada. Não foi possível conferir o CNPJ e a simulação nos dois documentos.');
 for(const doc of documents){
  for(const [key,entries] of Object.entries(doc.fields)){
   if(key==='enderecoCadastral'&&doc.type==='Contrato'&&documents.some(other=>other.type==='BKO'&&other.fields.enderecoCadastral))continue;
   (candidates[key]??=[]).push(...entries);
  }
 }
 const contract=documents.find(doc=>doc.type==='Contrato'),bko=documents.find(doc=>doc.type==='BKO');
 const ids=[...new Set(documents.flatMap(doc=>[...doc.offers.keys()]))];
 const products=[],numbers=[],prices=[];
 const add=(key,value,source)=>{candidates[key]=[{value,source}]};
 let mobile=false,fixed=false,tv=false,allPrices=true;
 for(const id of ids){
  const c=contract?.offers.get(id),b=bko?.offers.get(id),offer=b?.name?b:c;
  if(!offer?.name){warnings.push('Composição '+id+' sem plano identificado.');allPrices=false;continue}
  if(c?.name&&b?.name&&(Boolean(c.tv)!==Boolean(b.tv)||c.fixed!==b.fixed||c.fixed&&c.name.match(/\d+\s*Mbps/i)?.[0]!==b.name.match(/\d+\s*Mbps/i)?.[0]||!c.fixed&&norm(c.name)!==norm(b.name))){
   warnings.push('Os planos da composição '+id+' divergem entre contrato e BKO.');allPrices=false;continue;
  }
  fixed||=offer.fixed;tv||=offer.tv;
  const mobileOffer=!offer.fixed&&!offer.tv;
  mobile||=mobileOffer;
  if([c?.term,b?.term].filter(Boolean).some(term=>term!==24))warnings.push('A composição '+id+' exige revisão do prazo de permanência.');
  const declared=b?.amount!=null&&b.quantity?b.amount*b.quantity:null;
  let amount=c?.name?c.amount:(b?.reviewPrice?null:declared);
  if(amount!=null&&declared!=null&&amount!==declared&&(!b?.reviewPrice||offer.fixed)){
   warnings.push('O valor mensal da composição '+id+' diverge entre contrato e BKO.');amount=null;
  }
  if(amount===null){allPrices=false;warnings.push('Confira o valor final mensal da composição '+id+'.')}
  const lines=[...(contract?.terminals.get(id)??[])];
  const quantity=b?.quantity??(lines.length||null);
  if(mobileOffer&&(!lines.length||quantity&&lines.length!==quantity))warnings.push('Confira os números móveis da composição '+id+'.');
  if(mobileOffer)numbers.push(...lines.map(number=>number+' · '+offer.name+[b?.operation,b?.chip].filter(Boolean).map(value=>' · '+value).join('')));
  const plan=[mobileOffer&&quantity?quantity+' '+(quantity===1?'linha':'linhas')+' · ': '',(offer.tv?'TV por assinatura · ':'')+offer.name,amount===null?'':' · '+(quantity>1?'Total ':'')+currency(amount)].join('');
  products.push(plan);
  prices.push(amount??0);
 }
 const source=documents.map(doc=>doc.type).join(' + ');
 if(products.length)add('produtosTexto',products.join('\n'),source);
 if(tv)add('temTV','Sim',source);
 if(numbers.length)add('numerosLinhas',numbers.join('\n'),source);
 if(fixed||mobile)add('tipoServico',fixed&&mobile?'Móvel + banda larga':fixed?'Somente banda larga':'Somente móvel',source);
 if(allPrices&&prices.length)add('valor_total',currency(prices.reduce((sum,value)=>sum+value,0)),source);
 if(simulations.length)add('simulacao',simulations[0],source);
 if(contract?.signed)add('assinatura','Confirmada', 'Contrato · log Clicksign');
 else warnings.push('Assinatura sem confirmação nos documentos lidos.');
 if(fixed&&!candidates.enderecoCompleto)warnings.push('Endereço de instalação não identificado. Anexe o BKO ou preencha o endereço manualmente.');
 if(!products.length)warnings.push('Nenhum plano reconhecido nos quadros comerciais. Confira os documentos ou preencha manualmente.');
 return {candidates,warnings:[...new Set(warnings)]};
}
