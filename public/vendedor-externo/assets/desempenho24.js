import {premioMensal} from './premios24.js';
import {R as React,d as hooks,b as dinheiro,h as hoje,i as somarDias,g as dataBR,
  e as linhas,f as meios,v as valorPago} from './style-B0HQClAc.js';

const h = React.createElement;
const moeda = n => 'R$ ' + n.toLocaleString('pt-BR');
const numero = n => n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const pecas = n => numero(n) + (n===1?' peça':' peças');
const dataLocal = at => new Date(Date.parse(at)-10800000).toISOString().slice(0,10);
const curta = d => dataBR(d).slice(0,5);
const nomeMes = mes => new Date(mes+'-01T12:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
const semana = d => somarDias(d,-((new Date(d+'T12:00Z').getUTCDay()+6)%7));
const diaSemana = d => ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(d+'T12:00Z').getUTCDay()];
const fimMes = mes => somarDias(somarDias(mes+'-01',32).slice(0,7)+'-01',-1);
const soma = (itens,campo) => itens.reduce((s,i)=>s+i[campo],0);

// A média semanal usa somente dias de rota com atividade confirmada.
// Para comparar semanas de tamanhos diferentes, usamos peças por dia.
export function desempenho(lista) {
  const dias = lista.filter(d=>d.venda || d.n>0 || d.visitas>0)
    .sort((a,b)=>b.dia.localeCompare(a.dia));
  const semanas = new Map();
  for(const dia of dias){
    const id = semana(dia.dia);
    if(!semanas.has(id)) semanas.set(id,{id,n:0,quantidade:0,premio:0});
    const grupo = semanas.get(id);
    grupo.n+=dia.n;
    grupo.premio+=dia.premio;
    grupo.quantidade++;
  }
  const total = soma(dias,'n');
  const media = dias.length ? total/dias.length : 0;
  const grupos = [...semanas.values()].map(g=>({...g,ritmo:g.n/g.quantidade,
    nivel:semanas.size<2?null:Math.sign(g.n*dias.length-total*g.quantidade)}));
  return {media,grupos,dias:dias.map(d=>{
    const g=semanas.get(semana(d.dia));
    return {...d,ritmo:d.n,referencia:g.n/g.quantidade,
      nivel:g.quantidade<2?null:Math.sign(d.n*g.quantidade-g.n)};
  })};
}

function exemplo(){
  const lista=[12,18,9,21,15,24,19,26,14,22,11,8,12,16,10,21,28,23,19,27].map((n,i)=>{
    const visitas=[10,7,12,8,11][i%5],novos=i%3;
    const porVisitas=visitas>=10?visitas:0,porCadastros=novos*2;
    return {dia:somarDias('2026-06-01',i+2*Math.floor(i/5)),n,visitas,novos,porVisitas,porCadastros,
      premio:n+porVisitas+porCadastros};
  });
  const total=soma(lista,'n'),premio=premioMensal(total);
  return {lista,total,premio,bonus:soma(lista,'premio')+premio,porVisitas:soma(lista,'porVisitas'),
    porCadastros:soma(lista,'porCadastros'),novos:soma(lista,'novos')};
}

function resultado(item,porSemana,media){
  if(item.nivel===null) return porSemana?'Primeira semana':'Primeiro dia da semana';
  if(item.nivel===0) return 'Na média';
  const base=porSemana?media:item.referencia;
  const valor=Math.abs(item.ritmo-base);
  return (valor<0.05?'Menos de 0,1':numero(valor))+(valor===1?' peça':' peças')+
    (porSemana?'/dia':'')+(item.nivel>0?' acima':' abaixo');
}
function Linha({item,porSemana,media,inicio,fim,max}){
  const de=porSemana?(item.id<inicio?inicio:item.id):item.dia;
  const ate=porSemana?(somarDias(item.id,6)>fim?fim:somarDias(item.id,6)):de;
  const titulo=porSemana?(curta(de)+(de===ate?'':' a '+curta(ate))):diaSemana(de)+', '+curta(de);
  const ref=porSemana?media:item.referencia;
  const classe=item.nivel===1?'alta':item.nivel===-1?'baixa':'neutra';
  return h('details',{className:'linha23 '+classe},
    h('summary',null,h('div',{className:'dados23'},
      h('div',{className:'par23'},h('b',null,titulo),h('b',null,pecas(item.n))),
      h('div',{className:'barra23','aria-hidden':true},
        h('i',{style:{width:(item.ritmo/max*100)+'%'}}),
        item.nivel!==null&&h('em',{style:{left:(ref/max*100)+'%'}})),
      h('div',{className:'par23'},h('span',null,resultado(item,porSemana,media)),h('span',null,moeda(item.premio))))),
    h('p',null,porSemana?numero(item.ritmo)+' peças/dia em '+item.quantidade+(item.quantidade===1?' dia.':' dias.'):
      item.visitas+' visitas aprovadas · '+item.novos+' cadastros validados.'),
    h('p',null,item.nivel===null?'Ainda falta outro registro para comparar.':
      (item.nivel===1?(porSemana?'Ótima semana! ':'Você se superou! '):'')+
      'Média '+(porSemana?'do mês':'da semana')+' de '+pecas(ref)+' por dia.'),
    h('p',null,'Extra de '+moeda(item.premio)+' no período.'));
}
function Historico({itens,porSemana,media,inicio,fim}){
  const [todos,mostrar]=hooks.useState(false);
  const max=Math.max(1,...itens.map(i=>i.ritmo));
  if(!itens.length) return h('p',null,'A primeira venda confirmada ou visita aprovada inicia o seu histórico.');
  const atual=itens[0];
  const rotulo=porSemana?(semana(hoje())===atual.id?'Esta semana':'Última semana registrada'):
    (atual.dia===hoje()?'Hoje':diaSemana(atual.dia)+', '+curta(atual.dia));
  const destaque=atual.nivel===null?
    (porSemana?'A comparação começa na segunda semana de rota.':'A comparação começa no segundo dia de rota da semana.'):
    rotulo+' · '+(atual.nivel===1?(porSemana?'Ótima semana!':'Você se superou!'):atual.nivel===-1?'Abaixo da média':'Na média');
  return h('div',null,
    h('p',{className:'chamada23'},destaque),
    (todos?itens:itens.slice(0,4)).map(item=>h(Linha,{key:item.id||item.dia,item,porSemana,media,inicio,fim,max})),
    itens.length>4&&h('button',{className:'wide',onClick:()=>mostrar(!todos)},todos?'Mostrar menos':'Ver todos os '+(porSemana?'períodos':'dias')+' ('+itens.length+')'));
}
export function PainelMensal({atual,calcular,malas,vendedor,visitas,data}){
  const [escolha,selecionar]=hooks.useState('');
  const [porSemana,trocar]=hooks.useState(false);
  const [demo,simular]=hooks.useState(false);
  const corrente=data.slice(0,7);
  const meses=new Set([corrente]);
  for(const m of malas) if(m.seller===vendedor&&m.phase!=='cancelada') {
    for(const v of m.sales) if(!v.void&&!v.troca&&Number.isFinite(Date.parse(v.at))&&dataLocal(v.at)<=data)
      meses.add(dataLocal(v.at).slice(0,7));
  }
  for(const v of visitas) if(v.seller===vendedor&&v.dia&&v.dia<=data) meses.add(v.dia.slice(0,7));
  const mes=demo?'2026-06':meses.has(escolha)?escolha:corrente;
  const fim=!demo&&mes===corrente?data:fimMes(mes);
  const resumo=demo?exemplo():mes===corrente?atual:calcular(malas,vendedor,visitas,fim);
  const {media,dias,grupos}=desempenho(resumo.lista);
  return h('article',{className:'mes23'},
    h('div',{className:'par23'},h('h2',null,'Desempenho do mês'),
      demo?h('b',{className:'demo23'},'Exemplo · junho de 2026'):
      meses.size>1?h('select',{value:mes,'aria-label':'Mês do extrato',onChange:e=>selecionar(e.target.value)},
        [...meses].sort().reverse().map(m=>h('option',{key:m,value:m},nomeMes(m)))):h('small',null,nomeMes(mes))),
    h('div',{className:'extra23'},h('span',null,demo?'Extra fictício':'Extra acumulado'),h('strong',null,moeda(resumo.bonus))),
    h('small',null,demo?'Exemplo separado dos seus registros.':'Previsão para o pagamento · somente treino'),
    h('details',{className:'extrato23'},h('summary',null,'Ver composição do extra'),
      [[pecas(resumo.total),resumo.total],['Visitas bonificadas',resumo.porVisitas],[resumo.novos+' cadastros validados',resumo.porCadastros],['Prêmio do mês',resumo.premio]]
        .map(([nome,v])=>h('div',{className:'par23',key:nome},nome,h('b',null,moeda(v)))),
      h('small',null,'O extra inclui o maior prêmio do mês uma única vez. Registros pendentes ficam de fora.')),
    h('div',{className:'numeros23'},[[resumo.total,'Peças'],[dias.length,'Dias de rota'],[numero(media),'Peças/dia']].map(([n,t])=>h('div',{key:t},h('strong',null,n),t))),
    h('div',{className:'switch'},[false,true].map(s=>h('button',{key:String(s),className:s===porSemana?'sel':'','aria-pressed':s===porSemana,onClick:()=>trocar(s)},s?'Semanas':'Dias'))),
    h('small',null,porSemana?'Peças por dia em cada semana, comparadas à média diária do mês.':'Peças vendidas no dia, comparadas à média diária da própria semana.'),
    h(Historico,{key:mes+porSemana+demo,itens:porSemana?grupos:dias,porSemana,media,inicio:mes+'-01',fim}),
    h('details',{className:'extrato23'},h('summary',null,'Como funciona a média?'),
      h('p',null,'Conta cada dia com venda confirmada ou visita aprovada, mesmo com zero armações. Dias sem registro ficam de fora.'),
      h('p',null,'A semana vai de segunda a domingo, dentro do mês escolhido. O resultado de hoje é parcial. O traço na barra marca a média usada na comparação.')),
    (demo||grupos.length<2)&&h('button',{className:'wide',onClick:()=>simular(!demo)},demo?'Voltar aos meus dados':'Ver exemplo de um mês'));
}

export function whatsappBR(telefone){
  let n=String(telefone||'').replace(/\D/g,'');
  if(n.length>=12&&n.startsWith('55')) n=n.slice(2);
  if(!/^[1-9]\d(?:9\d{8}|[2-9]\d{7})$/.test(n)) return '';
  return '55'+n;
}

export function resumoPedido(v){
  const dia=dataLocal(v.at);
  const texto=['*JOTS · Resumo do pedido*','TREINO · Sem valor de cobrança',dataBR(dia)+' · '+v.client,'','*Itens*'];
  for(const i of v.detalhes) texto.push(i.n+' × '+i.nome+' · '+dinheiro(i.unitario)+' cada = '+dinheiro(i.n*i.unitario));
  for(const [id,q] of Object.entries(v.brindes||{})) texto.push('Brinde · '+q+' × '+linhas[id].model+' · sem custo');
  texto.push('','*Pagamento*');
  if(v.pagamentos?.length){
    for(const p of v.pagamentos) texto.push(p.meio+(p.meio==='Cartão'?' · '+v.terms:'')+' · '+dinheiro(valorPago(p,v.cartao)));
  }else if(v.plano){
    for(const p of v.entrada||[]) texto.push('Entrada · '+(meios[p.meio]||p.meio)+' · '+dinheiro(p.valor));
    for(const p of v.plano.parcelas) texto.push('Boleto · '+dataBR(somarDias(dia,p.dia))+' · '+dinheiro(p.total));
  }else texto.push([v.payment,v.terms].filter(Boolean).join(' · '));
  const acrescimo=v.cartao?.acrescimo||v.plano?.juros;
  if(acrescimo) texto.push('Acréscimo já incluído · '+dinheiro(acrescimo));
  texto.push('','*Total do pedido · '+dinheiro(v.total)+'*');
  return texto.join('\n');
}
export function Compartilhar({venda,clientes=[]}){
  const [aviso,informar]=hooks.useState('');
  if(venda.void||venda.troca) return null;
  const ficha=venda.clientId&&clientes.find(c=>c.id===venda.clientId);
  const telefone=whatsappBR(ficha?ficha.fone:venda.ficha?.fone);
  const texto=resumoPedido(venda);
  const href=telefone?'https://wa.me/'+telefone+'?text='+encodeURIComponent(texto):'';
  const numeroBR=telefone.replace(/^55(\d{2})(\d{4,5})(\d{4})$/,'($1) $2-$3');
  async function copiar(){
    try{await navigator.clipboard.writeText(texto);informar('Resumo copiado.');}
    catch{informar('Selecione o resumo acima para copiar.');}
  }
  return h('div',{className:'envio23'},
    h('details',null,h('summary',null,'Conferir resumo do pedido'),h('div',{className:'texto23'},texto)),
    telefone?h(React.Fragment,null,
      h('small',null,'Confira o destino · '+numeroBR),
      h('a',{className:'whats23',target:'_blank',rel:'noopener noreferrer',href},'Abrir no WhatsApp'),
      h('small',null,'O envio só acontece se você confirmar no WhatsApp.')):
      h('small',null,venda.clientId?'Confira o WhatsApp com DDD em Clientes. Números de exemplo com DDD 00 não recebem mensagens.':'Pedido sem cliente vinculado. Copie o resumo para compartilhar.'),
    h('button',{className:'wide outline',onClick:copiar},'Copiar resumo'),
    aviso&&h('small',{role:'status'},aviso));
}
