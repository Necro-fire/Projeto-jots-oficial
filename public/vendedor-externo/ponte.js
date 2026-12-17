// Projeção do piloto. Só estas propriedades podem sair da tela de treino.
export const dia=at=>new Date(Date.parse(at)-10800000).toISOString().slice(0,10)
const texto=(t,n=120)=>typeof t==='string'?t.trim().slice(0,n):''
function conferir(ok){if(!ok)throw Error('Dados inválidos')}
const inteiro=(x,min=0,max=100000000)=>Number.isSafeInteger(x)&&x>=min&&x<=max
const idOK=id=>typeof id==='string'&&/^[a-zA-Z0-9_.:-]{1,120}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id)
export function reduzir(perfil,{tipo,id,dados:d}){
 conferir(idOK(id)&&d&&perfil==='externo'&&['venda','cliente','visita'].includes(tipo))
 let dados
 if(tipo==='venda'){
  conferir(inteiro(d.total,1)&&inteiro(d.qty,1,99999)&&inteiro(d.armacoes,0,d.qty)&&Array.isArray(d.detalhes)&&d.detalhes.length>0&&d.detalhes.length<=150)
  const detalhes=d.detalhes.map(x=>{
   conferir(inteiro(x.n,1,99999)&&inteiro(x.unitario)&&idOK(x.id))
   return {id:x.id,n:x.n,nome:texto(x.nome),unitario:x.unitario}
  })
  conferir(detalhes.reduce((v,i)=>v+i.n,0)===d.qty)
  dados={detalhes,client:texto(d.client)||'Balcão',clientId:idOK(d.clientId)?d.clientId:'',payment:texto(d.payment),terms:texto(d.terms,180),total:d.total,qty:d.qty,armacoes:d.armacoes,at:new Date(d.at).toISOString()}
 }else if(tipo==='cliente'){
  conferir(texto(d.nome));dados={nome:texto(d.nome),cidade:texto(d.cidade),estado:texto(d.estado,2)}
 }else if(tipo==='visita'){
  conferir(idOK(d.cliente));dados={at:new Date(d.at).toISOString(),dia:dia(d.at),cliente:d.cliente,nome:texto(d.nome),resultado:texto(d.resultado),prospeccao:d.prospeccao===true,status:'pendente',simulada:!!d.simulada}
 }
 return {tipo,id,dados}
}
