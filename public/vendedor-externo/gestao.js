import {local,mover,final,organizar,exemplo,treino} from './indicadores.js?v=27'
import {progresso} from './assets/premios24.js'
const $=id=>document.getElementById(id),conteudo=$('conteudo')
const interno=location.pathname.startsWith('/vendedor-externo/')
const consultar=interno&&parent!==window?parent.jotsGestaoExterna:null
if(interno&&!consultar){location.replace('/');throw Error('Acesse pela Gestão')}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const reais=x=>(x/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const hora=at=>new Date(at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Fortaleza'})
const br=d=>d.split('-').reverse().join('/')
const semana=d=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(d+'T12:00Z').getUTCDay()]
const plural=(n,a,b)=>n+' '+(n===1?a:b)
const hoje=()=>local(new Date().toISOString())
let dt=hoje(),mes=dt.slice(0,7),id='',aba='vendas',demo=false,dados=null,leitura=0,hash='',tentando=false
const limite=()=>mes===hoje().slice(0,7)?hoje():final(mes)
const botao=(acao,label,off=false)=>`<button data-acao="${acao}" ${off?'disabled':''}>${label}</button>`
function linhas(x){
 const d=x.dados
 const sub=`<small>${hora(x.at)} · ${esc(x.nome)}</small>`
 if(x.classe!=='venda')return `<div class="evento"><b>${esc(d.nome)}</b>${sub}<small>${x.classe==='cliente'?esc(d.cidade):esc([d.resultado,({ok:'Aprovada',recusada:'Recusada',pendente:'Pendente'})[d.status]].filter(Boolean).join(' · '))}</small></div>`
 return `<details class="evento" id="ev-${encodeURIComponent(x.titular)}-${encodeURIComponent(x.chave)}">
 <summary><div class="linha"><b>${esc(d.client)}</b><b class="dir positivo">${reais(d.total)}</b></div>
 <div class="linha"><div>${sub}<small>${plural(d.qty,'item','itens')} · ${esc(d.payment)}</small></div>
 <span class="azul"><span class="abrir">Ver itens</span><span class="fechar">Recolher</span></span></div></summary>
 <div class="itens">${(d.detalhes||[]).map(i=>`<div class="linha"><span>${Number(i.n)} × ${esc(i.nome)}<small>${reais(i.unitario)} por unidade</small></span><b class="dir">${reais(i.n*i.unitario)}</b></div>`).join('')}
 <small>${esc([d.payment,d.terms].filter(Boolean).join(' · '))}</small><small>Pedido ${esc(x.chave.slice(0,8))}</small></div></details>`
}
function render(){
 if(!dados)return
 const {nomes,resumo}=dados
 if(!nomes.has(id))id=''
 const mesTodo=resumo(id),dia=resumo(id,dt)
 const ids=[...nomes.keys()].sort((a,b)=>resumo(b).pecas-resumo(a).pecas)
 const vendedores=id?[id]:ids
 const inicio=mes+'-01',max=limite()
 const ate=mover(dt,3)>max?max:mover(dt,3)
 const de=mover(ate,-6)<inicio?inicio:mover(ate,-6)
 const dias=Array.from({length:7},(_,n)=>mover(de,n)).filter(d=>d<=max).map(d=>({d,p:resumo(id,d).pecas}))
 const pico=Math.max(1,...dias.map(i=>i.p))
 const ativos=Array.from({length:Number(max.slice(-2))},(_,n)=>resumo(id,mover(inicio,n))).filter(d=>d.pedidos||d.visitas.length)
 const media=ativos.length?mesTodo.pecas/ativos.length:0
 const dif=dia.pecas-media
 const nivel=dia.pedidos||dia.visitas.length?Math.abs(dif)<0.05?'Na média dos dias com atividade':`${Math.abs(dif).toLocaleString('pt-BR',{maximumFractionDigits:1})} ${Math.abs(dif)===1?'peça':'peças'} ${dif>0?'acima':'abaixo'} da média dos dias com atividade`:'Sem vendas ou visitas neste dia'
 const abertos=[...document.querySelectorAll('details[open]')].map(d=>d.id)
 const opcoes='<option value="">Toda a equipe</option>'+ids.map(i=>`<option value="${esc(i)}">${esc(nomes.get(i))}</option>`).join('')
 if($('vendedor').innerHTML!==opcoes)$('vendedor').innerHTML=opcoes
 $('vendedor').value=id
 conteudo.innerHTML=`<div class="painel"><div class="coluna">
 <section class="cartao hero">
 <div class="linha"><small>Vendas do mês</small><span class="tag">${esc(id?nomes.get(id):plural(ids.length,'vendedor','vendedores'))}</span></div>
 <div class="valor">${reais(mesTodo.total)}</div>
 <small>Valor médio por pedido · ${reais(mesTodo.ticket)}</small>
 <div class="indicadores">${[['Armações',mesTodo.pecas],['Pedidos',mesTodo.pedidos],['Visitas',mesTodo.visitas.length],['Cadastros',mesTodo.clientes.length]].map(([k,v])=>`<div><strong>${v}</strong><small>${k}</small></div>`).join('')}</div>
 </section>
 <section class="cartao ranking"><h2>${id?'Meta individual':'Desempenho por vendedor'}</h2>
 ${vendedores.length?'':'<p class="vazio">Sem vendedores externos vinculados neste período.</p>'}
 ${vendedores.map(i=>{
  const a=resumo(i),p=progresso(a.pecas,max),nome=nomes.get(i)
  const falta=mes!==hoje().slice(0,7)?'Mês encerrado':!p.faltam?'Meta máxima atingida':`${p.faltam===1?'Falta':'Faltam'} ${plural(p.faltam,'peça','peças')} para R$ ${p.valor}. ${p.dias===1?'Último dia.':plural(p.dias,'dia','dias')+' com hoje · '+p.ritmo+' por dia.'}`
  return `<button class="time" data-pessoa="${esc(i)}"><span class="linha"><span class="nome"><b class="avatar">${esc(nome.slice(0,1).toUpperCase())}</b><b>${esc(nome)}</b></span><span class="dir"><b>${reais(a.total)}</b><small>${plural(a.pedidos,'pedido','pedidos')}</small></span></span>
   <span class="linha"><span>${a.pecas} / ${p.meta} armações</span><small class="positivo">Prêmio R$ ${p.premio}</small></span>
   <div class="trilho"><i style="width:${Math.min(100,100*a.pecas/p.meta)}%"></i></div><small>${falta}</small>
   <small class="azul nota">${id?'Ver toda a equipe':'Filtrar por '+esc(nome)}</small></button>`
 }).join('')}
 </section>
 <details class="cartao historico" id="historico"><summary>Histórico diário do mês</summary>
 <p class="nota">Toque na data para conferir os pedidos e as visitas desse dia.</p>
 <div class="linhadia cab"><span>Dia</span><span>Pedidos</span><span>Armações</span><span>Vendas</span></div>
 ${Array.from({length:Number(max.slice(8))},(_,n)=>{
    const d=mover(max,-n),a=resumo(id,d)
    return `<button class="linhadia" data-historico="${d}" aria-pressed="${d===dt}"><span>${br(d).slice(0,5)}</span><span>${a.pedidos}</span><span>${a.pecas}</span><span>${reais(a.total)}</span></button>`
 }).join('')}</details>
</div>
 <div class="coluna"><section class="cartao tendencia"><div class="linha"><h2>Armações por dia</h2><div class="dia-botoes">
 ${botao('antes','−7 dias',de===inicio)}${botao('depois','+7 dias',ate===max)}</div></div>
 <div class="grafico">${dias.map(({d,p})=>`<button data-dia="${d}" class="dia" aria-label="${br(d)}, ${p} armações" aria-pressed="${dt===d}"><strong>${p}</strong><span class="barra"><i style="height:${100*p/pico}%"></i></span><small>${semana(d)}</small>${d.slice(8)}</button>`).join('')}</div>
 <small>Média do mês · ${media.toLocaleString('pt-BR',{maximumFractionDigits:1})} por dia com venda ou visita</small>
 </section>
 <section class="cartao detalhe"><div class="data"><h2>${dt===hoje()?'Hoje':'Resumo do dia'}</h2><input type="date" id="dia" aria-label="Data do resumo" min="${inicio}" max="${max}" value="${dt}"></div>
 <div class="resumo">${reais(dia.total)}</div><b>${plural(dia.pecas,'armação','armações')} · ${plural(dia.pedidos,'pedido','pedidos')}</b>
 <small class="${dia.pedidos||dia.visitas.length?dif>=0?'positivo':'amarelo':''}">${nivel}</small>
 <div class="aba">${[['vendas','Vendas'],['visitas','Visitas'],['clientes','Cadastros']].map(([k,label])=>`<button data-aba="${k}" aria-pressed="${k===aba}">${label} (${dia[k].length})</button>`).join('')}</div>
 ${dia[aba].map(linhas).join('')||'<p class="vazio">Nenhum registro nesta data.</p>'}</section></div></div>`
 abertos.forEach(k=>{if($(k))$(k).open=true})
}
async function carregar(limpar=false){
 const num=++leitura
 if(limpar){hash='';dados=null;conteudo.innerHTML='';$('estado').textContent='Consultando…'}
 tentando=true
 try{
  let entrada
  if(demo)entrada=exemplo(limite())
  else if(consultar)entrada=await consultar(mes+'-01')
  else{
   const r=await fetch('/api/desempenho',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(12000)})
   if(!r.ok)throw Error('Conexão')
   entrada=treino(await r.json())
  }
  if(num!==leitura)return
  const chave=JSON.stringify([entrada,hoje()])
  if(chave!==hash){dados=organizar(entrada,mes,hoje());render();hash=chave}
  $('estado').className='';$('estado').textContent=demo?'Simulação · Estes valores são fictícios':'Atualizado às '+hora(new Date())+' · '+(parent.jotsTreinoLocal?'Teste local':consultar?'Homologação':'Teste privado')
 }catch{
  if(num!==leitura)return
  $('estado').className='falha';$('estado').textContent='Não foi possível consultar os dados. Confira o acesso e tente novamente.'
  dados=null;hash='';conteudo.innerHTML='';$('vendedor').innerHTML=''
 }finally{if(num===leitura)tentando=false}
}
$('mes').max=hoje().slice(0,7);$('mes').value=mes
$('mes').onchange=e=>{if(!e.target.validity.valid||!e.target.value){e.target.value=mes;return}mes=e.target.value;dt=limite();carregar(true)}
$('vendedor').onchange=e=>{id=e.target.value;render()}
$('atualizar').onclick=()=>carregar()
$('treino').hidden=!!consultar&&!parent.jotsTreinoLocal
$('exemplo').onclick=()=>{
 demo=!demo;id='';dt=limite();aba='vendas'
 $('exemplo').textContent=demo?'Voltar ao teste':'Ver exemplo com 2 vendedores'
 $('treino').className=demo?'demo':''
 $('aviso').textContent=demo?'Dados fictícios':'Dados de teste'
 carregar(true)
}
conteudo.onchange=e=>{if(e.target.id==='dia'&&e.target.value&&e.target.validity.valid){dt=e.target.value;render()}}
conteudo.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const a=b.dataset
 if(a.historico){
  dt=a.historico;aba='vendas';render()
  document.querySelector('.detalhe').scrollIntoView?.({block:'start'})
  return
 }
 if(a.aba)aba=a.aba
 if(a.dia)dt=a.dia
 if(a.pessoa)id=id?'':a.pessoa
 if(a.acao){const d=mover(dt,a.acao==='antes'?-7:7);dt=d<mes+'-01'?mes+'-01':d>limite()?limite():d}
 render()
}
function renovar(){if(!document.hidden&&!tentando&&!demo)carregar()}
setInterval(renovar,10000);document.addEventListener('visibilitychange',renovar);
if(!interno && new URLSearchParams(location.search).get('exemplo')==='1')$('exemplo').click()
else carregar()
