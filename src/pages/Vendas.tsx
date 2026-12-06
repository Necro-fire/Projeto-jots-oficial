import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { FileText, Search, Banknote, CreditCard, QrCode, Ban, Receipt, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFilial } from "@/contexts/FilialContext";
import { FilialSelector } from "@/components/FilialSelector";
import { DateRangeFilter, useDateRangeFilter, filterByDateRange } from "@/components/DateRangeFilter";
import { VendaDetailDialog } from "@/components/VendaDetailDialog";
import { CupomFiscalDialog } from "@/components/CupomFiscalDialog";
import { useVendas, useClients, historyDaysFor, type DbVenda } from "@/hooks/useSupabaseData";
import { useNotasFiscais } from "@/hooks/useNotasFiscais";
import { useVendaPagamentos } from "@/hooks/useVendaPagamentos";
import { useAuth } from "@/contexts/AuthContext";
import { definirStatusBoletoVenda } from "@/hooks/useBoletoAlertas";
import { toast } from "sonner";
import { distributeAmountInCents, parsePaymentDisplay, parseSplitPaymentDisplay, formatCurrency } from "@/lib/paymentUtils";
import { buildCupomFromVendaId } from "@/lib/cupomFiscalUtils";
import type { CupomFiscalData } from "@/components/CupomFiscal";

/** Minúsculas e sem acento, para a busca ignorar "José" x "jose". */
function normalizeText(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

function getPaymentIcon(method: string) {
  const key = method.toLowerCase();
  if (key.includes("pix")) return <QrCode className="h-3.5 w-3.5" />;
  if (key.includes("boleto")) return <FileText className="h-3.5 w-3.5" />;
  if (key.includes("cart") || key.includes("debit") || key.includes("credit") || key.includes("débito") || key.includes("crédito")) return <CreditCard className="h-3.5 w-3.5" />;
  return <Banknote className="h-3.5 w-3.5" />;
}

function formatInstallmentValues(values: number[]): string {
  return values.map((value, index) => `${index + 1}/${values.length}: ${formatCurrency(value)}`).join(" · ");
}

function formatStoredInstallments(values: { number: number; amount: number }[]): string {
  return [...values]
    .sort((a, b) => a.number - b.number)
    .map((installment) => `Parcela ${installment.number}: ${formatCurrency(installment.amount)}`)
    .join(" · ");
}

export default function Vendas() {
  const { preset, range, onChange } = useDateRangeFilter();
  // Janela padrão de 90 dias; períodos mais antigos são buscados sob demanda pelo filtro de data.
  const { data: sales } = useVendas({ sinceDays: historyDaysFor(range.from) });
  const { data: notasFiscais } = useNotasFiscais();
  
  // Set of venda IDs that have NF-e linked
  const vendasComNF = useMemo(() => {
    return new Set(
      notasFiscais
        .filter(nf => nf.venda_id && nf.status !== "cancelada")
        .map(nf => nf.venda_id)
    );
  }, [notasFiscais]);

  // Só as vendas do período filtrado precisam de formas de pagamento; busca só as novas/alteradas.
  const rangeSales = useMemo(() => filterByDateRange(sales, range), [sales, range]);
  const rangeVendas = useMemo(
    () => rangeSales.map((s) => ({ id: s.id, status: s.status })),
    [rangeSales],
  );
  const { splitsByVenda, boletoMetaByVenda, boletoInstallmentsByVenda } = useVendaPagamentos(rangeVendas);
  // O sino de notificações abre esta tela já buscando a venda do boleto (?busca=...).
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("busca") ?? "");
  const { isAdmin } = useAuth();
  const [statusFilter, setStatusFilter] = useState("all");
  const [boletoFilter, setBoletoFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState<string | null>(null);
  const [selectedVenda, setSelectedVenda] = useState<DbVenda | null>(null);
  const [cupomData, setCupomData] = useState<CupomFiscalData | null>(null);
  const [showCupom, setShowCupom] = useState(false);

  const handlePrintCupom = async (vendaId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const data = await buildCupomFromVendaId(vendaId);
      setCupomData(data);
      setShowCupom(true);
    } catch (err) {
      toast.error("Erro ao gerar cupom fiscal");
    }
  };

  // Vendas que contêm uma peça cujo código bate com a busca. Os itens não ficam carregados
  // na tela: consulta o banco (com debounce) só quando há texto a pesquisar.
  const [vendaIdsPorPeca, setVendaIdsPorPeca] = useState<Set<string>>(new Set());
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) {
      setVendaIdsPorPeca(new Set());
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      // Escapa curingas do LIKE para o texto ser buscado literalmente.
      const safe = term.replace(/[\\%_]/g, (c) => `\\${c}`);
      const ids = new Set<string>();
      for (let page = 0; page < 20; page++) {
        const { data, error } = await (supabase as any)
          .from("venda_items")
          .select("venda_id")
          .ilike("product_code", `%${safe}%`)
          .range(page * 1000, page * 1000 + 999);
        if (cancelled) return;
        if (error || !data) break;
        for (const row of data) ids.add(row.venda_id);
        if (data.length < 1000) break;
      }
      if (!cancelled) setVendaIdsPorPeca(ids);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // A venda guarda só o nome da loja; a busca também olha o cadastro do cliente
  // (responsável, nome fantasia, CPF/CNPJ) pelo client_id.
  const { data: clientes } = useClients();
  const clientesPorId = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes]);

  const filtered = useMemo(() => {
    let result = [...rangeSales];
    if (search.trim()) {
      const q = normalizeText(search);
      const qDigits = search.replace(/\D/g, "");
      result = result.filter((s) => {
        if (
          normalizeText(s.sale_code || "").includes(q) ||
          String(s.number).includes(q) ||
          normalizeText(s.client_name || "").includes(q) ||
          vendaIdsPorPeca.has(s.id)
        ) return true;
        const c = s.client_id ? clientesPorId.get(s.client_id) : undefined;
        if (!c) return false;
        return (
          normalizeText(c.store_name || "").includes(q) ||
          normalizeText(c.responsible_name || "").includes(q) ||
          normalizeText(c.nome_fantasia || "").includes(q) ||
          (qDigits.length >= 3 &&
            ((c.cnpj || "").replace(/\D/g, "").includes(qDigits) || (c.cpf || "").replace(/\D/g, "").includes(qDigits)))
        );
      });
    }
    if (statusFilter !== "all") {
      result = result.filter(s => s.status === statusFilter);
    }
    if (boletoFilter !== "all") {
      result = result.filter(s => s.status !== "cancelada" && (s as any).status_boleto === boletoFilter);
    }
    if (paymentFilter) {
      result = result.filter(s => s.payment_method.toLowerCase().includes(paymentFilter));
    }
    return result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [rangeSales, search, vendaIdsPorPeca, clientesPorId, statusFilter, boletoFilter, paymentFilter]);

  const totalRevenue = filtered.reduce((acc, s) => acc + Number(s.total), 0);

  const { filiais } = useFilial();
  const getFilialName = (filialId: string) => filiais.find((f) => f.id === filialId)?.name || filialId;

  const handleBoletoStatusChange = async (vendaId: string, newStatus: string) => {
    try {
      await definirStatusBoletoVenda(vendaId, newStatus);
      toast.success(`Status do boleto alterado para ${newStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar status do boleto");
    }
  };

  const hasBoletos = sales.some(s => s.status !== "cancelada" && (s as any).status_boleto && (s as any).status_boleto !== "");

  return (
    <div>
      <FilialSelector />
      <div className="p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-title font-semibold tracking-tighter">Vendas</h1>
            <p className="text-ui text-muted-foreground">
              {filtered.length} venda{filtered.length !== 1 ? "s" : ""} · R$ {totalRevenue.toFixed(2)}
            </p>
          </div>
          <DateRangeFilter preset={preset} range={range} onChange={onChange} />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por venda, cliente ou código da peça..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[140px]">
              <SelectValue placeholder="Status..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="concluida">Concluída</SelectItem>
              <SelectItem value="cancelada">Cancelada</SelectItem>
            </SelectContent>
          </Select>
          {hasBoletos && (
            <Select value={boletoFilter} onValueChange={setBoletoFilter}>
              <SelectTrigger className="h-9 w-[160px]">
                <SelectValue placeholder="Status boleto..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos boletos</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="gerado">Gerado</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Dinheiro", key: "dinheiro" },
            { label: "Pix", key: "pix" },
            { label: "Cartão de Crédito", key: "cartão de crédito" },
            { label: "Cartão de Débito", key: "cartão de débito" },
            { label: "Boleto", key: "boleto" },
          ].map(({ label, key }) => {
            const methodSales = rangeSales.filter((s) => s.payment_method.toLowerCase().includes(key));
            const methodTotal = methodSales.reduce((acc, s) => acc + Number(s.total), 0);
            const isActive = paymentFilter === key;
            return (
              <Card
                key={key}
                onClick={() => setPaymentFilter(isActive ? null : key)}
                className={`border-border/50 cursor-pointer transition-all hover:border-primary/50 ${isActive ? "ring-2 ring-primary border-primary" : ""}`}
              >
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    {getPaymentIcon(key)}
                    <span className="text-xs">{label}</span>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">R$ {methodTotal.toFixed(2)}</p>
                  <p className="text-[11px] text-muted-foreground">{methodSales.length} venda{methodSales.length !== 1 ? "s" : ""}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Sales list */}
        {filtered.length > 0 ? (
          <div className="space-y-1">
            {filtered.map((sale) => {
              const createdAt = new Date(sale.created_at);
              const isRecent = Date.now() - createdAt.getTime() < 24 * 60 * 60 * 1000;
              const isCancelled = sale.status === "cancelada";
              const statusBoleto = (sale as any).status_boleto || "";
              const isBoleto = statusBoleto !== "";

              return (
                <div
                  key={sale.id}
                  onClick={() => setSelectedVenda(sale)}
                  className={`flex items-center justify-between py-3 px-4 rounded-md hover:bg-secondary/50 transition-colors cursor-pointer ${
                    isCancelled ? "opacity-60 border-l-2 border-l-destructive" : isRecent ? "border-l-2 border-l-primary" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`h-9 w-9 rounded-md flex items-center justify-center ${isCancelled ? "bg-destructive/10" : "bg-primary/10"}`}>
                      {isCancelled ? <Ban className="h-4 w-4 text-destructive" /> : <FileText className="h-4 w-4 text-primary" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className={`text-ui font-medium ${isCancelled ? "line-through" : ""}`}>{sale.sale_code || `#${sale.number}`}</p>
                        {isCancelled && <Badge variant="destructive" className="text-[10px] h-4 px-1.5">Cancelada</Badge>}
                        {!isCancelled && isRecent && <Badge className="text-[10px] h-4 px-1.5">Nova</Badge>}
                        {!isCancelled && vendasComNF.has(sale.id) && (
                          <Badge variant="outline" className="text-[10px] h-4 px-1.5 border-primary/50 text-primary">
                            <Receipt className="h-2.5 w-2.5 mr-0.5" />
                            NF-e
                          </Badge>
                        )}
                        {isBoleto && !isCancelled && (
                          isAdmin ? (
                            <Select
                              value={statusBoleto}
                              onValueChange={(v) => {
                                handleBoletoStatusChange(sale.id, v);
                              }}
                            >
                              <SelectTrigger
                                className="h-5 text-[10px] px-2 w-auto min-w-0 border-none"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Badge
                                  variant={statusBoleto === "gerado" ? "default" : "secondary"}
                                  className="text-[10px] h-4 px-1.5"
                                >
                                  {statusBoleto === "gerado" ? "Gerado" : "Pendente"}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent onClick={(e) => e.stopPropagation()}>
                                <SelectItem value="pendente">Pendente</SelectItem>
                                <SelectItem value="gerado">Gerado</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge
                              variant={statusBoleto === "gerado" ? "default" : "secondary"}
                              className="text-[10px] h-4 px-1.5"
                            >
                              Boleto {statusBoleto === "gerado" ? "gerado" : "pendente"}
                            </Badge>
                          )
                        )}
                      </div>
                      <p className="text-caption text-muted-foreground">{sale.client_name || (sale.client_id && clientesPorId.get(sale.client_id)?.store_name) || "Cliente avulso"}</p>
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-2">
                    {!isCancelled && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Imprimir Cupom Fiscal"
                        onClick={(e) => handlePrintCupom(sale.id, e)}
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                    )}
                    <Badge variant="outline" className="text-caption">{getFilialName(sale.filial_id)}</Badge>
                    <div className="flex flex-col items-end gap-0.5">
                      {(() => {
                        const splits = splitsByVenda[sale.id];
                        const hasSplits = splits && splits.length > 1;

                        if (hasSplits && !isCancelled) {
                          const boletoMeta = boletoMetaByVenda[sale.id];
                          return (
                            <div className="flex flex-col items-end">
                              {splits.map((s, idx) => {
                                const info = parseSplitPaymentDisplay(s.method, 0, sale.payment_method, boletoMeta);
                                const boletoInstallments = s.method.toLowerCase().includes("boleto")
                                  ? boletoInstallmentsByVenda[sale.id]
                                  : undefined;
                                const installmentValues = info.installments
                                  ? distributeAmountInCents(s.amount, info.installments)
                                  : [];
                                return (
                                  <div key={idx} className="flex flex-col items-end text-caption">
                                    <div className="flex items-center gap-1.5">
                                      {getPaymentIcon(s.method)}
                                      <span className="text-muted-foreground">{s.method}:</span>
                                      <span className="text-primary font-medium">{formatCurrency(s.amount)}</span>
                                    </div>
                                    {boletoInstallments?.length ? (
                                      <span className="text-muted-foreground">{formatStoredInstallments(boletoInstallments)}</span>
                                    ) : info.installments && info.installments > 1 ? (
                                      <span className="text-muted-foreground">{formatInstallmentValues(installmentValues)}</span>
                                    ) : null}
                                  </div>
                                );
                              })}
                              <div className="flex items-center gap-1.5 text-caption font-medium text-primary">
                                <span>Total da venda:</span>
                                <span>{formatCurrency(Number(sale.total))}</span>
                              </div>
                            </div>
                          );
                        }

                        // Single payment
                        const info = parsePaymentDisplay(sale.payment_method, 0, boletoMetaByVenda[sale.id]);
                        const boletoInstallments = boletoInstallmentsByVenda[sale.id];
                        const installmentValues = info.installments
                          ? distributeAmountInCents(Number(sale.total), info.installments)
                          : [];
                        return (
                          <div className="flex flex-col items-end text-caption">
                            <div className="flex items-center gap-1.5">
                              {getPaymentIcon(sale.payment_method)}
                              <span className="text-muted-foreground hidden sm:inline">{sale.payment_method}:</span>
                              <span className={`font-medium ${isCancelled ? "line-through text-muted-foreground" : "text-primary"}`}>
                                {formatCurrency(Number(sale.total))}
                              </span>
                            </div>
                            {!isCancelled && (boletoInstallments?.length || (info.installments && info.installments > 1)) && (
                              <span className="text-muted-foreground">
                                {boletoInstallments?.length
                                  ? formatStoredInstallments(boletoInstallments)
                                  : formatInstallmentValues(installmentValues)}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      <p className="text-caption text-muted-foreground">
                        {format(createdAt, "dd/MM/yy HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <FileText className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-ui font-medium">Nenhuma venda encontrada</p>
            <p className="text-caption mt-1">Ajuste os filtros ou realize vendas pelo PDV</p>
          </div>
        )}
      </div>

      <VendaDetailDialog
        venda={selectedVenda}
        open={!!selectedVenda}
        onOpenChange={(open) => { if (!open) setSelectedVenda(null); }}
      />

      <CupomFiscalDialog
        open={showCupom}
        onOpenChange={setShowCupom}
        data={cupomData}
      />
    </div>
  );
}
