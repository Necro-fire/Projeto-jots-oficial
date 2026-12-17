import GraficoVendas from "./GraficoVendas";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Box, Glasses, AlertTriangle, CheckCircle2, ChartPie, TrendingUp, ChevronRight, Trophy, RefreshCw, Download, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { DateRange, DatePreset } from "@/components/DateRangeFilter";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { exportToExcel } from "@/lib/excelExport";
import { consultar } from "./consulta";
import { real, percentual, perfil, perfis, recomprar, type Resumo, type Linha } from "./calculos";
import "./painel.css";

type Props = { mudarMes?:(n:number)=>void; preset?:DatePreset; comparar?:()=>void; filial: string; nomeFilial?:string; range: DateRange; exportar: boolean };
const data = (d: Date) => format(d, "dd/MM/yyyy");
function Seletor({
  titulo,
  opcoes,
  valor,
  mudar,
}: {
  titulo: string;
  opcoes: string[];
  valor: number;
  mudar: (n: number) => void;
}) {
  return (
    <label className="jr-select">
      {opcoes[valor]}
      <ChevronDown size={16} />
      <select aria-label={titulo} value={valor} onChange={(e) => mudar(+e.target.value)}>
        {opcoes.map((nome, i) => (
          <option key={nome} value={i}>
            {nome}
          </option>
        ))}
      </select>
    </label>
  );
}
function Foto({ linha: l, grande = false }: { linha: Linha; grande?: boolean }) {
  const [falha, registrarFalha] = useState<string>();
  const url = l.produto.image_url?.trim() || "";
  const disponivel = /^(https?:\/\/|\/(?!\/)|blob:|data:image\/(?:jpeg|jpg|png|webp|avif);base64,)/i.test(url) && falha !== url;
  return (
    <span className={"jr-foto"+(grande ? " jr-ampliada" : "")}>
      {disponivel ? (
        <img loading={grande ? "eager" : "lazy"} referrerPolicy="no-referrer"
          alt={grande ? l.nome+" · "+l.cor : ""} src={url} onError={() => registrarFalha(url)} />
      ) : (
        <span className="jr-sem-foto">
          {l.grupo === "armacoes" ? <Glasses size={17}/> : <Box size={17}/>}
          {url ? (grande ? "Imagem indisponível" : "Falha") : "Sem foto"}
        </span>
      )}
    </span>
  );
}
const pedidos = (n: number) => (n === 1 ? "1 pedido" : n + " pedidos");
const estoque = (l: Linha) =>
  l.saldo === null ? "Sem saldo informado" : l.saldo === 0 ? "Esgotado" : l.saldo + " em estoque";
const grupos = ["Todos", "Armações", "Acessórios"];
export default function Painel(props: Props) {
  const [vez, recarregar] = useState(0);
  const chave = [props.preset, props.filial, +props.range.from, +props.range.to, vez].join("/");
  return (
    <div className="jr">
      <Consulta key={chave} {...props} atualizar={() => recarregar((v) => v + 1)} />
    </div>
  );
}
function Consulta({ mudarMes, preset, comparar, filial,nomeFilial, range, exportar, atualizar }: Props & { atualizar: () => void }) {
  const [res, setRes] = useState<Resumo | null>(null),
    [erro, falha] = useState(false);
  const [filtro, filtrar] = useState(1),
    [campo, agrupar] = useState(0),
    [limite, mostrar] = useState(5);
  const [dias, definir] = useState(15),
    [tela, abrir] = useState<null | "vendas" | "lista" | "perfil" | Linha>(null);
  const [baixando, baixar] = useState(false);
  const [desatualizado, avisar] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    let lendo = false, ultima = 0;
    async function carregar(inicial = false) {
      if (lendo || ctrl.signal.aborted) return;
      lendo = true;
      try {
        const resposta = await consultar(filial, range, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setRes(resposta);
          avisar(false);
          falha(false);
        }
      } catch {
        if (!ctrl.signal.aborted) inicial ? falha(true) : avisar(true);
      } finally {
        ultima = Date.now();
        lendo = false;
      }
    }
    void carregar(true);
    const conferir = () => {
      const agora = Date.now();
      if (!document.hidden && agora >= +range.from && agora <= +range.to && agora-ultima >= 60000) void carregar();
    };
    const timer = window.setInterval(conferir,15000);
    document.addEventListener("visibilitychange",conferir);
    return () => {
      ctrl.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",conferir);
    };
  }, [filial, range]);
  if (erro)
    return (
      <section role="alert">
        Não foi possível conferir todos os dados.{" "}
        <button className="jr-link" onClick={atualizar}>
          Tentar de novo
        </button>
      </section>
    );
  if (!res) return <section role="status">Conferindo vendas e estoque…</section>;
  const { mix, total, horas, ranking, agora, semFicha, semItens, semSaldo } = res;
  const periodo =
    data(range.from) === data(range.to) ? data(range.from) : data(range.from) + " a " + data(range.to);
  const filialTxt = nomeFilial || (filial === "all" ? "Todas as filiais" : "Filial " + filial);
  const visiveis = ranking.filter(
    (l) => !filtro || l.grupo === (filtro === 1 ? "armacoes" : "acessorios"),
  );
  const lista = recomprar(res.todos, dias);
  const zerados=lista.filter(l=>l.saldo===0).length;
  const baixo=lista.filter(l=>l.saldo!==0&&l.duracao<7).length;
  const unRepor=lista.reduce((s,l)=>s+l.repor,0);
  const unidades=mix.armacoes.un+mix.acessorios.un+mix.outros.un;
  const fatiaA=total?100*mix.armacoes.valor/total:0;
  const fatiaB=total?100*(mix.armacoes.valor+mix.acessorios.valor)/total:0;
  const distribuicao = perfil(ranking, campo);
  const detalhe = (l: Linha) => {
    const loja = l.filial === "1" ? "São Luís" : l.filial === "2" ? "Teresina" : "Filial "+l.filial;
    return l.cor + (filial === "all" ? " · " + loja : "");
  };
  const grafico = (nome: string, n: number, base: number, valor: string) => (
    <div className="jr-bar" key={nome}>
      <div className="jr-row">
        <span>{nome}</span>
        <b>{valor}</b>
      </div>
      <div>
        <i style={{ width: (base ? (100 * n) / base : 0) + "%" }} />
      </div>
    </div>
  );
  async function excel(compra: boolean) {
    if (!exportar || baixando) return;
    baixar(true);
    try {
      const linhas = compra
        ? lista.map((l) => ({
            Filial: l.filial,
            Modelo: l.nome,
            Cor: l.cor,
            "Unidades em 30 dias": l.un30,
            "Pedidos em 30 dias": l.pedidos30,
            Saldo: l.saldo,
            "Dias restantes": l.duracao,
            "Cobertura desejada": dias,
            Repor: l.repor,
            Posição: format(agora, "dd/MM/yyyy HH:mm"),
          }))
        : visiveis.map((l) => ({
            Filial: l.filial,
            Período: periodo,
            Modelo: l.nome,
            Cor: l.cor,
            Unidades: l.un,
            Pedidos: l.pedidos,
            total: l.valor / 100,
            Saldo: l.saldo ?? "Não informado",
            Posição: format(agora, "dd/MM/yyyy HH:mm"),
          }));
      const titulo = compra ? "Recompra" : "Mais vendidos";
      await exportToExcel(
        linhas,
        titulo + "-" + filial + "-" + format(agora, "yyyyMMdd") + ".xlsx",
        titulo,
      );
    } catch {
      toast.error("Não foi possível gerar a planilha. Tente novamente.");
    } finally {
      baixar(false);
    }
  }
  const compra = (l: (typeof lista)[number]) => (
    <button type="button" key={l.key} className="jr-item" onClick={()=>abrir(l)}>
      <Foto linha={l} />
      <div>
        <b>{l.nome}</b>
        <small>{detalhe(l)}</small>
        <small>
          {l.un30} un. em {pedidos(l.pedidos30)} · Saldo {l.saldo}
        </small>
        {l.pedidos30 === 1 && <small className="jr-aviso">Saída em um único pedido</small>}
      </div>
      <div>
        <b className="jr-aviso">Repor {l.repor}</b>
        <small>
          {l.saldo === 0 ? "Esgotado" : l.duracao === 0 ? "Menos de 1 dia" : l.duracao + " dia(s)"}
        </small>
      </div>
    </button>
  );
  const barras = distribuicao.map(([k, n]) =>
    grafico(k, n, mix.armacoes.un, n + " · " + percentual(n, mix.armacoes.un)),
  );
  const parcial = semItens > 0 || semFicha > 0;
  return (
    <>
      <div className="jr-row jr-meta">
        <small>
          {periodo} · {format(agora, "HH:mm")}
        </small>
        <button className="jr-link" onClick={atualizar}>
          <RefreshCw size={16} />
          Atualizar
        </button>
      </div>
      {desatualizado && <div role="alert" className="jr-alerta">Falha ao atualizar. Exibindo a última consulta.</div>}
      {(parcial || semSaldo > 0) && (
        <div role="status" className="jr-alerta jr-conferencia">
          {parcial && (
            <p>
              Detalhamento incompleto. Vendas sem itens ativos ({semItens}) e peças sem ficha ({semFicha}
              ) nos períodos consultados. Confira os registros antes de comprar.
            </p>
          )}
          {semSaldo > 0 && (
            <p>
              Sem saldo informado em {semSaldo} ficha(s) com saída. Essas fichas ficaram fora da
              recompra.
            </p>
          )}
        </div>
      )}
      <div className="jr-grid">
        <section className="jr-hero">
          <div className="jr-row jr-vendido">
            <h2><TrendingUp/>Total vendido</h2>
            <button className="jr-link" onClick={()=>abrir("vendas")}>Ver resumo <ChevronRight size={15}/></button>
          </div>
          <strong className="jr-total">{real(total)}</strong>
          <small>{filialTxt}</small>
          <GraficoVendas mudarMes={mudarMes} res={res} range={range} filial={filial} preset={preset} comparar={comparar}/>
          <div className="jr-indicadores">
            <div><small>Vendas</small><b>{res.pedidos}</b></div>
            <div><small>Peças</small><b>{unidades}</b></div>
            <div><small>Ticket médio</small><b>{res.pedidos?real(res.ticket):"—"}</b></div>
          </div>
        </section>
        <section className={"jr-compra"+(lista.length?"":" jr-ok")}>
          <div className="jr-row">
            <span className="jr-sinal">{lista.length?<AlertTriangle size={20}/>:<CheckCircle2 size={20}/>}</span>
            <div>
              <h2>{lista.length?"Reposição sugerida":"Sem reposição sugerida"}</h2>
              <small>{lista.length?unRepor+" un. em "+lista.length+(lista.length===1?" item":" itens")+" · "+dias+" dias":"Cobertura de "+dias+" dias"}</small>
            </div>
            <button onClick={()=>abrir("lista")}>Ver lista</button>
          </div>
          {lista.length>0 && <div className="jr-urgente">
            <b>{zerados===1?"1 esgotado":zerados+" esgotados"}</b>
            <span>{baixo} com menos de 7 dias de estoque</span>
          </div>}
          <div className="jr-mini">{lista.slice(0, 2).map(compra)}</div>
        </section>
        <section className="jr-mix">
          <h2><ChartPie/>Composição das vendas</h2>
          <small>Participação no faturamento</small>
          <div className="jr-composicao">
            <div className="jr-anel" aria-hidden="true" style={{background:total?
              'conic-gradient(#619aff '+fatiaA+'%, #3bd5b1 '+fatiaA+'% '+fatiaB+'%, #ffbc65 '+fatiaB+'%)':"var(--linha)"}}>
              <div><b>{unidades}</b><small>peças</small></div>
            </div>
            <div className="jr-legenda">
              {([["Armações",mix.armacoes],["Acessórios",mix.acessorios],["Outros",mix.outros]] as const).map(([nome,g],i)=>
                (i<2||g.un||g.valor)?<div key={nome}>
                  <div className="jr-row"><span><i/>{nome}</span><b>{percentual(g.valor,total)}</b></div>
                  <small>{g.un} un. · {real(g.valor)}</small>
                </div>:null)}
            </div>
          </div>
        </section>
        <section className="jr-list">
          <div className="jr-row">
            <h2><Trophy/>Mais vendidos</h2>
            {exportar && visiveis.length > 0 && (
              <button className="jr-link" disabled={baixando} onClick={() => excel(false)}>
                <Download size={16} />
                Excel
              </button>
            )}
          </div>
          <div className="jr-filtros">
            {grupos.map((g, i) => (
              <button
                key={g}
                aria-pressed={i === filtro}
                onClick={() => {
                  filtrar(i);
                  mostrar(5);
                }}
              >
                {g}
              </button>
            ))}
          </div>
          {!visiveis.length && <small>Sem itens nesse filtro e período.</small>}
          {visiveis.slice(0, limite).map((l, i) => (
            <button className="jr-item" key={l.key} onClick={() => abrir(l)}>
              <small className="jr-pos">{i + 1}</small>
              <Foto linha={l} />
              <div>
                <b>{l.nome}</b>
                <small>{detalhe(l)} · {real(l.valor)}</small>
              </div>
              <div>
                <b>{l.un} un.</b>
                <small
                  className={l.saldo === null || !l.saldo || l.saldo * 30 < l.un30 * 7 ? "jr-aviso" : ""}
                >
                  {estoque(l)}
                </small>
              </div>
            </button>
          ))}
          {visiveis.length > 5 && (
            <button
              className="jr-link jr-centro"
              onClick={() => mostrar(limite >= visiveis.length ? 5 : limite + 20)}
            >
              {limite >= visiveis.length ? "Mostrar menos" : "Ver mais itens"}
            </button>
          )}
        </section>
        <section className="jr-perfil">
          <div className="jr-row">
            <h2><Glasses/>Armações</h2>
            <Seletor titulo="Agrupar armações por" opcoes={perfis} valor={campo} mudar={agrupar} />
          </div>
          <small>Participação nas unidades vendidas</small>
          {barras.length ? barras.slice(0, 5) : <p>Sem armações identificadas.</p>}
          {barras.length > 5 && (
            <button className="jr-link jr-centro" onClick={() => abrir("perfil")}>
              Ver distribuição completa
            </button>
          )}
        </section>
      </div>
      <Dialog
        open={!!tela}
        onOpenChange={(v) => {
          if (!v) abrir(null);
        }}
      >
        <DialogContent className="jr jr-modal max-h-[85dvh] w-[94vw] overflow-y-auto rounded-xl">
          <DialogTitle className="pr-6">
            {tela === "vendas"
              ? "Resumo das vendas"
              : tela === "lista"
                ? "Sugestão de recompra"
                : tela === "perfil"
                  ? "Armações por " + perfis[campo].toLowerCase()
                  : tela?.nome}
          </DialogTitle>
          <DialogDescription>
            {filialTxt} · {tela === "lista" ? "Posição em " + data(agora) : periodo}
          </DialogDescription>
          {tela === "vendas" && (
            <div>
              <h3>Por pagamento</h3>
              {res.meios.map(([nome, n]) => grafico(nome, n, total, real(n)))}
              <h3>Por horário</h3>
              {horas.map((n, i) =>
                n > 0 ? grafico(i + "h às " + (i + 1) + "h", n, total, real(n)) : null,
              )}
              <small>
                Vendas concluídas, sem cancelamentos ou remessas em consignação. Pagamentos mistos
                aparecem juntos conforme o PDV. A divisão por produto distribui eventuais diferenças,
                como juros, proporcionalmente ao valor de cada item.
              </small>
            </div>
          )}
          {tela === "lista" && (
            <div>
              <div className="jr-row">
                Cobertura{" "}
                <Seletor
                  titulo="Dias de cobertura"
                  valor={[7, 15, 30].indexOf(dias)}
                  opcoes={["7 dias", "15 dias", "30 dias"]}
                  mudar={(i) => definir([7, 15, 30][i])}
                />
              </div>
              <p>
                Média diária dos últimos 30 dias, incluindo hoje, multiplicada pelos dias de cobertura.
                Arredondamos para cima e descontamos o estoque da filial.
              </p>
              <h3>{lista.reduce((s, l) => s + l.repor, 0)} unidades sugeridas</h3>
              {parcial && <p className="jr-aviso">Há registros incompletos. Revise antes de comprar.</p>}
              {semSaldo > 0 && (
                <p className="jr-aviso">
                  {semSaldo} ficha(s) sem saldo informado ficaram fora da lista.
                </p>
              )}
              {lista.map(compra)}
              <p>
                Confira compras em trânsito e a possibilidade de transferir entre filiais. Esta lista não
                gera pedidos.
              </p>
              {exportar && lista.length > 0 && (
                <button disabled={baixando} className="jr-link" onClick={() => excel(true)}>
                  <Download size={18} />
                  Baixar lista em Excel
                </button>
              )}
            </div>
          )}
          {tela === "perfil" && <div>{barras}</div>}
          {tela && typeof tela === "object" && (
            <div>
              <Foto linha={tela} grande />
              <p>{detalhe(tela)}</p>
              <div className="jr-item">
                <span>
                  {tela.un} un. em {pedidos(tela.pedidos)}
                </span>
                <b>{real(tela.valor)}</b>
              </div>
              <div className="jr-item">
                <span>Últimos 30 dias</span>
                <b>
                  {tela.un30} un. em {pedidos(tela.pedidos30)}
                </b>
              </div>
              <div className="jr-item">
                <span>Hoje</span>
                <b>{estoque(tela)}</b>
              </div>
              <button className="jr-link" onClick={() => abrir("lista")}>
                Conferir recompra
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
