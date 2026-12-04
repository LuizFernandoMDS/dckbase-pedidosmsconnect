'use strict';

function teamSpreadsheetRows(lots,supervisor){
 const result=[['CNPJ','Cliente (razão social)','Consultor','Supervisor','Situação atual']];
 const orders=new Map(data.map(order=>[order.id,order]));
 const seen=new Set(),now=new Date().toISOString();
 for(const batch of [...lots].reverse()){
  const columns=detectColumns(batch.rows[0]);
  if(columns.supervisor<0)continue;
  batch.links.forEach((links,index)=>{
   const row=batch.rows[index+1];
   if(normalize(row[columns.supervisor])!==normalize(supervisor))return;
   const identity=(ref,phone)=>normalize(ref)+':'+phone;
   if(!links.length){
    const key=identity(row[columns.ref],row[columns.phone]);
    if(seen.has(key))return;
    seen.add(key);
    result.push([formatQueueCnpj(digits(row[columns.cnpj])&&digits(row[columns.cnpj]).padStart(14,'0')),String(row[columns.client]||''),String(row[columns.seller]||''),supervisor,'Sem vínculo · revisar']);
    return;
   }
   for(const link of links){
    const order=orders.get(link.orderId);
    const line=order?.lines.find(line=>line.id===link.lineId);
    if(!line)continue;
    const key=identity(order.ref,line.phone);
    if(seen.has(key))continue;
    seen.add(key);
    const item=operationItem(order,line,now);
    const state=['SPN solicitado','SPN liberado','Portada','Ativada'].includes(line.stage)?spnStageLabel(line.stage):
     line.stage===correctionStage?['Negada',operationDivergenceReason(line)].filter(Boolean).join(' · '):line.stage==='SMS enviado'?
      (line.flow?.acceptedAt?'SMS aceito':(line.flow?.smsAttempts?.at(-1)?.kind==='resend'?'SMS reenviado':'SMS enviado')+' · aguardando aceite'):item.title;
    result.push([formatQueueCnpj(order.cnpj),order.client,operationLineSeller(order,line),supervisor,state]);
   }
  });
 }
 return result;
}

// The workbook is a small ZIP of UTF-8 XML files. Cell values are always text.
const teamZipEncoder=new TextEncoder();
function teamCrc32(bytes){
 let crc=0xffffffff;
 for(const value of bytes){
  crc^=value;
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^0xffffffff)>>>0;
}
function teamZip(files){
 const local=[],directory=[];
 let offset=0,dirSize=0;
 for(const [path,xml] of Object.entries(files)){
  const name=teamZipEncoder.encode(path),bytes=teamZipEncoder.encode(xml),crc=teamCrc32(bytes);
  const header=new Uint8Array(30+name.length),h=new DataView(header.buffer);
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(12,33,true);
  h.setUint32(14,crc,true);h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);h.setUint16(26,name.length,true);
  header.set(name,30);
  const central=new Uint8Array(46+name.length),d=new DataView(central.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(14,33,true);
  d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);
  d.setUint16(28,name.length,true);d.setUint32(42,offset,true);central.set(name,46);
  local.push(header,bytes);directory.push(central);
  offset+=header.length+bytes.length;dirSize+=central.length;
 }
 const end=new Uint8Array(22),view=new DataView(end.buffer);
 view.setUint32(0,0x06054b50,true);view.setUint16(8,directory.length,true);view.setUint16(10,directory.length,true);
 view.setUint32(12,dirSize,true);view.setUint32(16,offset,true);
 return [...local,...directory,end];
}
const teamXml=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
 .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function teamWorkbook(rows){
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const packageRel='http://schemas.openxmlformats.org/package/2006/relationships';
 const sheetRows=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>
  '<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+teamXml(value)+'</t></is></c>').join('')+'</row>').join('');
 return teamZip({
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Posição da equipe" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+
   [22,45,35,35,45].map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('')+
   '</cols><sheetData>'+sheetRows+'</sheetData><autoFilter ref="A1:E'+rows.length+'"/></worksheet>'
 });
}
function downloadTeamSpreadsheet(rows,supervisor,period){
 const [year,month]=period.split('-');
 const name=('Portabilidades - '+supervisor+' - '+month+'-'+year).replace(/[<>:"/\\|?*]/g,'-');
 download(name+'.xlsx',new Blob(teamWorkbook(rows)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
