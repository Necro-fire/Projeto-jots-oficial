import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChartPie, ChevronDown, ChevronLeft, ChevronRight, Crown, RefreshCw, Store, Trophy } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { classificar, diaJots, janela, mover, type Leitor, type Ordem, type Periodo } from "./compradores";
import { real, percentual } from "./calculos";
import "./clientes.css";
import "./compacto.css";

type Props = { filial: string; lojas: { id: string; name: string }[]; ler: Leitor };
const periodos: Periodo[] = ["Dia", "Semana", "Mês", "Histórico"];
const data = (s: string) => format(parseISO(s), "dd/MM/yyyy");
const unidades = (n: number) => n === 1 ? "1 peça" : n.toLocaleString("pt-BR") + " peças";
const pedidos = (n: number) => n === 1 ? "1 compra" : n.toLocaleString("pt-BR") + " compras";
type Ranking = ReturnType<typeof classificar>;

export function AbasRelatorio({ top, mudar }: { top: boolean; mudar: (v: boolean) => void }) {
  return <div className="jt-abas" role="group" aria-label="Tipo de relatório">
    <button aria-pressed={!top} onClick={()=>mudar(false)}><ChartPie size={16}/> Visão geral</button>
    <button aria-pressed={top} onClick={()=>mudar(true)}><Trophy size={16}/><span>Top 5<span className="jt-clientes"> clientes</span></span></button>
  </div>;
}

export function TopClientes({filial, lojas, ler}: Props) {
  const [periodo, periodoPara] = useState<Periodo>("Dia");
  const [ordem, ordenar] = useState<Ordem>("valor");
  const [agora, atualizar] = useState(Date.now);
  const [fixa, escolher] = useState("");
  const hoje = diaJots(agora), dia = fixa || hoje;
  const intervalo = useMemo(()=>janela(dia,periodo,agora),[dia,periodo,agora]);
  const de = intervalo.de && diaJots(Date.parse(intervalo.de));
  const ate = diaJots(Date.parse(intervalo.ate)-1);
  const [resposta, gravar] = useState<{chave:string; tempo:number; valor?: Ranking; pecas?: Ranking}>();
  const chave = [filial,periodo,de,ate].join("/");
  useEffect(()=>{
    const ctrl = new AbortController();
    ler(filial, intervalo, ctrl.signal).then(base=>{
      if (ctrl.signal.aborted) return;
      gravar({chave, tempo:agora, valor:classificar(base,filial,intervalo,"valor"), pecas:classificar(base,filial,intervalo,"pecas")});
    }).catch(()=>{ if (!ctrl.signal.aborted) gravar({chave, tempo:agora}); });
    return ()=>ctrl.abort();
  },[agora,chave,filial,intervalo,ler]);

  useEffect(()=>{
    const conferir = () => {
      const n = Date.now();
      if (!document.hidden && (diaJots(n)!==hoje || (resposta?.tempo===agora && ate===hoje && n-agora>=60000 && periodo!=="Histórico"))) atualizar(n);
    };
    const timer=window.setInterval(conferir,15000);
    document.addEventListener("visibilitychange",conferir);
    return ()=>{window.clearInterval(timer); document.removeEventListener("visibilitychange",conferir);};
  },[agora,hoje,ate,periodo,resposta?.tempo]);

  const nome = (id:string) => id==="all" ? "JOTS inteira" : lojas.find(l=>l.id===id)?.name || "Filial "+id;
  const rotulo = !de ? "Desde a primeira venda" : periodo==="Dia" ? (dia===hoje?"Hoje · ":"")+data(de) :
    periodo==="Mês" ? format(parseISO(de),"MMMM 'de' yyyy",{locale:ptBR}) : data(de).slice(0,5)+" a "+data(ate);
  function escolherDia(s:string) {
    if (s && s<=hoje && s>="0001-01-01") escolher(s===hoje?"":s);
  }
  const r = resposta?.chave===chave ? resposta[ordem] ?? (resposta.tempo===agora ? undefined : null) : null;
  const soma = r?.top.reduce((s,c)=>s+c[ordem],0) || 0;
  const medir = (g:{valor:number;pecas:number}) => ordem==="valor"?real(g.valor):unidades(g.pecas);
  const outro = (g:{valor:number;pecas:number}) => ordem==="valor"?unidades(g.pecas):real(g.valor);
  const base = ordem==="valor"?"do valor comprado":"das peças";
  return <div className="jt">
    <div className="jt-periodos" role="group" aria-label="Período do ranking">
      {periodos.map(p=><button key={p} aria-pressed={p===periodo} onClick={()=>{periodoPara(p);if(p==="Histórico")escolher("")}}>{p}</button>)}
    </div>
    <div className="jt-nav">
      {de && <button aria-label="Período anterior" onClick={()=>escolherDia(mover(dia,periodo,-1))}><ChevronLeft/></button>}
      <label className="jt-data"><CalendarDays size={16}/>{rotulo}
        {de && <input aria-label="Consultar data" type="date" min="0001-01-01" max={hoje} value={dia} onChange={e=>escolherDia(e.target.value)}/>}
      </label>
      {de && <button aria-label="Próximo período" disabled={ate===hoje} onClick={()=>{const proximo=mover(dia,periodo,1);escolherDia(proximo>hoje?hoje:proximo)}}><ChevronRight/></button>}
      <button aria-label="Atualizar ranking" disabled={resposta?.tempo!==agora} onClick={()=>atualizar(Date.now())}><RefreshCw size={16}/></button>
    </div>
    {fixa && <button className="jt-hoje" onClick={()=>escolher("")}>Voltar ao período atual</button>}
    <div className="jt-titulo"><h2>Maiores compradores</h2>
      <label>{ordem==="valor"?"Valor (R$)":"Peças"} <ChevronDown size={15}/>
        <select aria-label="Ordenar por" value={ordem} onChange={e=>ordenar(e.target.value as Ordem)}>
          <option value="valor">Valor comprado</option><option value="pecas">Peças compradas</option>
        </select>
      </label>
    </div>
    <div className="jt-sub">{nome(filial)} · {periodo==="Histórico"?"Até "+data(hoje):periodo==="Semana"?"Segunda a domingo":periodo==="Mês"?"Mês calendário":"Por cliente"}</div>
    {r===null ? <p role="status">Conferindo compras…</p> : !r ?
      <p role="alert">Não foi possível conferir o ranking. <button className="jt-hoje" onClick={()=>atualizar(Date.now())}>Tentar de novo</button></p> :
      <div className="jt-grid">
        <div className="jt-lista">
          {!r.top.length && <div className="jt-vazio"><Trophy/> {r.quantidade?"Nenhuma peça ativa neste período.":"Sem compras identificadas neste período."}</div>}
          {r.top.map((c,i)=><details key={chave+ordem+c.id} className={i?"jt-linha":"jt-linha jt-ouro"}>
            <summary>
              {!i && <div className="jt-faixa"><Crown size={16}/> 1º lugar <span>{percentual(c[ordem],r.total[ordem])} {base}</span></div>}
              <div className="jt-pessoa">
                {!!i && <span className="jt-pos">{i+1}º</span>}
                <div><b>{c.nome}</b><small>{pedidos(c.pedidos)} · {outro(c)}</small></div>
                <strong>{medir(c)}</strong><ChevronDown size={16}/>
              </div>
              {!!i && <div className="jt-barra"><div style={{width:(100*c[ordem]/r.top[0][ordem])+"%"}}/></div>}
            </summary>
            <div className="jt-detalhe">
              <p>Última compra no período <b>{data(diaJots(c.ultima))}</b></p>
              <p>Ticket médio <b>{real(Math.round(c.valor/c.pedidos))}</b></p>
              {[...c.lojas].sort(([a],[b])=>a.localeCompare(b)).map(([id,g])=>
                <p key={id}><span>{nome(id)}<small>{pedidos(g.pedidos)} · {unidades(g.pecas)}</small></span><b>{real(g.valor)}</b></p>)}
            </div>
          </details>)}
        </div>
        <div className="jt-lado">
          {!!r.top.length && <section>
            <h3>Participação do Top 5</h3>
            <div className="jt-parte"><div className="jt-anel" style={{background:"conic-gradient(#38d6ab "+100*soma/r.total[ordem]+"%, var(--trilho) 0)"}}>
              <b>{percentual(soma,r.total[ordem])}</b></div>
              <div><strong>{ordem==="valor"?real(soma):unidades(soma)}</strong><small>de {medir(r.total)} · {r.quantidade} {r.quantidade===1?"cliente":"clientes"}</small></div>
            </div>
          </section>}
          {filial==="all" && r.lideres.size>0 && <section>
            <h3><Store size={17}/> Líder por filial</h3>
            {[...r.lideres].sort(([a],[b])=>a.localeCompare(b)).map(([id,c])=>
              <div className="jt-loja" key={id}><div><small>{nome(id)}</small><b>{c.nome}</b></div><b>{medir(c)}</b></div>)}
          </section>}
          {!!r.semCliente.pedidos && <p className="jt-aviso">Fora do ranking · {pedidos(r.semCliente.pedidos)} sem ficha de cliente ({real(r.semCliente.valor)}).</p>}
          <p className="jt-nota">Só compras concluídas com cliente identificado. Toque no nome para ver os detalhes. Atualizado às {new Date(resposta?.tempo??agora).toLocaleTimeString("pt-BR",{timeZone:"America/Fortaleza",hour:"2-digit",minute:"2-digit"})}.</p>
        </div>
      </div>}
  </div>;
}
