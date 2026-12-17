import { useEffect, useRef, useState, type CSSProperties } from "react";
import { addDays, addMonths, differenceInCalendarDays, differenceInCalendarMonths,
  endOfMonth, format, isSameMonth, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Crown, ZoomIn, ZoomOut } from "lucide-react";
import { real, type Resumo } from "./calculos";
import type { DateRange, DatePreset } from "@/components/DateRangeFilter";
import "./colunas.css";

const cor = (id:string) => ({"1":"#50e0c2","2":"#ffbf6e","3":"#88bfff",empate:"#d2afff"}[id] || "#d5e0f8");
const nome = (id:string) => ({"1":"São Luís","2":"Teresina",empate:"Empate"}[id] || "Filial "+id);
type Totais = Map<string,number>;

export function lider(lojas:Totais) {
  const maior = Math.max(0,...lojas.values());
  if (!maior) return "";
  const ids = [...lojas].filter(([,v])=>v===maior);
  return ids.length>1 ? "empate" : ids[0][0];
}

export function serie(res:Resumo, range:DateRange, preset?:DatePreset) {
  const mes = preset==="month";
  const fim = mes ? endOfMonth(range.from) : range.to;
  const dias = differenceInCalendarDays(fim,range.from);
  if (!dias) return res.horas.map((valor,h)=>({
    valor,rotulo:h+"h",eixo:String(h),lojas:res.porHora[h],
    futuro:differenceInCalendarDays(range.from,res.agora)>0 ||
      (differenceInCalendarDays(range.from,res.agora)===0 && h>res.agora.getHours())
  }));
  const mensal=dias>45 || preset==="year", inicio=mensal?startOfMonth(range.from):range.from;
  const n=mensal?differenceInCalendarMonths(fim,inicio):dias;
  const pontos=Array.from({length:n+1},(_,i)=>{
    const d=mensal?addMonths(inicio,i):addDays(inicio,i);
    return {
      valor:0,rotulo:format(d,mensal?"MMM/yy":"dd/MM",{locale:ptBR}),
      eixo:format(d,mensal?"MMM":"d",{locale:ptBR}),lojas:new Map<string,number>(),
      futuro:(mensal?differenceInCalendarMonths:differenceInCalendarDays)(d,res.agora)>0,
    };
  });
  for (const dia of res.diario) {
    const i=mensal?differenceInCalendarMonths(dia.data,inicio):differenceInCalendarDays(dia.data,inicio);
    const p=pontos[i];
    if (!p || p.futuro) continue;
    p.valor+=dia.valor;
    for (const [id,v] of dia.filiais) p.lojas.set(id,(p.lojas.get(id)||0)+v);
  }
  return pontos;
}

type Props = {mudarMes?:(n:number)=>void;res:Resumo;range:DateRange;filial:string;preset?:DatePreset;comparar?:()=>void};
const valorCurto = (n:number) => (n/100).toLocaleString("pt-BR",{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});

export default function GraficoVendas({mudarMes,res,range,filial,preset,comparar}:Props) {
  const pontos=serie(res,range,preset);
  const dias=differenceInCalendarDays(range.to,range.from);
  const mensal=dias>45 || preset==="year";
  const hora=!dias && !mensal && preset!=="month";
  const titulo=hora?"Por hora":mensal?"Por mês":isSameMonth(range.from,range.to)?
    format(range.from,"MMMM yyyy",{locale:ptBR}):"Por dia";
  const todas=filial==="all";
  const navegar = mudarMes && (preset==="month" || (isSameMonth(range.from,range.to) &&
    range.from.getDate()===1 && range.to.getDate()===endOfMonth(range.from).getDate()));
  const ids=todas?[...new Set(["1","2",...res.diario.flatMap(d=>[...d.filiais.keys()])])]:[filial];
  const pico=Math.max(0,...pontos.map(p=>p.valor));
  const [fixo, selecionar]=useState<number|null>(null);
  const [amplo,ampliar]=useState(false);
  const quadro=useRef<HTMLDivElement>(null);
  const ultimo=pontos.reduce((i,p,j)=>p.valor>0?j:i,-1);
  const indice=fixo??(!hora || ultimo<0?Math.max(0,pontos.filter(p=>!p.futuro).length-1):ultimo);
  const atual=pontos[indice];
  const primeiro=lider(atual.lojas);
  const placar=new Map<string,number>();
  for(const p of pontos) {
    const id=lider(p.lojas);
    if (id && !p.futuro) placar.set(id,(placar.get(id)||0)+1);
  }
  useEffect(()=>{
    const el=quadro.current;
    const col=el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !col) return;
    const x=col.offsetLeft, w=col.offsetWidth;
    if (x<el.scrollLeft || x+w>el.scrollLeft+el.clientWidth)
      el.scrollLeft=x-(el.clientWidth-w)/2;
  },[indice,amplo]);
  const ganhou=(id:string)=>id==="empate"?"Empate":nome(id)+" liderou";
  const status=(p:typeof atual)=>p.futuro?"Data futura":!p.valor?"Sem vendas":
    todas?ganhou(lider(p.lojas)):p.valor===pico?"Pico do período":"Total vendido";
  const liderDia=hora && todas && res.diario.length ? lider(res.diario[0].filiais) : "";
  const unidad=hora?"h":mensal?"mês":"dia";
  const largura=amplo?46:mensal?26:10.4;
  const caracteres = Math.max(1, ...pontos.map(p=>valorCurto(p.valor).length));
  const alto = Math.ceil(caracteres * 6.5 + 8);
  return <div className="jc" style={{"--alto-valor":alto+"px"} as CSSProperties}>
    <div className="jc-topo">
      <div className="jc-mes">
        {navegar && <button aria-label="Mês anterior" onClick={()=>mudarMes(-1)}><ChevronLeft size={17}/></button>}
        <strong>{titulo} <span>· R$</span></strong>
        {navegar && <button aria-label="Próximo mês" disabled={differenceInCalendarMonths(range.from,res.agora)>=0} onClick={()=>mudarMes(1)}><ChevronRight size={17}/></button>}
      </div>
      <button type="button" aria-pressed={amplo} onClick={()=>ampliar(!amplo)}>
        {amplo?<ZoomOut size={15}/>:<ZoomIn size={15}/>}{amplo?"Reduzir":"Ampliar"}
      </button>
    </div>
    {todas && <div className="jc-legenda">
      <span className="jc-lider">Liderança</span>
      {[...ids,...(placar.has("empate")?["empate"]:[])].map(id=>{
        const n=placar.get(id)||0;
        const un=hora?"h":n===1?unidad:mensal?"meses":"dias";
        return <span key={id}><i style={{background:cor(id)}}/>{nome(id)} <b>{n} {un}</b></span>;
      })}
    </div>}
    {liderDia && <div className="jc-dia"><Crown size={14}/> {ganhou(liderDia)} no dia</div>}
    <div ref={quadro} className={"jc-janela"+(amplo?" jc-amplo":"")} role="group" aria-label={"Faturamento em reais · "+titulo}>
      <div className="jc-escala" style={{minWidth:largura*pontos.length}}>
        {pontos.map((p,i)=>{
          const altura=pico?100*p.valor/pico:0;
          const tom=cor(todas?lider(p.lojas):filial);
          return <button type="button" key={i} className={"jc-col"+(p.futuro?" jc-futuro":"")}
            style={{"--tom":tom} as CSSProperties} aria-pressed={indice===i}
            aria-label={p.rotulo+" · "+(p.valor?real(p.valor)+" · ":"")+status(p)}
            disabled={p.futuro} onClick={()=>selecionar(i)}>
            <span className="jc-haste" style={{height:altura+"%"}}>
              {p.valor>0 && <span className="jc-valor">{valorCurto(p.valor)}</span>}
            </span>
            <span className="jc-eixo">{p.eixo}</span>
          </button>;
        })}
      </div>
    </div>
    <div className="jc-detalhe">
      <div className="jc-controle">
        <button aria-label="Coluna anterior" disabled={indice===0} onClick={()=>selecionar(indice-1)}><ChevronLeft size={18}/></button>
        <div aria-live="polite">
          <b>{atual.rotulo} · {real(atual.valor)}</b>
          <span style={{color:cor(primeiro)}}>{status(atual)}{todas && atual.valor>0 && atual.valor===pico?" · Pico":""}</span>
        </div>
        <button aria-label="Próxima coluna" disabled={!pontos[indice+1]||pontos[indice+1].futuro} onClick={()=>selecionar(indice+1)}><ChevronRight size={18}/></button>
      </div>
      {todas?<div className="jc-lojas">
        {ids.map(id=><div key={id}><span><i style={{background:cor(id)}}/>{nome(id)}{primeiro===id && <Crown size={13} color={cor(id)}/>}</span>
          <b>{real(atual.lojas.get(id)||0)}</b></div>)}
      </div>:comparar && <button className="jc-comparar" onClick={comparar}>Comparar filiais <ChevronRight size={15}/></button>}
    </div>
  </div>;
}
