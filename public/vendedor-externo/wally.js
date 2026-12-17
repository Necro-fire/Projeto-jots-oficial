import {reduzir} from './ponte.js?v=26'
const $=id=>document.getElementById(id)
const integrado=location.pathname.startsWith('/vendedor-externo/')
const vinculo=integrado&&parent!==window?parent.jotsExterno:null
if(integrado&&!vinculo){location.replace('/');throw Error('Entre pelo JOTS.')}
const perfil='externo'
const base=window.baseExterno=vinculo?'jots.externo.teste.'+vinculo.id+'.':'jots.wally25.'
window.nomeExterno=vinculo?vinculo.nome:'Vendedor 1 · Duas Nações'
const sim=base+'sim',vis=base+'demo.visitas18.rota'
const pend=vinculo?base+'out.':'w25.out.',dados=vinculo?base+'in.':'w25.in.',cursor=vinculo?base+'cursor':'w25.seq.externo'
const ler=(key,fallback=null)=>JSON.parse(localStorage.getItem(key)||'null')??fallback
function gravar(k,d){const s=JSON.stringify(d);if(localStorage.getItem(k)===s)return false;localStorage.setItem(k,s);return true}
const todas=prefixo=>Object.keys(localStorage).filter(k=>k.startsWith(prefixo)).map(k=>ler(k)).filter(Boolean)
const key=(c,e)=>c+'.'+e.tipo+'.'+e.id
function adicionar(c,e){
 const item=reduzir(c,e),k=key(c,item)
 if(!localStorage.getItem(dados+k)&&!localStorage.getItem(pend+k))gravar(pend+k,item)
}
function recolher(){
 const t=ler(sim)
 for(const s of t?.bags[0]?.sales||[])if(!s.pending&&!s.void&&!s.troca)adicionar('externo',{tipo:'venda',id:s.id,dados:s})
 for(const c of Object.values(t?.fin?.clientes||{}))if(!c.id.startsWith('demo-'))adicionar('externo',{tipo:'cliente',id:c.id,dados:c})
 for(const v of ler(vis,[]))adicionar('externo',{tipo:'visita',id:v.id,dados:v})
}
function lista(){
 return todas(dados).filter(x=>x.canal==='externo'||x.canal==='admin'&&['estorno','revisao'].includes(x.classe)).sort((a,b)=>a.seq-b.seq)
}
function restaurar(eventos){
 const t=ler(sim)
 if(!t?.fin?.clientes||!t.bags[0])return
 const visitas=ler(vis,[]),sales=t.bags[0].sales
 for(const {classe,canal,chave:id,dados:d} of eventos){
  if(classe==='venda'&&canal==='externo'&&!sales.some(x=>x.id===id)){
    sales.unshift({...d,id,manual:true,bag:'manual22',avulsos:{},lines:Object.fromEntries(d.detalhes.map(i=>[i.id,i.n]))})
  }
  if(classe==='cliente'&&!Object.hasOwn(t.fin.clientes,id))t.fin.clientes[id]={...d,id,filial:'1',vendedor:'rota'}
  if(classe==='visita'&&!visitas.some(x=>x.id===id))visitas.unshift({...d,id,seller:'rota'})
  if(classe==='revisao'){
   const v=visitas.find(x=>x.id===id)
   if(v)Object.assign(v,{status:d.status,verificada:d.status==='ok',motivo:null,validacao:d.status==='ok'?'Aprovada pela gestão no teste':'Recusada pela gestão'})
  }
  if(classe==='estorno'){const s=sales.find(x=>x.id===id);if(s)s.void=d.motivo}
 }
 const mudou=gravar(sim,t),mudouVisita=gravar(vis,visitas)
 if(mudou||mudouVisita){const w=$('tela')?.contentWindow;if(w){w.dispatchEvent(new w.Event('online'));w.dispatchEvent(new w.Event('wally-visita'))}}
}
let busy=false,conectado=false
async function enviar(lote,desde){
 if(vinculo)return vinculo.enviar(lote,desde)
 const r=await fetch('/api/eventos',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({lote,desde}),signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error('Conexão indisponível')
 return r.json()
}
function estado(txt,ok=false){$('sync').textContent=txt;$('sync').className=ok?'ok':''}
async function sync(){
 if(busy)return
 busy=true
 try{
  recolher()
  let lote=todas(pend+perfil+'.').slice(0,12),desde=ler(cursor,0)
  for(let i=0;i<12;i++){
   const registros=await enviar(lote,desde)
   if(!Array.isArray(registros))throw Error('Servidor indisponível')
   for(const e of registros){
    const k=key(e.canal,{tipo:e.classe,id:e.chave})
    gravar(dados+k,e);localStorage.removeItem(pend+k);desde=Math.max(desde,e.seq)
   }
   gravar(cursor,desde)
   if(registros.length<180){
    for(const e of lote)localStorage.removeItem(pend+key(perfil,e))
    break
   }
   lote=[]
  }
  conectado=true
 }catch{conectado=false}
 finally{
  busy=false
  const n=todas(pend+perfil+'.').length+(perfil==='externo'?ler(base+'demo.queue',[]).length:0)
  estado(n?n+' a enviar':conectado?'Sincronizado':'Só local',conectado&&!n)
  if(perfil==='externo')restaurar(lista())
 }
}
if(vinculo && parent.jotsTreinoLocal){
 document.querySelector('header b').textContent='Mala · Vendedor externo'
 vinculo.sincronizarAntesDeSair=sync
}
$('sync').onclick=sync
if(vinculo){$('sair').hidden=false;$('sair').onclick=()=>vinculo.sair()}
$('tela').src='vendedor.html?manual=1&wally=1&v=26'
let timer
addEventListener('storage',e=>{if([sim,vis].includes(e.key)||e.key?.startsWith(pend+perfil+'.')){clearTimeout(timer);timer=setTimeout(sync,220)}})
addEventListener('online',sync)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
setInterval(()=>{if(!document.hidden)sync()},8000);sync()
if(!integrado&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
