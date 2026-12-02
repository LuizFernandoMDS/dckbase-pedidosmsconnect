'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const digits=s=>String(s??'').replace(/\D/g,'');
const todayBR=()=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'}).format(new Date());
const fields={
 contatoRepresentanteNome:'Nome completo do representante de contato',contatoRepresentanteCPF:'CPF do representante de contato',contatoRepresentanteCargo:'Cargo do representante de contato',
 cliente:'Razão social',responsavel:'Representante legal',cnpj:'CNPJ',cpf:'CPF do representante',
 email:'E-mail',contato:'Contato para auditoria',outroNumero:'Outro número',produtosTexto:'Planos e serviços contratados',numerosLinhas:'Linhas móveis',
 valor_total:'Valor total mensal',enderecoCompleto:'Endereço de instalação',formaPagamento:'Forma de pagamento',periodoInstalacao:'Turno de instalação',
 fimDeSemana:'Disponibilidade aos finais de semana',
 canaisTV:'Quantidade de canais de TV',pontosTV:'Quantidade de pontos de TV',
 simulacao:'Simulação',tipoServico:'Tipo de serviço',assinatura:'Situação da assinatura',
 enderecoCadastral:'Endereço cadastral do CNPJ',enderecoCobranca:'Endereço de cobrança',
 vencimentoMovel:'Dia do vencimento móvel',
 opcoesInstalacao:'Opções de agendamento'
};
const selectionFields={
 tipoServico:['Somente banda larga','Móvel + banda larga','Somente móvel'],
 assinatura:['Sem confirmação','Pendente','Confirmada']
};
const multiline=new Set(['produtosTexto','numerosLinhas','enderecoCompleto','opcoesInstalacao']);
const aliases={
 consultor:['consultor','vendedor','nome do vendedor','nome do consultor','consultor responsavel','solicitante'],
 cliente:['razao social','razao','nome empresarial','nome da empresa','empresa','cliente'],responsavel:['representante legal','responsavel legal','responsavel','nome completo','nome do responsavel','nome do cliente','nome','titular','socio'],
 cnpj:['cnpj','numero de inscricao','cnpj da empresa','cnpj do cliente'],cpf:['cpf','cpf do responsavel','cpf do cliente','cpf do representante','cpf do representante legal'],
 email:['email','e-mail','endereco eletronico'],contato:['contato','contato atual','telefone','fone','celular','whatsapp','tel','numero de contato','telefone de contato','telefone para auditoria'],
 outroNumero:['outro numero','contato adicional','telefone adicional','numero adicional'],
 produtosTexto:['plano','planos','servico','servicos','produto','produtos','produtos vendidos','planos e servicos','planos e servicos contratados','fibra','internet','banda larga','combo','wifi','wi-fi','contratacao fibra','contratacao movel'],
 numerosLinhas:['linha','linhas','linha movel','linhas moveis','portabilidade','linhas para portar','numeros portados','numeros das linhas'],
 valor_total:['valor total','total','total mensal','mensalidade total','valor total mensal','valor mensal total','valor mensal','mensalidade'],
 enderecoCompleto:['endereco','endereco completo','endereco da instalacao','endereco de instalacao','endereco de entrega','logradouro'],
 enderecoCadastral:['endereco cadastrado','endereco cadastral','endereco cadastral do cnpj','endereco receita','endereco da receita'],
 enderecoCobranca:['endereco cobranca','endereco de cobranca'],
 formaPagamento:['pagamento','forma de pagamento'],periodoInstalacao:['periodo de instalacao','turno de instalacao','periodo instalacao','turno'],
 fimDeSemana:['fim de semana','final de semana','disponibilidade aos finais de semana'],
 numero:['numero','n','nº','n°'],bairro:['bairro','bairro/distrito'],municipio:['cidade','municipio'],uf:['uf','estado'],cep:['cep'],complemento:['complemento','apto','apartamento','bloco']
};
const labels=new Map(Object.entries(aliases).flatMap(([key,values])=>values.map(v=>[v,key])));
const cnpjPattern=/(?<![\d])(?:\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{14})(?![\d])/g;
const cpfPattern=/(?<![\d])\d{3}\.\d{3}\.\d{3}-\d{2}(?![\d])/g;
const phonePattern=/(?<![\d.])(?:\+?55[ \t-]*)?(?:\(\d{2}\)|\d{2})[ \t.-]*\d{4,5}[ \t.-]*\d{4}(?![\d.])/g;
const moneyPattern=/R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?)(?![\d.,])/gi;
function validDocument(value,company){
 const n=digits(value), len=company?14:11;
 if(n.length!==len||/^(\d)\1+$/.test(n))return false;
 return [len-2,len-1].every(k=>{
  const total=[...n.slice(0,k)].reverse().reduce((sum,d,i)=>sum+Number(d)*(company?i%8+2:i+2),0);
  return (company?(total%11<2?0:11-total%11):((total*10)%11)%10)===Number(n[k]);
 });
}
const formatDoc=(v,company)=>company?digits(v).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):digits(v).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
const brazilDDD=new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
function phone(raw){
 let d=digits(raw);
 if(d.startsWith('55')&&[12,13].includes(d.length))d=d.slice(2);
 return brazilDDD.has(d.slice(0,2))&&/^(?:9\d{8}|[2-5]\d{7})$/.test(d.slice(2))?d.replace(/^(\d{2})(\d{4,5})(\d{4})$/,'($1) $2-$3'):'';
}
const getPhones=s=>[...s.replace(cnpjPattern,' ').replace(cpfPattern,' ').matchAll(phonePattern)].map(m=>phone(m[0])).filter(Boolean);
const cents=s=>{
 const v=String(s??'').trim().replace(/^R\$\s*/i,'');
 return /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(v)?Math.round(Number(v.replace(/\./g,'').replace(',','.'))*100):null;
};
const currency=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
const linesOf=s=>String(s??'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
const productRE=/\b(?:plano|planos|fibra|internet|banda[ -]larga|wi-?fi|combo|portabilidade|linhas?|chip|esim|fixo|starlink)\b|\d+\s*(?:gb|mb)(?!\w)/i;
function monthly(products){
 const notes=[],components=[];
 const rows=[...new Set(linesOf(products))].flatMap(row=>row.split(/\s+\+\s+(?=[^+]*R\$)/i));
 for(const row of rows){
  const simple=norm(row),matches=[...row.matchAll(moneyPattern)];
  if(!matches.length)matches.push(...[...row.matchAll(/(?<![\d.,])((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(?![\d.,])/g)]
    .filter(match=>!/^\s*(?:gb|mb|gbps|mbps|%)/i.test(row.slice(match.index+match[0].length))));
  if(!matches.length)continue;
  const oneOff=/\b(?:taxa|avulsa|parcela unica|pagamento unico|primeira fatura|primeiro mes)\b/.test(simple);
  if(oneOff){if(/mensal|\/mes|por mes/.test(simple))notes.push('Há valor mensal e cobrança avulsa no mesmo item. Separe os valores antes de confirmar.');continue}
  if(matches.length!==1||/\b(?:desconto|de\s+r\$|proporcional|a partir de|ou r\$)\b/.test(simple)){notes.push('Há preços alternativos ou desconto em um item. Confira o total.');continue}
  const count=simple.match(/\b(\d+)\s*(?:x\s+|(?:linhas?|portabilidades?|chips?|acessos?|pontos?|planos?)\b)/)?.[1];
  const perUnit=/\bcada\b|\bpor (?:linha|acesso|ponto|chip)\b|\d+\s*x\s+r\$/.test(simple);
  if((count&&Number(count)>1&&!perUnit&&!/\b(?:combo|pacote|total)\b/.test(simple))||(perUnit&&!count)){notes.push('Confirme se o valor informado é unitário ou já inclui todas as linhas.');continue}
  components.push(cents(matches[0][1])*(perUnit?Number(count):1));
 }
 return {amount:components.length&&!notes.length?components.reduce((a,b)=>a+b,0):null,notes:[...new Set(notes)]};
}
const blank=()=>({...Object.fromEntries(Object.keys(fields).map(k=>[k,''])),temTV:''});
let data=blank(), warnings=[],recognitionIssues=[],revision='',manualTotal=false;
function recognize(text){
 const out=blank(), warnings=[],plans=[],mobile=[],free=[],unlabelled=[],loc={},foundDocs={cnpj:new Set(),cpf:new Set()};
 const put=(k,v)=>{if(v&&!out[k])out[k]=v};
 const appendDoc=(k,v)=>{if(validDocument(v,k==='cnpj'))foundDocs[k].add(formatDoc(v,k==='cnpj'));else warnings.push('Confira o '+k.toUpperCase()+' informado.')};
 let waiting='',bucket='';
 const rows=linesOf(text).flatMap(row=>row.split(/\s*[|;]\s*/));
 for(let raw of rows){
  raw=raw.replace(/^\s*[-•*]+\s*/,'').replace(/\*/g,'').trim();
  const match=raw.match(/^([^:=]{1,55})\s*[:=]\s*(.*)$/)??raw.match(/^(.{1,40}?)\s*[-–—]\s+(.+)$/)??raw.match(/^(CPF|CNPJ)\s+([\d./-].*)$/i);
  const key=labels.get(norm(match?.[1]??raw));
  let value=key?(match?.[2]??'').trim():raw;
  const active=key||waiting;waiting='';
  if(key&&!value){waiting=key;bucket=['numerosLinhas','produtosTexto'].includes(key)?key:'';continue}
  if(active&&!['numerosLinhas','produtosTexto'].includes(active))bucket='';
  if(active==='consultor')continue;
  if(active==='cnpj'||active==='cpf'){const v=value.match(active==='cnpj'?cnpjPattern:cpfPattern)?.[0]??value.split(/\s+/)[0];appendDoc(active,v);continue}
  if(active==='contato'||active==='outroNumero'){const nums=getPhones(value);if(!nums.length)warnings.push('Confira o campo “'+fields[active]+'”. Informe o DDD.');put(active,nums[0]);if(active==='contato'&&nums[1])put('outroNumero',nums[1]);continue}
  if(active==='numerosLinhas'){bucket=active;const p=getPhones(value);mobile.push(...p);if(productRE.test(value)||value.match(moneyPattern))plans.push(value);continue}
  if(active==='produtosTexto'){bucket=active;plans.push(!key||/^(plano|planos|servico|servicos|produto|produtos|planos e servicos)/.test(norm(match?.[1]))?value:raw);if(/portabilidade|linha\b/.test(norm(value)))mobile.push(...getPhones(value));continue}
  if(active==='valor_total'){let n=cents(value);const amounts=[...value.matchAll(moneyPattern)];if(n===null&&amounts.length===1)n=cents(amounts[0][1]);if(n!==null)put(active,currency(n));else warnings.push('Confira o total mensal informado no texto.');continue}
  if(active&&Object.hasOwn(out,active)){put(active,value);continue}
  if(active){loc[active]||=value;continue}
  if(/^(banco|agencia|conta|dados bancarios|data da venda|fidelidade|permanencia)\s*[:=]/.test(norm(raw)))continue;
  const docless=value.replace(cnpjPattern,doc=>{appendDoc('cnpj',doc);return ' '})
   .replace(cpfPattern,doc=>{appendDoc('cpf',doc);return ' '});
  const residual=docless.replace(/(?<![\d.(])(?<!\+55 )(?<!\d-)\b\d{11}\b(?![.-]\d)/g,n=>{
   if(!validDocument(n,false))return n;
   if(phone(n)){warnings.push('Um número sem rótulo pode ser CPF ou telefone. Identifique esse número na revisão.');return ' '}
   appendDoc('cpf',n);return ' ';
  });
  const email=residual.match(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
  if(email)put('email',email);
  if(!loc.cep)loc.cep=residual.match(/\b\d{5}-\d{3}\b/)?.[0]||'';
  const address=/^(rua |r\. |avenida |av\.? |travessa |alameda |rodovia |estrada |praca )/.test(norm(residual));
  if(address)put('enderecoCompleto',residual.trim());
  const product=productRE.test(residual);
  if(!product&&bucket!=='produtosTexto'&&/^R\$\s*[\d.]+,\d{2}$/i.test(residual.trim()))put('valor_total',currency(cents(residual)));
  if(product||bucket==='produtosTexto'&&residual.match(moneyPattern))plans.push(residual.trim());
  const nums=email||address?[]:getPhones(residual);
  if(bucket==='numerosLinhas'||/portabilidade|linhas? moveis|linha\b/.test(norm(residual)))mobile.push(...nums);
  else unlabelled.push(...nums);
  if(!address&&!product&&!email){
   const candidate=residual.trim().replace(/^[,;|\s-]+|[,;|\s-]+$/g,'');
   if(candidate)free.push(candidate);
  }
 }
 for(const k of ['cnpj','cpf']){
  const docs=[...foundDocs[k]];
  if(docs.length===1)out[k]=docs[0];
  if(docs.length>1)warnings.push('Há mais de um '+k.toUpperCase()+'. Selecione o correto na revisão.');
 }
 const entity=/\b(?:ltda|eireli|me|mei|epp|slu|s\.?[ /]?a\.?)\.?$/i;
 const companies=[...new Set(free.filter(v=>entity.test(v)))];
 if(!out.cliente&&companies.length===1)put('cliente',companies[0]);
 if(!out.cliente&&companies.length>1)warnings.push('Há mais de uma possível razão social. Confira na revisão.');
 const people=[...new Set(free.filter(v=>!entity.test(v)&&/^[\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*){1,7}$/u.test(v)&&
 !/^(?:bom dia|boa tarde|boa noite|produtos vendidos|dados cadastrais|dados do cliente|dados da empresa|pedido confirmado|documentos|boleto bancario|debito automatico|dados da venda)\b/.test(norm(v))&&norm(v)!==norm(out.cliente)))];
 if(!out.responsavel&&people.length===1&&out.cliente)put('responsavel',people[0]);
 else if(!out.responsavel&&people.length)warnings.push('Confira o nome do representante legal na revisão.');
 const otherPhones=[...new Set(unlabelled)].filter(n=>!mobile.includes(n)&&n!==out.contato&&n!==out.outroNumero);
 if(!out.contato&&otherPhones.length===1)put('contato',otherPhones[0]);
 else if(otherPhones.length)warnings.push('Há telefones sem identificação. Confira quais são contato e linhas móveis.');
 const address=[out.enderecoCompleto,loc.numero,loc.complemento,loc.bairro,loc.municipio,loc.uf].filter(Boolean);
 if(loc.cep&&!digits(address.join(' ')).includes(digits(loc.cep)))address.push('CEP '+loc.cep);
 out.enderecoCompleto=[...new Set(address)].join(', ');
 out.produtosTexto=[...new Set(plans)].join('\n');
 out.numerosLinhas=[...new Set(mobile)].join('\n');
 const issues=[...new Set(warnings)];
 const fixed=/\b(?:fibra|banda[ -]larga|wi-?fi)\b|\d+\s*mbps\b/i.test(out.produtosTexto);
 const hasMobile=Boolean(out.numerosLinhas)||/\b(?:smart empresas|portabilidade|m[oó]vel)\b|\d+\s*gb\b/i.test(out.produtosTexto);
 if(fixed||hasMobile)out.tipoServico=fixed&&hasMobile?'Móvel + banda larga':fixed?'Somente banda larga':'Somente móvel';
 const summary=monthly(out.produtosTexto);
 const explicit=cents(out.valor_total);
 if(explicit===null&&summary.amount!==null)out.valor_total=currency(summary.amount);
 if(explicit!==null&&summary.amount!==null&&explicit!==summary.amount)warnings.push('O total informado difere da soma dos itens reconhecidos. Confira antes de emitir.');
 return {out,issues,warnings:[...new Set([...warnings,...summary.notes])],amount:summary.amount,explicit:explicit!==null};
}
const value=(k,fallback='Não informado')=>String(data[k]||'').trim()||fallback;
const addressValue=()=>data.enderecoCompleto;
const editable=(key,label)=>'<button class="edit-control" data-edit="'+key+'" aria-label="Editar '+esc(label)+'" type="button">Editar</button>';
const fieldLine=(label,key)=>'<div class="doc-field"><span>'+esc(label)+'</span><strong>'+esc(value(key))+'</strong>'+editable(key,fields[key])+'</div>';
function confirmationField(label,key){
 const document=key==='cnpj'||key==='cpf';
 const full=value(key);
 const end=document&&digits(full).length===(key==='cnpj'?14:11)?full.slice(-2):'';
 const highlight=text=>'<span class="confirmation-digits">'+esc(text)+'</span>';
 const shown=end?esc(full.slice(0,-2))+highlight(end):!document&&data[key]?highlight(full):esc(full);
 return '<div class="doc-field"><span>'+esc(label)+'</span><strong>'+shown+'</strong>'+editable(key,fields[key])+'</div>';
}

function listMarkup(key,empty){
 let rows=linesOf(data[key]);
 if(key==='produtosTexto'){
  const isAccessory=row=>/^(?:skeelo|sva\b|servi[cç]o gest[aã]o (?:dados|voz)|vivo gest[aã]o dispositivo|vivo news)\b/i.test(row);
  if(rows.some(isAccessory)){
   rows=rows.filter(row=>!isAccessory(row)).map(row=>row.replace(/\s*[·–-]?\s*R\$\s*[\d.,]+/gi,'').trim());
  }
 }
 return rows.length?'<ul>'+rows.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="missing">'+esc(empty)+'</p>';
}
const section=(number,title,content)=>'<section class="doc-section"><h3>'+number+' '+title+'</h3>'+content+'</section>';
const auditCredit="DCKBase · Desenvolvimento do roteiro: Luiz e Fabiana M.";
const hasTV=()=>data.temTV==='Sim'||/\b(?:vivo play|tv por assinatura|vivo tv)\b/i.test(data.produtosTexto);
const contactRepresentativeFields=["contatoRepresentanteNome","contatoRepresentanteCPF","contatoRepresentanteCargo"];
let legalRepresentativeAnswer="";
function generateDocument(){
  const customer=esc(value("cliente","[NOME DO CLIENTE]"));
  const representative=esc(value("responsavel","[NOME DO CLIENTE]"));
  const saleDate=esc(todayBR());
  const fixedOnly=data.tipoServico==='Somente banda larga';
  const mobileOnly=data.tipoServico==='Somente móvel';
  const address=esc(addressValue()||"Endereço não informado. Confirmar com o cliente.");
  const left=[
    section("1.","Saudação e Apresentação",`
      <p class="speech">"Bom dia/boa tarde! Meu nome é ...., falo da MS Connect, parceiro Vivo Empresas. Tudo bem? Falo com você, <b>${representative}</b>?"</p>
      <p class="speech">"O motivo do meu contato é para fazer a confirmação da sua compra realizada com a operadora VIVO no dia <b>${saleDate}</b> pela empresa <b>${customer}</b>. Podemos prosseguir com a confirmação?" </p>
      <div class="notice mandatory"><b>AVISO OBRIGATÓRIO (Falar):</b> "Informo que, por medida de segurança, essa ligação é gravada e estará disponível caso queira."</div>`),
    section("2.","Detalhes dos Planos e Contrato",`
      <p>O plano contratado possui os seguintes serviços e benefícios:</p>
      <div class="product-list">${listMarkup("produtosTexto","Planos e serviços não identificados. Confirmar com o cliente.")}${editable("produtosTexto","Planos e serviços",true)}</div>
      ${fixedOnly?"":`<b class="sub-label">📱 Linhas Móveis:</b><div class="product-list">${listMarkup("numerosLinhas","Linhas móveis não identificadas.")}${editable("numerosLinhas","Linhas móveis",true)}</div>`}
      ${hasTV()?'<div class="data-fields">'+fieldLine(fields.canaisTV,"canaisTV")+fieldLine(fields.pontosTV,"pontosTV")+'</div>':""}
      <div class="summary-lines"><p><strong>Este contrato terá a validade de 24 meses.</strong></p>
      <p class="total-line">O valor da sua mensalidade será de <strong>${esc(value("valor_total","R$--,--"))}</strong> mensais, sendo que a primeira parcela será cobrada de forma proporcional. ${editable("valor_total","Valor total")}</p></div>`),
    mobileOnly?"":section("3.","Confirmação de Dados Cadastrais e Endereço",`
      <p class="speech">"Poderia me confirmar, por gentileza, o endereço completo onde será feita a instalação/entrega?"</p>
      <div class="address-box"><b>📍 Endereço de Instalação:</b><p>${address}</p><div class="address-edit">${editable("enderecoCompleto","Endereço completo",true)}</div></div>
      <p class="speech">"Nesse endereço já possui internet ativa da VIVO vinculada ao seu CNPJ ou no CPF seu ou dos sócios?"</p>
      <div class="notice conditional"><b>ℹ️ Condicional (Se o cliente disser SIM):</b> Perguntar: "Você vai realizar o cancelamento ou permanecer com as duas?"</div>`)
  ].join("");
  const right=[
    section("4.","Validação de Representação e Contatos",`
      <div class="legal-question"><b>1. REPRESENTANTE LEGAL</b><p>Você é a representante legal da empresa?</p>
      ${["Sim","Não"].map(answer=>'<button type="button" class="representative-choice" data-representative-answer="'+answer+'" aria-pressed="'+(legalRepresentativeAnswer===answer)+'">'+answer+'</button>').join("")}<strong>${representative}</strong> ${editable("responsavel","Representante legal")}</div>
      ${legalRepresentativeAnswer==="Não"?`<div class="notice conditional"><b>ORIENTAÇÃO INTERNA — REPRESENTANTE DE CONTATO:</b> Se a pessoa que atendeu for representante de contato, colete e registre o nome completo, o CPF e o cargo nos campos abaixo.</div>
      <div class="data-fields">
      ${contactRepresentativeFields.map(key=>fieldLine(fields[key],key)).join("")}</div>`:""}
      <div class="data-fields">${fieldLine("2. NOME COMPLETO","responsavel")}${confirmationField("Poderia me informar os dois últimos dígitos do seu CNPJ?","cnpj")}${confirmationField("Poderia me informar os dois últimos dígitos do seu CPF?","cpf")}${confirmationField("Poderia me informar o seu e-mail?","email")}${confirmationField("Poderia me confirmar o número que estamos falando?","contato")}</div>
      <div class="other-contact"><b>7. OUTRO NÚMERO</b><p>Deseja incluir mais algum outro número para contato?</p>${fieldLine("Número adicional","outroNumero")}</div>
      <div class="notice divergence"><b>⚠️ DIVERGÊNCIA (Falar):</b> "Os dados informados divergem do sistema. Por segurança, vou devolver o pedido para a área comercial para correção."</div>`),
    section("5.","Forma de Pagamento e Instalação",`
      <p class="speech">"Consta aqui que foi escolhida a forma de pagamento em Boleto Bancário. Você deseja manter no boleto?"</p>
      <p class="speech">"Caso prefira débito automático, em qual conta prefere cadastrar?"<br>(Banco, Agência e Conta).</p>
      <div class="accepted-banks">BANCOS ACEITOS: Itaú, Bradesco, Santander, Banco do Brasil, Caixa.<br>Atenção: Bancos digitais e Sicoob não são permitidos.</div>
      <p class="speech">Para finalizarmos, o senhor(a) prefere que a instalação ocorra no período da Manhã ou da Tarde?" Teria disponibilidade aos finais de semana? manhã fim de semana.</p>`),
    section("6.","Encerramento",`
      <div class="confirmed"><b>SEU PEDIDO FOI CONFIRMADO E A PREVISÃO DE INSTALAÇÃO É DE ATÉ 5 DIAS!</b></div>
      <p class="speech">PORTANTO PARA GARANTIR A VISITA TECNICA, A AURA (CENTRAL DA VIVO) ENVIARA UMA MENSAGEM NO SEU WhatsApp ATRAVES DO NÚMERO (11) 99915-1515.</p>
      <p class="speech">É fundamental que o Sr. (a). responda a mensagem confirmando o agendamento., se não for respondido dentro desse prazo o sistema cancelará a visita técnica automaticamente. Tudo bem?</p>
      <p class="speech">Dúvidas referente ao serviço adquirido o Sr. (a) pode ligar no 0800 007 9700 que teremos uma equipe de Pós vendas para atendê-lo.</p>
      <div class="closing">A MS CONNECT AGRADECE SUA ATENÇÃO TENHA UM ÓTIMO DIA!</div>`)
  ].join("");
  $("previewContainer").innerHTML=`<article class="audit-document" id="printableScript"><header class="document-header"><div><h2>SCRIPT DE AUDITORIA E CONFIRMAÇÃO DE PEDIDO</h2><p>DCK Base • Automação de Auditoria Corporativa</p><p><b>Razão social:</b> ${customer} ${editable("cliente","Razão social")}</p></div><span class="doc-status">PRÉVIA</span></header><div class="document-columns"><div>${left}</div><div>${right}</div></div><footer class="audit-credit">${auditCredit}</footer></article>`;
  $("previewStatus").textContent=Object.values(data).filter(Boolean).length+" informações preenchidas · Assinatura: "+(data.assinatura||"Sem confirmação");
}
const cp1252={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
const printable=s=>String(s).normalize('NFC').replace(/[^\u0020-\u007e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu,'');
const pdfHex=s=>[...printable(s)].map(c=>(cp1252[c]??c.charCodeAt(0)).toString(16).padStart(2,'0')).join('');
function createPDF(meta){
 const width=595,height=842, margin=26,gap=10,col=(width-2*margin-gap)/2;
 const canvas=document.createElement('canvas'),measure=canvas.getContext('2d');
 const textRuns=(node,bold=false,highlight=false)=>{
  if(node.nodeType===3)return [{text:node.textContent,bold,highlight}];
  if(node.nodeType!==1||node.matches('button,.address-edit'))return [];
  if(node.matches('br'))return [{breakLine:true}];
  const strong=bold||node.matches('b,strong,h2,h3,.doc-field > span');
  return [...node.childNodes].flatMap(child=>textRuns(child,strong,highlight||node.matches('.confirmation-digits')));
 };
 const wrap=(runs,size,forceBold,max)=>{
  const rows=[];let line=[],lineWidth=0,word=[],space=false;
  const width=(text,bold)=>{measure.font=(bold?'bold ':'')+size+'px Arial';return measure.measureText(text).width};
  const flush=()=>{if(line.length)rows.push(line);line=[];lineWidth=0};
  const push=(text,bold,highlight)=>{const length=width(text,bold);line.push({text,bold,highlight});lineWidth+=length};
  const addWord=()=>{
   if(!word.length)return;
   const length=word.reduce((sum,r)=>sum+width(r.text,r.bold),0);
   if(line.length&&lineWidth+(space?width(' ',false):0)+length>max)flush();
   if(line.length&&space)push(' ',false);
   for(const run of word){
    if(width(run.text,run.bold)<=max-lineWidth){push(run.text,run.bold,run.highlight);continue}
    let part='';
    for(const c of run.text){
     if(lineWidth+width(part+c,run.bold)>max){if(part)push(part,run.bold,run.highlight);flush();part=''}
     part+=c;
    }
    if(part)push(part,run.bold,run.highlight);
   }
   word=[];space=false;
  };
  for(const run of runs){
   if(run.breakLine){addWord();flush();space=false;continue}
   const bold=forceBold||run.bold;
   for(const token of run.text.split(/(\s+)/)){
    if(!token)continue;
    if(/^\s+$/.test(token)){addWord();space=true}
    else{const text=printable(token);if(text)word.push({text,bold,highlight:run.highlight})}
   }
  }
  addWord();flush();
  return rows;
 };
 const article=$('printableScript');
 const headers=[...article.querySelector('.document-header div').children].map(node=>textRuns(node));
 const ink='0.08 0.13 0.22',blue='0.10 0.32 0.66',border='0.80 0.85 0.91';
 const pageText=(x,y,text,size,bold,color=ink)=>color+' rg BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x.toFixed(2)+' '+(height-y).toFixed(2)+' Tm <'+pdfHex(text)+'> Tj ET\n';
 const styledText=(x,y,runs,size,color=ink)=>color+' rg BT 1 0 0 1 '+x.toFixed(2)+' '+(height-y).toFixed(2)+' Tm '+runs.map(r=>(r.highlight?'0.09 0.32 0.75':color)+' rg /'+(r.bold?'F2':'F1')+' '+size+' Tf <'+pdfHex(r.text)+'> Tj').join(' ')+' ET\n';
 const box=(x,y,w,h,stroke,fill)=>stroke+' RG '+fill+' rg '+x.toFixed(2)+' '+(height-y-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re B\n';
 const groups=[...article.querySelector('.document-columns').children].map(column=>[...column.children].map(section=>{
  const blocks=[];
  for(const child of section.children){
   if(child.matches('h3')){blocks.push({texts:[textRuns(child)],size:9.35,bold:true,color:blue,gap:4});continue}
   if(child.matches('.product-list')&&child.querySelector('li')){
    for(const li of child.querySelectorAll('li'))blocks.push({texts:[[{text:'• '},...textRuns(li)]],size:8.2,gap:1.5});
    continue;
   }
   const colored=child.matches('.notice,.accepted-banks,.confirmed,.address-box,.summary-lines,.legal-question,.other-contact');
   const fieldRuns=el=>[...el.querySelectorAll(':scope > span,:scope > strong')].flatMap((part,i)=>[
    ...(i?[{text:' '}]:[]),...textRuns(part)
   ]);
   const texts=child.matches('.data-fields,.summary-lines,.address-box,.legal-question,.other-contact')?
    [...child.children].filter(el=>!el.matches('button,.address-edit')).map(el=>el.matches('.doc-field')?fieldRuns(el):textRuns(el)):
    [child.matches('.doc-field')?fieldRuns(child):textRuns(child)];
   const isGreen=child.matches('.accepted-banks,.confirmed'),isRed=child.matches('.divergence'),isAmber=child.matches('.conditional,.mandatory');
   blocks.push({texts,size:8.2,bold:child.matches('.confirmed,.closing,.sub-label'),gap:4,
    color:isGreen?'0.03 0.36 0.23':isRed?'0.59 0.16 0.15':isAmber?'0.43 0.28 0.05':ink,
    stroke:colored?(isGreen?'0.59 0.79 0.69':isRed?'0.89 0.70 0.68':isAmber?'0.91 0.79 0.55':border):null});
  }
  return blocks;
 }));
 const pages=[];
 const header=page=>{
  let y=margin;
  for(const [i,t] of headers.entries()){
   const size=i===0?11:8;
   for(const row of wrap(t,size,i===0,width-2*margin)){y+=size+2;page.push(styledText(margin,y,row,size))}
  }
  y+=9;page.push(border+' RG '+margin+' '+(height-y)+' m '+(width-margin)+' '+(height-y)+' l S\n');return y+9;
 };
 const getPage=index=>{while(pages.length<=index){const commands=['0.65 w\n'];const top=header(commands);pages.push({commands,top})}return pages[index]};
 groups.forEach((column,index)=>{
  const x=margin+index*(col+gap);let pi=0,y=getPage(pi).top;
  for(const blocks of column){
   let segment=[],top=y+0,yOffset=y+8;
   const flush=()=>{
    if(segment.length)getPage(pi).commands.push(box(x,top,col,yOffset-top+2,border,'1 1 1'),...segment);
    y=yOffset+9;segment=[];
   };
   const next=()=>{flush();pi++;top=getPage(pi).top;yOffset=top+8};
   if(yOffset+30>height-margin)next();
   for(const b of blocks){
    const inset=b.stroke?5:0,inner=col-16-2*inset;
    const rows=b.texts.flatMap(t=>wrap(t,b.size,b.bold,inner));
    const lineHeight=b.size+3;
    while(rows.length){
     const available=Math.floor((height-margin-yOffset-8-2*inset)/lineHeight);
     if(available<1){next();continue}
     const chunk=rows.splice(0,available),h=chunk.length*lineHeight+2*inset;
     if(b.stroke)segment.push(box(x+8,yOffset,col-16,h,b.stroke,'0.99 0.995 1'));
     chunk.forEach((t,i)=>segment.push(styledText(x+8+inset,yOffset+inset+b.size+i*lineHeight,t,b.size,b.color)));
     yOffset+=h+b.gap;if(rows.length)next();
    }
   }
   flush();
  }
 });
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const children=pages.map(({commands},i)=>{
  const page=objects.length+1;
  commands.push(pageText(margin,height-12,auditCredit,7,false,'0.33 0.38 0.44'));
  commands.push(pageText(width-margin-33,height-12,(i+1)+' / '+pages.length,7,false));
  const stream=commands.join('');
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+width+' '+height+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(page+1)+' 0 R >>');
  objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');return page+' 0 R';
 });
 objects[1]='<< /Type /Pages /Count '+children.length+' /Kids ['+children.join(' ')+'] >>';
 objects.push('<< /Title <'+pdfHex('Auditoria - '+meta.cliente)+'> /Producer (DCKBase) >>');
 let pdf='%PDF-1.4\n';const offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const payload=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(meta))));
 pdf+='%DCKBASE-AUDIT-1 '+payload+'\n';
 const start=pdf.length;
 pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R /Info '+objects.length+' 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return new Blob([pdf],{type:'application/pdf'});
}
const requiredFields=()=>data.tipoServico==='Somente banda larga'||data.tipoServico==='Móvel + banda larga'?[...reviewedFields,'enderecoCompleto']:reviewedFields;
const reviewedFields=['cliente','cnpj','responsavel','cpf','contato','produtosTexto','valor_total'];
const isInvalidField=([k,v])=>v&&(
   (['canaisTV','pontosTV'].includes(k)&&!/^[1-9]\d{0,4}$/.test(v))||
   (k==='cnpj'&&!validDocument(v,true))||
   (['cpf','contatoRepresentanteCPF'].includes(k)&&!validDocument(v,false))||
   (k==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))||
   (['contato','outroNumero'].includes(k)&&!phone(v))||
   (k==='valor_total'&&cents(v)===null)
  );
function validationIssue(){
 const missingTV=hasTV()&&['canaisTV','pontosTV'].filter(key=>!data[key]);
 if(missingTV?.length)return 'Preencha no tópico 2: '+missingTV.map(key=>fields[key].toLowerCase()).join(' e ')+'.';
 if(recognitionIssues.length)return recognitionIssues[0];
 const invalid=Object.entries(data).find(isInvalidField);
 if(invalid)return 'Confira o campo “'+fields[invalid[0]]+'”.';
 const missing=requiredFields().find(key=>!data[key]);
 return missing?'Preencha o campo “'+fields[missing]+'”.':'';
}
function notifyIssue(){
 const issue=validationIssue();
 if(issue)showValidation(issue);
 else hideValidation();
}
function report(msg){$('generatorNotice').textContent=msg}
function draw(){
 generateDocument();
 $('warnings').replaceChildren(...[...new Set([...warnings,...requiredFields().filter(k=>!data[k]).map(k=>'Não informado: '+fields[k]+'.')])].map(msg=>{const li=document.createElement('li');li.textContent=msg;return li}));
 $('warnings').hidden=!Object.values(data).some(Boolean)||!$('warnings').childElementCount;
 $('previewContainer').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editFields(b.dataset.edit));
 $('previewContainer').querySelectorAll('[data-representative-answer]').forEach(button=>button.onclick=()=>{
  legalRepresentativeAnswer=button.dataset.representativeAnswer;
  draw();
  $('previewContainer').querySelector('[data-representative-answer][aria-pressed="true"]').focus();
 });
 $('sourceReview').textContent=revision;
 $('sourceDetails').hidden=!revision;
}
function editFields(key){
 const dialog=$('fieldDialog');
 $('fieldList').innerHTML=(key?[key]:Object.keys(fields).filter(k=>legalRepresentativeAnswer==="Não"||!contactRepresentativeFields.includes(k))).map(k=>'<label>'+esc(fields[k])+
 (selectionFields[k]?'<select name="'+k+'"><option value="">A conferir</option>'+selectionFields[k].map(option=>'<option'+(data[k]===option?' selected':'')+'>'+esc(option)+'</option>').join('')+'</select>':multiline.has(k)?'<textarea rows="3" name="'+k+'">'+esc(data[k])+'</textarea>':'<input name="'+k+'" maxlength="300" value="'+esc(data[k])+'">')+'</label>').join('');
 $('fieldForm').onsubmit=e=>{
  e.preventDefault();
  const values=[...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]);
  const invalid=values.find(isInvalidField);
  if(invalid){
   const [key]=invalid;
   e.currentTarget.elements.namedItem(key).focus();
   showValidation('Confira o campo “'+fields[key]+'”.');
   return;
  }
  for(const [k,v] of values){
   if(v===data[k])continue;
   reviewedKeys.add(k);
   if(k==='valor_total'&&v.trim()!==data[k])manualTotal=Boolean(v.trim());
   data[k]=v.trim();
  }
  const calculated=monthly(data.produtosTexto);
  if(!documentMode&&!manualTotal)data.valor_total=calculated.amount===null?'':currency(calculated.amount);
  warnings=documentMode?warnings.filter(message=>!values.some(([k,v])=>v&&message.startsWith('Confira a divergência em “'+fields[k]+'”')||v&&message.startsWith('Confira “'+fields[k]+'”.'))):[...calculated.notes];
  if(!documentMode&&manualTotal&&calculated.amount!==null&&cents(data.valor_total)!==calculated.amount)warnings.push('O total revisado difere da soma dos itens. Confira a condição comercial.');
  recognitionIssues=[];
  draw();dialog.close();
  notifyIssue();
 };
 dialog.showModal();
}
$('closeFields').onclick=()=>$('fieldDialog').close();
$('editAll').onclick=()=>editFields();
const reviewedKeys=new Set();
let documentMode=false;
function applyText(){
 revision=$('rawInput').value.trim();
 if(!revision)return;
 const r=recognize(revision);
 if(documentMode||reviewedKeys.size){
  const changes=[];
  for(const [key,value] of Object.entries(r.out)){
   if(!value)continue;
   if(!data[key]&&!reviewedKeys.has(key))data[key]=value;
   else if(norm(data[key])!==norm(value))changes.push('Confira “'+fields[key]+'”. O valor colado difere do valor já preenchido.');
  }
  if(r.explicit&&data.valor_total)manualTotal=true;
  recognitionIssues=[...r.issues,...changes];
 }else{
  data=r.out;recognitionIssues=r.issues;manualTotal=r.explicit;
 }
 warnings=[...r.warnings,...recognitionIssues];draw();report('');
}
let timer;
let sourceChanged=false;
$('rawInput').onblur=()=>{
 if(!sourceChanged)return;
 sourceChanged=false;
 clearTimeout(timer);
 const raw=$('rawInput').value.trim();
 if(!raw)return;
 if(raw!==revision)applyText();
 notifyIssue();
};
$('rawInput').oninput=()=>{
 sourceChanged=true;
 hideValidation();
 clearTimeout(timer);
 timer=setTimeout(()=>{
  const raw=$('rawInput').value.trim();
  if(!raw)return;
  if(raw!==revision)applyText();
  notifyIssue();
 },650);
};
$('clear').onclick=()=>{
 clearTimeout(timer);sourceChanged=false;hideValidation();$('rawInput').value='';
 resetDocumentIntake();reviewedKeys.clear();legalRepresentativeAnswer="";
 documentMode=false;data=blank();warnings=[];recognitionIssues=[];revision='';manualTotal=false;draw();report('Dados da sessão limpos.');
};
function auditFilename(company){
 const name=company.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim()
  .slice(0,120).replace(/[ .]+$/g,'');
 return (name||'Auditoria')+' - Para auditar.pdf';
}
$('emit').onclick=()=>{
 const blocked=documentSlots.find(slot=>slot.identityError);
 if(blocked){showValidation(blocked.identityError);return}
 clearTimeout(timer);
 const raw=$('rawInput').value.trim();
 if(raw&&revision!==raw)applyText();
 if(!data.cliente){const msg='Preencha a razão social para emitir o PDF.';report(msg);editFields('cliente');showValidation(msg);return}
 notifyIssue();
 const meta={id:globalThis.crypto?.randomUUID?.()??Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),cliente:data.cliente,cnpj:digits(data.cnpj),consultor:'',assinatura:data.assinatura||'Sem confirmação',simulacao:data.simulacao,issuedOn:todayBR()};
 try{
  draw();
  const url=URL.createObjectURL(createPDF(meta)),a=document.createElement('a');a.href=url;
  a.download=auditFilename(data.cliente);
  a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);report('PDF emitido. Envie o próprio arquivo ao responsável pela auditoria.');
 }catch{report('Não foi possível gerar o PDF neste navegador. Tente novamente em uma versão atual do Chrome ou Edge.')}
};
const theme=$('themeToggle');
try{theme.checked=localStorage.getItem('dckbase-operacoes-tema')==='dark'}catch{}
theme.onchange=()=>{
 document.documentElement.dataset.theme=theme.checked?'dark':'light';
 try{localStorage.setItem('dckbase-operacoes-tema',document.documentElement.dataset.theme)}catch{}
};
theme.onchange();
draw();
