// Minimal OOXML workbook for a text-only export. ZIP entries are stored, not compressed.
const encode=new TextEncoder();
const crcTable=Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
function zip(parts){
  const local=[],central=[];let offset=0,size=0;
  for(const [path,xml] of Object.entries(parts)){
    const name=encode.encode(path), data=encode.encode(xml);
    let crc=0xffffffff;
    for(const byte of data)crc=(crc>>>8)^crcTable[(crc^byte)&255];
    crc=(crc^0xffffffff)>>>0;
    const h=new Uint8Array(30),c=new Uint8Array(46);
    const hv=new DataView(h.buffer),cv=new DataView(c.buffer);
    hv.setUint32(0,0x04034b50,true);hv.setUint16(4,20,true);hv.setUint16(12,33,true);
    hv.setUint32(14,crc,true);hv.setUint32(18,data.length,true);hv.setUint32(22,data.length,true);hv.setUint16(26,name.length,true);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);c.set(h.subarray(4,30),6);cv.setUint32(42,offset,true);
    local.push(h,name,data);central.push(c,name);offset+=h.length+name.length+data.length;size+=c.length+name.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer),count=Object.keys(parts).length;
  v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);
  const result=new Uint8Array(offset+size+end.length);let cursor=0;
  for(const item of [...local,...central,end]){result.set(item,cursor);cursor+=item.length;}
  return result;
}
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/_x[\da-f]{4}_/gi,m=>'_x005F_'+m.slice(1)).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels=body=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
const spreadsheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export function dishWorkbook(rows){
  const links=rows.slice(1);
  const data=rows.map((row,i)=>`<row r="${i+1}">${row.map((value,j)=>`<c r="${'ABCDE'[j]}${i+1}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':rels(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`),
    'xl/workbook.xml':`<workbook xmlns="${spreadsheet}" xmlns:r="${rel}"><sheets><sheet name="Enlaces para QR" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':rels(`<Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>`),
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${spreadsheet}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="45" customWidth="1"/><col min="2" max="3" width="20" customWidth="1"/><col min="4" max="5" width="62" customWidth="1"/></cols><sheetData>${data}</sheetData>${links.length?`<autoFilter ref="A1:E${rows.length}"/><hyperlinks>${links.map((_,i)=>`<hyperlink ref="E${i+2}" r:id="h${i+1}"/>`).join('')}</hyperlinks>`:''}</worksheet>`,
    'xl/worksheets/_rels/sheet1.xml.rels':rels(links.map((row,i)=>`<Relationship Id="h${i+1}" Type="${rel}/hyperlink" Target="${xml(row[4])}" TargetMode="External"/>`).join(''))
  });
}
