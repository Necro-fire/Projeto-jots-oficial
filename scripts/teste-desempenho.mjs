import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({relList:{supports:()=>true}})};
globalThis.location={search:'?manual=1&metas=1&v=24'};
const {desempenho,whatsappBR,resumoPedido,Compartilhar}=await import('../public/vendedor-externo/assets/desempenho24.js');
const {ai:vender,D:manual,d:hooks}=await import('../public/vendedor-externo/assets/style-B0HQClAc.js');
assert.equal(manual,true);
const pedido={id:'1',client:'Ótica Teste',cadastro:{id:'a',fone:'00000000000',doc:'documento-teste'},clientId:'a',lines:{'linha-Basic':3,'linha-Premium':3},payment:'Pix',terms:''};
const mala={manual:true,seller:'rota',mine:true,phase:'ativa',id:'manual22'};
const v={...vender(pedido,mala),at:'2026-12-16T02:00:00Z'};
assert.equal(v.total,27900);
const t=resumoPedido(v);
for(const texto of ['15/12/2026','3 × Premium','3 × Basic','38,00','55,00','279,00','Pix'])assert(t.includes(texto));
assert(!/documento-teste|00000000000|extra acumulado/i.test(t));
assert.equal(whatsappBR(v.ficha.fone),'');
assert.equal(whatsappBR('+55 (98) 90000-0000'),'5598900000000');
assert.equal(whatsappBR('(86) 90000-0000'),'5586900000000');
assert.equal(whatsappBR('90000-0000'),'');
const useState=hooks.useState;
hooks.useState=s=>[s,()=>{}];
const destino=Compartilhar({venda:v,clientes:[{id:'a',fone:'(98) 90000-0000'}]});
const link=destino.props.children[1].props.children.find(x=>x.type==='a');
assert.equal(link.props.href,'https://wa.me/5598900000000?text='+encodeURIComponent(t));
assert.equal(Compartilhar({venda:{...v,void:true}}),null);
hooks.useState=useState;
const cartao=vender({...pedido,payment:'Cartão',terms:'Crédito 5x'},mala);
assert(resumoPedido(cartao).includes('Acréscimo já incluído'));
assert(resumoPedido({...v,payment:'Boleto',plano:{parcelas:[{dia:30,total:13950}]},entrada:[{meio:'Pix',valor:13950}]}).includes('14/01/2027'));
const js=readFileSync('public/vendedor-externo/assets/index-mala24.js','utf8');
const {premioMensal,progresso}=await import('../public/vendedor-externo/assets/premios24.js');
const calcular=new Function('premioMensal','const '+js.slice(js.indexOf('ga=[[12,'),js.indexOf('function $a('))+';return mr')(premioMensal);
const visitas=Array.from({length:10},(_,i)=>({seller:'rota',cliente:'x'+i,verificada:true,status:'ok',prospeccao:i<3,dia:'2026-12-15'}));
const lista=[v,v,{...v,id:'2',void:'teste'},{...v,id:'3',troca:true},{...v,id:'4',pending:true},{...v,id:'5',at:'2026-11-01T15:31:00Z'}];
const resumo=calcular([{...mala,sales:lista}],'rota',[...visitas,...visitas],'2026-12-16');
assert.equal(resumo.bonus,22);
assert.equal(resumo.pendentes,6);
assert.equal(resumo.hoje.premio,0);
assert.equal(desempenho(resumo.lista).dias.length,1);
const x=desempenho([{dia:'2026-12-07',n:0,visitas:2,premio:0},{dia:'2026-12-13',n:20,premio:20},{dia:'2026-12-14',n:13,premio:13}]);
assert.deepEqual(x.dias.map(i=>i.nivel),[null,1,-1]);
assert.deepEqual(x.grupos.map(i=>i.nivel),[1,-1]);
assert.equal(x.media,11);
console.log('OK · pedido, WhatsApp, cartão, boleto, visitas, comissão, estornos e médias');

for (const [n,p,meta] of [[0,0,300],[5,0,300],[299,0,300],[300,50,350],[349,50,350],
 [350,100,400],[399,100,400],[400,150,450],[449,150,450],[450,250,500],[499,250,500],
 [500,350,500],[501,350,500],[720,350,500]]) {
 const pro=progresso(n,'2026-12-16');
 assert.equal(pro.meta,meta);
 assert.equal(pro.premio,p);
 assert.equal(pro.faltam,Math.max(meta-n,0));
 assert.equal(pro.ritmo,Math.ceil(pro.faltam/16));
 const diaria={...v,qty:n+3,armacoes:n};
 const grupo=[{...mala,sales:[diaria,diaria,{...diaria,id:'2',pending:true},{...diaria,id:'3',void:true}]}];
 const resultado=calcular(grupo,'rota',visitas,'2026-12-15');
 assert.equal(resultado.total,n);
 assert.equal(resultado.hoje.premio,n+16);
 assert.equal(resultado.premio,p);
 assert.equal(resultado.bonus,n+16+p);
 assert.equal(calcular(grupo,'rota',visitas,'2027-01-01').bonus,0);
}
for(const [dia,dias] of [['2026-12-16',16],['2026-12-31',1],['2026-04-01',30],['2026-02-28',1],['2028-02-28',2],['2028-02-29',1],['2027-01-01',31]]){
 assert.equal(progresso(12,dia).dias,dias);
}
const mudanca=[{...mala,sales:[{...v,qty:300,armacoes:300,at:'2027-01-01T02:59:59Z'},{...v,id:'janeiro',qty:1,armacoes:1,at:'2027-01-01T03:00:00Z'}]}];
assert.equal(calcular(mudanca,'rota',[],'2026-12-31').bonus,350);
assert.equal(calcular(mudanca,'rota',[],'2027-01-01').bonus,1);
console.log('OK · faixas, ritmo, dia final, fevereiro bissexto e virada do mês em São Luís');
