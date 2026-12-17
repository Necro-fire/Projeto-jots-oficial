import {R as React,d as hooks,h as hoje} from './style-B0HQClAc.js';
const h=React.createElement;
export const faixas=[[300,50],[350,100],[400,150],[450,250],[500,350]];

// Valores em reais, como os ganhos diários do painel. Só vale a faixa mais alta.
export function premioMensal(total){
  return faixas.filter(([meta])=>total>=meta).at(-1)?.[1]??0;
}

export function progresso(total,data){
  const [ano,mes,dia]=data.split('-').map(Number);
  const dias=new Date(Date.UTC(ano,mes,0)).getUTCDate()-dia+1;
  const proxima=faixas.find(([meta])=>meta>total);
  const [meta,valor]=proxima??faixas.at(-1);
  const faltam=Math.max(0,meta-total);
  return {meta,valor,faltam,dias,ritmo:Math.ceil(faltam/dias),premio:premioMensal(total)};
}

const pecas=n=>n===1?'1 peça':n.toLocaleString('pt-BR')+' peças';

export function Premios({total,data,Trofeu,Feito,Bandeira,compacto=false}){
  const {meta,valor,faltam,dias,ritmo,premio}=progresso(total,data);
  const prazo=dias===1?'Último dia do mês':'Restam '+dias+' dias, incluindo hoje';
  const titulo=!faltam?'Meta máxima atingida!':premio?'Próxima meta':'Meta inicial';
  const mensagem=!faltam?'Parabéns! Você chegou ao maior prêmio do mês.':
    (faltam===1?'Falta ':'Faltam ')+pecas(faltam)+' para '+(premio?'subir o prêmio para ':'ganhar ')+'R$ '+valor+'.';
  const dica=!faltam?'':dias===1?'É hoje! Vamos fechar o mês com tudo!':
    faltam===1?'Só mais uma. Bora lá!':ritmo===1?'Uma por dia já dá. Bora lá!':
    'Com '+pecas(ritmo)+' por dia, você chega lá!';
  return h('article',{className:'premios24'+(compacto?' curto24':''),'aria-label':'Prêmios do mês'},
    h('div',{className:'cab24'},h('h2',null,h(Trofeu,null),'Prêmios do mês'),h('small',null,prazo)),
    h('div',{className:'alvo24'},h('b',null,titulo),
      h('span',null,h('b',null,total.toLocaleString('pt-BR')),faltam?' / '+meta+' peças':total===1?' peça':' peças')),
    h('div',{className:'traco24',role:'progressbar','aria-label':'Avanço na meta do mês','aria-valuemin':0,'aria-valuemax':meta,'aria-valuenow':Math.min(total,meta)},
      h('i',{style:{width:Math.min(100,100*total/meta)+'%'}})),
    h('div',{'aria-live':'polite'},
      premio>0&&h('div',{className:'ganhou24'},h(Feito,null),'Prêmio atual de R$ '+premio),
      h('div',{className:'frase24'},mensagem),
      dica&&h('small',null,dica)),
    !compacto&&h('details',null,h('summary',null,'Ver todas as faixas'),
      faixas.map(([q,v])=>{
        const ativa=v===premio;
        const alvo=faltam>0&&q===meta;
        return h('div',{key:q,className:'faixa24'+(ativa?' atual24':alvo?' proxima24':'')},
          h(q<=total?Feito:q===500?Trofeu:Bandeira,null),h('b',null,pecas(q)),
          h('small',null,ativa?'Atual':alvo?'Próxima':q<total?'Atingida':''),h('b',null,'R$ '+v));
      }),
      h('small',null,'Só o maior prêmio atingido no mês entra no extra, junto com os ganhos diários. A contagem recomeça no dia 1º.')));
}

export function PremiosInicio({malas,vendedor,calcular,...icones}){
  const [data,mudar]=hooks.useState(hoje);
  hooks.useEffect(()=>{
    const atualizar=()=>mudar(hoje());
    const timer=setInterval(atualizar,30000);
    document.addEventListener('visibilitychange',atualizar);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',atualizar)};
  },[]);
  const {total}=calcular(malas,vendedor,[],data);
  return h(Premios,{...icones,compacto:true,total,data});
}
