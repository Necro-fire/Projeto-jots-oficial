export const local=at=>new Date(Date.parse(at)-10800000).toISOString().slice(0,10)
export const mover=(dia,n)=>new Date(Date.parse(dia+'T12:00Z')+n*86400000).toISOString().slice(0,10)
export const final=mes=>mover(mover(mes+'-01',32).slice(0,7)+'-01',-1)
export function organizar({equipe,eventos},mes,hoje){
 const nomes=new Map(equipe.map(v=>[v.id,v.nome]))
 const vistos=new Set(),registros=[]
 for(const x of eventos){
  const d=x.dados||{},at=d.at||x.criado
  if(!nomes.has(x.titular)||!Number.isFinite(Date.parse(at))||d.void||d.pending||d.troca)continue
  const dia=local(at)
  if(!dia.startsWith(mes)||dia>hoje)continue
  const k=JSON.stringify([x.titular,x.classe,x.chave])
  if(vistos.has(k))continue
  vistos.add(k)
  registros.push({...x,dados:d,at,dia,nome:nomes.get(x.titular)})
 }
 registros.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 function resumo(id='',dia=''){
  const lista=registros.filter(x=>(!id||x.titular===id)&&(!dia||x.dia===dia))
  const vendas=lista.filter(x=>x.classe==='venda'),visitas=lista.filter(x=>x.classe==='visita'),clientes=lista.filter(x=>x.classe==='cliente')
  const total=vendas.reduce((s,x)=>s+x.dados.total,0),pecas=vendas.reduce((s,x)=>s+x.dados.armacoes,0)
  return {total,pecas,vendas,visitas,clientes,pedidos:vendas.length,ticket:vendas.length?Math.round(total/vendas.length):0}
 }
 return {resumo,nomes,registros}
}
export function treino(eventos){
 const canceladas=new Set(eventos.filter(x=>x.classe==='estorno').map(x=>x.chave))
 const conferidas=new Map(eventos.filter(x=>x.classe==='revisao').map(x=>[x.chave,x.dados.status]))
 return {equipe:[{id:'rota',nome:'Vendedor 1'}],eventos:eventos.filter(x=>x.canal==='externo'&&!(x.classe==='venda'&&canceladas.has(x.chave))).map(x=>({...x,titular:'rota',dados:x.classe==='visita'?{...x.dados,status:conferidas.get(x.chave)||x.dados.status}:x.dados}))}
}
export function exemplo(fim){
 const equipe=[{id:'a',nome:'Vendedor 1'},{id:'b',nome:'Vendedor 2'}],eventos=[]
 const adicionar=(titular,classe,dados,criado)=>eventos.push({titular,classe,chave:'ex-'+eventos.length,dados,criado})
 for(let i=0;i<Number(fim.slice(-2));i++){
  const dia=mover(fim,-i)
  for(const [j,v] of equipe.entries()){
   if(i%7===4+j)continue
   const nome=['Ótica Central','Ótica Horizonte','Ótica Sol','Ótica Bela Vista'][(i+j)%4]
   const n=(j?8:14)+(i*7+9)%16,unitario=j?5500:3800
   adicionar(v.id,'venda',{client:nome,payment:j?'Cartão':'Pix',qty:n,armacoes:n,total:n*unitario,detalhes:[{nome:j?'Premium':'Basic',n,unitario}]},dia+(j?'T14:10:00Z':'T13:35:00Z'))
   adicionar(v.id,'visita',{nome,resultado:'Com venda',status:'pendente'},dia+'T12:15:00Z')
   if((i+j)%3===0)adicionar(v.id,'cliente',{nome,cidade:'São Luís'},dia+'T12:10:00Z')
  }
 }
 return {equipe,eventos}
}
