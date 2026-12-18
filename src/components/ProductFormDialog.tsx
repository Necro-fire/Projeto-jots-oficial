import { filaNova, cadastroFiliais } from "@/lib/piloto";
import { medidasParafuso, referenciaAcessorio } from "@/lib/etiquetaAcessorio";
import { imprimir } from "@/lib/etiquetaJ";
import { descricaoVariacao, lerVariacao } from "@/lib/variacaoAcessorio";
import CameraJ from "@/CameraJ";
import { fotoLocal } from "@/lib/cadastroFoto";
import { LenteSolar, DadosLenteClip } from "./CamposLente";
import { idadePelaLente, limiteLentes, camposDaLente, lerLentesClip, lenteVazia, type LenteExtra } from "@/lib/especificacaoFoto";
import { useCustosLinha } from "@/hooks/useCustosLinha";
import { linhaPeloVarejo, faixas, venda } from "@/lib/precosJ";
import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useFilial } from "@/contexts/FilialContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImagePlus, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { NumericStepper } from "@/components/ui/numeric-stepper";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import type { DbProduct } from "@/hooks/useSupabaseData";
import { AvisoArmacaoExistente, type SituacaoArmacao } from "@/components/AvisoArmacaoExistente";
import { useArmacaoExistente, type OrigemConfirmacao, type PedidoArmacao } from "@/hooks/useArmacaoExistente";
import { normalizarChaveArmacao, type ArmacaoCadastrada } from "@/lib/armacaoExistente";

import { generateProductHash } from "@/lib/productHash";
import { normalizeProductModelName, resolveProductModelName } from "@/lib/productModel";
import { shouldHaveFooter, renderImageWithFooter, renderImageWithoutFooter } from "@/lib/productImageFooter";
import {
  CLASSIFICACOES, CLASSIFICACOES_OPCOES, CLASSIFICACAO_PERSONALIZADO, CATEGORIAS_IDADE, GENEROS, ESTILOS, TODAS_CORES, CORES_SOLIDAS,
  MATERIAIS_ARO, MATERIAIS_HASTE,
  MEDIDAS_LENTE, MEDIDAS_PONTE, MEDIDAS_HASTE as MEDIDAS_HASTE_RANGE,
  TIPOS_HASTE, PONTES_ARMACAO, PONTE_PADRAO, CLASSIFICACOES_PRODUTO, NCM_POR_MATERIAL, type ClassificacaoProduto,
} from "@/data/productConstants";
import {
  ACESSORIOS_CATEGORIAS, getTiposByCategoria, getVariacoesByTipo,
  getCoresByVariacao, getMateriaisByCategoria, getTiposVendaByCategoria, hasMaterial,
  hasVariacoesDuplas, getVariacoesDuplas, isPersonalizavel, isLenteCategory,
  LENTES_SOLAR_TIPOS, LENTES_SOLAR_CORES, LENTES_BASES, LENTES_BLOCOS_BASES,
  LENTES_INDICES, LENTES_TRATAMENTOS,
} from "@/data/accessoryConstants";
import { Checkbox } from "@/components/ui/checkbox";
import { MultiColorSelect, parseCores, joinCores } from "@/components/ui/multi-color-select";

interface ProductFormDialogProps {
  /** Reutiliza internamente a ficha completa de acessório da filial já escolhida. */
  fotoAcessorio?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: DbProduct | null;
  /** Pré-define a filial (usado pelo fluxo de compra: filial do fornecedor ou "all" para global). */
  presetFilialId?: string;
  /** Pré-define a quantidade inicial (estoque inicial após a compra). */
  presetQuantidade?: number;
  /** Pré-define o custo unitário. */
  presetCusto?: number;
  /** Pré-define o nome/modelo do produto. */
  presetName?: string;
  /** Filial onde a compra foi registrada: no fluxo de compra, só ela conta para achar armação já cadastrada. */
  filialDaCompra?: string;
  /** Callback após salvar com sucesso: IDs criados (1 ou 3 quando filial=all) ou o ID da armação já cadastrada. */
  onSaved?: (produtoIds: string[]) => void;
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  presetFilialId,
  presetQuantidade,
  presetCusto,
  presetName,
  filialDaCompra,
  fotoAcessorio=false,
  onSaved,
}: ProductFormDialogProps) {
  const { selectedFilial: contexto, filiais } = useFilial();
  const selectedFilial = fotoAcessorio && contexto==="all" && presetFilialId ? presetFilialId : contexto;
  const [cameraAcessorio, abrirCamera] = useState(false);
  const salvandoFoto=useRef(false);
  const [importandoFoto, importarFoto]=useState(false);
  const filialLocked = selectedFilial !== "all";
  const [classificacaoProduto, setClassificacaoProduto] = useState<ClassificacaoProduto | "">(fotoAcessorio?"Acessório":"");
  const isAcessorio = classificacaoProduto === "Acessório";

  // Clip-on state
  const [cliponLentes, setCliponLentes] = useState<LenteExtra[]>([]);
  const [referencia, setReferencia] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState<number>(0);
  const [custo, setCusto] = useState<number>(0);
  const { hasPermission } = useAuth();
  const canViewCost = hasPermission('produtos', 'view_cost');
  const [detail, setDetail] = useState("");
  const [filial, setFilial] = useState("");
  const [quantidade, setQuantidade] = useState("0");
  
  const [destinoFoto, destinoAcessorio] = useState<"nenhum"|"aqui"|"pc">("nenhum");
  const [copiasFoto, copiasAcessorio] = useState("1");
  const enviarPc=fotoAcessorio && destinoFoto==="pc" && filaNova(selectedFilial);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  

  // Frame-specific fields
  const [categoriaIdade, setCategoriaIdade] = useState("");
  const [genero, setGenero] = useState("");
  const [estilo, setEstilo] = useState("");
  const [coresArmacao, setCoresArmacao] = useState<string[]>([]);
  const [coresHaste, setCoresHaste] = useState<string[]>([]);
  const [materialAro, setMaterialAro] = useState("");
  const [materialHaste, setMaterialHaste] = useState("");
  const [lensSize, setLensSize] = useState("");
  const [bridgeSize, setBridgeSize] = useState("");
  const [templeSize, setTempleSize] = useState("");
  const [tipoLente, setTipoLente] = useState("");
  const [polarizado, setPolarizado] = useState("");
  const [tipoHaste, setTipoHaste] = useState("");
  const [ponteArmacao, setPonteArmacao] = useState<string>(PONTE_PADRAO);
  const [ncm, setNcm] = useState("");
  const [classificacao, setClassificacao] = useState("");
  const [classificacaoMode, setClassificacaoMode] = useState<"predefinida" | "personalizado">("predefinida");

  // Accessory fields (new hierarchical)
  const [subcategoriaAcessorio, setSubcategoriaAcessorio] = useState(""); // legacy compat
  const [categoriaAcessorio, setCategoriaAcessorio] = useState("");
  const [tipoAcessorio, setTipoAcessorio] = useState("");
  const [variacaoAcessorio, setVariacaoAcessorio] = useState("");
  const [coresAcessorioSel, setCoresAcessorioSel] = useState<string[]>([]);
  const [materialAcessorio, setMaterialAcessorio] = useState("");
  const [tipoVenda, setTipoVenda] = useState("");
  // Parafusos dual variations
  const [variacaoRosca, setVariacaoRosca] = useState("");
  const [variacaoComprimento, setVariacaoComprimento] = useState("");
  // Estojos personalizado
  const [isPersonalizado, setIsPersonalizado] = useState(false);
  const [acrescimoPersonalizado, setAcrescimoPersonalizado] = useState<number>(0);
  // Lentes CG
  const [lenteSolarTipo, setLenteSolarTipo] = useState("");
  const [lenteSolarCor, setLenteSolarCor] = useState("");
  const [lenteBase, setLenteBase] = useState("");
  const [lenteIndice, setLenteIndice] = useState("");
  const [lenteTratamentos, setLenteTratamentos] = useState<string[]>([]);
  const [lenteEsferico, setLenteEsferico] = useState("");
  const [lenteCilindrico, setLenteCilindrico] = useState("");
  const [lenteAdicao, setLenteAdicao] = useState("");
  const [lenteDiametro, setLenteDiametro] = useState("");

  // Armação que já existe no sistema, identificada por código da peça + classificação.
  const [situacao, setSituacao] = useState<SituacaoArmacao>({ tipo: "nova" });
  const [preparandoImagem, setPreparandoImagem] = useState(false);
  /** O que o usuário tinha digitado antes do primeiro preenchimento automático. */
  const antesDoPreenchimento = useRef<ReturnType<typeof capturarFormulario> | null>(null);
  /** Filial escolhida pelo próprio usuário; a preenchida automaticamente não restringe a próxima busca. */
  const filialDoUsuario = useRef("");
  /** Muda a cada novo preenchimento: descarta o que ainda estiver sendo preparado para o anterior. */
  const geracaoFormulario = useRef(0);

  const vinculado = situacao.tipo === "existente" ? situacao.produto : null;
  /** Produto que o botão Salvar altera: o aberto pelo lápis ou o identificado durante o cadastro. */
  const produtoAtual: DbProduct | null = product ?? vinculado;

  const isEditing = !!produtoAtual;
  const novaArmacao = !isEditing && !isAcessorio && !!classificacaoProduto &&
    (filial==="1" || filial==="2" || filial==="all" || !filial) && presetCusto===undefined && !filialDaCompra;
  const linha = novaArmacao ? linhaPeloVarejo(price) : undefined;
  const custos = useCustosLinha(open && !!linha && canViewCost);
  const custoSugerido = linha && custos?.[linha];
  const custoFinal = custo || custoSugerido || 0;
  const sugestaoIdade = !isEditing && !isAcessorio && !categoriaIdade ? idadePelaLente(lensSize) : undefined;
  const idadeFinal = categoriaIdade || sugestaoIdade || "";
  // A altura da lente saiu do cadastro. Produto antigo mantém o valor gravado (não muda o hash nem é zerado ao editar).
  const alturaLenteGravada = isEditing ? (Number(produtoAtual?.altura_lente) || 0) : 0;

  // Derived lists for cascading selects
  const tiposAcessorio = getTiposByCategoria(categoriaAcessorio);
  const variacoesAcessorio = getVariacoesByTipo(categoriaAcessorio, tipoAcessorio);
  const coresAcessorio = getCoresByVariacao(categoriaAcessorio, tipoAcessorio, variacaoAcessorio);
  const materiaisAcessorio = getMateriaisByCategoria(categoriaAcessorio);
  const tiposVendaAcessorio = getTiposVendaByCategoria(categoriaAcessorio);
  const showMaterial = hasMaterial(categoriaAcessorio);

  /** Preenche o formulário com um produto cadastrado (edição ou armação identificada). */
  const preencherFormulario = (product: DbProduct) => {
    const cat = product.category as ClassificacaoProduto;
    setClassificacaoProduto(product.is_acessorio ? "Acessório" : (["Receituário", "Solar", "Clip-on"].includes(cat) ? cat : ""));
    const lentes = cat === "Clip-on" ? lerLentesClip(product.tipo_lente) : [];
    setCliponLentes(lentes);
    setReferencia(product.referencia || "");
    setName(normalizeProductModelName(product.model));
    setPrice(Number(product.retail_price) || 0);
    setCusto(Number(product.custo) || 0);
    setDetail(product.description || "");
    setFilial(product.filial_id);
    setQuantidade(String(product.stock));
    setCategoriaIdade(product.categoria_idade || "");
    setGenero(product.genero || "");
    setEstilo(product.estilo || "");
    setCoresArmacao(parseCores(product.cor_armacao));
    setCoresHaste(parseCores(product.cor_haste));
    setMaterialAro(product.material_aro || "");
    setMaterialHaste(product.material_haste || "");
    setLensSize(product.lens_size ? String(product.lens_size) : "");
    setBridgeSize(product.bridge_size ? String(product.bridge_size) : "");
    setTempleSize(product.temple_size ? String(product.temple_size) : "");
    setTipoLente(cat === "Solar" ? product.tipo_lente || "" : "");
    setPolarizado(cat === "Solar" ? product.polarizado || "" : "");
    setTipoHaste(product.tipo_haste || "");
    setPonteArmacao(product.ponte_armacao || "");
    setSubcategoriaAcessorio(product.subcategoria_acessorio || "");
    setCategoriaAcessorio(product.categoria_acessorio || "");
    setTipoAcessorio(product.tipo_acessorio || "");
    const salva = product.variacao_acessorio || "";
    setVariacaoAcessorio(salva);
    const detalhes = lerVariacao(hasVariacoesDuplas(product.categoria_acessorio||"") || isLenteCategory(product.categoria_acessorio||"") ? salva : "");
    setVariacaoRosca(detalhes.variacaoRosca);
    setVariacaoComprimento(detalhes.variacaoComprimento);
    setLenteSolarTipo(detalhes.lenteSolarTipo);
    setLenteSolarCor(detalhes.lenteSolarCor);
    setLenteBase(detalhes.lenteBase);
    setLenteIndice(detalhes.lenteIndice);
    setLenteTratamentos(detalhes.lenteTratamentos);
    setLenteEsferico(detalhes.lenteEsferico);
    setLenteCilindrico(detalhes.lenteCilindrico);
    setLenteAdicao(detalhes.lenteAdicao);
    setLenteDiametro(detalhes.lenteDiametro);
    setCoresAcessorioSel(parseCores(product.cor_acessorio));
    setMaterialAcessorio(product.material_acessorio || "");
    setTipoVenda(product.tipo_venda || "");
    setIsPersonalizado(!!product.personalizado);
    setAcrescimoPersonalizado(Number(product.acrescimo_personalizado) || 0);
    setNcm(product.ncm || "");
    const cls = product.classificacao || "";
    setClassificacao(cls);
    setClassificacaoMode(cls && !(CLASSIFICACOES as readonly string[]).includes(cls) ? "personalizado" : "predefinida");
    setImagePreview(product.image_url || null);
    setDuplicateInfo(null);
  };

  // Consulta a armação já cadastrada. Só lê; a gravação continua no botão de salvar.
  const armacoes = useArmacaoExistente({
    onResultado: (lista, pedido) => aplicarResultado(lista, pedido),
    onErro: (erro) => toast.error("Não foi possível consultar a armação", {
      description: erro instanceof Error ? erro.message : undefined,
    }),
  });
  const reiniciarBusca = armacoes.reiniciar;

  const esquecerArmacao = () => {
    reiniciarBusca();
    geracaoFormulario.current += 1;
    antesDoPreenchimento.current = null;
    setSituacao({ tipo: "nova" });
    setPreparandoImagem(false);
  };

  useEffect(() => {
    esquecerArmacao();
    filialDoUsuario.current = presetFilialId ?? "";
    if (product) {
      preencherFormulario(product);
      if (filialLocked) setFilial(selectedFilial);
    } else {
      resetForm();
      // Aplicar presets vindos do fluxo de compra (novo produto)
      if (open) {
        if (presetFilialId) setFilial(fotoAcessorio ? selectedFilial : presetFilialId);
        if (typeof presetQuantidade === "number") setQuantidade(String(presetQuantidade));
        if (typeof presetCusto === "number") setCusto(presetCusto);
        if (presetName) setName(presetName);
      }
    }
  }, [product, open, selectedFilial, filialLocked, presetFilialId, presetQuantidade, presetCusto, presetName, fotoAcessorio]);

  const resetForm = () => {
    setClassificacaoProduto(fotoAcessorio?"Acessório":"");
    setCliponLentes([]);
    setReferencia("");
    setName("");
    setPrice(0);
    setCusto(0);
    setDetail("");
    setFilial(filialLocked ? selectedFilial : "");
    setQuantidade("0");
    
    setImageFile(null);
    setImagePreview(null);
    setCategoriaIdade("");
    setGenero("");
    setEstilo("");
    setCoresArmacao([]);
    setCoresHaste([]);
    setMaterialAro("");
    setMaterialHaste("");
    setLensSize("");
    setBridgeSize("");
    setTempleSize("");
    setTipoLente("");
    setPolarizado("");
    setTipoHaste("");
    setPonteArmacao(PONTE_PADRAO);
    setNcm("");
    setClassificacao("");
    setClassificacaoMode("predefinida");
    setSubcategoriaAcessorio("");
    setCategoriaAcessorio("");
    setTipoAcessorio("");
    setVariacaoAcessorio("");
    setCoresAcessorioSel([]);
    setMaterialAcessorio("");
    setTipoVenda("");
    setVariacaoRosca("");
    setVariacaoComprimento("");
    setIsPersonalizado(false);
    setAcrescimoPersonalizado(0);
    setLenteSolarTipo("");
    setLenteSolarCor("");
    setLenteBase("");
    setLenteIndice("");
    setLenteTratamentos([]);
    setLenteEsferico("");
    setLenteCilindrico("");
    setLenteAdicao("");
    setLenteDiametro("");
    setDuplicateInfo(null);
  };

  // Cópia de todos os campos, para desfazer o preenchimento automático se o usuário pedir.
  const capturarFormulario = () => ({
    classificacaoProduto,
    cliponLentes,
    referencia,
    name,
    price,
    custo,
    detail,
    filial,
    quantidade,
    imageFile,
    imagePreview,
    categoriaIdade,
    genero,
    estilo,
    coresArmacao,
    coresHaste,
    materialAro,
    materialHaste,
    lensSize,
    bridgeSize,
    templeSize,
    tipoLente,
    polarizado,
    tipoHaste,
    ponteArmacao,
    ncm,
    classificacao,
    classificacaoMode,
    subcategoriaAcessorio,
    categoriaAcessorio,
    tipoAcessorio,
    variacaoAcessorio,
    coresAcessorioSel,
    materialAcessorio,
    tipoVenda,
    variacaoRosca,
    variacaoComprimento,
    isPersonalizado,
    acrescimoPersonalizado,
    lenteSolarTipo,
    lenteSolarCor,
    lenteBase,
    lenteIndice,
    lenteTratamentos,
    lenteEsferico,
    lenteCilindrico,
    lenteAdicao,
    lenteDiametro,
  });

  const restaurarFormulario = (f: ReturnType<typeof capturarFormulario>) => {
    setClassificacaoProduto(f.classificacaoProduto);
    setCliponLentes(f.cliponLentes);
    setReferencia(f.referencia);
    setName(f.name);
    setPrice(f.price);
    setCusto(f.custo);
    setDetail(f.detail);
    setFilial(f.filial);
    setQuantidade(f.quantidade);
    setImageFile(f.imageFile);
    setImagePreview(f.imagePreview);
    setCategoriaIdade(f.categoriaIdade);
    setGenero(f.genero);
    setEstilo(f.estilo);
    setCoresArmacao(f.coresArmacao);
    setCoresHaste(f.coresHaste);
    setMaterialAro(f.materialAro);
    setMaterialHaste(f.materialHaste);
    setLensSize(f.lensSize);
    setBridgeSize(f.bridgeSize);
    setTempleSize(f.templeSize);
    setTipoLente(f.tipoLente);
    setPolarizado(f.polarizado);
    setTipoHaste(f.tipoHaste);
    setPonteArmacao(f.ponteArmacao);
    setNcm(f.ncm);
    setClassificacao(f.classificacao);
    setClassificacaoMode(f.classificacaoMode);
    setSubcategoriaAcessorio(f.subcategoriaAcessorio);
    setCategoriaAcessorio(f.categoriaAcessorio);
    setTipoAcessorio(f.tipoAcessorio);
    setVariacaoAcessorio(f.variacaoAcessorio);
    setCoresAcessorioSel(f.coresAcessorioSel);
    setMaterialAcessorio(f.materialAcessorio);
    setTipoVenda(f.tipoVenda);
    setVariacaoRosca(f.variacaoRosca);
    setVariacaoComprimento(f.variacaoComprimento);
    setIsPersonalizado(f.isPersonalizado);
    setAcrescimoPersonalizado(f.acrescimoPersonalizado);
    setLenteSolarTipo(f.lenteSolarTipo);
    setLenteSolarCor(f.lenteSolarCor);
    setLenteBase(f.lenteBase);
    setLenteIndice(f.lenteIndice);
    setLenteTratamentos(f.lenteTratamentos);
    setLenteEsferico(f.lenteEsferico);
    setLenteCilindrico(f.lenteCilindrico);
    setLenteAdicao(f.lenteAdicao);
    setLenteDiametro(f.lenteDiametro);
    setDuplicateInfo(null);
  };

  const filialDaBusca = () => filialDaCompra || (filialLocked ? selectedFilial : filialDoUsuario.current);
  /** Filial do formulário quando o cadastro volta a ser de um produto novo. */
  const filialDoCadastroNovo = () => (filialLocked && !presetFilialId ? selectedFilial : filialDoUsuario.current);

  /** A tela fica vermelha, recebe os dados da armação e passa a salvar nela. */
  const vincularArmacao = (armacao: ArmacaoCadastrada) => {
    if (!antesDoPreenchimento.current) antesDoPreenchimento.current = capturarFormulario();
    geracaoFormulario.current += 1;
    setPreparandoImagem(false);
    resetForm();
    preencherFormulario(armacao);
    // Registrar o item de uma compra não soma estoque: a quantidade comprada precisa entrar aqui.
    if (typeof presetQuantidade === "number") {
      setQuantidade(String((Number(armacao.stock) || 0) + presetQuantidade));
    }
    setSituacao({ tipo: "existente", produto: armacao });
  };

  /** Volta para a peça que já está na tela sem preencher de novo, o que apagaria as edições. */
  const retomarArmacao = (armacao: ArmacaoCadastrada) => {
    setFilial(armacao.filial_id);
    setSituacao({ tipo: "existente", produto: armacao });
  };

  /** Peça cujos dados estão na tela por preenchimento automático. */
  const armacaoNaTela = situacao.tipo === "existente" ? situacao.produto
    : situacao.tipo === "nova" ? null : situacao.anterior;

  const aplicarResultado = (lista: ArmacaoCadastrada[], pedido: PedidoArmacao) => {
    if (lista.length === 0) {
      // Há dados de outra peça na tela: quem decide se eles ficam é o usuário.
      setSituacao(armacaoNaTela ? { tipo: "pergunta", anterior: armacaoNaTela } : { tipo: "nova" });
      return;
    }
    if (pedido.filial === "all") {
      setSituacao({ tipo: "escolha", opcoes: lista, anterior: armacaoNaTela });
      return;
    }
    const mesma = lista.find((a) => a.id === armacaoNaTela?.id);
    if (mesma) retomarArmacao(armacaoNaTela!);
    else vincularArmacao(lista[0]); // com a filial vazia e várias encontradas, vale a primeira
  };

  const escolherFilialDaArmacao = (armacao: ArmacaoCadastrada) => {
    if (armacao.id === armacaoNaTela?.id) retomarArmacao(armacaoNaTela);
    else vincularArmacao(armacao);
  };

  const confirmarArmacao = (
    origem: OrigemConfirmacao,
    valores: { classificacao?: string; filial?: string } = {},
  ) => {
    if (!open || product || isAcessorio) return;
    void armacoes.confirmar({
      codigo: referencia,
      classificacao: valores.classificacao ?? classificacao,
      filial: valores.filial ?? filialDaBusca(),
    }, origem);
  };

  const confirmarArmacaoComEnter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!e.repeat) confirmarArmacao("enter");
  };

  /** "Manter os dados": os campos ficam, mas o cadastro volta a ser de um produto novo. */
  const manterDadosDaAnterior = async () => {
    if (situacao.tipo !== "pergunta") return;
    const antes = antesDoPreenchimento.current;
    const urlAnterior = !imageFile && imagePreview === situacao.anterior.image_url ? imagePreview : null;
    antesDoPreenchimento.current = null;
    setSituacao({ tipo: "nova" });
    setFilial(filialDoCadastroNovo());
    // Não passam para o produto novo: o estoque (criaria unidades que não existem) e o modelo,
    // que não aparece no cadastro de armação e costuma ser o código da peça anterior.
    if (antes) {
      setQuantidade(antes.quantidade);
      setName(antes.name);
    }
    if (!urlAnterior) return;

    // A imagem vira um arquivo novo para o rodapé (nome e classificação) ser refeito ao salvar.
    const geracao = ++geracaoFormulario.current;
    setPreparandoImagem(true);
    try {
      const resposta = await fetch(urlAnterior);
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      const blob = await resposta.blob();
      if (geracao !== geracaoFormulario.current) return;
      const extensao = blob.type === "image/png" ? "png" : "jpg";
      setImageFile((atual) => atual ?? new File([blob], `peca-anterior.${extensao}`, { type: blob.type }));
    } catch {
      if (geracao !== geracaoFormulario.current) return;
      setImagePreview(null);
      toast.error("Não foi possível aproveitar a imagem da peça anterior. Adicione a imagem novamente.");
    }
    setPreparandoImagem(false);
  };

  /** "Não manter": volta ao que o usuário tinha, preservando o código e a classificação atuais. */
  const descartarDadosDaAnterior = () => {
    const antes = antesDoPreenchimento.current;
    if (antes) {
      restaurarFormulario({
        ...antes,
        referencia, classificacao, classificacaoMode,
        filial: filialDoCadastroNovo(),
      });
    }
    antesDoPreenchimento.current = null;
    setSituacao({ tipo: "nova" });
  };

  const mesmaChave = (a: string, b: string) => normalizarChaveArmacao(a) === normalizarChaveArmacao(b);
  /** O formulário já não corresponde à peça vinculada: salvar agora alteraria a peça errada. */
  const naoConfirmado = !!vinculado && (
    !mesmaChave(referencia, vinculado.referencia) ||
    !mesmaChave(classificacao, vinculado.classificacao) ||
    filial !== vinculado.filial_id
  );
  const podeEditar = hasPermission('produtos', 'edit');
  const telaVermelha = situacao.tipo === "existente" || situacao.tipo === "escolha";
  const salvarBloqueado = preparandoImagem || situacao.tipo === "escolha" || situacao.tipo === "pergunta" ||
    (!!vinculado && (naoConfirmado || !podeEditar));

  const variacaoFinal = descricaoVariacao(categoriaAcessorio,tipoAcessorio,variacaoAcessorio,{
    variacaoRosca,variacaoComprimento,lenteSolarTipo,lenteSolarCor,lenteBase,
    lenteIndice,lenteTratamentos,lenteEsferico,lenteCilindrico,lenteAdicao,lenteDiametro,
  });
  // Build a legacy-compat subcategoria string from hierarchical fields
  const buildSubcategoria = () => {
    if (!categoriaAcessorio) return "";
    const parts = [categoriaAcessorio, tipoAcessorio, variacaoFinal].filter(Boolean);
    return parts.join(" > ");
  };

  // Acessórios: limpa o aviso ao alterar dados (verificação completa ao salvar)
  useEffect(() => {
    if (isAcessorio) setDuplicateInfo(null);
  }, [isAcessorio, ncm, filial, categoriaAcessorio, tipoAcessorio, variacaoFinal, coresAcessorioSel, materialAcessorio, tipoVenda]);

  // Óculos: verificação original ao alterar código/classificação (apenas novos produtos)
  useEffect(() => {
    if (isAcessorio) return;
    if (isEditing || !referencia.trim() || !filial) {
      setDuplicateInfo(null);
      return;
    }
    const checkDuplicate = async () => {
      const filials = filial === "all" ? ["1", "2", "3"] : [filial];
      for (const fId of filials) {
        if (classificacao) {
          const { data: exactMatch } = await (supabase as any)
            .from("produtos")
            .select("id")
            .eq("referencia", referencia.trim())
            .eq("classificacao", classificacao)
            .eq("filial_id", fId)
            .eq("is_acessorio", false)
            .maybeSingle();
          if (exactMatch) {
            setDuplicateInfo(`Este produto já está cadastrado no sistema. (Código "${referencia.trim()}" com classificação ${classificacao} na filial ${fId})`);
            return;
          }
        }
      }
      setDuplicateInfo(null);
    };
    const timeout = setTimeout(checkDuplicate, 500);
    return () => clearTimeout(timeout);
  }, [referencia, classificacao, filial, isEditing, isAcessorio]);

  async function fotoUnica(fonte:File|string) {
    if (importandoFoto) return;
    importarFoto(true);
    try {
      const src=typeof fonte==="string"?fonte:await fotoLocal(fonte);
      const jpg=await (await fetch(src)).blob();
      setImageFile(new File([jpg],"acessorio.jpg",{type:"image/jpeg"}));
      setImagePreview(src);
    } catch {toast.error("Não foi possível abrir a foto. Tente outra imagem.")}
    finally {importarFoto(false)}
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (fotoAcessorio) {
      e.target.value="";
      void fotoUnica(file);
      return;
    }
    setImageFile(null);
    setImagePreview(null);
    setImageFile(file);

    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const uploadImage = async (file: File, productName?: string, footerClass?: string, measures?: { haste?: number; lente?: number; ponte?: number }): Promise<string> => {
    let uploadFile: File | Blob = file;
    let ext = file.name.split(".").pop() || "jpg";
    const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";

    const objectUrl = URL.createObjectURL(file);
    try {
      // Always sanitize the selected image first so no previous footer is ever reused.
      if (shouldHaveFooter(classificacaoProduto)) {
        const blob = await renderImageWithFooter(objectUrl, productName, footerClass || "", measures);
        uploadFile = blob;
        ext = "jpg";
      } else {
        const cleanBlob = await renderImageWithoutFooter(objectUrl, mimeType);
        uploadFile = cleanBlob;
        ext = mimeType === "image/png" ? "png" : "jpg";
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("product-images").upload(path, uploadFile);
    if (error) throw error;
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    return data.publicUrl;
  };

  const handleSave = async () => {
    if(saving || salvandoFoto.current || importandoFoto) return;
    if(isAcessorio && hasVariacoesDuplas(categoriaAcessorio) && (!isEditing || variacaoRosca || variacaoComprimento)
       && !medidasParafuso(variacaoRosca,variacaoComprimento))
      return toast.error("Escolha a rosca e o comprimento do parafuso.");
    if(fotoAcessorio){
      if(tiposVendaAcessorio.length && !tipoVenda) return toast.error("Selecione o tipo de venda.");
      if(destinoFoto!=="nenhum" && !/^[1-9][0-9]{0,4}$/.test(copiasFoto)) return toast.error("Confira a quantidade de etiquetas.");
      if(!isAcessorio || selectedFilial==="all" || filial!==selectedFilial || filial!==presetFilialId)
        return toast.error("Escolha a filial do acessório antes de cadastrar.");
      if(!imageFile) return toast.error("Fotografe ou escolha uma imagem do acessório.");
      if(!categoriaAcessorio || (tiposAcessorio.length && !tipoAcessorio))
        return toast.error("Escolha a categoria e o tipo do acessório.");
      if(!/^[1-9][0-9]{0,4}$/.test(quantidade)) return toast.error("Confira a quantidade do acessório.");
    }
    salvandoFoto.current=true;
    setSaving(true);
    try { await salvarProduto(); }
    catch {toast.error("Falha ao conferir o produto. Confira o cadastro antes de repetir.")}
    finally {salvandoFoto.current=false;setSaving(false)}
  };

  const salvarProduto = async () => {
    if (salvarBloqueado) return;
    if (!classificacaoProduto) { toast.error("Selecione a classificação do produto"); return; }
    if (!isAcessorio && !referencia.trim()) { toast.error("Informe o código da peça"); return; }
    if (isAcessorio && !name.trim()) { toast.error("Informe o nome do acessório"); return; }
    if (!isAcessorio && !classificacao) { toast.error("Selecione a classificação (C1-C10)"); return; }
    if (!price || price <= 0) { toast.error("Informe um preço válido"); return; }
    if (!filial || (!isEditing && cadastroFiliais && filial==="3")) { toast.error("Selecione uma filial ativa"); return; }
    if (!/^\d{8}$/.test(ncm)) { toast.error("Informe um NCM válido com 8 dígitos numéricos"); return; }
    // Só grava a personalização quando a opção está visível para a categoria/tipo escolhidos.
    const personalizadoGravado = isAcessorio && isPersonalizado && isPersonalizavel(categoriaAcessorio, tipoAcessorio);
    if (personalizadoGravado && !(acrescimoPersonalizado > 0)) {
      toast.error("Informe o acréscimo por unidade da personalização");
      return;
    }

    const effectiveReferencia = isAcessorio ? ncm : referencia.trim();
    const effectiveClassificacao = isAcessorio ? "" : classificacao;
    const effectiveModelName = resolveProductModelName({
      isAcessorio,
      model: name,
      referencia: effectiveReferencia,
    });

    const subcatComputed = buildSubcategoria();
    const corArmacaoValue = joinCores(coresArmacao);
    const corAcessorioValue = joinCores(coresAcessorioSel);

    // Sem alteração nas lentes, preserve o registro anterior, inclusive campos antigos.
    const manterOriginal = isEditing && produtoAtual?.category === "Clip-on" &&
      classificacaoProduto === "Clip-on" && JSON.stringify(cliponLentes) === JSON.stringify(lerLentesClip(produtoAtual.tipo_lente));
    if (classificacaoProduto === "Clip-on" && !cliponLentes.length && !manterOriginal) {
      toast.error("Informe a quantidade de lentes do clip-on.");
      return;
    }
    const lentes = manterOriginal
      ? {tipo_lente: produtoAtual.tipo_lente || "", polarizado: produtoAtual.polarizado || ""}
      : camposDaLente(classificacaoProduto, tipoLente, polarizado, cliponLentes, isEditing);
    const hash = generateProductHash({
      referencia: referencia.trim(),
      classificacao,
      categoriaIdade:idadeFinal,
      genero,
      estilo,
      corArmacao: corArmacaoValue,
      materialAro,
      materialHaste,
      lensSize: Number(lensSize) || 0,
      alturaLente: alturaLenteGravada,
      bridgeSize: Number(bridgeSize) || 0,
      templeSize: Number(templeSize) || 0,
      tipoLente: lentes.tipo_lente,
      isAcessorio,
      subcategoriaAcessorio: subcatComputed,
      ncm,
      corAcessorio: corAcessorioValue,
      materialAcessorio,
      tipoVenda: isAcessorio ? tipoVenda : "",
    });

    const filialsCheck = isEditing ? [filial] : (filial === "all" ? ["1", "2", "3"] : [filial]);

    if (!isAcessorio) {
      // Óculos: regra original (código + classificação)
      if (duplicateInfo && !isEditing) {
        toast.error("Este produto já está cadastrado no sistema.");
        return;
      }
      for (const fId of filialsCheck) {
        const { data: existing } = await (supabase as any)
          .from("produtos")
          .select("id")
          .eq("referencia", effectiveReferencia)
          .eq("classificacao", effectiveClassificacao)
          .eq("filial_id", fId)
          .eq("is_acessorio", false)
          .maybeSingle();
        if (existing && (!isEditing || existing.id !== produtoAtual?.id)) {
          toast.error("Este produto já está cadastrado no sistema.");
          return;
        }
      }
    } else {
      // Acessórios: duplicidade por identidade composta (NCM não é único; ignora o próprio produto em edição)
      for (const fId of filialsCheck) {
        let q = (supabase as any)
          .from("produtos")
          .select("id, code, referencia, subcategoria_acessorio, cor_acessorio, material_acessorio, ncm")
          .eq("hash_produto", hash)
          .eq("filial_id", fId)
          .limit(1);
        if (produtoAtual?.id) q = q.neq("id", produtoAtual.id);
        const { data: rows } = await q;
        const existing = rows?.[0];
        if (existing) {
          const desc = [existing.code, existing.subcategoria_acessorio, existing.cor_acessorio, existing.material_acessorio, existing.ncm && `NCM ${existing.ncm}`]
            .filter(Boolean).join(" — ");
          const msg = `Produto possivelmente duplicado. Já existe um acessório com o mesmo NCM e características na filial ${fId}: ${desc}`;
          setDuplicateInfo(msg);
          toast.error("Produto possivelmente duplicado", { description: msg });
          return;
        }
      }
      setDuplicateInfo(null);
    }

    try {
      let imageUrl = produtoAtual?.image_url || "";
      if (imageFile) {
        imageUrl = await uploadImage(imageFile, effectiveModelName, effectiveClassificacao, { haste: Number(templeSize) || 0, lente: Number(lensSize) || 0, ponte: Number(bridgeSize) || 0 });
      }

      const qty = Math.max(0, Number(quantidade) || 0);

      const accessoryFields = {
        categoria_acessorio: isAcessorio ? categoriaAcessorio : "",
        tipo_acessorio: isAcessorio ? tipoAcessorio : "",
        variacao_acessorio: isAcessorio ? variacaoFinal : "",
        cor_acessorio: isAcessorio ? corAcessorioValue : "",
        material_acessorio: isAcessorio ? materialAcessorio : "",
        tipo_venda: isAcessorio ? tipoVenda : "",
      };

      // Tipo de haste: se nenhuma opção marcada, é "Comum"
      const tipoHasteValue = isAcessorio ? "" : (tipoHaste || "Comum");

      const buildBaseData = (codes?: { code: string; barcode: string }, fId?: string) => ({
        ...(codes ? { code: codes.code, barcode: codes.barcode } : {}),
        referencia: effectiveReferencia,
        model: effectiveModelName,
        classificacao: effectiveClassificacao,
        category: classificacaoProduto,
        retail_price: price,
        ...(canViewCost ? { custo: custoFinal } : {}),
        description: detail.trim(),
        image_url: imageUrl,
        filial_id: fId || filial,
        is_acessorio: isAcessorio,
        categoria_idade: isAcessorio ? "" : idadeFinal,
        genero: isAcessorio ? "" : genero,
        estilo: isAcessorio ? "" : estilo,
        cor_armacao: isAcessorio ? "" : corArmacaoValue,
        cor_haste: isAcessorio ? "" : joinCores(coresHaste),
        color: isAcessorio ? corAcessorioValue : corArmacaoValue,
        material_aro: isAcessorio ? "" : materialAro,
        material_haste: isAcessorio ? "" : materialHaste,
        lens_size: isAcessorio ? 0 : (Number(lensSize) || 0),
        altura_lente: isAcessorio ? 0 : alturaLenteGravada,
        bridge_size: isAcessorio ? 0 : (Number(bridgeSize) || 0),
        temple_size: isAcessorio ? 0 : (Number(templeSize) || 0),
        ...lentes,
        tipo_haste: tipoHasteValue,
        ponte_armacao: isAcessorio ? "" : ponteArmacao,
        subcategoria_acessorio: isAcessorio ? subcatComputed : "",
        hash_produto: hash,
        ncm,
        stock: qty,
        personalizado: personalizadoGravado,
        acrescimo_personalizado: personalizadoGravado ? acrescimoPersonalizado : 0,
        ...accessoryFields,
      });

      // Cada gravação é UMA transação no banco: produto + saldo (+ histórico de estoque).
      // Se qualquer filial falhar, nada fica gravado.
      if (isEditing) {
        const { error } = await supabase.rpc("salvar_produto", {
          _dados: buildBaseData() as never,
          _produto_id: produtoAtual!.id,
          _quantidade: qty,
        });
        if (error) throw new Error(error.message);

        toast.success("Produto atualizado com sucesso!");
        // No fluxo de compra, o item pendente passa a apontar para a armação que já existia.
        if (vinculado) onSaved?.([vinculado.id]);
      } else {
        const targetFilials = filial === "all" ? (cadastroFiliais ? ["1","2"] : ["1","2","3"]) : [filial];

        const { data, error } = enviarPc ?
          await (supabase as any).rpc("jots_foto_filial",{
            _dados:buildBaseData(undefined,filial),_filial:filial,_quantidade:qty,_etiquetas:Number(copiasFoto),
          }) : await supabase.rpc("salvar_produto", {
          _dados: buildBaseData() as never,
          _filiais: targetFilials,
          _quantidade: qty,
        });
        if (error) throw new Error(error.message);

        const created = (data as unknown as { id: string; filial_id: string; barcode: string }[]) || [];
        if(fotoAcessorio && (created.length!==1 || created[0]?.filial_id!==filial || !created[0].id))
          throw Error("Cadastro sem confirmação. Confira a ficha antes de repetir.");
        for (const c of created) {
          toast.success(
            created.length > 1
              ? `Produto cadastrado na filial ${c.filial_id}!`
              : `Produto cadastrado! Código de barras: ${c.barcode}`
          );
        }

        if (enviarPc) toast.success(copiasFoto+" etiqueta(s) na fila da filial "+filial+".");
        if (fotoAcessorio && destinoFoto==="aqui") {
          try {
            imprimir([{modelo:referenciaAcessorio(buildBaseData()),barcode:created[0].barcode,quantidade:Number(copiasFoto)}]);
          } catch { toast.error("Acessório salvo. Confira a impressão na ficha, sem repetir o cadastro."); }
        }
        onSaved?.(created.map((c) => c.id));
      }

      esquecerArmacao();
      resetForm();
      onOpenChange(false);
    } catch (err: any) {
      const m = String(err?.message || "");
      if (m.includes("idx_produtos_hash_filial")) {
        toast.error("Produto possivelmente duplicado", { description: "Já existe um produto cadastrado com o mesmo nome, NCM e características. Verifique o produto existente." });
      } else {
        toast.error(m || "Erro ao salvar produto");
      }
    }
  };

  const sortedCoresSolidas = [...CORES_SOLIDAS].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const conteudo = <>
        {fotoAcessorio && <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-lg">Acessório</h2>
          <Button type="button" variant="outline" onClick={()=>onOpenChange(false)} disabled={saving || importandoFoto}>Voltar à armação</Button>
        </div>}
        <div className="space-y-4">
          <AvisoArmacaoExistente
            situacao={situacao}
            nomeFilial={(id) => filiais.find(f => f.id === id)?.name || `Filial ${id}`}
            podeEditar={podeEditar}
            naoConfirmado={naoConfirmado}
            quantidadeCompra={presetQuantidade}
            onEscolher={escolherFilialDaArmacao}
            onManter={manterDadosDaAnterior}
            onDescartar={descartarDadosDaAnterior}
          />

          {/* Duplicate Detection Banner */}
          {duplicateInfo && !telaVermelha && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-caption text-destructive">{duplicateInfo}</p>
            </div>
          )}

          {/* Product Classification */}
          {!fotoAcessorio && <div className="rounded-lg border p-3">
            <Label className="font-medium">Classificação do Produto *</Label>
            <Select value={classificacaoProduto} onValueChange={(v) => {
              setClassificacaoProduto(v as ClassificacaoProduto);
              if (v === "Acessório") esquecerArmacao();
              if (v === "Clip-on" && !cliponLentes.length) setCliponLentes([lenteVazia()]);
            }}>
              <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione a classificação" /></SelectTrigger>
              <SelectContent>
                {CLASSIFICACOES_PRODUTO.filter(c => !(vinculado && c === "Acessório")).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>}

          {/* Image */}
          <div>
            {fotoAcessorio && cameraAcessorio && <CameraJ avulsa="Acessório" inicial={2} refazerUma
              fechar={()=>abrirCamera(false)} usar={(_,src)=>void fotoUnica(src)}/>}
            {fotoAcessorio ? <Button type="button" className="w-full min-h-11 bg-blue-600 text-white hover:bg-blue-500"
              disabled={importandoFoto||saving} onClick={()=>abrirCamera(true)}><ImagePlus className="mr-2 size-5"/>Fotografar acessório</Button> :
              <Label>Imagem do produto</Label>}
            <input ref={fileInputRef} aria-label="Imagem do produto" type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
            <button
              type="button"
              disabled={saving || importandoFoto}
              onClick={() => fileInputRef.current?.click()}
              className={fotoAcessorio?"mt-2 rounded-xl flex items-center justify-center gap-2 text-sm border border-dashed border-zinc-600 w-full bg-zinc-900 "+(imagePreview?"h-48":"min-h-16"):"mt-1.5 w-full aspect-[3/2] rounded-lg border-2 border-dashed border-muted-foreground/25 flex flex-col items-center justify-center gap-2 hover:border-primary/50 transition-colors overflow-hidden bg-secondary/30"}
            >
              {imagePreview ? (
                <img src={imagePreview} alt={fotoAcessorio?"Foto do acessório":"Preview"} className="w-full h-full object-contain" />
              ) : (
                <>
                  <ImagePlus className="h-8 w-8 text-muted-foreground/40" />
                  <span className="text-caption text-muted-foreground">{fotoAcessorio?(importandoFoto?"Abrindo…":"Escolher da galeria"):"Clique para adicionar imagem"}</span>
                </>
              )}
            </button>
          </div>

          {/* 1. Identificação */}
          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="text-sm font-semibold px-1">Identificação</legend>
            {!isAcessorio && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="referencia">Código da peça *</Label>
                  <Input
                    id="referencia"
                    value={referencia}
                    onChange={(e) => { setReferencia(e.target.value); reiniciarBusca(); }}
                    onKeyDown={confirmarArmacaoComEnter}
                    onBlur={() => confirmarArmacao("auto")}
                    placeholder="Ex: ISA2387"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>Classificação *</Label>
                  <Select
                    value={classificacaoMode === "personalizado" ? CLASSIFICACAO_PERSONALIZADO : classificacao}
                    onValueChange={(v) => {
                      reiniciarBusca();
                      if (v === CLASSIFICACAO_PERSONALIZADO) {
                        setClassificacaoMode("personalizado");
                        setClassificacao("");
                      } else {
                        setClassificacaoMode("predefinida");
                        setClassificacao(v);
                        confirmarArmacao("auto", { classificacao: v });
                      }
                    }}
                  >
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {CLASSIFICACOES_OPCOES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {classificacaoMode === "personalizado" && (
                    <Input
                      className="mt-2"
                      placeholder="Ex: Vermelho Cristal, Azul Translúcido"
                      value={classificacao}
                      onChange={(e) => { setClassificacao(e.target.value); reiniciarBusca(); }}
                      onKeyDown={confirmarArmacaoComEnter}
                      onBlur={() => confirmarArmacao("auto")}
                      maxLength={60}
                    />
                  )}
                </div>
              </div>
            )}
            <div className={isAcessorio ? undefined : "grid grid-cols-2 gap-3"}>
              {!isAcessorio && (
                <div>
                  <Label>Material (NCM)</Label>
                  <Select
                    value={NCM_POR_MATERIAL.find(m => m.ncm === ncm)?.material ?? ""}
                    onValueChange={(v) => {
                      const found = NCM_POR_MATERIAL.find(m => m.material === v);
                      if (found) setNcm(found.ncm);
                    }}
                  >
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione o material" /></SelectTrigger>
                    <SelectContent>
                      {NCM_POR_MATERIAL.map(m => (
                        <SelectItem key={m.material} value={m.material}>{m.material} — {m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {isAcessorio && (
                <div>
                  <Label htmlFor="nome-acessorio">Nome do Acessório *</Label>
                  <Input
                    id="nome-acessorio"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Cordão de silicone preto"
                    maxLength={120}
                  />
                  {fotoAcessorio && categoriaAcessorio && <button type="button" className="min-h-10 text-sm text-blue-300 text-left"
                    onClick={()=>setName([categoriaAcessorio,tipoAcessorio!=="Padrão"&&tipoAcessorio,variacaoFinal].filter(Boolean).join(" ").slice(0,120))}>
                    Usar nome da seleção
                  </button>}
                </div>
              )}
              <div>
                <Label htmlFor="ncm">{isAcessorio ? "Código do Acessório (NCM) *" : "Código NCM *"}</Label>
                <Input
                  id="ncm"
                  value={ncm}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 8);
                    setNcm(v);
                  }}
                  placeholder="Ex: 90049090"
                  maxLength={8}
                  className="mt-1.5"
                />
                {ncm.length > 0 && ncm.length < 8 && (
                  <p className="text-xs text-destructive mt-1">{8 - ncm.length} dígitos restantes</p>
                )}
              </div>
            </div>
            {produtoAtual && (
              <div>
                <Label className="text-muted-foreground">Código de barras</Label>
                <Input value={produtoAtual.barcode} disabled className="mt-1.5 bg-muted" />
              </div>
            )}
            {!isEditing && (
              <div className="flex items-center gap-2 text-caption text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Código de barras será gerado automaticamente</span>
              </div>
            )}
          </fieldset>


          {/* FRAME-SPECIFIC FIELDS */}
          {!isAcessorio && (
            <>
              {/* 2. Classificação */}
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="text-sm font-semibold px-1">Classificação</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Categoria</Label>
                    <Select value={idadeFinal} onValueChange={setCategoriaIdade}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Adulto e Infantil" /></SelectTrigger>
                      <SelectContent>
                        {[...CATEGORIAS_IDADE].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {sugestaoIdade && <p className="text-xs text-muted-foreground mt-1">Sugestão pela lente de {lensSize} mm. Confira.</p>}
                  </div>
                  <div>
                    <Label>Gênero</Label>
                    <Select value={genero} onValueChange={setGenero}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Masculino, Feminino e Unissex" /></SelectTrigger>
                      <SelectContent>
                        {[...GENEROS].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(g => (
                          <SelectItem key={g} value={g}>{g}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </fieldset>

              {/* 3. Estilo */}
              <div>
                <Label>Estilo da Armação</Label>
                <Select value={estilo} onValueChange={setEstilo}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione o estilo" /></SelectTrigger>
                  <SelectContent>
                    {[...ESTILOS].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* 4. Cor da Armação + Cor da Haste */}
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="text-sm font-semibold px-1">Cores</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Cor da Armação</Label>
                    <div className="mt-1.5">
                      <MultiColorSelect values={coresArmacao} onChange={setCoresArmacao} options={TODAS_CORES} max={5} />
                    </div>
                  </div>
                  <div>
                    <Label>Cor da Haste</Label>
                    <div className="mt-1.5">
                      <MultiColorSelect values={coresHaste} onChange={setCoresHaste} options={sortedCoresSolidas} max={5} />
                    </div>
                  </div>
                </div>
              </fieldset>

              {/* 5. Material */}
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="text-sm font-semibold px-1">Material</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Material do Aro</Label>
                    <Select value={materialAro} onValueChange={setMaterialAro}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {[...MATERIAIS_ARO].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Material da Haste</Label>
                    <Select value={materialHaste} onValueChange={setMaterialHaste}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {[...MATERIAIS_HASTE].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </fieldset>

              {/* Tipo de Haste */}
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="text-sm font-semibold px-1">Haste</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Tipo de Haste</Label>
                    <Select value={tipoHaste} onValueChange={setTipoHaste}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Comum" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Comum">Comum</SelectItem>
                        {TIPOS_HASTE.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-muted-foreground mt-1">Se não selecionado, será considerado Comum</p>
                  </div>
                  <div>
                    <Label>Ponte da Armação</Label>
                    <Select value={ponteArmacao} onValueChange={setPonteArmacao}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {[...PONTES_ARMACAO].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </fieldset>

              {/* 6. Medidas */}
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="text-sm font-semibold px-1">Medidas (mm)</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Largura da Lente ({MEDIDAS_LENTE.min}-{MEDIDAS_LENTE.max})</Label>
                    <Input type="number" min={MEDIDAS_LENTE.min} max={MEDIDAS_LENTE.max} value={lensSize} onChange={(e) => setLensSize(e.target.value)} className="mt-1.5" />
                  </div>
                  <div>
                    <Label>Largura da Ponte ({MEDIDAS_PONTE.min}-{MEDIDAS_PONTE.max})</Label>
                    <Input type="number" min={MEDIDAS_PONTE.min} max={MEDIDAS_PONTE.max} value={bridgeSize} onChange={(e) => setBridgeSize(e.target.value)} className="mt-1.5" />
                  </div>
                  <div>
                    <Label>Comprimento da Haste ({MEDIDAS_HASTE_RANGE.min}-{MEDIDAS_HASTE_RANGE.max})</Label>
                    <Input type="number" min={MEDIDAS_HASTE_RANGE.min} max={MEDIDAS_HASTE_RANGE.max} value={templeSize} onChange={(e) => setTempleSize(e.target.value)} className="mt-1.5" />
                  </div>
                </div>
              </fieldset>

              {classificacaoProduto === "Solar" && <LenteSolar tipo={tipoLente} polarizado={polarizado}
                mudar={p=>{
                  if (p.tipoLente !== undefined) setTipoLente(p.tipoLente);
                  if (p.polarizado !== undefined) setPolarizado(p.polarizado);
                }}/>}

              {/* 7b. Clip-on — dynamic lens selectors */}
              {classificacaoProduto === "Clip-on" && (
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="text-sm font-semibold px-1">Lentes do Clip-on</legend>
                  <div>
                    <Label htmlFor="clip-quantidade">Quantidade de lentes</Label>
                    <select id="clip-quantidade" className="block mt-1.5 h-11 w-24 border bg-background rounded-md px-2"
                      value={cliponLentes.length}
                      onChange={e=>{
                        const n = Number(e.target.value);
                        const remover = cliponLentes.slice(n).some(l=>l.tipo || l.cor || l.polarizado);
                        if (remover && !window.confirm("Remover os dados a partir da lente " + (n+1) + "?")) return;
                        setCliponLentes(Array.from({length:n}, (_,i)=>cliponLentes[i] || lenteVazia()));
                      }}>
                      {!cliponLentes.length && <option value={0} disabled>Escolher</option>}
                      {Array.from({length:limiteLentes}, (_,i)=><option key={i} value={i+1}>{i+1}</option>)}
                    </select>
                  </div>
                  {cliponLentes.map((lente, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-secondary/30 space-y-2">
                      <strong className="text-sm">Lente {idx+1}</strong>
                      <DadosLenteClip lente={lente} numero={idx+1}
                        mudar={p=>setCliponLentes(atuais=>atuais.map((l,i)=>i===idx ? {...l,...p} : l))}/>
                    </div>
                  ))}
                </fieldset>
              )}
            </>
          )}

          {/* ACCESSORY-SPECIFIC FIELDS — Cascading selects */}
          {isAcessorio && (
            <fieldset className="space-y-3 rounded-lg border p-3">
              <legend className="text-sm font-semibold px-1">Classificação do Acessório</legend>

              {/* Categoria */}
              <div>
                <Label>Categoria *</Label>
                <Select
                  value={categoriaAcessorio}
                  onValueChange={(v) => {
                    setCategoriaAcessorio(v);
                    setVariacaoAcessorio("");
                    setCoresAcessorioSel([]);
                    setMaterialAcessorio("");
                    const opcoesVenda = getTiposVendaByCategoria(v);
                    setTipoVenda(v==="Parafusos" ? "Unidade" : opcoesVenda.length===1 ? opcoesVenda[0] : "");
                    setVariacaoRosca("");
                    setVariacaoComprimento("");
                    setIsPersonalizado(false);
                    setAcrescimoPersonalizado(0);
                    setLenteSolarTipo("");
                    setLenteSolarCor("");
                    setLenteBase("");
                    setLenteIndice("");
                    setLenteTratamentos([]);
                    setLenteEsferico("");
                    setLenteCilindrico("");
                    setLenteAdicao("");
                    setLenteDiametro("");
                    // Auto-select "Padrão" if it's the only tipo
                    const tipos = getTiposByCategoria(v);
                    if (tipos.length === 1 && tipos[0].nome === "Padrão") {
                      setTipoAcessorio("Padrão");
                    } else {
                      setTipoAcessorio("");
                    }
                  }}
                >
                  <SelectTrigger aria-label="Categoria de acessório" className="mt-1.5"><SelectValue placeholder="Selecione a categoria" /></SelectTrigger>
                  <SelectContent>
                    {[...ACESSORIOS_CATEGORIAS].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(c => (
                      <SelectItem key={c.nome} value={c.nome}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Tipo — hidden when only "Padrão" exists */}
              {categoriaAcessorio && tiposAcessorio.length > 0 && !(tiposAcessorio.length === 1 && tiposAcessorio[0].nome === "Padrão") && (
                <div>
                  <Label>Tipo *</Label>
                  <Select
                    value={tipoAcessorio}
                    onValueChange={(v) => {
                      setTipoAcessorio(v);
                    setVariacaoRosca("");
                    setVariacaoComprimento("");
                      setVariacaoAcessorio("");
                      setCoresAcessorioSel([]);
                      setLenteSolarTipo("");
                      setLenteSolarCor("");
                      setLenteBase("");
                      setLenteIndice("");
                      setLenteTratamentos([]);
                      setLenteEsferico("");
                      setLenteCilindrico("");
                      setLenteAdicao("");
                      setLenteDiametro("");
                    }}
                  >
                    <SelectTrigger aria-label="Tipo do acessório" className="mt-1.5"><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                    <SelectContent>
                      {[...tiposAcessorio].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(t => (
                        <SelectItem key={t.nome} value={t.nome}>{t.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Variação */}
              {tipoAcessorio && variacoesAcessorio.length > 0 && !variacoesAcessorio.every(v => v.nome === "Padrão") && (
                <div>
                  <Label>Variação</Label>
                  <Select
                    value={variacaoAcessorio}
                    onValueChange={(v) => {
                      setVariacaoAcessorio(v);
                      setCoresAcessorioSel([]);
                    }}
                  >
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione a variação" /></SelectTrigger>
                    <SelectContent>
                      {[...variacoesAcessorio].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(v => (
                        <SelectItem key={v.nome} value={v.nome}>{v.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Parafusos: Dual variations (Rosca + Comprimento) */}
              {hasVariacoesDuplas(categoriaAcessorio) && (() => {
                const duplas = getVariacoesDuplas(categoriaAcessorio);
                if (!duplas) return null;
                return (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>{duplas.label1} *</Label>
                      <Select value={variacaoRosca} onValueChange={setVariacaoRosca}>
                        <SelectTrigger aria-label={duplas.label1} className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {duplas.valores1.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{duplas.label2} *</Label>
                      <Select value={variacaoComprimento} onValueChange={setVariacaoComprimento}>
                        <SelectTrigger aria-label={duplas.label2} className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {duplas.valores2.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })()}

              {/* Material */}
              {showMaterial && materiaisAcessorio.length > 0 && (
                <div>
                  <Label>Material</Label>
                  <Select value={materialAcessorio} onValueChange={setMaterialAcessorio}>
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione o material" /></SelectTrigger>
                    <SelectContent>
                      {[...materiaisAcessorio].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(m => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Tipo de Venda */}
              {categoriaAcessorio && tiposVendaAcessorio.length > 0 && (
                <div>
                  <Label>Tipo de Venda *</Label>
                  <Select value={tipoVenda} onValueChange={setTipoVenda}>
                    <SelectTrigger aria-label="Tipo de venda" className="mt-1.5"><SelectValue placeholder="Selecione o tipo de venda" /></SelectTrigger>
                    <SelectContent>
                      {[...tiposVendaAcessorio].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(tv => (
                        <SelectItem key={tv} value={tv}>{tv}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Cor — show when tipo has cores (not just "Nenhuma") */}
              {tipoAcessorio && (() => {
                // Get cores from the selected variação, or from the first variação if only "Padrão"
                const selectedVar = variacaoAcessorio || (variacoesAcessorio.length === 1 && variacoesAcessorio[0].nome === "Padrão" ? "Padrão" : "");
                const cores = selectedVar ? getCoresByVariacao(categoriaAcessorio, tipoAcessorio, selectedVar) : [];
                const hasCores = cores.length > 0 && !(cores.length === 1 && cores[0] === "Nenhuma");
                if (!hasCores) return null;
                return (
                  <div>
                    <Label>Cor</Label>
                    <div className="mt-1.5">
                      <MultiColorSelect
                        values={coresAcessorioSel}
                        onChange={setCoresAcessorioSel}
                        options={[...cores].filter(c => c !== "Nenhuma")}
                        max={5}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Personalizado: opção + acréscimo cobrado no PDV */}
              {isPersonalizavel(categoriaAcessorio, tipoAcessorio) && (
                <div className="space-y-2 p-3 rounded-md bg-secondary/30">
                  <div className="flex items-center gap-2">
                    <Switch checked={isPersonalizado} onCheckedChange={setIsPersonalizado} />
                    <Label>Personalizado?</Label>
                  </div>
                  {isPersonalizado && (
                    <div>
                      <Label>Acréscimo por unidade (R$)</Label>
                      <CurrencyInput value={acrescimoPersonalizado} onValueChange={setAcrescimoPersonalizado} placeholder="0,00" className="mt-1.5" />
                      <p className="text-caption text-muted-foreground mt-1">Cobrado no PDV quando você marcar o item como personalizado na venda.</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── LENTES CG — Special Fields ── */}
              {isLenteCategory(categoriaAcessorio) && tipoAcessorio === "Solar" && (
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="text-sm font-semibold px-1">Lente Solar</legend>
                  <div>
                    <Label>Tipo</Label>
                    <Select value={lenteSolarTipo} onValueChange={setLenteSolarTipo}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {[...LENTES_SOLAR_TIPOS].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Cor</Label>
                    <Select value={lenteSolarCor} onValueChange={setLenteSolarCor}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione a cor" /></SelectTrigger>
                      <SelectContent>
                        {[...LENTES_SOLAR_CORES].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Base</Label>
                    <Select value={lenteBase} onValueChange={setLenteBase}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione a base" /></SelectTrigger>
                      <SelectContent>
                        {LENTES_BASES.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </fieldset>
              )}

              {isLenteCategory(categoriaAcessorio) && tipoAcessorio === "Receituário" && (
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="text-sm font-semibold px-1">Lente Receituário</legend>
                  <div>
                    <Label>Índice</Label>
                    <Select value={lenteIndice} onValueChange={setLenteIndice}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione o índice" /></SelectTrigger>
                      <SelectContent>
                        {LENTES_INDICES.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-2 block">Tratamentos</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[...LENTES_TRATAMENTOS].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(t => (
                        <label key={t} className="flex items-center gap-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={lenteTratamentos.includes(t)}
                            onCheckedChange={(checked) => {
                              setLenteTratamentos(prev =>
                                checked ? [...prev, t] : prev.filter(x => x !== t)
                              );
                            }}
                          />
                          {t}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Esférico (+12.00 a -12.00)</Label>
                      <Select value={lenteEsferico} onValueChange={setLenteEsferico}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 97 }, (_, i) => {
                            const val = 12 - i * 0.25;
                            return (val >= 0 ? `+${val.toFixed(2)}` : val.toFixed(2));
                          }).map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Cilíndrico (0.00 a -6.00)</Label>
                      <Select value={lenteCilindrico} onValueChange={setLenteCilindrico}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 25 }, (_, i) => {
                            const val = -(i * 0.25);
                            return val.toFixed(2);
                          }).map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Adição (+1.00 a +3.00)</Label>
                      <Select value={lenteAdicao} onValueChange={setLenteAdicao}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 9 }, (_, i) => {
                            const val = 1 + i * 0.25;
                            return `+${val.toFixed(2)}`;
                          }).map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Diâmetro (65mm a 80mm)</Label>
                      <Select value={lenteDiametro} onValueChange={setLenteDiametro}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 16 }, (_, i) => `${65 + i}mm`).map(v => (
                            <SelectItem key={v} value={v}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </fieldset>
              )}

              {isLenteCategory(categoriaAcessorio) && tipoAcessorio === "Blocos" && (
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="text-sm font-semibold px-1">Bloco</legend>
                  <div>
                    <Label>Índice</Label>
                    <Select value={lenteIndice} onValueChange={setLenteIndice}>
                      <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione o índice" /></SelectTrigger>
                      <SelectContent>
                        {LENTES_INDICES.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-2 block">Tratamentos</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[...LENTES_TRATAMENTOS].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(t => (
                        <label key={t} className="flex items-center gap-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={lenteTratamentos.includes(t)}
                            onCheckedChange={(checked) => {
                              setLenteTratamentos(prev =>
                                checked ? [...prev, t] : prev.filter(x => x !== t)
                              );
                            }}
                          />
                          {t}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Diâmetro (65mm a 80mm)</Label>
                      <Select value={lenteDiametro} onValueChange={setLenteDiametro}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 16 }, (_, i) => `${65 + i}mm`).map(v => (
                            <SelectItem key={v} value={v}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Base</Label>
                      <Select value={lenteBase} onValueChange={setLenteBase}>
                        <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>
                          {LENTES_BLOCOS_BASES.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </fieldset>
              )}
            </fieldset>
          )}

          {novaArmacao && <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Linha de venda</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {faixas.map(f=><Button type="button" key={f} variant={linha===f?"default":"outline"} aria-pressed={linha===f}
                onClick={()=>{ setPrice(venda(f).retail_price); if(linha && linha!==f) setCusto(0); }}>{f}</Button>)}
            </div>
          </fieldset>}
          {/* Preço, Custo e Quantidade */}
          <div className={`grid gap-3 ${canViewCost ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <div>
              <Label htmlFor="product-price">Preço (R$) *</Label>
              <CurrencyInput id="product-price" value={price} onValueChange={setPrice} placeholder="0,00" className="mt-1.5" />
              {!isEditing && !isAcessorio && price>0 && import.meta.env.VITE_JOTS_PILOTO==="matriz-adm" &&
                <p className="text-xs text-muted-foreground mt-1">Pelo varejo · {linhaPeloVarejo(price) || "Conferir"}</p>}
            </div>
            {canViewCost && (
              <div>
                <Label htmlFor="product-custo">Custo (R$)</Label>
                <CurrencyInput id="product-custo" value={custoFinal} onFocus={e=>e.currentTarget.select()} onValueChange={setCusto} placeholder="0,00" className="mt-1.5" />
                {!!custoSugerido && (custo ? <button className="text-xs mt-1 min-h-8 text-primary" type="button"
                  onClick={()=>setCusto(0)}>Usar custo da linha</button> : <p className="text-xs mt-1 text-muted-foreground">Automático · {linha}</p>)}
                {linha && !custo && !custoSugerido && <p className="text-xs mt-1 text-muted-foreground" role="status">
                  {custos ? "Custo indisponível. Confira após salvar." : "Consultando custo…"}
                </p>}
              </div>
            )}
            <div>
              <Label>{fotoAcessorio ? "Quantidade" : isEditing ? "Quantidade em estoque" : "Quantidade a adicionar"}</Label>
              <div className="mt-1.5">
                <Input
                  type="number" aria-label="Quantidade a adicionar"
                  min={fotoAcessorio?1:0}
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  className="w-20 text-center font-semibold tabular-nums"
                />
              </div>
            </div>
          </div>

          {fotoAcessorio && <div className="rounded-xl border border-zinc-700 p-3 space-y-2">
            <h3 className="font-semibold">Etiqueta do acessório</h3>
            <div className="flex items-end gap-2">
              <label className="text-sm flex-1">Destino
                <select aria-label="Destino da etiqueta" className="mt-1 py-2 px-1 min-h-11 text-base rounded-lg border block w-full bg-zinc-900" value={destinoFoto}
                  onChange={e=>destinoAcessorio(e.target.value as typeof destinoFoto)}>
                  <option value="nenhum">Sem imprimir</option>
                  {filaNova(selectedFilial) && <option value="pc">Elgin da filial {selectedFilial}</option>}
                  <option value="aqui">Neste aparelho</option>
                </select>
              </label>
              {destinoFoto!=="nenhum" && <label className="text-sm">Etiquetas
                <Input className="w-20 mt-1 min-h-11 text-base" inputMode="numeric" value={copiasFoto}
                  onChange={e=>copiasAcessorio(e.target.value.replace(/[^0-9]/g,"").slice(0,5))}/></label>}
            </div>
            {categoriaAcessorio && <p className="text-xs text-zinc-300 break-words">
              {hasVariacoesDuplas(categoriaAcessorio) && !medidasParafuso(variacaoRosca,variacaoComprimento)
                ? "Escolha a rosca e o comprimento em milímetros."
                : referenciaAcessorio({model:name,categoria_acessorio:categoriaAcessorio,tipo_acessorio:tipoAcessorio,variacao_acessorio:variacaoFinal})+" · código de barras ao salvar"}
            </p>}
            {destinoFoto!=="nenhum" && <p className="text-xs text-zinc-400">A quantidade de etiquetas é independente do estoque.</p>}
          </div>}

          {/* Detalhe */}
          <div>
            <Label htmlFor="product-detail">Detalhe (opcional)</Label>
            <Textarea id="product-detail" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Descrição ou observações" className="mt-1.5 min-h-[60px]" />
          </div>

          {/* Filial */}
          <div>
            <Label>Filial *</Label>
            {filialLocked ? (
              <div className="mt-1.5">
                <Input value={cadastroFiliais ? filiais.find(f=>f.id===selectedFilial)?.name || `Filial ${selectedFilial}` : `Filial ${selectedFilial}`} disabled className="bg-muted" />
                <p className="text-[11px] text-muted-foreground mt-1">O estoque e as etiquetas vão para a filial selecionada.</p>
              </div>
            ) : (
              <Select value={filial} onValueChange={(v) => {
                setFilial(v);
                filialDoUsuario.current = v;
                reiniciarBusca();
                confirmarArmacao("auto", { filial: filialDaCompra || v });
              }}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Selecione a filial" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">{cadastroFiliais?"Matriz · Duas Nações":"Filial 1"}</SelectItem>
                  <SelectItem value="2">{cadastroFiliais?"Teresina":"Filial 2"}</SelectItem>
                  {(!cadastroFiliais || product?.filial_id==="3") && <SelectItem value="3">Filial 3</SelectItem>}
                  {!product && <SelectItem value="all">Todas as Filiais</SelectItem>}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSave} className={fotoAcessorio?"bg-blue-600 text-white hover:bg-blue-500 min-h-11":undefined} disabled={saving || importandoFoto || salvarBloqueado || (!!duplicateInfo && !isEditing)}>
            {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {isEditing ? "Salvar" : fotoAcessorio ? "Cadastrar acessório" : "Cadastrar"}
          </Button>
        </DialogFooter>
    </>;
  if (fotoAcessorio) return <div className="mx-auto max-w-2xl space-y-4">{conteudo}</div>;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-armacao-existente={telaVermelha || undefined}
        className={`sm:max-w-lg max-h-[90vh] overflow-y-auto ${telaVermelha ? "border-4 border-red-600 bg-red-100 dark:bg-red-950" : ""}`}
      >
        <DialogHeader>
          <DialogTitle>{isEditing ? "Editar Produto" : "Novo Produto"}</DialogTitle>
        </DialogHeader>

        {conteudo}
      </DialogContent>
    </Dialog>
  );
}
