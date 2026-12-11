'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),A=require('./attachments.cjs');
function pdf(text){
 const content=text?'BT /F1 12 Tf 30 100 Td ('+text+') Tj ET':'';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'\nendstream'];
 let s='%PDF-1.4\n',offsets=[0];for(const [i,x] of objects.entries()){offsets.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+x+'\nendobj\n'}
 const xref=Buffer.byteLength(s);s+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(s);
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-pdf-'));try{
 const store=A.store(path.join(dir,'attachments'));const m=store.put('a',{name:'test.pdf',data:pdf('PDF fixture text').toString('base64')});
 assert.equal(m.kind,'pdf');assert.equal(store.list('b').length,0);assert.throws(()=>store.input('b',[m.id],dir));const input=store.input('a',[m.id],dir);assert.match(input.context,/PDF fixture text/);assert.deepEqual(input.args,[]);
 assert.throws(()=>store.put('a',{name:'empty.pdf',data:pdf('').toString('base64')}));assert.throws(()=>store.put('a',{name:'fake.pdf',data:Buffer.from('fake').toString('base64')}));
 store.remove('a',m.id);assert.equal(store.list('a').length,0);
 console.log('PASS: actual PDF text extraction, empty and malformed rejection, private scope and deletion');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
