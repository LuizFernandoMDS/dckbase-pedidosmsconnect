import {getDocument, GlobalWorkerOptions} from '../vendor/pdf/pdf.min.mjs';
GlobalWorkerOptions.workerSrc=new URL('../vendor/pdf/pdf.worker.min.mjs',import.meta.url).href;

function completeBkoLocation(rows){
 let installationStart=-1;
 const boundary=/^(svas|conta cobranca|servicos migrados|simulacao|endereco (?:da )?receita|endereco (?:de )?cobranca)/;
 for(const [index,row] of rows.entries()){
  const labels=row.cells.map(cell=>cell.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
  if(/^endereco d[ea] instalacao(?:$|:)/.test(labels[0]))installationStart=index;
  if(boundary.test(labels[0]))installationStart=-1;
  if(installationStart<0)continue;
  const cep=labels.findIndex(text=>/^\d{5}-?\d{3}$/.test(text));
  if(cep<1||!/^[a-z]{2}$/.test(labels[cep+2]??''))continue;
  for(const column of [cep-1,cep+1]){
   const target=row.cells[column],parts=[];
   // Linhas quebradas mantêm a posição horizontal da coluna no PDF.
   const nearby=rows.slice(Math.max(installationStart,index-4),index+5);
   for(const candidate of nearby){
    const label=candidate.cells[0]?.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if(boundary.test(label))break;
    if(candidate!==row&&candidate.cells.some(cell=>/^\d{5}-?\d{3}$/.test(cell.text)))continue;
    for(const cell of candidate.cells){
     if(cell.continuation||Math.abs(cell.x-target.x)>Math.max(2,target.font*.45)||!/^[\p{L}][\p{L} .’'-]*$/u.test(cell.text))continue;
     if(/^(bairro|munic[ií]pio|cidade|cep|uf)$/i.test(cell.text))continue;
     parts.push(cell.text);
     if(cell!==target)cell.continuation=true;
    }
   }
   if(parts.length)target.text=parts.join(' ');
  }
  installationStart=-1;
 }
}

export async function readPDF(file,bko=false){
 if(file.size>30*1024*1024)throw Error('O PDF ultrapassa 30 MB.');
 const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});
 try{
  const pdf=await task.promise;
  if(pdf.numPages>150)throw Error('O PDF ultrapassa 150 páginas.');
  const pages=[];
  for(let number=1;number<=pdf.numPages;number++){
   const page=await pdf.getPage(number);
   const {items}=await page.getTextContent();
   const rows=[];
   for(const item of items.filter(item=>item.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
    const y=item.transform[5];
    let row=rows.at(-1);
    if(!row||row.y-y>Math.max(2,item.height*.27)){row={y,items:[]};rows.push(row)}
    row.items.push(item);
   }
   for(const row of rows){
    const cells=[];
    let end=-Infinity;
    for(const item of row.items.sort((a,b)=>a.transform[4]-b.transform[4])){
     const x=item.transform[4];
     if(x-end>Math.max(5,item.height*.8))cells.push({x,font:item.height,text:item.str.trim()});
     else cells.at(-1).text+=' '+item.str.trim();
     end=x+item.width;
    }
    row.cells=cells;
   }
   if(bko)completeBkoLocation(rows);
   pages.push(rows.map(row=>row.cells.filter(cell=>!cell.continuation).map(cell=>cell.text).join(' | ')).join('\n'));
   page.cleanup();
  }
  return pages;
 }finally{await task.destroy()}
}
